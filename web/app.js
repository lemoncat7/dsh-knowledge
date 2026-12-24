const API_BASE = document.querySelector('meta[name="dsh-knowledge-api"]')?.content || '/knowledge-api/v1'
const AUTH_MODE = document.querySelector('meta[name="dsh-knowledge-auth-mode"]')?.content || 'bearer'
const WEB_PATH = document.querySelector('meta[name="dsh-knowledge-web"]')?.content || '/knowledge'
const ASSET_VERSION = document.querySelector('meta[name="dsh-knowledge-asset-version"]')?.content || ''
const moduleUrl = name => `./${name}.js${ASSET_VERSION ? `?v=${encodeURIComponent(ASSET_VERSION)}` : ''}`
const [apiModule, themeModule, uiModule, dialogModule, selectModule, documentActionsModule, groupsModule, baseGroupsModule, syncModule, lazyModule, infiniteModule, stepsModule, shellModule] = await Promise.all([
  import(moduleUrl('api-client')),
  import(moduleUrl('host-theme')),
  import(moduleUrl('ui-primitives')),
  import(moduleUrl('dialogs')),
  import(moduleUrl('select-control')),
  import(moduleUrl('document-actions')),
  import(moduleUrl('document-groups')),
  import(moduleUrl('base-groups')),
  import(moduleUrl('document-sync')),
  import(moduleUrl('lazy-resources')),
  import(moduleUrl('infinite-scroll')),
  import(moduleUrl('dialog-steps')),
  import(moduleUrl('workspace-shell')),
])
const { createApiClient } = apiModule
const { installHostThemeBridge } = themeModule
const { actionButton, badge, createToastPresenter, element, interfaceIcon, paneToggleButton, activateDropRegion, clearDropRegions, leaveDropRegion } = uiModule
const { renderMenu: renderDocumentMenu, closeMenus: closeDocumentMenus } = documentActionsModule.createDocumentMenuPresenter(uiModule)
const { createDocumentGroupField, renderDocumentGroups: renderRawDocumentGroups, openDocumentGroupOrganizer } = groupsModule
const renderDocumentGroups = options => renderRawDocumentGroups({ ...options, activateDropRegion, leaveDropRegion })
const { createBaseGroups, knowledgeBasePathLabel, sortKnowledgeBasesByGroup } = baseGroupsModule
const { createDocumentSync } = syncModule
const resources = lazyModule.createLazyResources({ moduleUrl, scriptUrl: name => `${WEB_PATH.replace(/\/$/, '')}/${name}.js${ASSET_VERSION ? `?v=${encodeURIComponent(ASSET_VERSION)}` : ''}` })
const loadMarkdownPreview = () => resources.script('markdown-preview', 'DshKnowledgeMarkdown')
const loadChangeReview = () => resources.script('change-review', 'DshKnowledgeReview')
let readModelCatalog
let createWritebackWorkspace
let createWorklogWorkspace
let createRecallWorkspace
let recallWorkspace
let createRetrievalIndexStatus
let retrievalIndexStatus
let citationNavigation
const recallFilters = {}
let baseGroups
let writebackWorkspace
let worklogWorkspace
const TOKEN_KEY = 'dsh-knowledge.session-token'
const TYPES = ['preference', 'fact', 'decision', 'procedure', 'lesson']
const TYPE_LABELS = { preference: '偏好', fact: '事实', decision: '决策', procedure: '流程', lesson: '经验' }
const ACTION_LABELS = { create: '新增', update: '更新', conflict: '冲突' }
const STATUS_LABELS = { active: '生效中', archived: '已归档', pending: '待审核', approved: '已通过', rejected: '已拒绝' }
const CHANGE_LABELS = { create: '创建', update: '更新', archive: '归档', restore: '恢复' }
const WRITE_MODE_LABELS = { none: '仅召回', audit: '审核写入', direct: '直接写入' }
const EVIDENCE_LABELS = { explicit: '用户明确', verified: '结果已验证', inferred: '模型推断' }
const DOCUMENT_STATE_LABELS = { open: '进行中', resolved: '已解决', complete: '已收集完成' }
const DOCUMENT_LAYOUT_KEY = 'dsh-knowledge.document-layout'
const KNOWLEDGE_DOCUMENT_DRAG_TYPE = 'application/x-dsh-knowledge-document-id'
const NOTE_MAX_FILE_SIZE = 64 * 1024 * 1024
const AUTO_BODY_CHARS = Number(document.querySelector('meta[name="dsh-knowledge-auto-chars"]')?.content)
function bodySizeLabel(text) {
  const length = text.trim().length
  return `${length.toLocaleString('zh-CN')} 字符${length > AUTO_BODY_CHARS ? ' · 超出自动回写上限，可手动保存' : ''}`
}
const pageParams = new URLSearchParams(location.search)
if (!pageParams.has('citation') && location.pathname.startsWith(`${WEB_PATH.replace(/\/$/, '')}/cite/`)) {
  try { pageParams.set('citation', decodeURIComponent(location.pathname.split('/cite/').slice(1).join('/cite/'))) }
  catch { pageParams.set('citation', '') }
}
const initialKnowledgeBaseId = pageParams.get('knowledgeBaseId')?.trim() || ''
const initialDocumentId = pageParams.get('documentId')?.trim() || ''
let pendingCitation = pageParams.get('citation')
const initialView = ['notes', 'writeback', 'candidates', 'worklog', 'calendar', 'recall'].includes(pageParams.get('view')) ? pageParams.get('view') : 'entries'
const initialNoteId = pageParams.get('noteId')?.trim() || ''
const mountContext = {
  sessionId: pageParams.get('sessionId')?.trim() || '',
  projectId: pageParams.get('projectId')?.trim() || '',
}
const app = document.querySelector('#app')
const toastRegion = document.querySelector('#toast-region')
const showToast = createToastPresenter(toastRegion)
let fieldSequence = 0
const { openConfirm, openSheet, openModal } = dialogModule.createDialogPresenter({ element, actionButton, interfaceIcon, showToast, friendlyError, createDialogSteps: stepsModule.createDialogSteps })
selectModule.installSelectControls()
const savedDocumentLayout = readDocumentLayout()

function createDocumentViewState(overrides = {}) {
  return {
    knowledgeBaseId: '', documentId: '', query: '', mode: 'preview', treeOpen: false,
    expandedBases: new Set(), documentPages: new Map(),
    collapsedGroups: new Set(), knownGroups: new Set(),
    searchResults: [], searchNextCursor: '', searchTotal: 0, searchLoading: false, searchError: '', searchRequest: 0,
    editor: null, editorLoading: false, loadingDocumentId: '', ...overrides,
  }
}

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || '',
  view: initialView,
  menuOpen: false,
  stats: null,
  overview: null,
  knowledgeBases: [],
  knowledgeBaseView: 'libraries',
  knowledgeBaseQuery: '',
  mounts: [],
  resolvedMounts: [],
  mountContext,
  mountManager: {
    targetKind: mountContext.sessionId ? 'session' : 'project',
    query: '',
    filter: 'all',
    selectedIds: new Set(),
  },
  entries: [],
  nextCursor: null,
  entryFilters: { query: '', type: '', status: 'active', projectId: '', knowledgeBaseId: '' },
  documents: [],
  documentView: createDocumentViewState({
    knowledgeBaseId: initialKnowledgeBaseId,
    documentId: initialDocumentId,
    sidebarHidden: savedDocumentLayout.sidebarHidden,
    sidebarWidth: savedDocumentLayout.sidebarWidth,
  }),
  libraryDetail: {
    knowledgeBaseId: '',
    documents: [],
    error: '',
    view: createDocumentViewState(),
  },
  candidates: [],
  candidateCounts: null,
  candidateTargets: new Map(),
  candidateStatus: 'pending',
  candidatePage: { nextCursor: '', total: 0, counts: null, loading: false, error: '' },
  candidateBatchRunning: false,
  settings: { writebackPolicy: 'conservative', updatedAt: '' },
  modelCatalog: null,
  settingsSaving: false,
  tokens: [],
  notes: {
    children: new Map(), loadedFolders: new Set(), expandedFolders: new Set(),
    selectedId: initialNoteId, selectedNode: null, currentFolderId: null, breadcrumbs: [],
    content: '', draft: '', dirty: false, assetUrl: '', query: '', searchResults: [],
    transfer: null, loadingNodeId: '', shares: [], shareError: '', browserOpen: false,
  },
  service: { publicApiEnabled: false, publicApiPrefix: '/knowledge-api/v1', remote: false },
  scrollPositions: new Map(),
  loading: false,
  loadingPhase: '',
  loadingProgress: 0,
  error: '',
}

let scrollRestoreFrame = 0
let navigationController = null
let navigationRequest = 0
let candidateCountController = null
let candidateCountUpdatedAt = 0
let candidateCountAttemptAt = 0
let navigationSave = Promise.resolve(true)
let libraryDetailRequest = 0
let documentSearchTimer = 0
let documentSearchController = null
let noteSearchTimer = 0
let noteSearchController = null
let noteSearchRequest = 0
let markdownEditorHandle = null
let noteEditorLoader = null
let markdownEditorMountRequest = 0
let plainTextEditorHandle = null
let plainTextEditorMountRequest = 0
let noteTransferFrame = 0
let noteTransferSequence = 0
let noteSelectionRequest = 0
let knowledgeDocumentDrag = null
let movingDocumentId = ''
let disposeInfiniteScroll = () => {}
const notePages = new Map()
let noteSearchPage = { nextCursor: '', total: 0, loading: false, error: '' }
let routeFeedbackTimer = 0

function readDocumentLayout() {
  const fallback = {
    sidebarHidden: false,
    sidebarWidth: 214,
  }
  try {
    const value = JSON.parse(localStorage.getItem(DOCUMENT_LAYOUT_KEY) || '{}')
    return {
      sidebarHidden: value.sidebarHidden === true,
      sidebarWidth: clampNumber(value.sidebarWidth, 190, 340, fallback.sidebarWidth),
    }
  } catch { return fallback }
}

function saveDocumentLayout() {
  try {
    localStorage.setItem(DOCUMENT_LAYOUT_KEY, JSON.stringify({
      sidebarHidden: state.documentView.sidebarHidden,
      sidebarWidth: state.documentView.sidebarWidth,
    }))
  } catch {}
}

function clampNumber(value, minimum, maximum, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, Math.round(number))) : fallback
}

function captureScrollPosition() {
  // A fast response can render again before the previous frame restores the scroll.
  // Do not replace that saved position with the newly mounted container's zero.
  if (scrollRestoreFrame) return
  const shell = app.querySelector('.app-shell[data-view]')
  if (!shell || shell.dataset.loading === 'true') return
  const regions = {}
  shell.querySelectorAll('[data-scroll-key]').forEach(node => {
    const key = node.getAttribute('data-scroll-key')
    if (key) regions[key] = { left: node.scrollLeft, top: node.scrollTop }
  })
  state.scrollPositions.set(shell.dataset.scrollState || shell.dataset.view, {
    window: { left: window.scrollX, top: window.scrollY },
    regions,
  })
}

function currentScrollState() {
  if (state.view === 'candidates') return `candidates:${state.candidateStatus}`
  return state.view === 'bases' ? `bases:${state.knowledgeBaseView}` : state.view
}

function restoreScrollPosition(view) {
  if (scrollRestoreFrame) window.cancelAnimationFrame(scrollRestoreFrame)
  scrollRestoreFrame = 0
  if (state.loading) return
  const saved = state.scrollPositions.get(view)
  if (!saved) return
  scrollRestoreFrame = window.requestAnimationFrame(() => {
    window.scrollTo(saved.window.left, saved.window.top)
    app.querySelectorAll('[data-scroll-key]').forEach(node => {
      const position = saved.regions[node.getAttribute('data-scroll-key')]
      if (!position) return
      node.scrollLeft = position.left
      node.scrollTop = position.top
    })
    scrollRestoreFrame = 0
  })
}

const { api, binaryRequest, binaryUploadRequest } = createApiClient({
  apiBase: API_BASE,
  authMode: AUTH_MODE,
  getToken: () => state.token,
})

async function boot() {
  if (AUTH_MODE === 'same-origin') {
    state.token = ''
    // Connection chrome must not block or remount the active workspace.
    void api('service').then(service => {
      state.service = service
      document.querySelector('.sidebar')?.replaceWith(renderSidebar())
    }).catch(() => {})
    await navigate(initialView)
    return
  }
  if (!state.token) {
    renderLogin()
    return
  }
  try {
    state.knowledgeBases = await api('knowledge-bases')
    await navigate(initialView)
  } catch (error) {
    sessionStorage.removeItem(TOKEN_KEY)
    state.token = ''
    renderLogin(error.status === 401 ? '令牌无效或已被撤销，请重新输入。' : '暂时无法连接知识库。')
  }
}

function renderLogin(message = '') {
  const tokenInput = element('input', {
    class: 'input', type: 'password', name: 'token', autocomplete: 'current-password',
    placeholder: '输入管理员或只读访问令牌', required: true, autofocus: true,
  })
  const error = element('p', { class: 'login-error', role: 'alert' }, message)
  const submit = actionButton('连接知识库', () => form.requestSubmit(), 'primary')
  const form = element('form', {
    onSubmit: async (event) => {
      event.preventDefault()
      const token = tokenInput.value.trim()
      if (!token) return
      submit.disabled = true
      submit.textContent = '正在连接…'
      error.textContent = ''
      state.token = token
      try {
        await api('entries?limit=1')
        sessionStorage.setItem(TOKEN_KEY, token)
        await navigate(initialView)
      } catch (requestError) {
        state.token = ''
        error.textContent = requestError.status === 401 ? '令牌无效或已被撤销。' : '连接失败，请检查服务状态后重试。'
        submit.disabled = false
        submit.textContent = '连接知识库'
        tokenInput.focus()
      }
    },
  },
  element('div', { class: 'field' },
    element('label', { for: 'login-token' }, '访问令牌'),
    Object.assign(tokenInput, { id: 'login-token' }),
    element('span', { class: 'field-hint' }, '令牌仅保存在当前浏览器标签页，关闭后自动清除。'),
  ), error, submit)

  app.replaceChildren(element('main', { class: 'login-page' }, element('section', { class: 'login-card', 'aria-labelledby': 'login-title' },
    element('div', { class: 'brand-mark', 'aria-hidden': 'true' }, 'K'),
    element('h1', { id: 'login-title' }, 'DSH 知识库'),
    element('p', {}, '管理对话中沉淀的长期知识与 AI 提取候选。'),
    form,
  )))
}

function signOut() {
  retrievalIndexStatus?.dispose()
  retrievalIndexStatus = undefined
  recallWorkspace?.dispose()
  recallWorkspace = undefined
  candidateCountController?.abort()
  candidateCountController = null
  candidateCountUpdatedAt = 0
  candidateCountAttemptAt = 0
  state.candidateCounts = null
  state.candidatePage = { nextCursor: '', total: 0, counts: null, loading: false, error: '' }
  navigationRequest += 1
  navigationController?.abort()
  navigationController = null
  window.clearTimeout(routeFeedbackTimer)
  routeFeedbackTimer = 0
  state.loading = false
  worklogWorkspace?.dispose()
  worklogWorkspace = undefined
  writebackWorkspace?.dispose()
  writebackWorkspace = undefined
  disposeInfiniteScroll()
  notePages.clear()
  cancelPendingSearches()
  releaseNoteEditors()
  releaseNoteAsset()
  sessionStorage.removeItem(TOKEN_KEY)
  Object.assign(state, { token: '', stats: null, overview: null, knowledgeBases: [], mounts: [], resolvedMounts: [], entries: [], documents: [], candidates: [], candidateTargets: new Map(), settings: { writebackPolicy: 'conservative', updatedAt: '' }, tokens: [] })
  state.notes = { children: new Map(), loadedFolders: new Set(), expandedFolders: new Set(), selectedId: '', selectedNode: null, currentFolderId: null, breadcrumbs: [], content: '', draft: '', dirty: false, assetUrl: '', query: '', searchResults: [], transfer: null, loadingNodeId: '', shares: [], shareError: '', browserOpen: false }
  if (AUTH_MODE === 'same-origin') void boot()
  else renderLogin()
}

async function navigate(view) {
  const request = ++navigationRequest
  navigationSave = navigationSave.then(() => saveBeforeNavigation(), () => saveBeforeNavigation())
  if (!await navigationSave || request !== navigationRequest) return
  cancelPendingSearches()
  navigationController?.abort()
  const controller = new AbortController()
  navigationController = controller
  const previousView = state.view
  captureScrollPosition()
  if (view === 'bases' && previousView !== 'bases' && state.knowledgeBaseView === 'detail') {
    state.knowledgeBaseView = 'libraries'
  }
  state.view = view
  state.menuOpen = false
  state.loading = true
  state.loadingPhase = loadingPhaseForView(view)
  state.loadingProgress = .12
  state.error = ''
  renderShell()
  if (view !== 'candidates') void refreshCandidateCount()
  try {
    if (view === 'writeback') ({ createWritebackWorkspace } = await resources.module('writeback-workspace'))
    if (view === 'worklog' || view === 'calendar') ({ createWorklogWorkspace } = await resources.module('worklog-workspace'))
    if (view === 'recall') ({ createRecallWorkspace } = await resources.module('recall-workspace'))
    if (view === 'entries' && pendingCitation !== null) {
      citationNavigation = await resources.module('citation-navigation')
      const ref = await citationNavigation.resolveCitation(pendingCitation, controller.signal)
      if (controller.signal.aborted) return
      Object.assign(state.mountContext, { sessionId: ref.sessionId, projectId: ref.projectId || '' })
      Object.assign(state.documentView, { knowledgeBaseId: ref.knowledgeBaseId, documentId: ref.documentId, citation: ref, citationPositioned: false })
      pendingCitation = null
    }
    if (view === 'candidates') await Promise.all([loadChangeReview(), loadMarkdownPreview()])
    if (controller.signal.aborted) return
    if (view === 'overview') await loadOverview(controller.signal)
    if (view === 'bases') await loadKnowledgeBasesPage(controller.signal)
    if (view === 'entries') await loadDocuments(controller.signal, (label, progress) => updateLoadingPhase(request, label, progress))
    if (view === 'candidates') await loadCandidates(controller.signal)
    if (view === 'notes') await loadNotes(controller.signal, (label, progress) => updateLoadingPhase(request, label, progress))
    if (view === 'shares') await loadNoteShares(controller.signal)
    if (view === 'tokens') await loadTokens(controller.signal)
  } catch (error) {
    if (controller.signal.aborted) return
    if (error.status === 401 && AUTH_MODE === 'bearer') return signOut()
    state.error = friendlyError(error)
  } finally {
    if (navigationController !== controller) return
    state.loading = false
    state.loadingPhase = ''
    state.loadingProgress = 1
    renderShell()
  }
}

function cancelPendingSearches() {
  state.documentView.searchRequest += 1
  state.libraryDetail.view.searchRequest += 1
  noteSearchRequest += 1
  window.clearTimeout(documentSearchTimer)
  window.clearTimeout(noteSearchTimer)
  documentSearchController?.abort()
  noteSearchController?.abort()
  documentSearchController = null
  noteSearchController = null
  documentSearchTimer = 0
  noteSearchTimer = 0
}

function loadingPhaseForView(view) {
  return ({
    overview: '正在汇总知识活动', bases: '正在读取知识库配置', entries: '正在读取知识目录',
    notes: '正在读取笔记目录', shares: '正在读取分享列表', candidates: '正在准备审核队列', tokens: '正在读取访问权限',
  })[view] || '正在准备工作区'
}

function updateLoadingPhase(request, label, progress) {
  if (request !== navigationRequest || !state.loading) return
  state.loadingPhase = label
  state.loadingProgress = Math.max(0, Math.min(1, progress))
  const pendingLabel = app.querySelector('.route-pending-label')
  if (pendingLabel) pendingLabel.textContent = label
  const progressNode = document.querySelector('.route-progress')
  progressNode?.setAttribute('aria-label', label)
  progressNode?.setAttribute('aria-valuenow', String(Math.round(state.loadingProgress * 100)))
  progressNode?.firstElementChild?.style.setProperty('--route-progress', String(state.loadingProgress))
}

async function saveBeforeNavigation() {
  if (state.view === 'notes' && (state.notes.dirty || state.notes.titleDirty || state.notes.renaming)) return saveNoteDocument()
  return saveBeforeLeavingDocument()
}

async function saveBeforeLeavingDocument() {
  const workspace = activeDocumentWorkspace()
  const editor = workspace?.view.editor
  if (!workspace || !editor?.dirty) return true
  const emptyDraft = editor.isNew && !editor.title.trim() && !editor.body.trim()
  if (emptyDraft) {
    workspace.view.editor = null
    workspace.view.documentId = ''
    return true
  }
  return saveDocumentEditor(workspace)
}

async function refreshStats(signal) {
  state.stats = await api('stats', { signal })
}

// Counts never load candidate bodies, target documents or review UI assets.
// Patch only the badge: background completion must not remount an editor.
function setCandidateCounts(counts) {
  if (!counts || !['pending', 'approved', 'rejected'].every(key => Number.isSafeInteger(counts[key]) && counts[key] >= 0)) return
  candidateCountController?.abort()
  candidateCountController = null
  state.candidateCounts = counts
  candidateCountUpdatedAt = Date.now()
  updateCandidateCountBadge()
}

function updateCandidateCountBadge() {
  const badge = app.querySelector('[data-review-pending-count]')
  if (!badge) return
  const pending = state.candidateCounts?.pending
  badge.hidden = false
  badge.textContent = pending === undefined ? '—' : String(pending)
  badge.setAttribute('aria-label', pending === undefined ? '待审核数量暂未获取' : `${pending} 条待审核`)
  badge.title = pending === undefined ? '待审核数量暂未获取；进入审核时重试' : `${pending} 条待审核`
}

async function refreshCandidateCount() {
  if (document.hidden || (AUTH_MODE === 'bearer' && !state.token) || candidateCountController) return
  if (Date.now() - Math.max(candidateCountUpdatedAt, candidateCountAttemptAt) < 30000) return
  const controller = new AbortController()
  candidateCountController = controller
  candidateCountAttemptAt = Date.now()
  const timeout = window.setTimeout(() => controller.abort(), 10000)
  try {
    const counts = await api('candidates/counts', { signal: controller.signal })
    if (candidateCountController === controller && !controller.signal.aborted) setCandidateCounts(counts)
  } catch {
    // Optional navigation metadata must not fail the active page or clear a known count.
    if (candidateCountController === controller) updateCandidateCountBadge()
  } finally {
    window.clearTimeout(timeout)
    if (candidateCountController === controller) candidateCountController = null
  }
}

async function ensureKnowledgeBases(force = false, signal) {
  if (force || state.knowledgeBases.length === 0) state.knowledgeBases = await api('knowledge-bases', { signal })
  return state.knowledgeBases
}

async function loadKnowledgeBasesPage(signal) {
  const options = { signal }
  const requests = [api('knowledge-bases', options), api('mounts', options), api('settings', options), api('service', options)]
  if (state.mountContext.sessionId) {
    const params = new URLSearchParams({ sessionId: state.mountContext.sessionId })
    if (state.mountContext.projectId) params.set('projectId', state.mountContext.projectId)
    requests.push(api(`mounts/resolve?${params}`, options))
  }
  const [bases, mounts, settings, service, resolved = []] = await Promise.all(requests)
  state.knowledgeBases = bases
  state.mounts = mounts
  state.settings = settings
  state.service = service
  state.resolvedMounts = resolved
}

async function loadOverview(signal) {
  const options = { signal }
  const [stats, recent, pending, bases] = await Promise.all([
    api('stats', options),
    api('entries?status=active&limit=6', options),
    api('candidates?status=pending&limit=5', options),
    api('knowledge-bases', options),
  ])
  state.stats = stats
  state.knowledgeBases = bases
  state.overview = { recent: recent.items, pending }
  setCandidateCounts(stats.candidates)
}

async function loadEntries(cursor = '') {
  await ensureKnowledgeBases()
  const filters = state.entryFilters
  let result
  if (filters.query.trim() && filters.status === 'active' && !cursor) {
    const params = new URLSearchParams({ q: filters.query.trim(), limit: '100' })
    if (filters.projectId.trim()) params.set('projectId', filters.projectId.trim())
    if (filters.type) params.append('type', filters.type)
    if (filters.knowledgeBaseId) params.append('knowledgeBaseId', filters.knowledgeBaseId)
    const hits = await api(`search?${params}`)
    result = { items: hits.map(hit => hit.entry) }
  } else {
    const params = new URLSearchParams({ limit: '50', status: filters.status })
    if (filters.type) params.set('type', filters.type)
    if (filters.projectId.trim()) params.set('projectId', filters.projectId.trim())
    if (filters.knowledgeBaseId) params.set('knowledgeBaseId', filters.knowledgeBaseId)
    if (cursor) params.set('cursor', cursor)
    result = await api(`entries?${params}`)
  }
  state.entries = cursor ? [...state.entries, ...result.items] : result.items
  state.nextCursor = result.nextCursor || null
  if (!state.stats) await refreshStats()
}

async function loadDocuments(signal, onPhase = () => {}) {
  onPhase('正在读取可用知识库', .24)
  const options = { signal }
  const requests = [ensureKnowledgeBases(true, signal)]
  if (state.mountContext.sessionId) {
    const params = new URLSearchParams({ sessionId: state.mountContext.sessionId })
    if (state.mountContext.projectId) params.set('projectId', state.mountContext.projectId)
    requests.push(api(`mounts/resolve?${params}`, options))
  }
  const [bases, resolved = []] = await Promise.all(requests)
  state.knowledgeBases = bases
  state.resolvedMounts = resolved
  onPhase('正在准备知识目录', .56)
  const visibleBaseIds = new Set(documentKnowledgeBases(bases).map(base => base.id))
  state.documents = state.documents.filter(document => visibleBaseIds.has(document.knowledgeBaseId))
  const workspace = sessionDocumentWorkspace()
  const view = workspace.view
  const availableBaseIds = visibleBaseIds
  if (view.knowledgeBaseId && !availableBaseIds.has(view.knowledgeBaseId)) {
    view.knowledgeBaseId = ''
    view.documentId = ''
    view.editor = null
  }
  // Only an explicit document link/previous selection opens content. A plain
  // launcher visit leaves every base collapsed and requests no document index.
  if (!view.documentId) return
  if (view.editor?.id === view.documentId) return
  if (view.knowledgeBaseId) {
    view.expandedBases.add(view.knowledgeBaseId)
    await loadDocumentPage(workspace, view.knowledgeBaseId, { signal })
  }
  if (view.documentId && !state.documents.some(document => document.id === view.documentId)) {
    try {
      const document = await api(`documents/${encodeURIComponent(view.documentId)}`, { signal })
      if (visibleBaseIds.has(document.knowledgeBaseId)) {
        view.knowledgeBaseId = document.knowledgeBaseId
        view.expandedBases.add(document.knowledgeBaseId)
        mergeDocumentSummaries(workspace, [documentSummary(document)], document.knowledgeBaseId, false)
      } else view.documentId = ''
    } catch (error) {
      if (error.name === 'AbortError') throw error
      view.documentId = ''
    }
  }
  if (view.documentId) {
    onPhase('正在打开指定文档', .82)
    await loadDocumentEditor(workspace, view.documentId, signal)
  }
  else view.editor = null
}

async function loadNotes(signal, onPhase = () => {}) {
  void refreshNoteWorkspaceStatus()
  onPhase('正在读取顶层目录', .36)
  await loadNoteChildren(null, true, { signal })
  if (state.notes.selectedId) {
    onPhase('正在恢复上次打开的笔记', .74)
    const selected = state.notes.selectedNode?.id === state.notes.selectedId
      ? state.notes.selectedNode
      : await api(`notes/${encodeURIComponent(state.notes.selectedId)}`, { signal }).catch(() => null)
    if (!selected) clearNoteSelection()
    else await selectNoteNode(selected)
  }
}

function documentKnowledgeBases(bases = state.knowledgeBases) {
  const active = bases.filter(base => base.status === 'active')
  if (!state.mountContext.sessionId) return active
  const mountedIds = new Set(state.resolvedMounts.map(mount => mount.knowledgeBaseId))
  return active.filter(base => mountedIds.has(base.id))
}

function sessionDocumentWorkspace() {
  return { kind: 'session', view: state.documentView }
}

function libraryDocumentWorkspace() {
  return { kind: 'library', view: state.libraryDetail.view }
}

function activeDocumentWorkspace() {
  if (state.view === 'entries') return sessionDocumentWorkspace()
  if (state.view === 'bases' && state.knowledgeBaseView === 'detail') return libraryDocumentWorkspace()
  return null
}

function documentWorkspaceDocuments(workspace) {
  return workspace.kind === 'library' ? state.libraryDetail.documents : state.documents
}

function setDocumentWorkspaceDocuments(workspace, documents) {
  if (workspace.kind === 'library') state.libraryDetail.documents = documents
  else state.documents = documents
}

function documentPageState(workspace, knowledgeBaseId) {
  const pages = workspace.view.documentPages
  if (!pages.has(knowledgeBaseId)) {
    pages.set(knowledgeBaseId, { loaded: false, loading: false, nextCursor: '', total: 0, error: '' })
  }
  return pages.get(knowledgeBaseId)
}

function mergeDocumentSummaries(workspace, items, knowledgeBaseId, reset) {
  const current = documentWorkspaceDocuments(workspace)
  const retained = reset ? current.filter(document => document.knowledgeBaseId !== knowledgeBaseId) : current
  const merged = new Map(retained.map(document => [document.id, document]))
  for (const item of items) {
    merged.set(item.id, item)
    const key = JSON.stringify([knowledgeBaseId, item.group || ''])
    if (!workspace.view.knownGroups.has(key)) {
      workspace.view.knownGroups.add(key)
      workspace.view.collapsedGroups.add(key)
    }
    if (item.id === workspace.view.documentId) workspace.view.collapsedGroups.delete(key)
  }
  setDocumentWorkspaceDocuments(workspace, [...merged.values()])
}

async function loadDocumentPage(workspace, knowledgeBaseId, options = {}) {
  if (!knowledgeBaseId) return
  const page = documentPageState(workspace, knowledgeBaseId)
  if (page.loading || (!options.reset && !options.append && page.loaded)) return
  if (options.append && !page.nextCursor) return
  page.loading = true
  page.error = ''
  const cursor = options.append ? page.nextCursor : ''
  try {
    const params = new URLSearchParams({ knowledgeBaseId, limit: '60' })
    if (cursor) params.set('cursor', cursor)
    const result = await api(`document-index?${params}`, { signal: options.signal })
    if (options.signal?.aborted || (workspace.kind === 'library' && workspace.view !== state.libraryDetail.view)) return
    mergeDocumentSummaries(workspace, result.items, knowledgeBaseId, !options.append)
    page.loaded = true
    page.nextCursor = result.nextCursor || ''
    page.total = result.total
  } catch (error) {
    if (error.name === 'AbortError') throw error
    page.error = friendlyError(error)
    if (options.throwOnError) throw error
  } finally {
    page.loading = false
  }
}

async function toggleDocumentBase(workspace, baseId) {
  const view = workspace.view
  view.knowledgeBaseId = baseId
  if (view.expandedBases.has(baseId)) {
    view.expandedBases.delete(baseId)
    renderShell()
    return
  }
  view.expandedBases.add(baseId)
  const page = documentPageState(workspace, baseId)
  if (!page.loaded && !page.loading) {
    const route = navigationRequest
    const pending = loadDocumentPage(workspace, baseId, { signal: navigationController?.signal })
    renderShell()
    try { await pending } catch (error) { if (error.name !== 'AbortError') throw error }
    if (route === navigationRequest) renderShell()
  } else {
    renderShell()
  }
}

async function loadMoreDocumentPage(workspace, baseId) {
  const route = navigationRequest
  const pending = loadDocumentPage(workspace, baseId, { append: true, signal: navigationController?.signal })
  renderShell()
  try { await pending } catch (error) { if (error.name !== 'AbortError') showToast(friendlyError(error), 'error') }
  if (route === navigationRequest) renderShell()
}

function resetDocumentSearch(view) {
  view.searchRequest += 1
  view.searchResults = []
  view.searchNextCursor = ''
  view.searchTotal = 0
  view.searchLoading = false
  view.searchError = ''
}

function scheduleDocumentSearch(workspace) {
  window.clearTimeout(documentSearchTimer)
  documentSearchController?.abort()
  documentSearchController = null
  const view = workspace.view
  view.searchRequest += 1
  if (!view.query.trim()) {
    resetDocumentSearch(view)
    renderShell()
    return
  }
  view.searchLoading = true
  view.searchError = ''
  documentSearchTimer = window.setTimeout(() => { void loadDocumentSearch(workspace, true) }, 220)
}

function renderDocumentSearchState(workspace) {
  renderShell()
  window.requestAnimationFrame(() => {
    const input = document.querySelector(`.note-tree-search[data-document-scope="${workspace.kind}"]`)
    input?.focus({ preventScroll: true })
    input?.setSelectionRange(input.value.length, input.value.length)
  })
}

async function loadDocumentSearch(workspace, reset = false) {
  const view = workspace.view
  if (!reset && (view.searchLoading || !view.searchNextCursor)) return
  const query = view.query.trim()
  if (!query) return resetDocumentSearch(view)
  const request = ++view.searchRequest
  documentSearchController?.abort()
  const controller = new AbortController()
  documentSearchController = controller
  view.searchLoading = true
  view.searchError = ''
  const params = new URLSearchParams({ q: query, limit: '80' })
  const bases = documentWorkspaceBases(workspace)
  if (bases.length === 0) {
    resetDocumentSearch(view)
    return renderShell()
  }
  if (workspace.kind === 'library') {
    params.append('knowledgeBaseId', state.libraryDetail.knowledgeBaseId)
  } else if (state.mountContext.sessionId) {
    params.set('sessionId', state.mountContext.sessionId)
    if (state.mountContext.projectId) params.set('projectId', state.mountContext.projectId)
  } else {
    params.set('active', '1')
  }
  if (!reset && view.searchNextCursor) params.set('cursor', view.searchNextCursor)
  try {
    const result = await api(`document-index?${params}`, { signal: controller.signal })
    if (request !== view.searchRequest || query !== view.query.trim()) return
    const merged = new Map((reset ? [] : view.searchResults).map(document => [document.id, document]))
    for (const item of result.items) merged.set(item.id, item)
    view.searchResults = [...merged.values()]
    view.searchNextCursor = result.nextCursor || ''
    view.searchTotal = result.total
  } catch (error) {
    if (controller.signal.aborted) return
    if (request !== view.searchRequest) return
    view.searchError = friendlyError(error)
  } finally {
    if (documentSearchController === controller) documentSearchController = null
    if (request === view.searchRequest) {
      view.searchLoading = false
      if (reset) renderDocumentSearchState(workspace)
      else renderShell()
    }
  }
}

