import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { registerKnowledgeApi } from '../lib/api.js'
import { contentHash } from '../lib/domain.js'
import { ExtractionCoordinator } from '../lib/extraction.js'
import { LocalKnowledgeProvider } from '../lib/local-provider.js'
import { RemoteKnowledgeProvider } from '../lib/remote-provider.js'
import { createReviewChange } from '../lib/web-change-review.js'

const draft = { title: '知识文档', group: '测试', type: 'procedure', scope: { kind: 'global' },
  confidence: .98, tags: [], knowledgeBaseId: 'default', body: '初始内容' }
const append = (target, body) => ({ action: 'update', targetId: target.id, change: { kind: 'append' },
  draft: { ...draft, title: target.title, body }, reason: '保留补充内容' })
const create = body => ({ action: 'create', draft: { ...draft, body }, reason: '记录文档' })
function fixture(t) {
  const local = new LocalKnowledgeProvider(':memory:')
  t.after(() => local.close())
  return local
}
async function remoteFixture(t) {
  const local = fixture(t)
  const logs = []
  let handler
  registerKnowledgeApi({ webServer: { register(route) { handler = route.handler; return () => {} } },
    logger: { error: message => logs.push(message) } }, local, '/api')
  const server = createServer((req, res) => void handler(req, res))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + '/api'
  const token = local.createApiToken('fixture', ['read', 'write', 'propose']).token
  const remote = new RemoteKnowledgeProvider({ url, token, timeoutMs: 15000 })
  t.after(async () => { await remote.close(); await new Promise(resolve => server.close(resolve)) })
  return { local, remote, logs, url, token }
}

test('old 49,913 character document merges through the remote API and 200,000 is inclusive', async t => {
  const { remote } = await remoteFixture(t)
  const entry = await remote.create({ ...draft, body: '原'.repeat(49_913) })
  const old = await remote.writeDirect(append(entry, '补'.repeat(100)), 'old:1')
  assert.equal(old.outcome, 'merged')
  assert.equal(old.entry.body.length, 50_015)
  const exact = await remote.writeDirect(append(entry, '新'.repeat(149_983)), 'exact:1')
  assert.equal(exact.outcome, 'merged')
  assert.equal(exact.entry.body.length, 200_000)
  assert.equal((await remote.writeDirect(append(entry, '新'.repeat(30)))).outcome, 'duplicate')
  assert.equal((await remote.listCandidates('pending', 10)).length, 0)
})

test('an oversized append preserves the delta, skips bulk approval, and replays exactly once', async t => {
  const { remote } = await remoteFixture(t)
  const entry = await remote.create({ ...draft, body: '原'.repeat(199_999) })
  const proposal = append(entry, '完整补充')
  const pending = await remote.writeDirect(proposal, 'retry:1')
  assert.equal(pending.candidate.status, 'pending')
  assert.equal(pending.candidate.action, 'update')
  assert.equal(pending.candidate.draft.body, '完整补充')
  assert.match(pending.candidate.reviewNote, /199999.*200005.*200000/)
  assert.equal((await remote.get(entry.id)).version, 1)
  assert.equal((await remote.writeDirect(proposal, 'retry:1')).candidate.id, pending.candidate.id)
  assert.equal((await remote.listCandidates('pending', 10)).length, 1)
  const batch = await remote.approvePendingBatch(10)
  assert.equal(batch.approved, 0)
  assert.equal(batch.remainingManual, 1)
  await remote.review(pending.candidate.id, { decision: 'approve', expectedVersion: 1 })
  const next = await remote.get(entry.id)
  assert.equal(next.version, 2)
  assert.equal(next.body, entry.body + '\n\n完整补充')
  await remote.writeDirect(proposal, 'retry:1')
  assert.equal((await remote.get(entry.id)).version, 2)
  const later = await remote.writeDirect(append(next, '再次补充'), 'retry:2')
  assert.equal(later.candidate.status, 'pending')
  await remote.review(later.candidate.id, { decision: 'reject' })
  assert.equal((await remote.get(entry.id)).version, 2)
})

