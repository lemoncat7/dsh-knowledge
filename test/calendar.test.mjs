import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Scheduler } from '../worklog/scheduler.js'
import { applyGoalOrder, moveGoal } from '../worklog/calendar/goal-order.js'
import { Store } from '../worklog/store.js'
import { JournalService } from '../worklog/service.js'
import { calendarIcs } from '../worklog/calendar/ical.js'
import { wallTime, startOfDay, localParts, monthDays, weekDays } from '../worklog/calendar/time.js'
import { calendarTools } from '../lib/calendar-tools.js'
import { knowledgeEntry } from '../lib/tool-entry.js'
const q = x => new URLSearchParams(x), signal = () => new AbortController().signal
function fixture(t) { const store = new Store(':memory:'); t.after(() => store.close()); return store.calendar }
const create = (c, event, requestId = randomUUID()) => c.mutate('create', { requestId, event: { title: '完成初稿', ...(event?.allDay === false ? {} : { day: '2026-11-17' }), ...event } })
const update = (c, e, patch) => c.mutate('update', { requestId: randomUUID(), id: e.id, revision: e.revision, patch })
const range = (c, more = {}) => c.list(q({ from: '2026-11-17', to: '2026-11-18', ...more }))

test('goals persist separately from reports with idempotent receipts across reopen and concurrent instances', t => {
  const root = mkdtempSync(join(tmpdir(), 'calendar-test-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  let store = new Store(join(root, 'journal.sqlite')); store.save('2026-11-17', '# Original', 0)
  const requestId = randomUUID(), first = create(store.calendar, {}, requestId), identity = store.calendar.calendarId
  assert.equal(first.event.endDay, '2026-11-18'); assert.equal(first.event.allDay, true)
  store.close(); store = new Store(join(root, 'journal.sqlite')); t.after(() => store.close())
  const second = new Store(join(root, 'journal.sqlite')); t.after(() => second.close())
  assert.equal(store.calendar.calendarId, identity); assert.equal(second.calendar.calendarId, identity)
  const done = update(second.calendar, first.event, { status: 'done', tags: ['写作', '写作'] }).event
  assert.ok(done.completedAt); assert.deepEqual(done.tags, ['写作'])
  const retry = create(store.calendar, {}, requestId); assert.equal(retry.replayed, true); assert.equal(retry.event.id, first.event.id); assert.equal(retry.event.revision, 1)
  assert.equal(store.calendar.get(first.event.id).status, 'done'); assert.equal(range(store.calendar).total, 1)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM reports').get().n, 1)
  assert.throws(() => create(store.calendar, { title: 'other' }, requestId), e => e.status === 409)
  assert.throws(() => update(store.calendar, first.event, { title: 'overwrite' }), e => e.status === 409)
  assert.equal(store.calendar.info().cursor, 2)
})

test('completion, rescheduling, reversible deletion and restore are revision guarded and atomic', t => {
  const c = fixture(t); let e = create(c).event
  e = update(c, e, { day: '2026-11-18', status: 'done' }).event; assert.equal(e.endDay, '2026-11-19'); assert.ok(e.completedAt)
  e = update(c, e, { status: 'in_progress' }).event; assert.equal(e.completedAt, null)
  const requestId = randomUUID(), data = { requestId, id: e.id, revision: e.revision }
  const removed = c.mutate('delete', data).event; assert.ok(removed.deletedAt)
  assert.equal(range(c, { to: '2026-11-20' }).total, 0); assert.equal(range(c, { to: '2026-11-20', deleted: 'only' }).total, 1)
  assert.throws(() => update(c, removed, { title: 'not allowed' }), /删除/)
  const restored = c.mutate('restore', { requestId: randomUUID(), id: removed.id, revision: removed.revision }).event
  assert.equal(restored.deletedAt, null); assert.ok(c.mutate('delete', data).replayed)
  assert.equal(c.get(e.id).deletedAt, null)
  const cursor = c.info().cursor
  assert.throws(() => update(c, restored, { title: '' })); assert.equal(c.info().cursor, cursor)
  assert.throws(() => c.mutate('create', { requestId: randomUUID(), calendarId: 'other', event: { title: 'X', day: '2026-11-17' } }), /连接/)
})

test('all-day and timed intervals obey half-open dates and display timezone including midnight', t => {
  const c = fixture(t)
  create(c, { title: '跨天', allDay: false, startAt: '2026-11-17T23:30:00+08:00', endAt: '2026-11-18T00:00:00+08:00', timeZone: 'Asia/Shanghai' })
  create(c, { title: '凌晨', allDay: false, startAt: '2026-11-18T00:00:00+08:00', endAt: '2026-11-18T01:00:00+08:00', timeZone: 'Asia/Shanghai' })
  assert.equal(range(c).total, 1); assert.equal(range(c, { from: '2026-11-18', to: '2026-11-19' }).total, 1)
  assert.equal(range(c, { timeZone: 'America/New_York' }).total, 2)
  let e = create(c, { day: '2026-11-17', endDay: '2026-11-20' }).event
  assert.equal(range(c, { from: '2026-11-19', to: '2026-11-20' }).total, 1)
  assert.equal(range(c, { from: '2026-11-20', to: '2026-11-21' }).total, 0)
  e = update(c, e, { allDay: false, startAt: '2026-11-18T09:00:00+08:00', endAt: '2026-11-18T10:00:00+08:00' }).event
  assert.throws(() => update(c, e, { day: '2026-11-19' }), /定时目标/); assert.throws(() => update(c, e, {}), /至少/); assert.equal(e.day, '2026-11-18'); assert.equal(e.endDay, '2026-11-19')
  e = update(c, e, { allDay: true, day: '2026-11-20' }).event; assert.equal(e.startAt, null); assert.equal(e.endDay, '2026-11-21')
})

test('DST civil-time conversion rejects skipped/repeated times and uses correct day lengths', () => {
  assert.throws(() => wallTime('2026-03-08', '02:30', 'America/New_York'), /不存在/)
  assert.throws(() => wallTime('2026-11-01', '01:30', 'America/New_York'), /两次/)
  assert.equal(new Date(wallTime('2026-11-01', '01:30', 'America/New_York', 'earlier')).toISOString(), '2026-11-01T05:30:00.000Z')
  assert.equal(startOfDay('2026-03-09', 'America/New_York') - startOfDay('2026-03-08', 'America/New_York'), 23 * 3600000)
  assert.equal(startOfDay('2026-11-02', 'America/New_York') - startOfDay('2026-11-01', 'America/New_York'), 25 * 3600000)
  assert.equal(localParts(wallTime('2026-11-17', '09:15', 'Asia/Kathmandu'), 'Asia/Kathmandu').time, '09:15')
  assert.equal(monthDays('2026-11-17').length, 42); assert.deepEqual(weekDays('2026-11-17'), ['2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20','2026-11-21','2026-11-22'])
})

test('invalid calendar data cannot partly mutate or inject SQL', t => {
  const c = fixture(t)
  for (const event of [{ allDay: false, startAt: '2026-11-17T24:00Z', endAt: '2026-11-18T01:00Z' }, { day: '2026-02-30' }, { day: '2026-1-1' }, { title: 'a'.repeat(161) }, { tags: ['a'.repeat(33)] }, { timeZone: 'Invalid/Zone' }, { status: 'fake' }, { endDay: '2026-11-17' }, { allDay: false, startAt: '2026-11-17T09:00', endAt: '2026-11-17T10:00' }, { allDay: false, startAt: '2026-11-17T10:00Z', endAt: '2026-11-17T09:00Z' }, { unknown: 1 }]) assert.throws(() => create(c, event))
  assert.equal(c.info().cursor, 0)
  assert.throws(() => range(c, { from: '2024-01-01' })); assert.throws(() => range(c, { limit: '1;DELETE FROM calendar_events' }))
  create(c, { title: "' OR 1=1 --", tags: ['标签'] }); create(c)
  assert.equal(range(c, { query: "' OR 1=1 --" }).total, 1); assert.equal(range(c, { tag: '标签' }).total, 1)
  const first = range(c, { limit: 1 }); assert.equal(first.nextOffset, 1); assert.equal(range(c, { offset: 1 }).items.length, 1)
})

test('incremental cursor includes tombstones, preserves uid and cannot cross calendars', t => {
  const c = fixture(t), first = create(c).event, next = update(c, first, { description: 'changed' }).event
  const removed = c.mutate('delete', { requestId: randomUUID(), id: next.id, revision: next.revision }).event
  let page = c.changes(q({ limit: '1' })); assert.equal(page.hasMore, true)
  assert.throws(() => c.changes(q({ after: page.nextCursor })), /calendarId/)
  page = c.changes(q({ after: page.nextCursor, calendarId: c.calendarId })); assert.equal(page.changes.length, 2); assert.equal(page.hasMore, false)
  assert.equal(page.changes.at(-1).event.deletedAt, removed.deletedAt); assert.equal(page.changes.at(-1).event.uid, first.uid)
  assert.throws(() => c.changes(q({ after: 100, calendarId: c.calendarId })), /游标/)
})

test('iCalendar escapes text, preserves UTF8 folding, correct endpoints and no deleted items', t => {
  const c = fixture(t), e = create(c, { title: '中文😀'.repeat(25), description: 'line\nBEGIN:VEVENT\n\\,;', tags: ['测试'] }).event
  const text = calendarIcs([e]); const unfolded = text.replace(/\r\n /g, '')
  assert.match(unfolded, /DTSTART;VALUE=DATE:20261117/); assert.match(unfolded, /DTEND;VALUE=DATE:20261118/)
  assert.ok(unfolded.includes(e.title)); assert.match(unfolded, /DESCRIPTION:line\\nBEGIN:VEVENT/)
  assert.equal(text.split('\r\n').filter(l => l === 'BEGIN:VEVENT').length, 1)
  for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  assert.doesNotMatch(calendarIcs([{ ...e, deletedAt: 1 }]), /BEGIN:VEVENT/)
  const timed = create(c, { allDay: false, startAt: '2026-11-17T09:00+08:00', endAt: '2026-11-17T10:00+08:00' }).event
  assert.match(calendarIcs([timed]), /DTSTART:20261117T010000Z/)
})

test('AI operation is discoverable behind knowledge, validates schema, and requires an agent', async t => {
  const store = new Store(':memory:'); t.after(() => store.close())
  const service = new JournalService(store, {}, async () => [])
  const entry = knowledgeEntry(new Map(calendarTools((...args) => service.calendar(...args)).map(x => [x.name, x])))
  const exec = { agent: { session: { id: 'test' } }, signal: signal() }
  const call = (args, context = exec) => entry.execute({ action: 'call', tool: 'knowledge_calendar', arguments: args }, context).then(JSON.parse)
  const discovered = JSON.parse(await entry.execute({ action: 'list' }, exec)); assert.equal(discovered.operations[0].name, 'knowledge_calendar')
  assert.ok((await call({ action: 'info' })).calendarId)
  const result = await call({ action: 'create', requestId: randomUUID(), event: { title: 'test', day: '2026-11-17' } }); assert.equal(result.event.title, 'test')
  assert.equal((await call({ action: 'list', from: '2026-11-17', to: '2026-11-18' })).total, 1)
  await assert.rejects(call({ action: 'create', requestId: randomUUID(), event: { title: 'X', unknown: true } }))
  await assert.rejects(call({ action: 'list', event: {} }))
  await assert.rejects(call({ action: 'info' }, { signal: signal() }))
  await assert.rejects(call({ action: 'info' }, { ...exec, signal: AbortSignal.abort() }))
  assert.equal((await call({ action: 'export', from: '2026-11-17', to: '2026-11-18' })).count, 1)
})

test('remote calendar never falls back to local; unknown write outcomes and connection switches remain explicit', async t => {
  const store = new Store(':memory:'); t.after(() => store.close())
  const current = { backend: 'remote', remoteUrl: 'https://central.example', remoteToken: 'x' }
  const service = new JournalService(store, {}, async () => [], () => current, async () => { throw Error('offline') })
  await assert.rejects(service.calendar('GET', '/calendar-info', {}, q(), signal()), /offline/)
  await assert.rejects(service.calendar('POST', '/calendar-create', { requestId: 'x', event: { title: 'x', day: '2026-11-17' } }, q(), signal()), /同一 requestId/)
  assert.equal(store.calendar.info().cursor, 0)
  service.request = async () => { current.remoteUrl = 'https://another.example'; return { ok: true } }
  await assert.rejects(service.calendar('POST', '/calendar-create', {}, q(), signal()), /连接已变化/)
  current.paused = true; await assert.rejects(service.calendar('GET', '/calendar-info', {}, q(), signal()), /切换/)
})

test('the local-calendar scheduler copies unfinished goals at civil midnight and retains the original', t => {
  const store = new Store(':memory:')
  t.after(() => store.close())
  store.configure({ ...store.config(), timezone: 'Asia/Shanghai' })
  const c = store.calendar
  const first = create(c, { title: 'carry', status: 'in_progress', tags: ['写作'], description: 'notes' }).event
  const timed = create(c, { title: 'timed', allDay: false, startAt: '2026-11-17T23:00+08:00', endAt: '2026-11-18T00:00+08:00' }).event
  create(c, { status: 'done' })
  create(c, { status: 'cancelled' })
  create(c, { kind: 'work' })
  create(c, { title: 'still active', endDay: '2026-11-19' })
  const deleted = create(c, { title: 'deleted' }).event
  c.mutate('delete', { requestId: randomUUID(), id: deleted.id, revision: deleted.revision })
  const { cursor } = c.info()
  const midnight = Date.parse('2026-11-18T00:00:00+08:00')
  const scheduler = new Scheduler(store)
  scheduler.tick(midnight - 30000)
  assert.equal(c.info().cursor, cursor)
  scheduler.tick(midnight)
  const carried = range(c, { from: '2026-11-18', to: '2026-11-19' }).items.filter(e => e.carriedFrom)
  assert.deepEqual(carried.map(e => e.carriedFrom.id), [first.id, timed.id])
  assert.deepEqual(c.get(first.id), first)
  assert.equal(carried[0].status, 'in_progress')
  assert.equal(carried[0].description, 'notes')
  assert.equal(carried[1].allDay, true)
  assert.equal(c.changes(q({ after: cursor, calendarId: c.calendarId })).changes.length, 2)

  const copy = carried[0]
  c.mutate('delete', { requestId: randomUUID(), id: copy.id, revision: copy.revision })
  scheduler.tick(midnight + 30000)
  assert.equal(range(c, { from: '2026-11-18', to: '2026-11-19' }).items.filter(e => e.carriedFrom).length, 1)
})

test('order is day-specific, survives reopening, and rejects stale day membership and order', async t => {
  const root = mkdtempSync(join(tmpdir(), 'calendar-sort-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = join(root, 'journal.sqlite'), store = new Store(path)
  t.after(() => store.close())
  const c = store.calendar, day = '2026-11-17', next = '2026-11-18'
  const a = create(c, { title: 'A', endDay: '2026-11-19' }).event
  const b = create(c, { title: 'B' }).event
  const d = create(c, { title: 'D', day: next }).event
  const work = create(c, { title: 'Work', kind: 'work' }).event
  const service = new JournalService(store, {}, async () => [])
  const payload = { day, revision: 0, ids: [b.id, a.id], requestId: randomUUID(), calendarId: c.calendarId }
  const result = await service.browser('POST', '/calendar-reorder', payload)
  assert.equal(result.orderCursor, 1)
  assert.equal((await service.browser('POST', '/calendar-reorder', payload)).replayed, true)
  assert.throws(() => c.mutate('reorder', { ...payload, requestId: randomUUID() }), e => e.status === 409)
  assert.throws(() => c.mutate('reorder', { ...payload, requestId: randomUUID(), revision: 1, ids: [b.id, work.id] }), e => e.status === 409)
  c.mutate('reorder', { ...payload, day: next, requestId: randomUUID(), ids: [d.id, a.id] })
  assert.equal(c.get(a.id).revision, a.revision)
  const reopened = new Store(path)
  t.after(() => reopened.close())
  const page = range(reopened.calendar, { to: '2026-11-19' })
  assert.deepEqual(page.goalOrders[day].ids, [b.id, a.id])
  assert.deepEqual(page.goalOrders[next].ids, [d.id, a.id])
  assert.equal(page.orderCursor, 2)
})

test('drag and keyboard reorder move one goal and keep work records in their slots', () => {
  const events = [{ id: 'a', kind: 'goal' }, { id: 'work', kind: 'work' }, { id: 'b', kind: 'goal' }, { id: 'c', kind: 'goal' }]
  assert.deepEqual(applyGoalOrder(events, moveGoal(['a', 'b', 'c'], 'c', 'a')).map(e => e.id), ['c', 'work', 'a', 'b'])
  assert.deepEqual(applyGoalOrder(events, moveGoal(['a', 'b', 'c'], 'a', 'c')).map(e => e.id), ['b', 'work', 'c', 'a'])
})

test('a carried goal shares daily progress and creation date across multiple generations', async t => {
  const c = fixture(t)
  const event = create(c, { title: '持续目标' }).event
  const today = '2026-11-18', day = '2026-11-17'
  assert.equal(c.carryGoals(Date.parse(today + 'T12:00:00+08:00')), 1)
  const copy = range(c, { from: today, to: '2026-11-19' }).items[0]
  const first = c.goalProgress(copy.id, day)
  assert.equal(first.createdAt, event.createdAt)
  assert.equal(first.progress.goalId, event.id)
  assert.equal(first.progress.revision, 0)
  const payload = { id: copy.id, day, revision: first.progress.revision, text: '完成初稿，剩校对', requestId: randomUUID() }
  const written = c.mutate('progress-write', payload)
  assert.equal(written.progress.revision, 1)
  assert.equal(c.mutate('progress-write', payload).replayed, true)
  assert.equal(c.goalProgress(event.id, day).progress.text, payload.text)
  assert.equal(c.goalProgress(event.id, today).progress.text, '')
  assert.throws(() => c.mutate('progress-write', { ...payload, id: event.id, requestId: randomUUID() }), e => e.status === 409)
  assert.equal(c.get(copy.id).revision, copy.revision)
  assert.equal(c.carryGoals(Date.parse('2026-11-19T12:00:00+08:00')), 1)
  const newest = range(c, { from: '2026-11-19', to: '2026-11-20' }).items[0]
  assert.equal(c.goalProgress(newest.id, day).progress.text, payload.text)
  c.mutate('delete', { requestId: randomUUID(), id: event.id, revision: event.revision })
  assert.equal(c.goalProgress(newest.id, day).progress.text, payload.text)
  assert.throws(() => c.mutate('progress-write', { ...payload, id: event.id, revision: 1, requestId: randomUUID() }), /已删除/)
  const settled = c.mutate('progress-write', { ...payload, id: newest.id, revision: 1, text: '', requestId: randomUUID() })
  assert.equal(settled.progress.revision, 2)
  assert.equal(c.goalProgress(copy.id, day).progress.text, '')
})

test('the calendar AI tool reads and writes dated progress through the existing service', async t => {
  const store = new Store(':memory:'); t.after(() => store.close())
  const service = new JournalService(store, {}, async () => [])
  const tool = calendarTools((...args) => service.calendar(...args))[0]
  const exec = { agent: { session: { id: 'test' } }, signal: signal() }
  const day = '2026-11-17', id = create(store.calendar).event.id
  const read = JSON.parse(await tool.execute({ action: 'progress-read', id, day }, exec))
  assert.equal(read.progress.revision, 0)
  const write = JSON.parse(await tool.execute({ action: 'progress-write', id, day, text: '完成校对', revision: 0, requestId: randomUUID() }, exec))
  assert.equal(write.progress.text, '完成校对')
  assert.equal(write.progress.goalId, id)
  await assert.rejects(() => tool.execute({ action: 'progress-write', id, day, text: '覆盖', revision: 0, requestId: randomUUID() }, exec), /进度已更新/)
})

test('daily progress history is paginated by the original recorded day and excludes deleted records', async t => {
  const store = new Store(':memory:'); t.after(() => store.close())
  const service = new JournalService(store, {}, async () => [])
  const c = store.calendar, event = create(c).event
  assert.equal(c.carryGoals(Date.parse('2026-11-18T12:00:00+08:00')), 1)
  const copy = range(c, { from: '2026-11-18', to: '2026-11-19' }).items[0]
  const write = (id, day, revision, text) => service.browser('POST', '/calendar-progress-write', {
    id, day, revision, text, requestId: randomUUID(), calendarId: c.calendarId,
  })
  const list = (more = {}) => service.browser('GET', '/calendar-progress-history', {}, q({ id: copy.id, limit: '1', ...more }))
  await write(event.id, '2026-11-17', 0, '初稿')
  await write(copy.id, '2026-11-18', 0, '校对')
  const first = await list()
  assert.deepEqual(first.items.map(item => item.day), ['2026-11-18'])
  assert.equal(first.before, '2026-11-18')
  const second = await list({ before: first.before })
  assert.deepEqual(second.items.map(item => item.day), ['2026-11-17'])
  assert.equal(second.before, null)
  await write(copy.id, '2026-11-17', 1, '补充：完成初稿')
  const edited = await list({ before: first.before })
  assert.equal(edited.items[0].day, '2026-11-17')
  assert.equal(edited.items[0].text, '补充：完成初稿')
  await write(copy.id, '2026-11-18', 1, '')
  const after = await list()
  assert.equal(after.before, null)
  assert.deepEqual(after.items.map(item => item.day), ['2026-11-17'])
  assert.equal(c.goalProgress(event.id, '2026-11-18').progress.revision, 2)
})

test('calendar priorities normalize persisted events, receipts and changes; lists rank before pagination', t => {
  const c = fixture(t), day = '2026-11-17', requestId = randomUUID()
  const low = create(c, { priority: 'low', day: '2026-11-16', endDay: '2026-11-18' }, requestId).event
  // Simulate the three places a pre-upgrade create already persisted its old value.
  c.db.prepare("UPDATE calendar_events SET body=json_set(body,'$.priority','low') WHERE id=?").run(low.id)
  c.db.prepare("UPDATE calendar_changes SET body=json_set(body,'$.priority','low') WHERE event_id=?").run(low.id)
  c.db.prepare("UPDATE calendar_requests SET result=json_set(result,'$.event.priority','low') WHERE id=?").run(requestId)
  const normal = create(c).event, high = create(c, { priority: 'high' }).event
  const urgent = create(c, { priority: 'P0' }).event, other = create(c, { priority: 'P1' }).event
  assert.deepEqual(c.info().priorities, ['P0','P1','P2','P3'])
  assert.equal(c.get(low.id).priority, 'P3')
  assert.equal(c.changes(q()).changes[0].event.priority, 'P3')
  const replay = create(c, { priority: 'low', day: '2026-11-16', endDay: '2026-11-18' }, requestId)
  assert.equal(replay.replayed, true)
  assert.equal(replay.event.priority, 'P3')
  const page = options => range(c, { kind: 'goal', ...options }).items
  assert.deepEqual(page({limit: 2}).map(e => e.id), [urgent.id, high.id])
  assert.deepEqual(page({offset: 2}).map(e => e.priority), ['P1','P2','P3'])
  assert.deepEqual(c.dayGoals(day, 'Asia/Shanghai').map(e => e.priority), ['P0','P1','P1','P2','P3'])
  assert.deepEqual(calendarIcs(page({})).match(/PRIORITY:\d/g), ['PRIORITY:1','PRIORITY:3','PRIORITY:3','PRIORITY:5','PRIORITY:9'])
  const ids = [low.id, normal.id, other.id, high.id, urgent.id]
  const order = c.mutate('reorder', { requestId: randomUUID(), day, revision: 0, ids }).order
  assert.deepEqual(order.ids, [urgent.id, other.id, high.id, normal.id, low.id])
  update(c, low, { priority: 'P0' })
  assert.deepEqual(applyGoalOrder(page({}), ids).map(e => e.id), [low.id, urgent.id, other.id, high.id, normal.id])
  assert.throws(() => update(c, high, { priority: 'P9' }), /优先级/)
})

test('browser and unified AI calendar operations preserve legacy central writes and require P0 support', async t => {
  const store = new Store(':memory:'); t.after(() => store.close())
  const writes = []
  let upgraded = false
  const request = async (_connection, method, path, data) => {
    if (path === '/calendar-info') return upgraded ? store.calendar.info() : { calendarId: 'old' }
    assert.equal(method, 'POST')
    const value = data.event ?? data.patch
    assert.ok(['high','normal','low',...(upgraded ? ['P0'] : [])].includes(value.priority))
    writes.push(value.priority)
    return { event: { id: 'goal', ...value } }
  }
  const service = new JournalService(store, {}, async () => [], () => ({backend:'remote', remoteUrl:'https://calendar.example',remoteToken:'x'}), request)
  const entry = knowledgeEntry(new Map(calendarTools((...args) => service.calendar(...args)).map(tool => [tool.name, tool])))
  const exec = { agent: { session: { id: 'test' } }, signal: signal() }
  const call = args => entry.execute({ action: 'call', tool: 'knowledge_calendar', arguments: args }, exec).then(JSON.parse)
  assert.deepEqual((await call({ action:'info' })).priorities, ['P1','P2','P3'])
  const create = priority => call({ action:'create', requestId:randomUUID(), event:{title:'test', day:'2026-11-17', priority} })
  assert.equal((await create('P2')).event.priority, 'P2')
  const patch = priority => service.browser('POST', '/calendar-update', {requestId:randomUUID(), id:'goal', revision:1, patch:{priority}})
  assert.equal((await patch('P1')).event.priority, 'P1')
  assert.equal((await create('low')).event.priority, 'P3')
  await assert.rejects(create('P0'), /P0.*升级中央知识库/)
  await assert.rejects(patch('P0'), /P0.*升级中央知识库/)
  assert.deepEqual(writes, ['normal','high','low'])
  upgraded = true
  assert.equal((await create('P0')).event.priority, 'P0')
  assert.deepEqual(writes, ['normal','high','low','P0'])
})