function documentWorkspaceBases(workspace) {
  if (workspace.kind === 'library') {
    const base = state.knowledgeBases.find(item => item.id === state.libraryDetail.knowledgeBaseId)
    return base ? [base] : []
  }
  return documentKnowledgeBases()
}

function documentWorkspaceReadOnly(workspace) {
  return workspace.kind === 'library' && documentWorkspaceBases(workspace)[0]?.status === 'archived'
}

async function reloadDocumentWorkspace(workspace) {
  const baseId = workspace.kind === 'library' ? state.libraryDetail.knowledgeBaseId : workspace.view.knowledgeBaseId
  if (!baseId) return true
  await loadDocumentPage(workspace, baseId, { reset: true, throwOnError: true })
  if (workspace.kind === 'library' && state.libraryDetail.knowledgeBaseId !== baseId) return false
  const selectedId = workspace.view.documentId
  if (selectedId && !documentWorkspaceDocuments(workspace).some(document => document.id === selectedId)) {
    const document = await api(`documents/${encodeURIComponent(selectedId)}`)
    mergeDocumentSummaries(workspace, [documentSummary(document)], baseId, false)
  }
  return true
}

function documentSummary(document) {
  const { content: _content, ...summary } = document
  return summary
}

async function loadDocumentEditor(workspace, id, signal) {
  const revision = (workspace.view.loadRevision || 0) + 1
  workspace.view.loadRevision = revision
  const references = api(`entries/${encodeURIComponent(id)}/note-references`, { signal })
    .then(value => ({ value }), error => ({ error }))
  const entry = await api(`entries/${encodeURIComponent(id)}`, { signal })
  const citation = workspace.view.citation?.documentId === id ? workspace.view.citation : null
  if (citation && entry.version !== citation.version) throw Error('来源文档已更新，请重新检索；未使用旧行号定位。')
  if (citation || entry.documentState !== 'open' || documentWorkspaceReadOnly(workspace)) await loadMarkdownPreview()
  if (workspace.view.loadRevision !== revision || workspace.view.documentId !== id) return false
  workspace.view.mode = 'preview'
  workspace.view.editor = {
    ...entry,
    noteReferences: [], referencesLoading: true,
    tagsText: entry.tags.join(', '),
    dirty: false,
    isNew: false,
    saveState: '已保存',
  }
  const editor = workspace.view.editor
  void references.then(result => {
    if (signal?.aborted || workspace.view.loadRevision !== revision || workspace.view.editor !== editor) return
    editor.referencesLoading = false
    editor.referencesError = result.error ? friendlyError(result.error) : ''
    if (result.value) editor.noteReferences = result.value
    // Ancillary metadata must not remount an editor or discard a selection/draft.
    if (activeDocumentWorkspace()?.view === workspace.view) {
      const bar = document.querySelector('.document-reference-bar')
      if (bar) bar.replaceWith(renderDocumentReferenceBar(workspace, editor, !documentWorkspaceReadOnly(workspace) && editor.documentState === 'open'))
    }
  })
  return true
}

function createBlankDocument(workspace, baseId, group) {
  const base = state.knowledgeBases.find(item => item.id === baseId && item.status === 'active')
  if (!base) return showToast('请先选择一个可用知识库。', 'error')
  const view = workspace.view
  view.knowledgeBaseId = base.id
  view.documentId = ''
  view.mode = 'edit'
  view.treeOpen = false
  view.expandedBases.add(base.id)
  view.editor = {
    id: '', knowledgeBaseId: base.id, title: '', body: '', type: 'fact', tags: [], tagsText: '',
    group,
    scope: { kind: 'global' }, confidence: .8, noteReferences: [], dirty: true, isNew: true, saveState: '新文档',
  }
  renderShell()
  document.querySelector('.note-title-input')?.focus()
}

async function startBlankDocument(workspace, baseId, group) {
  const editor = workspace.view.editor
  const emptyDraft = editor?.isNew && !editor.title.trim() && !editor.body.trim()
  if (editor?.dirty && !emptyDraft && !await saveDocumentEditor(workspace)) return
  if (!baseId) return showToast('请先选择知识库。', 'error')
  try { await loadMarkdownPreview() } catch (error) { showToast(friendlyError(error), 'error'); return }
  if (group) return createBlankDocument(workspace, baseId, group)
  const field = createDocumentGroupField({ element, api, baseId, required: true })
  openSheet({ title: '新建知识文档', description: '先选择文档分组，优先复用已有分组。', body: field.wrapper, primaryLabel: '开始编写', onPrimary: async () => {
    await field.ready
    let name
    try { name = field.validate() } catch { return false }
    if (!name || name === '未分组') throw new Error('请选择已有分组，或填写新分组名称。')
    createBlankDocument(workspace, baseId, name)
    return true
  } })
}

async function selectDocument(workspace, id) {
  void loadMarkdownNoteEditor().catch(() => {})
  void loadMarkdownPreview().catch(() => {})
  const editor = workspace.view.editor
  const emptyDraft = editor?.isNew && !editor.title.trim() && !editor.body.trim()
  if (editor?.dirty && !emptyDraft && !await saveDocumentEditor(workspace)) return
  workspace.view.documentId = id
  workspace.view.treeOpen = false
  workspace.view.editor = null
  workspace.view.editorLoading = true
  workspace.view.loadingDocumentId = id
  renderShell()
  try {
    await loadDocumentEditor(workspace, id)
  } catch (error) {
    if (workspace.view.documentId === id) showToast(friendlyError(error), 'error')
  } finally {
    if (workspace.view.loadingDocumentId === id) {
      workspace.view.editorLoading = false
      workspace.view.loadingDocumentId = ''
      renderShell()
    }
  }
}

function editorDraft(editor) {
  return {
    knowledgeBaseId: editor.knowledgeBaseId,
    ...(editor.group === undefined ? {} : { group: editor.group }),
    title: editor.title.trim(),
    body: editor.body.trim(),
    type: editor.type,
    tags: parseTags(editor.tagsText),
    scope: editor.scope,
    confidence: editor.confidence,
    ...(editor.source ? { source: editor.source } : {}),
  }
}

async function saveDocumentEditor(workspace = activeDocumentWorkspace()) {
  if (!workspace) return false
  const editor = workspace.view.editor
  if (!editor || !editor.dirty) return true
  if (editor.saving) return false
  if (!editor.isNew && editor.documentState !== 'open') {
    showToast('这篇文档已经结束并封存；请先重新打开。', 'error')
    return false
  }
  if (!editor.title.trim() || !editor.body.trim()) {
    showToast('标题和正文填写完整后才能保存。', 'error')
    return false
  }
  if (editor.isNew && (!editor.group?.trim() || editor.group === '未分组')) {
    showToast('新建知识文档必须指定分组。', 'error')
    return false
  }
  editor.saveState = '正在保存…'
  editor.saving = true
  updateEditorSaveState(editor.saveState)
  try {
    const draft = editorDraft(editor)
    const saved = editor.isNew
      ? await api('entries', { method: 'POST', body: { draft } })
      : await api(`entries/${encodeURIComponent(editor.id)}`, { method: 'PUT', body: { draft, expectedVersion: editor.version } })
    editor.id = saved.id
    editor.isNew = false
    editor.dirty = JSON.stringify(editorDraft(editor)) !== JSON.stringify(draft)
    editor.version = saved.version
    editor.documentState = saved.documentState
    editor.updatedAt = saved.updatedAt
    editor.saveState = editor.dirty ? '未保存' : '已保存'
    workspace.view.documentId = saved.id
    updateEditorSaveState(editor.saveState)
    await reloadDocumentWorkspace(workspace)
    return !editor.dirty
  } catch (error) {
    editor.saveState = '保存失败'
    updateEditorSaveState(editor.saveState)
    showToast(friendlyError(error), 'error')
    if (error.status === 409) void openDocumentSyncConflict()
    return false
  } finally {
    editor.saving = false
  }
}

function activateKnowledgeBaseDropTarget(event, workspace, baseId) {
  const drag = knowledgeDocumentDrag
  if (documentWorkspaceReadOnly(workspace) || movingDocumentId) return
  if (drag && (drag.workspaceKind !== workspace.kind || drag.sourceBaseId === baseId)) return
  if (!hasDragType(event, KNOWLEDGE_DOCUMENT_DRAG_TYPE)) return
  activateDropRegion(event, '松开以移入此知识库')
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  document.querySelectorAll('.note-tree-group[data-drop-target="true"]').forEach(target => {
    if (target !== event.currentTarget) target.dataset.dropTarget = 'false'
  })
  event.currentTarget.dataset.dropTarget = 'true'
}

function clearKnowledgeDocumentDragState() {
  knowledgeDocumentDrag = null
  clearDropRegions()
  document.querySelectorAll('.note-tree-group[data-drop-target="true"]').forEach(node => { node.dataset.dropTarget = 'false' })
  document.querySelectorAll('.note-tree-document[data-dragging="true"]').forEach(node => { node.dataset.dragging = 'false' })
}

function dropKnowledgeDocument(event, workspace, targetBaseId) {
  if (documentWorkspaceReadOnly(workspace) || movingDocumentId) return
  const documentId = event.dataTransfer?.getData(KNOWLEDGE_DOCUMENT_DRAG_TYPE) || ''
  const source = [...documentWorkspaceDocuments(workspace), ...workspace.view.searchResults].find(document => document.id === documentId)
  if (!documentId || !source || source.knowledgeBaseId === targetBaseId) return
  event.preventDefault()
  event.stopPropagation()
  clearKnowledgeDocumentDragState()
  void moveKnowledgeDocument(workspace, documentId, targetBaseId)
}

async function moveKnowledgeDocument(workspace, documentId, targetBaseId) {
  const bases = documentWorkspaceBases(workspace)
  const target = bases.find(base => base.id === targetBaseId && base.status === 'active')
  const summaries = documentWorkspaceDocuments(workspace)
  const current = [...summaries, ...workspace.view.searchResults].find(document => document.id === documentId)
  const sourceBaseId = current?.knowledgeBaseId
    || (workspace.view.editor?.id === documentId ? workspace.view.editor.knowledgeBaseId : '')
  if (!target || !sourceBaseId || sourceBaseId === targetBaseId || movingDocumentId) return false
  const editor = workspace.view.editor
  if (editor?.id === documentId && editor.dirty && !await saveDocumentEditor(workspace)) return false

  movingDocumentId = documentId
  renderShell()
  try {
    const saved = await api(`documents/${encodeURIComponent(documentId)}/move`, {
      method: 'POST', body: { knowledgeBaseId: targetBaseId },
    })
    const latest = documentWorkspaceDocuments(workspace)
    const summary = latest.find(document => document.id === documentId) || current
    if (summary) {
      setDocumentWorkspaceDocuments(workspace, [
        { ...summary, knowledgeBaseId: targetBaseId, updatedAt: saved.updatedAt },
        ...latest.filter(document => document.id !== documentId),
      ])
    }
    workspace.view.searchResults = workspace.view.searchResults.map(document => document.id === documentId
      ? { ...document, knowledgeBaseId: targetBaseId, updatedAt: saved.updatedAt }
      : document)
    const sourcePage = documentPageState(workspace, sourceBaseId)
    const targetPage = documentPageState(workspace, targetBaseId)
    if (sourcePage.loaded) sourcePage.total = Math.max(0, sourcePage.total - 1)
    if (targetPage.loaded) targetPage.total += 1
    workspace.view.knowledgeBaseId = targetBaseId
    workspace.view.expandedBases.add(targetBaseId)
    if (workspace.view.documentId === documentId && workspace.view.editor?.id === documentId) {
      workspace.view.editor = {
        ...workspace.view.editor,
        ...saved,
        tagsText: saved.tags.join(', '),
        dirty: false,
        isNew: false,
        saveState: '已移动',
      }
    }
    showToast(`已移动到“${target.name}”。`)
    return true
  } catch (error) {
    showToast(friendlyError(error), 'error')
    return false
  } finally {
    movingDocumentId = ''
    renderShell()
  }
}

function openMoveKnowledgeDocument(workspace, editor) {
  const targets = documentWorkspaceBases(workspace).filter(base => base.status === 'active' && base.id !== editor.knowledgeBaseId)
  if (!targets.length) return showToast('当前没有其他可移动到的知识库。', 'error')
  const form = element('form', { class: 'form-grid' })
  const destination = selectField('目标知识库', targets.map(base => ({ value: base.id, label: base.name })), targets[0].id)
  destination.wrapper.classList.add('span-2')
  form.append(destination.wrapper)
  return openSheet({
    title: `移动“${editor.title}”`,
    description: '文档 ID、版本历史和关联笔记都会保留，Markdown 投影将同步移动。',
    body: form,
    primaryLabel: '移动文档',
    onPrimary: () => moveKnowledgeDocument(workspace, editor.id, destination.input.value),
  })
}

function updateEditorSaveState(label) {
  const node = document.querySelector('.editor-save-status')
  if (node) node.textContent = label
}

async function loadCandidates(signal) {
  const status = state.candidateStatus
  const [payload] = await Promise.all([
    api(`candidates?status=${status}&limit=20&includeTargets=1&paged=1`, { signal }),
    ensureKnowledgeBases(false, signal),
  ])
  if (signal?.aborted || status !== state.candidateStatus) return
  const candidates = payload.items
  state.candidates = candidates
  state.candidateTargets = new Map(payload.targets.map(target => [target.id, target]))
  state.candidatePage = { nextCursor: payload.nextCursor || '', total: payload.total, counts: payload.counts, loading: false, error: '' }
  setCandidateCounts(payload.counts)
}

async function loadMoreCandidates() {
  const page = state.candidatePage, status = state.candidateStatus, route = navigationRequest
  if (page.loading || !page.nextCursor) return
  page.loading = true; page.error = ''
  updateCandidateFooter()
  try {
    const params = new URLSearchParams({ status, limit: '20', includeTargets: '1', paged: '1', cursor: page.nextCursor })
    const payload = await api(`candidates?${params}`, { signal: navigationController?.signal })
    if (route !== navigationRequest || page !== state.candidatePage) return
    const ids = new Set(state.candidates.map(item => item.id))
    const added = payload.items.filter(item => !ids.has(item.id))
    state.candidates.push(...added)
    for (const target of payload.targets) state.candidateTargets.set(target.id, target)
    Object.assign(page, { nextCursor: payload.nextCursor || '', total: payload.total, counts: payload.counts })
    setCandidateCounts(payload.counts)
    document.querySelector('.candidate-list')?.append(...added.map(renderCandidateCard))
    document.querySelectorAll('[data-candidate-count]').forEach(node => { node.textContent = String(page.counts[node.dataset.candidateCount]) })
  } catch (error) {
    if (error.name !== 'AbortError' && route === navigationRequest) page.error = friendlyError(error)
  } finally {
    page.loading = false
    if (route === navigationRequest && page === state.candidatePage) updateCandidateFooter()
  }
}

function renderCandidateFooter() {
  const page = state.candidatePage
  return element('div', { class: 'list-load-footer candidate-load-footer' },
    element('span', { role: 'status' }, page.error || `已显示 ${state.candidates.length} / ${page.total}`),
    page.nextCursor ? actionButton(page.loading ? '正在加载…' : page.error ? '重试加载' : '加载更多', loadMoreCandidates, 'ghost small', {
      disabled: page.loading, 'data-load-more': page.error ? 'manual' : 'auto', 'aria-label': '加载更多审核记录',
    }) : null)
}

function updateCandidateFooter() {
  document.querySelector('.candidate-load-footer')?.replaceWith(renderCandidateFooter())
}

async function loadTokens(signal) {
  const [tokens, service] = await Promise.all([api('tokens', { signal }), api('service', { signal })])
  state.tokens = tokens
  state.service = service
}

function renderShell() {
  // Switch route chrome immediately, but do not rebuild its pending body for
  // repeated background updates while the same request is still loading.
  if (state.loading && shellModule.isPendingShell(app.querySelector('.app-shell'), state.view)) return
  if (state.loading || !activeDocumentWorkspace()) retrievalIndexStatus?.suspend()
  window.clearTimeout(routeFeedbackTimer)
  routeFeedbackTimer = 0
  const navigationHadFocus = document.activeElement?.closest?.('[data-nav-view]') != null
  recallWorkspace?.dispose()
  recallWorkspace = undefined
  disposeInfiniteScroll()
  worklogWorkspace?.dispose()
  worklogWorkspace = undefined
  writebackWorkspace?.dispose()
  writebackWorkspace = undefined
  closeDocumentMenus()
  releaseNoteEditors()
  captureScrollPosition()
  const titles = {
    overview: ['概览', '知识库运行状态与最近活动'],
    bases: ['知识库与挂载', '管理知识目录，并限定项目与会话的召回和写入范围'],
    entries: ['知识文档', '在知识目录中阅读、整理和维护 Markdown 文档'],
    recall: ['召回排行', '查看知识使用情况，调整优先级与防踩坑权重'],
    notes: ['笔记文档', '像本地目录一样整理笔记和资料，并按需关联到知识文档'],
    shares: ['已分享', '管理只读分享链接，也可以导入别人分享的笔记和目录'],
    candidates: ['待审核', '确认 AI 提取结果后再写入知识文档'],
    writeback: ['回写任务', '查看本机队列，处理失败和阻塞的回写'],
    worklog: ['工作日报', '按日期整理工作进展、决定与交付，保留来源依据'],
    calendar: ['工作日历', '记录每天的目标与时间安排，跟进完成进度'],
    tokens: ['访问管理', '管理其他客户端连接中央知识库的权限'],
  }
  const [title, subtitle] = titles[state.view]
  const viewIndexes = { overview: '00', notes: '01', shares: '02', entries: '03', recall: '04', candidates: '05', writeback: '06', bases: '07', calendar: '08', worklog: '09', tokens: '10' }
  const nextShell = element('div', {
    class: 'app-shell', 'data-menu-open': String(state.menuOpen),
    'data-view': state.view, 'data-loading': String(state.loading),
    'data-citation': String(state.view === 'entries' && state.documentView.citation?.documentId === state.documentView.documentId),
    'data-scroll-state': currentScrollState(),
    'data-base-detail': String(state.view === 'bases' && state.knowledgeBaseView === 'detail'),
    'data-sidebar-hidden': String(state.documentView.sidebarHidden),
    style: `--sidebar-width: ${state.documentView.sidebarWidth}px`,
  },
    renderSidebar(),
    renderAppSidebarResizer(),
    element('button', {
      type: 'button', class: 'app-sidebar-scrim', hidden: !state.menuOpen,
      'aria-label': '关闭导航菜单',
      onClick: () => setMenuOpen(false),
    }),
    element('main', { class: 'main', 'data-scroll-key': 'main' },
      element('header', { class: 'topbar' },
        element('div', { class: 'topbar-title' },
          actionButton(interfaceIcon('menu'), () => setMenuOpen(!state.menuOpen), 'ghost mobile-menu', {
            'aria-label': state.menuOpen ? '关闭导航菜单' : '打开导航菜单',
            'aria-expanded': String(state.menuOpen),
          }),
          paneToggleButton('main', !state.documentView.sidebarHidden, () => setSidebarHidden(!state.documentView.sidebarHidden), '主导航栏'),
          renderContextPaneToggle(),
          element('div', { class: 'topbar-heading' },
            element('span', { class: 'topbar-kicker' }, `KNOWLEDGE / ${viewIndexes[state.view] || '00'}`),
            element('h1', {}, title),
            element('p', {}, subtitle)),
        ),
      ),
      element('div', { class: 'page', 'data-scroll-key': 'page' }, element('div', { class: 'view-stage', 'data-view-stage': state.view, 'aria-busy': String(state.loading) }, renderCurrentView())),
    ),
  )
  const shell = shellModule.commitWorkspaceShell(app, nextShell)
  if (navigationHadFocus) [...shell.querySelectorAll('[data-nav-view]')].find(button => button.dataset.navView === state.view)?.focus({ preventScroll: true })
  applySidebarVisibility(shell, state.documentView.sidebarHidden)
  restoreScrollPosition(currentScrollState())
  renderDocumentSyncNotice()
  if (state.loading) showPendingNavigation()
  else disposeInfiniteScroll = infiniteModule.connectInfiniteScroll(shell)
}

function showPendingNavigation() {
  const shell = app.querySelector('.app-shell')
  if (!shell) return
  // Keep navigation and the main sidebar toggle usable while content loads.
  shell.querySelectorAll('.topbar-title [data-pane="library"]').forEach(button => { button.disabled = true })
  shell.querySelectorAll('[data-nav-view]').forEach(button => {
    button.toggleAttribute('data-pending', button.dataset.navView === state.view)
    button.setAttribute('aria-busy', String(button.dataset.navView === state.view))
  })
  shell.querySelector('.route-pending-label')?.remove()
  window.clearTimeout(routeFeedbackTimer)
  routeFeedbackTimer = window.setTimeout(() => {
    if (!state.loading || !shell.isConnected) return
    shell.querySelector('.topbar')?.append(element('span', {
      class: 'route-pending-label', role: 'status',
    }, state.loadingPhase || '正在准备工作区'))
  }, 180)
}

function renderContextPaneToggle() {
  if (state.view === 'notes') {
    return paneToggleButton('library', state.notes.browserOpen, () => {
      state.notes.browserOpen = !state.notes.browserOpen
      renderShell()
    }, '笔记目录')
  }
  const workspace = activeDocumentWorkspace()
  if (!workspace) return null
  return paneToggleButton('library', workspace.view.treeOpen, () => {
    workspace.view.treeOpen = !workspace.view.treeOpen
    renderShell()
  }, '知识目录')
}

function renderAppSidebarResizer() {
  const minimum = 190
  const maximum = 340
  const value = state.documentView.sidebarWidth
  return element('div', {
    class: 'app-sidebar-resizer', role: 'separator', tabindex: '0',
    title: '拖动调整主导航栏宽度',
    'aria-label': '调整主导航栏宽度', 'aria-orientation': 'vertical',
    'aria-valuemin': minimum, 'aria-valuemax': maximum, 'aria-valuenow': value,
    onPointerDown: event => startSidebarResize(event, minimum, maximum),
    onKeyDown: event => resizeSidebarWithKeyboard(event, minimum, maximum),
  }, element('span', { 'aria-hidden': 'true' }, '⋮'))
}

function startSidebarResize(event, minimum, maximum) {
  if (event.button !== 0) return
  event.preventDefault()
  const handle = event.currentTarget
  const shell = handle.closest('.app-shell')
  if (!shell) return
  const startX = event.clientX
  const startWidth = state.documentView.sidebarWidth
  let pendingWidth = startWidth
  let frame = 0
  handle.setPointerCapture?.(event.pointerId)
  handle.classList.add('is-dragging')
  document.body.classList.add('is-resizing-columns')
  const move = moveEvent => {
    if (moveEvent.pointerId !== event.pointerId) return
    pendingWidth = clampNumber(startWidth + moveEvent.clientX - startX, minimum, maximum, startWidth)
    if (!frame) frame = window.requestAnimationFrame(() => {
      frame = 0
      if (shell.isConnected) setSidebarWidth(pendingWidth, shell, handle)
    })
  }
  const finish = endEvent => {
    if (endEvent.pointerId !== event.pointerId) return
    if (frame) window.cancelAnimationFrame(frame)
    frame = 0
    if (endEvent.type === 'pointerup') pendingWidth = clampNumber(startWidth + endEvent.clientX - startX, minimum, maximum, startWidth)
    if (shell.isConnected) setSidebarWidth(pendingWidth, shell, handle)
    handle.classList.remove('is-dragging')
    document.body.classList.remove('is-resizing-columns')
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', finish)
    handle.removeEventListener('pointercancel', finish)
    handle.removeEventListener('lostpointercapture', finish)
    if (handle.hasPointerCapture?.(event.pointerId)) handle.releasePointerCapture(event.pointerId)
    saveDocumentLayout()
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', finish)
  handle.addEventListener('pointercancel', finish)
  handle.addEventListener('lostpointercapture', finish)
}

function resizeSidebarWithKeyboard(event, minimum, maximum) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const current = state.documentView.sidebarWidth
  const width = event.key === 'Home' ? minimum
    : event.key === 'End' ? maximum
    : clampNumber(current + (event.key === 'ArrowRight' ? 16 : -16), minimum, maximum, current)
  setSidebarWidth(width, event.currentTarget.closest('.app-shell'), event.currentTarget)
  saveDocumentLayout()
}

function setSidebarWidth(width, shell, handle) {
  state.documentView.sidebarWidth = width
  shell?.style.setProperty('--sidebar-width', `${width}px`)
  handle?.setAttribute('aria-valuenow', String(width))
}

// The host can resize the iframe across this breakpoint without a route change.
// Release the drawer and resync inert/ARIA without remounting the editor.
const compactSidebar = window.matchMedia('(max-width: 1120px), (hover: none) and (pointer: coarse) and (max-width: 1400px)')
compactSidebar.addEventListener('change', () => setMenuOpen(false))

function setMenuOpen(open) {
  state.menuOpen = open
  const shell = app.querySelector('.app-shell')
  if (!shell) return
  shell.dataset.menuOpen = String(open)
  shell.querySelector('.app-sidebar-scrim')?.toggleAttribute('hidden', !open)
  const toggle = shell.querySelector('.mobile-menu')
  toggle?.setAttribute('aria-expanded', String(open))
  toggle?.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单')
  applySidebarVisibility(shell, state.documentView.sidebarHidden)
}

function setSidebarHidden(hidden) {
  state.documentView.sidebarHidden = hidden
  saveDocumentLayout()
  const shell = app.querySelector('.app-shell')
  if (shell) applySidebarVisibility(shell, hidden)
}

function applySidebarVisibility(shell, hidden) {
  shell.dataset.sidebarHidden = String(hidden)
  const sidebar = shell.querySelector(':scope > .sidebar')
  const resizer = shell.querySelector(':scope > .app-sidebar-resizer')
  const main = shell.querySelector(':scope > .main')
  const toggle = shell.querySelector('.pane-toggle-button[data-pane="main"]')
  const compact = compactSidebar.matches
  const sidebarUnavailable = compact ? !state.menuOpen : hidden
  const resizerUnavailable = compact || hidden
  sidebar?.toggleAttribute('inert', sidebarUnavailable)
  resizer?.toggleAttribute('inert', resizerUnavailable)
  main?.toggleAttribute('inert', compact && state.menuOpen)
  if (sidebar) {
    if (sidebarUnavailable) sidebar.setAttribute('aria-hidden', 'true')
    else sidebar.removeAttribute('aria-hidden')
  }
  if (resizer) {
    resizer.tabIndex = resizerUnavailable ? -1 : 0
    if (resizerUnavailable) resizer.setAttribute('aria-hidden', 'true')
    else resizer.removeAttribute('aria-hidden')
  }
  if (toggle) {
    const visible = !hidden
    const action = `${visible ? '隐藏' : '显示'}主导航栏`
    toggle.setAttribute('aria-pressed', String(visible))
    toggle.setAttribute('aria-label', action)
    toggle.title = action
  }
}

function renderSidebar() {
  const pending = state.candidateCounts?.pending
  const navGroups = [
    ['笔记工作区', [['notes', '笔记文档'], ['shares', '已分享']]],
    ['知识工作区', [['entries', '知识文档'], ['recall', '召回排行'], ['candidates', '待审核'], ['writeback', '回写任务'], ['bases', '知识库与挂载']]],
    ['工作记录', [['calendar', '工作日历'], ['worklog', '工作日报']]],
    ['连接', [['tokens', '访问管理']].filter(([id]) => id !== 'tokens' || !state.service.remote)],
  ].filter(([, items]) => items.length)
  let navIndex = 0
  return element('aside', { class: 'sidebar', 'aria-label': '知识库导航' },
    element('div', { class: 'brand' },
      element('span', { class: 'brand-emblem', 'aria-hidden': 'true' }, element('span', {})),
      element('div', { class: 'brand-copy' }, element('span', {}, 'DSH Knowledge'), element('strong', {}, '知识库')),
    ),
    element('nav', { class: 'nav' }, navGroups.map(([group, items]) => element('div', { class: 'nav-group' },
      element('div', { class: 'nav-group-label' }, group),
      items.map(([id, label]) => element('button', {
        type: 'button', class: 'nav-button', 'data-nav-view': id, 'aria-current': state.view === id ? 'page' : undefined,
        onClick: () => navigate(id),
      }, element('span', { class: 'nav-index', 'aria-hidden': 'true' }, String(++navIndex).padStart(2, '0')), element('span', { class: 'nav-label' }, label),
      id === 'candidates' ? element('span', { class: 'nav-count', 'data-review-pending-count': '', hidden: pending === undefined, 'aria-label': `${pending ?? 0} 条待审核` }, pending ?? '') : null))))),
    element('div', { class: 'sidebar-footer' },
      element('div', { class: 'connection' }, element('span', { class: 'status-dot', 'aria-hidden': 'true' }), state.service.remote ? '中央知识库已连接' : '本地知识库已连接'),
      AUTH_MODE === 'bearer' ? actionButton('退出当前会话', signOut, 'ghost small') : null,
    ),
  )
}

function renderCurrentView() {
  if (state.loading) return element('div', { class: 'route-placeholder', 'aria-hidden': 'true' },
    element('div', { class: 'route-placeholder-lines' }, ...Array.from({ length: 3 }, () => element('span', {}))))
  if (state.error) return errorView(state.error, () => navigate(state.view))
  if (state.view === 'recall') {
    recallWorkspace = createRecallWorkspace({ api, element, actionButton, openModal, filters: recallFilters, openDocument: async item => {
      state.documentView.knowledgeBaseId = item.knowledgeBaseId
      state.documentView.documentId = item.id
      await navigate('entries')
    } })
    return recallWorkspace.root
  }
  if (state.view === 'worklog' || state.view === 'calendar') {
    worklogWorkspace = createWorklogWorkspace({ element, actionButton, view: state.view })
    return worklogWorkspace.root
  }
  if (state.view === 'writeback') {
    writebackWorkspace = createWritebackWorkspace({ element, actionButton, openConfirm, sessionId: mountContext.sessionId })
    return writebackWorkspace.root
  }
  if (state.view === 'overview') return renderOverview()
  if (state.view === 'bases') return renderKnowledgeBases()
  if (state.view === 'entries') return renderEntries()
  if (state.view === 'notes') return renderNotes()
  if (state.view === 'shares') return renderShares()
  if (state.view === 'candidates') return renderCandidates()
  return renderTokens()
}

function loadingView(view = state.view, phase = '正在加载', progress = 0) {
  const label = phase || loadingPhaseForView(view)
  const header = element('div', { class: 'skeleton-heading' },
    element('div', {}, element('div', { class: 'skeleton-line skeleton-title', 'aria-hidden': 'true' }), element('div', { class: 'skeleton-line skeleton-copy', 'aria-hidden': 'true' })),
    element('span', { class: 'skeleton-phase' }, label),
  )
  const content = view === 'entries'
    ? element('div', { class: 'skeleton-workspace skeleton-workspace-documents', 'aria-hidden': 'true' },
      element('div', { class: 'skeleton-pane skeleton-pane-tree' }, ...Array.from({ length: 7 }, (_, index) => element('div', { class: `skeleton-line skeleton-tree-row is-${index % 3}` }))),
      element('div', { class: 'skeleton-pane skeleton-pane-paper' }, element('div', { class: 'skeleton-line skeleton-paper-title' }), ...Array.from({ length: 8 }, (_, index) => element('div', { class: `skeleton-line skeleton-paper-row is-${index % 4}` }))),
    )
    : view === 'notes'
      ? element('div', { class: 'skeleton-workspace skeleton-workspace-notes', 'aria-hidden': 'true' },
        element('div', { class: 'skeleton-pane skeleton-pane-tree' }, ...Array.from({ length: 8 }, (_, index) => element('div', { class: `skeleton-line skeleton-tree-row is-${index % 3}` }))),
        element('div', { class: 'skeleton-pane skeleton-pane-list' }, ...Array.from({ length: 6 }, () => element('div', { class: 'skeleton-list-row' }, element('span', { class: 'skeleton-block' }), element('span', { class: 'skeleton-line' })))),
      )
      : element('div', { class: 'skeleton-grid', 'aria-hidden': 'true' },
        element('div', { class: 'skeleton-block' }), element('div', { class: 'skeleton-block' }), element('div', { class: 'skeleton-block' }))
  return element('div', {
    class: `loading-skeleton loading-skeleton--${view}`, role: 'status', 'aria-label': label,
    style: `--loading-progress: ${progress}`,
  }, element('span', { class: 'visually-hidden' }, label), header, content)
}

function errorView(message, retry) {
  return element('div', { class: 'error-state', role: 'alert' }, element('p', {}, message), actionButton('重试', retry, 'small'))
}

function renderOverview() {
  const stats = state.stats
  const overview = state.overview
  if (!stats || !overview) return loadingView()
  const metrics = [
    ['生效知识', stats.entries.active, `${stats.entries.archived} 条已归档`],
    ['待审核候选', stats.candidates.pending, `${stats.candidates.approved} 条已通过`],
    ['提取任务', stats.extractionJobs.total, `${stats.extractionJobs.failed} 个失败`],
    ['知识类型', Object.values(stats.entries.byType).filter(Boolean).length, '共 5 种分类'],
  ]
  return element('div', {},
    element('section', { class: 'metrics', 'aria-label': '知识库指标' }, metrics.map(([label, value, detail]) => element('article', { class: 'metric' },
      element('div', { class: 'metric-label' }, label),
      element('strong', { class: 'metric-value' }, value),
      element('div', { class: 'metric-detail' }, detail),
    ))),
    element('div', { class: 'dashboard-grid' },
      element('section', { class: 'panel', 'aria-labelledby': 'recent-title' },
        element('div', { class: 'panel-header' }, element('h2', { id: 'recent-title' }, '最近更新'), actionButton('查看全部', () => navigate('entries'), 'ghost small')),
        element('div', { class: 'panel-body' }, overview.recent.length ? element('div', { class: 'list' }, overview.recent.map(renderCompactEntry)) : compactEmpty('还没有已生效知识')),
      ),
      element('section', { class: 'panel', 'aria-labelledby': 'pending-title' },
        element('div', { class: 'panel-header' }, element('h2', { id: 'pending-title' }, '等待确认'), actionButton('进入审核', () => navigate('candidates'), 'ghost small')),
        element('div', { class: 'panel-body' }, overview.pending.length ? element('div', { class: 'list' }, overview.pending.map(renderCompactCandidate)) : compactEmpty('当前没有待审核候选')),
      ),
    ),
  )
}

