import { createConnectionBlock } from "./wiki-workspace-connection.js"
import { createScanBlock } from "./wiki-workspace-scan.js"
import { createJobsBlock } from "./wiki-workspace-jobs.js"
import { createAdvancedBlock } from "./wiki-workspace-advanced.js"

/**
 * Wiki workspace for the management console.
 * Uses the shared layout, controls and dialog primitives; the operator never has to
 * paste a path, a Python executable or a model id by hand.
 *
 * The workspace only assembles the blocks and owns the shared state, the request wrapper and
 * the lifecycle; every block receives the same explicit context object.
 */
export function createWikiWorkspace({ api, element, actionButton, badge, interfaceIcon, openModal, bases }) {
  const root = element('section', { class: 'wiki-workspace' })
  const state = { kbId: '', configs: [], pages: [], page: undefined, standard: undefined, dirty: false, runningJobId: '', jobs: [], blocked: undefined }
  // The one live region of this view: every result and error sentence lands here.
  const status = element('p', { class: 'wiki-status', role: 'status', 'aria-live': 'polite' })
  // One size unit everywhere: ≥1GB keeps one decimal, ≥1MB is whole MB, everything else is KB.
  const formatBytes = bytes => {
    const value = Math.max(0, Number(bytes) || 0)
    if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`
    const mega = value / 1024 ** 2
    if (mega >= 1) return `${Math.round(mega)} MB`
    const kilo = Math.round(value / 1024)
    // A four-digit KB number is never shown: from 1000 KB the size reads as whole MB.
    if (kilo >= 1000) return `${Math.round(mega)} MB`
    return `${kilo} KB`
  }
  let busy = false
  let disposed = false, generation = 0
  const requestControllers = new Set()
  const call = async (path, options = {}) => {
    const token = generation, controller = new AbortController()
    requestControllers.add(controller)
    try {
      const value = await api(path, { ...options, signal: controller.signal })
      if (disposed || token !== generation) throw new Error('WIKI_VIEW_CHANGED')
      return value
    } finally { requestControllers.delete(controller) }
  }
  const url = suffix => `wiki/${encodeURIComponent(state.kbId)}/${suffix}`

  const context = {
    element, actionButton, badge, interfaceIcon, openModal, bases,
    root, status, state, url, call, run, formatBytes,
    // Live view of the selected library; blocks never copy it.
    get kbId() { return state.kbId },
    isDisposed: () => disposed,
    currentGeneration: () => generation,
    // Cross-block DOM the connection block toggles and the workspace fills during assembly.
    panels: {},
  }

  async function run(action) {
    if (busy || disposed) {
      // A second click while an operation is running must say why it did nothing.
      if (busy) status.textContent = '正在处理上一个操作，请稍候…'
      return
    }
    busy = true; context.baseSelect.disabled = true; root.setAttribute('aria-busy', 'true'); status.textContent = '处理中…'
    try { status.textContent = (await action()) ?? '已完成' }
    catch (error) { status.textContent = error.message }
    finally {
      busy = false; context.baseSelect.disabled = false; root.removeAttribute('aria-busy')
      // The guards are re-evaluated once the operation ends, so an ended run can never pin them.
      if (!disposed) context.canProcess?.()
    }
  }

  const connection = createConnectionBlock(context)
  context.baseSelect = connection.baseSelect
  context.connectionView = connection.connectionView
  context.renderConnection = connection.renderConnection
  context.refreshConfig = connection.refreshConfig
  context.panels.workspaceInput = connection.workspaceInput

  const jobs = createJobsBlock(context)
  context.jobs = jobs
  context.loadJobs = jobs.loadJobs
  context.jobFailure = jobs.jobFailure
  context.elsewhereInfo = jobs.elsewhereInfo

  const scan = createScanBlock(context)
  context.canProcess = scan.canProcess
  context.invalidateReview = scan.invalidateReview
  context.refreshElsewhere = scan.refreshElsewhere
  context.loadPython = scan.loadPython
  context.loadModels = scan.loadModels
  context.loadChanges = scan.loadChanges

  const advanced = createAdvancedBlock(context)
  context.advanced = advanced
  context.openResultPage = advanced.openResultPage
  context.loadPages = advanced.loadPages

  context.panels.settings = connection.settings
  context.panels.daily = scan.dailySection
  context.panels.changes = scan.changeSection

  async function reload() {
    if (!state.kbId) return '请先创建一个空知识库'
    const config = await context.refreshConfig()
    const connectionStatus = await call(url('connection'))
    if (config && connectionStatus.state === 'configured' && config.layout.workspaceRoot.split(/[\\/]/).pop()?.toLowerCase() === 'wiki') context.panels.workspaceInput.value = config.layout.workspaceRoot
    context.renderConnection(connectionStatus)
    if (!config) {
      jobs.jobList.replaceChildren(); advanced.rawList.replaceChildren()
      advanced.pageList.replaceChildren()
      await Promise.all([context.loadPython(), context.loadModels()])
      return '请选择目录并接入知识库'
    }
    await Promise.all([advanced.resetPages(), context.loadJobs(), advanced.resetRaw(), context.loadPython(), context.loadModels(), context.loadChanges({ quiet: true })])
  }
  context.reload = reload

  connection.baseSelect.addEventListener('change', () => {
    const next = connection.baseSelect.value
    if (busy || (state.dirty && !window.confirm('放弃未保存的内容并切换知识库？'))) {
      connection.baseSelect.value = state.kbId
      return
    }
    generation++; jobs.stopPolling()
    for (const controller of requestControllers) controller.abort()
    state.kbId = next
    state.page = undefined; state.standard = undefined; state.dirty = false; state.pages = []
    advanced.clearEditorBinding()
    // A preview belongs to one library: switching clears it before the next library can reuse it.
    scan.invalidateReview({ nextState: 'idle' })
    scan.resetConsent()
    void run(reload)
  })

  // The drawer holds the page list, the raw viewer, the editor and the diagnostics, so the
  // everyday ingest flow keeps one entry point instead of a stack of always-open panels.
  let drawerOpen = false
  const drawerToggle = actionButton('页面与诊断', () => setDrawer(!drawerOpen), 'ghost small', { 'aria-expanded': 'false', 'aria-controls': 'wiki-drawer' })
  const drawer = element('aside', { id: 'wiki-drawer', class: 'wiki-drawer', hidden: true, 'aria-label': '页面与诊断' },
    element('div', { class: 'wiki-drawer-head' },
      element('strong', { class: 'wiki-drawer-title' }, '页面与诊断'),
      actionButton('关闭', () => setDrawer(false), 'ghost small')),
    advanced.details)

  function setDrawer(open) {
    drawerOpen = open
    drawer.hidden = !open
    drawerToggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    if (open) advanced.details.open = true
  }
  drawer.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drawerOpen) { setDrawer(false); drawerToggle.focus?.() }
  })

  const head = element('header', { class: 'wiki-head' },
    element('h1', { class: 'wiki-title' }, 'Wiki 知识库'),
    element('div', { class: 'wiki-head-base' }, connection.baseSelect),
    element('div', { class: 'wiki-head-actions' }, drawerToggle))

  root.append(
    head,
    connection.section,
    // The running bar hangs off the root right under the status band, so hiding a section
    // can never take it (and its stop control) away while a request or a batch is running.
    jobs.runBar,
    connection.settings,
    scan.changeSection,
    scan.dailySection,
    drawer,
    status)

  if (bases.length) { state.kbId = bases[0].id; connection.baseSelect.value = state.kbId }
  else status.textContent = '还没有知识库，请先在「知识库与挂载」中创建一个空知识库。'
  void run(reload)
  return { root, dispose() { disposed = true; generation++; scan.invalidateReview({ nextState: 'idle', silent: true }); jobs.stopPolling(); for (const controller of requestControllers) controller.abort() } }
}