test('over-limit revisions use the actual server text and can be approved or manually edited with version checks', async t => {
  const local = fixture(t)
  const entry = await local.create({ ...draft, body: '旧值' + '文'.repeat(199_998) })
  const proposal = { ...append(entry, 'untrusted partial preview'), change: {
    kind: 'revise', edits: [{ oldText: '旧值', newText: '已修改的值' }],
    baseHash: contentHash(entry), baseVersion: 1,
  } }
  const { candidate } = await local.writeDirect(proposal, 'revise:1')
  assert.match(candidate.reviewNote, /200003/)
  const [preview] = await local.listCandidates('pending', 10)
  assert.equal(preview.draft.body, '已修改的值' + '文'.repeat(199_998))
  await local.review(candidate.id, { decision: 'approve', expectedVersion: 1 })
  const applied = await local.get(entry.id)
  assert.equal(applied.body, preview.draft.body)
  const pending = await local.propose(append(applied, '补充'))
  assert.equal((await local.approvePendingBatch(5)).remainingManual, 1)
  const newer = await local.update(entry.id, { ...applied, body: applied.body + '同时编辑' })
  await assert.rejects(local.review(pending.id, { decision: 'approve', expectedVersion: applied.version }), { code: 'CONFLICT' })
  await assert.rejects(local.review(pending.id, { decision: 'approve', draft: applied, expectedVersion: applied.version }), { code: 'CONFLICT' })
  const edited = { ...newer, body: newer.body + '\n\n手动整理后的补充' }
  await local.review(pending.id, { decision: 'approve', draft: edited, expectedVersion: newer.version })
  assert.equal((await local.get(entry.id)).body, edited.body)
  assert.equal((await local.versions(entry.id)).length, 4)
})

test('long creates and implicit title matches require individual review and keep the original document id', async t => {
  const p = fixture(t)
  const large = create('知'.repeat(200_001))
  const first = await p.writeDirect(large, 'create:1')
  assert.equal(first.candidate.action, 'create')
  assert.match(first.candidate.reviewNote, /200001/)
  assert.equal((await p.approvePendingBatch(10)).approved, 0)
  await p.review(first.candidate.id, { decision: 'approve' })
  const [target] = (await p.list({ limit: 10 })).items
  const implicit = await p.writeDirect(create('另一个章节'), 'create:2')
  assert.equal(implicit.candidate.targetId, target.id)
  assert.equal(implicit.candidate.change.kind, 'append')
  await p.review(implicit.candidate.id, { decision: 'approve', expectedVersion: 1 })
  assert.equal((await p.get(target.id)).body, large.draft.body + '\n\n另一个章节')
  assert.equal((await p.list({ limit: 10 })).items.length, 1)
})

test('bulk review rechecks size after intervening growth without blocking unrelated candidates', async t => {
  const p = fixture(t)
  const entry = await p.create(draft)
  const pending = await p.propose(append(entry, '后续内容'))
  assert.equal(pending.reviewNote, undefined)
  await p.update(entry.id, { ...entry, body: '扩'.repeat(199_999) })
  await p.propose({ ...create('另一篇'), draft: { ...draft, title: '独立主题', body: '另一篇' } })
  const result = await p.approvePendingBatch(10)
  assert.equal(result.approved, 1)
  assert.equal(result.deferred, 1)
  assert.equal(result.remainingManual, 1)
  assert.equal(result.remainingReviewable, 0)
  assert.equal((await p.approvePendingBatch(10)).selected, 0)
  assert.equal((await p.get(entry.id)).version, 2)
  const [remaining] = await p.listCandidates('pending', 5)
  assert.equal(remaining.id, pending.id)
  assert.match(remaining.reviewNote, /200005/)
})