function renderKnowledgeBases() {
  baseGroups ??= createBaseGroups({ element, actionButton, interfaceIcon, openSheet, formField, api,
    getBases: () => state.knowledgeBases, refresh: () => navigate('bases'), showToast,
    storageKey: `dsh-knowledge.base-groups:${API_BASE}` })
  const activeBases = state.knowledgeBases.filter(base => base.status === 'active')
  const archivedBases = state.knowledgeBases.filter(base => base.status === 'archived')
  if (state.knowledgeBaseView === 'detail') return renderKnowledgeBaseDetail()
  const contextAvailable = Boolean(state.mountContext.projectId || state.mountContext.sessionId)
  const query = state.knowledgeBaseQuery.trim().toLocaleLowerCase()
  const matchesQuery = base => !query || [base.name, base.group, base.description, base.defaultTags.join(' ')]
    .some(value => String(value || '').toLocaleLowerCase().includes(query))
  const visibleActiveBases = activeBases.filter(matchesQuery)
  const visibleArchivedBases = archivedBases.filter(matchesQuery)
  const switcher = element('div', { class: 'workspace-switcher' },
    element('div', { class: 'workspace-switcher-leading' },
      element('div', { class: 'tabs workspace-tabs', role: 'tablist', 'aria-label': '知识库管理范围' }, [
      ['libraries', '知识库', activeBases.length],
      ['mounts', '项目与会话挂载', state.mounts.filter(mount => mount.enabled).length],
    ].map(([id, label, count]) => element('button', {
      type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(state.knowledgeBaseView === id),
      onClick: () => { state.knowledgeBaseView = id; renderShell() },
      }, element('span', {}, label), element('span', { class: 'tab-count' }, count)))),
      actionButton('本机回写设置', () => openGlobalWritebackModelEditor(), 'ghost small'),
    ),
    element('p', {}, state.service.writebackProvider && state.service.writebackModel
      ? `仅当前客户端使用 ${state.service.writebackProvider} / ${state.service.writebackModel} 回写。`
      : '当前客户端跟随每轮会话模型回写。'),
  )
  return element('div', { class: 'bases-page' },
    switcher,
    state.knowledgeBaseView === 'libraries' ? element('section', { class: 'library-management', 'aria-labelledby': 'bases-heading' },
      element('div', { class: 'section-heading' },
        element('div', {}, element('h2', { id: 'bases-heading' }, '我的知识库'), element('p', {}, '名称和描述帮助 AI 判断知识应该写到哪里。')),
        element('div', { class: 'base-heading-actions' },
          actionButton('新建分组', () => baseGroups.edit(), 'ghost', { disabled: !state.knowledgeBases.length }),
          actionButton('+ 创建知识库', () => openKnowledgeBaseEditor(), 'primary')),
      ),
      element('div', { class: 'knowledge-base-toolbar' },
        element('div', { class: 'search-box base-search' }, interfaceIcon('search', 'search-symbol'), element('input', {
          class: 'input', type: 'search', value: state.knowledgeBaseQuery,
          placeholder: '搜索名称、分组、描述或标签', 'aria-label': '搜索知识库',
          onInput: event => {
            state.knowledgeBaseQuery = event.target.value
            renderShell()
            document.querySelector('.base-search input')?.focus()
          },
        })),
        element('div', { class: 'base-result-summary', 'aria-live': 'polite' }, query
          ? `找到 ${visibleActiveBases.length + visibleArchivedBases.length} 个知识库`
          : `${activeBases.length} 个可用 · ${archivedBases.length} 个已归档`),
      ),
      visibleActiveBases.length
        ? baseGroups.render(visibleActiveBases, renderKnowledgeBaseCard, Boolean(query))
        : query && visibleArchivedBases.length === 0
          ? emptyState('没有匹配的知识库', '尝试搜索名称、描述或标签。')
          : !query ? emptyState('还没有可用知识库', '使用右上角按钮创建第一个知识库。') : null,
      visibleArchivedBases.length ? element('details', { class: 'archived-bases', open: Boolean(query) },
        element('summary', {}, element('span', {}, '已归档知识库'), element('span', { class: 'summary-count' }, visibleArchivedBases.length)),
        baseGroups.render(visibleArchivedBases, renderKnowledgeBaseCard, Boolean(query), 'archived'),
      ) : null,
    ) : element('section', { class: 'mount-section', 'aria-labelledby': 'mounts-heading' },
      element('div', { class: 'section-heading' }, element('div', {},
        element('h2', { id: 'mounts-heading' }, '挂载范围'),
        element('p', {}, '会话默认继承项目；只有需要差异时才创建会话覆盖。'),
      )),
      contextAvailable
        ? element('div', { class: 'mount-context' },
          state.mountContext.projectId ? contextPill('项目', state.mountContext.projectId) : contextPill('项目', '当前页面未提供'),
          state.mountContext.sessionId ? contextPill('会话', state.mountContext.sessionId) : contextPill('会话', '当前页面未提供'),
        )
        : element('div', { class: 'context-warning' }, '请从 DSH 当前会话的左侧“知识库”入口打开，才能管理当前项目和会话的挂载。'),
      contextAvailable && activeBases.length
        ? renderMountManager(activeBases)
        : null,
    ),
  )
}

async function openKnowledgeBaseDocuments(base) {
  captureScrollPosition()
  libraryDetailRequest += 1
  const detail = state.libraryDetail
  const changingBase = detail.knowledgeBaseId !== base.id
  detail.knowledgeBaseId = base.id
  if (changingBase) {
    detail.documents = []
    detail.view = createDocumentViewState({ knowledgeBaseId: base.id })
  } else {
    detail.view.knowledgeBaseId = base.id
  }
  state.knowledgeBaseView = 'detail'
  detail.error = ''
  renderShell()
  window.requestAnimationFrame(() => document.querySelector('.library-detail-back')?.focus())
}

async function closeKnowledgeBaseDetail() {
  const workspace = libraryDocumentWorkspace()
  const editor = workspace.view.editor
  const emptyDraft = editor?.isNew && !editor.title.trim() && !editor.body.trim()
  if (editor?.dirty && !emptyDraft && !await saveDocumentEditor(workspace)) return
  libraryDetailRequest += 1
  const baseId = state.libraryDetail.knowledgeBaseId
  state.knowledgeBaseView = 'libraries'
  state.libraryDetail.error = ''
  renderShell()
  window.requestAnimationFrame(() => document.querySelector(`[data-open-knowledge-base="${CSS.escape(baseId)}"]`)?.focus())
}

function renderKnowledgeBaseDetail() {
  const base = state.knowledgeBases.find(item => item.id === state.libraryDetail.knowledgeBaseId)
  if (!base) return emptyState('知识库不可用', '它可能已被删除，请返回知识库列表重新选择。', '返回我的知识库', () => { state.knowledgeBaseView = 'libraries'; renderShell() })
  const workspace = libraryDocumentWorkspace()
  const archived = base.status === 'archived'
  const mountStatus = state.mountContext.sessionId
    ? mountView(base, 'session', state.mountContext.sessionId)
    : state.mountContext.projectId ? mountView(base, 'project', state.mountContext.projectId) : null
  return element('section', { class: 'library-detail', 'aria-labelledby': 'library-detail-title' },
    element('header', { class: 'library-detail-header' },
      actionButton('我的知识库', () => { void closeKnowledgeBaseDetail() }, 'ghost small library-detail-back', { 'aria-label': '返回我的知识库' }),
      element('div', { class: 'library-detail-identity' },
        element('span', { class: 'base-symbol', 'aria-hidden': 'true' }, base.name.trim().slice(0, 1).toLocaleUpperCase() || 'K'),
        element('div', {},
          element('div', { class: 'library-detail-title-line' },
            element('h2', { id: 'library-detail-title' }, base.name),
            badge(archived ? '已归档' : '可用', archived ? '' : 'success'),
            mountStatus ? badge(mountStatus.statusLabel, mountStatus.statusVariant) : badge('未选择挂载范围'),
          ),
          element('p', {}, base.description || '通用知识库，尚未设置匹配描述。'),
        ),
      ),
      element('div', { class: 'library-detail-actions' },
        archived ? actionButton('恢复知识库', () => confirmRestoreKnowledgeBase(base), 'small') : actionButton('编辑知识库', () => openKnowledgeBaseEditor(base), 'small'),
        !archived ? actionButton('+ 新建文档', () => { void startBlankDocument(workspace, base.id) }, 'primary small') : null,
      ),
    ),
    archived ? element('div', { class: 'library-detail-notice', role: 'status' }, '这个知识库已经归档。文档仍可阅读，但恢复知识库后才能新建或修改。') : null,
    state.libraryDetail.error
      ? errorView(state.libraryDetail.error, () => { void openKnowledgeBaseDocuments(base) })
      : renderDocumentWorkspace(workspace, { heading: base.name, singleBase: true }),
  )
}

async function openGlobalWritebackModelEditor() {
  await loadModelCatalog()
  const custom = element('input', { type: 'checkbox', checked: Boolean(state.service.writebackProvider && state.service.writebackModel) })
  const route = modelRouteFields(state.service.writebackProvider || '', state.service.writebackModel || '')
  const every = element('input', {class:'input', type:'number', min:1, max:20, step:1, required:true, value:state.service.extractionEveryTurns ?? 1})
  const idle = element('input', {class:'input', type:'number', min:30, max:3600, step:1, required:true, value:state.service.extractionIdleSeconds ?? 180})
  const form = element('form', { class: 'form-grid' },
    element('label', { class: 'check-option span-2' }, custom, element('span', {}, element('strong', {}, '当前客户端使用专用模型'), element('small', {}, '关闭后，跟随当前客户端每轮会话实际使用的模型。'))),
    route.provider.wrapper, route.model.wrapper,
    element('label', {class:'field'}, element('span', {}, '每几轮合并提取'), every, element('small', {}, '1 为每轮；最多 20 轮。仅累计同一会话的新内容，手动写笔记不受影响。')),
    element('label', {class:'field'}, element('span', {}, '空闲多久后提取（秒）'), idle, element('small', {}, '不足轮数时，空闲到此时间也会回写。会话下方可立即回写。')),
  )
  const sync = () => { route.provider.input.disabled = route.model.input.disabled = !custom.checked; route.provider.input.required = route.model.input.required = custom.checked }
  custom.addEventListener('change', sync); sync()
  openSheet({ title: '本机回写设置', description: '此设置只保存在当前 DSH 客户端，不会写入中央知识库或影响其他设备。', body: form, primaryLabel: '保存', onPrimary: async () => {
    if (!form.reportValidity()) return false
    state.service = await api('service', { method: 'PUT', body: { ...(custom.checked
      ? { writebackProvider: route.provider.input.value, writebackModel: route.model.input.value }
      : { writebackProvider: null, writebackModel: null }), extractionEveryTurns:Number(every.value), extractionIdleSeconds:Number(idle.value) } })
    showToast('当前客户端的回写设置已更新。'); renderShell(); return true
  } })
}

function contextPill(label, value) {
  return element('div', { class: 'context-pill' }, element('strong', {}, label), element('span', { title: value }, value))
}

function writebackRouteLabel(base) {
  if (state.service.writebackProvider && state.service.writebackModel) {
    return `本机覆盖 · ${state.service.writebackProvider} / ${state.service.writebackModel}`
  }
  if (base?.writebackProvider && base?.writebackModel) {
    return `知识库专用 · ${base.writebackProvider} / ${base.writebackModel}`
  }
  return '跟随当前会话模型'
}

function renderKnowledgeBaseCard(base) {
  const archived = base.status === 'archived'
  const visibleTags = base.defaultTags.slice(0, 4)
  const hiddenTagCount = Math.max(0, base.defaultTags.length - visibleTags.length)
  return element('article', {
    class: `base-card${archived ? ' is-archived' : ''}`,
  },
    element('div', { class: 'base-card-header' },
      element('div', { class: 'base-card-identity' },
        element('span', { class: 'base-symbol', 'aria-hidden': 'true' }, base.name.trim().slice(0, 1).toLocaleUpperCase() || 'K'),
        element('div', {}, element('h3', {}, base.name), element('small', { title: base.id }, base.id === 'default' ? '系统默认库' : `ID · ${base.id}`)),
      ),
      badge(archived ? '已归档' : '可用', archived ? '' : 'success'),
    ),
    element('p', { class: 'base-description' }, base.description || '通用知识库，尚未设置匹配描述。'),
    element('div', { class: 'base-card-tags' }, visibleTags.length
      ? visibleTags.map(tag => element('span', { class: 'tag' }, `#${tag}`))
      : element('span', { class: 'tag is-empty' }, '无默认标签'),
    hiddenTagCount ? element('span', { class: 'tag' }, `+${hiddenTagCount}`) : null),
    element('div', { class: 'base-card-meta' },
      element('span', {}, element('strong', {}, '回写策略'), base.writebackPolicy === 'proactive' ? '主动' : '严谨'),
      element('span', {}, element('strong', {}, '回写模型'), writebackRouteLabel(base)),
      base.extractionInstructions ? element('span', {}, element('strong', {}, '提取规则'), '已设置') : null,
    ),
    element('div', { class: 'base-card-actions' },
      actionButton('查看知识', () => { void openKnowledgeBaseDocuments(base) }, 'ghost small', { 'data-open-knowledge-base': base.id }),
      archived ? actionButton('恢复', () => confirmRestoreKnowledgeBase(base), 'small') : actionButton('编辑', () => openKnowledgeBaseEditor(base), 'small'),
      archived ? actionButton('永久删除', () => confirmDeleteKnowledgeBase(base), 'danger small') : null,
      !archived && base.id !== 'default' ? actionButton('归档', () => confirmArchiveKnowledgeBase(base), 'danger small') : null,
    ),
  )
}

function findExplicitMount(baseId, targetKind, targetId) {
  return state.mounts.find(mount => mount.knowledgeBaseId === baseId && mount.targetKind === targetKind && mount.targetId === targetId)
}

function mountView(base, targetKind, targetId) {
  const explicit = findExplicitMount(base.id, targetKind, targetId)
  const inherited = targetKind === 'session' && !explicit && state.mountContext.projectId
    ? findExplicitMount(base.id, 'project', state.mountContext.projectId)
    : undefined
  const source = explicit || (inherited?.enabled ? inherited : undefined)
  let statusKey
  let statusLabel
  let statusVariant = ''
  let detail
  if (explicit && !explicit.enabled) {
    statusKey = 'disabled'
    statusLabel = '已关闭'
    statusVariant = 'danger'
    detail = '显式禁用，不会继承项目设置'
  } else if (source) {
    statusKey = explicit ? 'mounted' : 'inherited'
    statusLabel = explicit ? '已挂载' : '继承项目'
    statusVariant = explicit ? 'success' : 'accent'
    detail = `${source.recallEnabled ? '召回开启' : '召回关闭'} · ${WRITE_MODE_LABELS[source.writeMode]}`
  } else {
    statusKey = 'unmounted'
    statusLabel = '未挂载'
    detail = '不召回、不提取、不回写'
  }
  return { explicit, inherited, source, statusKey, statusLabel, statusVariant, detail }
}

function renderMountManager(activeBases) {
  const manager = state.mountManager
  const availableKinds = [
    state.mountContext.projectId ? ['project', '项目'] : null,
    state.mountContext.sessionId ? ['session', '会话'] : null,
  ].filter(Boolean)
  if (!availableKinds.some(([kind]) => kind === manager.targetKind)) manager.targetKind = availableKinds[0][0]
  const targetId = manager.targetKind === 'project' ? state.mountContext.projectId : state.mountContext.sessionId
  const query = manager.query.trim().toLowerCase()
  const rows = sortKnowledgeBasesByGroup(activeBases).map(base => ({ base, view: mountView(base, manager.targetKind, targetId) }))
  const visibleRows = rows.filter(({ base, view }) => {
    const searchable = `${knowledgeBasePathLabel(base)} ${base.description} ${base.defaultTags.join(' ')}`.toLowerCase()
    return (!query || searchable.includes(query)) && (manager.filter === 'all' || manager.filter === view.statusKey)
  })
  const visibleIds = visibleRows.map(({ base }) => base.id)
  const selectedCount = manager.selectedIds.size
  const searchInput = element('input', {
    class: 'input', type: 'search', value: manager.query,
    placeholder: '搜索分类、名称、描述或标签', 'aria-label': '搜索可挂载知识库',
    onInput: (event) => { manager.query = event.target.value; renderShell(); document.querySelector('.mount-search input')?.focus() },
  })
  const filter = selectControl('筛选挂载状态', [
    { value: 'all', label: '全部状态' },
    { value: 'mounted', label: '已挂载' },
    { value: 'unmounted', label: '未挂载' },
    ...(manager.targetKind === 'session' ? [{ value: 'inherited', label: '继承项目' }] : []),
    { value: 'disabled', label: '已关闭' },
  ], manager.filter, (value) => { manager.filter = value; renderShell() })
  return element('div', { class: 'mount-manager' },
    element('div', { class: 'mount-manager-toolbar' },
      element('div', { class: 'tabs', role: 'tablist', 'aria-label': '挂载目标' }, availableKinds.map(([kind, label]) => element('button', {
        type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(manager.targetKind === kind),
        onClick: () => {
          manager.targetKind = kind
          manager.filter = 'all'
          manager.selectedIds.clear()
          renderShell()
        },
      }, label))),
      element('div', { class: 'search-box mount-search' }, interfaceIcon('search', 'search-symbol'), searchInput),
      filter,
    ),
    element('div', { class: 'mount-target-line' },
      element('span', {}, manager.targetKind === 'project' ? '当前项目' : '当前会话'),
      element('code', { title: targetId }, targetId),
      element('span', { class: 'field-hint' }, `显示 ${visibleRows.length} / ${activeBases.length}`),
    ),
    visibleRows.length
      ? element('div', { class: 'mount-table', role: 'list', 'aria-label': '知识库挂载列表', 'data-scroll-key': 'mount-table' }, visibleRows.map(({ base, view }) => renderMountListRow(base, view, manager.targetKind, targetId)))
      : emptyState('没有匹配的知识库', '调整搜索词或筛选条件。'),
    element('div', { class: 'mount-bulk-bar', 'aria-live': 'polite' },
      element('strong', {}, `已选择 ${selectedCount} 个`),
      element('div', { class: 'mount-bulk-actions' },
        actionButton('选择当前结果', () => { visibleIds.forEach(id => manager.selectedIds.add(id)); renderShell() }, 'ghost small', { disabled: visibleIds.length === 0 }),
        actionButton('清除选择', () => { manager.selectedIds.clear(); renderShell() }, 'ghost small', { disabled: selectedCount === 0 }),
        actionButton(manager.targetKind === 'session' ? '恢复继承' : '取消挂载', () => void bulkRemoveMounts(), 'danger small', { disabled: selectedCount === 0 }),
        actionButton('批量挂载', () => openBulkMountEditor(), 'primary small', { disabled: selectedCount === 0 }),
      ),
    ),
  )
}

function renderMountListRow(base, view, targetKind, targetId) {
  const selected = state.mountManager.selectedIds.has(base.id)
  const checkbox = element('input', {
    type: 'checkbox', checked: selected, 'aria-label': `选择 ${knowledgeBasePathLabel(base)}`,
    onChange: (event) => {
      if (event.target.checked) state.mountManager.selectedIds.add(base.id)
      else state.mountManager.selectedIds.delete(base.id)
      renderShell()
    },
  })
  const modelLabel = writebackRouteLabel(base)
  return element('article', {
    class: `mount-list-row${selected ? ' is-selected' : ''}`,
    role: 'listitem',
  },
    element('label', { class: 'mount-select' }, checkbox, element('span', { class: 'visually-hidden' }, `选择 ${knowledgeBasePathLabel(base)}`)),
    element('div', { class: 'mount-list-main' },
      element('div', { class: 'mount-list-title' }, element('strong', { class: 'mount-base-path', title: knowledgeBasePathLabel(base) }, knowledgeBasePathLabel(base)), badge(view.statusLabel, view.statusVariant), badge(modelLabel)),
      element('p', {}, base.description || '通用知识库'),
      element('div', { class: 'mount-list-meta' }, view.detail,
        view.source?.includeTags.length ? element('span', {}, ` · 包含 #${view.source.includeTags.join(' #')}`) : null,
        view.source?.excludeTags.length ? element('span', {}, ` · 排除 #${view.source.excludeTags.join(' #')}`) : null,
      ),
    ),
    actionButton(view.explicit ? '设置' : view.inherited?.enabled ? '覆盖' : '挂载', () => openMountEditor(base, targetKind, targetId, view.explicit, view.inherited), 'small'),
  )
}

function renderCompactEntry(entry) {
  return element('article', { class: 'list-row' },
    element('div', { class: 'list-main' },
      element('div', { class: 'list-title' }, element('strong', {}, entry.title), badge(TYPE_LABELS[entry.type])),
      element('p', { class: 'list-summary' }, entry.body),
      element('div', { class: 'list-meta' }, knowledgeBaseName(entry.knowledgeBaseId), scopeLabel(entry.scope), formatDate(entry.updatedAt)),
    ),
    actionButton('编辑', () => openEntryEditor(entry), 'ghost small'),
  )
}

function renderCompactCandidate(candidate) {
  return element('article', { class: 'list-row' },
    element('div', { class: 'list-main' },
      element('div', { class: 'list-title' }, element('strong', {}, candidate.draft.title), badge(ACTION_LABELS[candidate.action], candidate.action === 'conflict' ? 'warning' : 'accent')),
      element('p', { class: 'list-summary' }, candidate.reason || candidate.draft.body),
      element('div', { class: 'list-meta' }, knowledgeBaseName(candidate.draft.knowledgeBaseId), TYPE_LABELS[candidate.draft.type], formatDate(candidate.createdAt)),
    ),
    actionButton('审核', () => navigate('candidates'), 'ghost small'),
  )
}

function compactEmpty(message) {
  return element('div', { class: 'loading' }, message)
}

function renderEntries() {
  return renderDocumentWorkspace(sessionDocumentWorkspace(), { heading: '知识目录' })
}

function renderRetrievalIndexStatus(workspace, bases) {
  if (!createRetrievalIndexStatus) {
    const slot = element('div', { class: 'retrieval-index-status' })
    const load = () => {
      slot.replaceChildren(element('span', { class: 'muted', role: 'status' }, '读取索引状态…'))
      void resources.module('retrieval-index-status').then(module => {
        createRetrievalIndexStatus = module.createRetrievalIndexStatus
        // Only patch this optional status slot, never remount an active editor.
        if (slot.isConnected) slot.replaceWith(renderRetrievalIndexStatus(workspace, bases))
      }).catch(() => {
        if (slot.isConnected) slot.replaceChildren(actionButton('索引状态加载失败，重试', load, 'ghost small'))
      })
    }
    load()
    return slot
  }
  retrievalIndexStatus ??= createRetrievalIndexStatus({ api, element, actionButton, interfaceIcon, openModal,
    sourceLabel: API_BASE.includes('remote') ? '中央知识库' : '当前知识库服务' })
  const params = new URLSearchParams()
  // Explicit empty scope prevents an unmounted session from showing global totals.
  for (const id of bases.length ? bases.map(base => base.id).sort() : ['']) params.append('knowledgeBaseId', id)
  if (workspace.kind === 'session') {
    if (state.mountContext.sessionId) params.set('sessionId', state.mountContext.sessionId)
    if (state.mountContext.projectId) params.set('projectId', state.mountContext.projectId)
  }
  return retrievalIndexStatus.mount(params)
}

async function applyDocumentGroup(workspace, baseId, ids, group) {
  if (workspace.view.editor?.dirty && !await saveDocumentEditor(workspace)) throw new Error('请先保存当前文档，再调整分组。')
  await api('document-groups', { method: 'POST', body: { knowledgeBaseId: baseId, ids, group } })
  // The drop target need not be the selected library. Refresh the library we changed.
  await loadDocumentPage(workspace, baseId, { reset: true, throwOnError: true })
  if (workspace.view.query.trim()) await loadDocumentSearch(workspace, true)
  if (workspace.view.documentId) await loadDocumentEditor(workspace, workspace.view.documentId)
  workspace.view.collapsedGroups.delete(JSON.stringify([baseId, group]))
  renderShell()
  showToast('文档分组已更新。')
}

async function dropDocumentIntoGroup(event, workspace, baseId, group) {
  if (!hasDragType(event, KNOWLEDGE_DOCUMENT_DRAG_TYPE)) return
  event.preventDefault()
  event.stopPropagation()
  const documentId = event.dataTransfer?.getData(KNOWLEDGE_DOCUMENT_DRAG_TYPE)
  const source = [...documentWorkspaceDocuments(workspace), ...workspace.view.searchResults].find(document => document.id === documentId)
  clearKnowledgeDocumentDragState()
  if (documentWorkspaceReadOnly(workspace) || movingDocumentId) return
  if (!source) return showToast('无法识别拖动的文档，请刷新目录后重试。', 'error')
  if (source.knowledgeBaseId !== baseId) return showToast('分组内拖动仅用于同一知识库；跨库请拖到知识库名称。', 'error')
  if ((source.group || '') === group) return
  try { await applyDocumentGroup(workspace, baseId, [documentId], group) }
  catch (error) { showToast(friendlyError(error), 'error') }
}

function openDocumentGroupEditor(workspace, editor) {
  const field = createDocumentGroupField({ element, api, baseId: editor.knowledgeBaseId, value: editor.group || '', required: editor.isNew })
  openSheet({ title: '文档分组', description: '修改分组不会移动文件或更改文档引用。', body: field.wrapper, primaryLabel: '保存分组', onPrimary: async () => {
    await field.ready
    field.validate()
    if (editor.isNew) {
      if (!field.value() || field.value() === '未分组') throw new Error('新文档必须选择有效分组。')
      editor.group = field.value(); editor.dirty = true; renderShell()
    } else await applyDocumentGroup(workspace, editor.knowledgeBaseId, [editor.id], field.value())
    return true
  } })
}

function renderDocumentWorkspace(workspace, options = {}) {
  const view = workspace.view
  const query = view.query.trim().toLocaleLowerCase()
  const activeBases = documentWorkspaceBases(workspace)
  const workspaceDocuments = documentWorkspaceDocuments(workspace)
  const readOnly = documentWorkspaceReadOnly(workspace)
  const canOrganize = !readOnly
  const selectedBase = activeBases.find(base => base.id === view.knowledgeBaseId)
  const search = element('input', {
    class: 'note-tree-search', type: 'search', value: view.query, placeholder: '搜索文档', 'aria-label': '搜索知识库文档',
    'data-document-scope': workspace.kind,
    onInput: (event) => {
      view.query = event.target.value
      scheduleDocumentSearch(workspace)
      window.requestAnimationFrame(() => {
        const input = document.querySelector(`.note-tree-search[data-document-scope="${workspace.kind}"]`)
        input?.focus()
        input?.setSelectionRange(input.value.length, input.value.length)
      })
    },
  })
  const visibleBases = query
    ? activeBases.filter(base => view.searchResults.some(document => document.knowledgeBaseId === base.id))
    : activeBases
  const tree = visibleBases.map(base => {
    const expanded = view.expandedBases.has(base.id) || Boolean(query)
    const page = documentPageState(workspace, base.id)
    const documents = (query ? view.searchResults : workspaceDocuments).filter(document => document.knowledgeBaseId === base.id)
    return element('section', {
      class: 'note-tree-group', 'data-expanded': String(expanded),
      'data-base-id': base.id, 'data-drop-target': 'false',
      onDragEnter: event => activateKnowledgeBaseDropTarget(event, workspace, base.id),
      onDragOver: event => activateKnowledgeBaseDropTarget(event, workspace, base.id),
      onDragLeave: event => { leaveDropRegion(event); if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.dataset.dropTarget = 'false' },
      onDrop: event => dropKnowledgeDocument(event, workspace, base.id),
    },
      element('button', {
        type: 'button', class: 'note-tree-base', 'aria-expanded': String(expanded),
        onClick: () => {
          if (query) { view.knowledgeBaseId = base.id; return renderShell() }
          void toggleDocumentBase(workspace, base.id)
        },
      },
      element('span', { class: 'tree-disclosure', 'aria-hidden': 'true' }),
      element('span', { class: 'tree-folder-icon', 'aria-hidden': 'true' }),
      element('span', { class: 'tree-base-name' }, base.name),
      element('span', { class: 'tree-count' }, query ? documents.length : page.loaded ? page.total : '—')),
      expanded ? element('div', { class: 'note-tree-documents', role: 'group', 'aria-label': `${base.name}文档` },
        !query && page.loading && documents.length === 0 ? element('div', { class: 'note-tree-status', role: 'status' }, '正在读取目录…') : null,
        !query && page.error ? element('div', { class: 'note-tree-status is-error' },
          element('span', {}, page.error),
          actionButton('重试', () => { void loadDocumentPage(workspace, base.id, { reset: true }).then(renderShell) }, 'ghost small')) : null,
        renderDocumentGroups({ element, documents, baseId: base.id, collapsed: view.collapsedGroups, searching: Boolean(query), onNew: readOnly ? undefined : group => { void startBlankDocument(workspace, base.id, group) }, onDrop: readOnly ? undefined : (event, group) => { void dropDocumentIntoGroup(event, workspace, base.id, group) }, renderRow: document => element('button', {
          type: 'button', class: 'note-tree-document', 'aria-current': document.id === view.documentId ? 'page' : undefined,
          draggable: canOrganize && movingDocumentId !== document.id ? 'true' : undefined,
          'aria-busy': movingDocumentId === document.id ? 'true' : undefined,
          title: canOrganize ? `${document.title} · 可拖到分组或其他知识库` : document.title,
          'data-document-id': document.id,
          onDragStart: event => {
            knowledgeDocumentDrag = { documentId: document.id, sourceBaseId: base.id, workspaceKind: workspace.kind }
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData(KNOWLEDGE_DOCUMENT_DRAG_TYPE, document.id)
            event.currentTarget.dataset.dragging = 'true'
          },
          onDragEnd: clearKnowledgeDocumentDragState,
          onClick: () => { view.knowledgeBaseId = base.id; void selectDocument(workspace, document.id) },
        }, element('span', { class: 'tree-document-icon', 'aria-hidden': 'true' }), element('span', { class: 'tree-document-copy' },
          element('strong', { title: document.title }, document.title), element('small', { title: document.relPath }, document.relPath)),
        document.documentState !== 'open' ? badge(DOCUMENT_STATE_LABELS[document.documentState] || '已结束', 'success') : null) }),
        !query && page.nextCursor ? element('button', {
          type: 'button', class: 'note-tree-more', disabled: page.loading,
          'data-load-more': page.error ? 'manual' : 'auto',
          onClick: () => { void loadMoreDocumentPage(workspace, base.id) },
        }, page.loading ? '正在加载…' : `继续加载（已显示 ${documents.length} / ${page.total}）`) : null,
        !query && page.loaded && documents.length === 0 ? element('div', { class: 'note-tree-status' }, '这个知识库还没有文档。') : null,
        !query && !readOnly ? element('button', { type: 'button', class: 'note-tree-new', onClick: () => { void startBlankDocument(workspace, base.id) } },
          element('span', { 'aria-hidden': 'true' }, '+'), '新建文档') : null,
      ) : null,
    )
  })
  const treeContent = query
    ? [
      view.searchLoading && view.searchResults.length === 0 ? element('div', { class: 'note-tree-status', role: 'status' }, '正在搜索文档…') : null,
      view.searchError ? element('div', { class: 'note-tree-status is-error' }, view.searchError) : null,
      ...tree,
      !view.searchLoading && !view.searchError && view.searchResults.length === 0 ? element('div', { class: 'note-tree-empty' }, '没有匹配的文档') : null,
      view.searchNextCursor ? element('button', {
        type: 'button', class: 'note-tree-more search-more', disabled: view.searchLoading,
        'data-load-more': view.searchError ? 'manual' : 'auto',
        onClick: () => { void loadDocumentSearch(workspace, false) },
      }, view.searchLoading ? '正在加载…' : `继续加载搜索结果（${view.searchResults.length} / ${view.searchTotal}）`) : null,
    ]
    : tree.length ? tree : [element('div', { class: 'note-tree-empty' }, workspace.kind === 'session' && state.mountContext.sessionId ? '当前会话未挂载知识库' : '还没有知识库')]
  return element('section', {
    class: `note-workspace note-workspace--${workspace.kind}`, 'aria-labelledby': `${workspace.kind}-documents-heading`,
    'data-tree-open': String(view.treeOpen),
  },
    element('aside', { class: 'note-tree-panel', 'aria-label': '知识目录' },
      element('header', { class: 'note-tree-header' },
        element('div', {}, element('h2', { id: `${workspace.kind}-documents-heading` }, options.heading || '知识目录'), element('span', {}, query ? `${view.searchTotal} 条搜索结果` : `${workspaceDocuments.length} 篇已加载`)),
        !readOnly ? actionButton('+', () => { void startBlankDocument(workspace, view.knowledgeBaseId || activeBases[0]?.id) }, 'ghost note-add-button', { 'aria-label': '新建文档', title: '新建文档' }) : null,
      ),
      element('div', {}, element('div', { class: 'note-tree-search-wrap' }, interfaceIcon('search', 'search-symbol'), search),
        !readOnly && view.knowledgeBaseId ? actionButton('整理分组', () => { const baseId = view.knowledgeBaseId; void openDocumentGroupOrganizer({ element, api, openSheet, baseId, onApply: (ids, group) => applyDocumentGroup(workspace, baseId, ids, group) }) }, 'ghost small document-groups-manage') : null),
      renderRetrievalIndexStatus(workspace, activeBases),
      element('nav', { class: 'note-tree', 'data-scroll-key': `${workspace.kind}-note-tree` }, treeContent),
      workspace.kind === 'session' ? element('footer', { class: 'note-tree-footer' }, actionButton('新建知识库', () => openKnowledgeBaseEditor(), 'ghost small')) : null,
    ),
    view.treeOpen ? element('button', {
      type: 'button', class: 'note-tree-scrim', 'aria-label': '关闭知识目录',
      onClick: () => { view.treeOpen = false; renderShell() },
    }) : null,
    renderNoteEditor(workspace, view.editor, selectedBase),
  )
}

