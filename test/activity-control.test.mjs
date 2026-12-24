import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { KNOWLEDGE_ACTIVITY_PATH, registerKnowledgeActivityControl } from '../lib/activity-control.js'
import { KnowledgeNoteHandleCodec } from '../lib/note-reference-handle.js'

async function activityServer(provider, mentions) {
  let handler
  const ctx = {
    webServer: { register(route) { handler = route.handler; return () => {} } },
    get() { return undefined },
  }
  registerKnowledgeActivityControl(ctx, provider, mentions)
  const server = createServer((req, res) => void handler(req, res))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  return {
    url: `http://127.0.0.1:${address.port}${KNOWLEDGE_ACTIVITY_PATH}`,
    close: () => new Promise(resolve => {
      server.closeAllConnections()
      server.close(resolve)
    }),
  }
}

const base = {
  id: 'base-a', name: '项目资料', description: '', defaultTags: [], extractionInstructions: '',
  writebackPolicy: 'conservative', status: 'active', createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z',
}
const mount = {
  id: 'mount-a', targetKind: 'session', targetId: 'session-a', knowledgeBaseId: base.id,
  enabled: true, recallEnabled: true, writeMode: 'audit', includeTags: [], excludeTags: [], extractionInstructions: '',
  createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', base,
}
const document = {
  id: 'document-a', knowledgeBaseId: base.id, relPath: 'README.md', title: '项目说明', content: '# 项目说明\n\n正文',
  entryCount: 1, contentHash: 'abc', documentState: 'open', createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z',
}
const note = {
  id: `note_${'a'.repeat(32)}`, parentId: null, kind: 'document', name: '设计记录.md', mediaType: 'text/markdown',
  editable: true, size: 24, sha256: 'def', version: 2, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-02T00:00:00Z',
}