test('editing a new draft can exceed the limit, while a newly discovered merge still needs review', async t => {
  const p = fixture(t)
  const edited = { ...draft, body: '甲'.repeat(200_001) }
  const first = await p.propose(create('初稿'))
  const second = await p.propose(create('第二段'))
  const saved = await p.review(first.id, { decision: 'approve', draft: edited })
  assert.equal(saved.status, 'approved')
  const pending = await p.review(second.id, { decision: 'approve', draft: { ...draft, body: '第二段编辑版' } })
  assert.equal(pending.status, 'pending')
  assert.equal(pending.change.kind, 'append')
  assert.match(pending.reviewNote, /200009/)
  assert.equal((await p.get(pending.targetId)).body, edited.body)
  await p.review(second.id, { decision: 'approve', expectedVersion: 1 })
  assert.equal((await p.get(pending.targetId)).body, edited.body + '\n\n第二段编辑版')
})

test('very long changes keep every preview line without exhausting the argument stack', () => {
  const body = '文\n'.repeat(160_000) + '最后一行'
  const preview = createReviewChange('create', '', body)
  assert.equal(preview.after, body)
  assert.equal(preview.displayLines.length, 160_001)
  assert.equal(preview.displayLines.at(-1).text, '最后一行')
})

test('checkpoint retry completes as pending review and records the reason on the server', async t => {
  const { local, remote } = await remoteFixture(t)
  const entry = await local.create({ ...draft, body: '文'.repeat(200_000) })
  await local.upsertMount({ targetKind: 'session', targetId: 's', knowledgeBaseId: 'default',
    enabled: true, recallEnabled: true, writeMode: 'direct', includeTags: [], excludeTags: [], extractionInstructions: '' })
  const plan = [{ delivery: 'direct', proposal: append(entry, 'new section') }]
  const coordinator = new ExtractionCoordinator({ logger: { debug() {} } }, remote, {})
  t.after(() => coordinator.close())
  const snapshot = { sourceKey: 's:1', sessionId: 's', turn: 1, userText: '', assistantText: '', userTextTruncated: false }
  const result = await coordinator.runSnapshot(snapshot, new AbortController().signal, { load: () => plan, save: () => assert.fail('unexpected rebuild') })
  assert.equal(result.directCount, 0)
  assert.equal(result.auditCount, 1)
  const job = await remote.extractionJob('s:1')
  assert.equal(job.status, 'completed')
  assert.equal(job.completion.destinations[0].reviewReason, 'body-length')
  assert.equal(job.completion.destinations[0].disposition, 'pending-review')
})

test('unexpected write errors include the status and a matching log id, without echoing user data', async t => {
  const { local, remote, logs } = await remoteFixture(t)
  local.writeDirect = async () => { throw Object.assign(new Error('private server path /private/secret'), { code: 'ENOSPC' }) }
  await assert.rejects(remote.writeDirect(create('private document text')), error => {
    assert.equal(error.status, 500)
    assert.match(error.message, /直接回写失败.*HTTP 500/)
    assert.match(error.message, /存储空间不足/)
    const requestId = error.message.match(/[a-f0-9-]{36}/)?.[0]
    assert.ok(requestId && logs[0].includes(requestId))
    assert.doesNotMatch(error.message + logs.join(''), /private|secret/)
    return true
  })
})