function renderNoteEditor(workspace, editor, base) {
  const view = workspace.view
  const readOnly = documentWorkspaceReadOnly(workspace)
  if (view.editorLoading) return renderDocumentEditorLoading(base)
  if (!editor) return element('main', { class: 'note-editor note-editor-empty' },
    element('div', { class: 'note-empty-content' },
      element('span', { class: 'empty-document-mark', 'aria-hidden': 'true' }),
      element('h3', {}, '选择或新建一篇文档'),
      element('p', {}, readOnly ? '这个知识库已归档，当前只能阅读已有文档。' : '文档保存后会立即参与当前知识库的搜索与召回。'),
      !readOnly ? actionButton('新建文档', () => { void startBlankDocument(workspace, view.knowledgeBaseId || state.knowledgeBases.find(item => item.status === 'active')?.id) }, 'primary') : null,
    ))
  const bodySize = element('span', { class: 'note-format-hint knowledge-body-size', title: `自动回写上限 ${AUTO_BODY_CHARS} 个字符，超出后逐条审核` }, bodySizeLabel(editor.body))
  const saveShortcut = event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 's') {
      event.preventDefault()
      void saveDocumentEditor(workspace).then(saved => { if (saved) renderShell() })
    }
  }
  const update = (key, value) => {
    editor[key] = value
    editor.dirty = true
    editor.saveState = editor.saving ? '正在保存…' : '未保存'
    updateEditorSaveState(editor.saveState)
  }
  const title = element('input', {
    class: 'note-title-input', value: editor.title, maxlength: 200, placeholder: '无标题文档', 'aria-label': '文档标题',
    onInput: event => update('title', event.target.value), onKeyDown: saveShortcut,
  })
  const finalized = !editor.isNew && editor.documentState !== 'open'
  const citation = view.citation?.documentId === editor.id ? view.citation : null
  const editable = !finalized && !readOnly && !citation
  const body = editable
    ? element('div', { class: 'notes-live-editor knowledge-live-editor', role: 'status', 'aria-label': '正在打开知识文档正文' },
      element('div', { class: 'notes-editor-loading' }, '正在打开文档…'))
    : renderMarkdownPreview(editor.body, Boolean(citation))
  if (citation) {
    citationNavigation.highlightCitation(body, citation, !view.citationPositioned)
    view.citationPositioned = true
  }
  if (editable) mountMarkdownEditor(body, {
    markdown: editor.body,
    label: '编辑知识文档正文',
    onChange: value => { update('body', value); bodySize.textContent = bodySizeLabel(value) },
    onSave: () => { void saveDocumentEditor(workspace).then(saved => { if (saved) renderShell() }) },
  })
  return element('main', { class: 'note-editor', 'aria-label': '文档编辑器' },
    element('header', { class: 'note-editor-toolbar' },
      element('div', { class: 'note-breadcrumb' },
        element('span', {}, base?.name || '知识库'),
        element('span', { 'aria-hidden': 'true' }, '/'),
        element('strong', {}, editor.isNew ? '新文档' : documentWorkspaceDocuments(workspace).find(item => item.id === editor.id)?.relPath || editor.title),
        element('span', { class: 'note-toolbar-meta' },
          element('span', {}, editor.isNew ? '尚未保存' : `更新于 ${formatDate(editor.updatedAt)}`),
          element('span', {}, editor.scope.kind === 'global' ? '全局知识' : `项目 ${editor.scope.id}`))),
      element('div', { class: 'note-editor-actions' },
        finalized ? badge(DOCUMENT_STATE_LABELS[editor.documentState] || '已结束', 'success') : readOnly ? badge('只读') : null,
        element('span', { class: 'editor-save-status', role: 'status' }, editor.saveState),
        finalized && !readOnly ? actionButton('重新打开', () => reopenDocument(workspace, editor), 'small') : null,
        citation ? element('span', { class: 'citation-document-label', role: 'status' }, `来源 · 第 ${citation.startLine}–${citation.endLine} 行`) : null,
        citation ? actionButton('退出定位', () => { view.citation = null; renderShell() }, 'ghost small') : null,
        editable ? actionButton(editor.isNew ? '创建文档' : '保存', () => { void saveDocumentEditor(workspace).then(saved => { if (saved) renderShell() }) }, 'primary small') : null,
        !readOnly && !citation && !editor.isNew ? renderDocumentMenu(editor.title || '知识文档', [
          [
            ...(documentWorkspaceBases(workspace).some(item => item.id !== editor.knowledgeBaseId)
              ? [{ label: '移动到…', icon: 'move', run: () => openMoveKnowledgeDocument(workspace, editor) }] : []),
            ...(!finalized ? [{ label: '标记结束', icon: 'check', run: () => openFinalizeDocument(workspace, editor) }] : []),
          ],
          !finalized ? [{ label: '删除文档', icon: 'trash', danger: true, run: () => confirmDeleteDocument(workspace, editor) }] : [],
        ]) : null,
      ),
    ),
    element('div', { class: 'note-editor-scroll', 'data-scroll-key': 'note-editor' },
      finalized ? element('aside', { class: 'document-finalized-banner', role: 'status' },
        element('strong', {}, DOCUMENT_STATE_LABELS[editor.documentState] || '文档已结束'),
        element('span', {}, editor.documentState === 'resolved'
          ? '这个问题已经解决，文档已封存并停止继续回写。'
          : '资料收集已经完成，文档已封存并停止继续回写。'),
        editor.finalizationNote ? element('p', {}, editor.finalizationNote) : null,
        editor.finalizedAt ? element('small', {}, `结束于 ${formatDate(editor.finalizedAt)}`) : null,
      ) : null,
      element('article', { class: `note-paper is-${editable ? 'edit' : 'preview'}${citation ? ' has-citation' : ''}`, 'data-document-mode': editable ? 'edit' : 'preview' },
        editable ? title : element('h1', { class: 'note-preview-title' }, editor.title || '无标题文档'),
        body,
      ),
    ),
    renderDocumentReferenceBar(workspace, editor, editable),
    citation ? element('footer', { class: 'note-inspector' }, element('span', { class: 'note-format-hint' }, `引用版本 v${citation.version} · 正在浏览原文档`)) : element('footer', { class: 'note-inspector' },
      readOnly ? element('span', { class: 'note-format-hint' }, `分组：${editor.group || '未分组'}`) : actionButton(`分组：${editor.group || '未分组'}`, () => openDocumentGroupEditor(workspace, editor), 'ghost small document-group-control', { title: editor.group || '未分组', 'aria-label': '调整文档分组' }),
      finalized || readOnly ? element('span', { class: 'note-format-hint' }, readOnly ? '知识库已归档 · 只读' : '只读封存 · 重新打开后才能编辑') : element('label', {}, element('span', {}, '类型'), element('select', {
        class: 'note-meta-select', onChange: event => update('type', event.target.value),
      }, TYPES.map(type => element('option', { value: type, selected: type === editor.type }, TYPE_LABELS[type])))),
      finalized || readOnly ? null : element('label', { class: 'note-tags-field' }, element('span', {}, '标签'), element('input', {
        value: editor.tagsText, placeholder: '用逗号分隔', onInput: event => update('tagsText', event.target.value),
      })),
      editable ? bodySize : null,
      editable ? element('span', { class: 'note-format-hint knowledge-save-hint' }, 'Markdown · Ctrl/⌘ S 保存') : null,
    ),
  )
}

function renderDocumentEditorLoading(base) {
  return element('main', { class: 'note-editor note-editor-loading', role: 'status', 'aria-label': '正在打开知识文档' },
    element('header', { class: 'note-editor-toolbar' },
      element('div', { class: 'note-breadcrumb' }, element('span', {}, base?.name || '知识库'), element('span', { 'aria-hidden': 'true' }, '/'), element('strong', {}, '正在打开文档')),
      element('span', { class: 'editor-load-label' }, '按需加载正文与关联笔记'),
    ),
    element('div', { class: 'note-editor-scroll' }, element('article', { class: 'note-paper editor-paper-skeleton', 'aria-hidden': 'true' },
      element('div', { class: 'skeleton-line skeleton-paper-title' }),
      ...Array.from({ length: 9 }, (_, index) => element('div', { class: `skeleton-line skeleton-paper-row is-${index % 4}` })),
    )),
  )
}

function renderDocumentReferenceBar(workspace, editor, editable) {
  const references = editor.noteReferences || []
  editable = editable && !editor.referencesLoading && !editor.referencesError
  return element('section', { class: 'document-reference-bar', 'aria-label': '关联笔记' },
    element('div', { class: 'document-reference-heading' },
      element('span', { class: 'document-reference-mark', 'aria-hidden': 'true' }),
      element('strong', {}, '关联笔记'),
      element('small', { role: 'status' }, editor.referencesLoading ? '正在读取…' : editor.referencesError ? '读取失败' : references.length ? `${references.length} 项` : '未关联')),
    editor.referencesError ? actionButton('重试', async () => {
      try { editor.noteReferences = await api(`entries/${encodeURIComponent(editor.id)}/note-references`); editor.referencesError = '' }
      catch (error) { editor.referencesError = friendlyError(error); showToast(editor.referencesError, 'error') }
      if (activeDocumentWorkspace()?.view === workspace.view && workspace.view.editor === editor) document.querySelector('.document-reference-bar')?.replaceWith(renderDocumentReferenceBar(workspace, editor, !documentWorkspaceReadOnly(workspace) && editor.documentState === 'open'))
    }, 'ghost small', { title: editor.referencesError }) : null,
    element('div', { class: 'document-reference-list' }, references.length
      ? references.map(reference => element('span', { class: 'document-reference-chip' },
        element('button', {
          type: 'button', class: 'document-reference-open', title: `打开 ${reference.note.name}`,
          onClick: () => { void openNoteReference(reference.note.id) },
        }, renderNoteIcon(reference.note), element('span', {}, reference.note.name)),
        editable ? element('button', {
          type: 'button', class: 'document-reference-remove', 'aria-label': `移除 ${reference.note.name} 的关联`, title: '移除关联',
          onClick: () => { void removeDocumentNoteReference(workspace, editor, reference) },
        }, '×') : null,
      ))
      : element('span', { class: 'document-reference-empty' }, editor.referencesLoading ? '正文已可使用，正在读取关联资料' : editor.referencesError ? '正文仍可阅读和编辑' : editor.isNew ? '保存文档后可以关联笔记或资料文件' : '这篇知识还没有关联笔记')),
    editable && !editor.isNew ? actionButton('+ 添加', () => { void openDocumentNoteReferencePicker(workspace, editor) }, 'ghost small document-reference-add') : null,
  )
}

async function openDocumentNoteReferencePicker(workspace, editor) {
  const search = element('input', {
    class: 'input', type: 'search', placeholder: '搜索笔记文档或文件', 'aria-label': '搜索可关联的笔记',
  })
  const results = element('div', { class: 'note-picker-results', 'aria-live': 'polite' })
  let modal
  let request = 0
  const paint = async () => {
    const current = ++request
    const query = search.value.trim()
    if (!query) {
      results.replaceChildren(element('div', { class: 'note-picker-empty' }, '输入名称以搜索可关联的笔记文档和文件。'))
      return
    }
    results.replaceChildren(element('div', { class: 'note-picker-empty' }, '正在搜索…'))
    try {
      const linked = new Set((editor.noteReferences || []).map(reference => reference.note.id))
      const visible = (await api(`notes?q=${encodeURIComponent(query)}&limit=100`)).filter(node => node.kind !== 'folder' && !linked.has(node.id))
      if (current !== request) return
      results.replaceChildren(...(visible.length
        ? visible.map(node => element('button', {
          type: 'button', class: 'note-picker-row',
          onClick: async event => {
            event.currentTarget.disabled = true
            try {
              const reference = await api(`entries/${encodeURIComponent(editor.id)}/note-references`, { method: 'POST', body: { noteId: node.id } })
              editor.noteReferences = [...(editor.noteReferences || []), reference]
              modal.close(true)
              renderShell()
              showToast('已关联笔记。')
            } catch (error) {
              event.currentTarget.disabled = false
              showToast(friendlyError(error), 'error')
            }
          },
        },
        renderNoteIcon(node),
        element('span', {}, element('strong', {}, node.name), element('small', {}, `${node.kind === 'document' ? '笔记文档' : formatBytes(node.size)}  ${shortNoteId(node.id)}`))))
        : [element('div', { class: 'note-picker-empty' }, '没有匹配的笔记文档或文件。')]))
    } catch (error) {
      if (current !== request) return
      results.replaceChildren(element('div', { class: 'note-picker-empty is-error' }, friendlyError(error)))
    }
  }
  let timer = 0
  search.addEventListener('input', () => { window.clearTimeout(timer); timer = window.setTimeout(() => void paint(), 180) })
  modal = openSheet({
    title: '添加关联笔记',
    description: '关联保存在文档正文之外；笔记移动或改名后仍然有效。',
    body: element('div', { class: 'note-picker' }, search, results),
    cancelLabel: '取消',
  })
  search.focus()
}

async function removeDocumentNoteReference(workspace, editor, reference) {
  try {
    await api(`entries/${encodeURIComponent(editor.id)}/note-references/${encodeURIComponent(reference.note.id)}`, { method: 'DELETE' })
    editor.noteReferences = (editor.noteReferences || []).filter(item => item.note.id !== reference.note.id)
    if (workspace.view.editor === editor) renderShell()
    showToast('已移除关联。')
  } catch (error) { showToast(friendlyError(error), 'error') }
}

function renderMarkdownPreview(markdown, sourceLines = false) {
  if (!markdown.trim()) return element('div', { class: 'markdown-preview is-empty', role: 'document' }, '暂无正文')
  const preview = element('div', { class: 'markdown-preview', role: 'document' })
  preview.innerHTML = sourceLines ? window.DshKnowledgeMarkdown.renderMarkdownSource(markdown) : window.DshKnowledgeMarkdown.renderMarkdown(markdown)
  preview.querySelectorAll('table').forEach(table => {
    const scroller = element('div', {
      class: 'markdown-table-scroll', role: 'region', tabindex: '0',
      'aria-label': '表格内容，可横向滚动',
    })
    table.replaceWith(scroller)
    scroller.append(table)
  })
  preview.querySelectorAll('[data-note-id]').forEach(link => {
    link.setAttribute('role', 'button')
    link.setAttribute('tabindex', '0')
    link.setAttribute('title', '打开笔记文档')
    const open = event => {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      void openNoteReference(link.dataset.noteId)
    }
    link.addEventListener('click', open)
    link.addEventListener('keydown', open)
  })
  return preview
}

async function openNoteReference(id) {
  try {
    if (!await saveBeforeLeavingDocument()) return
    const node = await api(`notes/${encodeURIComponent(id)}`)
    state.view = 'notes'
    state.loading = false
    await selectNoteNode(node)
    renderShell()
  } catch (error) { showToast(friendlyError(error), 'error') }
}

function openFinalizeDocument(workspace, editor) {
  const form = element('form', { class: 'form-grid' })
  const stateField = selectField('结束状态', [
    { value: 'resolved', label: '已解决 — 问题已有最终结论' },
    { value: 'complete', label: '已收集完成 — 资料不再补充' },
  ], 'resolved')
  const note = formField('结束说明（可选）', 'textarea', '', {
    maxlength: 1000,
    placeholder: '例如：生产环境验证通过，问题关闭。',
  })
  stateField.wrapper.classList.add('span-2')
  note.wrapper.classList.add('span-2')
  form.append(stateField.wrapper, note.wrapper)
  return openSheet({
    title: `结束“${editor.title}”`,
    description: '结束后文档仍可搜索和召回，但 AI 回写、候选审核和人工编辑都会被服务端拒绝；需要修改时必须先重新打开。',
    body: form,
    primaryLabel: '确认结束并封存',
    onPrimary: async () => {
      const saved = await api(`documents/${encodeURIComponent(editor.id)}/finalize`, {
        method: 'POST',
        body: { state: stateField.input.value, note: note.input.value.trim() },
      })
      workspace.view.editor = { ...saved, tagsText: saved.tags.join(', '), dirty: false, isNew: false, saveState: '已封存' }
      workspace.view.mode = 'preview'
      await reloadDocumentWorkspace(workspace)
      renderShell()
      showToast(stateField.input.value === 'resolved' ? '文档已标记为已解决并封存。' : '文档已标记为收集完成并封存。')
      return true
    },
  })
}

function reopenDocument(workspace, editor) {
  openConfirm({
    title: `重新打开“${editor.title}”？`,
    message: '重新打开后，人工编辑、AI 回写和候选审核将恢复。',
    confirmLabel: '确认重新打开',
    onConfirm: async () => {
      const saved = await api(`documents/${encodeURIComponent(editor.id)}/reopen`, { method: 'POST' })
      workspace.view.editor = { ...saved, tagsText: saved.tags.join(', '), dirty: false, isNew: false, saveState: '已重新打开' }
      await reloadDocumentWorkspace(workspace)
      renderShell()
      showToast('文档已重新打开。')
    },
  })
}

function confirmDeleteDocument(workspace, editor) {
  openConfirm({
    title: `删除“${editor.title}”？`,
    message: '文档和对应的召回知识会被永久删除，此操作无法撤销。',
    confirmLabel: '永久删除', danger: true,
    onConfirm: async () => {
      await api(`entries/${encodeURIComponent(editor.id)}`, { method: 'DELETE' })
      workspace.view.documentId = ''
      workspace.view.editor = null
      state.stats = null
      await reloadDocumentWorkspace(workspace)
      renderShell()
      showToast('文档已删除。')
    },
  })
}

let noteListRevision = ''
const noteListIdentity = {}
let noteDragging = false
// Poll metadata only. The editor is never rebuilt for a directory-only change.
async function refreshNotesFromServer(signal, valid) {
  const selectedId = state.notes.selectedId, selectedIdentity = state.notes.selectedNode, query = state.notes.query.trim(), navigation = navigationRequest
  const expansion = [...state.notes.expandedFolders].sort().join('|')
  const lengths = new Map([...state.notes.children].map(([key, nodes]) => [key, nodes.length]))
  const searchLength = state.notes.searchResults.length
  const keys = new Set(['root', ...state.notes.expandedFolders])
  if (state.notes.currentFolderId) keys.add(state.notes.currentFolderId)
  const originalPages = new Map([...keys].map(key => [key, notePages.get(key)]))
  const stillCurrent = () => valid() && state.view === 'notes' && navigationRequest === navigation && state.notes.selectedId === selectedId && state.notes.query.trim() === query
    && state.notes.selectedNode === selectedIdentity && [...state.notes.expandedFolders].sort().join('|') === expansion
    && state.notes.searchResults.length === searchLength && [...keys].every(key => (state.notes.children.get(key)?.length || 0) === (lengths.get(key) || 0))
    && !noteDragging && [...originalPages].every(([key, page]) => notePages.get(key) === page && !page?.loading)
  const readPage = async (parentId, count, search = '') => {
    const items = []; let result
    do {
      const params = new URLSearchParams({limit: '40', paged: '1'})
      if (parentId) params.set('parentId', parentId)
      if (search) params.set('q', search)
      if (result?.nextCursor) params.set('cursor', result.nextCursor)
      result = await api(`notes?${params}`, {signal})
      items.push(...result.items)
    } while (result.nextCursor && items.length < count)
    return {...result, items}
  }
  const pages = new Map()
  // Bound parallel work rather than making one request per cached folder at once.
  const queue = [...keys]
  await Promise.all([0, 1].map(async () => {
    while (queue.length) {
      const key = queue.shift()
      try { pages.set(key, await readPage(key === 'root' ? null : key, Math.max(40, state.notes.children.get(key)?.length || 0))) }
      catch (error) { if (error.status === 404) pages.set(key, {items: [], total: 0, nextCursor: ''}); else throw error }
    }
  }))
  const search = query ? await readPage(null, Math.max(40, state.notes.searchResults.length), query) : null
  let selected = null
  if (selectedId) {
    try { selected = await api(`notes/${encodeURIComponent(selectedId)}`, {signal}) }
    catch(error) { if (error.status !== 404) throw error }
  }
  const breadcrumbs = [], seen = new Set()
  let parent = selected?.parentId
  while (parent) {
    if (seen.has(parent) || seen.size > 24) throw new Error('笔记目录关系异常')
    seen.add(parent)
    const node = await api(`notes/${encodeURIComponent(parent)}`, {signal})
    breadcrumbs.unshift(node); parent = node.parentId
  }
  if (selected?.kind === 'folder') breadcrumbs.push(selected)
  if (!stillCurrent()) return false
  for (const key of state.notes.loadedFolders) if (!keys.has(key)) { state.notes.loadedFolders.delete(key); state.notes.children.delete(key); notePages.delete(key) }
  for (const [key, result] of pages) {
    state.notes.children.set(key, result.items); state.notes.loadedFolders.add(key)
    notePages.set(key, {nextCursor: result.nextCursor || '', total: result.total, loading: false, error: ''})
  }
  if (search) { state.notes.searchResults = search.items; noteSearchPage = {nextCursor: search.nextCursor || '', total: search.total, loading: false, error: ''} }
  const tree = document.querySelector('.notes-tree')
  if (tree) { const top = tree.scrollTop; tree.replaceChildren(query ? renderNoteSearchResults() : renderNoteTreeBranch(null)); tree.scrollTop = top }
  const total = document.querySelector('.notes-browser-header > div:first-child > span')
  if (total) total.textContent = `${pages.get('root')?.total ?? 0} 个根目录项目`
  if (selected && !state.notes.titleDirty && !state.notes.renaming) {
    Object.assign(state.notes.selectedNode, selected)
    state.notes.breadcrumbs = breadcrumbs
    const title = document.querySelector('.notes-document-title')
    if (title && document.activeElement !== title) title.textContent = editableNoteTitle(selected)
    document.querySelector('.notes-document-toolbar .notes-breadcrumb')?.replaceWith(renderNoteDocumentBreadcrumb(selected))
  }
  if (!selected && selectedId) {
    if (state.notes.dirty || state.notes.titleDirty || state.notes.saving) {
      documentSyncState = {key: `note:${selectedId}`, status: 'missing'}; renderDocumentSyncNotice()
    } else { releaseNoteEditors(); clearNoteSelection(); state.notes.currentFolderId = null }
  }
  if (!state.notes.selectedNode || state.notes.selectedNode.kind === 'folder') {
    const content = document.querySelector('.notes-content'), top = content?.scrollTop || 0
    content?.replaceWith(renderNoteFolderContent(state.notes.selectedNode))
    const replacement = document.querySelector('.notes-content'); if (replacement) replacement.scrollTop = top
  }
  documentSync.wake()
  return true
}

let noteWorkspaceStatus
function noteWorkspaceStatusText() {
  const s = noteWorkspaceStatus
  if (!s) return '正在检查同步状态'
  if (s.mode !== 'remote') return s.warning || '已保存至本机 · 支持 Markdown 文件编辑'
  if (s.conflicts?.length) return `${s.conflicts.length} 项同步冲突 · 双方内容已保留`
  if (s.pending) return `已保存至本机 · ${s.pending} 项待同步`
  return s.state === 'online' ? '远程已同步 · 本机副本已保存' : s.message
}
async function refreshNoteWorkspaceStatus() {
  if (state.view !== 'notes' || document.hidden) return
  try { noteWorkspaceStatus = await api('note-workspace') } catch { noteWorkspaceStatus = { mode: 'remote', message: '暂时无法读取同步状态' } }
  for (const node of document.querySelectorAll('[data-note-workspace-status]')) node.textContent = noteWorkspaceStatusText()
}
setInterval(() => { void refreshNoteWorkspaceStatus() }, 15000)

async function openNoteWorkspaceStatus() {
  const status = await api('note-workspace')
  const body = element('div', { class: 'sync-conflict-body' },
    element('p', { role: 'status' }, status.mode === 'remote' ? `${status.message}；${status.pending || 0} 项待同步，${status.conflicts?.length || 0} 项冲突。` : '本地笔记工作区：正文和附件可通过下方目录访问。'),
    element('p', {}, '这是 DSH 所在服务器上的目录。Obsidian 选择“打开文件夹作为仓库”即可读取；其他电脑需要先挂载该目录。'),
    element('code', { style: 'overflow-wrap:anywhere' }, status.path || '未配置本地文件工作区'),
    element('p', {}, '支持 Markdown 编辑、新建及可识别的改名和移动。文件稳定后同步；删除需连续检查至少 30 秒，再移入可恢复的回收站。挂载异常时暂停同步。'),
    status.warning ? element('p', { role: 'alert' }, status.warning) : null,
    status.externalConflicts ? element('p', { role: 'alert' }, `${status.externalConflicts} 项外部变化需要处理，双方内容均保留。`) : null,
    status.externalMissing ? element('p', {}, `${status.externalMissing} 个文件缺失，正在确认移动或删除。`) : null,
    ...(status.externalIssues || []).map(item => element('div', {}, element('strong', {}, item.path), actionButton('查看冲突', () => openExternalNoteConflict(item), 'small'))),
    (status.recycle || []).length ? element('details', {}, element('summary', {}, `回收站 · ${status.recycle.length} 项`), ...status.recycle.map(item => element('div', {}, element('span', {}, item.path), actionButton('恢复', async () => { await api('note-workspace/recycle/restore', { method: 'POST', body: { id: item.id } }); modal.close(); await loadNotes(); renderShell(); await openNoteWorkspaceStatus() }, 'small')))) : null,
    (status.events || []).length ? element('details', {}, element('summary', {}, '最近文件活动'), ...status.events.slice(0, 30).map(item => element('p', {}, `${formatDate(item.time)} · ${item.action} · ${item.path}`))) : null,
    ...(status.conflicts || []).map(item => element('div', {}, element('strong', {}, item.name), element('p', {}, item.reason), actionButton('处理冲突', () => openNoteWorkspaceConflict(item), 'small'))),
  )
  let modal
  modal = openModal({ title: '笔记同步与本地文件', body, cancelLabel: '关闭', primaryLabel: '立即同步', onPrimary: async () => { await api('note-workspace', { method: 'POST' }); modal.close(); await openNoteWorkspaceStatus(); return true } })
}
async function openExternalNoteConflict(item) {
  const detail = await api(`note-workspace/external?id=${encodeURIComponent(item.id)}`)
  let dialog
  const choose = async choice => {
    await api('note-workspace/external/resolve', { method: 'POST', body: { id: item.id, choice, fingerprint: detail.fingerprint, externalHash: detail.externalHash } })
    dialog.close(); await loadNotes(); renderShell()
  }
  const body = element('div', { class: 'sync-conflict-body' },
    element('p', {}, '确认时会重新检查双方版本；被替换的外部文件保留在 .dsh-history，知识库原版本保留在页面历史中。'),
    element('div', { class: 'sync-merge-columns' },
      element('section', {}, element('h3', {}, '知识库版本'), element('textarea', { class: 'input sync-merge-content', readonly: true, 'aria-label': '知识库版本' }, detail.applicationText)),
      element('section', {}, element('h3', {}, '外部文件'), detail.externalText === null ? element('p', {}, '原路径文件已不存在；请先检查是否改名或移动。') : element('textarea', { class: 'input sync-merge-content', readonly: true, 'aria-label': '外部文件版本' }, detail.externalText))),
    actionButton(detail.externalText === null ? '恢复知识库文件到原路径' : '采用知识库版本', () => choose('application'), 'small'),
    detail.externalText === null ? null : actionButton('采用外部版本', () => choose('external'), 'small'))
  if (detail.externalText === null && detail.candidates?.length) {
    const picker = element('select', { class: 'select', 'aria-label': '文件移动后的路径' }, ...detail.candidates.map(candidate => element('option', { value: candidate.path }, candidate.path)))
    body.append(element('p', {}, '如果文件只是改名或移动，请选择新路径，继续使用原笔记和历史。'), picker,
      actionButton('关联选中的路径', async () => {
        const candidate = detail.candidates.find(candidate => candidate.path === picker.value)
        await api('note-workspace/external/link', { method: 'POST', body: { id: item.id, path: candidate.path, signature: candidate.signature, fingerprint: detail.fingerprint } })
        dialog.close(); await loadNotes(); renderShell()
      }, 'small'))
  }
  dialog = openModal({ title: `外部文件冲突：${item.path}`, body, cancelLabel: '暂不处理' })
}

async function openNoteWorkspaceConflict(item) {
  const detail = await api(`note-workspace/conflict?id=${encodeURIComponent(item.id)}`)
  const body = element('div', { class: 'sync-conflict-body' },
    element('p', {}, '双方内容保留。选择远程版本后，本地旧内容仍保存在历史版本中。'),
    element('div', { class: 'sync-merge-columns' },
      element('section', {}, element('h3', {}, '本地版本'), element('textarea', { class: 'input sync-merge-content', readonly: true, 'aria-label': '本地冲突内容' }, detail.localText)),
      element('section', {}, element('h3', {}, '远程版本'), element('textarea', { class: 'input sync-merge-content', readonly: true, 'aria-label': '远程冲突内容' }, detail.remoteText))),
  )
  const choose = choice => openConfirm({ title: choice === 'local' ? '用本地版本更新远程？' : '使用远程版本？', message: '提交时会再次核对双方版本。内容变化后需要重新查看，不会直接覆盖新修改。', confirmLabel: '确认', danger: true,
    onConfirm: async () => { await api('note-workspace/resolve', { method: 'POST', body: { id: item.id, choice, remoteFingerprint: detail.remoteFingerprint, localVersion: detail.localVersion } }); await loadNotes(); renderShell() } })
  body.append(actionButton('使用远程版本', () => choose('remote'), 'small'))
  if(detail.canKeepLocal) body.append(actionButton('使用本地版本', () => choose('local'), 'small'))
  openModal({ title: `处理冲突：${item.name}`, body, cancelLabel: '暂不处理' })
}

function renderNotes() {
  const fileInput = element('input', {
    class: 'visually-hidden', type: 'file', multiple: true, tabindex: '-1',
    onChange: event => { void uploadNoteFiles([...event.target.files], state.notes.currentFolderId); event.target.value = '' },
  })
  const rootNodes = state.notes.children.get('root') || []
  const tree = state.notes.query.trim() ? renderNoteSearchResults() : renderNoteTreeBranch(null)
  const workspace = element('section', {
    class: 'notes-workspace', 'data-drop-active': 'false',
    'data-browser-open': String(state.notes.browserOpen),
    onDragEnter: noteWorkspaceDragEnter, onDragOver: noteWorkspaceDragEnter,
    onDragLeave: noteWorkspaceDragLeave,
    onDrop: event => { void dropNoteNode(event, state.notes.currentFolderId) },
  },
    state.notes.browserOpen ? element('button', {
      type: 'button', class: 'notes-browser-scrim', 'aria-label': '关闭笔记目录',
      onClick: () => { state.notes.browserOpen = false; renderShell() },
    }) : null,
    element('aside', { class: 'notes-browser', 'aria-label': '笔记目录' },
      element('header', { class: 'notes-browser-header' },
        element('div', {}, element('h2', {}, '目录'), element('span', {}, `${notePages.get('root')?.total ?? rootNodes.length} 个根目录项目`)),
        element('div', { class: 'notes-browser-actions' },
          actionButton('新建', () => openCreateNoteDocument(), 'primary small'),
          actionButton('目录', () => openCreateNoteFolder(), 'small'),
          actionButton('导入', () => fileInput.click(), 'ghost small'),
          actionButton('同步与本地文件', openNoteWorkspaceStatus, 'ghost small'),
          fileInput,
        ),
      ),
      element('p', { class: 'notes-save-state', role: 'status', 'aria-live': 'polite', 'data-note-workspace-status': '' }, noteWorkspaceStatusText()),
      element('div', { class: 'notes-search' }, element('input', {
        class: 'input', type: 'search', value: state.notes.query, placeholder: '搜索笔记文档', 'aria-label': '搜索笔记文档',
        onInput: event => scheduleNoteSearch(event.target.value),
      })),
      element('div', {
        class: 'notes-tree', role: 'tree', 'data-scroll-key': 'notes-tree',
        onDragOver: event => {
          activateNoteFolderDropTarget(event, { kind: 'folder', name: '笔记根目录' })
        },
        onDragLeave: leaveDropRegion,
        onDrop: event => { void dropNoteNode(event, null) },
      }, tree),
    ),
    renderNoteContent(),
    element('div', { class: 'notes-drop-overlay', 'aria-hidden': 'true' },
      element('strong', {}, '放开以导入当前目录'),
      element('span', {}, '支持文件和完整目录，原有目录层级会被保留。')),
    renderNoteTransfer(),
  )
  return element('section', { class: 'notes-page', 'aria-label': '笔记工作区' }, workspace)
}

async function loadNoteShares(signal) {
  try {
    state.notes.shares = await api('notes/shares', { signal })
    state.notes.shareError = ''
  } catch (error) {
    if (error.name === 'AbortError') throw error
    state.notes.shareError = friendlyError(error)
  }
  return state.notes.shares
}

async function refreshNoteShares() {
  await loadNoteShares()
  renderShell()
  if (!state.notes.shareError) showToast('分享列表已刷新。')
}

