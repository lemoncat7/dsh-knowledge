/** One cancellable request stream per visible turn; stale GETs cannot undo retries. */
export class WritebackStatusClient {
    url;
    change;
    fetcher;
    request;
    timer;
    disposed = false;
    visible = true;
    retrying = false;
    failures = 0;
    value;
    readError;
    missing = false;
    invalidated = false;
    // Browser fetch checks its Window receiver. Never store it as an unbound
    // instance method: this.fetcher() would supply the client as its receiver.
    constructor(url, change, fetcher = (...args) => globalThis.fetch(...args)) {
        this.url = url;
        this.change = change;
        this.fetcher = fetcher;
    }
    setVisible(visible) {
        this.visible = visible;
        if (visible)
            this.refresh();
        else {
            clearTimeout(this.timer);
            if (!this.retrying)
                this.request?.abort();
        }
    }
    refresh() {
        if (this.disposed || !this.visible || this.retrying || this.request && !this.request.signal.aborted)
            return;
        void this.load(false);
    }
    invalidate() {
        if (this.disposed || !this.visible)
            return;
        if (this.retrying || this.request && !this.request.signal.aborted)
            this.invalidated = true;
        else
            this.refresh();
    }
    retry() {
        if (this.disposed || this.retrying || (!this.value?.retryable && !this.value?.buffered))
            return;
        this.retrying = true;
        this.request?.abort();
        this.change(this.value, true);
        void this.load(true);
    }
    async load(retry) {
        clearTimeout(this.timer);
        const controller = new AbortController();
        this.request = controller;
        const timeout = setTimeout(() => controller.abort(new Error('状态请求超时')), 15_000);
        let delay = 15_000;
        try {
            const response = await this.fetcher(this.url, {
                method: retry ? 'POST' : 'GET', signal: controller.signal,
                headers: { accept: 'application/json', 'x-dsh-knowledge-client': 'conversation-web' },
            });
            const body = await response.json();
            if (this.request !== controller || this.disposed || controller.signal.aborted)
                return;
            // Accept the legacy 404 sentinel during rolling upgrades, but never
            // interpret other HTTP failures (or retry failures) as an empty record.
            const absent = !retry && String(body.status) === 'missing' && (response.ok || response.status === 404);
            if (!response.ok && !absent)
                throw new Error(body.error ?? `状态请求失败（HTTP ${response.status}）`);
            if (!absent && !body.summary)
                throw new Error('无效的回写状态响应');
            if (!absent) {
                this.readError = undefined;
                this.missing = false;
                this.value = body;
                this.failures = 0;
                delay = body.status === 'completed' || body.status === 'cancelled' ? 0 : body.status === 'failed' ? 15_000 : 1_500;
            }
            else {
                // A definitive missing response must invalidate a previously displayed state.
                // Initial absence is normal before turn-stopping has persisted the snapshot.
                if (this.value || this.missing) {
                    this.missing = true;
                    this.value = undefined;
                    this.readError = '当前客户端找不到这轮回写记录；旧等待状态已失效，请在回写任务中核对。';
                }
                else
                    this.readError = undefined;
                delay = ++this.failures <= 3 ? 1_500 : 60_000;
            }
        }
        catch (error) {
            if (this.request !== controller || this.disposed)
                return;
            // Visibility cancellation is not a transport failure. Timeout aborts still
            // report errors while visible, and an explicit retry retains its feedback.
            if (controller.signal.aborted && !this.visible && !retry)
                return;
            delay = Math.min(60_000, 2_000 * 2 ** Math.min(5, this.failures++));
            if (retry && this.value)
                this.value = { ...this.value, error: error instanceof Error ? error.message : String(error) };
            else if (this.visible)
                this.readError = '暂时无法读取回写状态，正在自动重试；这不代表回写失败。';
        }
        finally {
            clearTimeout(timeout);
            if (this.request === controller && !this.disposed) {
                this.request = undefined;
                if (retry)
                    this.retrying = false;
                this.change(this.value, this.retrying, this.readError);
                if (this.invalidated && this.visible) {
                    this.invalidated = false;
                    this.refresh();
                }
                else if (delay && this.visible)
                    this.timer = setTimeout(() => this.refresh(), delay);
            }
        }
    }
    dispose() {
        this.disposed = true;
        clearTimeout(this.timer);
        this.request?.abort();
    }
}
//# sourceMappingURL=status-client.js.map