test('review pages split large full documents at a cursor without splitting or dropping a candidate', async t => {
  const { local, url, token } = await remoteFixture(t)
  const targets = []
  for (let i = 0; i < 9; i++) {
    const entry = await local.create({ ...draft, title: '文档 ' + i, body: i + '文'.repeat(200_000) })
    targets.push(entry.id)
    const { candidate } = await local.writeDirect({
      ...append(entry, 'preview'), change: { kind: 'revise', baseHash: contentHash(entry), baseVersion: 1,
        edits: [{ oldText: String(i), newText: '更新' + i }] },
    }, 'page:' + i)
    assert.equal(candidate.status, 'pending')
  }
  const seen = []
  let cursor = '', pages = 0
  do {
    const response = await fetch(url + '/candidates?status=pending&limit=20&paged=1&includeTargets=1&cursor=' + encodeURIComponent(cursor),
      { headers: { authorization: 'Bearer ' + token } })
    assert.equal(response.status, 200)
    assert.ok(Number(response.headers.get('content-length')) < 10 * 1024 * 1024)
    const page = await response.json()
    assert.equal(page.total, 9)
    assert.ok(page.items.length)
    for (const candidate of page.items) {
      assert.equal(candidate.draft.body.length, 200_003)
      assert.equal(page.targets.find(entry => entry.id === candidate.targetId).body.length, 200_001)
      seen.push(candidate.targetId)
    }
    cursor = page.nextCursor
    pages++
    assert.ok(pages <= 9)
  } while (cursor)
  assert.ok(pages > 1)
  assert.deepEqual(seen.sort(), targets.sort())
})

test('remote manual edits over the old 1 MiB JSON ceiling stay readable and editable', async t => {
  const { remote } = await remoteFixture(t)
  const entry = await remote.create({ ...draft, body: '文'.repeat(360_000) })
  const { candidate } = await remote.writeDirect(append(entry, '完整结尾'), 'manual:1')
  const body = entry.body + '\n\n编辑后的结尾'
  await remote.review(candidate.id, { decision: 'approve', expectedVersion: 1, draft: { ...draft, body } })
  const saved = await remote.get(entry.id)
  assert.equal(saved.body.length, body.length)
  assert.ok(saved.body.endsWith('编辑后的结尾'))
})

test('coalescing two model sections keeps the entire text instead of silently cutting at 50k', async t => {
  const local = fixture(t)
  await local.upsertMount({ targetKind: 'session', targetId: 's', knowledgeBaseId: 'default',
    enabled: true, recallEnabled: true, writeMode: 'direct', includeTags: [], excludeTags: [], extractionInstructions: '' })
  const sections = ['甲'.repeat(30_000), '乙'.repeat(30_000) + '完整结尾']
  const coordinator = new ExtractionCoordinator({ logger: { debug() {} }, llm: {
    async *stream() {
      const candidates = sections.map(body => ({ ...draft, action: 'create', body, reason: '测试', retention: { durable: true, evidence: 'verified' } }))
      yield { type: 'text-delta', text: JSON.stringify({ candidates }) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  } }, local, { extractionMaxInputChars: 10000, extractionMaxTokens: 1000, extractionTimeoutMs: 5000, defaultScope: 'global' })
  t.after(() => coordinator.close())
  const snapshot = { sourceKey: 's:2', sessionId: 's', turn: 2, userText: '记录', assistantText: '正文', userTextTruncated: false, route: { provider: 'mock', model: 'mock' } }
  const result = await coordinator.runSnapshot(snapshot, new AbortController().signal)
  assert.equal(result.directCount, 1)
  const [saved] = (await local.list({ limit: 2 })).items
  assert.equal(saved.body.length, 60_006)
  assert.ok(saved.body.endsWith('完整结尾'))
})

test('legacy failures remain retryable and only their displayed text changes', async t => {
  const { WritebackQueue } = await import('../lib/writeback/queue.js')
  const queue = new WritebackQueue(':memory:', () => assert.fail('unexpected retry'))
  t.after(() => queue.close())
  const error = 'knowledge server rejected candidates/direct: internal knowledge API error'
  const view = JSON.stringify({ status: 'failed', summary: '失败', retryable: true, error })
  queue.db.prepare("INSERT INTO queue_jobs(source_key,session_id,status,view) VALUES('s:1','s','failed',?)").run(view)
  assert.match(queue.status('s:1').error, /未记录具体原因.*原客户端重试/)
  assert.equal(queue.status('s:1').retryable, true)
  assert.equal(queue.db.prepare("SELECT view FROM queue_jobs WHERE source_key='s:1'").get().view, view)
})