function renderShares() {
  return element('section', { class: 'shares-page', 'aria-label': '已分享笔记' },
    element('div', { class: 'section-heading shares-heading' },
      element('div', {}, element('h2', {}, '分享空间'), element('p', {}, '管理本机生成的只读链接，或将别人分享的内容复制到你的笔记工作区。')),
      element('div', { class: 'shares-heading-actions' },
        actionButton('从分享导入', openImportNoteShare, 'primary small'),
        actionButton('刷新', () => { void refreshNoteShares() }, 'ghost small'),
      ),
    ),
    element('section', { class: 'panel shares-panel' },
      element('header', { class: 'panel-header shares-panel-header' },
        element('div', {}, element('h3', {}, '本机已分享'), element('p', {}, `${state.notes.shares.length} 项 · 原内容更新后分享链接自动同步`)),
      ),
      element('div', { class: 'shares-panel-body' },
    state.notes.shareError
      ? element('div', { class: 'notes-share-error', role: 'alert' }, element('strong', {}, '分享列表加载失败'), element('p', {}, state.notes.shareError), actionButton('重试', () => { void refreshNoteShares() }, 'small'))
      : state.notes.shares.length
        ? element('div', { class: 'notes-share-list' }, state.notes.shares.map(renderNoteShareRow))
        : element('div', { class: 'notes-folder-empty notes-share-empty' },
          element('span', { class: 'notes-share-empty-mark', 'aria-hidden': 'true' }),
          element('h3', {}, '还没有分享内容'),
          element('p', {}, '打开一篇笔记或目录，选择“分享”即可生成只读链接。'),
          element('div', {}, actionButton('打开笔记文档', () => { void navigate('notes') }, 'primary small')),
        ),
      ),
    ),
  )
}

function renderNoteShareRow(share) {
  const url = noteShareUrl(share)
  return element('article', { class: 'notes-share-row' },
    element('button', { type: 'button', class: 'notes-share-main', onClick: () => { void openSharedNoteOriginal(share) } },
      renderNoteIcon(share.node, true),
      element('span', {}, element('strong', {}, share.node.name), element('small', {}, share.node.kind === 'folder' ? '共享目录及其子项' : noteKindLabel(share.node))),
    ),
    element('div', { class: 'notes-share-meta' },
      element('span', {}, '分享于', element('time', { datetime: share.createdAt }, formatDate(share.createdAt))),
      element('span', {}, '原内容更新后链接自动同步'),
    ),
    element('div', { class: 'notes-share-actions' },
      actionButton('打开原文', () => { void openSharedNoteOriginal(share) }, 'ghost small'),
      actionButton('复制链接', () => copyText(url, '分享链接已复制。'), 'small'),
      actionButton('管理', () => showNoteShareDialog(share), 'ghost small'),
    ),
  )
}

function openImportNoteShare() {
  const urlField = formField('分享链接', 'input', '', {
    type: 'url', required: true, inputmode: 'url', autocomplete: 'off',
    placeholder: 'https://example.com/knowledge-api/v1/shared/share_…',
  })
  const destination = selectField('导入到', [{ value: '', label: '笔记文档（根目录）' }], '')
  destination.input.disabled = true
  const inspectButton = actionButton('读取分享', () => { void inspect() }, 'small')
  const fieldError = element('p', { class: 'share-import-field-error', role: 'alert', hidden: true })
  const privateConfirmation = element('div', { class: 'share-import-note', hidden: true, role: 'status' })
  const preview = element('div', { class: 'share-import-preview', 'data-state': 'empty', 'aria-live': 'polite' },
    element('span', { class: 'share-import-preview-mark', 'aria-hidden': 'true' }, interfaceIcon('share-import')),
    element('div', {}, element('strong', {}, '等待读取分享'), element('p', {}, '读取后会显示类型、文件数量与大小；导入前不会写入任何内容。')),
  )
  const destinationHint = element('span', { class: 'field-hint' }, '正在读取你的笔记目录…')
  destination.wrapper.append(destinationHint)
  const inputRow = element('div', { class: 'share-import-url-row' }, urlField.input, inspectButton)
  urlField.wrapper.replaceChildren(element('label', {}, '分享链接'), inputRow, fieldError)
  const form = element('form', { class: 'share-import-form', onSubmit: event => { event.preventDefault(); void inspect() } },
    urlField.wrapper,
    privateConfirmation,
    preview,
    destination.wrapper,
    element('p', { class: 'share-import-note' }, '导入会创建一份独立副本；之后对方更新或停止分享，都不会改动你已经导入的内容。'),
  )
  let inspectedUrl = ''
  let confirmedPrivateUrl = ''

  const showFieldError = message => {
    fieldError.textContent = message
    fieldError.hidden = !message
    urlField.input.setAttribute('aria-invalid', String(Boolean(message)))
  }
  const renderPreview = manifest => {
    const kind = manifest.share.kind === 'folder' ? '目录' : manifest.share.kind === 'document' ? 'Markdown 文档' : '文件'
    preview.dataset.state = 'ready'
    preview.replaceChildren(
      renderNoteIcon({ kind: manifest.share.kind, name: manifest.share.name, mediaType: null }, true),
      element('div', {},
        element('strong', {}, manifest.share.name),
        element('p', {}, `${kind} · ${manifest.share.fileCount} 个文件 · ${formatBytes(manifest.share.totalSize)}`),
      ),
      manifest.truncated ? badge('超过导入上限', 'danger') : badge('可以导入', 'success'),
    )
  }
  const inspect = async () => {
    if (inspectButton.disabled) return false
    if (!urlField.input.reportValidity()) return false
    const requestedUrl = urlField.input.value.trim()
    urlField.input.disabled = true
    privateConfirmation.hidden = true
    inspectButton.disabled = true
    inspectButton.setAttribute('aria-busy', 'true')
    inspectButton.textContent = '正在读取…'
    showFieldError('')
    preview.dataset.state = 'loading'
    try {
      const result = await api('notes/import-share/inspect', { method: 'POST', body: { url: requestedUrl, confirmPrivateShare: confirmedPrivateUrl === requestedUrl } })
      inspectedUrl = requestedUrl
      renderPreview(result.manifest)
      return !result.manifest.truncated
    } catch (error) {
      inspectedUrl = ''
      preview.dataset.state = 'error'
      preview.replaceChildren(
        element('span', { class: 'share-import-preview-mark', 'aria-hidden': 'true' }, interfaceIcon('share-import')),
        element('div', {}, element('strong', {}, '无法读取这个分享'), element('p', {}, '请检查链接是否完整、分享是否仍有效。')),
      )
      showFieldError(friendlyError(error))
      if (error.code === 'PRIVATE_SHARE_CONFIRMATION_REQUIRED' && error.origin === new URL(requestedUrl).origin) {
        confirmedPrivateUrl = ''
        showFieldError('')
        preview.dataset.state = 'empty'
        preview.replaceChildren(
          element('span', { class: 'share-import-preview-mark', 'aria-hidden': 'true' }, interfaceIcon('share-import')),
          element('div', {}, element('strong', {}, '等待内网访问确认'), element('p', {}, '确认后读取分享清单，不会立即导入。')),
        )
        privateConfirmation.replaceChildren(
          element('p', {}, `目标 ${error.origin} 解析到内网地址。确认后，DSH 服务端将访问此链接的分享接口；请仅允许你信任的来源。授权仅用于本次读取和导入，不会保存到白名单。`),
          actionButton('允许本次内网分享并读取', () => { confirmedPrivateUrl = requestedUrl; void inspect() }, 'small'),
        )
        privateConfirmation.hidden = false
      }
      return false
    } finally {
      inspectButton.disabled = false
      urlField.input.disabled = false
      inspectButton.removeAttribute('aria-busy')
      inspectButton.textContent = '读取分享'
    }
  }
  urlField.input.addEventListener('input', () => {
    confirmedPrivateUrl = ''
    privateConfirmation.hidden = true
    if (urlField.input.value.trim() !== inspectedUrl) {
      inspectedUrl = ''
      preview.dataset.state = 'empty'
    }
    showFieldError('')
  })

  openModal({
    title: '从分享导入',
    description: '把只读分享复制到你的笔记工作区',
    body: form,
    primaryLabel: '导入笔记',
    className: 'share-import-dialog',
    onPrimary: async () => {
      const requestedUrl = urlField.input.value.trim()
      if (!requestedUrl || inspectedUrl !== requestedUrl) {
        showFieldError('请先读取并确认分享内容。')
        urlField.input.focus()
        return false
      }
      showFieldError('')
      try {
        const result = await api('notes/import-share', {
          method: 'POST', body: { url: requestedUrl, parentId: destination.input.value || null, confirmPrivateShare: confirmedPrivateUrl === requestedUrl },
        })
        state.notes.children.clear()
        state.notes.loadedFolders.clear()
        showToast(`已导入“${result.root.name}”，共 ${result.importedNodes} 项。`)
        return true
      } catch (error) {
        showFieldError(friendlyError(error))
        return false
      }
    },
  })

  void loadShareImportDestinations().then(options => {
    destination.input.replaceChildren(...options.map(option => element('option', { value: option.value }, option.label)))
    destination.input.disabled = false
    destinationHint.textContent = options.length > 1 ? `可选择 ${options.length - 1} 个已有目录` : '当前会导入到笔记根目录'
  }).catch(error => {
    destination.input.disabled = false
    destinationHint.textContent = `目录读取失败，将导入到根目录：${friendlyError(error)}`
  })
}

async function loadShareImportDestinations() {
  const options = [{ value: '', label: '笔记文档（根目录）' }]
  const folders = await api('notes?kind=folder&recursive=1&limit=500')
  const byId = new Map(folders.map(node => [node.id, node]))
  for (const node of folders) {
    const names = [node.name], seen = new Set([node.id])
    let parent = byId.get(node.parentId)
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id); names.unshift(parent.name); parent = byId.get(parent.parentId)
    }
    options.push({ value: node.id, label: names.join('/') })
  }
  return options
}

function renderNoteTransfer() {
  const transfer = state.notes.transfer
  if (!transfer) return null
  const dismissible = transfer.phase === 'complete' || transfer.phase === 'error'
  return element('section', {
    class: 'notes-transfer', 'data-note-transfer': transfer.id, 'data-state': transfer.phase,
    role: transfer.phase === 'error' ? 'alert' : 'status', 'aria-live': 'polite',
  },
    element('div', { class: 'notes-transfer-heading' },
      element('span', { class: 'notes-transfer-mark', 'aria-hidden': 'true' }),
      element('strong', { class: 'notes-transfer-title' }, noteTransferTitle(transfer)),
      dismissible ? actionButton('关闭', dismissNoteTransfer, 'ghost tiny notes-transfer-close', { 'aria-label': '关闭导入进度' }) : null,
    ),
    element('div', { class: 'notes-transfer-detail', title: transfer.currentName || '' }, noteTransferDetail(transfer)),
    element('div', {
      class: 'notes-transfer-track', role: 'progressbar',
      'aria-label': '笔记导入进度', 'aria-valuemin': '0', 'aria-valuemax': '100',
      'aria-valuenow': transfer.phase === 'scanning' ? undefined : String(noteTransferPercent(transfer)),
    }, element('span', { class: 'notes-transfer-fill' })),
    element('div', { class: 'notes-transfer-meta' },
      element('span', { class: 'notes-transfer-count' }, noteTransferCount(transfer)),
      element('span', { class: 'notes-transfer-percent' }, transfer.phase === 'scanning' ? '正在整理' : `${noteTransferPercent(transfer)}%`),
    ),
  )
}

function renderNoteTreeBranch(parentId, depth = 0) {
  const key = parentId || 'root'
  const nodes = state.notes.children.get(key) || []
  if (!nodes.length && depth === 0) {
    return element('div', { class: 'notes-tree-empty' }, element('strong', {}, '还没有笔记'), element('span', {}, '新建目录或文档开始整理。'))
  }
  return element('div', { class: 'notes-tree-branch', role: depth ? 'group' : undefined }, nodes.map(node => {
    const selected = state.notes.selectedId === node.id
    const expanded = node.kind === 'folder' && state.notes.expandedFolders.has(node.id)
    const row = element('div', {
      class: 'notes-tree-item', 'data-kind': node.kind, 'data-selected': String(selected),
      'data-note-id': node.id,
      draggable: 'true',
      onDragStart: event => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('application/x-dsh-note-id', node.id)
        event.currentTarget.dataset.dragging = 'true'
      },
      onDragEnd: () => clearNoteDragState(),
    },
      element('button', {
        type: 'button', class: 'notes-tree-row', role: 'treeitem',
        'aria-selected': String(selected), 'aria-expanded': node.kind === 'folder' ? String(expanded) : undefined,
        onClick: () => { void selectNoteNode(node, { toggleFolder: node.kind === 'folder' }) },
      },
        node.kind === 'folder' ? element('span', { class: 'notes-tree-chevron', 'aria-hidden': 'true' }) : element('span', { class: 'notes-tree-spacer' }),
        renderNoteIcon(node),
        element('span', { class: 'notes-tree-name', title: node.name }, node.name),
      ),
      element('div', { class: 'notes-row-actions' },
        actionButton('重命名', event => { event.stopPropagation(); openRenameNoteNode(node) }, 'ghost tiny'),
        actionButton('复制', event => { event.stopPropagation(); void copyNoteNode(node) }, 'ghost tiny'),
        actionButton('删除', event => { event.stopPropagation(); void confirmDeleteNoteNode(node) }, 'ghost tiny danger-text'),
      ),
    )
    const children = expanded
      ? state.notes.loadedFolders.has(node.id)
        ? renderNoteTreeBranch(node.id, depth + 1)
        : element('div', { class: 'notes-tree-loading', role: 'status' }, '正在读取…')
      : null
    return element('div', { class: 'notes-tree-node', 'data-note-folder': node.kind === 'folder' ? node.id : undefined,
      onDragEnter: event => activateNoteFolderDropTarget(event, node),
      onDragOver: event => activateNoteFolderDropTarget(event, node),
      onDragLeave: event => { leaveDropRegion(event); if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.dataset.dropTarget = 'false' },
      onDrop: event => { if (node.kind === 'folder') void dropNoteNode(event, node.id) },
    }, row, children)
  }), renderNotePageFooter(parentId))
}

function renderNoteSearchResults() {
  if (!state.notes.searchResults.length) return element('div', { class: 'notes-tree-empty' }, noteSearchPage.loading ? '正在搜索…' : noteSearchPage.error || '没有匹配的笔记文档。',
    noteSearchPage.error ? actionButton('重试', () => loadNoteSearch(false), 'ghost small') : null)
  return element('div', { class: 'notes-search-results' }, state.notes.searchResults.map(node => element('button', {
    type: 'button', class: 'notes-search-row',
    onClick: () => { void selectNoteNode(node) },
  }, renderNoteIcon(node), element('span', {}, element('strong', {}, node.name), element('small', {}, noteKindLabel(node))))),
  noteSearchPage.nextCursor ? element('div', { class: 'list-load-footer' },
    element('span', { role: 'status' }, noteSearchPage.error || `已显示 ${state.notes.searchResults.length} / ${noteSearchPage.total}`),
    actionButton(noteSearchPage.loading ? '正在加载…' : noteSearchPage.error ? '重试加载' : '加载更多', () => loadNoteSearch(true), 'ghost small', {
      disabled: noteSearchPage.loading, 'data-load-more': noteSearchPage.error ? 'manual' : 'auto',
    })) : null)
}

function renderNoteContent() {
  const node = state.notes.selectedNode
  if (!node) return renderNoteFolderContent(null)
  if (state.notes.loadingNodeId === node.id) return renderNoteSelectionLoading(node)
  if (node.kind === 'folder') return renderNoteFolderContent(node)
  if (node.kind === 'document') return renderNoteDocument(node)
  return renderNoteFile(node)
}

function renderNoteSelectionLoading(node) {
  return element('main', { class: `notes-content notes-selection-loading is-${node.kind}`, role: 'status', 'aria-label': `正在打开 ${node.name}` },
    element('header', { class: 'notes-content-header' },
      element('div', { class: 'notes-breadcrumb' }, element('span', {}, '笔记文档'), element('span', { 'aria-hidden': 'true' }, '/'), element('strong', {}, node.name)),
      element('div', { class: 'notes-content-title' }, element('div', {}, element('h2', {}, node.name), element('p', {}, node.kind === 'folder' ? '正在读取目录内容' : '正在按需读取文档内容'))),
    ),
    element('div', { class: 'notes-selection-skeleton', 'aria-hidden': 'true' },
      element('div', { class: 'skeleton-line skeleton-paper-title' }),
      ...Array.from({ length: node.kind === 'folder' ? 6 : 9 }, (_, index) => element('div', { class: `skeleton-line skeleton-paper-row is-${index % 4}` })),
    ),
  )
}

function renderNoteFolderContent(folder) {
  const parentId = folder?.id || null
  const children = state.notes.children.get(parentId || 'root') || []
  return element('main', {
    class: 'notes-content is-folder', 'data-scroll-key': `notes-folder:${parentId || 'root'}`,
    onDragOver: event => activateNoteFolderDropTarget(event, { kind: 'folder', name: folder?.name || '笔记根目录' }),
    onDragLeave: leaveDropRegion,
    onDrop: event => void dropNoteNode(event, parentId),
  },
    renderNoteContentHeader(folder),
    children.length
      ? element('div', { class: 'notes-file-table' },
        element('div', { class: 'notes-file-columns', 'aria-hidden': 'true' },
          element('span', {}, '名称'), element('span', {}, '更新时间'), element('span', {}, '大小'), element('span', {}, '操作')),
        element('div', { class: 'notes-file-list', role: 'list' }, children.map(node => element('div', {
        class: 'notes-file-row', role: 'listitem', draggable: 'true', 'data-note-id': node.id, 'data-kind': node.kind,
        onDragStart: event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('application/x-dsh-note-id', node.id) },
        onDragEnter: event => activateNoteFolderDropTarget(event, node),
        onDragOver: event => activateNoteFolderDropTarget(event, node),
        onDragLeave: event => { leaveDropRegion(event); if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.dataset.dropTarget = 'false' },
        onDrop: event => { if (node.kind === 'folder') void dropNoteNode(event, node.id) },
        onDblClick: () => { void selectNoteNode(node, { toggleFolder: node.kind === 'folder' }) },
      },
        element('button', { type: 'button', class: 'notes-file-main', onClick: () => { void selectNoteNode(node) } },
          renderNoteIcon(node, true),
          element('span', {}, element('strong', {}, node.name), element('small', {}, noteKindLabel(node))),
        ),
        element('time', { datetime: node.updatedAt, 'data-label': '更新' }, formatDate(node.updatedAt)),
        element('span', { class: 'notes-file-size', 'data-label': node.kind === 'folder' ? '类型' : '大小' }, node.kind === 'folder' ? '目录' : formatBytes(node.size)),
        element('div', { class: 'notes-file-actions' },
          node.kind !== 'folder' ? noteDownloadButton(node, 'ghost tiny') : null,
          actionButton(noteShareForNode(node.id) ? '分享中' : '分享', () => { void openNoteShare(node) }, 'ghost tiny'),
          actionButton('重命名', () => openRenameNoteNode(node), 'ghost tiny'),
          actionButton('复制', () => { void copyNoteNode(node) }, 'ghost tiny'),
          actionButton('删除', () => { void confirmDeleteNoteNode(node) }, 'ghost tiny danger-text'),
        ),
        ))))
      : element('div', { class: 'notes-folder-empty' },
        element('span', { class: 'notes-empty-folder-mark', 'aria-hidden': 'true' }),
        element('h3', {}, '这个目录还是空的'),
        element('p', {}, '可以新建笔记文档、建立子目录，或把本地文件拖到这里。'),
        element('div', {}, actionButton('新建文档', () => openCreateNoteDocument(parentId), 'primary small'), actionButton('新建目录', () => openCreateNoteFolder(parentId), 'small')),
      ),
    renderNotePageFooter(parentId),
  )
}

function renderNotePageFooter(parentId) {
  const page = notePages.get(parentId || 'root')
  if (!page?.nextCursor && !page?.error) return null
  return element('div', { class: 'list-load-footer' },
    element('span', { role: 'status' }, page.error || `已显示 ${(state.notes.children.get(parentId || 'root') || []).length} / ${page.total}`),
    actionButton(page.loading ? '正在加载…' : page.error ? '重试加载' : '加载更多', async () => {
      const route = navigationRequest
      const pending = loadNoteChildren(parentId, false, { append: true, signal: navigationController?.signal })
      renderShell()
      try { await pending } catch (error) { if (error.name !== 'AbortError') showToast(friendlyError(error), 'error') }
      if (route === navigationRequest) renderShell()
    }, 'ghost small', { disabled: page.loading, 'data-load-more': page.error ? 'manual' : 'auto', 'aria-label': '加载更多笔记' }))
}

function renderNoteContentHeader(folder) {
  const path = folder ? [...state.notes.breadcrumbs] : []
  return element('header', { class: 'notes-content-header' },
    element('nav', { class: 'notes-breadcrumb', 'aria-label': '当前位置' },
      element('button', { type: 'button', onClick: () => { void openNoteRoot() } }, '笔记文档'),
      path.map(node => element('span', {}, element('span', { 'aria-hidden': 'true' }, '/'), element('button', { type: 'button', onClick: () => { void selectNoteNode(node) } }, node.name))),
    ),
    element('div', { class: 'notes-content-title' },
      element('div', {}, element('h2', {}, folder?.name || '全部笔记'), element('p', {}, `${notePages.get(folder?.id || 'root')?.total ?? (state.notes.children.get(folder?.id || 'root') || []).length} 个项目`)),
      element('div', { class: 'notes-content-actions' },
        folder ? actionButton(noteShareForNode(folder.id) ? '分享中' : '分享目录', () => { void openNoteShare(folder) }, 'ghost small') : null,
        actionButton('已分享', () => { void navigate('shares') }, 'ghost small'),
        actionButton('新建文档', () => openCreateNoteDocument(folder?.id || null), 'primary small'),
        actionButton('新建目录', () => openCreateNoteFolder(folder?.id || null), 'small'),
      ),
    ),
  )
}

function renderNoteDocument(node) {
  return renderEditableNote(node)
}

function renderEditableNote(node) {
  const markdown = isMarkdownNote(node)
  const title = editableNoteTitle(node)
  const editor = markdown
    ? element('div', { class: 'notes-live-editor', role: 'status', 'aria-label': `正在打开 ${node.name}` },
      element('div', { class: 'notes-editor-loading' }, '正在打开文档…'))
    : createPlainTextNoteEditor(node)
  const scrollHost = element('div', { class: 'notes-document-scroll', 'data-scroll-key': `notes-document:${node.id}` },
    element('h1', {
      class: 'notes-document-title', contenteditable: 'plaintext-only', spellcheck: 'false',
      'aria-label': `修改 ${node.name} 的标题`, title: '点击修改标题',
      onInput: () => { state.notes.titleDirty = true },
      onBlur: event => { void saveEditableNoteTitle(event.currentTarget, node) },
      onKeyDown: event => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
        if (event.key === 'Escape') { event.preventDefault(); event.currentTarget.textContent = editableNoteTitle(state.notes.selectedNode || node); state.notes.titleDirty = false; event.currentTarget.blur() }
      },
    }, title),
    editor,
  )
  const outlineHost = markdown ? element('aside', { id: 'dsh-note-outline', class: 'notes-editor-outline', 'aria-label': '文档大纲', 'aria-hidden': 'true' }) : null
  const editorFrame = markdown
    ? element('div', { class: 'notes-editor-frame', 'data-outline-open': 'false', 'data-find-open': 'false' }, scrollHost, outlineHost)
    : scrollHost
  if (markdown) mountMarkdownNoteEditor(editor, node, editorFrame, scrollHost, outlineHost)
  else mountPlainTextNoteEditor(editor, node)
  return element('main', { class: `notes-content is-document${markdown ? '' : ' has-line-numbers'}` },
    renderNoteFileToolbar(node, { editable: true, enhanced: markdown }),
    editorFrame,
    renderNoteFileStatusbar(node),
  )
}

function editableNoteTitle(node) {
  return node.kind === 'document' ? node.name.replace(/\.md$/i, '') : node.name
}

async function saveEditableNoteTitle(editor, node) {
  node = state.notes.selectedNode?.id === node.id ? state.notes.selectedNode : node
  const title = readPlainTextEditor(editor).replace(/\s+/g, ' ').trim()
  const name = node.kind === 'document' && title ? `${title.replace(/\.md$/i, '')}.md` : title
  if (!name) {
    editor.textContent = editableNoteTitle(node)
    state.notes.titleDirty = false
    showToast('标题不能为空。', 'error')
    return
  }
  if (name === node.name) {
    editor.textContent = editableNoteTitle(node)
    state.notes.titleDirty = false
    return
  }
  editor.setAttribute('contenteditable', 'false')
  state.notes.renaming = true
  try {
    const updated = await api(`notes/${encodeURIComponent(node.id)}`, { method: 'PATCH', body: { name, expectedName: node.name } })
    if (state.notes.selectedNode?.id === node.id) { state.notes.selectedNode = updated; state.notes.titleDirty = false }
    editor.textContent = editableNoteTitle(updated)
    const breadcrumb = document.querySelector('.notes-document-toolbar .notes-breadcrumb strong')
    if (breadcrumb) breadcrumb.textContent = updated.name
    await loadNoteChildren(updated.parentId, true).catch(() => {})
    const treeName = document.querySelector(`.notes-tree-item[data-note-id="${updated.id}"] .notes-tree-name`)
    if (treeName) treeName.textContent = updated.name
    showToast('标题已更新。')
  } catch (error) {
    // Keep the user's title available to copy/retry, rather than silently losing it.
    showToast(friendlyError(error), 'error')
  } finally {
    state.notes.renaming = false
    if (editor.isConnected) editor.setAttribute('contenteditable', 'plaintext-only')
  }
}

function createPlainTextNoteEditor(node) {
  return element('div', { class: 'notes-plain-editor', role: 'status', 'aria-label': `正在打开 ${node.name}` },
    element('div', { class: 'notes-editor-loading' }, '正在打开文档…'))
}

function readPlainTextEditor(editor) {
  return editor.innerText.replace(/\r\n?/g, '\n')
}

function updateNoteDraft(value) {
  state.notes.draft = value
  state.notes.dirty = state.notes.draft !== state.notes.content
  syncNoteEditorChrome()
}

function mountMarkdownNoteEditor(host, node, frame, scrollHost, outlineHost) {
  mountMarkdownEditor(host, {
    frame,
    scrollHost,
    outlineHost,
    markdown: state.notes.draft,
    label: `编辑 ${node.name}`,
    isCurrent: () => state.notes.selectedNode?.id === node.id,
    onChange: updateNoteDraft,
    onSave: () => { void saveNoteDocument() },
    onExcerpt: text => { void excerptSelectedNote(node, text) },
  })
}

function mountPlainTextNoteEditor(host, node) {
  const request = ++plainTextEditorMountRequest
  window.requestAnimationFrame(async () => {
    if (!host.isConnected || state.notes.selectedNode?.id !== node.id || request !== plainTextEditorMountRequest) return
    try {
      const runtime = await loadMarkdownNoteEditor()
      if (!host.isConnected || state.notes.selectedNode?.id !== node.id || request !== plainTextEditorMountRequest) return
      host.replaceChildren()
      host.removeAttribute('role')
      plainTextEditorHandle = runtime.createPlainTextEditor({
        host,
        text: state.notes.draft,
        label: `编辑 ${node.name}`,
        onChange: updateNoteDraft,
        onSave: () => { void saveNoteDocument() },
      })
    } catch (error) {
      if (!host.isConnected || request !== plainTextEditorMountRequest) return
      host.replaceChildren(element('div', { class: 'notes-editor-error', role: 'alert' },
        element('strong', {}, '无法打开纯文本编辑器'),
        element('span', {}, friendlyError(error)),
        actionButton('重试', () => { noteEditorLoader = null; host.replaceChildren(); mountPlainTextNoteEditor(host, node) }, 'small')))
    }
  })
}

function mountMarkdownEditor(host, options) {
  const request = ++markdownEditorMountRequest
  window.requestAnimationFrame(async () => {
    if (!host.isConnected || options.isCurrent?.() === false || request !== markdownEditorMountRequest) return
    try {
      const runtime = await loadMarkdownNoteEditor()
      if (!host.isConnected || options.isCurrent?.() === false || request !== markdownEditorMountRequest) return
      host.replaceChildren()
      host.removeAttribute('role')
      markdownEditorHandle = runtime.createMarkdownEditor({
        host,
        ...(options.frame ? {
          frame: options.frame,
          scrollHost: options.scrollHost,
          outlineHost: options.outlineHost,
          findButton: host.closest('.notes-content')?.querySelector('[data-note-find]') || null,
          outlineButton: host.closest('.notes-content')?.querySelector('[data-note-outline]') || null,
        } : {}),
        markdown: options.markdown,
        label: options.label,
        onChange: options.onChange,
        onSave: options.onSave,
        onExcerpt: options.onExcerpt,
        onOpenNote: id => { void openNoteReference(id) },
      })
    } catch (error) {
      if (!host.isConnected || request !== markdownEditorMountRequest) return
      host.replaceChildren(element('div', { class: 'notes-editor-error', role: 'alert' },
        element('strong', {}, '无法打开 Markdown 编辑器'),
        element('span', {}, friendlyError(error)),
        actionButton('重试', () => { noteEditorLoader = null; host.replaceChildren(); mountMarkdownEditor(host, options) }, 'small')))
    }
  })
}

async function excerptSelectedNote(node, text) {
  try {
    if (state.notes.selectedNode?.id !== node.id) return
    if (!await saveNoteDocument()) return
    const { openNoteExcerpt } = await resources.module('note-excerpt')
    if (state.notes.selectedNode?.id !== node.id) return
    await openNoteExcerpt({ node, text, api, element, openSheet, showToast, friendlyError, formField, selectField, knowledgeBasePathLabel })
  } catch (error) { showToast(friendlyError(error), 'error') }
}

function loadMarkdownNoteEditor() {
  if (window.DshKnowledgeNoteEditor?.createMarkdownEditor) return Promise.resolve(window.DshKnowledgeNoteEditor)
  if (noteEditorLoader) return noteEditorLoader
  noteEditorLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const suffix = ASSET_VERSION ? `?v=${encodeURIComponent(ASSET_VERSION)}` : ''
    script.src = `${WEB_PATH.replace(/\/$/, '')}/note-editor.js${suffix}`
    script.async = true
    script.onload = () => window.DshKnowledgeNoteEditor?.createMarkdownEditor
      ? resolve(window.DshKnowledgeNoteEditor)
      : reject(new Error('Markdown 编辑器模块无效'))
    script.onerror = () => { script.remove(); reject(new Error('Markdown 编辑器加载失败')) }
    document.head.append(script)
  }).catch(error => {
    noteEditorLoader = null
    throw error
  })
  return noteEditorLoader
}

function releaseNoteEditors() {
  markdownEditorMountRequest += 1
  plainTextEditorMountRequest += 1
  markdownEditorHandle?.destroy()
  plainTextEditorHandle?.destroy()
  markdownEditorHandle = null
  plainTextEditorHandle = null
}

function syncNoteEditorChrome() {
  const status = document.querySelector('[data-note-save-state]')
  if (status) {
    status.textContent = state.notes.saving ? '正在保存…' : state.notes.dirty ? '未保存' : '已保存'
    status.dataset.dirty = String(state.notes.dirty)
  }
  const save = document.querySelector('[data-note-save]')
  if (save) save.disabled = state.notes.saving || !state.notes.dirty
}

function renderNoteDocumentBreadcrumb(node) {
  return element('nav', { class: 'notes-breadcrumb', 'aria-label': '当前位置' },
    element('button', { type: 'button', onClick: () => { void openNoteRoot() } }, '笔记文档'),
    state.notes.breadcrumbs.map(parent => element('span', {}, element('span', { 'aria-hidden': 'true' }, '/'), element('button', { type: 'button', onClick: () => { void selectNoteNode(parent) } }, parent.name))),
    state.notes.breadcrumbsLoading ? element('small', { role: 'status' }, '正在读取路径…') : null,
    element('span', {}, element('span', { 'aria-hidden': 'true' }, '/'), element('strong', {}, node.name)),
  )
}

function renderNoteFile(node) {
  if (node.editable) return renderEditableNote(node)
  const previewKind = noteFilePreviewKind(node)
  let preview
  if (previewKind === 'image' && state.notes.assetUrl) {
    preview = element('img', { class: 'notes-inline-image', src: state.notes.assetUrl, alt: node.name })
  } else if (previewKind === 'pdf' && state.notes.assetUrl) {
    preview = element('iframe', { class: 'notes-inline-frame', src: state.notes.assetUrl, title: node.name })
  } else {
    preview = element('div', { class: 'notes-inline-unavailable' },
      renderNoteIcon(node, true),
      element('h2', {}, node.name),
      element('p', {}, '该格式不能在浏览器中直接编辑，可以下载后使用本地应用打开。'),
      noteDownloadButton(node, 'primary small', '下载文件'),
    )
  }
  return element('main', { class: 'notes-content is-file' },
    renderNoteFileToolbar(node),
    element('section', { class: `notes-inline-viewer is-${previewKind}`, 'aria-label': `${node.name}内容` }, preview),
    renderNoteFileStatusbar(node),
  )
}

function renderNoteFileToolbar(node, options = {}) {
  return element('header', { class: 'notes-document-toolbar' },
    element('div', { class: 'notes-toolbar-leading' }, renderNoteDocumentBreadcrumb(node)),
    element('div', { class: 'notes-document-actions' },
      options.editable ? element('span', { class: 'notes-save-state', role: 'status', 'data-note-save-state': '', 'data-dirty': String(state.notes.dirty) }, state.notes.dirty ? '未保存' : '已保存') : null,
      options.enhanced ? actionButton([
        interfaceIcon('outline', 'notes-toolbar-action-icon'), element('span', {}, '大纲'),
      ], () => markdownEditorHandle?.toggleOutline(), 'ghost small notes-outline-action', { 'data-note-outline': '', 'aria-label': '打开标题大纲', title: '标题大纲', 'aria-controls': 'dsh-note-outline', 'aria-expanded': 'false', 'aria-pressed': 'false' }) : null,
      options.editable ? actionButton('保存', () => { void saveNoteDocument() }, 'primary small', { 'data-note-save': '', disabled: !state.notes.dirty, 'aria-keyshortcuts': 'Control+S Meta+S' }) : null,
      renderNoteFileOverflowMenu(node, options),
    ),
  )
}

