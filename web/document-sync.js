/** One bounded metadata poll for the active document; no full-library reloads. */
export function createDocumentSync({ current, check, refresh, notify, visible = () => !document.hidden, interval = 5000 }) {
  let timer, controller, stopped = false, pending = false, failures = 0
  const same = target => {
    const active = current()
    return active && active.identity === target.identity && active.version === target.version && active.key === target.key
  }
  async function tick() {
    clearTimeout(timer)
    if (stopped) return
    // A writeback can finish while an older revision or body is still in flight.
    if (controller) { pending = true; return }
    const target = visible() ? current() : null
    if (!target) return schedule()
    const request = new AbortController()
    controller = request
    const timeout = setTimeout(() => request.abort(), 10000)
    try {
      const remote = await check(target, request.signal)
      if (stopped || request.signal.aborted || !visible() || !same(target)) return
      if (remote.version !== target.version || remote.updatedAt !== target.updatedAt) {
        if (current().busy()) notify(target, 'changed')
        else await refresh(target, request.signal, () => !stopped && !request.signal.aborted && visible() && same(target) && !current().busy())
      } else notify(target, 'current')
      failures = 0
    } catch (error) {
      if (!stopped && visible() && same(target)) {
        failures++
        notify(target, error?.status === 404 ? 'missing' : 'offline', error)
      }
    } finally {
      clearTimeout(timeout)
      controller = null
      if (pending) { pending = false; void tick() }
      else schedule()
    }
  }
  function schedule() {
    clearTimeout(timer)
    if (!stopped && visible()) timer = setTimeout(tick, Math.min(30000, interval * 2 ** Math.min(failures, 3)))
  }
  return {
    schedule,
    wake() { if (!stopped) void tick() },
    pause() { pending = false; clearTimeout(timer); controller?.abort() },
    stop() { stopped = true; clearTimeout(timer); controller?.abort() },
  }
}
