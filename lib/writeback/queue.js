import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { decodePageCursor, encodePageCursor } from '../page-cursor.js';
import { sqliteRevision } from '../storage/sqlite-revision.js';
const LEASE_MS = 60_000;
const MAX_ATTEMPTS = 5;
const retryDelay = (attempt) => [5_000, 15_000, 60_000, 180_000][Math.min(3, Math.max(0, attempt - 1))];
export class WritebackDeferred extends Error {
}
/** Local durable outbox. No network/LLM work runs on enqueue or manual retry. */
export class WritebackQueue {
    execute;
    warn;
    frequency;
    db;
    owner = randomUUID();
    timer;
    active;
    controller;
    activeKey;
    closed = false;
    started = false;
    notifiedRevision;
    closing;
    listeners = new Set();
    subscribe(listener) {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    get revision() {
        if (this.closed)
            return `${this.owner}:closed`;
        return `${this.owner}:${sqliteRevision(this.db)}`;
    }
    notify() {
        if (!this.listeners.size)
            return;
        const revision = this.revision;
        if (revision === this.notifiedRevision)
            return;
        this.notifiedRevision = revision;
        for (const listener of this.listeners) {
            try {
                listener();
            }
            catch (error) {
                this.warn(`writeback status notification: ${String(error)}`);
            }
        }
    }
    constructor(path, execute, warn = () => { }, frequency = () => ({ everyTurns: 1, idleSeconds: 180, maxChars: 30000 })) {
        this.execute = execute;
        this.warn = warn;
        this.frequency = frequency;
        if (path !== ':memory:')
            mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
        this.db = new DatabaseSync(path);
        if (path !== ':memory:')
            chmodSync(path, 0o600);
        this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS queue_jobs(id INTEGER PRIMARY KEY, source_key TEXT NOT NULL UNIQUE, session_id TEXT NOT NULL,
        payload TEXT, plan TEXT, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, view TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS queue_ready ON queue_jobs(status,next_at,id);
      CREATE INDEX IF NOT EXISTS queue_session_pending ON queue_jobs(session_id,id) WHERE status!='completed';
      CREATE INDEX IF NOT EXISTS queue_capacity ON queue_jobs(id) WHERE status!='completed';
      CREATE TABLE IF NOT EXISTS queue_lease(id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL, expires INTEGER NOT NULL);
      INSERT OR IGNORE INTO queue_lease VALUES(1,'',0);`);
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const columns = this.db.prepare('PRAGMA table_info(queue_jobs)').all();
            if (!columns.some(column => column.name === 'cancel_requested'))
                this.db.exec('ALTER TABLE queue_jobs ADD COLUMN cancel_requested INTEGER NOT NULL DEFAULT 0');
            if (!columns.some(column => column.name === 'created_at'))
                this.db.exec('ALTER TABLE queue_jobs ADD COLUMN created_at INTEGER');
            if (!columns.some(column => column.name === 'batching'))
                this.db.exec('ALTER TABLE queue_jobs ADD COLUMN batching INTEGER NOT NULL DEFAULT 0');
            this.db.exec('CREATE TABLE IF NOT EXISTS queue_members(source_key TEXT PRIMARY KEY, leader_key TEXT NOT NULL)');
            this.db.exec('DROP INDEX IF EXISTS queue_management_order');
            this.db.exec('COMMIT');
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            this.db.close();
            throw error;
        }
    }
    enqueue(work) {
        if (this.closed)
            throw new Error('知识库回写队列已关闭');
        const existing = this.status(work.snapshot.sourceKey);
        if (existing)
            return existing;
        const count = this.db.prepare("SELECT count(*) AS count FROM queue_jobs WHERE status NOT IN ('completed','cancelled')").get();
        if (count.count >= 1000)
            throw new Error('回写队列已满，请先处理失败任务；未删除任何未完成记录');
        const buffered = this.frequency().everyTurns > 1;
        const view = { status: 'queued', summary: buffered ? '知识库回写 · 累计对话，达到轮数或空闲时间后合并提取' : '知识库回写 · 等待回写', retryable: false, ...(buffered ? { buffered: true } : {}) };
        this.db.prepare('INSERT OR IGNORE INTO queue_jobs(source_key,session_id,payload,status,view,created_at,batching,next_at) VALUES(?,?,?,?,?,?,?,?)')
            .run(work.snapshot.sourceKey, work.snapshot.sessionId, JSON.stringify(work), 'queued', JSON.stringify(view), Date.now(), buffered ? 1 : 0, buffered ? Date.now() + this.frequency().idleSeconds * 1000 : 0);
        this.kick();
        return this.status(work.snapshot.sourceKey);
    }
    completeEmpty(sourceKey, sessionId) {
        const view = { status: 'completed', summary: '知识库回写 · 当前回答无可提取内容', retryable: false };
        this.db.prepare('INSERT OR IGNORE INTO queue_jobs(source_key,session_id,status,view,created_at) VALUES(?,?,?,?,?)').run(sourceKey, sessionId, view.status, JSON.stringify(view), Date.now());
        this.notify();
        return this.status(sourceKey);
    }
    leader(key) { return this.db.prepare('SELECT leader_key FROM queue_members WHERE source_key=?').get(key)?.leader_key ?? key; }
    status(key) {
        key = this.leader(key);
        const row = this.db.prepare('SELECT id,session_id,status,view,payload,batching FROM queue_jobs WHERE source_key=?').get(key);
        if (!row)
            return undefined;
        const view = JSON.parse(row.view);
        if (view.buffered && row.payload) {
            const scope = (w) => JSON.stringify([w.destination, w.snapshot.projectId, w.snapshot.route]);
            const own = scope(JSON.parse(row.payload));
            const members = this.db.prepare("SELECT payload,created_at FROM queue_jobs WHERE session_id=? AND batching=1 AND status='queued'").all(row.session_id).filter(r => scope(JSON.parse(r.payload)) === own);
            view.batchSize = members.length;
            view.nextAttemptAt = Math.max(...members.map(r => r.created_at)) + this.frequency().idleSeconds * 1000;
            view.summary = `知识库回写 · 已累计 ${members.length}/${this.frequency().everyTurns} 轮，空闲后自动提取`;
        }
        const blocker = row.status === 'queued' ? this.db.prepare("SELECT source_key FROM queue_jobs WHERE session_id=? AND id<? AND status IN ('queued','running') ORDER BY id LIMIT 1").get(row.session_id, row.id) : undefined;
        if (blocker && !view.buffered) {
            return { ...view, blockedBy: blocker.source_key, summary: '知识库回写 · 等待本会话前一轮处理或自动重试；重试耗尽后自动继续' };
        }
        return view;
    }
    retry(key) {
        key = this.leader(key);
        if (this.closed)
            throw new Error('知识库回写队列已关闭');
        const row = this.db.prepare('SELECT * FROM queue_jobs WHERE source_key=?').get(key);
        if (!row)
            throw Object.assign(new Error('旧记录没有持久化内容快照，不能安全重试'), { status: 409 });
        if (row.status !== 'failed')
            return this.status(key);
        if (!row.payload)
            throw Object.assign(new Error('回写内容快照不可用'), { status: 409 });
        const view = { status: 'queued', summary: '知识库回写 · 已排队重试', retryable: false };
        this.db.prepare("UPDATE queue_jobs SET status='queued',attempts=0,next_at=0,view=? WHERE source_key=? AND status='failed'").run(JSON.stringify(view), key);
        this.kick();
        return this.status(key);
    }
    list(sessionId = '', offset = 0, limit = 50, status) {
        const args = sessionId ? [sessionId] : [];
        const conditions = ["source_key NOT IN (SELECT source_key FROM queue_members)", ...(sessionId ? ['session_id=?'] : [])];
        if (status) {
            conditions.push('status=?');
            args.push(status);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const total = this.db.prepare(`SELECT count(*) AS count FROM queue_jobs ${where}`).get(...args).count;
        const rows = this.db.prepare(`SELECT source_key,session_id,attempts,created_at FROM queue_jobs ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, limit, offset);
        return { total, items: rows.map(row => ({ sourceKey: row.source_key, sessionId: row.session_id, attempts: row.attempts, createdAt: row.created_at, ...this.status(row.source_key) })) };
    }
    listPage(sessionId = '', status, cursor, watch = []) {
        const scope = JSON.stringify(['writeback', sessionId, status || '']);
        const after = decodePageCursor(cursor, scope, ['number']);
        const args = [], conditions = ['source_key NOT IN (SELECT source_key FROM queue_members)'];
        if (sessionId) {
            conditions.push('session_id=?');
            args.push(sessionId);
        }
        if (status) {
            conditions.push('status=?');
            args.push(status);
        }
        const total = Number(this.db.prepare(`SELECT count(*) AS count FROM queue_jobs ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}`).get(...args).count);
        if (after) {
            conditions.push('id<?');
            args.push(after[0]);
        }
        const rows = this.db.prepare(`SELECT id,source_key,session_id,attempts,created_at FROM queue_jobs
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''} ORDER BY id DESC LIMIT 31`).all(...args);
        const items = rows.slice(0, 30).map(row => ({ sourceKey: row.source_key, sessionId: row.session_id, attempts: row.attempts, createdAt: row.created_at, ...this.status(row.source_key) }));
        const updates = [...new Set(watch)].slice(0, 30).flatMap(sourceKey => {
            const row = this.db.prepare('SELECT session_id,attempts,created_at FROM queue_jobs WHERE source_key=?').get(sourceKey);
            if (!row || sessionId && row.session_id !== sessionId)
                return [];
            return [{ sourceKey, sessionId: row.session_id, attempts: row.attempts, createdAt: row.created_at, ...this.status(sourceKey) }];
        });
        return { total, items, updates, nextCursor: rows.length > 30 ? encodePageCursor(scope, [rows[29].id]) : undefined };
    }
    cancel(key) {
        key = this.leader(key);
        if (this.closed)
            throw new Error('知识库回写队列已关闭');
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const current = this.status(key);
            if (!current)
                throw Object.assign(new Error('回写任务不存在'), { status: 404 });
            if (current.status === 'running') {
                this.db.prepare('UPDATE queue_jobs SET cancel_requested=1,view=? WHERE source_key=?').run(JSON.stringify({ ...current, cancelRequested: true, summary: '知识库回写 · 正在取消，等待当前写入结束' }), key);
            }
            else if (current.status !== 'completed' && current.status !== 'cancelled') {
                this.finishCancellation(key);
            }
            this.db.exec('COMMIT');
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
        if (this.activeKey === key)
            this.controller?.abort(new Error('用户取消回写'));
        this.kick();
        return this.status(key);
    }
    finishCancellation(key) {
        const view = { status: 'cancelled', summary: '知识库回写 · 已取消；已写入的内容不会撤销', retryable: false };
        this.db.prepare("UPDATE queue_jobs SET status='cancelled',payload=NULL,plan=NULL,view=? WHERE source_key=?").run(JSON.stringify(view), key);
    }
    start() {
        if (this.started || this.closed)
            return;
        this.started = true;
        this.kick();
    }
    get isRunning() { return this.controller !== undefined; }
    kick() {
        if (!this.closed)
            this.notify();
        if (this.closed || this.active)
            return;
        if (this.timer)
            clearTimeout(this.timer);
        this.timer = undefined;
        // A macrotask boundary lets the host finish its turn/channel reply first.
        this.active = new Promise(resolve => setImmediate(resolve)).then(() => this.drain())
            .catch(error => this.warn(`knowledge writeback worker: ${String(error)}`)).finally(() => {
            this.active = undefined;
            if (this.started && !this.closed) {
                const pending = this.db.prepare("SELECT 1 FROM queue_jobs WHERE status IN ('queued','running') LIMIT 1").get();
                this.timer = setTimeout(() => { this.timer = undefined; this.kick(); }, pending ? 2_000 : 30_000);
                this.timer.unref?.();
            }
        });
    }
    /** Explicit flush never reruns a completed batch. */
    flush(key) {
        key = this.leader(key);
        const row = this.db.prepare('SELECT session_id FROM queue_jobs WHERE source_key=?').get(key);
        if (!row)
            throw Object.assign(Error('回写任务不存在'), { status: 404 });
        this.db.prepare("UPDATE queue_jobs SET next_at=0 WHERE session_id=? AND batching=1 AND status='queued'").run(row.session_id);
        this.kick();
        return this.status(key);
    }
    /** Called under the queue lease transaction. Only fresh, unattempted snapshots
     * can merge; retries keep their exact frozen payload/checkpoint. */
    prepareBatches(now) {
        const settings = this.frequency();
        const rows = this.db.prepare("SELECT * FROM queue_jobs WHERE status='queued' AND batching=1 ORDER BY id").all();
        const groups = new Map();
        for (const row of rows) {
            const list = groups.get(row.session_id) ?? [];
            list.push(row);
            groups.set(row.session_id, list);
        }
        const scope = (w) => JSON.stringify([w.destination, w.snapshot.sessionId, w.snapshot.projectId, w.snapshot.route]);
        for (const list of groups.values()) {
            let offset = 0;
            while (offset < list.length) {
                const first = list[offset], work = JSON.parse(first.payload), batch = [first], works = [work];
                let chars = work.snapshot.userText.length + work.snapshot.assistantText.length, boundary = false;
                while (offset + batch.length < list.length && batch.length < settings.everyTurns) {
                    const row = list[offset + batch.length], next = JSON.parse(row.payload);
                    const size = next.snapshot.userText.length + next.snapshot.assistantText.length;
                    if (scope(next) !== scope(work) || chars + size > settings.maxChars) {
                        boundary = true;
                        break;
                    }
                    batch.push(row);
                    works.push(next);
                    chars += size;
                }
                const newest = batch.at(-1);
                const due = batch.some(r => r.next_at === 0) || now - newest.created_at >= settings.idleSeconds * 1000;
                if (batch.length < settings.everyTurns && !due && !boundary && chars < settings.maxChars)
                    break;
                if (batch.length > 1) {
                    work.snapshot = { ...work.snapshot,
                        userText: works.map(w => w.snapshot.userText).join('\n\n'),
                        assistantText: works.map(w => w.snapshot.assistantText).join('\n\n'),
                        userTextTruncated: works.some(w => w.snapshot.userTextTruncated),
                        turns: works.map(w => ({ turn: w.snapshot.turn, user: w.snapshot.userText, assistant: w.snapshot.assistantText })),
                    };
                    // Do not misattribute the complete batch to the first assistant message.
                    delete work.snapshot.assistantMessageId;
                    for (const follower of batch.slice(1)) {
                        this.db.prepare('INSERT INTO queue_members(source_key,leader_key) VALUES(?,?)').run(follower.source_key, first.source_key);
                        this.db.prepare("UPDATE queue_jobs SET status='completed',batching=0,payload=NULL WHERE id=?").run(follower.id);
                    }
                }
                const view = { status: 'queued', summary: `知识库回写 · ${batch.length} 轮合并提取，等待执行`, retryable: false, batchSize: batch.length };
                this.db.prepare('UPDATE queue_jobs SET payload=?,batching=0,next_at=0,view=? WHERE id=?').run(JSON.stringify(work), JSON.stringify(view), first.id);
                offset += batch.length;
            }
        }
    }
    claim() {
        // An empty/completed outbox must not acquire a SQLite write transaction on
        // every timer tick. Recheck all eligibility under the transaction below.
        if (!this.db.prepare("SELECT 1 FROM queue_jobs WHERE status IN ('queued','running') LIMIT 1").get())
            return undefined;
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const now = Date.now();
            const lease = this.db.prepare('SELECT owner,expires FROM queue_lease WHERE id=1').get();
            if (lease.owner !== this.owner && lease.expires > now) {
                this.db.exec('COMMIT');
                return undefined;
            }
            // Only the current lease owner may recover work abandoned by a dead process.
            for (const cancelled of this.db.prepare("SELECT source_key FROM queue_jobs WHERE status='running' AND cancel_requested=1").all())
                this.finishCancellation(cancelled.source_key);
            this.db.prepare("UPDATE queue_jobs SET status='queued',next_at=0,view=? WHERE status='running'")
                .run(JSON.stringify({ status: 'queued', summary: '知识库回写 · 中断后等待恢复', retryable: false }));
            this.prepareBatches(now);
            const row = this.db.prepare(`SELECT j.* FROM queue_jobs j WHERE j.status='queued' AND j.batching=0 AND j.next_at<=?
        AND NOT EXISTS(SELECT 1 FROM queue_jobs p WHERE p.session_id=j.session_id AND p.id<j.id AND p.status IN ('queued','running'))
        ORDER BY j.id LIMIT 1`).get(now);
            if (!row) {
                this.db.exec('COMMIT');
                return undefined;
            }
            this.db.prepare('UPDATE queue_lease SET owner=?,expires=? WHERE id=1').run(this.owner, now + LEASE_MS);
            this.db.prepare("UPDATE queue_jobs SET status='running',attempts=attempts+1,view=? WHERE id=?")
                .run(JSON.stringify({ status: 'running', summary: '知识库回写 · 回写中', retryable: false }), row.id);
            this.db.exec('COMMIT');
            return { ...row, attempts: row.attempts + 1 };
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    async drain() {
        while (!this.closed) {
            const row = this.claim();
            if (!row)
                break;
            const controller = new AbortController();
            this.controller = controller;
            this.activeKey = row.source_key;
            this.notify();
            const assertLease = () => {
                controller.signal.throwIfAborted();
                const lease = this.db.prepare('SELECT owner,expires FROM queue_lease WHERE id=1').get();
                if (lease.owner !== this.owner || lease.expires < Date.now())
                    throw new Error('回写工作租约已失效');
                if (this.db.prepare('SELECT 1 FROM queue_jobs WHERE id=? AND cancel_requested=1').get(row.id))
                    throw new Error('用户取消回写');
            };
            const renewal = setInterval(() => {
                try {
                    assertLease();
                    this.db.prepare('UPDATE queue_lease SET expires=? WHERE id=1 AND owner=?').run(Date.now() + LEASE_MS, this.owner);
                }
                catch (error) {
                    controller.abort(error);
                }
            }, 15_000);
            renewal.unref?.();
            try {
                let plan = row.plan ? JSON.parse(row.plan) : undefined;
                const view = await this.execute(JSON.parse(row.payload), {
                    load: () => plan,
                    save: value => { assertLease(); this.db.prepare('UPDATE queue_jobs SET plan=? WHERE id=?').run(JSON.stringify(value), row.id); plan = structuredClone(value); },
                }, controller.signal);
                assertLease();
                if (view.status !== 'completed')
                    throw new Error(view.error ?? '回写尚未确认完成');
                this.db.prepare("UPDATE queue_jobs SET status='completed',payload=NULL,plan=NULL,view=? WHERE id=?").run(JSON.stringify(view), row.id);
            }
            catch (error) {
                const lease = this.db.prepare('SELECT owner FROM queue_lease WHERE id=1').get();
                if (lease.owner !== this.owner)
                    return;
                if (this.db.prepare('SELECT 1 FROM queue_jobs WHERE id=? AND cancel_requested=1').get(row.id)) {
                    this.finishCancellation(row.source_key);
                    continue;
                }
                const message = error instanceof Error ? error.message : String(error);
                const waiting = error instanceof WritebackDeferred;
                // Provider/model errors have no stable wording. Bound retries by attempts,
                // not a message allowlist; the saved plan and write idempotency are retained.
                // Exhausted jobs remain recoverable, but are no longer ordering barriers.
                const retry = this.closed || waiting || row.attempts < MAX_ATTEMPTS;
                const next = this.closed ? 0 : Date.now() + (waiting ? 30_000 : retryDelay(row.attempts));
                const view = retry
                    ? { status: 'queued', summary: this.closed ? '知识库回写 · 中断后等待恢复' : waiting ? '知识库回写 · 等待执行条件恢复' : `知识库回写 · 等待自动重试（已尝试 ${row.attempts}/${MAX_ATTEMPTS} 次）`, error: message, retryable: false, nextAttemptAt: next }
                    : { status: 'failed', summary: `知识库回写 · 已尝试 ${MAX_ATTEMPTS} 次仍失败；已保留，可手动重试，不阻塞后续`, error: message, retryable: true };
                this.db.prepare('UPDATE queue_jobs SET status=?,next_at=?,view=?,attempts=? WHERE id=?').run(view.status, next, JSON.stringify(view), waiting || this.closed ? row.attempts - 1 : row.attempts, row.id);
            }
            finally {
                clearInterval(renewal);
                this.controller = undefined;
                this.activeKey = undefined;
                this.db.prepare('UPDATE queue_lease SET owner=\'\',expires=0 WHERE owner=?').run(this.owner);
                this.notify();
            }
        }
    }
    close() {
        if (this.closing)
            return this.closing;
        this.closed = true;
        if (this.timer)
            clearTimeout(this.timer);
        this.controller?.abort(new Error('知识库服务停止，回写任务已保留'));
        this.closing = Promise.resolve(this.active).then(() => { this.db.close(); });
        return this.closing;
    }
}
//# sourceMappingURL=queue.js.map