function renderNoteFileOverflowMenu(node, options) {
  return renderDocumentMenu(node.name, [
    [
      ...(options.enhanced ? [{ label: '查找', icon: 'search', run: () => markdownEditorHandle?.openFind(), attributes: { 'data-note-find': '', 'aria-keyshortcuts': 'Control+F Meta+F' } }] : []),
      ...(options.editable ? [{ label: '页面历史', icon: 'history', run: () => { void openNoteHistory(node) }, attributes: { 'data-note-history': '' } }] : []),
    ],
    [
      { label: '下载', icon: 'download', run: event => { void downloadNoteFile(node, event.currentTarget) } },
      { label: noteShareForNode(node.id) ? '管理分享' : '创建分享', icon: 'link', run: () => { void openNoteShare(node) } },
      { label: '复制引用', icon: 'link', run: () => { void copyNoteReference(node) } },
    ],
    [
      { label: '重命名', icon: 'rename', run: () => openRenameNoteNode(node) },
      { label: '查看已分享', icon: 'outline', run: () => { void navigate('shares') } },
    ],
  ])
}

function renderNoteFileStatusbar(node) {
  return element('footer', { class: 'notes-document-statusbar', 'aria-label': '文档信息' },
    element('div', { class: 'notes-file-info' },
      noteInfoItem('编号', shortNoteId(node.id), node.id, 'id'),
      noteInfoItem('格式', node.kind === 'document' ? 'Markdown' : node.mediaType || '未知'),
      noteInfoItem('大小', formatBytes(node.size), '', 'size'),
      noteInfoItem('更新', formatDate(node.updatedAt), '', 'updated'),
    ),
  )
}

function noteInfoItem(label, value, title = '', key = '') {
  return element('span', { class: 'notes-file-info-item', title: title || value, ...(key ? { 'data-note-info': key } : {}) }, element('strong', {}, label), element('span', {}, value))
}

function renderNoteIcon(node, large = false) {
  return element('span', { class: `note-node-icon ${node.kind === 'folder' ? 'tree-folder-icon' : 'tree-document-icon'}${large ? ' is-large' : ''}`, 'data-media-kind': noteMediaKind(node), 'aria-hidden': 'true' })
}

function noteKindLabel(node) {
  if (node.kind === 'folder') return '目录'
  if (node.kind === 'document') return 'Markdown 笔记'
  return `${node.mediaType || '文件'}  ${formatBytes(node.size)}`
}

function isMarkdownNote(node) {
  return node.kind === 'document' || node.mediaType === 'text/markdown' || /\.(md|markdown)$/i.test(node.name)
}

function noteFilePreviewKind(node) {
  if (node.mediaType?.startsWith('image/')) return 'image'
  if (node.mediaType === 'application/pdf' || /\.pdf$/i.test(node.name)) return 'pdf'
  return 'unavailable'
}

async function selectNoteNode(node, options = {}) {
  if (node.editable) void loadMarkdownNoteEditor().catch(() => {})
  if (state.notes.titleDirty || state.notes.renaming) return showToast('请先保存标题；若要放弃标题修改，请在标题中按 Escape。', 'error')
  if (state.notes.dirty && !await saveNoteDocument()) return
  const request = ++noteSelectionRequest
  releaseNoteAsset()
  state.notes.selectedId = node.id
  state.notes.selectedNode = node
  state.notes.browserOpen = false
  Object.assign(state.notes, { content: '', draft: '', dirty: false, breadcrumbs: [], breadcrumbsLoading: true })
  state.notes.loadingNodeId = node.id
  renderShell()
  // Directory ancestry is secondary metadata; never make the body wait for it.
  void loadNoteBreadcrumbs(node).then(breadcrumbs => {
    if (request !== noteSelectionRequest || state.notes.selectedId !== node.id) return
    state.notes.breadcrumbs = breadcrumbs
    state.notes.breadcrumbsLoading = false
    if (state.view !== 'notes' || state.notes.loadingNodeId) return
    if (node.kind === 'folder') document.querySelector('.notes-content-header')?.replaceWith(renderNoteContentHeader(state.notes.selectedNode))
    else document.querySelector('.notes-document-toolbar .notes-breadcrumb')?.replaceWith(renderNoteDocumentBreadcrumb(state.notes.selectedNode))
  }).catch(error => {
    if (request !== noteSelectionRequest || state.notes.selectedId !== node.id) return
    state.notes.breadcrumbsLoading = false
    if (state.view !== 'notes') return
    document.querySelector('.notes-document-toolbar .notes-breadcrumb')?.replaceWith(renderNoteDocumentBreadcrumb(state.notes.selectedNode))
    showToast(`目录路径读取失败，正文仍可使用：${friendlyError(error)}`, 'error')
  })
  try {
    // Start content and path resolution together; editor code downloads alongside both.
    const snapshotRequest = node.editable ? readNoteSnapshot(node.id, undefined, node).then(value => ({ value }), error => ({ error })) : null
    const folderRequest = node.kind === 'folder' ? loadNoteChildren(node.id).then(value => ({ value }), error => ({ error })) : null
    if (node.kind === 'folder') {
      Object.assign(state.notes, { content: '', draft: '', dirty: false })
      state.notes.currentFolderId = node.id
      if (options.toggleFolder) {
        if (state.notes.expandedFolders.has(node.id)) state.notes.expandedFolders.delete(node.id)
        else state.notes.expandedFolders.add(node.id)
      }
      const result = await folderRequest
      if (result.error) throw result.error
    } else if (node.editable) {
      const result = await snapshotRequest
      if (result.error) throw result.error
      const snapshot = result.value
      const content = snapshot.content
      if (request !== noteSelectionRequest || state.notes.selectedId !== node.id) return
      state.notes.content = content
      state.notes.selectedNode = snapshot.node
      state.notes.contentVersion = snapshot.node.version
      state.notes.draft = content
      state.notes.dirty = false
      state.notes.currentFolderId = node.parentId
    } else {
      state.notes.content = ''
      state.notes.draft = ''
      state.notes.dirty = false
      state.notes.currentFolderId = node.parentId
      if (noteFilePreviewKind(node) !== 'unavailable') {
        const blob = await binaryRequest(`notes/${encodeURIComponent(node.id)}/content`, { responseType: 'blob', accept: node.mediaType || 'application/octet-stream' })
        if (request !== noteSelectionRequest || state.notes.selectedId !== node.id) return
        state.notes.assetUrl = URL.createObjectURL(blob)
      }
    }
  } catch (error) {
    if (request === noteSelectionRequest) showToast(friendlyError(error), 'error')
  } finally {
    if (request === noteSelectionRequest && state.notes.loadingNodeId === node.id) {
      state.notes.loadingNodeId = ''
      renderShell()
    }
  }
}

async function loadNoteChildren(parentId, force = false, options = {}) {
  const key = parentId || 'root'
  let page = notePages.get(key)
  if (!force && page?.loading) return page.promise
  if (!force && !options.append && state.notes.loadedFolders.has(key)) return state.notes.children.get(key) || []
  if (options.append && !page?.nextCursor) return state.notes.children.get(key) || []
  if (!page || force) {
    page = { nextCursor: '', total: 0, loading: false, error: '' }
    notePages.set(key, page)
  }
  page.loading = true; page.error = ''
  const params = new URLSearchParams({ limit: '40', paged: '1' })
  if (parentId) params.set('parentId', parentId)
  if (options.append) params.set('cursor', page.nextCursor)
  page.promise = (async () => {
    try {
      const result = await api(`notes?${params}`, { signal: options.signal })
      if (options.signal?.aborted || notePages.get(key) !== page) return []
      const nodes = options.append ? [...new Map([...(state.notes.children.get(key) || []), ...result.items].map(node => [node.id, node])).values()] : result.items
      state.notes.children.set(key, nodes)
      state.notes.loadedFolders.add(key)
      Object.assign(page, { nextCursor: result.nextCursor || '', total: result.total })
      return nodes
    } catch (error) {
      if (error.name !== 'AbortError') page.error = friendlyError(error)
      throw error
    } finally { page.loading = false }
  })()
  return page.promise
}

async function loadNoteBreadcrumbs(node) {
  const parents = []
  let parentId = node.parentId
  while (parentId) {
    const parent = findCachedNote(parentId) || await api(`notes/${encodeURIComponent(parentId)}`)
    parents.unshift(parent)
    parentId = parent.parentId
  }
  return node.kind === 'folder' ? [...parents, node] : parents
}

function findCachedNote(id) {
  for (const nodes of state.notes.children.values()) {
    const found = nodes.find(node => node.id === id)
    if (found) return found
  }
  return state.notes.selectedNode?.id === id ? state.notes.selectedNode : null
}

async function openNoteRoot() {
  if (state.notes.titleDirty || state.notes.renaming) return showToast('请先保存标题；若要放弃标题修改，请在标题中按 Escape。', 'error')
  if (state.notes.dirty && !await saveNoteDocument()) return
  noteSelectionRequest += 1
  clearNoteSelection()
  await loadNoteChildren(null)
  renderShell()
}

function clearNoteSelection() {
  releaseNoteAsset()
  Object.assign(state.notes, { selectedId: '', selectedNode: null, currentFolderId: null, breadcrumbs: [], content: '', draft: '', dirty: false, loadingNodeId: '' })
}

function releaseNoteAsset() {
  if (!state.notes?.assetUrl) return
  URL.revokeObjectURL(state.notes.assetUrl)
  state.notes.assetUrl = ''
}

function scheduleNoteSearch(value) {
  state.notes.query = value
  window.clearTimeout(noteSearchTimer)
  noteSearchController?.abort()
  noteSearchController = null
  ++noteSearchRequest
  noteSearchPage = { nextCursor: '', total: 0, loading: false, error: '' }
  state.notes.searchResults = []
  noteSearchTimer = window.setTimeout(() => { void loadNoteSearch(false) }, 180)
}

async function loadNoteSearch(append = false) {
  const page = noteSearchPage, value = state.notes.query.trim(), request = noteSearchRequest
  if (page.loading || append && !page.nextCursor) return
  if (!value) { renderShell(); return }
  const controller = new AbortController()
  noteSearchController = controller
  page.loading = true; page.error = ''
  const params = new URLSearchParams({ q: value, limit: '40', paged: '1' })
  if (append) params.set('cursor', page.nextCursor)
  renderNoteSearchState()
  try {
    const result = await api(`notes?${params}`, { signal: controller.signal })
    if (controller.signal.aborted || request !== noteSearchRequest || page !== noteSearchPage) return
    state.notes.searchResults = append ? [...new Map([...state.notes.searchResults, ...result.items].map(node => [node.id, node])).values()] : result.items
    Object.assign(page, { nextCursor: result.nextCursor || '', total: result.total })
  } catch (error) {
    if (!controller.signal.aborted && request === noteSearchRequest) page.error = friendlyError(error)
  } finally {
    page.loading = false
    if (noteSearchController === controller) noteSearchController = null
    if (request === noteSearchRequest) renderNoteSearchState()
  }
}

function renderNoteSearchState() {
  const input = document.querySelector('.notes-search input')
  const focused = input && document.activeElement === input
  const selection = focused ? [input.selectionStart, input.selectionEnd] : null
  renderShell()
  if (focused) {
    const next = document.querySelector('.notes-search input')
    next?.focus({ preventScroll: true })
    next?.setSelectionRange(...selection)
  }
}

function openCreateNoteFolder(parentId = state.notes.currentFolderId) {
  const field = formField('目录名称', 'text', '', { maxlength: 255, placeholder: '例如：项目资料' })
  const form = element('form', { class: 'form-grid' }, field.wrapper)
  openSheet({
    title: '新建目录', description: '目录可以继续包含子目录、笔记文档和任意文件。', body: form,
    primaryLabel: '创建目录', onPrimary: async () => {
      const node = await api('notes/folders', { method: 'POST', body: { name: field.input.value, parentId } })
      await loadNoteChildren(parentId, true)
      if (parentId) state.notes.expandedFolders.add(parentId)
      await selectNoteNode(node)
      return true
    },
  })
  field.input.focus()
}

function openCreateNoteDocument(parentId = state.notes.currentFolderId) {
  const field = formField('文档名称', 'text', '', { maxlength: 255, placeholder: '例如：部署记录' })
  const form = element('form', { class: 'form-grid' }, field.wrapper)
  openSheet({
    title: '新建笔记文档', description: '文档使用 Markdown 编辑，默认不会被 AI 检索或回写。', body: form,
    primaryLabel: '创建并编辑', onPrimary: async () => {
      const node = await api('notes/documents', { method: 'POST', body: { name: field.input.value, parentId } })
      await loadNoteChildren(parentId, true)
      if (parentId) state.notes.expandedFolders.add(parentId)
      await selectNoteNode(node)
      return true
    },
  })
  field.input.focus()
}

function openRenameNoteNode(node) {
  const field = formField('名称', 'text', node.name, { maxlength: 255 })
  openSheet({
    title: '重命名', description: '知识文档中的 @ 引用使用稳定编号，不会因改名失效。', body: element('form', { class: 'form-grid' }, field.wrapper),
    primaryLabel: '保存名称', onPrimary: async () => {
      const updated = await api(`notes/${encodeURIComponent(node.id)}`, { method: 'PATCH', body: { name: field.input.value } })
      await loadNoteChildren(node.parentId, true)
      if (state.notes.selectedId === node.id) await selectNoteNode(updated)
      else renderShell()
      showToast('名称已更新。')
      return true
    },
  })
  field.input.select()
}

async function copyNoteNode(node) {
  try {
    const copy = await api(`notes/${encodeURIComponent(node.id)}/copy`, { method: 'POST', body: {} })
    await loadNoteChildren(node.parentId, true)
    renderShell()
    showToast(`已创建“${copy.name}”。`)
  } catch (error) { showToast(friendlyError(error), 'error') }
}