test('note mentions include editable uploads and issue fresh session-bound handles without reading content', async t => {
  const codec = new KnowledgeNoteHandleCodec(Buffer.alloc(32, 1))
  let sourceKey = 'a'.repeat(64), current = note
  const upload = { ...note, id: `note_${'b'.repeat(32)}`, kind: 'file', name: '上传设计.md' }
  const binary = { ...note, id: `note_${'c'.repeat(32)}`, kind: 'file', name: '设计附件.pdf', mediaType: 'application/pdf', editable: false }
  const folder = { ...note, id: `note_${'d'.repeat(32)}`, kind: 'folder', name: '设计目录', mediaType: null, editable: false }
  const requests = []
  const server = await activityServer({
    async listNotes(request) { requests.push(request); return [note, upload, binary, folder] },
    async getNote(id) { return id === note.id ? current : id === upload.id ? upload : id === binary.id ? binary : id === folder.id ? folder : undefined },
    async readNote() { assert.fail('mentions must not read full note content') },
    async resolveMounts() { assert.fail('note mentions must not require knowledge mounts') },
  }, { codec, sourceKey: () => sourceKey })
  t.after(server.close)
  const headers = { 'x-dsh-knowledge-client': 'conversation-web' }
  const path = `${server.url}/note-mentions?sessionId=session-a&q=设计`
  const result = await (await fetch(path, { headers })).json()
  assert.equal(result.items.length, 2)
  assert.equal(result.items[0].id, note.id)
  assert.equal(result.items[0].parent, '根目录')
  assert.equal(result.items[1].id, upload.id)
  assert.deepEqual(requests[0], { query: '设计', editableOnly: true, recursive: true, limit: 20 })
  assert.equal(JSON.stringify(result).includes('n1.'), false)
  current = { ...note, name: '重新命名.md' }
  const refUrl = `${server.url}/note-mentions/${note.id}?sessionId=session-a&sourceKey=${sourceKey}`
  const serialized = await (await fetch(refUrl, { headers })).json()
  assert.match(serialized.text, /重新命名/)
  const handle = serialized.text.match(/noteHandle: (n1\.[\w.-]+)/)[1]
  assert.equal(codec.decode(handle, 'session-a').noteId, note.id)
  assert.throws(() => codec.decode(handle, 'session-b'), /does not belong/)
  assert.match(serialized.text, /不授权修改或删除/)
  const uploadRef = await (await fetch(`${server.url}/note-mentions/${upload.id}?sessionId=session-a&sourceKey=${sourceKey}`, { headers })).json()
  assert.equal(codec.decode(uploadRef.text.match(/noteHandle: (n1\.[\w.-]+)/)[1], 'session-a').noteId, upload.id)
  for (const blocked of [binary, folder]) {
    assert.equal((await fetch(`${server.url}/note-mentions/${blocked.id}?sessionId=session-a&sourceKey=${sourceKey}`, { headers })).status, 404)
  }
  assert.equal((await fetch(path)).status, 401)
  assert.equal((await fetch(path, { headers: { ...headers, origin: 'https://attacker.example', 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.equal((await fetch(refUrl, { method: 'POST', headers })).status, 405)
  current = undefined
  assert.equal((await fetch(refUrl, { headers })).status, 404)
  sourceKey = 'b'.repeat(64)
  assert.equal((await fetch(refUrl, { headers })).status, 409)
})

test('activity control exposes only mounted documents to the conversation panel', async (t) => {
  const indexRequests = []
  const server = await activityServer({
    async resolveMounts(sessionId, projectId) {
      assert.equal(sessionId, 'session-a')
      assert.equal(projectId, '/workspace/demo')
      return [mount]
    },
    async listDocumentIndex(request) {
      indexRequests.push(request)
      return { items: [{ ...document, content: undefined }].map(({ content, ...item }) => item), total: 1 }
    },
    async getDocument(id) { return id === document.id ? document : { ...document, id, knowledgeBaseId: 'base-secret' } },
    async getDocumentRevision(id) { return this.getDocument(id) },
  })
  t.after(server.close)
  const headers = { 'x-dsh-knowledge-client': 'conversation-web' }
  const scope = 'sessionId=session-a&projectId=%2Fworkspace%2Fdemo'

  assert.equal((await fetch(`${server.url}/mounts?${scope}`)).status, 401)
  const mounts = await (await fetch(`${server.url}/mounts?${scope}`, { headers })).json()
  assert.equal(mounts[0].base.name, '项目资料')

  const index = await (await fetch(`${server.url}/documents?${scope}&knowledgeBaseId=base-a&q=%E9%A1%B9%E7%9B%AE`, { headers })).json()
  assert.equal(index.items[0].id, document.id)
  assert.deepEqual(indexRequests[0].knowledgeBaseIds, ['base-a'])
  assert.equal(indexRequests[0].query, '项目')

  const readable = await fetch(`${server.url}/documents/document-a?${scope}`, { headers })
  assert.equal(readable.status, 200)
  assert.equal((await readable.json()).content, document.content)
  const revision = `${server.url}/documents/document-a/revision?${scope}`
  assert.equal((await fetch(revision)).status, 401)
  assert.deepEqual(await (await fetch(revision, { headers })).json(), { version: document.contentHash, updatedAt: document.updatedAt })
  assert.equal((await fetch(`${server.url}/documents/document-secret/revision?${scope}`, { headers })).status, 404)
  assert.equal((await fetch(`${server.url}/documents/document-secret?${scope}`, { headers })).status, 404)
  assert.equal((await fetch(`${server.url}/documents/document-a?${scope}`, { method: 'POST', headers })).status, 405)
  assert.equal((await fetch(`${server.url}/mounts?${scope}`, {
    headers: { ...headers, origin: 'https://attacker.example', 'sec-fetch-site': 'cross-site' },
  })).status, 403)
})

test('activity control browses and reads notes without widening its read-only boundary', async (t) => {
  let resolvedMounts = false
  let reads = 0
  const server = await activityServer({
    async resolveMounts() { resolvedMounts = true; return [] },
    async listNotes(request) {
      assert.deepEqual(request, { parentId: null, limit: 200 })
      return [note]
    },
    async getNote(id) { return id === note.id ? note : undefined },
    async readNote() { reads++; return { node: note, content: Buffer.from('# 设计记录\n\n正文') } },
  })
  t.after(server.close)
  const headers = { 'x-dsh-knowledge-client': 'conversation-web' }
  const scope = 'sessionId=session-a'

  const index = await (await fetch(`${server.url}/notes?${scope}`, { headers })).json()
  assert.equal(index[0].name, note.name)
  assert.equal(resolvedMounts, false)

  const revision = `${server.url}/notes/${note.id}/revision?${scope}`
  assert.deepEqual(await (await fetch(revision, { headers })).json(), { version: note.version, updatedAt: note.updatedAt })
  assert.equal((await fetch(revision, { method: 'POST', headers })).status, 405)
  assert.equal(reads, 0)
  const content = await (await fetch(`${server.url}/notes/${note.id}/content?${scope}`, { headers })).json()
  assert.equal(content.content, '# 设计记录\n\n正文')
  assert.equal((await fetch(`${server.url}/notes/${note.id}/content?${scope}`, { method: 'POST', headers })).status, 405)
})

test('sidebar revision checks enforce preview limits and recover from upstream network errors', async t => {
  let current
  const server = await activityServer({
    async getNote() {
      if (current === 'offline') throw Object.assign(new Error('private upstream detail'), { status: 0 })
      return current
    },
    async readNote() { assert.fail('revision checks must not load note contents') },
  })
  t.after(server.close)
  const check = () => fetch(`${server.url}/notes/${note.id}/revision?sessionId=session-a`, { headers: { 'x-dsh-knowledge-client': 'conversation-web' } })
  assert.equal((await check()).status, 404)
  current = { ...note, size: 2 * 1024 * 1024 + 1 }
  assert.equal((await check()).status, 413)
  current = { ...note, kind: 'folder' }
  assert.equal((await check()).status, 415)
  current = 'offline'
  const offline = await check()
  assert.equal(offline.status, 500)
  assert.doesNotMatch(await offline.text(), /private upstream/)
  current = note
  assert.equal((await check()).status, 200)
})

test('activity control never falls back to all documents when a session has no mounts', async (t) => {
  let listed = false
  const server = await activityServer({
    async resolveMounts() { return [] },
    async listDocumentIndex() { listed = true; return { items: [document], total: 1 } },
    async getDocument() { return document },
  })
  t.after(server.close)
  const headers = { 'x-dsh-knowledge-client': 'conversation-web' }
  const response = await fetch(`${server.url}/documents?sessionId=empty`, { headers })
  assert.deepEqual(await response.json(), { items: [], total: 0 })
  assert.equal(listed, false)
  assert.equal((await fetch(`${server.url}/documents/document-a?sessionId=empty`, { headers })).status, 404)
})
