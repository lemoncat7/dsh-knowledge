import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = await readFile(new URL('../web/app.js', import.meta.url), 'utf8')
const parsed = ts.createSourceFile('app.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
function functions(names, values) {
  return runInNewContext(parsed.statements.filter(s => ts.isFunctionDeclaration(s) && names.includes(s.name?.text))
    .map(s => s.getText(parsed)).join('\n') + `\n({${names.join(',')}})`, { URLSearchParams, Map, Set, ...values })
}

test('loaded document groups start expanded and only user collapse hides them', () => {
  const view = { documentId: '', collapsedGroups: new Set(), knownGroups: new Set() }
  const detail = { documents: [], view }
  const state = { libraryDetail: detail }
  const { mergeDocumentSummaries, documentWorkspaceDocuments, setDocumentWorkspaceDocuments } = functions(
    ['mergeDocumentSummaries', 'documentWorkspaceDocuments', 'setDocumentWorkspaceDocuments'], { state },
  )
  const workspace = { kind: 'library', view }
  mergeDocumentSummaries(workspace, [{ id: 'd1', group: '开发规范与项目复盘' }], 'kb1', true)
  mergeDocumentSummaries(workspace, [{ id: 'd2', group: '开发规范与项目复盘' }], 'kb1', false)
  assert.equal(documentWorkspaceDocuments(workspace).length, 2)
  assert.equal(view.knownGroups.size, 1)
  assert.equal(view.collapsedGroups.size, 0, 'groups must be visible immediately after loading')
  const key = JSON.stringify(['kb1', '开发规范与项目复盘'])
  view.collapsedGroups.add(key)
  mergeDocumentSummaries(workspace, [{ id: 'd3', group: '开发规范与项目复盘' }], 'kb1', false)
  assert.ok(view.collapsedGroups.has(key), 'an explicit user collapse is retained')
})

test('a single mounted base expands and loads its documents on entering the console', async () => {
  const view = { knowledgeBaseId: '', documentId: '', editor: null, expandedBases: new Set() }
  const state = { mountContext: { sessionId: 's1', projectId: '' }, knowledgeBases: [], resolvedMounts: [], documents: [], documentView: view }
  const base = { id: 'kb1', status: 'active', name: '开发知识库' }
  const loaded = []
  const { loadDocuments } = functions(['loadDocuments'], {
    state,
    ensureKnowledgeBases: async () => [base],
    api: async () => [{ knowledgeBaseId: 'kb1' }],
    documentKnowledgeBases: bases => bases.filter(b => b.status === 'active'),
    sessionDocumentWorkspace: () => ({ kind: 'session', view }),
    loadDocumentPage: async (workspace, baseId, options) => {
      loaded.push([baseId, Boolean(options?.signal)])
      workspaceDocuments(workspace).push({ id: 'd1', knowledgeBaseId: baseId, group: '开发规范与项目复盘' })
    },
    documentWorkspaceDocuments: workspace => workspace.kind === 'library' ? state.libraryDetail.documents : state.documents,
  })
  function workspaceDocuments() { return state.documents }
  await loadDocuments(new AbortController().signal)
  assert.deepEqual(loaded, [['kb1', true]])
  assert.ok(view.expandedBases.has('kb1'), 'the only base must not stay collapsed')
  assert.equal(view.knowledgeBaseId, 'kb1')
})

test('查看知识 expands the base and loads its document page', async () => {
  const view = { expandedBases: new Set() }
  const detail = { knowledgeBaseId: '', documents: [], error: '', view }
  const state = { libraryDetail: detail, knowledgeBaseView: 'libraries' }
  const calls = []
  let renders = 0
  const { openKnowledgeBaseDocuments } = functions(['openKnowledgeBaseDocuments'], {
    state,
    libraryDetailRequest: 0,
    captureScrollPosition() {},
    createDocumentViewState: () => view,
    renderShell: () => { renders++ },
    libraryDocumentWorkspace: () => ({ kind: 'library', view }),
    loadDocumentPage: async (workspace, baseId, options) => { calls.push([baseId, options?.reset, workspace.view === view]) },
    window: { requestAnimationFrame: fn => fn() },
    document: { querySelector: () => ({ focus() {} }) },
  })
  await openKnowledgeBaseDocuments({ id: 'kb1' })
  assert.deepEqual(calls, [['kb1', true, true]])
  assert.ok(view.expandedBases.has('kb1'))
  assert.equal(renders, 2, 're-render after the page resolves')
})