async function dropNoteNode(event, parentId) {
  if (!hasDragType(event, 'application/x-dsh-note-id') && !hasDragType(event, 'Files')) return
  event.preventDefault()
  event.stopPropagation()
  clearNoteDragState()
  const id = event.dataTransfer.getData('application/x-dsh-note-id')
  if (!id) {
    if (hasDragType(event, 'Files')) await importDroppedNotes(event.dataTransfer, parentId)
    return
  }
  const node = findCachedNote(id)
  if (!node || id === parentId || node.parentId === parentId) return
  try {
    await api(`notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { parentId } })
    await Promise.all([loadNoteChildren(node.parentId, true), loadNoteChildren(parentId, true)])
    if (state.notes.selectedId === id) state.notes.selectedNode = await api(`notes/${encodeURIComponent(id)}`)
    renderShell()
    showToast('已移动到目标目录。')
  } catch (error) { showToast(friendlyError(error), 'error') }
}

async function uploadNoteFiles(files, parentId) {
  const summary = createNoteImportSummary()
  const plans = files.flatMap(file => createNoteFilePlan(file, summary))
  if (!plans.length) return showToast('没有可上传的文件，单文件上限为 64 MiB。', 'error')
  const transfer = beginNoteTransfer('uploading')
  if (!transfer) return
  prepareNoteTransfer(transfer, summary)
  try {
    await importNotePlans(plans, parentId, transfer)
    await loadNoteChildren(parentId, true)
    renderShell()
    completeNoteTransfer(transfer)
    showNoteImportResult(summary)
  } catch (error) {
    if (transfer.completedItems) await loadNoteChildren(parentId, true).catch(() => {})
    renderShell()
    failNoteTransfer(transfer, error)
    showToast(friendlyError(error), 'error')
  }
}

async function importDroppedNotes(dataTransfer, parentId) {
  const payload = captureNoteDropPayload(dataTransfer)
  if (!payload.entries.length) return uploadNoteFiles(payload.files, parentId)
  const transfer = beginNoteTransfer('scanning')
  if (!transfer) return
  const summary = createNoteImportSummary()
  try {
    const plans = []
    for (const entry of payload.entries) {
      const plan = await collectNoteEntry(entry, summary, transfer)
      if (plan) plans.push(plan)
    }
    if (!plans.length) {
      dismissNoteTransfer()
      showToast('没有可上传的内容，单文件上限为 64 MiB。', 'error')
      return
    }
    prepareNoteTransfer(transfer, summary)
    await importNotePlans(plans, parentId, transfer)
    await loadNoteChildren(parentId, true)
    if (parentId) state.notes.expandedFolders.add(parentId)
    renderShell()
    completeNoteTransfer(transfer)
    showNoteImportResult(summary)
  } catch (error) {
    await loadNoteChildren(parentId, true).catch(() => {})
    renderShell()
    failNoteTransfer(transfer, error)
    showToast(friendlyError(error), 'error')
  }
}

function createNoteImportSummary() {
  return { files: 0, folders: 0, skipped: 0, bytes: 0 }
}

function createNoteFilePlan(file, summary) {
  if (file.size > NOTE_MAX_FILE_SIZE) {
    summary.skipped += 1
    return []
  }
  summary.files += 1
  summary.bytes += file.size
  return [{ kind: 'file', name: file.name, file }]
}

function captureNoteDropPayload(dataTransfer) {
  const files = Array.from(dataTransfer?.files || [])
  const entries = Array.from(dataTransfer?.items || []).flatMap(item => {
    if (item.kind !== 'file' || typeof item.webkitGetAsEntry !== 'function') return []
    try {
      const entry = item.webkitGetAsEntry()
      return entry ? [entry] : []
    } catch {
      return []
    }
  })
  return { entries, files }
}

async function collectNoteEntry(entry, summary, transfer) {
  transfer.currentName = entry.name || ''
  transfer.scannedItems += 1
  scheduleNoteTransferSync()
  if (entry.isDirectory) {
    summary.folders += 1
    const children = []
    for (const child of await readNoteDirectoryEntries(entry)) {
      const plan = await collectNoteEntry(child, summary, transfer)
      if (plan) children.push(plan)
    }
    return { kind: 'folder', name: entry.name, children }
  }
  if (!entry.isFile) return null
  const file = await readNoteFileEntry(entry)
  return createNoteFilePlan(file, summary)[0] || null
}

async function importNotePlans(plans, parentId, transfer) {
  for (const plan of plans) {
    transfer.currentName = plan.name
    scheduleNoteTransferSync()
    if (plan.kind === 'folder') {
      const folder = await api('notes/folders', { method: 'POST', body: { name: plan.name, parentId } })
      transfer.completedItems += 1
      scheduleNoteTransferSync()
      await importNotePlans(plan.children, folder.id, transfer)
      continue
    }
    const settledBytes = transfer.loadedBytes
    await uploadNoteFile(plan.file, parentId, loaded => {
      transfer.loadedBytes = settledBytes + Math.min(loaded, plan.file.size)
      scheduleNoteTransferSync()
    })
    transfer.loadedBytes = settledBytes + plan.file.size
    transfer.completedItems += 1
    scheduleNoteTransferSync()
  }
}

async function readNoteDirectoryEntries(entry) {
  const reader = entry.createReader()
  const entries = []
  while (true) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject))
    if (!batch.length) return entries
    entries.push(...batch)
  }
}

function readNoteFileEntry(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

async function uploadNoteFile(file, parentId, onProgress) {
  const params = new URLSearchParams({ name: file.name })
  if (parentId) params.set('parentId', parentId)
  return binaryUploadRequest(`notes/files?${params}`, file, {
    method: 'POST', contentType: file.type || 'application/octet-stream', onProgress,
  })
}

function beginNoteTransfer(phase) {
  if (state.notes.transfer && ['scanning', 'uploading'].includes(state.notes.transfer.phase)) {
    showToast('已有导入任务正在进行，请稍候。', 'error')
    return null
  }
  const transfer = {
    id: String(++noteTransferSequence), phase, currentName: '', error: '',
    scannedItems: 0, completedItems: 0, totalItems: 0,
    loadedBytes: 0, totalBytes: 0, files: 0, folders: 0, skipped: 0,
  }
  state.notes.transfer = transfer
  refreshNoteTransferPanel()
  return transfer
}

function prepareNoteTransfer(transfer, summary) {
  transfer.phase = 'uploading'
  transfer.currentName = ''
  transfer.totalItems = summary.files + summary.folders
  transfer.totalBytes = summary.bytes
  transfer.files = summary.files
  transfer.folders = summary.folders
  transfer.skipped = summary.skipped
  scheduleNoteTransferSync()
}

function completeNoteTransfer(transfer) {
  if (state.notes.transfer !== transfer) return
  transfer.phase = 'complete'
  transfer.currentName = ''
  transfer.completedItems = transfer.totalItems
  transfer.loadedBytes = transfer.totalBytes
  refreshNoteTransferPanel()
  window.setTimeout(() => {
    if (state.notes.transfer === transfer && transfer.phase === 'complete') dismissNoteTransfer()
  }, 2600)
}

function failNoteTransfer(transfer, error) {
  if (state.notes.transfer !== transfer) return
  transfer.phase = 'error'
  transfer.error = friendlyError(error)
  refreshNoteTransferPanel()
}

function dismissNoteTransfer() {
  state.notes.transfer = null
  document.querySelector('.notes-transfer')?.remove()
}

function refreshNoteTransferPanel() {
  const current = document.querySelector('.notes-transfer')
  const panel = renderNoteTransfer()
  if (!panel) {
    current?.remove()
    return
  }
  if (current) current.replaceWith(panel)
  else document.querySelector('.notes-workspace')?.append(panel)
  syncNoteTransferPanel()
}

function scheduleNoteTransferSync() {
  if (noteTransferFrame) return
  noteTransferFrame = requestAnimationFrame(() => {
    noteTransferFrame = 0
    syncNoteTransferPanel()
  })
}

function syncNoteTransferPanel() {
  const transfer = state.notes.transfer
  const panel = document.querySelector('.notes-transfer')
  if (!transfer || !panel || panel.dataset.noteTransfer !== transfer.id) return
  const percent = noteTransferPercent(transfer)
  panel.dataset.state = transfer.phase
  panel.style.setProperty('--notes-transfer-progress', String(percent / 100))
  const title = panel.querySelector('.notes-transfer-title')
  const detail = panel.querySelector('.notes-transfer-detail')
  const count = panel.querySelector('.notes-transfer-count')
  const percentLabel = panel.querySelector('.notes-transfer-percent')
  const progress = panel.querySelector('.notes-transfer-track')
  if (title) title.textContent = noteTransferTitle(transfer)
  if (detail) {
    detail.textContent = noteTransferDetail(transfer)
    detail.title = transfer.currentName || ''
  }
  if (count) count.textContent = noteTransferCount(transfer)
  if (percentLabel) percentLabel.textContent = transfer.phase === 'scanning' ? '正在整理' : `${percent}%`
  if (progress) {
    if (transfer.phase === 'scanning') progress.removeAttribute('aria-valuenow')
    else progress.setAttribute('aria-valuenow', String(percent))
  }
}

function noteTransferPercent(transfer) {
  if (transfer.phase === 'complete') return 100
  const value = transfer.totalBytes > 0
    ? transfer.loadedBytes / transfer.totalBytes
    : transfer.totalItems > 0 ? transfer.completedItems / transfer.totalItems : 0
  return Math.min(transfer.phase === 'uploading' ? 99 : 100, Math.max(0, Math.round(value * 100)))
}

function noteTransferTitle(transfer) {
  if (transfer.phase === 'scanning') return '正在整理导入内容'
  if (transfer.phase === 'complete') return '导入完成'
  if (transfer.phase === 'error') return '导入未完成'
  return '正在导入笔记'
}

function noteTransferDetail(transfer) {
  if (transfer.phase === 'error') return transfer.error || '导入过程中发生错误'
  if (transfer.phase === 'complete') return `${transfer.files} 个文件、${transfer.folders} 个目录已写入`
  if (transfer.phase === 'scanning') return transfer.currentName || '正在读取文件和目录…'
  return transfer.currentName || '准备写入…'
}

function noteTransferCount(transfer) {
  if (transfer.phase === 'scanning') return `已读取 ${transfer.scannedItems} 项`
  const count = `${transfer.completedItems} / ${transfer.totalItems} 项`
  const bytes = transfer.totalBytes ? ` · ${formatBytes(transfer.loadedBytes)} / ${formatBytes(transfer.totalBytes)}` : ''
  const skipped = transfer.skipped ? ` · 跳过 ${transfer.skipped}` : ''
  return `${count}${bytes}${skipped}`
}

function showNoteImportResult(summary) {
  const added = [summary.folders ? `${summary.folders} 个目录` : '', summary.files ? `${summary.files} 个文件` : ''].filter(Boolean).join('、')
  const skipped = summary.skipped ? `，跳过 ${summary.skipped} 个超过 64 MiB 的文件` : ''
  showToast(`已添加${added ? ` ${added}` : ''}${skipped}。`)
}

async function saveNoteDocument() {
  if (state.notes.titleDirty || state.notes.renaming) { showToast('请先完成标题修改，或在标题中按 Escape 放弃。', 'error'); return false }
  const node = state.notes.selectedNode
  if (!node || !node.editable || !state.notes.dirty) return true
  if (state.notes.saving) return false
  state.notes.saving = true
  syncNoteEditorChrome()
  const submitted = state.notes.draft
  try {
    const updated = await binaryRequest(`notes/${encodeURIComponent(node.id)}/content?expectedVersion=${state.notes.contentVersion ?? node.version}`, {
      method: 'PUT', body: new Blob([submitted], { type: node.mediaType || 'text/plain' }), contentType: node.mediaType || 'text/plain',
    })
    if (state.notes.selectedNode?.id !== node.id) return false
    state.notes.selectedNode = updated
    state.notes.content = submitted
    state.notes.contentVersion = updated.version
    state.notes.dirty = state.notes.draft !== submitted
    await loadNoteChildren(node.parentId, true)
    const size = document.querySelector('[data-note-info="size"] > span')
    const updatedAt = document.querySelector('[data-note-info="updated"] > span')
    if (size) size.textContent = formatBytes(updated.size)
    if (updatedAt) updatedAt.textContent = formatDate(updated.updatedAt)
    syncNoteEditorChrome()
    void refreshNoteWorkspaceStatus()
    showToast('文件已保存至本机；远程同步状态见目录下方。')
    return !state.notes.dirty
  } catch (error) {
    showToast(friendlyError(error), 'error')
    if (error.status === 409) void openDocumentSyncConflict()
    return false
  } finally {
    state.notes.saving = false
    syncNoteEditorChrome()
  }
}

async function openNoteHistory(node) {
  if (state.notes.selectedNode?.id === node.id && state.notes.dirty && !await saveNoteDocument()) return
  const controller = new AbortController()
  let closed = false, view
  const body = element('div', { class: 'note-history-container', 'aria-busy': 'true' })
  const pending = element('div', { class: 'note-history-pending', role: 'status' })
  body.append(pending)
  let feedbackTimer = 0
  const modal = openModal({
    title: `${node.name} · 页面历史`,
    description: '每次内容保存都会形成不可变快照；恢复历史不会删除当前版本。',
    className: 'note-history-dialog', body, cancelLabel: '关闭',
    onClose: () => { closed = true; window.clearTimeout(feedbackTimer); controller.abort(); view?.destroy() },
  })
  async function loadHistory() {
    body.setAttribute('aria-busy', 'true')
    pending.replaceChildren()
    feedbackTimer = window.setTimeout(() => { if (!closed) pending.textContent = '正在读取页面历史…' }, 180)
    try {
      const [current, versions, externalOrigins] = await Promise.all([
        state.notes.selectedNode?.id === node.id ? state.notes.selectedNode : api(`notes/${encodeURIComponent(node.id)}`, { signal: controller.signal }),
        api(`notes/${encodeURIComponent(node.id)}/versions?limit=100`, { signal: controller.signal }),
        api('note-workspace', { signal: controller.signal }).catch(() => null),
        resources.script('note-history', 'DshKnowledgeNoteHistory'), loadChangeReview(), loadMarkdownPreview(),
      ])
      if (closed) return
      if (!current?.editable) throw new Error('只有可编辑的笔记文档支持页面历史。')
      if (!versions.length) {
        pending.textContent = '这个文档还没有可查看的保存记录。'
        return
      }
      const currentContent = state.notes.selectedNode?.id === node.id && state.notes.contentVersion === current.version
        ? state.notes.content
        : await binaryRequest(`notes/${encodeURIComponent(node.id)}/versions/${current.version}/content`, {
          responseType: 'blob', accept: current.mediaType || 'text/plain', signal: controller.signal,
        }).then(blob => blob.text())
      if (closed) return
      view = window.DshKnowledgeNoteHistory.createNoteHistoryView({
        versions: versions.map(version => ({ ...version, source: version.source || externalOrigins?.events?.find(item => item.id === node.id && item.version === version.version && /修改|合并|采用/.test(item.action))?.action })),
        currentVersion: current.version,
        currentContent, currentContentKnown: true,
        loadContent: async (version, signal) => {
          const blob = await binaryRequest(`notes/${encodeURIComponent(node.id)}/versions/${version.version}/content`, {
            responseType: 'blob', accept: version.mediaType || 'text/plain', signal,
          })
          return blob.text()
        },
        renderPreview: content => renderHistoricalNotePreview(content, isMarkdownNote(current)),
        renderDiff: renderNoteHistoryDiff,
        formatDate,
        formatBytes,
        onRestore: async (version, content) => {
          const updated = await api(`notes/${encodeURIComponent(node.id)}/versions/${version.version}/restore`, {
            method: 'POST', body: { expectedVersion: current.version },
          })
          if (state.notes.selectedNode?.id === node.id) {
            state.notes.selectedNode = updated
            state.notes.content = content
            state.notes.contentVersion = updated.version
            state.notes.draft = content
            state.notes.dirty = false
            await loadNoteChildren(updated.parentId, true)
          }
          modal?.close(true)
          renderShell()
          showToast(`已将版本 ${version.version} 恢复为新的版本 ${updated.version}。`)
        },
        onError: error => showToast(friendlyError(error), 'error'),
      })
      body.replaceChildren(view.element)
    } catch (error) {
      if (closed || controller.signal.aborted) return
      pending.replaceChildren(element('p', {}, friendlyError(error)), actionButton('重试', () => { void loadHistory() }, 'small'))
    } finally {
      window.clearTimeout(feedbackTimer)
      body.removeAttribute('aria-busy')
    }
  }
  void loadHistory()
}

function renderHistoricalNotePreview(content, markdown) {
  if (!markdown) return element('pre', { class: 'note-history-plain-preview', role: 'document' }, content || '（空文档）')
  const rendered = renderMarkdownPreview(content).cloneNode(true)
  rendered.classList.add('note-history-markdown-preview')
  rendered.querySelectorAll('a').forEach(link => {
    link.removeAttribute('href')
    link.removeAttribute('role')
    link.removeAttribute('tabindex')
    link.removeAttribute('title')
  })
  return rendered
}

function renderNoteHistoryDiff(historical, current, heading = '历史版本 → 当前版本') {
  const diff = window.DshKnowledgeReview.createLineDiff(historical, current)
  const lines = window.DshKnowledgeReview.compactDiffLines(diff.lines, 3)
  return element('section', { class: 'note-history-diff', 'aria-label': '历史版本与当前版本的逐行差异' },
    element('div', { class: 'note-history-diff-summary' },
      element('strong', {}, heading),
      element('div', { class: 'diff-summary', 'aria-label': `新增 ${diff.additions} 行，删除 ${diff.deletions} 行` },
        element('span', { class: 'diff-stat additions' }, `+${diff.additions}`),
        element('span', { class: 'diff-stat deletions' }, `-${diff.deletions}`),
      ),
    ),
    diff.simplified ? element('div', { class: 'diff-notice' }, '内容较长，已使用有界的简化差异视图。') : null,
    element('div', { class: 'diff-viewer', role: 'table' },
      element('div', { class: 'diff-column-headings', role: 'row' },
        element('span', { role: 'columnheader' }, '旧'),
        element('span', { role: 'columnheader' }, '新'),
        element('span', { 'aria-hidden': 'true' }),
        element('span', { role: 'columnheader' }, '正文'),
      ),
      lines.length ? lines.map(renderDiffLine) : element('div', { class: 'diff-empty' }, '所选版本与当前内容相同。'),
    ),
  )
}

function noteDownloadButton(node, variant = 'ghost small', label = '下载', attributes = {}) {
  return actionButton(label, event => { void downloadNoteFile(node, event.currentTarget) }, variant, {
    'aria-label': `下载 ${node.name}`,
    title: `下载 ${node.name}`,
    ...attributes,
  })
}

async function downloadNoteFile(node, button) {
  const originalLabel = button?.textContent || ''
  if (button) {
    button.disabled = true
    button.setAttribute('aria-busy', 'true')
    button.textContent = '下载中'
  }
  try {
    if (state.notes.selectedNode?.id === node.id && state.notes.dirty && !await saveNoteDocument()) return
    const current = state.notes.selectedNode?.id === node.id ? state.notes.selectedNode : node
    const blob = await binaryRequest(`notes/${encodeURIComponent(current.id)}/content?download=1`, { responseType: 'blob', accept: current.mediaType || 'application/octet-stream' })
    const url = URL.createObjectURL(blob)
    const anchor = element('a', { href: url, download: current.name })
    document.body.append(anchor); anchor.click(); anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast(`已下载 ${current.name}。`)
  } catch (error) {
    showToast(`下载失败：${friendlyError(error)}`, 'error')
  } finally {
    if (button?.isConnected) {
      button.disabled = false
      button.removeAttribute('aria-busy')
      button.textContent = originalLabel
    }
  }
}

async function copyNoteReference(node) {
  try { await navigator.clipboard.writeText(noteReference(node)); showToast('笔记引用已复制。') }
  catch { showToast('复制失败，请手动复制文档编号。', 'error') }
}

function noteShareForNode(noteId) {
  return state.notes.shares.find(share => share.noteId === noteId) || null
}

function noteShareUrl(share) {
  const apiBase = state.service.publicApiPrefix || API_BASE
  return new URL(`${apiBase.replace(/\/$/, '')}/shared/${encodeURIComponent(share.token)}`, location.href).href
}

async function openNoteShare(node) {
  if (state.notes.selectedNode?.id === node.id && state.notes.dirty && !await saveNoteDocument()) return
  try {
    let share = noteShareForNode(node.id)
    if (!share) {
      share = await api(`notes/${encodeURIComponent(node.id)}/share`, { method: 'POST' })
      state.notes.shares = [share, ...state.notes.shares.filter(item => item.noteId !== node.id)]
    }
    showNoteShareDialog(share)
  } catch (error) {
    showToast(`创建分享失败：${friendlyError(error)}`, 'error')
  }
}

function showNoteShareDialog(share) {
  const url = noteShareUrl(share)
  const input = Object.assign(element('input', {
    class: 'input notes-share-link-input', readonly: true, value: url,
    'aria-label': `${share.node.name} 的分享链接`, onFocus: event => event.currentTarget.select(),
  }), { value: url })
  let modal
  const body = element('div', { class: 'notes-share-dialog-body' },
    element('div', { class: 'notes-share-dialog-kind' }, renderNoteIcon(share.node, true), element('span', {}, element('strong', {}, share.node.name), element('small', {}, share.node.kind === 'folder' ? '目录与当前子项均可只读访问' : '只读文档链接'))),
    element('label', { class: 'notes-share-link-label' }, element('span', {}, '分享链接'), element('div', { class: 'notes-share-link-row' }, input, actionButton('复制', () => copyText(url, '分享链接已复制。'), 'primary small'))),
    element('p', { class: 'notes-share-dialog-note' }, '链接中的内容会随原笔记更新。任何获得链接的人都可以访问；停止分享后链接立即失效。'),
    element('div', { class: 'notes-share-dialog-danger' },
      element('span', {}, element('strong', {}, '停止分享'), element('small', {}, '不会删除原文档或目录。')),
      actionButton('停止分享', () => confirmRemoveNoteShare(share, () => modal?.close(true)), 'danger small'),
    ),
  )
  modal = openModal({
    title: '分享笔记',
    description: '生成独立的只读访问链接',
    body,
    cancelLabel: '完成',
    className: 'notes-share-dialog',
  })
}

function confirmRemoveNoteShare(share, afterRemove) {
  openConfirm({
    title: `停止分享“${share.node.name}”？`,
    message: '现有分享链接会立即失效，原笔记内容不会被删除。',
    confirmLabel: '停止分享',
    danger: true,
    onConfirm: async () => {
      await api(`notes/${encodeURIComponent(share.noteId)}/share`, { method: 'DELETE' })
      state.notes.shares = state.notes.shares.filter(item => item.noteId !== share.noteId)
      afterRemove?.()
      renderShell()
      showToast('已停止分享。')
    },
  })
}

async function openSharedNoteOriginal(share) {
  if (state.notes.dirty && !await saveNoteDocument()) return
  state.view = 'notes'
  await selectNoteNode(share.node)
}

async function confirmDeleteNoteNode(node) {
  try {
    const references = await api(`notes/${encodeURIComponent(node.id)}/references`)
    if (references.length) {
      const names = references.slice(0, 4).map(item => `“${item.documentTitle}”`).join('、')
      return openModal({
        title: '仍被知识文档引用', description: node.name,
        body: element('p', {}, `${names}${references.length > 4 ? `等 ${references.length} 篇文档` : ''}仍在引用这里的内容。请先移除引用，再删除。`),
        cancelLabel: '知道了',
      })
    }
    openConfirm({
      title: `删除“${node.name}”？`,
      message: node.kind === 'folder' ? '目录及其全部子目录和文件会被永久删除。' : '该文档会被永久删除，此操作无法撤销。',
      confirmLabel: '永久删除', danger: true,
      onConfirm: async () => {
        await api(`notes/${encodeURIComponent(node.id)}`, { method: 'DELETE' })
        await loadNoteShares()
        await loadNoteChildren(node.parentId, true)
        if (state.notes.selectedId === node.id || state.notes.breadcrumbs.some(parent => parent.id === node.id)) clearNoteSelection()
        renderShell(); showToast('已删除。')
      },
    })
  } catch (error) { showToast(friendlyError(error), 'error') }
}

function noteWorkspaceDragEnter(event) {
  if (hasDragType(event, 'application/x-dsh-note-id')) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    return
  }
  if (!hasDragType(event, 'Files')) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  event.currentTarget.dataset.dropActive = 'true'
}

function noteWorkspaceDragLeave(event) {
  if (event.currentTarget.contains(event.relatedTarget)) return
  clearNoteDragState()
}

function activateNoteFolderDropTarget(event, node) {
  if (node.kind !== 'folder') return
  const hasFiles = hasDragType(event, 'Files')
  if (!hasFiles && !hasDragType(event, 'application/x-dsh-note-id')) return
  activateDropRegion(event, `${hasFiles ? '松开以导入' : '松开以移入'}「${node.name}」`)
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = hasFiles ? 'copy' : 'move'
  const workspace = document.querySelector('.notes-workspace')
  if (workspace) workspace.dataset.dropActive = 'false'
  document.querySelectorAll('.notes-workspace [data-drop-target="true"]').forEach(target => {
    if (target !== event.currentTarget) target.dataset.dropTarget = 'false'
  })
  event.currentTarget.dataset.dropTarget = 'true'
}

function hasDragType(event, type) {
  return Array.from(event.dataTransfer?.types || []).includes(type)
}

function clearNoteDragState() {
  clearDropRegions()
  const workspace = document.querySelector('.notes-workspace')
  if (workspace) workspace.dataset.dropActive = 'false'
  document.querySelectorAll('.notes-workspace [data-drop-target="true"]').forEach(node => { node.dataset.dropTarget = 'false' })
  document.querySelectorAll('.notes-tree-item[data-dragging="true"]').forEach(node => { node.dataset.dragging = 'false' })
}

function installDragRecovery() {
  const clear = () => {
    clearNoteDragState()
    clearKnowledgeDocumentDragState()
  }
  // Capture runs before the target's drop handler. Let it consume the payload first.
  window.addEventListener('drop', () => window.setTimeout(clear, 0), true)
  window.addEventListener('dragend', clear, true)
  window.addEventListener('blur', clear)
  document.addEventListener('dragleave', event => {
    if (event.relatedTarget === null) clear()
  }, true)
}

function noteReference(node) {
  const label = node.name.replaceAll('\\', '\\\\').replaceAll('[', '\\[').replaceAll(']', '\\]')
  return `@[${label}](note://${node.id})`
}

function noteMediaKind(node) {
  if (node.kind === 'folder') return 'folder'
  if (node.kind === 'document' || node.mediaType?.startsWith('text/')) return 'text'
  if (node.mediaType?.startsWith('image/')) return 'image'
  if (node.mediaType === 'application/pdf') return 'pdf'
  return 'file'
}

function shortNoteId(id) {
  return `${id.slice(0, 11)}…${id.slice(-5)}`
}

function formatBytes(value) {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KiB`
  return `${(value / 1024 / 1024).toFixed(value < 10 * 1024 * 1024 ? 1 : 0)} MiB`
}

function renderCandidates() {
  const statuses = [['pending', '待审核'], ['approved', '已通过'], ['rejected', '已拒绝']]
  const pendingCount = state.candidatePage.counts?.pending ?? 0
  return element('section', { class: 'candidate-page', 'aria-labelledby': 'candidates-heading' },
    element('div', { class: 'section-heading' },
      element('div', {}, element('h2', { id: 'candidates-heading' }, 'AI 提取候选'), element('p', {}, '审核写入、模型推断和低置信度结果会在这里等待确认。超限和冲突项需要逐条处理。')),
      element('div', { class: 'candidate-heading-actions' },
        state.candidateStatus === 'pending' ? actionButton(state.candidateBatchRunning ? '正在通过…' : '一键通过', openBulkApprove, 'primary', {
          disabled: state.candidateBatchRunning || pendingCount === 0,
          title: pendingCount === 0 ? '当前没有待审核候选' : '分批通过可安全写入的候选，跳过超限和冲突项',
          'aria-busy': String(state.candidateBatchRunning),
        }) : null,
        element('div', { class: 'tabs', role: 'tablist', 'aria-label': '候选状态' }, statuses.map(([value, label]) => element('button', {
          type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(state.candidateStatus === value),
          onClick: async () => { state.candidateStatus = value; await navigate('candidates') },
        }, label, ' ', element('span', { 'data-candidate-count': value }, String(state.candidatePage.counts?.[value] ?? '—'))))),
      ),
    ),
    state.candidates.length ? element('div', { class: 'candidate-list' }, state.candidates.map(renderCandidateCard))
      : emptyState(`没有${STATUS_LABELS[state.candidateStatus]}候选`, state.candidateStatus === 'pending' ? '新的对话结束后，插件会在后台判断是否产生候选。' : '切换其他状态查看历史记录。'),
    renderCandidateFooter(),
  )
}

function renderCandidateCard(candidate) {
  const pending = candidate.status === 'pending'
  const target = candidate.targetId ? state.candidateTargets.get(candidate.targetId) : null
  const targetAvailable = candidate.action === 'create' || Boolean(target && (candidate.change?.kind === 'group'
    ? target.version === candidate.change.baseVersion
    : candidate.change?.kind !== 'finalize' || target.documentState === 'open' && target.version === candidate.change.baseVersion))
  const action = candidatePrimaryAction(candidate)
  return element('article', { class: 'candidate' },
    element('div', { class: 'candidate-header' },
      element('div', {},
        element('div', {},
          badge(knowledgeBaseName(candidate.draft.knowledgeBaseId)), ' ',
          badge(ACTION_LABELS[candidate.action], candidate.action === 'conflict' ? 'warning' : 'accent'), ' ',
          pending && candidate.reviewNote ? badge('超出自动回写上限', 'warning') : null,
          candidate.change?.kind === 'finalize' ? badge(candidate.change.state === 'resolved' ? '标记已解决' : '标记收集完成', 'warning') : candidate.change?.kind === 'revise' ? badge('原文修订', 'warning') : candidate.change?.kind === 'append' ? badge('内容补充') : null, ' ',
          badge(TYPE_LABELS[candidate.draft.type]), ' ',
          candidate.draft.source?.evidence ? badge(EVIDENCE_LABELS[candidate.draft.source.evidence] || candidate.draft.source.evidence) : null),
        element('h3', {}, candidate.draft.title),
      ),
      badge(STATUS_LABELS[candidate.status], candidate.status === 'approved' ? 'success' : candidate.status === 'rejected' ? 'danger' : 'warning'),
    ),
    element('div', { class: 'candidate-body' },
      renderCandidateDiff(candidate, target),
      element('div', { class: 'candidate-reason' },
        element('section', {},
          element('strong', {}, '写入位置'),
          element('span', { class: 'candidate-target' }, candidate.action === 'create'
            ? `创建“${candidate.draft.title}”`
            : target ? `${candidate.change?.kind === 'group' ? '调整分组：' : candidate.change?.kind === 'finalize' ? '结束整篇' : candidate.change?.kind === 'revise' ? '修订' : '补充到'}“${target.title}”` : `目标 ${candidate.targetId || '不可用'}`),
        ),
        renderCandidateMetadataChanges(candidate, target),
        element('section', {},
          element('strong', {}, '模型判断依据'),
          element('p', {}, candidate.reason || '未提供判断说明'),
        ),
        candidate.reviewNote ? element('section', {},
          element('strong', {}, pending ? '需要单独确认' : '审核备注'),
          element('p', {}, candidate.reviewNote),
        ) : null,
      ),
    ),
    element('div', { class: 'candidate-footer' },
      element('small', {}, `${scopeLabel(candidate.draft.scope)} · 置信度 ${Math.round(candidate.draft.confidence * 100)}%${candidate.targetId ? ` · 目标 ${candidate.targetId}` : ''} · ${formatDate(candidate.createdAt)}`),
      pending ? element('div', { class: 'candidate-actions' },
        actionButton('拒绝', () => reviewCandidate(candidate, 'reject'), 'danger small'),
        ['finalize', 'group'].includes(candidate.change?.kind) ? null : actionButton(action.editLabel, () => openEntryEditor(undefined, candidate), 'small', {
          disabled: !targetAvailable,
          title: targetAvailable ? action.editLabel : '目标文档不可用，无法安全编辑合并结果',
        }),
        action.manualOnly ? null : actionButton(action.label, () => reviewCandidate(candidate, 'approve', action.resolution), 'primary small', {
          disabled: !targetAvailable,
          title: targetAvailable ? action.label : '目标文档不可用，刷新后再审核',
        }),
      ) : null,
    ),
  )
}

function renderCandidateDiff(candidate, target) {
  if (candidate.change?.kind === 'group') {
    return element('section', { class: 'candidate-change' },
      element('strong', {}, '调整文档分组'),
      element('p', {}, `${target?.group || '未分组'} → ${candidate.change.group}`),
      element('p', {}, '只修改分组，正文、标签、路径和完成状态保持不变。'),
      target && target.version !== candidate.change.baseVersion ? element('p', { role: 'alert' }, '文档版本已变化，请拒绝后重新提交分组调整。') : null,
    )
  }
  if (candidate.change?.kind === 'finalize') {
    return element('section', { class: 'candidate-change', 'aria-label': '文档结束预览' },
      element('strong', {}, `${target?.title || candidate.draft.title} · ${candidate.change.state === 'resolved' ? '标记已解决' : '标记收集完成'}`),
      element('p', {}, `确认版本：${candidate.change.baseVersion} · 当前版本：${target?.version ?? '不可用'}`),
      element('p', {}, `用户确认：${candidate.change.confirmation}`),
      element('p', {}, `结论：${candidate.change.note}`),
      target && candidate.status === 'pending' && (target.documentState !== 'open' || target.version !== candidate.change.baseVersion)
        ? element('p', { role: 'alert' }, '文档已变化，请拒绝此候选后重新读取并确认。') : null,
      element('p', {}, '正文保持不变，整篇将停止回写；需要继续补充时可在文档中重新打开。'),
    )
  }
  if (candidate.action !== 'create' && !target) {
    return element('section', { class: 'candidate-change candidate-change-unavailable', role: 'alert' },
      element('strong', {}, '无法生成变更预览'),
      element('p', {}, '目标文档暂时不可用。为避免盲目覆盖，刷新并确认当前版本后再审核。'),
    )
  }
  const review = window.DshKnowledgeReview.createReviewChange(candidate.action, target?.body || '', candidate.draft.body, candidate.change?.kind)
  const title = candidate.action === 'create'
    ? '新文档内容'
    : candidate.action === 'conflict' ? '冲突处理预览' : candidate.change?.kind === 'revise' ? '原文修订预览' : '内容补充预览'
  const targetLabel = candidate.action === 'create'
    ? candidate.draft.title
    : `${target.title} · 当前版本 ${target.version}`
  const previewSize = candidate.status === 'pending' && candidate.reviewNote
    ? ` · 当前预览 ${review.after.length.toLocaleString('zh-CN')} 字符` : ''
  return element('section', { class: `candidate-change is-${candidate.action}`, 'aria-label': title },
    element('div', { class: 'candidate-change-heading' },
      element('div', {}, element('strong', {}, title), element('small', {}, targetLabel + previewSize)),
      element('div', { class: 'diff-summary', 'aria-label': `新增 ${review.diff.additions} 行，删除 ${review.diff.deletions} 行，未变更 ${review.diff.unchanged} 行` },
        element('span', { class: 'diff-stat additions' }, `+${review.diff.additions}`),
        element('span', { class: 'diff-stat deletions' }, `-${review.diff.deletions}`),
        element('span', { class: 'diff-stat unchanged' }, `${review.diff.unchanged} 未变`),
      ),
    ),
    review.diff.simplified ? element('div', { class: 'diff-notice' }, '文档变更较大，已使用简化差异视图。合并内容不受影响。') : null,
    renderCandidateDiffPages(title, review.displayLines),
  )
}

function renderCandidateDiffPages(title, lines) {
  const pageSize = 250
  const viewer = element('div', { class: 'diff-viewer', role: 'table', 'aria-label': `${title}逐行差异` },
    element('div', { class: 'diff-column-headings', role: 'row' },
      element('span', { role: 'columnheader' }, '旧'),
      element('span', { role: 'columnheader' }, '新'),
      element('span', { 'aria-hidden': 'true' }),
      element('span', { role: 'columnheader' }, '正文'),
    ),
    lines.length ? lines.slice(0, pageSize).map(renderDiffLine)
      : element('div', { class: 'diff-empty' }, '正文为空，没有可写入的差异。'),
  )
  if (lines.length <= pageSize) return viewer
  const total = Math.ceil(lines.length / pageSize)
  let page = 1
  const position = element('span', { 'aria-live': 'polite' }, `1 / ${total}`)
  const previous = actionButton('上一页', () => show(page - 1), 'small', { disabled: true })
  const next = actionButton('下一页', () => show(page + 1), 'small')
  function show(value) {
    page = value
    viewer.replaceChildren(viewer.firstElementChild, ...lines.slice((page - 1) * pageSize, page * pageSize).map(renderDiffLine))
    viewer.scrollTop = 0
    previous.disabled = page === 1
    next.disabled = page === total
    position.textContent = `${page} / ${total}`
  }
  return [viewer, element('div', { class: 'diff-pager', role: 'group', 'aria-label': '差异分页' }, previous, position, next)]
}

function renderDiffLine(line) {
  if (line.kind === 'omitted') {
    return element('div', { class: 'diff-line is-omitted', role: 'row', 'aria-label': `${line.count} 行未变更，已折叠` },
      element('span', { class: 'diff-line-number', 'aria-hidden': 'true' }),
      element('span', { class: 'diff-line-number', 'aria-hidden': 'true' }),
      element('span', { class: 'diff-marker', 'aria-hidden': 'true' }, '…'),
      element('span', { class: 'diff-omitted-copy' }, `${line.count} 行未变更`),
    )
  }
  const marker = line.kind === 'add' ? '+' : line.kind === 'remove' ? '-' : ' '
  const label = line.kind === 'add'
    ? `新增第 ${line.newLine} 行`
    : line.kind === 'remove' ? `删除原第 ${line.oldLine} 行` : `未变更行 ${line.oldLine}`
  return element('div', { class: `diff-line is-${line.kind}`, role: 'row', 'aria-label': label },
    element('span', { class: 'diff-line-number', role: 'cell' }, line.oldLine || ''),
    element('span', { class: 'diff-line-number', role: 'cell' }, line.newLine || ''),
    element('span', { class: 'diff-marker', role: 'cell', 'aria-hidden': 'true' }, marker),
    element('code', { class: 'diff-code', role: 'cell' }, line.text || ' '),
  )
}

function renderCandidateMetadataChanges(candidate, target) {
  if (candidate.change?.kind === 'finalize') return null
  if (!target || candidate.action === 'create') return null
  const changes = []
  if (target.title !== candidate.draft.title) changes.push(`标题：${target.title} → ${candidate.draft.title}`)
  const addedTags = candidate.draft.tags.filter(tag => !target.tags.includes(tag))
  if (addedTags.length) changes.push(`新增标签：${addedTags.join('、')}`)
  if (candidate.draft.confidence > target.confidence) {
    changes.push(`置信度：${Math.round(target.confidence * 100)}% → ${Math.round(candidate.draft.confidence * 100)}%`)
  }
  if (!changes.length) return null
  return element('section', { class: 'candidate-metadata' },
    element('strong', {}, '属性变化'),
    element('ul', {}, changes.map(change => element('li', {}, change))),
  )
}

function candidatePrimaryAction(candidate) {
  if (candidate.status === 'pending' && candidate.reviewNote && candidate.action !== 'conflict') {
    return {
      label: candidate.action === 'create' ? '允许写入' : candidate.change?.kind === 'revise' ? '允许修改' : '允许追加',
      editLabel: '编辑后写入',
    }
  }
  if (candidate.change?.kind === 'group') return { label: '确认调整分组', manualOnly: candidate.action === 'conflict' }
  if (candidate.change?.kind === 'finalize') return { label: candidate.change.state === 'resolved' ? '确认标记已解决' : '确认收集完成', manualOnly: candidate.action === 'conflict' }
  if (candidate.action === 'create') return { label: '写入新文档', editLabel: '编辑后写入' }
  if (candidate.action === 'conflict' && candidate.change?.kind !== 'revise') {
    return { label: '需要手动解决', editLabel: '手动解决', resolution: 'merge', manualOnly: true }
  }
  if (candidate.action === 'conflict') return {
    label: candidate.change?.kind === 'revise' ? '应用冲突修订' : '确认补充',
    editLabel: '手动解决', resolution: 'merge',
  }
  if (candidate.change?.kind === 'revise') return { label: '应用修订', editLabel: '编辑修订结果' }
  return { label: '补充到文档', editLabel: '编辑后补充' }
}

function renderTokens() {
  const apiAddress = new URL(state.service.publicApiPrefix, location.origin).href.replace(/\/$/, '')
  return element('section', { 'aria-labelledby': 'tokens-heading' },
    element('div', { class: 'api-access-card' },
      element('div', { class: 'api-access-heading' },
        element('div', {}, element('strong', {}, '远程知识库 API'), element('p', {}, state.service.publicApiEnabled
          ? '其他 DSH 客户端可以使用下面的地址和客户端令牌连接。'
          : '当前仅能在本机管理；开启后其他 DSH 客户端才能连接。')),
        badge(state.service.publicApiEnabled ? '已开放' : '未开放', state.service.publicApiEnabled ? 'success' : 'warning'),
      ),
      element('label', { class: 'api-address-label', for: 'knowledge-public-api-address' }, '客户端填写的服务器地址'),
      element('div', { class: 'api-address-row' },
        Object.assign(element('input', { id: 'knowledge-public-api-address', class: 'input', readonly: true, value: apiAddress }), { value: apiAddress }),
        actionButton('复制地址', () => copyText(apiAddress, 'API 地址已复制。'), 'small'),
      ),
      element('div', { class: 'api-access-actions' },
        element('small', {}, state.service.publicApiEnabled ? '关闭后已有客户端会立即无法连接，本地管理不受影响。' : '开启远程 API 后，请为每台客户端创建独立令牌。'),
        actionButton(state.service.publicApiEnabled ? '关闭远程 API' : '开启远程 API', togglePublicApi, state.service.publicApiEnabled ? 'danger small' : 'primary small'),
      ),
    ),
    element('div', { class: 'section-heading' },
      element('div', {}, element('h2', { id: 'tokens-heading' }, '客户端访问令牌'), element('p', {}, '给其他 DSH 客户端分配最小必要权限；原始令牌只显示一次。')),
      actionButton('+ 创建令牌', openTokenCreator, 'primary'),
    ),
    element('div', { class: 'panel' }, element('div', { class: 'panel-body' },
      state.tokens.length ? element('div', { class: 'token-list' }, state.tokens.map(renderTokenRow)) : compactEmpty('还没有访问令牌'),
    )),
  )
}

function renderTokenRow(token) {
  const revoked = Boolean(token.revokedAt)
  return element('article', { class: 'token-row' },
    element('div', {},
      element('strong', {}, token.name, ' ', revoked ? badge('已撤销', 'danger') : badge('有效', 'success')),
      element('div', { class: 'permissions' }, token.permissions.map(permission => badge(permission))),
      element('small', {}, `创建于 ${formatDate(token.createdAt)}${token.lastUsedAt ? ` · 最近使用 ${formatDate(token.lastUsedAt)}` : ' · 尚未使用'}`),
    ),
    revoked
      ? actionButton('永久删除', () => confirmDeleteToken(token), 'danger small')
      : actionButton('撤销', () => confirmRevokeToken(token), 'danger small'),
  )
}

async function copyText(value, successMessage) {
  try { await navigator.clipboard.writeText(value); showToast(successMessage) } catch { showToast('复制失败，请手动选择内容。', 'error') }
}

function togglePublicApi() {
  const enabling = !state.service.publicApiEnabled
  openConfirm({
    title: enabling ? '开启远程知识库 API？' : '关闭远程知识库 API？',
    message: enabling
      ? '开启后，持有有效令牌的其他 DSH 客户端可以连接这台中央知识库。'
      : '关闭后，所有远程客户端会立即断开；本地知识库和管理台不受影响。',
    confirmLabel: enabling ? '确认开启' : '确认关闭', danger: !enabling,
    onConfirm: async () => {
      state.service = await api('service', { method: 'PUT', body: { publicApiEnabled: enabling } })
      showToast(enabling ? '远程 API 已开启。' : '远程 API 已关闭。')
      renderShell()
    },
  })
}

function emptyState(title, description, actionLabel, action) {
  return element('div', { class: 'empty-state' }, element('div', {}, element('strong', {}, title), element('p', {}, description), actionLabel ? actionButton(actionLabel, action, 'primary') : null))
}

function selectControl(label, options, current, onChange) {
  const select = element('select', { class: 'select', 'aria-label': label, onChange: (event) => onChange(event.target.value) },
    options.map(option => element('option', { value: option.value, selected: option.value === current }, option.label)))
  return select
}

function knowledgeBaseName(id) {
  return state.knowledgeBases.find(base => base.id === id)?.name || id || '默认知识库'
}

function parseTags(value) {
  return [...new Set(value.split(/[,，]/).map(tag => tag.trim().toLowerCase()).filter(Boolean))]
}

async function openKnowledgeBaseEditor(base) {
  await loadModelCatalog()
  const source = base || { name: '', description: '', defaultTags: [], extractionInstructions: '', writebackPolicy: 'conservative' }
  const form = element('form', { class: 'form-grid' })
  const name = formField('名称', 'input', source.name, { required: true, maxlength: 100, placeholder: '例如：项目规范' })
  const group = formField('所属分组', 'input', source.group || '', { id: 'knowledge-base-group', maxlength: 64, placeholder: '留空为未分组，也可输入新分组名称', list: 'knowledge-base-group-options' })
  group.wrapper.querySelector('label').htmlFor = group.input.id
  const groupOptions = element('datalist', { id: 'knowledge-base-group-options' },
    [...new Set(state.knowledgeBases.map(item => item.group).filter(Boolean))].sort().map(value => element('option', { value })))
  const description = formField('回写匹配描述', 'textarea', source.description, { maxlength: 2000, placeholder: '描述什么样的对话才属于这个库。例如：只记录 dsh-knowledge 项目的架构决策和部署规范' })
  const tags = formField('默认标签', 'input', source.defaultTags.join(', '), { placeholder: 'project-rule, backend' })
  const instructions = formField('提取要求', 'textarea', source.extractionInstructions, { maxlength: 4000, placeholder: '例如：只收录已确认、可跨会话复用的项目约定' })
  const policy = selectField('回写策略', [
    { value: 'conservative', label: '严谨（高置信度直写）' },
    { value: 'proactive', label: '主动（更积极沉淀）' },
  ], source.writebackPolicy || 'conservative')
  const dedicatedModel = element('input', {
    type: 'checkbox',
    checked: Boolean(source.writebackProvider && source.writebackModel),
  })
  const route = modelRouteFields(source.writebackProvider || '', source.writebackModel || '')
  const routeToggle = element('label', { class: 'check-option span-2' }, dedicatedModel,
    element('span', {},
      element('strong', {}, '这个知识库使用专用回写模型'),
      element('small', {}, '未设置时先使用本机覆盖；本机也未设置时跟随当前会话模型。'),
    ))
  const syncRouteAvailability = () => {
    route.provider.input.disabled = route.model.input.disabled = !dedicatedModel.checked
    route.provider.input.required = route.model.input.required = dedicatedModel.checked
  }
  dedicatedModel.addEventListener('change', syncRouteAvailability)
  syncRouteAvailability()
  for (const field of [name, description, tags, instructions]) field.wrapper.classList.add('span-2')
  form.append(
    name.wrapper, group.wrapper, groupOptions, description.wrapper, tags.wrapper, instructions.wrapper, policy.wrapper,
    routeToggle, route.provider.wrapper, route.model.wrapper,
  )
  let steps
  if (!base) {
    const basics = element('section', { class: 'form-grid' }, name.wrapper, group.wrapper, groupOptions, description.wrapper)
    const rules = element('section', { class: 'form-grid' }, tags.wrapper, instructions.wrapper, policy.wrapper, routeToggle, route.provider.wrapper, route.model.wrapper)
    const review = element('section', { class: 'dialog-step-review' })
    form.classList.remove('form-grid')
    form.replaceChildren(basics, rules, review)
    steps = [
      { title: '基本信息', body: basics },
      { title: '收录规则', body: rules },
      { title: '确认创建', body: review, onEnter: () => {
        const rows = [
          ['名称', name.input.value.trim()], ['分组', group.input.value.trim() || '未分组'],
          ['匹配描述', description.input.value.trim() || '未填写'],
          ['默认标签', parseTags(tags.input.value).join('、') || '无'],
          ['提取要求', instructions.input.value.trim() || '使用默认提取要求'],
          ['回写策略', policy.input.selectedOptions[0]?.textContent || '严谨'],
          ['回写模型', dedicatedModel.checked ? `${route.provider.input.value} / ${route.model.input.value}` : '跟随本机覆盖或当前会话模型'],
        ]
        review.replaceChildren(element('p', { class: 'field-hint' }, '确认后创建知识库。创建完成后可继续挂载到项目或会话。'),
          element('dl', {}, rows.map(([label, value]) => element('div', {}, element('dt', {}, label), element('dd', {}, value)))))
      } },
    ]
  }
  ;(base ? openSheet : openModal)({
    title: base ? '编辑知识库' : '创建知识库',
    description: '匹配描述先判断对话是否属于该库；提取要求再规定应该收录什么。',
    body: form,
    steps,
    primaryLabel: base ? '保存修改' : '创建',
    onPrimary: async () => {
      if (!form.reportValidity()) return false
      const draft = {
        name: name.input.value.trim(),
        group: group.input.value.trim(),
        description: description.input.value.trim(),
        defaultTags: parseTags(tags.input.value),
        extractionInstructions: instructions.input.value.trim(),
        writebackPolicy: policy.input.value,
        ...(dedicatedModel.checked ? {
          writebackProvider: route.provider.input.value,
          writebackModel: route.model.input.value,
        } : {}),
      }
      if (base) await api(`knowledge-bases/${encodeURIComponent(base.id)}`, { method: 'PUT', body: { draft } })
      else await api('knowledge-bases', { method: 'POST', body: { draft } })
      showToast(base ? '知识库已更新。' : '知识库已创建，现在可以挂载到项目或会话。')
      await navigate('bases')
      return true
    },
  })
  name.input.focus()
}

function openBulkMountEditor() {
  const manager = state.mountManager
  const targetId = manager.targetKind === 'project' ? state.mountContext.projectId : state.mountContext.sessionId
  const bases = sortKnowledgeBasesByGroup(state.knowledgeBases.filter(base => base.status === 'active' && manager.selectedIds.has(base.id)))
  if (!targetId || bases.length === 0) return
  const recall = element('input', { type: 'checkbox', checked: true })
  const writeMode = selectField('写入方式', [
    { value: 'none', label: '仅召回（不提取、不回写）' },
    { value: 'audit', label: '审核写入（推荐）' },
    { value: 'direct', label: '直接写入（普通结果自动生效；冲突仍待审）' },
  ], 'audit')
  const includeTags = formField('必须包含的标签', 'input', '', { placeholder: '可选，逗号分隔' })
  const excludeTags = formField('排除标签', 'input', '', { placeholder: '可选，逗号分隔' })
  const form = element('form', { class: 'form-grid' },
    element('div', { class: 'selection-summary span-2' },
      element('strong', {}, `将挂载 ${bases.length} 个知识库`),
      element('p', {}, bases.slice(0, 8).map(knowledgeBasePathLabel).join('、'), bases.length > 8 ? ` 等 ${bases.length} 个` : ''),
    ),
    element('label', { class: 'check-option' }, recall, element('span', {}, element('strong', {}, '开启召回'), element('small', {}, '回答前检索所选知识库。'))),
    writeMode.wrapper,
    includeTags.wrapper,
    excludeTags.wrapper,
  )
  openSheet({
    title: `批量挂载到${manager.targetKind === 'project' ? '项目' : '会话'}`,
    description: targetId,
    body: form,
    primaryLabel: `挂载 ${bases.length} 个`,
    onPrimary: async () => {
      const include = parseTags(includeTags.input.value)
      const exclude = parseTags(excludeTags.input.value)
      if (include.some(tag => exclude.includes(tag))) {
        showToast('同一标签不能同时包含和排除。', 'error')
        return false
      }
      await api('mounts/bulk', { method: 'POST', body: {
        upserts: bases.map(base => ({
          targetKind: manager.targetKind,
          targetId,
          knowledgeBaseId: base.id,
          enabled: true,
          recallEnabled: recall.checked,
          writeMode: writeMode.input.value,
          includeTags: include,
          excludeTags: exclude,
          extractionInstructions: '',
        })),
        deleteIds: [],
      } })
      manager.selectedIds.clear()
      showToast(`已批量挂载 ${bases.length} 个知识库。`)
      await navigate('bases')
      return true
    },
  })
}

async function bulkRemoveMounts() {
  const manager = state.mountManager
  const targetId = manager.targetKind === 'project' ? state.mountContext.projectId : state.mountContext.sessionId
  const explicit = state.mounts.filter(mount =>
    mount.targetKind === manager.targetKind
    && mount.targetId === targetId
    && manager.selectedIds.has(mount.knowledgeBaseId))
  if (explicit.length === 0) {
    showToast(manager.targetKind === 'session' ? '所选知识库当前没有会话覆盖，无需恢复。' : '所选知识库当前没有项目挂载。')
    return
  }
  try {
    await api('mounts/bulk', { method: 'POST', body: { upserts: [], deleteIds: explicit.map(mount => mount.id) } })
    manager.selectedIds.clear()
    showToast(manager.targetKind === 'session' ? `已恢复 ${explicit.length} 个知识库的项目继承。` : `已取消 ${explicit.length} 个项目挂载。`)
    await navigate('bases')
  } catch (error) {
    showToast(friendlyError(error), 'error')
  }
}

function openMountEditor(base, targetKind, targetId, explicit, inherited) {
  let modal
  const source = explicit || inherited || {
    enabled: true, recallEnabled: true, writeMode: 'audit', includeTags: [], excludeTags: [], extractionInstructions: '',
  }
  const enabled = element('input', { type: 'checkbox', checked: source.enabled })
  const recall = element('input', { type: 'checkbox', checked: source.recallEnabled })
  const writeMode = selectField('写入方式', [
    { value: 'none', label: '仅召回（不提取、不回写）' },
    { value: 'audit', label: '审核写入（先进待审核）' },
    { value: 'direct', label: '直接写入（普通结果自动生效；冲突仍待审）' },
  ], source.writeMode)
  const includeTags = formField('必须包含的标签', 'input', source.includeTags.join(', '), { placeholder: '例如：project-rule' })
  const excludeTags = formField('排除标签', 'input', source.excludeTags.join(', '), { placeholder: '例如：personal, temporary' })
  const instructions = formField('本挂载的额外提取要求', 'textarea', source.extractionInstructions, { maxlength: 4000, placeholder: '可以比知识库默认规则更严格' })
  const form = element('form', { class: 'form-grid' },
    element('label', { class: 'check-option span-2' }, enabled, element('span', {}, element('strong', {}, '启用这个挂载'), element('small', {}, '关闭后，当前范围不召回、不提取、不回写。'))),
    element('label', { class: 'check-option' }, recall, element('span', {}, element('strong', {}, '开启召回'), element('small', {}, '回答前只检索这个库。'))),
    writeMode.wrapper,
    includeTags.wrapper,
    excludeTags.wrapper,
    instructions.wrapper,
  )
  instructions.wrapper.classList.add('span-2')
  if (targetKind === 'session' && !explicit && inherited) {
    form.prepend(element('div', { class: 'context-warning span-2' }, '此会话目前继承项目配置。保存后会创建独立的会话覆盖。'))
  }
  if (explicit) {
    form.append(element('div', { class: 'mount-delete span-2' },
      element('span', { class: 'field-hint' }, targetKind === 'session' ? '删除会话覆盖后，将恢复继承项目配置。' : '删除后，该项目不再挂载此库。'),
      actionButton('删除当前配置', async () => {
        try {
          await api(`mounts/${encodeURIComponent(explicit.id)}`, { method: 'DELETE' })
          modal.close(true)
          showToast(targetKind === 'session' ? '会话覆盖已删除，已恢复项目继承。' : '项目挂载已删除。')
          await navigate('bases')
        } catch (error) { showToast(friendlyError(error), 'error') }
      }, 'danger small'),
    ))
  }
  const updateAvailability = () => {
    for (const input of [recall, writeMode.input, includeTags.input, excludeTags.input, instructions.input]) input.disabled = !enabled.checked
  }
  enabled.addEventListener('change', updateAvailability)
  updateAvailability()
  modal = openSheet({
    title: `${targetKind === 'project' ? '项目' : '会话'}挂载 · ${knowledgeBasePathLabel(base)}`,
    description: targetId,
    body: form,
    primaryLabel: '保存挂载',
    onPrimary: async () => {
      const include = parseTags(includeTags.input.value)
      const exclude = parseTags(excludeTags.input.value)
      if (include.some(tag => exclude.includes(tag))) {
        showToast('同一标签不能同时包含和排除。', 'error')
        return false
      }
      await api('mounts', { method: 'POST', body: { draft: {
        targetKind, targetId, knowledgeBaseId: base.id,
        enabled: enabled.checked,
        recallEnabled: enabled.checked && recall.checked,
        writeMode: enabled.checked ? writeMode.input.value : 'none',
        includeTags: include,
        excludeTags: exclude,
        extractionInstructions: instructions.input.value.trim(),
      } } })
      showToast(enabled.checked ? '挂载设置已保存。' : '已在当前范围关闭这个知识库。')
      await navigate('bases')
      return true
    },
  })
}

function confirmArchiveKnowledgeBase(base) {
  openConfirm({
    title: `归档“${base.name}”？`,
    message: '归档后所有挂载会自动关闭，其中的知识仍保留，但不再参与召回与回写。',
    confirmLabel: '确认归档', danger: true,
    onConfirm: async () => {
      await api(`knowledge-bases/${encodeURIComponent(base.id)}/archive`, { method: 'POST' })
      showToast('知识库已归档，相关挂载已关闭。')
      await navigate('bases')
    },
  })
}

function confirmRestoreKnowledgeBase(base) {
  openConfirm({
    title: `恢复“${base.name}”？`,
    message: '恢复后知识库可再次挂载；之前归档时关闭的挂载不会自动重开。',
    confirmLabel: '确认恢复', danger: false,
    onConfirm: async () => {
      await api(`knowledge-bases/${encodeURIComponent(base.id)}/restore`, { method: 'POST' })
      showToast('知识库已恢复，可以重新配置挂载。')
      await navigate('bases')
    },
  })
}

function confirmDeleteKnowledgeBase(base) {
  const confirmation = formField('输入知识库名称确认', 'input', '', {
    required: true, autocomplete: 'off', placeholder: base.name,
    'aria-describedby': 'delete-base-warning',
  })
  const form = element('form', {},
    element('div', { id: 'delete-base-warning', class: 'context-warning' },
      '此操作无法撤销。知识库中的全部知识、版本历史、候选、挂载和生成文档都会永久删除。'),
    confirmation.wrapper,
  )
  confirmation.wrapper.classList.add('delete-base-confirmation')
  openModal({
    title: `永久删除“${base.name}”？`,
    description: '只有已归档知识库可以永久删除。',
    body: form,
    primaryLabel: '永久删除',
    primaryVariant: 'danger',
    onPrimary: async () => {
      if (!form.reportValidity()) return false
      if (confirmation.input.value.trim() !== base.name) {
        showToast('输入的知识库名称不匹配。', 'error')
        confirmation.input.select()
        return false
      }
      await api(`knowledge-bases/${encodeURIComponent(base.id)}`, { method: 'DELETE' })
      if (state.documentView.knowledgeBaseId === base.id) {
        state.documentView.knowledgeBaseId = ''
        state.documentView.documentId = ''
      }
      if (state.libraryDetail.knowledgeBaseId === base.id) {
        state.libraryDetail.knowledgeBaseId = ''
        state.libraryDetail.documents = []
        state.libraryDetail.view = createDocumentViewState()
        state.knowledgeBaseView = 'libraries'
      }
      if (state.entryFilters.knowledgeBaseId === base.id) state.entryFilters.knowledgeBaseId = ''
      showToast('知识库及其全部关联数据已永久删除。')
      await navigate('bases')
      return true
    },
  })
  confirmation.input.focus()
}

function openEntryEditor(entry, candidate) {
  const activeWorkspace = activeDocumentWorkspace()
  const candidateTarget = candidate?.targetId ? state.candidateTargets.get(candidate.targetId) : null
  const candidateReview = candidate && (candidate.action === 'create' || candidateTarget)
    ? window.DshKnowledgeReview.createReviewChange(candidate.action, candidateTarget?.body || '', candidate.draft.body, candidate.change?.kind)
    : null
  const source = candidate ? { ...candidate.draft, body: candidateReview?.after || candidate.draft.body } : entry || {
    knowledgeBaseId: activeWorkspace?.view.knowledgeBaseId || undefined,
    title: '', body: '', type: 'fact', tags: [], scope: { kind: 'global' }, confidence: .8,
  }
  const form = element('form', { class: 'form-grid' })
  const title = formField('标题', 'input', source.title, { required: true, maxlength: 200, placeholder: '一句话说明这条知识' })
  const body = formField('正文', 'textarea', source.body, { required: true, placeholder: '写下可在未来对话中复用的内容' })
  const bodySize = element('span', { class: 'field-hint' }, bodySizeLabel(source.body))
  body.wrapper.append(bodySize)
  body.input.addEventListener('input', () => { bodySize.textContent = bodySizeLabel(body.input.value) })
  const type = selectField('类型', TYPES.map(value => ({ value, label: TYPE_LABELS[value] })), source.type)
  const activeBases = state.knowledgeBases.filter(base => base.status === 'active')
  const selectedBaseId = source.knowledgeBaseId || activeBases[0]?.id || 'default'
  const knowledgeBase = selectField('所属知识库', activeBases.map(base => ({ value: base.id, label: base.name })), selectedBaseId)
  const requiresGroup = !entry && (!candidate || candidate.action === 'create')
  let groupField = createDocumentGroupField({ element, api, baseId: selectedBaseId, value: candidateTarget?.group ?? source.group ?? '', required: requiresGroup })
  const groupSlot = element('div', { class: 'span-2' }, groupField.wrapper)
  knowledgeBase.input.addEventListener('change', () => {
    groupField = createDocumentGroupField({ element, api, baseId: knowledgeBase.input.value, value: groupField.value(), required: requiresGroup })
    groupSlot.replaceChildren(groupField.wrapper)
  })
  const scope = selectField('范围', [{ value: 'global', label: '全局' }, { value: 'project', label: '项目' }], source.scope.kind)
  const project = formField('项目 ID / 路径', 'input', source.scope.kind === 'project' ? source.scope.id : '', { placeholder: '/workspace/project' })
  const tags = formField('标签', 'input', source.tags.join(', '), { placeholder: 'docker, deployment' })
  const confidenceInput = element('input', { type: 'range', min: 0, max: 1, step: .01, value: source.confidence })
  const confidenceValue = element('span', { class: 'range-value' }, `${Math.round(source.confidence * 100)}%`)
  confidenceInput.addEventListener('input', () => { confidenceValue.textContent = `${Math.round(Number(confidenceInput.value) * 100)}%` })
  const scopeProjectField = project.wrapper
  const updateScope = () => { scopeProjectField.hidden = scope.input.value !== 'project'; project.input.required = scope.input.value === 'project' }
  scope.input.addEventListener('change', updateScope)
  updateScope()
  form.append(
    title.wrapper,
    type.wrapper,
    knowledgeBase.wrapper,
    groupSlot,
    scope.wrapper,
    scopeProjectField,
    element('div', { class: 'field span-2' }, element('label', {}, '置信度'), element('div', { class: 'range-row' }, confidenceInput, confidenceValue)),
    body.wrapper,
    tags.wrapper,
  )
  body.wrapper.classList.add('span-2')
  tags.wrapper.classList.add('span-2')
  const modeTitle = candidate
    ? candidate.action === 'create' ? '编辑新文档' : '编辑最终文档'
    : entry ? '编辑知识文档' : '新建知识文档'
  const candidateDescription = candidate?.action === 'create'
    ? '确认后将创建文档并立即参与后续召回。'
    : '正文是审核后的最终版本；可以直接修改、删除过时内容。若原文已变化，会要求重新打开后处理。'
  const primaryLabel = candidate
    ? candidate.action === 'create' ? '写入新文档' : '保存最终版本'
    : '保存文档'
  const modal = openSheet({ title: modeTitle, description: candidate ? candidateDescription : '文档保存后会立即参与后续召回。', body: form, primaryLabel, onPrimary: async () => {
    if (!form.reportValidity()) return false
    await groupField.ready
    groupField.validate()
    if (requiresGroup && (!groupField.value() || groupField.value() === '未分组')) throw new Error('新文档必须选择分组。')
    const draft = {
      knowledgeBaseId: knowledgeBase.input.value,
      group: groupField.value(),
      title: title.input.value.trim(), body: body.input.value.trim(), type: type.input.value,
      tags: parseTags(tags.input.value),
      scope: scope.input.value === 'global' ? { kind: 'global' } : { kind: 'project', id: project.input.value.trim() },
      confidence: Number(confidenceInput.value),
      ...(source.source ? { source: source.source } : {}),
    }
    if (candidate) {
      const reviewed = await api(`candidates/${encodeURIComponent(candidate.id)}/review`, {
        method: 'POST', body: {
          decision: 'approve', draft,
          ...(candidateTarget?.version ? { expectedVersion: candidateTarget.version } : {}),
          ...(candidate.action === 'conflict' ? { resolution: 'merge' } : {}),
        },
      })
      if (reviewed.status === 'pending') {
        await refreshPendingReview(reviewed)
        return true
      }
    } else if (entry) await api(`entries/${encodeURIComponent(entry.id)}`, { method: 'PUT', body: { draft } })
    else await api('entries', { method: 'POST', body: { draft } })
    showToast(candidate ? candidate.action === 'create' ? '新文档已写入。' : '文档修订已保存。' : '知识已保存。')
    state.stats = null
    await navigate(candidate ? 'candidates' : state.view)
    return true
  } })
  title.input.focus()
  return modal
}

function formField(label, kind, value, attributes = {}) {
  const input = element(kind === 'textarea' ? 'textarea' : 'input', { class: kind === 'textarea' ? 'textarea' : 'input', value, ...attributes })
  input.id ||= `knowledge-field-${++fieldSequence}`
  if (kind === 'textarea') input.value = value
  return { input, wrapper: element('div', { class: 'field' }, element('label', { for: input.id }, label), input) }
}

function selectField(label, options, value) {
  const input = element('select', { class: 'select' }, options.map(option => element('option', { value: option.value, selected: option.value === value }, option.label)))
  input.id = `knowledge-field-${++fieldSequence}`
  return { input, wrapper: element('div', { class: 'field' }, element('label', { for: input.id }, label), input) }
}

async function loadModelCatalog() {
  try {
    readModelCatalog ??= (await resources.module('model-catalog')).createModelCatalogLoader()
    state.modelCatalog = await readModelCatalog()
  } catch (error) {
    showToast(`无法读取当前 DSH 的模型目录：${error.message}，重新打开可重试。`, 'error')
  }
  return state.modelCatalog || []
}

function modelRouteFields(currentProvider, currentModel) {
  const providers = [...(state.modelCatalog || [])]
  if (currentProvider && !providers.some(item => item.id === currentProvider)) {
    providers.push({ id: currentProvider, name: `${currentProvider}（当前配置）`, models: [] })
  }
  const provider = selectField('模型提供方', providers.map(item => ({ value: item.id, label: item.name || item.id })), currentProvider || providers[0]?.id || '')
  const model = selectField('回写模型', [], '')
  const refreshModels = preferred => {
    const selected = providers.find(item => item.id === provider.input.value)
    const models = [...(selected?.models || [])]
    if (preferred && !models.some(item => item.id === preferred)) models.push({ id: preferred, name: `${preferred}（当前配置）` })
    model.input.replaceChildren(...models.map(item => element('option', {
      value: item.id, selected: item.id === preferred,
    }, item.name && item.name !== item.id ? `${item.name} · ${item.id}` : item.id)))
    if (preferred && models.some(item => item.id === preferred)) model.input.value = preferred
  }
  provider.input.addEventListener('change', () => refreshModels(''))
  refreshModels(currentModel)
  return { provider, model }
}

async function refreshPendingReview(reviewed) {
  state.stats = null
  await navigate('candidates')
  showToast(reviewed.reviewNote ? '合并后正文超限，改动已保留，请单独确认。' : '审核期间知识已变化，候选已转为冲突项，请比较后重新确认。')
}

async function reviewCandidate(candidate, decision, resolution) {
  const approve = decision === 'approve'
  const action = candidatePrimaryAction(candidate)
  const expectedVersion = approve && candidate.reviewNote && candidate.targetId ? state.candidateTargets.get(candidate.targetId)?.version : undefined
  const title = approve ? `${action.label}？` : '拒绝这条候选？'
  const message = !approve
    ? '拒绝后会保留审核记录，但不会进入知识库。'
    : candidate.reviewNote
      ? `${candidate.reviewNote} 本次确认仅对当前候选生效。`
    : candidate.change?.kind === 'group'
      ? `确认后仅将文档归入“${candidate.change.group}”，不修改正文或完成状态。`
    : candidate.change?.kind === 'finalize'
      ? '确认后整篇文档将结束并停止回写，正文保持不变。如需继续补充，可在文档中重新打开；版本变化时本次确认不会生效。'
    : candidate.action === 'create'
      ? '确认后将创建新文档，并立即参与后续对话召回。'
      : candidate.action === 'conflict'
        ? candidate.change?.kind === 'revise'
          ? '确认后会按预览替换或删除原文。请重点核对红色删除行和绿色新增行。'
          : '确认后会保留当前文档，并补充候选内容。'
        : candidate.change?.kind === 'revise'
          ? '确认后会按预览修订原文；无关的并发补充会被保留，同一区域变化会转为冲突。'
          : '确认后将按预览补充目标文档；若出现矛盾会转为冲突项。'
  openConfirm({
    title,
    message,
    confirmLabel: approve ? action.label : '确认拒绝', danger: !approve,
    onConfirm: async () => {
      const reviewed = await api(`candidates/${encodeURIComponent(candidate.id)}/review`, {
        method: 'POST', body: { decision, ...(resolution ? { resolution } : {}), ...(expectedVersion ? { expectedVersion } : {}) },
      })
      if (approve && reviewed.status === 'pending') {
        return refreshPendingReview(reviewed)
      }
      showToast(approve ? candidate.change?.kind === 'finalize' ? (candidate.change.state === 'resolved' ? '文档已标记解决。' : '文档已标记收集完成。') : candidate.action === 'create' ? '新文档已写入。' : candidate.change?.kind === 'revise' ? '原文已修订。' : '内容已补充。' : '候选已拒绝。')
      state.stats = null
      await navigate('candidates')
    },
  })
}

function openBulkApprove() {
  if (state.candidateBatchRunning) return
  const pendingCount = state.candidatePage.counts?.pending ?? 0
  const summary = element('strong', {}, `准备处理 ${pendingCount} 条待审核候选`)
  const detail = element('p', {}, '开始后会按创建时间分批处理，并实时显示结果。')
  const metrics = element('div', { class: 'bulk-review-metrics' })
  const status = element('div', {
    class: 'bulk-review-status', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true', hidden: true,
  }, summary, detail, metrics)
  const body = element('div', { class: 'bulk-review-confirm' },
    element('p', {}, '将分批通过可安全写入的候选。超出自动回写上限、内容冲突或目标不可用的候选会保留，供你逐条处理。'),
    element('div', { class: 'bulk-review-safety' },
      element('strong', {}, '不会自动处理冲突'),
      element('span', {}, '同一文档的候选会按时间顺序写入，避免并发覆盖。'),
    ),
    status,
  )
  openModal({
    title: '一键通过待审核候选？',
    description: '适合集中处理积压候选；操作完成后无法批量撤销。',
    body,
    primaryLabel: '开始一键通过',
    onPrimary: async () => {
      state.candidateBatchRunning = true
      status.hidden = false
      const excluded = new Set()
      const totals = { approved: 0, deferred: 0, failed: 0, selected: 0, remainingReviewable: pendingCount, remainingManual: 0 }
      const updateProgress = (message = '正在按顺序审核候选…') => {
        summary.textContent = message
        detail.textContent = `已检查 ${totals.selected} 条；每批最多 25 条。`
        metrics.replaceChildren(
          bulkReviewMetric('已通过', totals.approved, 'success'),
          bulkReviewMetric('转为冲突', totals.deferred, 'warning'),
          bulkReviewMetric('失败保留', totals.failed, totals.failed ? 'danger' : ''),
          bulkReviewMetric('剩余可处理', totals.remainingReviewable),
        )
      }
      updateProgress()
      try {
        for (let pass = 0; pass < 1000; pass += 1) {
          const result = await api('candidates/bulk-review', {
            method: 'POST', body: { limit: 25, excludeIds: [...excluded] },
          })
          totals.selected += result.selected
          totals.approved += result.approved
          totals.deferred += result.deferred
          totals.failed += result.failed.length
          totals.remainingReviewable = result.remainingReviewable
          totals.remainingManual = result.remainingManual
          result.failed.forEach(item => excluded.add(item.id))
          updateProgress()
          if (result.remainingReviewable === 0) break
          if (result.selected === 0) throw new Error('批量审核没有继续推进；剩余候选已保留，请刷新后重试。')
        }
        if (totals.remainingReviewable > 0) throw new Error('待审核候选过多，本次处理已达到安全上限，请再次执行。')
        summary.textContent = totals.approved > 0 ? `已通过 ${totals.approved} 条候选` : '没有可自动通过的候选'
        detail.textContent = totals.remainingManual > 0
          ? `仍有 ${totals.remainingManual} 条候选需逐条确认。`
          : '待审核队列已处理完成。'
        state.stats = null
        await loadCandidates()
        state.candidateBatchRunning = false
        renderShell()
        const parts = [`已通过 ${totals.approved} 条`]
        if (totals.deferred) parts.push(`${totals.deferred} 条转为冲突`)
        if (totals.failed) parts.push(`${totals.failed} 条失败并保留`)
        if (totals.remainingManual) parts.push(`${totals.remainingManual} 条待人工处理`)
        showToast(`${parts.join('，')}。`, totals.failed ? 'error' : '')
        return true
      } finally {
        state.candidateBatchRunning = false
      }
    },
  })
}

function bulkReviewMetric(label, value, variant = '') {
  return element('span', { class: `bulk-review-metric ${variant}`.trim() },
    element('small', {}, label), element('strong', {}, String(value)),
  )
}

function confirmArchive(entry) {
  openConfirm({ title: '归档这条知识？', message: '归档后它不会再参与召回，版本历史仍会保留。', confirmLabel: '确认归档', danger: true, onConfirm: async () => {
    await api(`entries/${encodeURIComponent(entry.id)}/archive`, { method: 'POST' })
    showToast('知识已归档。')
    state.stats = null
    await navigate('entries')
  } })
}

function confirmDelete(entry) {
  openConfirm({ title: '彻底删除这条知识？', message: '知识正文和全部版本历史都会永久删除，此操作无法撤销。', confirmLabel: '永久删除', danger: true, onConfirm: async () => {
    await api(`entries/${encodeURIComponent(entry.id)}`, { method: 'DELETE' })
    showToast('知识已彻底删除。')
    state.stats = null
    await navigate('entries')
  } })
}

async function openHistory(entry) {
  try {
    const versions = await api(`entries/${encodeURIComponent(entry.id)}/versions`)
    const content = element('div', { class: 'history' }, versions.map(version => element('article', { class: 'history-item' },
      element('div', { class: 'history-line' }, element('span', { class: 'history-dot', 'aria-hidden': 'true' })),
      element('div', { class: 'history-content' }, element('strong', {}, `v${version.version} · ${CHANGE_LABELS[version.changeKind]}`), element('small', {}, formatDate(version.createdAt)), element('p', {}, version.snapshot.body)),
    )))
    openModal({ title: `${entry.title} · 版本历史`, description: '每次修改都会保留不可变快照。', body: content, cancelLabel: '关闭' })
  } catch (error) { showToast(friendlyError(error), 'error') }
}

function openTokenCreator() {
  const name = formField('令牌名称', 'input', '', { required: true, maxlength: 100, placeholder: '例如：办公室电脑' })
  const permissions = ['read', 'propose', 'write', 'admin']
  const checkboxes = permissions.map((permission, index) => {
    const input = element('input', { type: 'checkbox', value: permission, checked: index === 0 })
    return { permission, input, node: element('label', { class: 'check-option' }, input, permission) }
  })
  const body = element('form', { class: 'form-grid' }, name.wrapper,
    element('div', { class: 'field span-2' }, element('label', {}, '权限'), element('div', { class: 'check-grid' }, checkboxes.map(item => item.node)), element('span', { class: 'field-hint' }, '普通客户端建议只授予 read + propose。write 是当前中央服务的全局写权限，同时允许直接写入、管理知识库、挂载和笔记；仅在确实需要时授予。')))
  name.wrapper.classList.add('span-2')
  openModal({ title: '创建客户端令牌', description: '原始令牌只会在创建成功后显示一次。', body, primaryLabel: '创建令牌', onPrimary: async () => {
    if (!body.reportValidity()) return false
    const selected = checkboxes.filter(item => item.input.checked).map(item => item.permission)
    if (!selected.length) { showToast('请至少选择一项权限。', 'error'); return false }
    const created = await api('tokens', { method: 'POST', body: { name: name.input.value.trim(), permissions: selected } })
    await loadTokens()
    renderShell()
    window.setTimeout(() => showSecret(created.token), 0)
    return true
  } })
  name.input.focus()
}

function showSecret(token) {
  const code = element('code', {}, token)
  const content = element('div', { class: 'secret-box' }, element('strong', {}, '请立即复制并妥善保存'), element('p', {}, '关闭此窗口后，服务端无法再次显示原始令牌。'), element('div', { class: 'secret-value' }, code, actionButton('复制', async () => {
    try { await navigator.clipboard.writeText(token); showToast('令牌已复制。') } catch { showToast('复制失败，请手动选择令牌。', 'error') }
  }, 'small')))
  openModal({ title: '令牌创建成功', body: content, cancelLabel: '我已保存' })
}

function confirmRevokeToken(token) {
  openConfirm({ title: `撤销“${token.name}”？`, message: '使用此令牌的客户端会立即失去访问权限，此操作不可撤销。', confirmLabel: '确认撤销', danger: true, onConfirm: async () => {
    await api(`tokens/${encodeURIComponent(token.id)}`, { method: 'DELETE' })
    showToast('令牌已撤销。')
    await loadTokens()
    renderShell()
  } })
}

function confirmDeleteToken(token) {
  openConfirm({ title: `永久删除“${token.name}”？`, message: '这条已撤销令牌记录会被永久删除，此操作无法撤销。', confirmLabel: '永久删除', danger: true, onConfirm: async () => {
    await api(`tokens/${encodeURIComponent(token.id)}`, { method: 'DELETE' })
    showToast('已撤销令牌已永久删除。')
    await loadTokens()
    renderShell()
  } })
}

function formatDate(value) {
  try { return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) } catch { return value }
}

function scopeLabel(scope) {
  return scope.kind === 'global' ? '全局' : `项目 · ${scope.id}`
}

function friendlyError(error) {
  if (error.status === 403) return '当前令牌没有执行此操作所需的权限。'
  if (error.status === 409) return error.message || '内容已发生变化，请刷新后重试。'
  if (error.name === 'AbortError') return '请求已取消。'
  return error.message || '操作失败，请稍后重试。'
}

let documentSyncState = { key: '', status: '' }
let syncConflictLoading = false

function currentSyncTarget() {
  if (state.loading || (AUTH_MODE !== 'same-origin' && !state.token)) return null
  const focused = () => !!document.activeElement?.closest('.note-editor, .notes-content, [role="dialog"]')
  if (state.view === 'notes') {
    const node = state.notes.selectedNode
    if (!node?.editable || state.notes.loadingNodeId) return null
    return { key: `note:${node.id}`, id: node.id, kind: 'note', identity: node,
      version: state.notes.contentVersion ?? node.version, updatedAt: node.updatedAt,
      busy: () => state.notes.dirty || state.notes.saving || state.notes.titleDirty || state.notes.renaming || !!document.activeElement?.closest('[contenteditable="true"], [contenteditable="plaintext-only"], textarea, [role="dialog"]') }
  }
  const workspace = activeDocumentWorkspace()
  const editor = workspace?.view.editor
  if (!editor?.id || editor.isNew || workspace.view.editorLoading) return null
  return { key: `${workspace.kind}:${editor.id}`, id: editor.id, kind: 'knowledge', identity: editor, workspace,
    version: editor.version, updatedAt: editor.updatedAt,
    busy: () => editor.dirty || editor.saving || focused() }
}

async function readNoteSnapshot(id, signal, knownNode) {
  // Version-addressed content is immutable. Revalidate metadata concurrently;
  // if a newer version exists, read that version before exposing editable text.
  const earlyContent = knownNode?.version ? binaryRequest(`notes/${encodeURIComponent(id)}/versions/${knownNode.version}/content`, { responseType: 'blob', signal })
    .then(value => ({ value }), error => ({ error })) : null
  const node = await api(`notes/${encodeURIComponent(id)}`, { signal })
  if (!node.editable) throw new Error('该文件不再支持文本编辑')
  const early = node.version === knownNode?.version ? await earlyContent : null
  const blob = early?.value || await binaryRequest(`notes/${encodeURIComponent(id)}/versions/${node.version}/content`, { responseType: 'blob', signal })
  return { node, content: await blob.text() }
}

async function readSyncSnapshot(target, signal) {
  if (target.kind === 'note') return readNoteSnapshot(target.id, signal)
  const [entry, noteReferences] = await Promise.all([
    api(`entries/${encodeURIComponent(target.id)}`, { signal }),
    api(`entries/${encodeURIComponent(target.id)}/note-references`, { signal }),
  ])
  return { entry, noteReferences }
}

function applySyncSnapshot(target, snapshot, draft) {
  if (target.kind === 'note') {
    Object.assign(state.notes, { selectedNode: snapshot.node, content: snapshot.content, contentVersion: snapshot.node.version,
      draft: draft?.content ?? snapshot.content, dirty: draft !== undefined && draft.content !== snapshot.content })
    for (const [key, nodes] of state.notes.children) state.notes.children.set(key, nodes.map(node => node.id === target.id ? snapshot.node : node))
  } else {
    const entry = snapshot.entry
    Object.assign(target.identity, entry, { noteReferences: snapshot.noteReferences, tagsText: entry.tags.join(', '), dirty: !!draft,
      ...(draft ? { title: draft.title, body: draft.content } : {}), saveState: draft ? '未保存' : '已同步' })
    const items = documentWorkspaceDocuments(target.workspace)
    setDocumentWorkspaceDocuments(target.workspace, items.map(item => item.id === target.id ? { ...item, title: target.identity.title, version: entry.version, updatedAt: entry.updatedAt } : item))
  }
  if (target.kind === 'note') noteListRevision = ''
  documentSyncState = { key: target.key, status: draft ? '' : 'synced' }
  renderShell()
}

function renderDocumentSyncNotice() {
  const target = currentSyncTarget()
  const status = target?.key === documentSyncState.key ? documentSyncState.status : ''
  const host = document.querySelector('.note-editor-toolbar, .notes-document-toolbar')
  let notice = host?.querySelector('.document-sync-notice')
  if (!target || !status) { notice?.remove(); return }
  const labels = { changed: '文档有新版本，当前内容已保留', missing: '文档已删除或不可访问，草稿仍保留', offline: '同步暂不可用，将自动重试', synced: '已同步最新版本' }
  if (notice?.dataset.status === status) return
  if (!notice) { notice = element('div', { class: 'document-sync-notice' }); host?.append(notice) }
  notice.dataset.status = status
  notice.replaceChildren(element('span', { role: 'status' }, labels[status] || ''))
  if (status === 'changed') notice.append(actionButton('查看并处理', () => { void openDocumentSyncConflict() }, 'small'))
}

async function openDocumentSyncConflict() {
  const target = currentSyncTarget()
  if (!target || syncConflictLoading) return
  if (target.kind === 'note' && (state.notes.titleDirty || state.notes.renaming)) return showToast('标题修改尚未保存，请先复制保留；在标题中按 Escape 可恢复原标题，再处理文档新版本。', 'error')
  syncConflictLoading = true
  try {
    const snapshot = await readSyncSnapshot(target, AbortSignal.timeout(10000))
    if (currentSyncTarget()?.identity !== target.identity) return
    const local = target.kind === 'note' ? { title: state.notes.selectedNode.name, content: state.notes.draft }
      : { title: target.identity.title, content: target.identity.body }
    const remote = target.kind === 'note' ? { title: snapshot.node.name, content: snapshot.content }
      : { title: snapshot.entry.title, content: snapshot.entry.body }
    const [{ openSyncConflict }] = await Promise.all([resources.module('document-sync-ui'), loadChangeReview()])
    const stillCurrent = () => {
      if (currentSyncTarget()?.identity !== target.identity) throw new Error('当前文档已切换，请重新打开差异')
      if ((target.kind === 'note' ? state.notes.draft : target.identity.body) !== local.content
        || (target.kind === 'knowledge' && target.identity.title !== local.title)) throw new Error('本地草稿已有新修改，请关闭后重新查看差异')
    }
    openSyncConflict({ element, actionButton, openModal, openConfirm, renderDiff: renderNoteHistoryDiff, local, remote,
      allowTitle: target.kind === 'knowledge',
      canEdit: target.kind === 'note' || (snapshot.entry.documentState === 'open' && snapshot.entry.status === 'active' && !documentWorkspaceReadOnly(target.workspace)),
      apply: draft => { stillCurrent(); applySyncSnapshot(target, snapshot, draft) },
      useRemote: () => { stillCurrent(); applySyncSnapshot(target, snapshot) },
    })
  } catch (error) { showToast(friendlyError(error), 'error') }
  finally { syncConflictLoading = false }
}

const documentSync = createDocumentSync({
  current: currentSyncTarget,
  check: (target, signal) => api(target.kind === 'note' ? `notes/${encodeURIComponent(target.id)}` : `entries/${encodeURIComponent(target.id)}/revision`, { signal }),
  refresh: async (target, signal, valid) => {
    const snapshot = await readSyncSnapshot(target, signal)
    if (valid()) applySyncSnapshot(target, snapshot)
    else if (currentSyncTarget()?.identity === target.identity) {
      documentSyncState = { key: target.key, status: 'changed' }
      renderDocumentSyncNotice()
    }
  },
  notify: (target, status) => {
    if (status === 'current') {
      if (documentSyncState.key !== target.key || documentSyncState.status === 'synced') return
      status = ''
    }
    documentSyncState = { key: target.key, status }
    renderDocumentSyncNotice()
  },
})
const noteListSync = createDocumentSync({
  interval: 2000,
  current: () => state.view === 'notes' && !state.loading && (AUTH_MODE === 'same-origin' || state.token) ? {
    key: 'note-list', identity: noteListIdentity, version: noteListRevision, updatedAt: '',
    busy: () => noteDragging || !!state.notes.loadingNodeId || !!document.querySelector('[role="dialog"]') || [...notePages.values()].some(page => page.loading) || noteSearchPage.loading,
  } : null,
  check: (_target, signal) => api('notes/revision', {signal}),
  refresh: async (_target, signal, valid) => {
    const before = await api('notes/revision', {signal})
    if (await refreshNotesFromServer(signal, valid)) noteListRevision = before.version
  },
  notify: () => {},
})
document.addEventListener('dragstart', () => { noteDragging = true })
document.addEventListener('dragend', () => { noteDragging = false; noteListSync.wake() })
document.addEventListener('drop', () => { noteDragging = false })
document.addEventListener('visibilitychange', () => { if (document.hidden) noteListSync.pause(); else noteListSync.wake() })
window.addEventListener('focus', () => noteListSync.wake())
window.addEventListener('online', () => noteListSync.wake())
window.addEventListener('pagehide', () => noteListSync.pause())
window.addEventListener('pageshow', () => noteListSync.wake())

document.addEventListener('visibilitychange', () => { if (document.hidden) documentSync.pause(); else documentSync.wake() })
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshCandidateCount() })
window.addEventListener('focus', () => { void refreshCandidateCount() })
window.addEventListener('focus', () => documentSync.wake())
window.addEventListener('online', () => documentSync.wake())
window.addEventListener('pagehide', () => documentSync.pause())
window.addEventListener('pagehide', () => { candidateCountController?.abort(); candidateCountController = null })
window.addEventListener('pageshow', () => documentSync.wake())

window.addEventListener('beforeunload', event => {
  const editor = activeDocumentWorkspace()?.view.editor
  if (!editor?.dirty && !state.notes.dirty && !state.notes.titleDirty) return
  event.preventDefault()
  event.returnValue = ''
})

installDragRecovery()
void installHostThemeBridge().then(() => boot()).then(() => { documentSync.wake(); noteListSync.wake() })
