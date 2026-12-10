import { calendarPriorities, canonicalEvent, remotePriority } from './calendar/priority.js'
import { calendarPaths } from './calendar/routes.js'
import { capture, settings, fail } from './domain.js'
import { createCentral, pick, captureKeys, sharedKeys, sharedRevision } from './central.js'
import { Outbox } from './outbox.js'
import { destination, requestCentral } from './remote.js'

export class JournalService {
  constructor(store, worker, models, current = () => ({ backend: 'local' }), request = requestCentral, defaultProject = '') {
    this.store = store; this.worker = worker; this.current = current; this.request = request
    this.defaultProject = defaultProject
    this.central = createCentral(store, worker, models)
    this.outbox = new Outbox(store, current, request)
    worker.isEnabled = () => this.current().backend === 'local' && !this.current().paused
    store.icloud.active = () => !this.closed && this.current().backend === 'local' && !this.current().paused
    store.originId()
  }
  collect(session, turn) {
    if (session.header.origin === 'subagent') return
    this.store.observe(session.header.cwd)
    const connection = { ...this.current() }, record = capture(session, turn, this.store.config())
    if (!record) return
    if (connection.backend === 'remote') this.outbox.capture(record, connection)
    else this.store.insert({ ...record, sourceId: this.store.originId() })
  }
  async serveCentral(method, path, data, query) {
    if (this.current().paused) throw fail('知识库连接正在切换，请稍后重试', 409)
    if (this.current().backend !== 'local') throw fail('当前节点不是中央日报服务，请连接本地模式的中央知识库', 409)
    const value = await this.central(method, path, data, query)
    if (method === 'GET' && path === '/state') return { ...value, config: pick(value.config, sharedKeys), projects: [] }
    return value
  }
  async read(path, query, signal) {
    signal.throwIfAborted()
    if (!['/reports', '/report'].includes(path)) throw fail('不支持的日报读取操作', 400)
    const connection = { ...this.current() }
    if (connection.paused) throw fail('知识库连接正在切换，请稍后重试', 409)
    const key = value => JSON.stringify([value.backend,value.remoteUrl,value.remoteToken])
    const target = destination(connection)
    let value
    try {
      value = target
        ? await this.request(connection,'GET',path,undefined,query,signal)
        : await this.central('GET',path,{},query)
    } catch (error) { signal.throwIfAborted(); throw error }
    signal.throwIfAborted()
    const current = this.current()
    if (current.paused || key(current)!==key(connection)) throw fail('知识库连接已变化，请重新读取日报',409)
    return { ...value,source:target?'remote':'local' }
  }
  async calendar(method, path, data, query, signal) {
    signal.throwIfAborted()
    if (!calendarPaths.has(path) || !['GET', 'POST'].includes(method)) throw fail('日历操作无效')
    const connection = { ...this.current() }, key = value => JSON.stringify([value.backend, value.remoteUrl, value.remoteToken])
    if (connection.paused) throw fail('知识库连接正在切换，请稍后重试', 409)
    const target = destination(connection)
    const field = path === '/calendar-create' ? 'event' : path === '/calendar-update' ? 'patch' : null
    if (target && method === 'POST' && field && data[field]?.priority !== undefined) {
      const priority = data[field].priority
      if (priority === 'P0') {
        const info = await this.request(connection, 'GET', '/calendar-info', undefined, new URLSearchParams(), signal)
        signal.throwIfAborted()
        if (this.current().paused || key(this.current()) !== key(connection)) throw fail('知识库连接已变化，请重新读取日历', 409)
        if (!info.priorities?.includes('P0')) throw fail('远程工作日历尚不支持 P0，请先升级中央知识库', 400)
      }
      data = { ...data, [field]: { ...data[field], priority: remotePriority(priority) } }
    }
    let value
    try { value = target ? await this.request(connection, method, path, method === 'POST' ? data : undefined, query, signal) : await this.central(method, path, data, query, signal) }
    catch (e) {
      if (method === 'POST' && !/^\/calendar-(?:icloud-|groups-settings|report-settings|report-recheck|workdays-settings)/.test(path)) throw fail(`${e.message}。如果请求可能已发送，请在原连接用同一 requestId 和相同参数核对或重试，不要改用新编号。`, e.status || 502)
      signal.throwIfAborted(); throw e
    }
    const current = this.current()
    if (current.paused || key(current) !== key(connection)) throw fail(method === 'POST' ? '连接已变化，操作可能已在原目标完成；请恢复原连接并用同一 requestId 核对，不要在新连接重放' : '知识库连接已变化，请重新读取日历', 409)
    if (method === 'GET') signal.throwIfAborted()
    if (target) {
      if (value.event) value = { ...value, event: canonicalEvent(value.event) }
      if (path === '/calendar') value = { ...value, items: value.items.map(canonicalEvent) }
      if (path === '/calendar-changes') value = { ...value, changes: value.changes.map(change => ({ ...change, event: canonicalEvent(change.event) })) }
      if (path === '/calendar-info' && !value.priorities) value = { ...value, priorities: calendarPriorities.slice(1) }
    }
    // A confirmed write stays confirmed even if cancellation arrives after commit.
    return { ...value, source: target ? 'remote' : 'local' }
  }
  collectorState() {
    const target = destination(this.current())
    return { remote: !!target, sourceId: this.store.originId(), capture: pick(this.store.config(), captureKeys),
      projects: this.store.overview().projects, defaultProject: this.defaultProject,
      sync: target ? this.outbox.status(target) : null,
      localHistory: this.store.db.prepare('SELECT count(*) AS n FROM records').get().n,
      localReports: this.store.db.prepare('SELECT count(*) AS n FROM reports').get().n }
  }
  async browser(method, path, data = {}, query = new URLSearchParams()) {
    if (calendarPaths.has(path)) return this.calendar(method, path, data, query, new AbortController().signal)
    if (this.current().paused) throw fail('知识库连接正在切换，请稍后重试', 409)
    const connection = { ...this.current() }, target = destination(connection)
    if (method === 'GET' && path === '/collector-state') return this.collectorState()
    if (method === 'POST' && path === '/capture-settings') {
      this.store.configure({ ...this.store.config(), ...pick(data, captureKeys) })
      return this.collectorState()
    }
    if (method === 'POST' && path === '/retry-sync') { if (target) this.outbox.retry(target); return this.collectorState() }
    if (method === 'POST' && path === '/migrate') {
      if (!target || data.confirm !== true) throw fail('请确认迁移到当前中央知识库', 409)
      // Confirm capability before creating a potentially large migration queue.
      const permission = await this.request(connection, 'GET', '/state')
      if (!permission.canManage) throw fail('迁移历史日报需要中央管理员令牌；普通来源上传需要写入权限', 403)
      this.outbox.migrate(target)
      return this.collectorState()
    }
    // Browser cannot bypass migration confirmation via central ingestion routes.
    if (['/ingest', '/archive', '/identity'].includes(path)) throw fail('日报接口不存在', 404)
    if (!target) {
      if (method === 'POST' && path === '/settings') {
        if (data.sharedRevision !== undefined && data.sharedRevision !== sharedRevision(this.store.config())) throw fail('中央配置已更新，请重新打开采集设置后重试', 409)
        return this.store.configure(data)
      }
      const value = await this.central(method, path, data, query)
      if (path === '/state') return { ...value, remote: false, canManage: true, sourceId: this.store.originId(), defaultProject: this.defaultProject }
      return value
    }
    if (method === 'POST' && path === '/settings') {
      const next = settings(data), snapshot = await this.request(connection, 'GET', '/state')
      if (sharedKeys.some(key => next[key] !== snapshot.config[key])) await this.request(connection, 'POST', '/settings', { ...pick(next, sharedKeys), sharedRevision: data.sharedRevision })
      // Only local collection authorization is persisted here. Remote schedule never runs locally.
      this.store.configure({ ...this.store.config(), ...pick(next, captureKeys) })
      return next
    }
    const value = await this.request(connection, method, path, data, query)
    if (path === '/version') return { version: `${value.version}:local:${this.store.version()}` }
    if (path === '/state') return { ...value, remote: true, sourceId: this.store.originId(), config: { ...value.config, ...pick(this.store.config(), captureKeys) }, projects: this.store.overview().projects, defaultProject: this.defaultProject }
    return value
  }
  start() {
    this.worker.start(); this.outbox.start()
    this.icloudTimer = setInterval(() => { void this.store.icloud.begin() }, 15_000)
    this.icloudTimer.unref?.()
    void this.store.icloud.begin()
  }
  async close() { this.closed = true; clearInterval(this.icloudTimer); await this.store.icloud.close(); await this.outbox.close(); await this.worker.close() }
}
