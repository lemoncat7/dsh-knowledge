window.__ModuleLoader__.load({ id: "@lemoncat7/dsh-knowledge", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply3,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);

// src/wiki/mention-source.ts
var path = "/knowledge-control/v1/activity/wiki-mentions";
function parse(raw) {
  try {
    if (!raw || raw.length > 4096) return;
    const v2 = JSON.parse(raw);
    if (typeof v2.id === "string" && typeof v2.title === "string" && typeof v2.sessionId === "string" && typeof v2.sourceKey === "string") return v2;
  } catch {
  }
  return void 0;
}
function createWikiMentionSource(request2 = fetch) {
  async function read(url, signal) {
    const r = await request2(url, { signal, headers: { "x-dsh-knowledge-client": "conversation-web" } });
    const b = await r.json();
    if (!r.ok) throw new Error(String(b.error ?? "Wiki \u5F15\u7528\u4E0D\u53EF\u7528"));
    return b;
  }
  return {
    trigger: "@",
    name: "knowledge-wiki",
    order: 21,
    showGroupTitle: true,
    async candidates(session, { query, quoted, drilled, signal }) {
      if (quoted || drilled || query.length > 255) return [];
      const b = await read(`${path}?${new URLSearchParams({ sessionId: session.sessionId, q: query })}`, signal);
      if (!Array.isArray(b.items) || typeof b.sourceKey !== "string") throw new Error("WIKI_MENTION_INVALID");
      return b.items.map((item) => {
        const p = item;
        return { name: p.title, icon: "file", section: "Wiki \u77E5\u8BC6\u9875", description: p.base, value: JSON.stringify({ id: p.id, title: p.title, sessionId: session.sessionId, sourceKey: b.sourceKey }) };
      });
    },
    onPick({ candidate, session, action }) {
      const p = parse(candidate.value);
      if (action !== "pick" || !p || p.sessionId !== session.sessionId) return;
      return { insert: { source: "knowledge-wiki", ref: candidate.value, label: p.title, appearance: "file", clipboardText: p.title } };
    },
    codec: { clipboardText(ref) {
      const p = parse(ref);
      if (!p) throw new Error("WIKI_REFERENCE_INVALID");
      return p.title;
    }, async serialize(ref, signal) {
      const p = parse(ref);
      if (!p) throw new Error("WIKI_REFERENCE_INVALID");
      const b = await read(`${path}/${encodeURIComponent(p.id)}?${new URLSearchParams({ sessionId: p.sessionId, sourceKey: p.sourceKey })}`, signal);
      if (typeof b.text !== "string") throw new Error("WIKI_REFERENCE_INVALID");
      return b.text;
    } }
  };
}

// src/client.tsx
var import_react10 = require("react");

// src/calendar-reminders.tsx
var import_react = require("react");

// src/calendar-ack-id.ts
var counter = 0;
function nextAckRequestId() {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (typeof uuid === "string" && uuid.length > 0) return uuid;
  } catch {
  }
  counter = (counter + 1) % 65535;
  const entropy = Math.random().toString(36).slice(2, 8);
  return `${Date.now().toString(36)}-${counter.toString(36)}-${entropy}`;
}

// src/calendar-reminders.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var endpoint = "/worklog-control/v1/calendar-";
function CalendarReminders({ openCalendar }) {
  const [value, setValue] = (0, import_react.useState)(), [open, setOpen] = (0, import_react.useState)(false), [error, setError] = (0, import_react.useState)("");
  const [pending, setPending] = (0, import_react.useState)(), [refresh, setRefresh] = (0, import_react.useState)(0);
  const popover = (0, import_react.useRef)(null), locked = (0, import_react.useRef)(false), ids = (0, import_react.useRef)(/* @__PURE__ */ new Map());
  const seenMemory = (0, import_react.useRef)(/* @__PURE__ */ new Set());
  (0, import_react.useEffect)(() => {
    const controller = new AbortController();
    let timer, reading = false;
    async function load() {
      if (document.hidden || reading || controller.signal.aborted) return;
      clearTimeout(timer);
      reading = true;
      let delay = 6e4;
      try {
        const response = await fetch(endpoint + "reminders", { credentials: "same-origin", signal: controller.signal, headers: { "x-dsh-worklog-client": "workspace" } });
        if (!response.ok) throw Error("\u5230\u671F\u63D0\u9192\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6");
        const next = await response.json();
        if (controller.signal.aborted) return;
        setValue(next);
        setError("");
        const key = "@lemoncat7/calendar-reminders/seen/" + next.calendarId;
        let seen = [];
        try {
          seen = JSON.parse(localStorage.getItem(key) ?? "[]");
          if (!Array.isArray(seen)) seen = [];
        } catch {
        }
        const incoming = next.items.map((item) => item.id + ":" + item.remindAt);
        if (incoming.some((id) => !seen.includes(id) && !seenMemory.current.has(key + ":" + id))) {
          setOpen(true);
          for (const id of incoming) seenMemory.current.add(key + ":" + id);
          try {
            localStorage.setItem(key, JSON.stringify([.../* @__PURE__ */ new Set([...seen, ...incoming])].slice(-500)));
          } catch {
          }
        }
        if (next.nextAt) delay = Math.max(1e3, Math.min(delay, next.nextAt - Date.now()));
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "\u5230\u671F\u63D0\u9192\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6");
      } finally {
        reading = false;
        if (!controller.signal.aborted) timer = setTimeout(() => {
          void load();
        }, delay);
      }
    }
    const visible = () => {
      clearTimeout(timer);
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", visible);
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);
  (0, import_react.useEffect)(() => {
    const element = popover.current;
    if (!element || !open) return;
    if (typeof element.showPopover === "function") {
      element.setAttribute("popover", "manual");
      element.showPopover();
    }
  }, [open]);
  async function acknowledge(item) {
    if (locked.current || !value) return;
    locked.current = true;
    setPending(item.id);
    setError("");
    const signature = value.calendarId + ":" + item.id + ":" + item.remindAt;
    try {
      if (!ids.current.has(signature)) ids.current.set(signature, nextAckRequestId());
      const response = await fetch(endpoint + "reminder-ack", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-dsh-worklog-client": "workspace" },
        body: JSON.stringify({ calendarId: value.calendarId, id: item.id, remindAt: item.remindAt, requestId: ids.current.get(signature) })
      });
      if (!response.ok) {
        const result = await response.json();
        throw Error(result.error ?? "\u63D0\u9192\u786E\u8BA4\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      }
      ids.current.delete(signature);
      setValue((current) => current && { ...current, items: current.items.filter((row) => row.id !== item.id || row.remindAt !== item.remindAt), total: Math.max(0, current.total - 1) });
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "\u63D0\u9192\u786E\u8BA4\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
    } finally {
      locked.current = false;
      setPending(void 0);
    }
  }
  const count = value?.total ?? 0;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "dsh-knowledge-trigger dsh-calendar-reminder-trigger", "aria-label": `\u5230\u671F\u63D0\u9192${count ? "\uFF0C" + count + " \u9879" : ""}`, "aria-expanded": open, title: error || "\u5230\u671F\u63D0\u9192", onClick: () => setOpen((current) => !current), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.5 6a4.5 4.5 0 0 1 9 0v3l1 2v.5h-11V11l1-2V6Z" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.5 13a1.5 1.5 0 0 0 3 0" })
      ] }),
      count > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: count > 99 ? "99+" : count })
    ] }),
    open && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { ref: popover, className: "dsh-calendar-reminders", role: "region", "aria-label": "\u5230\u671F\u63D0\u9192", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
          "\u5230\u671F\u63D0\u9192",
          count > 0 ? " \xB7 " + count : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", "aria-label": "\u6536\u8D77\u5230\u671F\u63D0\u9192", onClick: () => setOpen(false), children: "\u6536\u8D77" })
      ] }),
      error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { role: "alert", children: [
        error,
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: () => setRefresh((n) => n + 1), children: "\u91CD\u8BD5" })
      ] }),
      !count && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6CA1\u6709\u5F85\u5904\u7406\u7684\u5230\u671F\u63D0\u9192\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-calendar-reminder-list", children: value?.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "dsh-calendar-reminder-open", onClick: () => {
          openCalendar(item.day);
          setOpen(false);
        }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: item.title }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: new Intl.DateTimeFormat("zh-CN", { timeZone: value.timeZone, dateStyle: "short", timeStyle: "short" }).format(item.remindAt) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", disabled: pending !== void 0, onClick: () => {
          void acknowledge(item);
        }, children: pending === item.id ? "\u4FDD\u5B58\u4E2D\u2026" : "\u77E5\u9053\u4E86" })
      ] }, item.id + ":" + item.remindAt)) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsh-calendar-reminder-help", children: "\u77E5\u6653\u540E\u4ECE\u8FD9\u91CC\u79FB\u9664\uFF0C\u65E5\u5386\u6761\u76EE\u548C iCloud \u63D0\u9192\u4FDD\u6301\u4E0D\u53D8\u3002" })
    ] })
  ] });
}

// src/connection-client.ts
var CONNECTION_CONTROL_PATH = "/knowledge-control/v1/connection";
var ConnectionRequestError = class extends Error {
  constructor(message3, status = 0) {
    super(message3);
    this.status = status;
  }
};
function isConnectionView(value) {
  if (value === null || typeof value !== "object") return false;
  const item = value;
  return (item.backend === "local" || item.backend === "remote") && Number.isInteger(item.remoteTimeoutMs) && typeof item.tokenConfigured === "boolean" && typeof item.canSwitchRemote === "boolean" && typeof item.writable === "boolean" && typeof item.managementAvailable === "boolean" && (!item.managementAvailable || typeof item.managementPath === "string" && item.managementPath.startsWith("/") && !item.managementPath.startsWith("//"));
}
function abortReason(signal) {
  return signal.reason ?? new DOMException("Aborted", "AbortError");
}
function observe(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortReason(signal));
  return new Promise((resolve, reject) => {
    const abort = () => {
      cleanup();
      reject(abortReason(signal));
    };
    const cleanup = () => {
      signal.removeEventListener("abort", abort);
    };
    signal.addEventListener("abort", abort, { once: true });
    promise.then((value) => {
      cleanup();
      resolve(value);
    }, (error) => {
      cleanup();
      reject(error);
    });
  });
}
function createConnectionClient(options = {}) {
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
  const now = options.now ?? Date.now;
  let cached;
  let revision = 0;
  let inflight;
  const writes = /* @__PURE__ */ new Set();
  async function transport(method, body, signal) {
    const response = await fetcher(CONNECTION_CONTROL_PATH, {
      method,
      cache: "no-store",
      headers: { accept: "application/json", ...body === void 0 ? {} : { "content-type": "application/json" } },
      ...body === void 0 ? {} : { body: JSON.stringify(body) },
      ...signal === void 0 ? {} : { signal }
    });
    const payload = await response.json().catch(() => void 0);
    if (signal?.aborted) throw abortReason(signal);
    if (!response.ok) {
      const message3 = payload !== null && typeof payload === "object" && typeof payload.error === "string" ? payload.error : `\u8FDE\u63A5\u63A5\u53E3\u8FD4\u56DE HTTP ${response.status}`;
      throw new ConnectionRequestError(message3, response.status);
    }
    if (!isConnectionView(payload)) throw new ConnectionRequestError("\u63D2\u4EF6\u8FDE\u63A5\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
    return payload;
  }
  async function read(signal) {
    if (signal?.aborted) throw abortReason(signal);
    if (writes.size) {
      await observe(Promise.allSettled([...writes]), signal);
      return read(signal);
    }
    if (!inflight) {
      const controller = new AbortController();
      const version = revision;
      const timer = setTimeout(() => controller.abort(new ConnectionRequestError("\u786E\u8BA4\u77E5\u8BC6\u5E93\u8FDE\u63A5\u8D85\u65F6\uFF0C\u8BF7\u91CD\u8BD5\u3002")), options.readTimeoutMs ?? 3e4);
      const promise = observe(transport("GET", void 0, controller.signal), controller.signal).then((value) => {
        if (!controller.signal.aborted && revision === version) cached = { value, at: now() };
        return value;
      }).catch((error) => {
        if (revision === version && error instanceof ConnectionRequestError && [401, 403, 404].includes(error.status)) cached = void 0;
        throw error;
      }).finally(() => {
        clearTimeout(timer);
        if (inflight?.promise === promise) inflight = void 0;
      });
      inflight = { promise, controller, consumers: 0, revision: version };
    }
    const request2 = inflight;
    request2.consumers++;
    try {
      const value = await observe(request2.promise, signal);
      return request2.revision === revision ? value : await read(signal);
    } catch (error) {
      if (!signal?.aborted && request2.revision !== revision) return await read(signal);
      throw error;
    } finally {
      request2.consumers--;
      if (request2.consumers === 0) {
        request2.controller.abort();
        if (inflight === request2) inflight = void 0;
      }
    }
  }
  async function write(body, signal) {
    if (signal?.aborted) throw abortReason(signal);
    const previousRead = inflight;
    revision++;
    cached = void 0;
    inflight = void 0;
    const promise = transport("PUT", body, signal);
    writes.add(promise);
    previousRead?.controller.abort();
    try {
      return await promise;
    } finally {
      writes.delete(promise);
      revision++;
      cached = void 0;
      inflight = void 0;
    }
  }
  return {
    // Only speeds up the first paint. Each mount still revalidates against the server.
    peek: () => cached && now() - cached.at < 3e4 ? cached.value : void 0,
    request: (method, body, signal) => method === "GET" ? read(signal) : write(body, signal)
  };
}

// src/writeback/status-client.ts
var WritebackStatusClient = class {
  // Browser fetch checks its Window receiver. Never store it as an unbound
  // instance method: this.fetcher() would supply the client as its receiver.
  constructor(url, change, fetcher = (...args) => globalThis.fetch(...args)) {
    this.url = url;
    this.change = change;
    this.fetcher = fetcher;
  }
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
  setVisible(visible) {
    this.visible = visible;
    if (visible) this.refresh();
    else {
      clearTimeout(this.timer);
      if (!this.retrying) this.request?.abort();
    }
  }
  refresh() {
    if (this.disposed || !this.visible || this.retrying || this.request && !this.request.signal.aborted) return;
    void this.load(false);
  }
  invalidate() {
    if (this.disposed || !this.visible) return;
    if (this.retrying || this.request && !this.request.signal.aborted) this.invalidated = true;
    else this.refresh();
  }
  retry() {
    if (this.disposed || this.retrying || !this.value?.retryable && !this.value?.buffered) return;
    this.retrying = true;
    this.request?.abort();
    this.change(this.value, true);
    void this.load(true);
  }
  async load(retry) {
    clearTimeout(this.timer);
    const controller = new AbortController();
    this.request = controller;
    const timeout = setTimeout(() => controller.abort(new Error("\u72B6\u6001\u8BF7\u6C42\u8D85\u65F6")), 15e3);
    let delay = 15e3;
    try {
      const response = await this.fetcher(this.url, {
        method: retry ? "POST" : "GET",
        signal: controller.signal,
        headers: { accept: "application/json", "x-dsh-knowledge-client": "conversation-web" }
      });
      const body = await response.json();
      if (this.request !== controller || this.disposed || controller.signal.aborted) return;
      const absent = !retry && String(body.status) === "missing" && (response.ok || response.status === 404);
      if (!response.ok && !absent) throw new Error(body.error ?? `\u72B6\u6001\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${response.status}\uFF09`);
      if (!absent && !body.summary) throw new Error("\u65E0\u6548\u7684\u56DE\u5199\u72B6\u6001\u54CD\u5E94");
      if (!absent) {
        this.readError = void 0;
        this.missing = false;
        this.value = body;
        this.failures = 0;
        delay = body.status === "completed" || body.status === "cancelled" ? 0 : body.status === "failed" ? 15e3 : 1500;
      } else {
        if (this.value || this.missing) {
          this.missing = true;
          this.value = void 0;
          this.readError = "\u5F53\u524D\u5BA2\u6237\u7AEF\u627E\u4E0D\u5230\u8FD9\u8F6E\u56DE\u5199\u8BB0\u5F55\uFF1B\u65E7\u7B49\u5F85\u72B6\u6001\u5DF2\u5931\u6548\uFF0C\u8BF7\u5728\u56DE\u5199\u4EFB\u52A1\u4E2D\u6838\u5BF9\u3002";
        } else this.readError = void 0;
        delay = ++this.failures <= 3 ? 1500 : 6e4;
      }
    } catch (error) {
      if (this.request !== controller || this.disposed) return;
      if (controller.signal.aborted && !this.visible && !retry) return;
      delay = Math.min(6e4, 2e3 * 2 ** Math.min(5, this.failures++));
      if (retry && this.value) this.value = { ...this.value, error: error instanceof Error ? error.message : String(error) };
      else if (this.visible) this.readError = "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u56DE\u5199\u72B6\u6001\uFF0C\u6B63\u5728\u81EA\u52A8\u91CD\u8BD5\uFF1B\u8FD9\u4E0D\u4EE3\u8868\u56DE\u5199\u5931\u8D25\u3002";
    } finally {
      clearTimeout(timeout);
      if (this.request === controller && !this.disposed) {
        this.request = void 0;
        if (retry) this.retrying = false;
        this.change(this.value, this.retrying, this.readError);
        if (this.invalidated && this.visible) {
          this.invalidated = false;
          this.refresh();
        } else if (delay && this.visible) this.timer = setTimeout(() => this.refresh(), delay);
      }
    }
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.request?.abort();
  }
};

// src/notes/domain.ts
var NOTE_ID_PATTERN = /^note_[a-f0-9]{32}$/;
function isNoteId(value) {
  return NOTE_ID_PATTERN.test(value);
}
function noteReferenceMarkdown(node) {
  return `@[${escapeMarkdownLabel(node.name)}](note://${node.id})`;
}
function escapeMarkdownLabel(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("[", "\\[").replaceAll("]", "\\]");
}

// src/note-mention-source.ts
var NOTE_MENTION_SOURCE = "knowledge-notes";
var PATH = "/knowledge-control/v1/activity/note-mentions";
function createNoteMentionSource(openNote, request2 = fetch) {
  async function read(path2, signal) {
    const response = await request2(path2, {
      signal,
      headers: { accept: "application/json", "x-dsh-knowledge-client": "conversation-web" }
    });
    const body = await response.json();
    if (!response.ok) throw new Error(isObject(body) && typeof body.error === "string" ? body.error : `\u7B14\u8BB0\u5F15\u7528\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${response.status}\uFF09`);
    signal.throwIfAborted();
    return body;
  }
  return {
    trigger: "@",
    name: NOTE_MENTION_SOURCE,
    order: 20,
    showGroupTitle: false,
    async candidates(session, { query, quoted, drilled, signal }) {
      if (quoted || drilled || query.length > 255) return [];
      await pause(120, signal);
      const params = new URLSearchParams({ sessionId: session.sessionId, q: query.trim() });
      const body = await read(`${PATH}?${params}`, signal);
      if (!isObject(body) || typeof body.sourceKey !== "string" || !Array.isArray(body.items)) throw new Error("\u7B14\u8BB0\u641C\u7D22\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
      const sourceKey = body.sourceKey;
      return body.items.slice(0, 20).map((item) => {
        if (!isObject(item) || typeof item.id !== "string" || !isNoteId(item.id) || typeof item.name !== "string" || typeof item.parent !== "string") throw new Error("\u7B14\u8BB0\u641C\u7D22\u8FD4\u56DE\u4E86\u65E0\u6548\u6587\u6863\u3002");
        return {
          name: item.name,
          icon: "file",
          section: "\u7B14\u8BB0\u4E0E\u6587\u672C\u6587\u4EF6",
          description: item.parent,
          value: JSON.stringify({ id: item.id, name: item.name, sessionId: session.sessionId, sourceKey })
        };
      });
    },
    onPick({ candidate, session, action }) {
      if (action !== "pick") return void 0;
      const note = parseReference(candidate.value);
      if (!note || note.sessionId !== session.sessionId) return void 0;
      return { insert: {
        source: NOTE_MENTION_SOURCE,
        ref: candidate.value,
        label: note.name,
        appearance: "file",
        clipboardText: noteReferenceMarkdown(note)
      } };
    },
    openReference(session, { ref }) {
      const note = parseReference(ref);
      if (!note || note.sessionId !== session.sessionId) return false;
      openNote(note.id);
      return true;
    },
    codec: {
      clipboardText(ref) {
        const note = parseReference(ref);
        if (!note) throw new Error("\u7B14\u8BB0\u5F15\u7528\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
        return noteReferenceMarkdown(note);
      },
      async serialize(ref, signal) {
        const note = parseReference(ref);
        if (!note) throw new Error("\u7B14\u8BB0\u5F15\u7528\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
        const params = new URLSearchParams({ sessionId: note.sessionId, sourceKey: note.sourceKey });
        const body = await read(`${PATH}/${encodeURIComponent(note.id)}?${params}`, signal);
        if (!isObject(body) || typeof body.text !== "string") throw new Error("\u7B14\u8BB0\u5F15\u7528\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
        return body.text;
      }
    }
  };
}
function parseReference(raw) {
  if (!raw || raw.length > 4096) return void 0;
  try {
    const value = JSON.parse(raw);
    if (isObject(value) && typeof value.id === "string" && isNoteId(value.id) && typeof value.name === "string" && value.name.length <= 255 && typeof value.sessionId === "string" && value.sessionId.length > 0 && typeof value.sourceKey === "string" && /^[a-f0-9]{64}$/.test(value.sourceKey)) return value;
  } catch {
  }
  return void 0;
}
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function pause(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

// src/writeback/status-visibility.ts
function observeWritebackVisibility(element, status, subscribe) {
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  let inView = typeof win.IntersectionObserver === "undefined";
  let unsubscribe;
  const refresh = () => {
    const visible = inView && !doc.hidden;
    status.setVisible(visible);
    if (visible) unsubscribe ??= subscribe();
    else {
      unsubscribe?.();
      unsubscribe = void 0;
    }
  };
  const observer = typeof win.IntersectionObserver === "undefined" ? void 0 : new win.IntersectionObserver((entries2) => {
    inView = entries2[0]?.isIntersecting ?? false;
    refresh();
  }, { rootMargin: "100px" });
  refresh();
  observer?.observe(element);
  doc.addEventListener("visibilitychange", refresh);
  win.addEventListener("focus", refresh);
  win.addEventListener("online", refresh);
  return () => {
    observer?.disconnect();
    doc.removeEventListener("visibilitychange", refresh);
    win.removeEventListener("focus", refresh);
    win.removeEventListener("online", refresh);
    status.setVisible(false);
    unsubscribe?.();
  };
}

// web/writeback-live.js
var groups = /* @__PURE__ */ new Map();
function subscribeWritebackChanges(client, listener) {
  let group = groups.get(client);
  if (!group) {
    let emit2 = function() {
      for (const fn of listeners) fn();
    }, resume2 = function() {
      clearTimeout(timer);
      request2?.abort();
      request2 = void 0;
      if (!document.hidden && !stopped) {
        emit2();
        void poll();
      }
    };
    var emit = emit2, resume = resume2;
    const listeners = /* @__PURE__ */ new Set();
    let stopped = false, request2, timer, revision = "", failures = 0;
    async function poll() {
      if (stopped || document.hidden) return;
      const controller = new AbortController();
      request2 = controller;
      try {
        const response = await fetch(`/knowledge-control/v1/writeback-changes?since=${encodeURIComponent(revision)}`, {
          credentials: "same-origin",
          cache: "no-store",
          headers: { "x-dsh-knowledge-client": client },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25e3)])
        });
        if (!response.ok) throw new Error("notification transport unavailable");
        const data = await response.json();
        if (typeof data.revision !== "string") throw new Error("invalid revision");
        if (stopped || controller.signal.aborted) return;
        const changed = revision !== data.revision || failures > 0;
        revision = data.revision;
        failures = 0;
        if (changed) emit2();
      } catch {
        if (!controller.signal.aborted) failures++;
      } finally {
        if (request2 === controller) {
          request2 = void 0;
          if (!stopped && !document.hidden) timer = setTimeout(poll, failures ? Math.min(3e4, 1e3 * 2 ** Math.min(failures, 5)) : 0);
        }
      }
    }
    document.addEventListener("visibilitychange", resume2);
    window.addEventListener("online", resume2);
    group = { listeners, close() {
      stopped = true;
      clearTimeout(timer);
      request2?.abort();
      document.removeEventListener("visibilitychange", resume2);
      window.removeEventListener("online", resume2);
    } };
    groups.set(client, group);
    timer = setTimeout(poll, 0);
  }
  group.listeners.add(listener);
  return () => {
    group.listeners.delete(listener);
    if (!group.listeners.size) {
      group.close();
      groups.delete(client);
    }
  };
}

// src/workspace-ownership.ts
var WORKSPACE_ACTIVATE_EVENT = "@lemoncat7/dsh-plugin-ui/workspace-activate";
function activatePluginWorkspace(pluginId) {
  window.dispatchEvent(new CustomEvent(WORKSPACE_ACTIVATE_EVENT, {
    detail: { pluginId }
  }));
}
function observePluginWorkspace(pluginId, close) {
  const onActivate = (event) => {
    const detail = event.detail;
    if (detail?.pluginId !== pluginId) close();
  };
  window.addEventListener(WORKSPACE_ACTIVATE_EVENT, onActivate);
  return () => window.removeEventListener(WORKSPACE_ACTIVATE_EVENT, onActivate);
}

// src/client.tsx
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/design-tokens.ts
var KNOWLEDGE_PALETTE = {
  light: {
    "--bg": "#ebebeb",
    "--surface": "#f4f4f4",
    "--surface-raised": "#fafafa",
    "--surface-soft": "#eeeeef",
    "--surface-hover": "rgb(118 118 128 / 9%)",
    "--dialog-surface": "#f4f4f4",
    "--menu-surface": "rgb(232 234 236 / 98%)",
    "--menu-surface-solid": "#e8eaec",
    "--document-surface": "rgb(255 255 255 / 12%)",
    "--document-backdrop-filter": "blur(24px)",
    "--selection-background": "#b8c8d6",
    "--selection-text": "#17212b",
    "--activity-surface": "rgba(255, 255, 255, 0.14)",
    "--text": "#1d1d1f",
    "--text-secondary": "#515154",
    "--text-tertiary": "#6e6e73",
    "--border": "rgb(60 60 67 / 14%)",
    "--border-strong": "rgb(60 60 67 / 24%)",
    "--accent": "#3a3a3c",
    "--accent-hover": "#1d1d1f",
    "--accent-soft": "#e2e2e5",
    "--on-accent": "#ffffff",
    "--success": "#248a3d",
    "--success-soft": "#e8f5eb",
    "--warning": "#c93400",
    "--warning-soft": "#fff1e8",
    "--danger": "#d70015",
    "--danger-soft": "#ffebed",
    "--shadow": "0 24px 64px rgb(0 0 0 / 20%)"
  },
  dark: {
    "--bg": "#101719",
    "--surface": "#182022",
    "--surface-raised": "#20292b",
    "--surface-soft": "rgb(184 204 205 / 6%)",
    "--surface-hover": "rgb(105 182 186 / 9%)",
    "--dialog-surface": "#20292b",
    "--menu-surface": "rgb(29 38 40 / 98%)",
    "--menu-surface-solid": "#1d2628",
    "--document-surface": "rgb(0 0 0 / 8%)",
    "--document-backdrop-filter": "blur(24px)",
    "--selection-background": "#455b68",
    "--selection-text": "#ffffff",
    "--activity-surface": "rgb(29 36 38 / 24%)",
    "--text": "#e3eaeb",
    "--text-secondary": "#bbc9cc",
    "--text-tertiary": "#95a7ab",
    "--border": "rgb(184 204 205 / 10%)",
    "--border-strong": "rgb(184 204 205 / 18%)",
    "--accent": "#69b6ba",
    "--accent-hover": "#8aced0",
    "--accent-soft": "rgb(105 182 186 / 13%)",
    "--on-accent": "#101819",
    "--success": "#30d158",
    "--success-soft": "rgb(48 209 88 / 13%)",
    "--warning": "#ff9f0a",
    "--warning-soft": "rgb(255 159 10 / 13%)",
    "--danger": "#ff453a",
    "--danger-soft": "rgb(255 69 58 / 14%)",
    "--shadow": "0 28px 72px rgb(0 0 0 / 42%)"
  }
};
var KNOWLEDGE_FONTS = {
  "--font-ui": 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei UI", Arial, sans-serif',
  "--font-reading": "var(--font-ui)",
  "--font-mono": '"SFMono-Regular", "Cascadia Code", Menlo, Consolas, monospace'
};
var KNOWLEDGE_INTERACTION = {
  "--knowledge-radius-control": "12px",
  "--knowledge-radius-menu": "15px",
  "--knowledge-radius-dialog": "24px",
  "--knowledge-motion-control": "160ms",
  "--knowledge-motion-menu": "150ms",
  "--knowledge-motion-dialog": "220ms",
  "--knowledge-motion-ease": "cubic-bezier(.22, 1, .36, 1)"
};
var KNOWLEDGE_EMBEDDED_MATERIAL = {
  light: {
    "--knowledge-embedded-surface": "rgba(255, 255, 255, 0.08)",
    "--knowledge-embedded-filter": "saturate(1.22) contrast(1.03) blur(32px)",
    "--knowledge-embedded-control": "rgba(255, 255, 255, 0.27)"
  },
  dark: {
    "--knowledge-embedded-surface": "rgb(16 23 25 / 18%)",
    "--knowledge-embedded-filter": "saturate(1.22) contrast(1.03) blur(32px)",
    "--knowledge-embedded-control": "rgb(39 50 53 / 72%)"
  }
};
function declarations(tokens) {
  return Object.entries(tokens).map(([name, value]) => name + ":" + value + ";").join("");
}
function knowledgeDesignCss(scope = ":root", dark = ':root[data-color-scheme="dark"]', systemMode = true) {
  const themeTokens = (scheme) => declarations(KNOWLEDGE_PALETTE[scheme]) + declarations(KNOWLEDGE_EMBEDDED_MATERIAL[scheme]);
  const base = scope + "{" + declarations(KNOWLEDGE_FONTS) + declarations(KNOWLEDGE_INTERACTION) + themeTokens("light") + "}";
  const darkRule = dark + "{" + themeTokens("dark") + "}";
  const automatic = systemMode ? "@media(prefers-color-scheme:dark){" + scope + ":not([data-color-scheme]){" + themeTokens("dark") + "}}" : "";
  return base + automatic + darkRule;
}

// src/knowledge-activity-state.ts
function deriveCurrentSession(state) {
  const rows = Object.entries(
    state.byId ?? {}
  );
  const retained = rows.find(([, row]) => (row?.retainedBy?.mainView ?? 0) > 0)?.[0];
  return retained ?? state.current;
}
function availableActivitySession(state, docked = false) {
  const current = deriveCurrentSession(state);
  if (current === void 0 || state.byId[current] === void 0) return void 0;
  return docked || state.byId[current]?.blank === false ? String(current) : void 0;
}
function mergeActivitySelection(previous, next) {
  const merged = { ...previous, ...next };
  if ("knowledgeBaseId" in next && next.knowledgeBaseId !== previous.knowledgeBaseId && !("documentId" in next)) {
    merged.documentId = void 0;
  }
  return merged;
}

// src/docked-panel-compat.tsx
var import_react2 = require("react");
function supportsDockedPanels(ctx) {
  return typeof ctx.layout.selectPanel === "function";
}
function createDockedPanel(ctx, id, title, render, notify) {
  const records = /* @__PURE__ */ new Map();
  let pending;
  let frame;
  let disposed = false;
  let sidebar;
  const cancel = () => {
    if (frame !== void 0) window.cancelAnimationFrame(frame);
    frame = void 0;
    pending = void 0;
  };
  function Body(props) {
    const { tab } = props.useTabInfo();
    const sessionId = String(props.sessionId);
    (0, import_react2.useEffect)(() => {
      let entries2 = records.get(sessionId);
      if (entries2 === void 0) {
        entries2 = /* @__PURE__ */ new Map();
        records.set(sessionId, entries2);
      }
      const entry = { visible: tab.visible, close: () => tab.actions.close() };
      entries2.set(tab.id, entry);
      const remove = () => {
        if (entries2?.get(tab.id) !== entry) return;
        entries2.delete(tab.id);
        if (entries2.size === 0) records.delete(sessionId);
        notify();
      };
      tab.signal.addEventListener("abort", remove, { once: true });
      notify();
      return () => {
        tab.signal.removeEventListener("abort", remove);
        remove();
      };
    }, [sessionId, tab.id, tab.visible, tab.signal]);
    return tab.visible ? render(props) : null;
  }
  const fiber = ctx.inject(["sidebarRight", "sidebarRightTabs"], (child) => {
    sidebar = child.get("sidebarRight");
    const registry = child.get("sidebarRightTabs");
    const slots = child.slots;
    child.effect(() => registry.register({ id, kind: id, title: () => title }), id + ": tab type");
    child.effect(() => slots.inject("sidebar.right.pane.tab", () => slots.register({
      name: "sidebar.right.pane.tab",
      key: id
    }, Body)), id + ": tab body");
    child.effect(() => () => {
      sidebar = void 0;
    }, id + ": tab service");
  });
  return {
    open(sessionId) {
      cancel();
      pending = sessionId;
      let attempts = 0;
      const reveal = () => {
        frame = void 0;
        if (disposed || pending !== sessionId) return;
        const sessions = ctx.get("sessions");
        if (deriveCurrentSession(sessions.list.getSnapshot()) !== sessionId) {
          cancel();
          notify();
          return;
        }
        try {
          if (sidebar === void 0) throw new Error("Right sidebar is not ready");
          sidebar.openTab(id);
          pending = void 0;
          notify();
        } catch (error) {
          if (++attempts < 30) frame = window.requestAnimationFrame(reveal);
          else {
            cancel();
            notify();
            console.error(title + ": could not open sidebar", error);
          }
        }
      };
      frame = window.requestAnimationFrame(reveal);
      notify();
    },
    close(sessionId) {
      if (pending === sessionId) cancel();
      for (const entry of [...records.get(sessionId)?.values() ?? []]) entry.close();
      records.delete(sessionId);
      notify();
    },
    isOpen(sessionId) {
      return pending === sessionId || [...records.get(sessionId)?.values() ?? []].some((entry) => entry.visible);
    },
    dispose() {
      disposed = true;
      cancel();
      for (const entries2 of records.values()) for (const entry of [...entries2.values()]) entry.close();
      records.clear();
      void fiber.dispose();
    }
  };
}

// src/client.css
var client_default = `.dsh-knowledge-trigger,\r
.dsh-knowledge-activity-panel,\r
.dsh-knowledge-workspace,\r
.dsh-knowledge-settings-card,\r
.dsh-knowledge-writeback-notice {\r
  color-scheme: light;\r
  --knowledge-canvas: transparent;\r
  --knowledge-accent: var(--accent);\r
  --knowledge-on-accent: var(--on-accent);\r
  --knowledge-danger: var(--danger);\r
  --knowledge-success: var(--success);\r
  --knowledge-pane: rgba(255, 255, 255, 0.16);\r
  --knowledge-header-surface: rgba(255, 255, 255, 0.16);\r
  --knowledge-raised: rgba(255, 255, 255, 0.38);\r
  --knowledge-control: rgba(255, 255, 255, 0.27);\r
  --knowledge-border: var(--border);\r
  --knowledge-text: var(--text);\r
  --knowledge-text-secondary: var(--text-secondary);\r
  --knowledge-text-tertiary: var(--text-tertiary);\r
  --knowledge-hover: var(--surface-hover);\r
  --knowledge-glare-light: rgb(255 255 255 / 70%);\r
  --knowledge-glare-rim: rgb(60 60 67 / 11%);\r
  --knowledge-glass-filter: saturate(1.22) contrast(1.03) blur(32px);\r
  --knowledge-glass-shadow: inset 0 1px 0 rgb(255 255 255 / 70%), inset 0 -1px 0 rgb(60 60 67 / 11%), 0 10px 28px rgb(31 31 35 / 8.5%);\r
  --knowledge-font-family: var(--font-ui);\r
  color: var(--knowledge-text);\r
  font-family: var(--knowledge-font-family);\r
  font-size: 13px;\r
  line-height: 1.5;\r
}\r
\r
body[data-ds-dark-theme] :is(\r
  .dsh-knowledge-trigger,\r
  .dsh-knowledge-activity-panel,\r
  .dsh-knowledge-workspace,\r
  .dsh-knowledge-settings-card,\r
  .dsh-knowledge-writeback-notice\r
) {\r
  color-scheme: dark;\r
  --knowledge-canvas: transparent;\r
  --knowledge-accent: var(--accent);\r
  --knowledge-on-accent: var(--on-accent);\r
  --knowledge-danger: var(--danger);\r
  --knowledge-success: var(--success);\r
  --knowledge-pane: rgb(25 33 35 / 20%);\r
  --knowledge-header-surface: rgb(25 33 35 / 16%);\r
  --knowledge-raised: rgb(32 41 43 / 48%);\r
  --knowledge-control: rgb(39 50 53 / 56%);\r
  --knowledge-border: var(--border);\r
  --knowledge-text: var(--text);\r
  --knowledge-text-secondary: var(--text-secondary);\r
  --knowledge-text-tertiary: var(--text-tertiary);\r
  --knowledge-hover: var(--surface-hover);\r
  --knowledge-glare-light: rgb(255 255 255 / 16%);\r
  --knowledge-glare-rim: rgb(0 0 0 / 30%);\r
  --knowledge-glass-shadow: inset 0 1px 0 rgb(255 255 255 / 16%), inset 0 -1px 0 rgb(0 0 0 / 30%), 0 12px 32px rgb(0 0 0 / 30%);\r
}\r
\r
:is(\r
  .dsh-knowledge-trigger,\r
  .dsh-knowledge-activity-panel,\r
  .dsh-knowledge-workspace,\r
  .dsh-knowledge-settings-card,\r
  .dsh-knowledge-writeback-notice\r
),\r
:is(\r
  .dsh-knowledge-trigger,\r
  .dsh-knowledge-activity-panel,\r
  .dsh-knowledge-workspace,\r
  .dsh-knowledge-settings-card,\r
  .dsh-knowledge-writeback-notice\r
) * {\r
  box-sizing: border-box;\r
}\r
\r
:is(\r
  .dsh-knowledge-trigger,\r
  .dsh-knowledge-activity-panel,\r
  .dsh-knowledge-workspace,\r
  .dsh-knowledge-settings-card,\r
  .dsh-knowledge-writeback-notice\r
) :where(button, input, textarea, select) {\r
  margin: 0;\r
  color: inherit;\r
  font-family: var(--knowledge-font-family);\r
  font-size: inherit;\r
  font-weight: inherit;\r
  line-height: inherit;\r
  letter-spacing: inherit;\r
}\r
\r
.dsh-knowledge-trigger,\r
.dsh-knowledge-activity-panel button,\r
.dsh-knowledge-activity-panel input,\r
.dsh-knowledge-panel-state button,\r
.dsh-knowledge-connection-warning button,\r
.dsh-knowledge-settings-card button,\r
.dsh-knowledge-writeback-notice button {\r
  -webkit-appearance: none;\r
  appearance: none;\r
  margin: 0;\r
}\r
\r
/* rc.2's footer is a nowrap row. Scope compatibility to the occupied slot;\r
 * preserve sibling order/direction and allow our full-width entry to wrap. */\r
[data-slot='sidebar'] :has(> [data-slot='sidebar.footer.action'] > .dsh-knowledge-launcher),\r
[data-slot='sidebar'] [data-slot='sidebar.footer.action']:has(> .dsh-knowledge-launcher) {\r
  flex-wrap: wrap;\r
  min-width: 0;\r
  max-width: 100%;\r
}\r
[data-slot='sidebar'] [data-slot='sidebar.footer.action']:has(> .dsh-knowledge-launcher) {\r
  width: 100%;\r
  align-content: stretch;\r
}\r
\r
/* Use width, not percentage flex-basis (which consumes height in columns). */\r
.dsh-knowledge-launcher {\r
  display: flex;\r
  flex: 0 0 auto;\r
  min-width: 0;\r
  max-width: 100%;\r
  gap: 4px;\r
  width: 100%;\r
  margin: 4px 0;\r
  box-sizing: border-box;\r
}\r
\r
.dsh-knowledge-launcher--rail { flex: none; width: 36px; margin: 8px auto 10px; align-self: center; flex-direction: column; align-items: center; }\r
\r
.dsh-knowledge-trigger {\r
  position: relative;\r
  flex: 1 1 auto;\r
  min-width: 0;\r
  display: flex;\r
  align-items: center;\r
  gap: 8px;\r
  width: auto;\r
  height: 36px;\r
  margin: 0;\r
  padding: 0 10px 0 8px;\r
  box-sizing: border-box;\r
  border: 0;\r
  border-radius: 12px;\r
  overflow: hidden;\r
  background: transparent;\r
  color: var(--knowledge-text);\r
  cursor: pointer;\r
  font: inherit;\r
  font-size: 14px;\r
  line-height: 22px;\r
  white-space: nowrap;\r
  isolation: isolate;\r
  transition:\r
    color 120ms ease,\r
    background-color 120ms ease,\r
    box-shadow 160ms ease;\r
}\r
\r
.dsh-knowledge-trigger:hover {\r
  background: var(--knowledge-hover);\r
}\r
\r
.dsh-knowledge-trigger:focus-visible,\r
.dsh-knowledge-writeback-notice button:focus-visible {\r
  outline: 2px solid var(--knowledge-accent);\r
  outline-offset: 2px;\r
}\r
\r
.dsh-knowledge-trigger.is-active {\r
  background: var(--knowledge-control);\r
  color: var(--knowledge-text);\r
  box-shadow: 0 1px 2px rgb(0 0 0 / 7%), inset 0 1px 0 rgb(255 255 255 / 28%);\r
}\r
\r
.dsh-knowledge-trigger--rail {\r
  width: 36px;\r
  height: 36px;\r
  margin: 8px 0 10px;\r
  padding: 0;\r
  justify-content: center;\r
  gap: 0;\r
  border-radius: 50%;\r
}\r
\r
.dsh-knowledge-trigger--rail { margin-inline: auto; }\r
\r
.dsh-knowledge-launcher .dsh-knowledge-trigger--rail { flex: none; margin-block: 0; }\r
.dsh-knowledge-panel-trigger { flex: 0 0 36px; width: 36px; padding: 0; justify-content: center; }\r
.dsh-knowledge-panel-trigger:disabled { opacity: .4; cursor: default; background: transparent; }\r
.dsh-knowledge-launcher--rail .dsh-knowledge-panel-trigger { flex: none; border-radius: 50%; }\r
\r
@media (prefers-reduced-motion: reduce) {\r
  .dsh-knowledge-trigger { transition: none; }\r
}\r
\r
.dsh-knowledge-workspace {\r
  width: 100%;\r
  height: 100%;\r
  min-width: 0;\r
  min-height: 0;\r
  display: flex;\r
  flex-direction: column;\r
  overflow: hidden;\r
  background: var(--knowledge-canvas);\r
}\r
\r
.dsh-knowledge-workspace-header {\r
  position: relative;\r
  z-index: 2;\r
  flex: none;\r
  display: flex;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 16px;\r
  min-height: 52px;\r
  margin: 8px 10px 0;\r
  padding: 7px 14px;\r
  box-sizing: border-box;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 14px 14px 11px 11px;\r
  background: var(--knowledge-header-surface);\r
  box-shadow: var(--knowledge-glass-shadow);\r
  /* Equal tint opacity in both themes; keep dense control surfaces independent. */\r
  -webkit-backdrop-filter: var(--knowledge-glass-filter);\r
  backdrop-filter: var(--knowledge-glass-filter);\r
}\r
\r
.dsh-knowledge-workspace-header > div {\r
  display: flex;\r
  align-items: center;\r
  gap: 10px;\r
  min-width: 0;\r
}\r
\r
.dsh-knowledge-workspace-header [data-knowledge-workspace-close] {\r
  -webkit-appearance: none;\r
  appearance: none;\r
  display: grid;\r
  place-items: center;\r
  box-sizing: border-box;\r
  flex: none;\r
  width: 30px;\r
  height: 30px;\r
  margin: 0;\r
  padding: 0;\r
  border: 1px solid transparent;\r
  border-radius: 9px;\r
  color: var(--knowledge-text-secondary);\r
  background: transparent;\r
  font: inherit;\r
  line-height: 1;\r
  -webkit-tap-highlight-color: transparent;\r
  cursor: pointer;\r
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;\r
}\r
\r
.dsh-knowledge-workspace-header [data-knowledge-workspace-close]:hover {\r
  border-color: var(--knowledge-border);\r
  color: var(--knowledge-text);\r
  background: var(--knowledge-control);\r
}\r
\r
.dsh-knowledge-workspace-header [data-knowledge-workspace-close]:active { border-color: var(--knowledge-text-secondary); }\r
.dsh-knowledge-workspace-header [data-knowledge-workspace-close]:focus-visible {\r
  outline: 2px solid var(--knowledge-accent);\r
  outline-offset: 2px;\r
}\r
.dsh-knowledge-workspace-header [data-knowledge-workspace-close] > svg {\r
  display: block;\r
  pointer-events: none;\r
}\r
\r
.dsh-knowledge-workspace-header > div > span {\r
  display: grid;\r
  min-width: 0;\r
  gap: 2px;\r
}\r
\r
.dsh-knowledge-workspace-header h2,\r
.dsh-knowledge-workspace-header p {\r
  margin: 0;\r
}\r
\r
.dsh-knowledge-workspace-header h2 {\r
  color: var(--knowledge-text);\r
  font-size: 15px;\r
  line-height: 22px;\r
  font-weight: 600;\r
}\r
\r
.dsh-knowledge-workspace-header p {\r
  color: var(--knowledge-text-secondary);\r
  font-size: 11px;\r
  line-height: 16px;\r
}\r
\r
.dsh-knowledge-frame {\r
  flex: 1;\r
  display: block;\r
  width: 100%;\r
  min-height: 0;\r
  margin: 0;\r
  border: 0;\r
  border-radius: 0;\r
  background: transparent;\r
  box-shadow: none;\r
  -webkit-backdrop-filter: none;\r
  backdrop-filter: none;\r
}\r
\r
.dsh-knowledge-panel-state {\r
  flex: 1;\r
  display: flex;\r
  align-items: center;\r
  justify-content: center;\r
  gap: 16px;\r
  min-height: 0;\r
  margin: 8px 10px 10px;\r
  padding: 32px;\r
  box-sizing: border-box;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 15px;\r
  background: var(--knowledge-pane);\r
  box-shadow: var(--knowledge-glass-shadow);\r
  -webkit-backdrop-filter: var(--knowledge-glass-filter);\r
  backdrop-filter: var(--knowledge-glass-filter);\r
  color: var(--knowledge-text);\r
}\r
\r
.dsh-knowledge-panel-state-icon {\r
  flex: none;\r
  display: inline-flex;\r
  align-items: center;\r
  justify-content: center;\r
  width: 40px;\r
  height: 40px;\r
  border-radius: 12px;\r
  background: var(--knowledge-hover);\r
  color: var(--knowledge-text-secondary);\r
  font-size: 18px;\r
  font-weight: 600;\r
}\r
\r
.dsh-knowledge-connection-warning {\r
  display: flex;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 12px;\r
  padding: 8px 16px;\r
  color: var(--knowledge-text-secondary);\r
  font-size: 13px;\r
}\r
.dsh-knowledge-connection-warning span { min-width: 0; overflow-wrap: anywhere; }\r
.dsh-knowledge-connection-warning button {\r
  flex-shrink: 0;\r
  min-width: 56px;\r
  min-height: 32px;\r
  padding: 4px 12px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 10px;\r
  background: var(--knowledge-hover);\r
  color: var(--knowledge-text);\r
  cursor: pointer;\r
}\r
.dsh-knowledge-panel-state > div { max-width: 560px; }\r
.dsh-knowledge-panel-state h3 { margin: 0 0 6px; font-size: 17px; line-height: 24px; font-weight: 600; }\r
.dsh-knowledge-panel-state p { margin: 0; color: var(--knowledge-text-secondary); font-size: 13px; line-height: 20px; }\r
.dsh-knowledge-panel-state button {\r
  min-width: 72px;\r
  min-height: 32px;\r
  margin-top: 16px;\r
  padding: 6px 14px;\r
  border: 0;\r
  border-radius: 10px;\r
  background: var(--knowledge-accent);\r
  color: var(--knowledge-on-accent);\r
  cursor: pointer;\r
  font: inherit;\r
}\r
.dsh-knowledge-panel-state button:focus-visible {\r
  outline: 2px solid var(--knowledge-accent);\r
  outline-offset: 2px;\r
}\r
\r
.dsh-knowledge-settings-card {\r
  list-style: none;\r
  overflow: hidden;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 14px;\r
  background:\r
    linear-gradient(145deg, color-mix(in srgb, var(--knowledge-glare-light) 16%, transparent), transparent 58%),\r
    var(--knowledge-pane);\r
  color: var(--knowledge-text);\r
  box-shadow: var(--knowledge-glass-shadow), 0 8px 24px rgb(0 0 0 / 5%);\r
  -webkit-backdrop-filter: var(--knowledge-glass-filter);\r
  backdrop-filter: var(--knowledge-glass-filter);\r
  transition: border-color 120ms ease, background-color 120ms ease;\r
}\r
.dsh-knowledge-settings-card:hover {\r
  border-color: color-mix(in srgb, var(--knowledge-border) 68%, var(--knowledge-text-secondary));\r
}\r
.dsh-knowledge-settings-card--open {\r
  border-color: color-mix(in srgb, var(--knowledge-border) 68%, var(--knowledge-text-secondary));\r
  background: var(--knowledge-pane);\r
}\r
.dsh-knowledge-settings-header { display: flex; width: 100%; align-items: center; gap: 12px; padding: 14px 16px; border: 0; border-radius: 12px; background: transparent; color: inherit; text-align: left; cursor: pointer; font: inherit; }\r
.dsh-knowledge-settings-header:focus-visible {\r
  outline: 2px solid var(--knowledge-accent);\r
  outline-offset: -2px;\r
}\r
.dsh-knowledge-settings-actions button:focus-visible,\r
.dsh-knowledge-settings-load-error button:focus-visible {\r
  outline: 2px solid var(--knowledge-accent);\r
  outline-offset: 2px;\r
}\r
.dsh-knowledge-settings-header > span:first-child { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4px; }\r
.dsh-knowledge-settings-header strong { font-size: 15px; font-weight: 600; line-height: 1.4; }\r
.dsh-knowledge-settings-header small { color: var(--knowledge-text-tertiary); font-size: 13px; line-height: 1.5; }\r
.dsh-knowledge-source-picker small,\r
.dsh-knowledge-remote-fields small { color: var(--knowledge-text-secondary); font-size: 12px; }\r
.dsh-knowledge-settings-summary { display: flex; flex: none; align-items: center; gap: 10px; color: var(--knowledge-text-tertiary); font-size: 12px; }\r
.dsh-knowledge-settings-summary i { width: 8px; height: 8px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(45deg); transition: transform 160ms ease; }\r
.dsh-knowledge-settings-card--open .dsh-knowledge-settings-summary i { transform: rotate(225deg); }\r
\r
.dsh-knowledge-settings-body {\r
  display: grid;\r
  gap: 18px;\r
  margin: 0 16px;\r
  padding-bottom: 8px;\r
  border-top: 1px solid var(--knowledge-border);\r
}\r
\r
.dsh-knowledge-source-picker {\r
  min-width: 0;\r
  display: grid;\r
  grid-template-columns: repeat(2, minmax(0, 1fr));\r
  gap: 10px;\r
  margin: 18px 0 0;\r
  padding: 0;\r
  border: 0;\r
}\r
\r
.dsh-knowledge-source-picker legend { margin-bottom: 8px; padding: 0; color: inherit; font-size: 13px; font-weight: 600; }\r
.dsh-knowledge-source-picker label {\r
  display: flex;\r
  gap: 10px;\r
  padding: 13px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 14px;\r
  cursor: pointer;\r
}\r
.dsh-knowledge-source-picker label.is-selected {\r
  border-color: var(--knowledge-accent);\r
  background: color-mix(in srgb, var(--knowledge-accent) 7%, transparent);\r
}\r
.dsh-knowledge-source-picker label.is-disabled {\r
  cursor: default;\r
  opacity: .55;\r
}\r
.dsh-knowledge-source-picker label:focus-within {\r
  outline: 2px solid var(--knowledge-accent);\r
  outline-offset: 2px;\r
}\r
.dsh-knowledge-source-picker input {\r
  -webkit-appearance: none;\r
  appearance: none;\r
  width: 16px;\r
  height: 16px;\r
  display: inline-grid;\r
  place-content: center;\r
  flex: none;\r
  margin: 2px 0 0;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 50%;\r
  background: var(--knowledge-control);\r
  color: var(--knowledge-on-accent);\r
  cursor: pointer;\r
  transition: border-color .15s ease, background-color .15s ease;\r
}\r
.dsh-knowledge-source-picker input::before {\r
  content: "";\r
  width: 6px;\r
  height: 6px;\r
  border-radius: 50%;\r
  background: currentColor;\r
  opacity: 0;\r
  transform: scale(.55);\r
  transition: opacity .12s ease, transform .15s cubic-bezier(.2, .8, .2, 1);\r
}\r
.dsh-knowledge-source-picker input:checked { border-color: var(--knowledge-accent); background: var(--knowledge-accent); }\r
.dsh-knowledge-source-picker input:checked::before { opacity: 1; transform: scale(1); }\r
.dsh-knowledge-source-picker input:disabled { cursor: default; }\r
.dsh-knowledge-source-picker span { display: grid; gap: 3px; }\r
\r
.dsh-knowledge-remote-fields { display: grid; grid-template-columns: 1.25fr 1fr; gap: 12px; }\r
.dsh-knowledge-remote-fields label,\r
.dsh-knowledge-timeout-field { display: grid; gap: 6px; color: var(--knowledge-text-secondary); font-size: 12px; }\r
.dsh-knowledge-remote-fields input,\r
.dsh-knowledge-timeout-field input {\r
  -webkit-appearance: none;\r
  appearance: none;\r
  min-height: 38px;\r
  box-sizing: border-box;\r
  padding: 8px 11px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 10px;\r
  outline: none;\r
  background: var(--knowledge-control);\r
  color: var(--knowledge-text);\r
  font: inherit;\r
}\r
.dsh-knowledge-remote-fields input:focus,\r
.dsh-knowledge-timeout-field input:focus { border-color: var(--knowledge-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--knowledge-accent) 16%, transparent); }\r
.dsh-knowledge-remote-fields input:-webkit-autofill,\r
.dsh-knowledge-remote-fields input:-webkit-autofill:hover,\r
.dsh-knowledge-remote-fields input:-webkit-autofill:focus {\r
  -webkit-text-fill-color: var(--knowledge-text);\r
  box-shadow: 0 0 0 1000px var(--knowledge-control) inset;\r
  caret-color: var(--knowledge-text);\r
}\r
.dsh-knowledge-timeout-field input::-webkit-inner-spin-button,\r
.dsh-knowledge-timeout-field input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }\r
.dsh-knowledge-timeout-field { max-width: 240px; }\r
.dsh-knowledge-field-error { color: var(--knowledge-danger) !important; }\r
\r
.dsh-knowledge-settings-message,\r
.dsh-knowledge-settings-note { margin: 0; color: var(--knowledge-text-secondary); font-size: 12px; }\r
.dsh-knowledge-settings-message.is-success { color: var(--knowledge-success); }\r
.dsh-knowledge-settings-message.is-error { color: var(--knowledge-danger); }\r
.dsh-knowledge-settings-load-error {\r
  display: flex;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 12px;\r
  margin-top: 18px;\r
  padding: 12px 14px;\r
  border-radius: 12px;\r
  background: color-mix(in srgb, var(--knowledge-danger) 8%, transparent);\r
  color: var(--knowledge-danger);\r
  font-size: 13px;\r
}\r
.dsh-knowledge-settings-load-error p { margin: 0; }\r
.dsh-knowledge-settings-load-error button {\r
  flex: none;\r
  min-height: 30px;\r
  padding: 5px 10px;\r
  border: 0;\r
  border-radius: 9px;\r
  background: var(--knowledge-control);\r
  color: var(--knowledge-text);\r
  cursor: pointer;\r
  font: inherit;\r
}\r
.dsh-knowledge-settings-actions { display: flex; justify-content: flex-end; gap: 8px; }\r
.dsh-knowledge-settings-actions button {\r
  min-height: 34px;\r
  padding: 7px 13px;\r
  border: 0;\r
  border-radius: 12px;\r
  background: var(--knowledge-hover);\r
  color: var(--knowledge-text);\r
  cursor: pointer;\r
  font: inherit;\r
  font-size: 13px;\r
  box-shadow: inset 0 1px 0 var(--knowledge-glare-light);\r
  transition: background-color 160ms ease, transform 160ms cubic-bezier(.22,1,.36,1);\r
}\r
.dsh-knowledge-settings-actions button:active:not(:disabled) { transform: scale(.97); }\r
.dsh-knowledge-settings-actions button.is-primary { background: var(--knowledge-accent); color: var(--knowledge-on-accent); }\r
.dsh-knowledge-settings-actions button:disabled { cursor: default; opacity: .45; }\r
\r
@media (max-width: 720px) {\r
  .dsh-knowledge-source-picker,\r
  .dsh-knowledge-remote-fields { grid-template-columns: 1fr; }\r
  .dsh-knowledge-settings-summary { font-size: 0; }\r
}\r
\r
@media (prefers-reduced-motion: reduce) {\r
  .dsh-knowledge-settings-card,\r
  .dsh-knowledge-settings-header,\r
  .dsh-knowledge-settings-summary i,\r
  .dsh-knowledge-settings-actions button { transition: none; }\r
  .dsh-knowledge-settings-actions button:active:not(:disabled) { transform: none; }\r
}\r
\r
.dsh-knowledge-writeback-notice {\r
  display: grid;\r
  gap: 5px;\r
  min-width: 0;\r
  color: var(--knowledge-text-tertiary);\r
  font-size: 12px;\r
  line-height: 1.5;\r
}\r
.dsh-knowledge-writeback-summary {\r
  display: flex;\r
  align-items: center;\r
  flex-wrap: wrap;\r
  gap: 8px;\r
  min-width: 0;\r
}\r
.dsh-knowledge-writeback-notice strong {\r
  color: var(--knowledge-text-secondary);\r
  font-weight: 600;\r
}\r
.dsh-knowledge-writeback-notice button {\r
  min-height: 24px;\r
  padding: 0 9px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 7px;\r
  color: var(--knowledge-text-secondary);\r
  background: var(--knowledge-control);\r
  cursor: pointer;\r
  font: inherit;\r
}\r
.dsh-knowledge-writeback-notice button:disabled { cursor: default; opacity: .5; }\r
.dsh-knowledge-writeback-destinations {\r
  display: flex;\r
  flex-wrap: wrap;\r
  gap: 2px 12px;\r
  min-width: 0;\r
  margin: 0;\r
  padding: 0;\r
  list-style: none;\r
}\r
.dsh-knowledge-writeback-destinations li {\r
  display: inline-flex;\r
  align-items: center;\r
  gap: 5px;\r
  min-width: 0;\r
  max-width: 100%;\r
  padding: 0;\r
  border: 0;\r
  background: transparent;\r
}\r
.dsh-knowledge-writeback-base,\r
.dsh-knowledge-writeback-separator {\r
  flex: none;\r
}\r
.dsh-knowledge-writeback-separator {\r
  color: var(--knowledge-text-tertiary);\r
}\r
.dsh-knowledge-writeback-destinations strong {\r
  min-width: 0;\r
  overflow: hidden;\r
  text-overflow: ellipsis;\r
  white-space: nowrap;\r
}\r
.dsh-knowledge-writeback-notice .dsh-knowledge-writeback-document {\r
  display: inline-flex;\r
  align-items: center;\r
  min-width: 0;\r
  min-height: 24px;\r
  padding: 0 3px;\r
  border: 0;\r
  border-radius: 4px;\r
  background: transparent;\r
  color: var(--knowledge-text-secondary);\r
  text-decoration: underline;\r
  text-decoration-color: transparent;\r
  text-underline-offset: 3px;\r
  transition: color 120ms ease, background-color 120ms ease, text-decoration-color 120ms ease;\r
}\r
.dsh-knowledge-writeback-notice .dsh-knowledge-writeback-document:hover {\r
  background: var(--knowledge-hover);\r
  color: var(--knowledge-text);\r
  text-decoration-color: currentColor;\r
}\r
.dsh-knowledge-writeback-document strong { color: inherit; }\r
.dsh-knowledge-writeback-destinations small {\r
  flex: none;\r
  color: var(--knowledge-text-secondary);\r
  font: inherit;\r
  white-space: nowrap;\r
}\r
.dsh-knowledge-writeback-destinations small[data-disposition="written"] { color: var(--knowledge-success); }\r
.dsh-knowledge-writeback-error {\r
  max-width: min(720px, 100%);\r
  margin: 0;\r
  color: var(--knowledge-danger);\r
  overflow-wrap: anywhere;\r
}\r
.dsh-knowledge-panel-right-icon {\r
  transform: rotate(180deg);\r
}\r
\r
/* Host settings and turn notices follow the same control rhythm as the workspace. */\r
.dsh-knowledge-settings-card :is(input, button),\r
.dsh-knowledge-writeback-notice button {\r
  transition: background-color var(--knowledge-motion-control) ease, border-color var(--knowledge-motion-control) ease, color var(--knowledge-motion-control) ease;\r
}\r
.dsh-knowledge-settings-card :is(.dsh-knowledge-remote-fields input, .dsh-knowledge-timeout-field input),\r
.dsh-knowledge-settings-actions button { border-radius: var(--knowledge-radius-control); }\r
.dsh-knowledge-settings-card button:focus-visible,\r
.dsh-knowledge-writeback-notice button:focus-visible { outline: 2px solid var(--knowledge-text-secondary); outline-offset: 3px; }\r
.dsh-knowledge-writeback-notice button:hover:not(:disabled) { background: var(--knowledge-hover); color: var(--knowledge-text); }\r
@media (prefers-reduced-motion: reduce) {\r
  .dsh-knowledge-settings-card :is(input, button),\r
  .dsh-knowledge-settings-card input::before,\r
  .dsh-knowledge-writeback-notice button { transition: none; }\r
}\r
/* Material belongs to this plugin; accessibility can explicitly make it solid. */\r
@media (prefers-reduced-transparency: reduce), (forced-colors: active) {\r
  :is(body, body[data-ds-dark-theme]) :is(.dsh-knowledge-trigger, .dsh-knowledge-activity-panel, .dsh-knowledge-workspace, .dsh-knowledge-settings-card, .dsh-knowledge-writeback-notice) {\r
    --knowledge-pane: var(--surface);\r
    --knowledge-header-surface: var(--surface);\r
    --knowledge-raised: var(--surface-raised);\r
    --knowledge-control: var(--surface);\r
    --knowledge-glass-filter: none;\r
  }\r
}\r
\r
/* Composer library selector: one compact chip plus a small list, no layout shift. */\r
.dsh-knowledge-mount-selector { position: relative; display: inline-flex; align-items: center; min-width: 0; }\r
.dsh-knowledge-mount-chip {\r
  display: inline-flex; align-items: center; gap: 4px;\r
  max-width: 11rem; height: 26px; padding: 0 8px;\r
  border: 1px solid var(--knowledge-border); border-radius: var(--knowledge-radius-control);\r
  background: var(--knowledge-control); color: var(--knowledge-text-secondary);\r
  font: inherit; font-size: 12px; line-height: 1; cursor: pointer;\r
}\r
.dsh-knowledge-mount-chip:hover { background: var(--knowledge-control-hover, var(--knowledge-control)); color: var(--knowledge-text); }\r
.dsh-knowledge-mount-chip:focus-visible { outline: 2px solid var(--knowledge-accent); outline-offset: 2px; }\r
.dsh-knowledge-mount-chip:disabled { opacity: .6; cursor: default; }\r
.dsh-knowledge-mount-caption { flex: 0 0 auto; opacity: .75; }\r
.dsh-knowledge-mount-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-mount-caret { flex: 0 0 auto; font-size: 9px; opacity: .7; }\r
.dsh-knowledge-mount-menu {\r
  position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 40;\r
  display: grid; gap: 1px; min-width: 10rem; max-width: 16rem; max-height: 14rem; overflow-y: auto;\r
  padding: 4px; border: 1px solid var(--knowledge-border); border-radius: var(--knowledge-radius-control);\r
  background: var(--knowledge-menu-bg, #ffffff); box-shadow: 0 10px 28px rgb(0 0 0 / 18%);\r
}\r
.dsh-knowledge-mount-option {\r
  padding: 6px 8px; border: 0; border-radius: 6px; background: transparent;\r
  color: var(--knowledge-text); font: inherit; font-size: 12px; text-align: left; cursor: pointer;\r
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\r
}\r
.dsh-knowledge-mount-option:hover { background: var(--knowledge-control-hover, var(--knowledge-control)); }\r
.dsh-knowledge-mount-option.is-selected { color: var(--knowledge-accent); font-weight: 600; }\r
.dsh-knowledge-mount-error {\r
  max-width: 9rem;\r
  overflow: hidden;\r
  color: var(--knowledge-danger);\r
  font-size: 11px;\r
  text-overflow: ellipsis;\r
  white-space: nowrap;\r
}\r
\r
/* The floating menu must be opaque: the composer surface is translucent glass. */\r
:is(body, body[data-ds-dark-theme]) .dsh-knowledge-mount-menu { background: #23262b; }\r
:is(body:not([data-ds-dark-theme])) .dsh-knowledge-mount-menu { background: #ffffff; }\r
\r
.dsh-calendar-reminder-trigger{flex:0 0 36px;width:36px;min-width:36px;padding:0;justify-content:center;gap:0}\r
.dsh-calendar-reminder-trigger>small{position:absolute;top:0;right:0;font-size:10px;line-height:12px;border-radius:8px;padding:1px 3px;background:var(--accent,#38606b);color:var(--on-accent,white)}\r
.dsh-calendar-reminders{position:fixed;inset:auto 20px 24px auto;margin:0;box-sizing:border-box;width:min(390px,calc(100vw - 32px));max-height:min(520px,calc(100dvh - 48px));padding:16px;border:1px solid color-mix(in srgb,var(--text,#27313a) 14%,transparent);border-radius:18px;color:var(--text,#27313a);background:color-mix(in srgb,var(--dialog-surface,#eff2f5) 86%,transparent);backdrop-filter:blur(24px) saturate(1.15);box-shadow:0 12px 50px rgb(0 0 0 / 15%);font:13px/1.6 system-ui;overflow:auto;z-index:1000}\r
.dsh-calendar-reminders::backdrop{background:transparent;pointer-events:none}\r
.dsh-calendar-reminders header{display:flex;align-items:center;justify-content:space-between;gap:12px}\r
.dsh-calendar-reminders button{font:inherit;color:inherit;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:9px;background:transparent;padding:5px 9px;cursor:pointer;min-height:32px}\r
.dsh-calendar-reminders button:focus-visible{outline:2px solid var(--accent,#38606b);outline-offset:2px}\r
.dsh-calendar-reminder-list article{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}\r
.dsh-calendar-reminders .dsh-calendar-reminder-open{display:grid;flex:1;min-width:0;border:0;text-align:left;padding:0;gap:4px;overflow-wrap:anywhere}\r
.dsh-calendar-reminder-open time,.dsh-calendar-reminder-help{font-size:12px;color:var(--text-secondary,#69757c)}\r
.dsh-calendar-reminders .dsh-calendar-reminder-help{margin-bottom:0}\r
@media(max-width:720px){.dsh-calendar-reminders{inset:auto 16px 16px auto}.dsh-calendar-reminders button{min-height:44px}}\r
@media(prefers-reduced-transparency:reduce){.dsh-calendar-reminders{background:var(--dialog-surface,#eff2f5);backdrop-filter:none}}\r
`;

// src/settings-surface.ts
var settingsSurfaceCss = `
.dsh-plugin-settings.dsh-plugin-settings {
  --ps-pane: rgb(255 255 255 / 16%);
  --ps-control: rgb(255 255 255 / 27%);
  --ps-text: #1d1d1f; --ps-secondary: #515154; --ps-muted: #6e6e73;
  --ps-edge: rgb(60 60 67 / 14%); --ps-accent: #3a3a3c; --ps-on-accent: #fff;
  --ps-hover: rgb(118 118 128 / 9%);
  --gate-surface: var(--ps-pane); --gate-surface-open: var(--ps-pane);
  --gate-surface-raised: var(--ps-control); --gate-border: var(--ps-edge);
  --gate-text: var(--ps-text); --gate-text-secondary: var(--ps-secondary); --gate-text-tertiary: var(--ps-muted);
  --gate-accent: var(--ps-accent); --gate-primary-text: var(--ps-on-accent); --gate-focus: var(--ps-accent);
  --ig-control: var(--ps-control); --ig-edge: var(--ps-edge); --ig-accent: var(--ps-accent);
  --ig-text: var(--ps-text); --ig-muted: var(--ps-muted);
  --ps-glare: rgb(255 255 255 / 70%);
  --ps-shadow: inset 0 1px rgb(255 255 255 / 70%), inset 0 -1px rgb(60 60 67 / 11%), 0 10px 28px rgb(31 31 35 / 8.5%);
  box-sizing: border-box; min-width: 0; margin: 0; padding: 0;
  list-style: none; overflow: hidden; border: 1px solid var(--ps-edge); border-radius: 14px;
  background: linear-gradient(145deg, color-mix(in srgb, var(--ps-glare) 16%, transparent), transparent 58%), var(--ps-pane);
  color: var(--ps-text); box-shadow: var(--ps-shadow), 0 8px 24px rgb(0 0 0 / 5%);
  backdrop-filter: saturate(1.22) contrast(1.03) blur(32px);
  -webkit-backdrop-filter: saturate(1.22) contrast(1.03) blur(32px);
  font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", Arial, sans-serif;
  font-size: 13px; line-height: 1.5; color-scheme: light;
}
body[data-ds-dark-theme] .dsh-plugin-settings.dsh-plugin-settings {
  --ps-pane: rgb(25 33 35 / 90%); --ps-control: rgb(39 50 53 / 92%);
  --ps-text: #e3eaeb; --ps-secondary: #bbc9cc; --ps-muted: #95a7ab;
  --ps-edge: rgb(184 204 205 / 10%); --ps-accent: #69b6ba; --ps-on-accent: #101819;
  --ps-hover: rgb(105 182 186 / 9%); --ps-glare: rgb(255 255 255 / 16%);
  --ps-shadow: inset 0 1px rgb(255 255 255 / 16%), inset 0 -1px rgb(0 0 0 / 30%), 0 12px 32px rgb(0 0 0 / 30%);
  color-scheme: dark;
}
.dsh-plugin-settings.dsh-plugin-settings:hover,
.dsh-plugin-settings.dsh-plugin-settings:has(> button[aria-expanded=true]) {
  border-color: color-mix(in srgb, var(--ps-edge) 68%, var(--ps-secondary));
}
.dsh-plugin-settings.dsh-plugin-settings:has(> button[aria-expanded=true]) { background: var(--ps-pane); }
.dsh-plugin-settings.dsh-plugin-settings > button {
  display: flex; align-items: center; gap: 12px; width: 100%; min-height: 0;
  margin: 0; padding: 14px 16px; border: 0; border-radius: 12px;
  background: transparent; color: inherit; text-align: left; font: inherit;
}
.dsh-plugin-settings.dsh-plugin-settings > button > span:first-child { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 4px; }
.dsh-plugin-settings.dsh-plugin-settings > button strong { font-size: 15px; font-weight: 600; line-height: 1.4; }
.dsh-plugin-settings.dsh-plugin-settings > button small { color: var(--ps-muted); font-size: 13px; line-height: 1.5; white-space: normal; overflow-wrap: anywhere; }
.dsh-plugin-settings.dsh-plugin-settings > button > :last-child:not(:first-child) { color: var(--ps-muted); font-size: 12px; }
.dsh-plugin-settings.dsh-plugin-settings > div { margin: 0 16px; border-top: 1px solid var(--ps-edge); }
.dsh-plugin-settings.dsh-plugin-settings :is(input:not([type=radio]):not([type=checkbox]),select,textarea) {
  box-sizing: border-box; max-width: 100%; min-width: 0; min-height: 36px;
  padding: 8px 10px; border: 1px solid var(--ps-edge); border-radius: 10px;
  background-color: var(--ps-control); color: var(--ps-text); font: inherit;
}
.dsh-plugin-settings.dsh-plugin-settings select { padding-right: 30px; }
.dsh-plugin-settings.dsh-plugin-settings :is(footer,.dsh-knowledge-settings-actions,.dsh-access-gate-actions) button {
  min-height: 34px; padding: 8px 13px; border: 0; border-radius: 10px; background: var(--ps-hover); color: var(--ps-text); font: inherit;
}
.dsh-plugin-settings.dsh-plugin-settings :is(footer,.dsh-knowledge-settings-actions,.dsh-access-gate-actions) button.is-primary { background: var(--ps-accent); color: var(--ps-on-accent); }
.dsh-plugin-settings.dsh-plugin-settings :focus-visible { outline: 2px solid var(--ps-accent); outline-offset: 2px; }
.dsh-plugin-settings.dsh-plugin-settings > button:focus-visible { outline-offset: -2px; }
.dsh-plugin-settings.dsh-plugin-settings :is(footer,.dsh-knowledge-settings-actions,.dsh-access-gate-actions) { flex-wrap: wrap; }
@media(max-width:640px) {
  .dsh-plugin-settings.dsh-plugin-settings > button > :last-child:not(:first-child) { font-size: 0; }
  .dsh-plugin-settings.dsh-plugin-settings :is(input:not([type=radio]):not([type=checkbox]),select,textarea) { min-height: 44px; font-size: 16px; }
}
@media(prefers-reduced-motion:reduce) { .dsh-plugin-settings.dsh-plugin-settings, .dsh-plugin-settings.dsh-plugin-settings * { transition: none; animation: none; } }
`;

// src/main-panel-compat.ts
var import_react3 = require("react");
function registerMainPanel(ctx, id, priority, render, onHidden = () => {
}) {
  const layout = ctx.layout;
  if (typeof layout.selectPanel !== "function") {
    return ctx.slots.register({ name: "conversation", priority }, render);
  }
  const slots = ctx.slots;
  let disposed = false;
  let generation = 0;
  const Body = (props) => {
    (0, import_react3.useEffect)(() => {
      const current = ++generation;
      return () => {
        queueMicrotask(() => {
          if (!disposed && generation === current) onHidden();
        });
      };
    }, []);
    return render(props);
  };
  const remove = slots.register({ name: "main", key: id }, Body);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    remove();
  };
  try {
    layout.selectPanel(id);
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}

// src/mount-selection-ui.tsx
var import_react4 = require("react");
var import_jsx_runtime2 = require("react/jsx-runtime");
var MOUNT_SELECTION_PATH = "/knowledge-control/v1/mount-selection";
var CLIENT_HEADER = { "x-dsh-knowledge-client": "conversation-web" };
var NO_SELECTION = "";
function isCandidate(value) {
  if (value === null || typeof value !== "object") return false;
  const item = value;
  return typeof item.knowledgeBaseId === "string" && item.knowledgeBaseId.length > 0 && typeof item.name === "string";
}
function isSelectionView(value) {
  if (value === null || typeof value !== "object") return false;
  const view = value;
  return typeof view.sessionId === "string" && (view.selected === null || isCandidate(view.selected)) && Array.isArray(view.candidates) && view.candidates.every(isCandidate);
}
var ENGLISH_LEAK = /knowledge client header is required|requires an explicit request|connection is being switched/iu;
function errorMessage(value, fallback) {
  const text2 = value !== null && typeof value === "object" && typeof value.error === "string" ? value.error : fallback;
  return ENGLISH_LEAK.test(text2) ? "\u77E5\u8BC6\u5E93\u9009\u62E9\u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5" : text2;
}
async function readSelection(sessionId, signal) {
  const response = await fetch(`${MOUNT_SELECTION_PATH}?sessionId=${encodeURIComponent(sessionId)}`, {
    cache: "no-store",
    headers: { ...CLIENT_HEADER, accept: "application/json" },
    signal
  });
  const payload = await response.json().catch(() => void 0);
  if (!response.ok) throw new Error(errorMessage(payload, `\u8BFB\u53D6\u77E5\u8BC6\u5E93\u9009\u62E9\u5931\u8D25\uFF08HTTP ${response.status}\uFF09`));
  if (!isSelectionView(payload)) throw new Error("\u77E5\u8BC6\u5E93\u9009\u62E9\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  return payload;
}
async function writeSelection(sessionId, knowledgeBaseId, signal) {
  const response = await fetch(MOUNT_SELECTION_PATH, {
    method: "POST",
    cache: "no-store",
    headers: { ...CLIENT_HEADER, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ sessionId, knowledgeBaseId }),
    signal
  });
  const payload = await response.json().catch(() => void 0);
  if (!response.ok) throw new Error(errorMessage(payload, `\u5207\u6362\u77E5\u8BC6\u5E93\u5931\u8D25\uFF08HTTP ${response.status}\uFF09`));
  if (!isSelectionView(payload)) throw new Error("\u77E5\u8BC6\u5E93\u9009\u62E9\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  return payload;
}
function KnowledgeMountSelector({ sessionId }) {
  const [view, setView] = (0, import_react4.useState)();
  const [error, setError] = (0, import_react4.useState)();
  const [busy, setBusy] = (0, import_react4.useState)(false);
  const [open, setOpen] = (0, import_react4.useState)(false);
  const revision = (0, import_react4.useRef)(0);
  const root = (0, import_react4.useRef)(null);
  (0, import_react4.useEffect)(() => {
    const controller = new AbortController();
    const token = ++revision.current;
    setView(void 0);
    setError(void 0);
    void readSelection(sessionId, controller.signal).then(
      (value) => {
        if (token === revision.current) setView(value);
      },
      (reason) => {
        if (token !== revision.current || controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : String(reason));
      }
    );
    return () => {
      revision.current++;
      controller.abort();
    };
  }, [sessionId]);
  (0, import_react4.useEffect)(() => {
    if (!open) return;
    const close = (event) => {
      if (root.current !== null && !root.current.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const selectedId = view?.selected?.knowledgeBaseId ?? NO_SELECTION;
  const selectedName = view?.selected?.name ?? "\u4E0D\u4F7F\u7528";
  const candidates = view?.candidates ?? [];
  const selectedMissing = view?.selected !== null && view?.selected !== void 0 && !candidates.some((candidate) => candidate.knowledgeBaseId === view.selected.knowledgeBaseId);
  const choose = (0, import_react4.useCallback)(async (next) => {
    if (busy || view === void 0) return;
    setOpen(false);
    setBusy(true);
    setError(void 0);
    try {
      const controller = new AbortController();
      setView(await writeSelection(sessionId, next === NO_SELECTION ? null : next, controller.signal));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }, [busy, sessionId, view]);
  const options = [
    { id: NO_SELECTION, label: "\u4E0D\u4F7F\u7528\u77E5\u8BC6\u5E93" },
    ...selectedMissing && view?.selected ? [{ id: view.selected.knowledgeBaseId, label: `${view.selected.name}\uFF08\u5F53\u524D\uFF09` }] : [],
    ...candidates.map((candidate) => ({ id: candidate.knowledgeBaseId, label: candidate.name }))
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsh-knowledge-mount-selector", ref: root, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
      "button",
      {
        type: "button",
        className: "dsh-knowledge-mount-chip",
        "aria-haspopup": "listbox",
        "aria-expanded": open,
        title: view?.selected ? `\u5F53\u524D\u4F1A\u8BDD\u4F7F\u7528\uFF1A${selectedName}\uFF08\u5207\u6362\u540E\u4E0B\u4E00\u6B21\u56DE\u7B54\u751F\u6548\uFF09` : "\u5F53\u524D\u4F1A\u8BDD\u672A\u4F7F\u7528\u77E5\u8BC6\u5E93",
        disabled: busy || view === void 0,
        onMouseDown: (event) => {
          event.stopPropagation();
          event.preventDefault();
          setOpen((value) => !value);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-knowledge-mount-caption", children: "\u77E5\u8BC6\u5E93" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-knowledge-mount-value", children: busy ? "\u5207\u6362\u4E2D\u2026" : selectedName }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-knowledge-mount-caret", "aria-hidden": "true", children: "\u25BE" })
        ]
      }
    ),
    open && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-knowledge-mount-menu", role: "listbox", "aria-label": "\u9009\u62E9\u77E5\u8BC6\u5E93", children: options.map((option) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      "button",
      {
        type: "button",
        role: "option",
        "aria-selected": option.id === selectedId,
        className: `dsh-knowledge-mount-option${option.id === selectedId ? " is-selected" : ""}`,
        onMouseDown: (event) => event.stopPropagation(),
        onClick: () => {
          void choose(option.id);
        },
        children: option.label
      },
      option.id === NO_SELECTION ? "__none" : option.id
    )) }),
    error !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsh-knowledge-mount-error", role: "alert", title: error, children: error })
  ] });
}
function KnowledgeMountSlot(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(KnowledgeMountSelector, { sessionId: String(props.sessionId) });
}
function registerKnowledgeMountSelector(ctx) {
  ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
    name: "conversation.input.left",
    id: "knowledge-mount-selector",
    order: 12
  }, KnowledgeMountSlot));
}

// src/knowledge-citations.ts
var CITATION_PREFIX = "/knowledge/cite/";
function parseCitation(raw) {
  if (raw.length > 8e3) return void 0;
  try {
    const v2 = JSON.parse(raw);
    if (!v2 || typeof v2 !== "object") return void 0;
    for (const key of ["documentId", "knowledgeBaseId", "sessionId", "title"]) {
      if (typeof v2[key] !== "string" || !v2[key].trim() || v2[key].length > 256) return void 0;
    }
    if (typeof v2.sourceKey !== "string" || !/^[a-f0-9]{64}$/.test(v2.sourceKey)) return void 0;
    if (v2.projectId !== void 0 && (typeof v2.projectId !== "string" || v2.projectId.length > 4096)) return void 0;
    if (!Number.isSafeInteger(v2.version) || v2.version < 1 || !Number.isSafeInteger(v2.startLine) || v2.startLine < 1 || !Number.isSafeInteger(v2.endLine) || v2.endLine < v2.startLine || v2.endLine > 1e6) return void 0;
    return {
      documentId: v2.documentId,
      knowledgeBaseId: v2.knowledgeBaseId,
      sessionId: v2.sessionId,
      sourceKey: v2.sourceKey,
      title: v2.title,
      version: v2.version,
      startLine: v2.startLine,
      endLine: v2.endLine,
      ...v2.projectId === void 0 ? {} : { projectId: v2.projectId }
    };
  } catch {
    return void 0;
  }
}
function citationFromHref(href, origin) {
  try {
    const url = new URL(href, origin);
    if (url.origin !== new URL(origin).origin || !url.pathname.startsWith(CITATION_PREFIX) || url.search || url.hash) return void 0;
    return parseCitation(decodeURIComponent(url.pathname.slice(CITATION_PREFIX.length)));
  } catch {
    return void 0;
  }
}
function citationFromFilePath(path2) {
  return path2.startsWith(CITATION_PREFIX) ? parseCitation(path2.slice(CITATION_PREFIX.length)) : void 0;
}

// src/citation-links.ts
function installCitationLinks(open, root = document) {
  let anchor = null, tooltip, controller;
  let showTimer, hideTimer;
  const titles = /* @__PURE__ */ new Map();
  const style = root.createElement("style");
  style.textContent = `.dsh-knowledge-citation-tooltip { position:fixed; z-index:2147483000; width:340px; max-width:calc(100vw - 24px); max-height:min(280px, calc(100dvh - 24px)); overflow:auto; box-sizing:border-box; padding:14px 16px; border:1px solid color-mix(in srgb, CanvasText 18%, Canvas); border-radius:12px; background:Canvas; color:CanvasText; box-shadow:0 8px 32px #0002; font:13px/1.65 system-ui,sans-serif; overflow-wrap:anywhere; text-align:left; } .dsh-knowledge-citation-tooltip strong { display:block; font-size:13px; margin-bottom:5px; } .dsh-knowledge-citation-tooltip p { margin:0; white-space:pre-wrap; } .dsh-knowledge-citation-tooltip small { display:block; margin-top:8px; font-size:11px; }`;
  root.head.append(style);
  const identify = (target) => {
    const el = target instanceof Element ? target.closest("a[href], button[title], button[data-knowledge-citation]") : null;
    if (!el) return;
    const ref = el.tagName === "BUTTON" ? citationFromFilePath(el.getAttribute("title") || el.getAttribute("data-knowledge-citation") || "") : citationFromHref(el.getAttribute("href") || "", root.location.href);
    if (!ref) return;
    if (el.tagName === "BUTTON" && el.hasAttribute("title")) {
      titles.set(el, el.getAttribute("title") || "");
      el.setAttribute("data-knowledge-citation", el.getAttribute("title") || "");
      el.removeAttribute("title");
    }
    return { el, ref };
  };
  const hide = () => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    controller?.abort();
    if (anchor && tooltip) {
      const ids = (anchor.getAttribute("aria-describedby") || "").split(" ").filter((id) => id && id !== tooltip.id);
      if (ids.length) anchor.setAttribute("aria-describedby", ids.join(" "));
      else anchor.removeAttribute("aria-describedby");
    }
    tooltip?.remove();
    tooltip = void 0;
    anchor = null;
  };
  const position = () => {
    if (!tooltip || !anchor?.isConnected) return hide();
    const rect = anchor.getBoundingClientRect(), width = root.documentElement.clientWidth, height = root.documentElement.clientHeight;
    const box = tooltip.getBoundingClientRect();
    tooltip.style.left = `${Math.max(12, Math.min(rect.left, width - box.width - 12))}px`;
    tooltip.style.top = `${Math.max(12, rect.bottom + box.height + 8 < height ? rect.bottom + 8 : rect.top - box.height - 8)}px`;
  };
  const enter = (event) => {
    if (tooltip?.contains(event.target)) {
      clearTimeout(hideTimer);
      return;
    }
    const found = identify(event.target);
    if (!found) return;
    if (anchor === found.el) {
      clearTimeout(hideTimer);
      return;
    }
    hide();
    anchor = found.el;
    showTimer = setTimeout(async () => {
      if (!anchor?.isConnected) return hide();
      const request2 = new AbortController();
      controller = request2;
      tooltip = root.createElement("div");
      tooltip.className = "dsh-knowledge-citation-tooltip";
      tooltip.style.colorScheme = getComputedStyle(found.el).colorScheme;
      tooltip.id = "dsh-knowledge-citation-preview";
      tooltip.role = "tooltip";
      const title = root.createElement("strong"), text2 = root.createElement("p"), hint = root.createElement("small");
      title.textContent = found.ref.title;
      text2.textContent = "\u6B63\u5728\u8BFB\u53D6\u5F15\u7528\u7247\u6BB5\u2026";
      hint.textContent = `\u7B2C ${found.ref.startLine}\u2013${found.ref.endLine} \u884C \xB7 \u70B9\u51FB\u5B9A\u4F4D\u539F\u6587`;
      tooltip.append(title, text2, hint);
      root.body.append(tooltip);
      anchor.setAttribute("aria-describedby", [anchor.getAttribute("aria-describedby"), tooltip.id].filter(Boolean).join(" "));
      position();
      try {
        const query = new URLSearchParams({ sessionId: found.ref.sessionId, citation: JSON.stringify(found.ref) });
        const response = await fetch(`/knowledge-control/v1/activity/citation?${query}`, { signal: request2.signal, headers: { "x-dsh-knowledge-client": "conversation-web" } });
        const data = await response.json();
        if (request2.signal.aborted || !tooltip) return;
        if (!response.ok) throw Error(data.error || "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u6765\u6E90");
        const excerpt = data.lines.filter((line) => line.number >= found.ref.startLine && line.number <= found.ref.endLine).map((line) => line.text).join("\n").trim();
        text2.textContent = excerpt.slice(0, 420) + (excerpt.length > 420 ? "\u2026" : "");
      } catch (error) {
        if (request2.signal.aborted || !tooltip) return;
        text2.textContent = error instanceof Error ? error.message : "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u6765\u6E90";
      }
      position();
    }, event.type === "focusin" ? 0 : 250);
  };
  const leave = (event) => {
    const next = event.relatedTarget;
    if (next instanceof Node && (anchor?.contains(next) || tooltip?.contains(next))) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 120);
  };
  const escape = (event) => {
    if (event.key === "Escape") hide();
  };
  const scroll = (event) => {
    if (!tooltip?.contains(event.target)) hide();
  };
  const click = (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const found = identify(event.target);
    if (!found) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    hide();
    open(found.ref);
  };
  root.addEventListener("click", click, true);
  root.addEventListener("pointerover", enter, true);
  root.addEventListener("pointerout", leave, true);
  root.addEventListener("focusin", enter, true);
  root.addEventListener("focusout", leave, true);
  root.addEventListener("keydown", escape, true);
  root.addEventListener("scroll", scroll, true);
  root.defaultView?.addEventListener("resize", hide);
  return () => {
    hide();
    style.remove();
    root.removeEventListener("click", click, true);
    root.removeEventListener("pointerover", enter, true);
    root.removeEventListener("pointerout", leave, true);
    root.removeEventListener("focusin", enter, true);
    root.removeEventListener("focusout", leave, true);
    root.removeEventListener("keydown", escape, true);
    root.removeEventListener("scroll", scroll, true);
    root.defaultView?.removeEventListener("resize", hide);
    for (const [el, title] of titles) {
      el.setAttribute("title", title);
      el.removeAttribute("data-knowledge-citation");
    }
  };
}

// src/knowledge-activity.css
var knowledge_activity_default = `.dsh-knowledge-activity-viewport {\r
  width: 100%;\r
  height: 100%;\r
  min-width: 0;\r
  overflow: hidden;\r
  contain: layout paint;\r
}\r
\r
.dsh-knowledge-activity-panel {\r
  display: flex;\r
  width: 100%;\r
  height: 100%;\r
  min-width: 0;\r
  min-height: 0;\r
  flex-direction: column;\r
  overflow: hidden;\r
  color: var(--knowledge-text);\r
  background: var(--activity-surface);\r
  -webkit-backdrop-filter: var(--knowledge-embedded-filter);\r
  backdrop-filter: var(--knowledge-embedded-filter);\r
  box-shadow: inset 1px 0 0 var(--knowledge-border);\r
  font-family: var(--knowledge-font-family);\r
  font-size: 13px;\r
  line-height: 1.5;\r
}\r
\r
.dsh-knowledge-activity-panel *,\r
.dsh-knowledge-activity-panel *::before,\r
.dsh-knowledge-activity-panel *::after { box-sizing: border-box; }\r
\r
.dsh-knowledge-activity-panel ::selection { background: var(--selection-background); color: var(--selection-text); }\r
\r
.dsh-knowledge-activity-reading-layout { display: grid; grid-template-columns: minmax(0, 1fr) clamp(100px, 32%, 180px); flex: 1; min-width: 0; min-height: 0; overflow: hidden; gap: 8px; }\r
.dsh-knowledge-activity-reading-layout[data-outline-open="false"] { grid-template-columns: minmax(0, 1fr) 30px; gap: 4px; }\r
.dsh-knowledge-activity-reading-layout > .dsh-knowledge-activity-markdown { min-width: 0; overscroll-behavior: contain; }\r
.dsh-knowledge-activity-outline { display: flex; flex-direction: column; min-width: 0; min-height: 0; border-left: 1px solid var(--knowledge-border); padding-left: 5px; overflow: hidden; }\r
.dsh-knowledge-activity-outline nav { display: flex; flex-direction: column; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; margin-top: 5px; }\r
.dsh-knowledge-activity-outline nav[hidden] { display: none; }\r
.dsh-knowledge-activity-outline button { border: 0; border-radius: 6px; background: transparent; padding: 5px 8px; text-align: left; cursor: pointer; min-height: 28px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
.dsh-knowledge-activity-outline nav button { flex: none; width: 100%; font-size: 11px; }\r
.dsh-knowledge-activity-outline .dsh-knowledge-activity-outline-toggle { display: flex; flex: none; align-items: center; gap: 5px; padding: 4px; min-height: 30px; color: var(--knowledge-text-secondary); }\r
.dsh-knowledge-activity-outline-toggle svg { flex: none; }\r
.dsh-knowledge-activity-outline-toggle strong { font-size: 11px; font-weight: 600; }\r
.dsh-knowledge-activity-outline-toggle small { margin-left: auto; color: var(--knowledge-text-tertiary); font-size: 10px; }\r
.dsh-knowledge-activity-outline-empty { padding: 6px; color: var(--knowledge-text-tertiary); font-size: 11px; }\r
.dsh-knowledge-activity-outline button:hover { background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-outline button:focus-visible { outline: 2px solid var(--knowledge-text-secondary); outline-offset: -2px; }\r
\r
.dsh-knowledge-activity-panel :where(button, input) {\r
  -webkit-appearance: none;\r
  appearance: none;\r
  margin: 0;\r
  color: inherit;\r
  font: inherit;\r
  letter-spacing: inherit;\r
}\r
\r
.dsh-knowledge-activity-header {\r
  display: flex;\r
  min-height: 58px;\r
  padding: 0 12px 0 15px;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 10px;\r
  border-bottom: 1px solid var(--knowledge-border);\r
  background: transparent;\r
}\r
\r
.dsh-knowledge-activity-tabs {\r
  display: grid;\r
  min-height: 43px;\r
  flex: none;\r
  grid-template-columns: 1fr 1fr;\r
  gap: 4px;\r
  padding: 5px 10px;\r
  border-bottom: 1px solid var(--knowledge-border);\r
  background: transparent;\r
}\r
.dsh-knowledge-activity-tabs button {\r
  display: inline-flex;\r
  min-width: 0;\r
  min-height: 32px;\r
  align-items: center;\r
  justify-content: center;\r
  gap: 6px;\r
  padding: 0 10px;\r
  border: 1px solid transparent;\r
  border-radius: 9px;\r
  color: var(--knowledge-text-tertiary);\r
  background: transparent;\r
  cursor: pointer;\r
  font-size: 12px;\r
  font-weight: 580;\r
}\r
.dsh-knowledge-activity-tabs button:hover { color: var(--knowledge-text); background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-tabs button.is-active {\r
  border-color: var(--knowledge-border);\r
  color: var(--knowledge-text);\r
  background: var(--knowledge-embedded-control);\r
  box-shadow: inset 0 1px 0 var(--knowledge-glare-light);\r
}\r
\r
.dsh-knowledge-activity-title,\r
.dsh-knowledge-activity-header-actions { display: flex; min-width: 0; align-items: center; gap: 9px; }\r
.dsh-knowledge-activity-title > span:last-child { display: grid; min-width: 0; gap: 1px; }\r
.dsh-knowledge-activity-title strong { overflow: hidden; font-size: 14px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-activity-title small { overflow: hidden; color: var(--knowledge-text-tertiary); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }\r
\r
.dsh-knowledge-activity-mark,\r
.dsh-knowledge-activity-document-icon,\r
.dsh-knowledge-activity-row-icon {\r
  display: grid;\r
  flex: none;\r
  place-items: center;\r
  border: 1px solid color-mix(in srgb, var(--knowledge-accent) 18%, transparent);\r
  color: var(--knowledge-accent);\r
  background: color-mix(in srgb, var(--knowledge-accent) 6%, transparent);\r
}\r
\r
.dsh-knowledge-activity-mark { width: 27px; height: 27px; border: 0; border-radius: 8px; background: transparent; }\r
.dsh-knowledge-activity-icon-button {\r
  display: grid;\r
  width: 32px;\r
  height: 32px;\r
  flex: none;\r
  place-items: center;\r
  padding: 0;\r
  border: 1px solid transparent;\r
  border-radius: 9px;\r
  color: var(--knowledge-text-secondary);\r
  background: transparent;\r
  cursor: pointer;\r
}\r
.dsh-knowledge-activity-icon-button:hover { border-color: var(--knowledge-border); color: var(--knowledge-text); background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-icon-button:focus-visible,\r
.dsh-knowledge-activity-panel button:focus-visible,\r
.dsh-knowledge-activity-panel input:focus-visible { outline: 2px solid var(--knowledge-accent); outline-offset: 2px; }\r
\r
.dsh-knowledge-activity-browser,\r
.dsh-knowledge-activity-reader {\r
  display: flex;\r
  min-height: 0;\r
  flex: 1;\r
  flex-direction: column;\r
  overflow: hidden;\r
  padding: 14px 14px 16px;\r
}\r
\r
.dsh-knowledge-activity-search {\r
  display: flex;\r
  min-height: 40px;\r
  flex: none;\r
  align-items: center;\r
  gap: 8px;\r
  padding: 0 10px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 10px;\r
  color: var(--knowledge-text-tertiary);\r
  background: var(--knowledge-embedded-control);\r
}\r
.dsh-knowledge-activity-search:focus-within { border-color: var(--knowledge-border); box-shadow: none; background: color-mix(in srgb, var(--knowledge-text) 5%, var(--knowledge-embedded-control)); }\r
.dsh-knowledge-activity-search input { min-width: 0; height: 38px; flex: 1; padding: 0; border: 0; outline: 0 !important; color: var(--knowledge-text); background: transparent; box-shadow: none; }\r
.dsh-knowledge-activity-search input::placeholder { color: var(--knowledge-text-tertiary); opacity: 1; }\r
/* Host themes can force a focus outline with #root and !important. */\r
#root .dsh-knowledge-activity-search input:is(:focus, :focus-visible) {\r
  outline: none !important;\r
  outline-offset: 0 !important;\r
  border: 0;\r
  box-shadow: none !important;\r
}\r
.dsh-knowledge-activity-search > button { display: grid; width: 28px; height: 28px; place-items: center; padding: 0; border: 0; border-radius: 8px; color: var(--knowledge-text-tertiary); background: transparent; cursor: pointer; }\r
.dsh-knowledge-activity-search > button:hover { color: var(--knowledge-text); background: var(--knowledge-hover); }\r
\r
.dsh-knowledge-activity-scope { position: relative; z-index: 3; flex: none; margin-top: 10px; }\r
.dsh-knowledge-activity-breadcrumbs {\r
  display: flex;\r
  min-height: 37px;\r
  flex: none;\r
  align-items: center;\r
  gap: 1px;\r
  overflow-x: auto;\r
  padding: 5px 1px 2px;\r
  color: var(--knowledge-text-tertiary);\r
  scrollbar-width: none;\r
}\r
.dsh-knowledge-activity-breadcrumbs::-webkit-scrollbar { display: none; }\r
.dsh-knowledge-activity-breadcrumbs span { display: inline-flex; flex: none; align-items: center; gap: 1px; }\r
.dsh-knowledge-activity-breadcrumbs button {\r
  max-width: 130px;\r
  min-height: 28px;\r
  overflow: hidden;\r
  padding: 0 7px;\r
  border: 0;\r
  border-radius: 7px;\r
  color: inherit;\r
  text-overflow: ellipsis;\r
  white-space: nowrap;\r
  background: transparent;\r
  cursor: pointer;\r
  font-size: 11px;\r
}\r
.dsh-knowledge-activity-breadcrumbs button:hover { color: var(--knowledge-text); background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-breadcrumbs button[aria-current="location"] { color: var(--knowledge-text-secondary); font-weight: 620; }\r
.dsh-knowledge-activity-scope-trigger {\r
  display: grid;\r
  width: 100%;\r
  min-height: 48px;\r
  grid-template-columns: 30px minmax(0, 1fr) 20px;\r
  align-items: center;\r
  gap: 8px;\r
  padding: 5px 9px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 10px;\r
  text-align: left;\r
  background: color-mix(in srgb, var(--knowledge-embedded-control) 72%, transparent);\r
  cursor: pointer;\r
}\r
.dsh-knowledge-activity-scope-trigger:hover { background: var(--knowledge-embedded-control); }\r
.dsh-knowledge-activity-scope-trigger > span:nth-child(2) { display: grid; min-width: 0; gap: 1px; }\r
.dsh-knowledge-activity-scope-trigger small { color: var(--knowledge-text-tertiary); font-size: 10px; }\r
.dsh-knowledge-activity-scope-trigger strong { overflow: hidden; font-size: 12px; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-activity-scope-trigger > svg { color: var(--knowledge-text-tertiary); transition: transform 140ms ease; }\r
.dsh-knowledge-activity-scope-trigger > svg.is-open { transform: rotate(180deg); }\r
.dsh-knowledge-activity-scope-icon { display: grid; width: 28px; height: 28px; place-items: center; border-radius: 8px; color: var(--knowledge-accent); background: color-mix(in srgb, var(--knowledge-accent) 8%, transparent); }\r
.dsh-knowledge-activity-scope-menu {\r
  position: absolute;\r
  z-index: 6;\r
  top: calc(100% + 6px);\r
  right: 0;\r
  left: 0;\r
  max-height: min(320px, 44vh);\r
  overflow-y: auto;\r
  padding: 5px;\r
  border: 1px solid var(--knowledge-border);\r
  border-radius: 12px;\r
  background: var(--dialog-surface);\r
  box-shadow: 0 16px 38px rgb(24 30 32 / 18%), inset 0 1px 0 var(--knowledge-glare-light);\r
  -webkit-backdrop-filter: none;\r
  backdrop-filter: none;\r
}\r
.dsh-knowledge-activity-scope-menu button { display: flex; width: 100%; min-height: 46px; align-items: center; gap: 9px; padding: 6px 9px; border: 0; border-radius: 8px; text-align: left; background: transparent; cursor: pointer; }\r
.dsh-knowledge-activity-scope-menu button:hover { background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-scope-menu button.is-active { background: var(--knowledge-embedded-control); }\r
.dsh-knowledge-activity-scope-menu button > svg { flex: none; color: var(--knowledge-text-secondary); }\r
.dsh-knowledge-activity-scope-menu button > span { display: grid; min-width: 0; gap: 1px; }\r
.dsh-knowledge-activity-scope-menu button strong { overflow: hidden; font-size: 12px; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-activity-scope-menu button small { color: var(--knowledge-text-tertiary); font-size: 10px; }\r
\r
.dsh-knowledge-activity-list-heading {\r
  display: flex;\r
  min-height: 46px;\r
  flex: none;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 12px;\r
  padding: 8px 2px 6px;\r
  border-bottom: 1px solid var(--knowledge-border);\r
}\r
.dsh-knowledge-activity-list-heading > span { display: grid; min-width: 0; }\r
.dsh-knowledge-activity-list-heading strong { overflow: hidden; font-size: 13px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-activity-list-heading small { color: var(--knowledge-text-tertiary); font-size: 11px; }\r
\r
.dsh-knowledge-activity-list {\r
  min-height: 0;\r
  flex: 1;\r
  overflow-y: auto;\r
  overscroll-behavior: contain;\r
  padding: 0 0 20px;\r
  scrollbar-color: color-mix(in srgb, var(--knowledge-text-tertiary) 35%, transparent) transparent;\r
  scrollbar-width: thin;\r
}\r
.dsh-knowledge-activity-row {\r
  display: flex;\r
  width: 100%;\r
  min-height: 61px;\r
  align-items: center;\r
  gap: 9px;\r
  padding: 8px 6px;\r
  border: 0;\r
  border-bottom: 1px solid color-mix(in srgb, var(--knowledge-border) 72%, transparent);\r
  border-radius: 0;\r
  text-align: left;\r
  background: transparent;\r
  cursor: pointer;\r
}\r
.dsh-knowledge-activity-row:hover { border-radius: 8px; background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-row:disabled { cursor: default; opacity: .58; }\r
.dsh-knowledge-activity-row:disabled:hover { border-radius: 0; background: transparent; }\r
.dsh-knowledge-activity-row-icon { width: 27px; height: 27px; border: 0; border-radius: 0; background: transparent; }\r
.dsh-knowledge-activity-row-copy { display: grid; min-width: 0; flex: 1; gap: 2px; }\r
.dsh-knowledge-activity-row-copy strong,\r
.dsh-knowledge-activity-row-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-activity-row-copy strong { color: var(--knowledge-text); font-size: 13px; font-weight: 600; }\r
.dsh-knowledge-activity-row-copy small { color: var(--knowledge-text-tertiary); font-size: 10px; }\r
.dsh-knowledge-activity-row-meta { display: grid; flex: none; justify-items: end; align-items: center; gap: 3px; color: var(--knowledge-text-tertiary); font-size: 10px; }\r
.dsh-knowledge-activity-row-meta em { padding: 1px 5px; border-radius: 999px; color: var(--knowledge-text-secondary); background: var(--knowledge-embedded-control); font-style: normal; }\r
.dsh-knowledge-activity-load-more { display: block; min-height: 36px; margin: 8px auto 0; padding: 0 14px; border: 1px solid var(--knowledge-border); border-radius: 10px; color: var(--knowledge-text-secondary); background: var(--knowledge-embedded-control); cursor: pointer; }\r
.dsh-knowledge-activity-load-more:hover:not(:disabled) { color: var(--knowledge-text); background: var(--knowledge-hover); }\r
\r
.dsh-knowledge-activity-reader-bar {\r
  display: flex;\r
  min-height: 38px;\r
  flex: none;\r
  align-items: center;\r
  justify-content: space-between;\r
  gap: 8px;\r
  border-bottom: 1px solid var(--knowledge-border);\r
  color: var(--knowledge-text-tertiary);\r
  font-size: 11px;\r
}\r
.dsh-knowledge-activity-back { display: inline-flex; min-height: 32px; align-items: center; gap: 4px; padding: 0 7px 0 4px; border: 0; border-radius: 8px; color: var(--knowledge-text-secondary); background: transparent; cursor: pointer; font-size: 12px !important; }\r
.dsh-knowledge-activity-back:hover { color: var(--knowledge-text); background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-document-heading { display: flex; flex: none; align-items: center; gap: 10px; padding: 16px 4px 13px; }\r
.dsh-knowledge-activity-document-icon { width: 36px; height: 36px; border-radius: 11px; }\r
.dsh-knowledge-activity-document-heading > div { min-width: 0; }\r
.dsh-knowledge-activity-document-heading h2 { overflow: hidden; margin: 0; font-size: 16px; line-height: 22px; font-weight: 680; text-overflow: ellipsis; white-space: nowrap; }\r
.dsh-knowledge-activity-document-heading p { overflow: hidden; margin: 1px 0 0; color: var(--knowledge-text-tertiary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }\r
\r
.dsh-knowledge-activity-markdown {\r
  min-height: 0;\r
  flex: 1;\r
  overflow-y: auto;\r
  padding: 0 5px 44px;\r
  color: var(--knowledge-text);\r
  font-size: 13px;\r
  line-height: 1.75;\r
  overflow-wrap: anywhere;\r
  scrollbar-color: color-mix(in srgb, var(--knowledge-text-tertiary) 35%, transparent) transparent;\r
  scrollbar-width: thin;\r
}\r
.dsh-knowledge-activity-markdown :where(h1, h2, h3, h4, h5, h6) { margin: 1.35em 0 .55em; color: var(--knowledge-text); line-height: 1.35; font-weight: 650; }\r
.dsh-knowledge-activity-markdown h1 { font-size: 18px; }\r
.dsh-knowledge-activity-markdown h2 { padding-bottom: .35em; border-bottom: 1px solid var(--knowledge-border); font-size: 16px; }\r
.dsh-knowledge-activity-markdown h3 { font-size: 14px; }\r
.dsh-knowledge-activity-markdown :where(h4, h5, h6) { font-size: 13px; }\r
.dsh-knowledge-activity-markdown hr { height: 1px; margin: 18px 0; border: 0; background: var(--knowledge-border); }\r
.dsh-knowledge-activity-markdown summary { cursor: pointer; color: var(--knowledge-text); }\r
.dsh-knowledge-activity-markdown :where(p, ul, ol, blockquote, pre, table) { margin: .7em 0; }\r
.dsh-knowledge-activity-markdown :where(ul, ol) { padding-left: 1.5em; }\r
.dsh-knowledge-activity-markdown a { color: var(--knowledge-accent); text-decoration-thickness: 1px; text-underline-offset: 3px; }\r
.dsh-knowledge-activity-markdown blockquote { margin-left: 0; padding: .15em 0 .15em 12px; border-left: 3px solid color-mix(in srgb, var(--knowledge-accent) 40%, transparent); color: var(--knowledge-text-secondary); }\r
.dsh-knowledge-activity-markdown :where(code, pre) { font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; }\r
.dsh-knowledge-activity-markdown code { padding: .14em .32em; border-radius: 5px; background: var(--knowledge-embedded-control); font-size: .92em; }\r
.dsh-knowledge-activity-markdown pre { overflow-x: auto; padding: 11px 12px; border: 1px solid var(--knowledge-border); border-radius: 10px; background: var(--knowledge-embedded-control); }\r
.dsh-knowledge-activity-markdown pre code { padding: 0; background: transparent; }\r
.dsh-knowledge-activity-markdown table { width: 100%; border-collapse: collapse; font-size: 12px; }\r
.dsh-knowledge-activity-markdown :where(th, td) { padding: 6px 7px; border: 1px solid var(--knowledge-border); text-align: left; }\r
.dsh-knowledge-activity-markdown img { display: block; max-width: 100%; height: auto; border-radius: 10px; }\r
\r
.dsh-knowledge-activity-state,\r
.dsh-knowledge-activity-error,\r
.dsh-knowledge-activity-empty { margin: auto; text-align: center; }\r
.dsh-knowledge-activity-state { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 28px 10px; color: var(--knowledge-text-tertiary); }\r
.dsh-knowledge-activity-state > span { width: 8px; height: 8px; border: 2px solid var(--knowledge-border); border-top-color: var(--knowledge-accent); border-radius: 50%; animation: dsh-knowledge-activity-spin .8s linear infinite; }\r
.dsh-knowledge-activity-error,\r
.dsh-knowledge-activity-empty { display: grid; max-width: 260px; justify-items: center; gap: 6px; padding: 32px 12px; }\r
.dsh-knowledge-activity-error strong,\r
.dsh-knowledge-activity-empty strong { font-size: 13px; font-weight: 650; }\r
.dsh-knowledge-activity-error p,\r
.dsh-knowledge-activity-empty p { margin: 0; color: var(--knowledge-text-tertiary); font-size: 11px; line-height: 1.65; }\r
.dsh-knowledge-activity-empty > span { display: grid; width: 40px; height: 40px; margin-bottom: 3px; place-items: center; border-radius: 13px; color: var(--knowledge-text-secondary); background: var(--knowledge-embedded-control); }\r
.dsh-knowledge-activity-error > button { min-height: 34px; margin-top: 6px; padding: 0 13px; border: 1px solid var(--knowledge-border); border-radius: 9px; background: var(--knowledge-embedded-control); cursor: pointer; }\r
.dsh-knowledge-activity-error > button:hover { background: var(--knowledge-hover); }\r
\r
@keyframes dsh-knowledge-activity-spin { to { transform: rotate(360deg); } }\r
\r
@media (max-width: 460px) {\r
  .dsh-knowledge-activity-header { padding-inline: 10px; }\r
  .dsh-knowledge-activity-browser,\r
  .dsh-knowledge-activity-reader { padding: 10px 10px max(14px, env(safe-area-inset-bottom)); }\r
  .dsh-knowledge-activity-search input { font-size: 16px; }\r
}\r
\r
@media (prefers-reduced-motion: reduce) {\r
  .dsh-knowledge-activity-panel,\r
  .dsh-knowledge-activity-state > span,\r
  .dsh-knowledge-activity-scope-trigger > svg { animation: none; transition: none; }\r
}\r
.dsh-knowledge-activity-group-toggle { display: flex; align-items: center; gap: 7px; width: 100%; padding: 10px 8px; border: 0; border-radius: 8px; background: transparent; color: var(--knowledge-text-secondary); font: inherit; cursor: pointer; text-align: left; }\r
.dsh-knowledge-activity-group-toggle:hover { background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-group-toggle:focus-visible { outline: 2px solid var(--knowledge-text-secondary); outline-offset: -2px; }\r
.dsh-knowledge-activity-group-toggle strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }\r
.dsh-knowledge-activity-group-toggle small { font-size: 11px; color: var(--knowledge-text-tertiary); }\r
.dsh-knowledge-activity-group-toggle[aria-expanded="false"] svg { transform: rotate(-90deg); }\r
\r
/* Same inset track, raised selection and restrained feedback as the workspace. */\r
.dsh-knowledge-activity-panel :where(button, input) {\r
  transition: background-color var(--knowledge-motion-control) ease, color var(--knowledge-motion-control) ease, border-color var(--knowledge-motion-control) ease, box-shadow var(--knowledge-motion-control) ease;\r
}\r
.dsh-knowledge-activity-tabs {\r
  margin: 10px 14px 0; min-height: 40px; padding: 4px;\r
  border: 0; border-radius: 14px;\r
  background: color-mix(in srgb, var(--knowledge-text) 3%, transparent);\r
}\r
.dsh-knowledge-activity-tabs button { border-radius: 10px; }\r
.dsh-knowledge-activity-tabs button.is-active {\r
  border-color: transparent; background: var(--surface-raised);\r
  box-shadow: inset 0 1px 0 var(--knowledge-glare-light), 0 2px 5px color-mix(in srgb, var(--knowledge-text) 8%, transparent);\r
}\r
.dsh-knowledge-activity-icon-button { border-radius: 50%; }\r
.dsh-knowledge-activity-icon-button:active:not(:disabled) { transform: scale(.97); }\r
.dsh-knowledge-activity-search,\r
.dsh-knowledge-activity-scope-trigger,\r
.dsh-knowledge-activity-load-more,\r
.dsh-knowledge-activity-error > button { border-radius: var(--knowledge-radius-control); }\r
.dsh-knowledge-activity-search:focus-within {\r
  border-color: var(--border-strong); box-shadow: 0 0 0 3px color-mix(in srgb, var(--knowledge-text) 7%, transparent);\r
}\r
.dsh-knowledge-activity-scope-menu {\r
  border-radius: var(--knowledge-radius-menu);\r
  animation: knowledge-activity-menu-in var(--knowledge-motion-menu) var(--knowledge-motion-ease);\r
}\r
.dsh-knowledge-activity-scope-menu button { position: relative; border-radius: 10px; padding-right: 30px; }\r
.dsh-knowledge-activity-scope-menu button > span { flex: 1; }\r
.dsh-knowledge-activity-scope-menu button.is-active { background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-scope-menu button.is-active::after {\r
  content: ''; position: absolute; right: 13px; top: 17px; width: 5px; height: 9px;\r
  border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg);\r
}\r
.dsh-knowledge-activity-scope-menu button:focus-visible { outline-offset: -2px; background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-row { border-radius: 9px; }\r
.dsh-knowledge-activity-row:hover { border-radius: 9px; }\r
.dsh-knowledge-activity-row:focus-visible { outline-offset: -2px; background: var(--knowledge-hover); }\r
.dsh-knowledge-activity-group-toggle svg { transition: transform var(--knowledge-motion-control) var(--knowledge-motion-ease); }\r
.dsh-knowledge-activity-panel button:disabled { cursor: not-allowed; }\r
@keyframes knowledge-activity-menu-in { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }\r
@media (pointer: coarse) {\r
  .dsh-knowledge-activity-tabs button, .dsh-knowledge-activity-icon-button,\r
  .dsh-knowledge-activity-back, .dsh-knowledge-activity-group-toggle,\r
  .dsh-knowledge-activity-load-more, .dsh-knowledge-activity-error > button { min-height: 44px; }\r
  .dsh-knowledge-activity-icon-button { width: 44px; }\r
}\r
@media (prefers-reduced-motion: reduce) {\r
  .dsh-knowledge-activity-panel :where(button, input, svg) { transition: none; }\r
  .dsh-knowledge-activity-scope-menu { animation: none; }\r
  .dsh-knowledge-activity-icon-button:active:not(:disabled) { transform: none; }\r
}\r
`;

// src/knowledge-activity-panel.tsx
var import_react8 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/knowledge-activity-api.ts
var API_PREFIX = "/knowledge-control/v1/activity";
var CLIENT_HEADER2 = "conversation-web";
async function loadMountedKnowledge(sessionId, projectId, signal) {
  const params = new URLSearchParams({ sessionId });
  if (projectId !== void 0) params.set("projectId", projectId);
  const value = await request(`mounts?${params}`, signal);
  if (!Array.isArray(value)) throw new Error("\u77E5\u8BC6\u5E93\u6302\u8F7D\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  return value.filter(isResolvedMount);
}
async function loadKnowledgeDocumentIndex(input) {
  const params = new URLSearchParams({ sessionId: input.sessionId, limit: "60" });
  if (input.projectId !== void 0) params.set("projectId", input.projectId);
  for (const id of input.knowledgeBaseIds) params.append("knowledgeBaseId", id);
  if (input.query?.trim()) params.set("q", input.query.trim());
  if (input.cursor !== void 0) params.set("cursor", input.cursor);
  const value = await request(`documents?${params}`, input.signal);
  if (!isDocumentIndex(value)) throw new Error("\u77E5\u8BC6\u6587\u6863\u76EE\u5F55\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  return value;
}
async function loadNoteIndex(input) {
  const params = new URLSearchParams({ sessionId: input.sessionId, limit: "200" });
  if (input.projectId !== void 0) params.set("projectId", input.projectId);
  if (input.query?.trim()) params.set("q", input.query.trim());
  else if (input.parentId !== void 0 && input.parentId !== null) params.set("parentId", input.parentId);
  const value = await request(`notes?${params}`, input.signal);
  if (!Array.isArray(value) || !value.every(isNoteNode)) throw new Error("\u7B14\u8BB0\u76EE\u5F55\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  return value;
}
async function loadNoteContent(input) {
  const params = new URLSearchParams({ sessionId: input.sessionId });
  if (input.projectId !== void 0) params.set("projectId", input.projectId);
  const value = await request(`notes/${encodeURIComponent(input.id)}/content?${params}`, input.signal);
  if (!isRecord(value) || !isNoteNode(value.node) || typeof value.content !== "string") {
    throw new Error("\u7B14\u8BB0\u6B63\u6587\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  }
  return value;
}
async function loadKnowledgeDocument(input) {
  const params = new URLSearchParams({ sessionId: input.sessionId });
  if (input.projectId !== void 0) params.set("projectId", input.projectId);
  const value = await request(`documents/${encodeURIComponent(input.id)}?${params}`, input.signal);
  if (!isDocument(value)) throw new Error("\u77E5\u8BC6\u6587\u6863\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6548\u6570\u636E\u3002");
  return value;
}
async function request(path2, signal) {
  const response = await fetch(`${API_PREFIX}/${path2}`, {
    headers: { accept: "application/json", "x-dsh-knowledge-client": CLIENT_HEADER2 },
    ...signal === void 0 ? {} : { signal }
  });
  const body = await response.json().catch(() => void 0);
  if (!response.ok) {
    const message3 = isRecord(body) && typeof body.error === "string" ? body.error : `\u77E5\u8BC6\u5E93\u63A5\u53E3\u8FD4\u56DE HTTP ${response.status}`;
    throw new Error(message3);
  }
  return body;
}
function isResolvedMount(value) {
  return isRecord(value) && typeof value.knowledgeBaseId === "string" && typeof value.enabled === "boolean" && isRecord(value.base) && typeof value.base.id === "string" && typeof value.base.name === "string";
}
function isDocumentIndex(value) {
  return isRecord(value) && Array.isArray(value.items) && value.items.every(isDocumentSummary) && Number.isInteger(value.total) && (value.nextCursor === void 0 || typeof value.nextCursor === "string");
}
function isDocumentSummary(value) {
  return isRecord(value) && typeof value.id === "string" && typeof value.knowledgeBaseId === "string" && typeof value.relPath === "string" && typeof value.title === "string" && typeof value.updatedAt === "string" && (value.documentState === "open" || value.documentState === "resolved" || value.documentState === "complete");
}
function isDocument(value) {
  return isDocumentSummary(value) && isRecord(value) && typeof value.content === "string";
}
function isNoteNode(value) {
  return isRecord(value) && typeof value.id === "string" && (value.parentId === null || typeof value.parentId === "string") && (value.kind === "folder" || value.kind === "document" || value.kind === "file") && typeof value.name === "string" && (value.mediaType === null || typeof value.mediaType === "string") && typeof value.editable === "boolean" && typeof value.size === "number" && typeof value.version === "number" && typeof value.updatedAt === "string";
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// src/knowledge-activity-notes.tsx
var import_react6 = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/latest-request.ts
var LatestRequest = class {
  current;
  start() {
    this.cancel();
    this.current = new AbortController();
    return this.current.signal;
  }
  cancel() {
    this.current?.abort();
    this.current = void 0;
  }
};

// node_modules/.pnpm/dompurify@3.4.18/node_modules/dompurify/dist/purify.es.mjs
function _OverloadYield(e, d) {
  this.v = e, this.k = d;
}
function _arrayLikeToArray(r, a) {
  (null == a || a > r.length) && (a = r.length);
  for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e];
  return n;
}
function _arrayWithHoles(r) {
  if (Array.isArray(r)) return r;
}
function _iterableToArrayLimit(r, l3) {
  var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
  if (null != t) {
    var e, n, i, u, a = [], f = true, o = false;
    try {
      if (i = (t = t.call(r)).next, 0 === l3) {
        if (Object(t) !== t) return;
        f = false;
      } else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l3); f = true) ;
    } catch (r2) {
      o = true, n = r2;
    } finally {
      try {
        if (!f && null != t.return && (u = t.return(), Object(u) !== u)) return;
      } finally {
        if (o) throw n;
      }
    }
    return a;
  }
}
function _nonIterableRest() {
  throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
}
function _slicedToArray(r, e) {
  return _arrayWithHoles(r) || _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest();
}
function _unsupportedIterableToArray(r, a) {
  if (r) {
    if ("string" == typeof r) return _arrayLikeToArray(r, a);
    var t = {}.toString.call(r).slice(8, -1);
    return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0;
  }
}
function AsyncGenerator(e) {
  var t, n;
  function resume(t2, n2) {
    try {
      var r = e[t2](n2), o = r.value, u = o instanceof _OverloadYield;
      Promise.resolve(u ? o.v : o).then(function(n3) {
        if (u) {
          var i = "return" === t2 && o.k ? t2 : "next";
          if (!o.k || n3.done) return resume(i, n3);
          n3 = e[i](n3).value;
        }
        settle(!!r.done, n3);
      }, function(e2) {
        resume("throw", e2);
      });
    } catch (e2) {
      settle(2, e2);
    }
  }
  function settle(e2, r) {
    2 === e2 ? t.reject(r) : t.resolve({
      value: r,
      done: e2
    }), (t = t.next) ? resume(t.key, t.arg) : n = null;
  }
  this._invoke = function(e2, r) {
    return new Promise(function(o, u) {
      var i = {
        key: e2,
        arg: r,
        resolve: o,
        reject: u,
        next: null
      };
      n ? n = n.next = i : (t = n = i, resume(e2, r));
    });
  }, "function" != typeof e.return && (this.return = void 0);
}
AsyncGenerator.prototype["function" == typeof Symbol && Symbol.asyncIterator || "@@asyncIterator"] = function() {
  return this;
}, AsyncGenerator.prototype.next = function(e) {
  return this._invoke("next", e);
}, AsyncGenerator.prototype.throw = function(e) {
  return this._invoke("throw", e);
}, AsyncGenerator.prototype.return = function(e) {
  return this._invoke("return", e);
};
var entries = Object.entries;
var objectKeys = Object.keys;
var setPrototypeOf = Object.setPrototypeOf;
var isFrozen = Object.isFrozen;
var getPrototypeOf = Object.getPrototypeOf;
var getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
var freeze = Object.freeze;
var seal = Object.seal;
var create = Object.create;
var _ref = typeof Reflect !== "undefined" && Reflect;
var apply = _ref.apply;
var construct = _ref.construct;
if (!freeze) freeze = function freeze2(x2) {
  return x2;
};
if (!seal) seal = function seal2(x2) {
  return x2;
};
if (!apply) apply = function apply2(func, thisArg) {
  for (var _len = arguments.length, args = new Array(_len > 2 ? _len - 2 : 0), _key = 2; _key < _len; _key++) args[_key - 2] = arguments[_key];
  return func.apply(thisArg, args);
};
if (!construct) construct = function construct2(Func) {
  for (var _len2 = arguments.length, args = new Array(_len2 > 1 ? _len2 - 1 : 0), _key2 = 1; _key2 < _len2; _key2++) args[_key2 - 1] = arguments[_key2];
  return new Func(...args);
};
var arrayForEach = unapply(Array.prototype.forEach);
var arrayLastIndexOf = unapply(Array.prototype.lastIndexOf);
var arrayPop = unapply(Array.prototype.pop);
var arrayPush = unapply(Array.prototype.push);
var arraySlice = unapply(Array.prototype.slice);
var arraySplice = unapply(Array.prototype.splice);
var arrayIsArray = Array.isArray;
var setCreate = unconstruct(Set);
var setAdd = unapply(Set.prototype.add);
var setHas = unapply(Set.prototype.has);
var stringToLowerCase = unapply(String.prototype.toLowerCase);
var stringToString = unapply(String.prototype.toString);
var stringMatch = unapply(String.prototype.match);
var stringReplace = unapply(String.prototype.replace);
var stringIndexOf = unapply(String.prototype.indexOf);
var stringTrim = unapply(String.prototype.trim);
var numberToString = unapply(Number.prototype.toString);
var booleanToString = unapply(Boolean.prototype.toString);
var bigintToString = typeof BigInt === "undefined" ? null : unapply(BigInt.prototype.toString);
var symbolToString = typeof Symbol === "undefined" ? null : unapply(Symbol.prototype.toString);
var objectHasOwnProperty = unapply(Object.prototype.hasOwnProperty);
var objectToString = unapply(Object.prototype.toString);
var regExpTestRaw = RegExp.prototype.test;
var regExpTest = function regExpTest2(regExp, value) {
  if (regExp instanceof RegExp) regExp.lastIndex = 0;
  return apply(regExpTestRaw, regExp, [value]);
};
var typeErrorCreate = unconstruct(TypeError);
function unapply(func) {
  return function(thisArg) {
    for (var _len3 = arguments.length, args = new Array(_len3 > 1 ? _len3 - 1 : 0), _key3 = 1; _key3 < _len3; _key3++) args[_key3 - 1] = arguments[_key3];
    return apply(func, thisArg, args);
  };
}
function unconstruct(Func) {
  return function() {
    for (var _len4 = arguments.length, args = new Array(_len4), _key4 = 0; _key4 < _len4; _key4++) args[_key4] = arguments[_key4];
    return construct(Func, args);
  };
}
function addToSet(set, array) {
  let transformCaseFunc = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : stringToLowerCase;
  if (setPrototypeOf) setPrototypeOf(set, null);
  if (!arrayIsArray(array)) return set;
  let l3 = array.length;
  while (l3--) {
    let element = array[l3];
    if (typeof element === "string") {
      const lcElement = transformCaseFunc(element);
      if (lcElement !== element) {
        if (!isFrozen(array)) array[l3] = lcElement;
        element = lcElement;
      }
    }
    set[element] = true;
  }
  return set;
}
function cleanArray(array) {
  for (let index = 0; index < array.length; index++) if (!objectHasOwnProperty(array, index)) array[index] = null;
  return array;
}
function clone(object) {
  const newObject = create(null);
  for (const _ref2 of entries(object)) {
    var _ref3 = _slicedToArray(_ref2, 2);
    const property = _ref3[0];
    const value = _ref3[1];
    if (objectHasOwnProperty(object, property)) {
      if (arrayIsArray(value)) newObject[property] = cleanArray(value);
      else if (value && typeof value === "object" && value.constructor === Object) newObject[property] = clone(value);
      else newObject[property] = value;
    }
  }
  return newObject;
}
function cloneSet(set) {
  const newSet = create(null);
  const keys = objectKeys(set);
  let l3 = keys.length;
  while (l3--) newSet[keys[l3]] = set[keys[l3]];
  return newSet;
}
function stringifyValue(value) {
  switch (typeof value) {
    case "string":
      return value;
    case "number":
      return numberToString(value);
    case "boolean":
      return booleanToString(value);
    case "bigint":
      return bigintToString ? bigintToString(value) : "0";
    case "symbol":
      return symbolToString ? symbolToString(value) : "Symbol()";
    case "undefined":
      return objectToString(value);
    case "function":
    case "object": {
      if (value === null) return objectToString(value);
      const valueAsRecord = value;
      const valueToString = lookupGetter(valueAsRecord, "toString");
      if (typeof valueToString === "function") {
        const stringified = valueToString(valueAsRecord);
        return typeof stringified === "string" ? stringified : objectToString(stringified);
      }
      return objectToString(value);
    }
    default:
      return objectToString(value);
  }
}
function lookupGetter(object, prop) {
  while (object !== null) {
    const desc = getOwnPropertyDescriptor(object, prop);
    if (desc) {
      if (desc.get) return unapply(desc.get);
      if (typeof desc.value === "function") return unapply(desc.value);
    }
    object = getPrototypeOf(object);
  }
  function fallbackValue() {
    return null;
  }
  return fallbackValue;
}
function lookupAccessor(object, prop) {
  while (object !== null) {
    const desc = getOwnPropertyDescriptor(object, prop);
    if (desc) return desc.get ? unapply(desc.get) : null;
    object = getPrototypeOf(object);
  }
  return null;
}
function isRegex(value) {
  if (!value) return false;
  try {
    regExpTest(value, "");
    return true;
  } catch (_unused) {
    return false;
  }
}
var html$1 = freeze([
  "a",
  "abbr",
  "acronym",
  "address",
  "area",
  "article",
  "aside",
  "audio",
  "b",
  "bdi",
  "bdo",
  "big",
  "blink",
  "blockquote",
  "body",
  "br",
  "button",
  "canvas",
  "caption",
  "center",
  "cite",
  "code",
  "col",
  "colgroup",
  "content",
  "data",
  "datalist",
  "dd",
  "decorator",
  "del",
  "details",
  "dfn",
  "dialog",
  "dir",
  "div",
  "dl",
  "dt",
  "element",
  "em",
  "fieldset",
  "figcaption",
  "figure",
  "font",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hgroup",
  "hr",
  "html",
  "i",
  "img",
  "input",
  "ins",
  "kbd",
  "label",
  "legend",
  "li",
  "main",
  "map",
  "mark",
  "marquee",
  "menu",
  "menuitem",
  "meter",
  "nav",
  "nobr",
  "ol",
  "optgroup",
  "option",
  "output",
  "p",
  "picture",
  "pre",
  "progress",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "search",
  "section",
  "select",
  "shadow",
  "slot",
  "small",
  "source",
  "spacer",
  "span",
  "strike",
  "strong",
  "style",
  "sub",
  "summary",
  "sup",
  "table",
  "tbody",
  "td",
  "template",
  "textarea",
  "tfoot",
  "th",
  "thead",
  "time",
  "tr",
  "track",
  "tt",
  "u",
  "ul",
  "var",
  "video",
  "wbr"
]);
var svg$1 = freeze([
  "svg",
  "a",
  "altglyph",
  "altglyphdef",
  "altglyphitem",
  "animatecolor",
  "animatemotion",
  "animatetransform",
  "circle",
  "clippath",
  "defs",
  "desc",
  "ellipse",
  "filter",
  "font",
  "g",
  "glyph",
  "glyphref",
  "hkern",
  "image",
  "line",
  "lineargradient",
  "marker",
  "mask",
  "metadata",
  "mpath",
  "path",
  "pattern",
  "polygon",
  "polyline",
  "radialgradient",
  "rect",
  "stop",
  "style",
  "switch",
  "symbol",
  "text",
  "textpath",
  "title",
  "tref",
  "tspan",
  "view",
  "vkern"
]);
var svgFilters = freeze([
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feImage",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence"
]);
var svgDisallowed = freeze([
  "animate",
  "color-profile",
  "cursor",
  "discard",
  "font-face",
  "font-face-format",
  "font-face-name",
  "font-face-src",
  "font-face-uri",
  "foreignobject",
  "hatch",
  "hatchpath",
  "mesh",
  "meshgradient",
  "meshpatch",
  "meshrow",
  "missing-glyph",
  "script",
  "set",
  "solidcolor",
  "unknown",
  "use"
]);
var mathMl$1 = freeze([
  "math",
  "menclose",
  "merror",
  "mfenced",
  "mfrac",
  "mglyph",
  "mi",
  "mlabeledtr",
  "mmultiscripts",
  "mn",
  "mo",
  "mover",
  "mpadded",
  "mphantom",
  "mroot",
  "mrow",
  "ms",
  "mspace",
  "msqrt",
  "mstyle",
  "msub",
  "msup",
  "msubsup",
  "mtable",
  "mtd",
  "mtext",
  "mtr",
  "munder",
  "munderover",
  "mprescripts"
]);
var mathMlDisallowed = freeze([
  "maction",
  "maligngroup",
  "malignmark",
  "mlongdiv",
  "mscarries",
  "mscarry",
  "msgroup",
  "mstack",
  "msline",
  "msrow",
  "semantics",
  "annotation",
  "annotation-xml",
  "mprescripts",
  "none"
]);
var text = freeze(["#text"]);
var html = freeze([
  "accept",
  "action",
  "align",
  "alt",
  "autocapitalize",
  "autocomplete",
  "autopictureinpicture",
  "autoplay",
  "background",
  "bgcolor",
  "border",
  "capture",
  "cellpadding",
  "cellspacing",
  "checked",
  "cite",
  "class",
  "clear",
  "color",
  "cols",
  "colspan",
  "command",
  "commandfor",
  "controls",
  "controlslist",
  "coords",
  "crossorigin",
  "datetime",
  "decoding",
  "default",
  "dir",
  "disabled",
  "disablepictureinpicture",
  "disableremoteplayback",
  "download",
  "draggable",
  "enctype",
  "enterkeyhint",
  "exportparts",
  "face",
  "for",
  "headers",
  "height",
  "hidden",
  "high",
  "href",
  "hreflang",
  "id",
  "inert",
  "inputmode",
  "integrity",
  "ismap",
  "kind",
  "label",
  "lang",
  "list",
  "loading",
  "loop",
  "low",
  "max",
  "maxlength",
  "media",
  "method",
  "min",
  "minlength",
  "multiple",
  "muted",
  "name",
  "nonce",
  "noshade",
  "novalidate",
  "nowrap",
  "open",
  "optimum",
  "part",
  "pattern",
  "placeholder",
  "playsinline",
  "popover",
  "popovertarget",
  "popovertargetaction",
  "poster",
  "preload",
  "pubdate",
  "radiogroup",
  "readonly",
  "rel",
  "required",
  "rev",
  "reversed",
  "role",
  "rows",
  "rowspan",
  "spellcheck",
  "scope",
  "selected",
  "shape",
  "size",
  "sizes",
  "slot",
  "span",
  "srclang",
  "start",
  "src",
  "srcset",
  "step",
  "style",
  "summary",
  "tabindex",
  "title",
  "translate",
  "type",
  "usemap",
  "valign",
  "value",
  "width",
  "wrap",
  "xmlns"
]);
var svg = freeze([
  "accent-height",
  "accumulate",
  "additive",
  "alignment-baseline",
  "amplitude",
  "ascent",
  "attributename",
  "attributetype",
  "azimuth",
  "basefrequency",
  "baseline-shift",
  "begin",
  "bias",
  "by",
  "class",
  "clip",
  "clippathunits",
  "clip-path",
  "clip-rule",
  "color",
  "color-interpolation",
  "color-interpolation-filters",
  "color-profile",
  "color-rendering",
  "cx",
  "cy",
  "d",
  "dx",
  "dy",
  "diffuseconstant",
  "direction",
  "display",
  "divisor",
  "dominant-baseline",
  "dur",
  "edgemode",
  "elevation",
  "end",
  "exponent",
  "fill",
  "fill-opacity",
  "fill-rule",
  "filter",
  "filterunits",
  "flood-color",
  "flood-opacity",
  "font-family",
  "font-size",
  "font-size-adjust",
  "font-stretch",
  "font-style",
  "font-variant",
  "font-weight",
  "fx",
  "fy",
  "g1",
  "g2",
  "glyph-name",
  "glyphref",
  "gradientunits",
  "gradienttransform",
  "height",
  "href",
  "id",
  "image-rendering",
  "in",
  "in2",
  "intercept",
  "k",
  "k1",
  "k2",
  "k3",
  "k4",
  "kerning",
  "keypoints",
  "keysplines",
  "keytimes",
  "lang",
  "lengthadjust",
  "letter-spacing",
  "kernelmatrix",
  "kernelunitlength",
  "lighting-color",
  "local",
  "marker-end",
  "marker-mid",
  "marker-start",
  "markerheight",
  "markerunits",
  "markerwidth",
  "maskcontentunits",
  "maskunits",
  "max",
  "mask",
  "mask-type",
  "media",
  "method",
  "mode",
  "min",
  "name",
  "numoctaves",
  "offset",
  "operator",
  "opacity",
  "order",
  "orient",
  "orientation",
  "origin",
  "overflow",
  "paint-order",
  "path",
  "pathlength",
  "patterncontentunits",
  "patterntransform",
  "patternunits",
  "pointer-events",
  "points",
  "preservealpha",
  "preserveaspectratio",
  "primitiveunits",
  "r",
  "rx",
  "ry",
  "radius",
  "refx",
  "refy",
  "repeatcount",
  "repeatdur",
  "restart",
  "result",
  "rotate",
  "scale",
  "seed",
  "shape-rendering",
  "slope",
  "specularconstant",
  "specularexponent",
  "spreadmethod",
  "startoffset",
  "stddeviation",
  "stitchtiles",
  "stop-color",
  "stop-opacity",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-opacity",
  "stroke",
  "stroke-width",
  "style",
  "surfacescale",
  "systemlanguage",
  "tabindex",
  "tablevalues",
  "targetx",
  "targety",
  "transform",
  "transform-origin",
  "text-anchor",
  "text-decoration",
  "text-orientation",
  "text-rendering",
  "textlength",
  "type",
  "u1",
  "u2",
  "unicode",
  "values",
  "vector-effect",
  "viewbox",
  "visibility",
  "version",
  "vert-adv-y",
  "vert-origin-x",
  "vert-origin-y",
  "width",
  "word-spacing",
  "wrap",
  "writing-mode",
  "xchannelselector",
  "ychannelselector",
  "x",
  "x1",
  "x2",
  "xmlns",
  "y",
  "y1",
  "y2",
  "z",
  "zoomandpan"
]);
var mathMl = freeze([
  "accent",
  "accentunder",
  "align",
  "bevelled",
  "close",
  "columnalign",
  "columnlines",
  "columnspacing",
  "columnspan",
  "denomalign",
  "depth",
  "dir",
  "display",
  "displaystyle",
  "encoding",
  "fence",
  "frame",
  "height",
  "href",
  "id",
  "largeop",
  "length",
  "linethickness",
  "lquote",
  "lspace",
  "mathbackground",
  "mathcolor",
  "mathsize",
  "mathvariant",
  "maxsize",
  "minsize",
  "movablelimits",
  "notation",
  "numalign",
  "open",
  "rowalign",
  "rowlines",
  "rowspacing",
  "rowspan",
  "rspace",
  "rquote",
  "scriptlevel",
  "scriptminsize",
  "scriptsizemultiplier",
  "selection",
  "separator",
  "separators",
  "stretchy",
  "subscriptshift",
  "supscriptshift",
  "symmetric",
  "voffset",
  "width",
  "xmlns"
]);
var xml = freeze([
  "xlink:href",
  "xml:id",
  "xlink:title",
  "xml:space",
  "xmlns:xlink"
]);
var MUSTACHE_EXPR = seal(/{{[\w\W]*|^[\w\W]*}}/g);
var ERB_EXPR = seal(/<%[\w\W]*|^[\w\W]*%>/g);
var TMPLIT_EXPR = seal(/\${[\w\W]*/g);
var TMPL_MARKER_SERIALIZED = seal(/{{|}}|\${|<%|%>|&lt;%|%&gt;/);
var DATA_ATTR = seal(/^data-[\-\w.\u00B7-\uFFFF]+$/);
var ARIA_ATTR = seal(/^aria-[\-\w]+$/);
var IS_ALLOWED_URI = seal(/^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i);
var IS_SCRIPT_OR_DATA = seal(/^(?:\w+script|data):/i);
var ATTR_WHITESPACE = seal(/[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g);
var DOCTYPE_NAME = seal(/^html$/i);
var CUSTOM_ELEMENT = seal(/^[a-z][.\w]*(-[.\w]+)+$/i);
var ELEMENT_MARKUP_PROBE = seal(/<[/\w!]/g);
var COMMENT_MARKUP_PROBE = seal(/<[/\w]/g);
var FALLBACK_TAG_CLOSE = seal(/<\/no(script|embed|frames)/i);
var SELF_CLOSING_TAG = seal(/\/>/i);
var ATTR_VALUE_BREAKOUT = seal(/((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i);
var LEADING_WHITESPACE = seal(/^[\r\n\t ]+/);
var NODE_TYPE = {
  element: 1,
  text: 3,
  processingInstruction: 7,
  comment: 8,
  document: 9,
  documentFragment: 11
};
var LITERAL_TEXT_ELEMENTS = freeze(addToSet({}, [
  "style",
  "script",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "plaintext",
  "noscript"
]));
var getGlobal = function getGlobal2() {
  return typeof window === "undefined" ? null : window;
};
var _createTrustedTypesPolicy = function _createTrustedTypesPolicy2(trustedTypes, purifyHostElement) {
  if (typeof trustedTypes !== "object" || typeof trustedTypes.createPolicy !== "function") return null;
  let suffix = null;
  const ATTR_NAME = "data-tt-policy-suffix";
  if (purifyHostElement && purifyHostElement.hasAttribute(ATTR_NAME)) suffix = purifyHostElement.getAttribute(ATTR_NAME);
  const policyName = "dompurify" + (suffix ? "#" + suffix : "");
  try {
    return trustedTypes.createPolicy(policyName, {
      createHTML(html2) {
        return html2;
      },
      createScriptURL(scriptUrl) {
        return scriptUrl;
      }
    });
  } catch (_2) {
    console.warn("TrustedTypes policy " + policyName + " could not be created.");
    return null;
  }
};
var _createHooksMap = function _createHooksMap2() {
  return {
    afterSanitizeAttributes: [],
    afterSanitizeElements: [],
    afterSanitizeShadowDOM: [],
    beforeSanitizeAttributes: [],
    beforeSanitizeElements: [],
    beforeSanitizeShadowDOM: [],
    uponSanitizeAttribute: [],
    uponSanitizeElement: [],
    uponSanitizeShadowNode: []
  };
};
var _resolveSetOption = function _resolveSetOption2(cfg, key, fallback, options) {
  return objectHasOwnProperty(cfg, key) && arrayIsArray(cfg[key]) ? addToSet(options.base ? cloneSet(options.base) : {}, cfg[key], options.transform) : fallback;
};
var _resolveObjectOption = function _resolveObjectOption2(cfg, key, fallback) {
  const value = objectHasOwnProperty(cfg, key) ? cfg[key] : void 0;
  return value && typeof value === "object" ? clone(value) : fallback;
};
function createDOMPurify() {
  let window2 = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : getGlobal();
  const DOMPurify = (root) => createDOMPurify(root);
  DOMPurify.version = "3.4.18";
  DOMPurify.removed = [];
  if (!window2 || !window2.document || window2.document.nodeType !== NODE_TYPE.document || !window2.Element) {
    DOMPurify.isSupported = false;
    return DOMPurify;
  }
  let document2 = window2.document;
  const originalDocument = document2;
  const currentScript = originalDocument.currentScript;
  const HTMLTemplateElement = window2.HTMLTemplateElement, Node2 = window2.Node, Element2 = window2.Element, NodeFilter = window2.NodeFilter, DOMParser = window2.DOMParser, trustedTypes = window2.trustedTypes;
  const ElementPrototype = Element2.prototype;
  const cloneNode = lookupGetter(ElementPrototype, "cloneNode");
  const remove = lookupGetter(ElementPrototype, "remove");
  const removeAttributeNode = lookupGetter(ElementPrototype, "removeAttributeNode");
  const getNextSibling = lookupGetter(ElementPrototype, "nextSibling");
  const getChildNodes = lookupGetter(ElementPrototype, "childNodes");
  const getParentNode = lookupGetter(ElementPrototype, "parentNode");
  const getShadowRoot = lookupGetter(ElementPrototype, "shadowRoot");
  const getAttributes = lookupGetter(ElementPrototype, "attributes");
  const getNodeType = Node2 && Node2.prototype ? lookupGetter(Node2.prototype, "nodeType") : null;
  const getNodeName = Node2 && Node2.prototype ? lookupGetter(Node2.prototype, "nodeName") : null;
  const getOwnerDocument = Node2 && Node2.prototype ? lookupGetter(Node2.prototype, "ownerDocument") : null;
  const _readNodeType = function _readNodeType2(node) {
    return getNodeType ? getNodeType(node) : node.nodeType;
  };
  const _readNodeName = function _readNodeName2(node) {
    return getNodeName ? getNodeName(node) : node.nodeName;
  };
  const getNamespaceURI = lookupAccessor(ElementPrototype, "namespaceURI");
  const _readNamespaceURI = function _readNamespaceURI2(element) {
    return getNamespaceURI ? getNamespaceURI(element) : element.namespaceURI;
  };
  if (typeof HTMLTemplateElement === "function") {
    const template = document2.createElement("template");
    if (template.content && template.content.ownerDocument) document2 = template.content.ownerDocument;
  }
  let trustedTypesPolicy;
  let emptyHTML = "";
  let defaultTrustedTypesPolicy;
  let defaultTrustedTypesPolicyResolved = false;
  let IN_TRUSTED_TYPES_POLICY = 0;
  const _assertNotInTrustedTypesPolicy = function _assertNotInTrustedTypesPolicy2() {
    if (IN_TRUSTED_TYPES_POLICY > 0) throw typeErrorCreate('A configured TRUSTED_TYPES_POLICY callback (createHTML or createScriptURL) must not call DOMPurify.sanitize, as that causes infinite recursion. Do not pass a policy whose callbacks wrap DOMPurify as TRUSTED_TYPES_POLICY; see the "DOMPurify and Trusted Types" section of the README.');
  };
  const _createTrustedHTML = function _createTrustedHTML2(html2) {
    _assertNotInTrustedTypesPolicy();
    IN_TRUSTED_TYPES_POLICY++;
    try {
      return trustedTypesPolicy.createHTML(html2);
    } finally {
      IN_TRUSTED_TYPES_POLICY--;
    }
  };
  const _signOutput = function _signOutput2(html2) {
    return trustedTypesPolicy && RETURN_TRUSTED_TYPE ? _createTrustedHTML(html2) : html2;
  };
  const _createTrustedScriptURL = function _createTrustedScriptURL2(scriptUrl) {
    _assertNotInTrustedTypesPolicy();
    IN_TRUSTED_TYPES_POLICY++;
    try {
      return trustedTypesPolicy.createScriptURL(scriptUrl);
    } finally {
      IN_TRUSTED_TYPES_POLICY--;
    }
  };
  const _getDefaultTrustedTypesPolicy = function _getDefaultTrustedTypesPolicy2() {
    if (!defaultTrustedTypesPolicyResolved) {
      defaultTrustedTypesPolicy = _createTrustedTypesPolicy(trustedTypes, currentScript);
      defaultTrustedTypesPolicyResolved = true;
    }
    return defaultTrustedTypesPolicy;
  };
  const _document = document2, implementation = _document.implementation, createNodeIterator = _document.createNodeIterator, createDocumentFragment = _document.createDocumentFragment, getElementsByTagName = _document.getElementsByTagName;
  const importNode = originalDocument.importNode;
  let hooks = _createHooksMap();
  DOMPurify.isSupported = typeof entries === "function" && typeof getParentNode === "function" && implementation && implementation.createHTMLDocument !== void 0;
  const MUSTACHE_EXPR$1 = MUSTACHE_EXPR, ERB_EXPR$1 = ERB_EXPR, TMPLIT_EXPR$1 = TMPLIT_EXPR, DATA_ATTR$1 = DATA_ATTR, ARIA_ATTR$1 = ARIA_ATTR, IS_SCRIPT_OR_DATA$1 = IS_SCRIPT_OR_DATA, ATTR_WHITESPACE$1 = ATTR_WHITESPACE, CUSTOM_ELEMENT$1 = CUSTOM_ELEMENT;
  let IS_ALLOWED_URI$1 = IS_ALLOWED_URI;
  let ALLOWED_TAGS = null;
  const DEFAULT_ALLOWED_TAGS = addToSet({}, [
    ...html$1,
    ...svg$1,
    ...svgFilters,
    ...mathMl$1,
    ...text
  ]);
  let ALLOWED_ATTR = null;
  const DEFAULT_ALLOWED_ATTR = addToSet({}, [
    ...html,
    ...svg,
    ...mathMl,
    ...xml
  ]);
  let CUSTOM_ELEMENT_HANDLING = null;
  let FORBID_TAGS = null;
  let FORBID_ATTR = null;
  const EXTRA_ELEMENT_HANDLING = Object.seal(create(null, {
    tagCheck: {
      writable: true,
      configurable: false,
      enumerable: true,
      value: null
    },
    attributeCheck: {
      writable: true,
      configurable: false,
      enumerable: true,
      value: null
    }
  }));
  let ALLOW_ARIA_ATTR = true;
  let ALLOW_DATA_ATTR = true;
  let ALLOW_UNKNOWN_PROTOCOLS = false;
  let ALLOW_SELF_CLOSE_IN_ATTR = true;
  let SAFE_FOR_TEMPLATES = false;
  let SAFE_FOR_XML = true;
  let WHOLE_DOCUMENT = false;
  let SET_CONFIG = false;
  let SET_CONFIG_ALLOWED_TAGS = null;
  let SET_CONFIG_ALLOWED_ATTR = null;
  let FORCE_BODY = false;
  let RETURN_DOM = false;
  let RETURN_DOM_FRAGMENT = false;
  let RETURN_TRUSTED_TYPE = false;
  let SANITIZE_DOM = true;
  let SANITIZE_NAMED_PROPS = false;
  const SANITIZE_NAMED_PROPS_PREFIX = "user-content-";
  let KEEP_CONTENT = true;
  let IN_PLACE = false;
  let IN_PLACE_VISITED = null;
  let USE_PROFILES = false;
  let FORBID_CONTENTS = null;
  const DEFAULT_FORBID_CONTENTS = addToSet({}, [
    "annotation-xml",
    "audio",
    "colgroup",
    "desc",
    "foreignobject",
    "head",
    "iframe",
    "math",
    "mi",
    "mn",
    "mo",
    "ms",
    "mtext",
    "noembed",
    "noframes",
    "noscript",
    "plaintext",
    "script",
    "selectedcontent",
    "style",
    "svg",
    "template",
    "thead",
    "title",
    "video",
    "xmp"
  ]);
  let DATA_URI_TAGS = null;
  const DEFAULT_DATA_URI_TAGS = addToSet({}, [
    "audio",
    "video",
    "img",
    "source",
    "image",
    "track"
  ]);
  let URI_SAFE_ATTRIBUTES = null;
  const DEFAULT_URI_SAFE_ATTRIBUTES = addToSet({}, [
    "alt",
    "class",
    "for",
    "id",
    "label",
    "name",
    "pattern",
    "placeholder",
    "role",
    "summary",
    "title",
    "value",
    "style",
    "xmlns"
  ]);
  const MATHML_NAMESPACE = "http://www.w3.org/1998/Math/MathML";
  const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
  let NAMESPACE = HTML_NAMESPACE;
  let IS_EMPTY_INPUT = false;
  let ALLOWED_NAMESPACES = null;
  const DEFAULT_ALLOWED_NAMESPACES = addToSet({}, [
    MATHML_NAMESPACE,
    SVG_NAMESPACE,
    HTML_NAMESPACE
  ], stringToString);
  const DEFAULT_MATHML_TEXT_INTEGRATION_POINTS = freeze(addToSet({}, [
    "mi",
    "mo",
    "mn",
    "ms",
    "mtext"
  ]));
  let MATHML_TEXT_INTEGRATION_POINTS = null;
  const DEFAULT_HTML_INTEGRATION_POINTS = freeze(addToSet({}, ["annotation-xml"]));
  let HTML_INTEGRATION_POINTS = null;
  const DEFAULT_CUSTOM_ELEMENT_HANDLING = freeze(create(null));
  const COMMON_SVG_AND_HTML_ELEMENTS = addToSet({}, [
    "title",
    "style",
    "font",
    "a",
    "script"
  ]);
  let PARSER_MEDIA_TYPE = null;
  const SUPPORTED_PARSER_MEDIA_TYPES = ["application/xhtml+xml", "text/html"];
  const DEFAULT_PARSER_MEDIA_TYPE = "text/html";
  let transformCaseFunc = null;
  let CONFIG = null;
  const formElement = document2.createElement("form");
  const isRegexOrFunction = function isRegexOrFunction2(testValue) {
    return testValue instanceof RegExp || testValue instanceof Function;
  };
  const _parseConfig = function _parseConfig2() {
    let cfg = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
    if (!cfg || typeof cfg !== "object") cfg = {};
    cfg = clone(cfg);
    PARSER_MEDIA_TYPE = SUPPORTED_PARSER_MEDIA_TYPES.indexOf(cfg.PARSER_MEDIA_TYPE) === -1 ? DEFAULT_PARSER_MEDIA_TYPE : cfg.PARSER_MEDIA_TYPE;
    transformCaseFunc = PARSER_MEDIA_TYPE === "application/xhtml+xml" ? stringToString : stringToLowerCase;
    ALLOWED_TAGS = _resolveSetOption(cfg, "ALLOWED_TAGS", DEFAULT_ALLOWED_TAGS, { transform: transformCaseFunc });
    ALLOWED_ATTR = _resolveSetOption(cfg, "ALLOWED_ATTR", DEFAULT_ALLOWED_ATTR, { transform: transformCaseFunc });
    ALLOWED_NAMESPACES = _resolveSetOption(cfg, "ALLOWED_NAMESPACES", DEFAULT_ALLOWED_NAMESPACES, { transform: stringToString });
    URI_SAFE_ATTRIBUTES = _resolveSetOption(cfg, "ADD_URI_SAFE_ATTR", DEFAULT_URI_SAFE_ATTRIBUTES, {
      transform: transformCaseFunc,
      base: DEFAULT_URI_SAFE_ATTRIBUTES
    });
    DATA_URI_TAGS = _resolveSetOption(cfg, "ADD_DATA_URI_TAGS", DEFAULT_DATA_URI_TAGS, {
      transform: transformCaseFunc,
      base: DEFAULT_DATA_URI_TAGS
    });
    FORBID_CONTENTS = _resolveSetOption(cfg, "FORBID_CONTENTS", DEFAULT_FORBID_CONTENTS, { transform: transformCaseFunc });
    FORBID_TAGS = _resolveSetOption(cfg, "FORBID_TAGS", create(null), { transform: transformCaseFunc });
    FORBID_ATTR = _resolveSetOption(cfg, "FORBID_ATTR", create(null), { transform: transformCaseFunc });
    USE_PROFILES = objectHasOwnProperty(cfg, "USE_PROFILES") ? cfg.USE_PROFILES && typeof cfg.USE_PROFILES === "object" ? clone(cfg.USE_PROFILES) : cfg.USE_PROFILES : false;
    ALLOW_ARIA_ATTR = cfg.ALLOW_ARIA_ATTR !== false;
    ALLOW_DATA_ATTR = cfg.ALLOW_DATA_ATTR !== false;
    ALLOW_UNKNOWN_PROTOCOLS = cfg.ALLOW_UNKNOWN_PROTOCOLS || false;
    ALLOW_SELF_CLOSE_IN_ATTR = cfg.ALLOW_SELF_CLOSE_IN_ATTR !== false;
    SAFE_FOR_TEMPLATES = cfg.SAFE_FOR_TEMPLATES || false;
    SAFE_FOR_XML = cfg.SAFE_FOR_XML !== false;
    WHOLE_DOCUMENT = cfg.WHOLE_DOCUMENT || false;
    RETURN_DOM = cfg.RETURN_DOM || false;
    RETURN_DOM_FRAGMENT = cfg.RETURN_DOM_FRAGMENT || false;
    RETURN_TRUSTED_TYPE = cfg.RETURN_TRUSTED_TYPE || false;
    FORCE_BODY = cfg.FORCE_BODY || false;
    SANITIZE_DOM = cfg.SANITIZE_DOM !== false;
    SANITIZE_NAMED_PROPS = cfg.SANITIZE_NAMED_PROPS || false;
    KEEP_CONTENT = cfg.KEEP_CONTENT !== false;
    IN_PLACE = cfg.IN_PLACE || false;
    IS_ALLOWED_URI$1 = isRegex(cfg.ALLOWED_URI_REGEXP) ? cfg.ALLOWED_URI_REGEXP : IS_ALLOWED_URI;
    NAMESPACE = typeof cfg.NAMESPACE === "string" ? cfg.NAMESPACE : HTML_NAMESPACE;
    MATHML_TEXT_INTEGRATION_POINTS = _resolveObjectOption(cfg, "MATHML_TEXT_INTEGRATION_POINTS", DEFAULT_MATHML_TEXT_INTEGRATION_POINTS);
    HTML_INTEGRATION_POINTS = _resolveObjectOption(cfg, "HTML_INTEGRATION_POINTS", DEFAULT_HTML_INTEGRATION_POINTS);
    const customElementHandling = _resolveObjectOption(cfg, "CUSTOM_ELEMENT_HANDLING", DEFAULT_CUSTOM_ELEMENT_HANDLING);
    CUSTOM_ELEMENT_HANDLING = create(null);
    if (objectHasOwnProperty(customElementHandling, "tagNameCheck") && isRegexOrFunction(customElementHandling.tagNameCheck)) CUSTOM_ELEMENT_HANDLING.tagNameCheck = customElementHandling.tagNameCheck;
    if (objectHasOwnProperty(customElementHandling, "attributeNameCheck") && isRegexOrFunction(customElementHandling.attributeNameCheck)) CUSTOM_ELEMENT_HANDLING.attributeNameCheck = customElementHandling.attributeNameCheck;
    if (objectHasOwnProperty(customElementHandling, "allowCustomizedBuiltInElements") && typeof customElementHandling.allowCustomizedBuiltInElements === "boolean") CUSTOM_ELEMENT_HANDLING.allowCustomizedBuiltInElements = customElementHandling.allowCustomizedBuiltInElements;
    seal(CUSTOM_ELEMENT_HANDLING);
    if (SAFE_FOR_TEMPLATES) ALLOW_DATA_ATTR = false;
    if (RETURN_DOM_FRAGMENT) RETURN_DOM = true;
    if (USE_PROFILES) {
      if ((objectHasOwnProperty(cfg, "ALLOWED_TAGS") || objectHasOwnProperty(cfg, "ALLOWED_ATTR")) && typeof console !== "undefined" && typeof console.warn === "function") console.warn("DOMPurify: USE_PROFILES overrides ALLOWED_TAGS and ALLOWED_ATTR. Do not use these options together.");
      ALLOWED_TAGS = addToSet({}, text);
      ALLOWED_ATTR = create(null);
      if (USE_PROFILES.html === true) {
        addToSet(ALLOWED_TAGS, html$1);
        addToSet(ALLOWED_ATTR, html);
      }
      if (USE_PROFILES.svg === true) {
        addToSet(ALLOWED_TAGS, svg$1);
        addToSet(ALLOWED_ATTR, svg);
        addToSet(ALLOWED_ATTR, xml);
      }
      if (USE_PROFILES.svgFilters === true) {
        addToSet(ALLOWED_TAGS, svgFilters);
        addToSet(ALLOWED_ATTR, svg);
        addToSet(ALLOWED_ATTR, xml);
      }
      if (USE_PROFILES.mathMl === true) {
        addToSet(ALLOWED_TAGS, mathMl$1);
        addToSet(ALLOWED_ATTR, mathMl);
        addToSet(ALLOWED_ATTR, xml);
      }
    }
    EXTRA_ELEMENT_HANDLING.tagCheck = null;
    EXTRA_ELEMENT_HANDLING.attributeCheck = null;
    if (objectHasOwnProperty(cfg, "ADD_TAGS")) {
      if (typeof cfg.ADD_TAGS === "function") EXTRA_ELEMENT_HANDLING.tagCheck = cfg.ADD_TAGS;
      else if (arrayIsArray(cfg.ADD_TAGS)) {
        if (ALLOWED_TAGS === DEFAULT_ALLOWED_TAGS) ALLOWED_TAGS = cloneSet(ALLOWED_TAGS);
        addToSet(ALLOWED_TAGS, cfg.ADD_TAGS, transformCaseFunc);
      }
    }
    if (objectHasOwnProperty(cfg, "ADD_ATTR")) {
      if (typeof cfg.ADD_ATTR === "function") EXTRA_ELEMENT_HANDLING.attributeCheck = cfg.ADD_ATTR;
      else if (arrayIsArray(cfg.ADD_ATTR)) {
        if (ALLOWED_ATTR === DEFAULT_ALLOWED_ATTR) ALLOWED_ATTR = cloneSet(ALLOWED_ATTR);
        addToSet(ALLOWED_ATTR, cfg.ADD_ATTR, transformCaseFunc);
      }
    }
    if (objectHasOwnProperty(cfg, "ADD_FORBID_CONTENTS") && arrayIsArray(cfg.ADD_FORBID_CONTENTS)) {
      if (FORBID_CONTENTS === DEFAULT_FORBID_CONTENTS) FORBID_CONTENTS = cloneSet(FORBID_CONTENTS);
      addToSet(FORBID_CONTENTS, cfg.ADD_FORBID_CONTENTS, transformCaseFunc);
    }
    if (KEEP_CONTENT) ALLOWED_TAGS["#text"] = true;
    if (WHOLE_DOCUMENT) addToSet(ALLOWED_TAGS, [
      "html",
      "head",
      "body"
    ]);
    if (ALLOWED_TAGS.table) {
      ALLOWED_TAGS.tbody = true;
      delete FORBID_TAGS.tbody;
    }
    if (cfg.TRUSTED_TYPES_POLICY) {
      if (typeof cfg.TRUSTED_TYPES_POLICY.createHTML !== "function") throw typeErrorCreate('TRUSTED_TYPES_POLICY configuration option must provide a "createHTML" hook.');
      if (typeof cfg.TRUSTED_TYPES_POLICY.createScriptURL !== "function") throw typeErrorCreate('TRUSTED_TYPES_POLICY configuration option must provide a "createScriptURL" hook.');
      const previousTrustedTypesPolicy = trustedTypesPolicy;
      trustedTypesPolicy = cfg.TRUSTED_TYPES_POLICY;
      try {
        emptyHTML = _createTrustedHTML("");
      } catch (error) {
        trustedTypesPolicy = previousTrustedTypesPolicy;
        throw error;
      }
    } else if (cfg.TRUSTED_TYPES_POLICY === null) {
      trustedTypesPolicy = void 0;
      emptyHTML = "";
    } else {
      if (trustedTypesPolicy === void 0) trustedTypesPolicy = _getDefaultTrustedTypesPolicy();
      if (trustedTypesPolicy && typeof emptyHTML === "string") emptyHTML = _createTrustedHTML("");
    }
    CONFIG = freeze(cfg);
  };
  const ALL_SVG_TAGS = addToSet({}, [
    ...svg$1,
    ...svgFilters,
    ...svgDisallowed
  ]);
  const ALL_MATHML_TAGS = addToSet({}, [...mathMl$1, ...mathMlDisallowed]);
  const _checkSvgNamespace = function _checkSvgNamespace2(tagName, parentNamespace, parentTagName) {
    if (parentNamespace === HTML_NAMESPACE) return tagName === "svg";
    if (parentNamespace === MATHML_NAMESPACE) return tagName === "svg" && (parentTagName === "annotation-xml" || MATHML_TEXT_INTEGRATION_POINTS[parentTagName]);
    return Boolean(ALL_SVG_TAGS[tagName]);
  };
  const _checkMathMlNamespace = function _checkMathMlNamespace2(tagName, parentNamespace, parentTagName) {
    if (parentNamespace === HTML_NAMESPACE) return tagName === "math";
    if (parentNamespace === SVG_NAMESPACE) return tagName === "math" && HTML_INTEGRATION_POINTS[parentTagName];
    return Boolean(ALL_MATHML_TAGS[tagName]);
  };
  const _checkHtmlNamespace = function _checkHtmlNamespace2(tagName, parentNamespace, parentTagName) {
    if (parentNamespace === SVG_NAMESPACE && !HTML_INTEGRATION_POINTS[parentTagName]) return false;
    if (parentNamespace === MATHML_NAMESPACE && !MATHML_TEXT_INTEGRATION_POINTS[parentTagName]) return false;
    return !ALL_MATHML_TAGS[tagName] && (COMMON_SVG_AND_HTML_ELEMENTS[tagName] || !ALL_SVG_TAGS[tagName]);
  };
  const _checkValidNamespace = function _checkValidNamespace2(element) {
    const elementNamespace = _readNamespaceURI(element);
    const tagName = stringToLowerCase(_readNodeName(element));
    const parentNode = getParentNode(element);
    let parentNamespace = NAMESPACE;
    let parentTagName = "template";
    if (parentNode && _readNodeType(parentNode) === NODE_TYPE.element) {
      parentNamespace = _readNamespaceURI(parentNode);
      parentTagName = stringToLowerCase(_readNodeName(parentNode));
    }
    if (!ALLOWED_NAMESPACES[elementNamespace]) return false;
    if (elementNamespace === SVG_NAMESPACE) return _checkSvgNamespace(tagName, parentNamespace, parentTagName);
    if (elementNamespace === MATHML_NAMESPACE) return _checkMathMlNamespace(tagName, parentNamespace, parentTagName);
    if (elementNamespace === HTML_NAMESPACE) return _checkHtmlNamespace(tagName, parentNamespace, parentTagName);
    return PARSER_MEDIA_TYPE === "application/xhtml+xml";
  };
  const _forceRemove = function _forceRemove2(node) {
    arrayPush(DOMPurify.removed, { element: node });
    try {
      getParentNode(node).removeChild(node);
    } catch (_2) {
      remove(node);
      if (!getParentNode(node)) throw typeErrorCreate("a node selected for removal could not be detached from its tree and cannot be safely returned; refusing to sanitize in place");
    }
  };
  const _stripAttributeNode = function _stripAttributeNode2(element, attribute, name) {
    try {
      removeAttributeNode(element, attribute);
    } catch (_2) {
      try {
        element.removeAttribute(name);
      } catch (_3) {
      }
    }
  };
  const _neutralizeRoot = function _neutralizeRoot2(root) {
    _neutralizeSubtree(root);
    const childNodes = getChildNodes(root);
    if (childNodes) arrayForEach(arraySlice(childNodes), (child) => {
      try {
        remove(child);
      } catch (_2) {
      }
    });
    if (_readNodeType(root) === NODE_TYPE.element) _stripAttributes(root, false);
  };
  const _removeAttribute = function _removeAttribute2(name, element, attr) {
    if (!attr) try {
      attr = element.getAttributeNode(name);
    } catch (_2) {
      attr = null;
    }
    arrayPush(DOMPurify.removed, {
      attribute: attr || null,
      from: element
    });
    if (attr) _stripAttributeNode(element, attr, name);
    else try {
      element.removeAttribute(name);
    } catch (_2) {
    }
    if (name === "is") {
      if (RETURN_DOM || RETURN_DOM_FRAGMENT) try {
        _forceRemove(element);
      } catch (_2) {
      }
      else try {
        element.setAttribute(name, "");
      } catch (_2) {
      }
    }
  };
  const _stripAttributes = function _stripAttributes2(element, keepAllowed) {
    const attributes = getAttributes(element);
    if (!attributes) return;
    for (let i = attributes.length - 1; i >= 0; --i) {
      const attribute = attributes[i];
      const name = attribute && attribute.name;
      if (typeof name === "string" && !(keepAllowed && ALLOWED_ATTR[transformCaseFunc(name)])) _stripAttributeNode(element, attribute, name);
    }
  };
  const _walkTree = function _walkTree2(root, visit) {
    let intoShadow = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : false;
    const stack = [root];
    while (stack.length > 0) {
      const node = stack.pop();
      if (visit(node) === false) continue;
      if (intoShadow && _readNodeType(node) === NODE_TYPE.element) {
        const shadowRoot = getShadowRoot(node);
        if (_isDocumentFragment(shadowRoot)) stack.push(shadowRoot);
      }
      const childNodes = getChildNodes(node);
      if (childNodes) for (let i = childNodes.length - 1; i >= 0; --i) stack.push(childNodes[i]);
    }
  };
  const _neutralizeSubtree = function _neutralizeSubtree2(root) {
    _walkTree(root, (node) => {
      if (_readNodeType(node) === NODE_TYPE.element) _stripAttributes(node, true);
    });
  };
  const _collectLiveNodes = function _collectLiveNodes2(root) {
    const nodes = [];
    _walkTree(root, (node) => {
      nodes.push(node);
    }, true);
    return nodes;
  };
  const _neutralizeEscapedElements = function _neutralizeEscapedElements2(root, before) {
    const reachable = setCreate();
    arrayForEach(_collectLiveNodes(root), (node) => {
      if (_readNodeType(node) === NODE_TYPE.element) setAdd(reachable, node);
    });
    arrayForEach(before, (node) => {
      if (_readNodeType(node) === NODE_TYPE.element && !setHas(reachable, node)) _stripAttributes(node, true);
    });
  };
  const _neutralizeDiscarded = function _neutralizeDiscarded2(root, before) {
    let rootRemoved = false;
    arrayForEach(DOMPurify.removed, (entry) => {
      if (entry.element) {
        rootRemoved = rootRemoved || entry.element === root;
        _neutralizeSubtree(entry.element);
      }
    });
    _neutralizeEscapedElements(root, before);
    return rootRemoved;
  };
  const MAX_UNVISITED_ROUNDS = 8;
  const _sanitizeUnvisitedNodes = function _sanitizeUnvisitedNodes2(root, before) {
    const visited = IN_PLACE_VISITED;
    let original = null;
    const getOriginal = () => {
      if (!original) {
        original = setCreate();
        arrayForEach(before, (beforeNode) => {
          setAdd(original, beforeNode);
        });
      }
      return original;
    };
    for (let round = 0; ; round++) {
      const live = _collectLiveNodes(root);
      const containers = [root];
      let pending = false;
      arrayForEach(live, (node) => {
        if (_readNodeType(node) === NODE_TYPE.documentFragment) arrayPush(containers, node);
        else if (!pending && !setHas(visited, node)) pending = setHas(getOriginal(), node);
      });
      if (!pending) return;
      if (round >= MAX_UNVISITED_ROUNDS) throw typeErrorCreate("the tree kept changing during in-place sanitization; refusing to return it");
      arrayForEach(containers, (container, index) => {
        _sanitizeUnvisitedIn(container, index > 0, root, getOriginal());
      });
    }
  };
  const _sanitizeUnvisitedIn = function _sanitizeUnvisitedIn2(container, inShadow, root, original) {
    const iterator = _createNodeIterator(container);
    let node;
    while (node = iterator.nextNode()) {
      if (!setHas(original, node) || setHas(IN_PLACE_VISITED, node)) continue;
      if (inShadow) _executeHooks(hooks.uponSanitizeShadowNode, node, null);
      _sanitizeNode(node, root);
    }
  };
  const _markVisited = function _markVisited2(node) {
    if (IN_PLACE_VISITED) setAdd(IN_PLACE_VISITED, node);
  };
  const _isPatchLinkageAttribute = function _isPatchLinkageAttribute2(lcName, lcTag) {
    if (!SAFE_FOR_XML) return false;
    if (lcName === "patchsrc") return true;
    return lcName === "for" && lcTag !== "label" && lcTag !== "output";
  };
  const _neutralizePatchLinkage = function _neutralizePatchLinkage2(root) {
    if (!SAFE_FOR_XML) return;
    _walkTree(root, (node) => {
      const nodeType = _readNodeType(node);
      if (nodeType === NODE_TYPE.processingInstruction || nodeType === NODE_TYPE.comment && regExpTest(COMMENT_MARKUP_PROBE, node.data)) {
        try {
          remove(node);
        } catch (_2) {
        }
        return false;
      }
      if (nodeType === NODE_TYPE.element) {
        const element = node;
        const lcTag = transformCaseFunc(_readNodeName(node));
        try {
          if (element.hasAttribute && element.hasAttribute("patchsrc")) element.removeAttribute("patchsrc");
          if (element.hasAttribute && element.hasAttribute("for") && _isPatchLinkageAttribute("for", lcTag)) element.removeAttribute("for");
        } catch (_2) {
        }
      }
      return true;
    });
  };
  const _initDocument = function _initDocument2(dirty) {
    let doc = null;
    let leadingWhitespace = null;
    if (FORCE_BODY) dirty = "<remove></remove>" + dirty;
    else {
      const matches = stringMatch(dirty, LEADING_WHITESPACE);
      leadingWhitespace = matches && matches[0];
    }
    if (PARSER_MEDIA_TYPE === "application/xhtml+xml" && NAMESPACE === HTML_NAMESPACE) dirty = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' + dirty + "</body></html>";
    const dirtyPayload = trustedTypesPolicy ? _createTrustedHTML(dirty) : dirty;
    if (NAMESPACE === HTML_NAMESPACE) try {
      doc = new DOMParser().parseFromString(dirtyPayload, PARSER_MEDIA_TYPE);
    } catch (_2) {
    }
    if (!doc || !doc.documentElement) {
      doc = implementation.createDocument(NAMESPACE, "template", null);
      try {
        doc.documentElement.innerHTML = IS_EMPTY_INPUT ? emptyHTML : dirtyPayload;
      } catch (_2) {
      }
    }
    const body = doc.body || doc.documentElement;
    if (dirty && leadingWhitespace) body.insertBefore(document2.createTextNode(leadingWhitespace), body.childNodes[0] || null);
    if (NAMESPACE === HTML_NAMESPACE) return getElementsByTagName.call(doc, WHOLE_DOCUMENT ? "html" : "body")[0];
    return WHOLE_DOCUMENT ? doc.documentElement : body;
  };
  const _createNodeIterator = function _createNodeIterator2(root) {
    let characterDataOnly = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : false;
    const doc = getOwnerDocument ? getOwnerDocument(root) : root.ownerDocument;
    return createNodeIterator.call(doc || root, root, (characterDataOnly ? 0 : NodeFilter.SHOW_ELEMENT) | NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_TEXT | NodeFilter.SHOW_PROCESSING_INSTRUCTION | NodeFilter.SHOW_CDATA_SECTION, null);
  };
  const _stripTemplateExpressions = function _stripTemplateExpressions2(value) {
    value = stringReplace(value, MUSTACHE_EXPR$1, " ");
    value = stringReplace(value, ERB_EXPR$1, " ");
    value = stringReplace(value, TMPLIT_EXPR$1, " ");
    return value;
  };
  const _scrubTemplateExpressions2 = function _scrubTemplateExpressions(node) {
    var _node$querySelectorAl;
    _scrubOwnCharacterData(node);
    const templates = (_node$querySelectorAl = node.querySelectorAll) === null || _node$querySelectorAl === void 0 ? void 0 : _node$querySelectorAl.call(node, "template");
    if (templates) arrayForEach(templates, (tmpl) => {
      if (_isDocumentFragment(tmpl.content)) _scrubTemplateExpressions2(tmpl.content);
    });
  };
  const _scrubOwnCharacterData = function _scrubOwnCharacterData2(node) {
    node.normalize();
    const walker = _createNodeIterator(node, true);
    let currentNode = walker.nextNode();
    while (currentNode) {
      currentNode.data = _stripTemplateExpressions(currentNode.data);
      currentNode = walker.nextNode();
    }
  };
  const _isClobbered = function _isClobbered2(element) {
    const realTagName = getNodeName ? getNodeName(element) : null;
    if (typeof realTagName !== "string") return false;
    if (transformCaseFunc(realTagName) !== "form") return false;
    return typeof element.nodeName !== "string" || typeof element.textContent !== "string" || typeof element.removeChild !== "function" || element.attributes !== getAttributes(element) || typeof element.removeAttribute !== "function" || typeof element.removeAttributeNode !== "function" || typeof element.getAttributeNode !== "function" || typeof element.setAttribute !== "function" || typeof element.namespaceURI !== "string" || typeof element.insertBefore !== "function" || typeof element.hasChildNodes !== "function" || element.nodeType !== getNodeType(element) || element.childNodes !== getChildNodes(element);
  };
  const _nodeTypeOf = function _nodeTypeOf2(value) {
    if (!getNodeType || typeof value !== "object" || value === null) return null;
    try {
      const nodeType = getNodeType(value);
      return typeof nodeType === "number" ? nodeType : null;
    } catch (_2) {
      return null;
    }
  };
  const _isDocumentFragment = function _isDocumentFragment2(value) {
    return _nodeTypeOf(value) === NODE_TYPE.documentFragment;
  };
  const _isNode = function _isNode2(value) {
    return _nodeTypeOf(value) !== null;
  };
  function _executeHooks(hooks2, currentNode, data) {
    if (hooks2.length === 0) return;
    arrayForEach(hooks2, (hook) => {
      hook.call(DOMPurify, currentNode, data, CONFIG);
    });
  }
  const _isUnsafeNode = function _isUnsafeNode2(currentNode, tagName, nodeType) {
    if (SAFE_FOR_XML && nodeType === NODE_TYPE.element && currentNode.hasChildNodes() && !_isNode(currentNode.firstElementChild) && regExpTest(ELEMENT_MARKUP_PROBE, currentNode.textContent) && regExpTest(ELEMENT_MARKUP_PROBE, currentNode.innerHTML)) return true;
    if (SAFE_FOR_XML && LITERAL_TEXT_ELEMENTS[tagName] && nodeType === NODE_TYPE.element && _readNamespaceURI(currentNode) === HTML_NAMESPACE && (_isNode(currentNode.firstElementChild) || typeof currentNode.textContent === "string" && regExpTest(ELEMENT_MARKUP_PROBE, currentNode.textContent))) return true;
    if (nodeType === NODE_TYPE.processingInstruction) return true;
    if (SAFE_FOR_XML && nodeType === NODE_TYPE.comment && regExpTest(COMMENT_MARKUP_PROBE, currentNode.data)) return true;
    return false;
  };
  const _matchesNameCheck = function _matchesNameCheck2(check, name) {
    if (check instanceof RegExp) return regExpTest(check, name);
    if (check instanceof Function) {
      for (var _len = arguments.length, args = new Array(_len > 2 ? _len - 2 : 0), _key = 2; _key < _len; _key++) args[_key - 2] = arguments[_key];
      return Boolean(check(name, ...args));
    }
    return false;
  };
  const _sanitizeDisallowedNode = function _sanitizeDisallowedNode2(currentNode, tagName, root) {
    if (!FORBID_TAGS[tagName] && _isBasicCustomElement(tagName) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, tagName)) return false;
    if (KEEP_CONTENT && !FORBID_CONTENTS[tagName] && !FORBID_CONTENTS[stringToLowerCase(tagName)]) {
      const parentNode = getParentNode(currentNode);
      const childNodes = getChildNodes(currentNode);
      if (childNodes && parentNode) {
        const childCount = childNodes.length;
        for (let i = childCount - 1; i >= 0; --i) {
          const hoisted = currentNode === root ? cloneNode(childNodes[i], true) : childNodes[i];
          parentNode.insertBefore(hoisted, getNextSibling(currentNode));
        }
      }
    }
    _forceRemove(currentNode);
    return true;
  };
  const _forkSharedAllowlist = function _forkSharedAllowlist2(hookList, set, defaultSet, setConfigSet) {
    if (hookList.length === 0) return set;
    return set === defaultSet || set === setConfigSet ? cloneSet(set) : set;
  };
  const _handleHookDetachedNode = function _handleHookDetachedNode2(currentNode, root) {
    if (currentNode === root || getParentNode(currentNode) !== null) return false;
    if (IN_PLACE) _neutralizeSubtree(currentNode);
    return true;
  };
  const _sanitizeElements = function _sanitizeElements2(currentNode, root) {
    _markVisited(currentNode);
    _executeHooks(hooks.beforeSanitizeElements, currentNode, null);
    if (_handleHookDetachedNode(currentNode, root)) return true;
    if (_isClobbered(currentNode)) {
      _forceRemove(currentNode);
      return true;
    }
    const tagName = transformCaseFunc(_readNodeName(currentNode));
    const nodeType = _readNodeType(currentNode);
    ALLOWED_TAGS = _forkSharedAllowlist(hooks.uponSanitizeElement, ALLOWED_TAGS, DEFAULT_ALLOWED_TAGS, SET_CONFIG_ALLOWED_TAGS);
    _executeHooks(hooks.uponSanitizeElement, currentNode, {
      tagName,
      allowedTags: ALLOWED_TAGS
    });
    if (_handleHookDetachedNode(currentNode, root)) return true;
    if (_isUnsafeNode(currentNode, tagName, nodeType)) {
      _forceRemove(currentNode);
      return true;
    }
    if (FORBID_TAGS[tagName] || !(EXTRA_ELEMENT_HANDLING.tagCheck instanceof Function && EXTRA_ELEMENT_HANDLING.tagCheck(tagName)) && !ALLOWED_TAGS[tagName]) {
      const removed = _sanitizeDisallowedNode(currentNode, tagName, root);
      if (removed === false) {
        _executeHooks(hooks.afterSanitizeElements, currentNode, null);
        if (_handleHookDetachedNode(currentNode, root)) return true;
      }
      return removed;
    }
    if (nodeType === NODE_TYPE.element && !_checkValidNamespace(currentNode)) {
      _forceRemove(currentNode);
      return true;
    }
    if ((tagName === "noscript" || tagName === "noembed" || tagName === "noframes") && regExpTest(FALLBACK_TAG_CLOSE, currentNode.innerHTML)) {
      _forceRemove(currentNode);
      return true;
    }
    if (SAFE_FOR_TEMPLATES && nodeType === NODE_TYPE.text) {
      const text2 = currentNode.textContent;
      const content = _stripTemplateExpressions(text2);
      if (text2 !== content) {
        arrayPush(DOMPurify.removed, { element: currentNode.cloneNode() });
        currentNode.textContent = content;
      }
    }
    _executeHooks(hooks.afterSanitizeElements, currentNode, null);
    return _handleHookDetachedNode(currentNode, root);
  };
  const _isValidAttribute = function _isValidAttribute2(lcTag, lcName, value) {
    if (FORBID_ATTR[lcName]) return false;
    if (_isPatchLinkageAttribute(lcName, lcTag)) return false;
    if (SANITIZE_DOM && (lcName === "id" || lcName === "name") && (value in document2 || value in formElement)) return false;
    const nameIsPermitted = ALLOWED_ATTR[lcName] || EXTRA_ELEMENT_HANDLING.attributeCheck instanceof Function && EXTRA_ELEMENT_HANDLING.attributeCheck(lcName, lcTag);
    if (ALLOW_DATA_ATTR && regExpTest(DATA_ATTR$1, lcName)) return true;
    if (ALLOW_ARIA_ATTR && regExpTest(ARIA_ATTR$1, lcName)) return true;
    if (!nameIsPermitted) return _isBasicCustomElement(lcTag) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, lcTag) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.attributeNameCheck, lcName, lcTag) || lcName === "is" && CUSTOM_ELEMENT_HANDLING.allowCustomizedBuiltInElements && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, value);
    if (URI_SAFE_ATTRIBUTES[lcName]) return true;
    const compactValue = stringReplace(value, ATTR_WHITESPACE$1, "");
    if (regExpTest(IS_ALLOWED_URI$1, compactValue)) return true;
    if ((lcName === "src" || lcName === "xlink:href" || lcName === "href") && lcTag !== "script" && stringIndexOf(value, "data:") === 0 && DATA_URI_TAGS[lcTag]) return true;
    if (ALLOW_UNKNOWN_PROTOCOLS && !regExpTest(IS_SCRIPT_OR_DATA$1, compactValue)) return true;
    return !value;
  };
  const RESERVED_CUSTOM_ELEMENT_NAMES = addToSet({}, [
    "annotation-xml",
    "color-profile",
    "font-face",
    "font-face-format",
    "font-face-name",
    "font-face-src",
    "font-face-uri",
    "missing-glyph"
  ]);
  const _isBasicCustomElement = function _isBasicCustomElement2(tagName) {
    return !RESERVED_CUSTOM_ELEMENT_NAMES[stringToLowerCase(tagName)] && regExpTest(CUSTOM_ELEMENT$1, tagName);
  };
  const _applyTrustedTypesToAttribute = function _applyTrustedTypesToAttribute2(lcTag, lcName, namespaceURI, value) {
    if (trustedTypesPolicy && typeof trustedTypes === "object" && typeof trustedTypes.getAttributeType === "function" && !namespaceURI) switch (trustedTypes.getAttributeType(lcTag, lcName)) {
      case "TrustedHTML":
        return _createTrustedHTML(value);
      case "TrustedScriptURL":
        return _createTrustedScriptURL(value);
    }
    return value;
  };
  const _setAttributeValue = function _setAttributeValue2(currentNode, name, namespaceURI, value) {
    try {
      if (namespaceURI) currentNode.setAttributeNS(namespaceURI, name, value);
      else currentNode.setAttribute(name, value);
      if (_isClobbered(currentNode)) {
        _forceRemove(currentNode);
        return false;
      }
      return true;
    } catch (_2) {
      _removeAttribute(name, currentNode);
      return false;
    }
  };
  const _isUnsafeAttributeValue = function _isUnsafeAttributeValue2(name, value) {
    if (SAFE_FOR_XML && regExpTest(ATTR_VALUE_BREAKOUT, value)) return true;
    return stringToLowerCase(name) === "attributename" && stringIndexOf(value, "href") !== -1;
  };
  const _sanitizeAttributes = function _sanitizeAttributes2(currentNode, root) {
    _executeHooks(hooks.beforeSanitizeAttributes, currentNode, null);
    if (_handleHookDetachedNode(currentNode, root)) return;
    const attributes = currentNode.attributes;
    if (!attributes || _isClobbered(currentNode)) return;
    ALLOWED_ATTR = _forkSharedAllowlist(hooks.uponSanitizeAttribute, ALLOWED_ATTR, DEFAULT_ALLOWED_ATTR, SET_CONFIG_ALLOWED_ATTR);
    const hookEvent = {
      attrName: "",
      attrValue: "",
      keepAttr: true,
      allowedAttributes: ALLOWED_ATTR,
      forceKeepAttr: void 0
    };
    let l3 = attributes.length;
    const lcTag = transformCaseFunc(_readNodeName(currentNode));
    while (l3--) {
      const attr = attributes[l3];
      const name = attr.name, namespaceURI = attr.namespaceURI, attrValue = attr.value;
      const lcName = transformCaseFunc(name);
      const initValue = attrValue;
      let value = name === "value" ? initValue : stringTrim(initValue);
      let recreatedNamedProp = false;
      hookEvent.attrName = lcName;
      hookEvent.attrValue = value;
      hookEvent.keepAttr = true;
      hookEvent.forceKeepAttr = void 0;
      _executeHooks(hooks.uponSanitizeAttribute, currentNode, hookEvent);
      value = hookEvent.attrValue;
      if (SANITIZE_NAMED_PROPS && (lcName === "id" || lcName === "name") && stringIndexOf(value, SANITIZE_NAMED_PROPS_PREFIX) !== 0) {
        _removeAttribute(name, currentNode, attr);
        value = SANITIZE_NAMED_PROPS_PREFIX + value;
        recreatedNamedProp = true;
      }
      if (_isUnsafeAttributeValue(name, value)) {
        _removeAttribute(name, currentNode, attr);
        continue;
      }
      if (hookEvent.forceKeepAttr) continue;
      if (!hookEvent.keepAttr) {
        _removeAttribute(name, currentNode, attr);
        continue;
      }
      if (!ALLOW_SELF_CLOSE_IN_ATTR && regExpTest(SELF_CLOSING_TAG, value)) {
        _removeAttribute(name, currentNode, attr);
        continue;
      }
      if (SAFE_FOR_TEMPLATES) value = _stripTemplateExpressions(value);
      if (!_isValidAttribute(lcTag, lcName, value)) {
        _removeAttribute(name, currentNode, attr);
        continue;
      }
      value = _applyTrustedTypesToAttribute(lcTag, lcName, namespaceURI, value);
      if (value !== initValue) {
        if (_setAttributeValue(currentNode, name, namespaceURI, value) && recreatedNamedProp) arrayPop(DOMPurify.removed);
      }
    }
    _executeHooks(hooks.afterSanitizeAttributes, currentNode, null);
    _handleHookDetachedNode(currentNode, root);
  };
  const _sanitizeNode = function _sanitizeNode2(node, root) {
    _sanitizeElements(node, root);
    _sanitizeAttributes(node, root);
    if (_isDocumentFragment(node.content)) _sanitizeShadowDOM2(node.content);
  };
  const _sanitizeShadowDOM2 = function _sanitizeShadowDOM(fragment) {
    let shadowNode = null;
    const shadowIterator = _createNodeIterator(fragment);
    _executeHooks(hooks.beforeSanitizeShadowDOM, fragment, null);
    while (shadowNode = shadowIterator.nextNode()) {
      _executeHooks(hooks.uponSanitizeShadowNode, shadowNode, null);
      _sanitizeNode(shadowNode, fragment);
      if (_readNodeType(shadowNode) === NODE_TYPE.element) {
        const innerSr = getShadowRoot(shadowNode);
        if (_isDocumentFragment(innerSr)) {
          _sanitizeAttachedShadowRoots(innerSr);
          _sanitizeShadowDOM2(innerSr);
        }
      }
    }
    if (SAFE_FOR_TEMPLATES) _scrubOwnCharacterData(fragment);
    _executeHooks(hooks.afterSanitizeShadowDOM, fragment, null);
  };
  const _sanitizeAttachedShadowRoots = function _sanitizeAttachedShadowRoots2(root) {
    const stack = [{
      node: root,
      shadow: null
    }];
    while (stack.length > 0) {
      const item = stack.pop();
      if (item.shadow) {
        _sanitizeShadowDOM2(item.shadow);
        continue;
      }
      const node = item.node;
      const isElement = _readNodeType(node) === NODE_TYPE.element;
      const childNodes = getChildNodes(node);
      if (childNodes) for (let i = childNodes.length - 1; i >= 0; --i) stack.push({
        node: childNodes[i],
        shadow: null
      });
      if (isElement) {
        const rootName = getNodeName ? getNodeName(node) : null;
        if (typeof rootName === "string" && transformCaseFunc(rootName) === "template") {
          const content = node.content;
          if (_isDocumentFragment(content)) stack.push({
            node: content,
            shadow: null
          });
        }
      }
      if (isElement) {
        const sr = getShadowRoot(node);
        if (_isDocumentFragment(sr)) stack.push({
          node: null,
          shadow: sr
        }, {
          node: sr,
          shadow: null
        });
      }
    }
  };
  DOMPurify.sanitize = function(dirty) {
    let cfg = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
    let body = null;
    let importedNode = null;
    let currentNode = null;
    let returnNode = null;
    IS_EMPTY_INPUT = !dirty;
    if (IS_EMPTY_INPUT) dirty = "<!-->";
    if (typeof dirty !== "string" && !_isNode(dirty)) {
      dirty = stringifyValue(dirty);
      if (typeof dirty !== "string") throw typeErrorCreate("dirty is not a string, aborting");
    }
    if (!DOMPurify.isSupported) return dirty;
    if (SET_CONFIG) {
      ALLOWED_TAGS = SET_CONFIG_ALLOWED_TAGS;
      ALLOWED_ATTR = SET_CONFIG_ALLOWED_ATTR;
    } else _parseConfig(cfg);
    DOMPurify.removed = [];
    const inPlace = IN_PLACE && typeof dirty !== "string" && _isNode(dirty);
    let inPlaceNodes = [];
    const outerVisited = IN_PLACE_VISITED;
    if (inPlace) {
      _neutralizePatchLinkage(dirty);
      const nn = _readNodeName(dirty);
      if (typeof nn === "string") {
        const tagName = transformCaseFunc(nn);
        if (!ALLOWED_TAGS[tagName] || FORBID_TAGS[tagName]) {
          _neutralizeRoot(dirty);
          throw typeErrorCreate("root node is forbidden and cannot be sanitized in-place");
        }
      }
      if (_isClobbered(dirty)) {
        _neutralizeRoot(dirty);
        throw typeErrorCreate("root node is clobbered and cannot be sanitized in-place");
      }
      inPlaceNodes = _collectLiveNodes(dirty);
      IN_PLACE_VISITED = setCreate();
    } else if (_isNode(dirty)) {
      body = _initDocument("<!---->");
      importedNode = body.ownerDocument.importNode(dirty, true);
      if (importedNode.nodeType === NODE_TYPE.element && importedNode.nodeName === "BODY") body = importedNode;
      else if (importedNode.nodeName === "HTML") body = importedNode;
      else body.appendChild(importedNode);
      _sanitizeAttachedShadowRoots(body);
    } else {
      if (!RETURN_DOM && !SAFE_FOR_TEMPLATES && !WHOLE_DOCUMENT && dirty.indexOf("<") === -1) return _signOutput(dirty);
      body = _initDocument(dirty);
      if (!body) return RETURN_DOM ? null : RETURN_TRUSTED_TYPE ? emptyHTML : "";
    }
    if (body && FORCE_BODY) _forceRemove(body.firstChild);
    const walkRoot = inPlace ? dirty : body;
    try {
      if (inPlace) _sanitizeAttachedShadowRoots(dirty);
      const nodeIterator = _createNodeIterator(walkRoot);
      while (currentNode = nodeIterator.nextNode()) _sanitizeNode(currentNode, walkRoot);
      if (inPlace) _sanitizeUnvisitedNodes(dirty, inPlaceNodes);
    } catch (error) {
      if (inPlace) {
        _neutralizeRoot(dirty);
        _neutralizeDiscarded(dirty, inPlaceNodes);
      }
      throw error;
    } finally {
      IN_PLACE_VISITED = outerVisited;
    }
    if (inPlace) {
      if (_neutralizeDiscarded(dirty, inPlaceNodes)) throw typeErrorCreate("a node selected for removal could not be safely returned; refusing to sanitize in place");
      if (SAFE_FOR_TEMPLATES) _scrubTemplateExpressions2(dirty);
      return dirty;
    }
    if (RETURN_DOM) {
      if (SAFE_FOR_TEMPLATES) _scrubTemplateExpressions2(body);
      if (RETURN_DOM_FRAGMENT) {
        returnNode = createDocumentFragment.call(body.ownerDocument);
        while (body.firstChild) returnNode.appendChild(body.firstChild);
      } else returnNode = body;
      if (ALLOWED_ATTR.shadowroot || ALLOWED_ATTR.shadowrootmode) returnNode = importNode.call(originalDocument, returnNode, true);
      return returnNode;
    }
    const serialize = () => WHOLE_DOCUMENT ? body.outerHTML : body.innerHTML;
    let serializedHTML = serialize();
    if (SAFE_FOR_TEMPLATES && regExpTest(TMPL_MARKER_SERIALIZED, serializedHTML)) {
      _scrubOwnCharacterData(body);
      serializedHTML = serialize();
    }
    if (WHOLE_DOCUMENT && ALLOWED_TAGS["!doctype"] && body.ownerDocument && body.ownerDocument.doctype && body.ownerDocument.doctype.name && regExpTest(DOCTYPE_NAME, body.ownerDocument.doctype.name)) serializedHTML = "<!DOCTYPE " + body.ownerDocument.doctype.name + ">\n" + serializedHTML;
    return _signOutput(serializedHTML);
  };
  DOMPurify.setConfig = function() {
    let cfg = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
    _parseConfig(cfg);
    SET_CONFIG = true;
    SET_CONFIG_ALLOWED_TAGS = ALLOWED_TAGS;
    SET_CONFIG_ALLOWED_ATTR = ALLOWED_ATTR;
  };
  DOMPurify.clearConfig = function() {
    CONFIG = null;
    SET_CONFIG = false;
    SET_CONFIG_ALLOWED_TAGS = null;
    SET_CONFIG_ALLOWED_ATTR = null;
    trustedTypesPolicy = defaultTrustedTypesPolicy;
    emptyHTML = "";
  };
  DOMPurify.isValidAttribute = function(tag, attr, value) {
    if (!CONFIG) _parseConfig({});
    const lcTag = transformCaseFunc(tag);
    const lcName = transformCaseFunc(attr);
    if (typeof value === "string" && (_isUnsafeAttributeValue(attr, value) || !ALLOW_SELF_CLOSE_IN_ATTR && regExpTest(SELF_CLOSING_TAG, value))) return false;
    return _isValidAttribute(lcTag, lcName, value);
  };
  DOMPurify.addHook = function(entryPoint, hookFunction) {
    if (typeof hookFunction !== "function") return;
    if (!objectHasOwnProperty(hooks, entryPoint)) return;
    arrayPush(hooks[entryPoint], hookFunction);
  };
  DOMPurify.removeHook = function(entryPoint, hookFunction) {
    if (!objectHasOwnProperty(hooks, entryPoint)) return;
    if (hookFunction !== void 0) {
      const index = arrayLastIndexOf(hooks[entryPoint], hookFunction);
      return index === -1 ? void 0 : arraySplice(hooks[entryPoint], index, 1)[0];
    }
    return arrayPop(hooks[entryPoint]);
  };
  DOMPurify.removeHooks = function(entryPoint) {
    if (!objectHasOwnProperty(hooks, entryPoint)) return;
    hooks[entryPoint] = [];
  };
  DOMPurify.removeAllHooks = function() {
    hooks = _createHooksMap();
  };
  return DOMPurify;
}
var purify_default = createDOMPurify();

// node_modules/.pnpm/marked@18.2.1/node_modules/marked/lib/marked.esm.js
function G() {
  return { async: false, breaks: false, extensions: null, gfm: true, hooks: null, pedantic: false, renderer: null, silent: false, tokenizer: null, walkTokens: null };
}
var S = G();
function ue(l3) {
  S = l3;
}
var q = { exec: () => null };
function D(l3) {
  let e = [];
  return (t) => {
    let n = Math.max(0, Math.min(3, t - 1)), r = e[n];
    return r || (r = l3(n), e[n] = r), r;
  };
}
function g(l3, e = "") {
  let t = typeof l3 == "string" ? l3 : l3.source, n = { replace: (r, s) => {
    let o = typeof s == "string" ? s : s.source;
    return o = o.replace(O.caret, "$1"), t = t.replace(r, o), n;
  }, getRegex: () => new RegExp(t, e) };
  return n;
}
var _e = ((l3 = "") => {
  try {
    return !!new RegExp("(?<=1)(?<!1)" + l3);
  } catch {
    return false;
  }
})();
var O = { codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm, listInterruptsParagraph: /^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/, outputLinkReplace: /\\([\[\]])/g, indentCodeCompensation: /^(\s+)(?:```)/, beginningSpace: /^\s+/, endingHash: /#$/, startingSpaceChar: /^ /, endingSpaceChar: / $/, endingSpaceTabChar: /[ \t]$/, nonSpaceChar: /[^ ]/, newLineCharGlobal: /\n/g, tabCharGlobal: /\t/g, leadingSpaceTab: /^[ \t]+/, multipleSpaceGlobal: /\s+/g, blankLine: /^[ \t]*$/, doubleBlankLine: /\n[ \t]*\n[ \t]*$/, blockquoteStart: /^ {0,3}>/, blockquoteSetextReplace: /\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g, blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm, blockquoteMarkerWhitespace: /^( {0,3}>)(\t[ \t]*)/gm, nestedBlockMarker: /^ {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?: |$)|> ?)/, listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g, listIsTask: /^\[[ xX]\][ \t]+\S/, listReplaceTask: /^\[[ xX]\][ \t]+/, listTaskCheckbox: /\[[ xX]\]/, anyLine: /\n.*\n/, hrefBrackets: /^<(.*)>$/, tableDelimiter: /[:|]/, tableAlignChars: /^\||\| *$/g, tableRowBlankLine: /\n[ \t]*$/, tableAlignRight: /^ *-+: *$/, tableAlignCenter: /^ *:-+: *$/, tableAlignLeft: /^ *:-+ *$/, startATag: /^<a /i, endATag: /^<\/a>/i, startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i, endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i, startAngleBracket: /^</, endAngleBracket: />$/, pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/, unicodeAlphaNumeric: /[\p{L}\p{N}]/u, numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/, numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, escapeTest: /[&<>"']/, escapeReplace: /[&<>"']/g, escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/, escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, caret: /(^|[^\[])\^/g, percentDecode: /%25/g, findPipe: /\|/g, splitPipe: / \|/, slashPipe: /\\\|/g, carriageReturn: /\r\n|\r/g, spaceLine: /^ +$/gm, notSpaceStart: /^\S*/, endingNewline: /\n$/, listItemRegex: (l3) => new RegExp(`^( {0,3}${l3})((?:[	 ][^\\n]*)?(?:\\n|$))`), nextBulletRegex: D((l3) => new RegExp(`^ {0,${l3}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)), hrRegex: D((l3) => new RegExp(`^ {0,${l3}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)), fencesBeginRegex: D((l3) => new RegExp(`^ {0,${l3}}(?:\`\`\`|~~~)`)), headingBeginRegex: D((l3) => new RegExp(`^ {0,${l3}}#{1,6}(?:\\s|$)`)), pedanticHeadingBeginRegex: D((l3) => new RegExp(`^ {0,${l3}}#`)), htmlBeginRegex: D((l3) => new RegExp(`^ {0,${l3}}(?:</?(?:${he})(?:[ \\t]+|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, "i")), blockquoteBeginRegex: D((l3) => new RegExp(`^ {0,${l3}}>`)), nestedContainerMarkers: /^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/ };
var Ge = /^(?:[ \t]*(?:\n|$))+/;
var Ne = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
var Fe = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*) *(?=\n|$)|$)/;
var V = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
var Qe = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
var ce = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
var he = "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
var J = g(" {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", he).getRegex();
var $e = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/;
var Le = g($e).replace(/bull/g, ce).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/\|table/g, "").replace(/html/g, J).getRegex();
var We = g($e).replace(/bull/g, ce).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).replace(/html/g, J).getRegex();
var de = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
var Ue = /^[^\n]+/;
var ge = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
var Ke = g(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label", ge).replace("title", /(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\\n]|\n(?!\n))*'|\((?:\\[\s\S]|[^()\\])*\))/).getRegex();
var Xe = g(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g, ce).getRegex();
var ke = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
var Ve = g("^ {0,3}(?:<(script|pre|style|textarea)[\\s>][\\s\\S]*?(?:</\\1>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \\t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))", "i").replace("comment", ke).replace("tag", he).replace("attribute", /[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/).getRegex();
var Ce = (l3) => g(de).replace("hr", V).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("|lheading", "").replace("|table", "").replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", l3).replace("html", J).getRegex();
var Je = Ce(/ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/);
var Ye = Ce(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/);
var et = g(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/).replace("paragraph", Ye).getRegex();
var fe = { blockquote: et, code: Ne, def: Ke, fences: Fe, heading: Qe, hr: V, html: Ve, lheading: Le, list: Xe, newline: Ge, paragraph: Je, table: q, text: Ue };
var Pe = g("^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr", V).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("blockquote", " {0,3}>").replace("code", "(?: {4}| {0,3}	)[^\\n]").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|1[.)])[ \\t]").replace("html", J).getRegex();
var tt = { ...fe, lheading: We, table: Pe, paragraph: g(de).replace("hr", V).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("|lheading", "").replace("table", Pe).replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]").replace("html", J).getRegex() };
var nt = { ...fe, html: g(`^ *(?:comment(?: *\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1>(?: *\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?>(?: *\\n{2,}|\\s*$))`).replace("comment", ke).replace(/tag/g, "(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(), def: /^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/, heading: /^(#{1,6})(.*)(?:\n+|$)/, fences: q, lheading: /^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/, paragraph: g(de).replace("hr", V).replace("heading", ` *#{1,6} *[^
]`).replace("|table", "").replace("blockquote", " {0,3}>").replace("|fences", "").replace("|list", "").replace("|html", "").replace("|tag", "").replace("lheading", Le).getRegex() };
var rt = /^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/;
var st = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
var Ie = /^( {2,}|\\)\n(?!\s*$)[ \t]*/;
var it = /^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/;
var L = /[\p{P}\p{S}]/u;
var N = /[\s\p{P}\p{S}]/u;
var Y = /[^\s\p{P}\p{S}]/u;
var ot = g(/^((?![*_])punctSpace)/, "u").replace(/punctSpace/g, N).getRegex();
var at = /[\p{Pi}\p{Ps}"']/u;
var Ae = /(?!~)[\p{P}\p{S}]/u;
var lt = /(?!~)[\s\p{P}\p{S}]/u;
var ut = /(?:[^\s\p{P}\p{S}]|~)/u;
var pt = g(/link|precode-code|html/, "g").replace("link", /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-", _e ? "(?<!`)()" : "(^^|[^`])").replace("code", /(?<b>`+)[^`]+\k<b>(?!`)/).replace("html", /<(?! )[^<>]*?>/).getRegex();
var Ee = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
var ct = g(Ee, "u").replace(/punct/g, L).getRegex();
var ht = g(Ee, "u").replace(/punct/g, Ae).getRegex();
var dt = /^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/;
var gt = g(dt, "u").replace(/openQuote/g, at).replace(/punct/g, L).getRegex();
var ze = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)";
var kt = g(ze, "gu").replace(/notPunctSpace/g, Y).replace(/punctSpace/g, N).replace(/punct/g, L).getRegex();
var ft = g(ze, "gu").replace(/notPunctSpace/g, ut).replace(/punctSpace/g, lt).replace(/punct/g, Ae).getRegex();
var mt = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)";
var xt = g(mt, "gu").replace(/notPunctSpace/g, Y).replace(/punctSpace/g, N).replace(/punct/g, L).getRegex();
var bt = g("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)", "gu").replace(/notPunctSpace/g, Y).replace(/punctSpace/g, N).replace(/punct/g, L).getRegex();
var Rt = "^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)";
var Tt = g(Rt, "gu").replace(/notPunctSpace/g, Y).replace(/punctSpace/g, N).replace(/punct/g, L).getRegex();
var Ot = g(/^~~?(?:((?!~)punct)|[^\s~])/, "u").replace(/punct/g, L).getRegex();
var wt = "^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)";
var Pt = g(wt, "gu").replace(/notPunctSpace/g, Y).replace(/punctSpace/g, N).replace(/punct/g, L).getRegex();
var yt = g(/\\(punct)/, "gu").replace(/punct/g, L).getRegex();
var St = g(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/, "gu").replace(/punct/g, L).getRegex();
var _t = g(/^<(scheme:[^\s\x00-\x1f<>]*|email)>/).replace("scheme", /[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email", /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex();
var $t = g(ke).replace("(?:-->|$)", "-->").getRegex();
var Lt = g("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment", $t).replace("attribute", /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex();
var Me = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
var ie = g(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets", Me).getRegex();
var Ct = g(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label", ie).replace("href", /<(?:\\.|[^\n<>\\])*>|(?!<)[^ \t\n\x00-\x1f]+|(?=\))/).replace("title", /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/).getRegex();
var It = g(/^!?\[(label)\]\[(ref)\]/).replace("label", ie).replace("ref", ge).getRegex();
var At = g(/^!?\[(ref)\](?:\[\])?/).replace("ref", ge).getRegex();
var ye = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
var Et = g(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets", Me).getRegex();
var zt = g("reflink|nolink(?!\\()", "g").replace("reflink", g(/^!?\[(label)\]\[(ref)\]/).replace("label", Et).replace("ref", ye).getRegex()).replace("nolink", g(/^!?\[(ref)\](?:\[\])?/).replace("ref", ye).getRegex()).getRegex();
var Se = /[hH][tT][tT][pP][sS]?|[fF][tT][pP]/;
var Mt = /[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
var Bt = g(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g, Mt).getRegex();
var me = { _backpedal: q, anyPunctuation: yt, anyPunctuationOutsideCode: St, autolink: _t, blockSkip: pt, br: Ie, code: st, del: q, delLDelim: q, delRDelim: q, emStrongLDelim: ct, emStrongRDelimAst: kt, emStrongRDelimUnd: bt, escape: rt, link: Ct, nolink: At, punctuation: ot, reflink: It, reflinkSearch: zt, tag: Lt, text: it, url: q };
var Dt = { ...me, emStrongLDelim: gt, emStrongRDelimAst: xt, emStrongRDelimUnd: Tt, link: g(/^!?\[(label)\]\((.*?)\)/).replace("label", ie).getRegex(), reflink: g(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label", ie).getRegex() };
var pe = { ...me, emStrongRDelimAst: ft, emStrongLDelim: ht, delLDelim: Ot, delRDelim: Pt, url: g(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol", Bt).replace("protocol", Se).replace("email", /[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/).getRegex(), _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/, del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/, text: g(/^(?:[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocol:\/\/|wwwStart|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/).replace("protocol", Se).replace(/emailProtocol/g, /(?:mailto|xmpp):/).replace("wwwStart", _e ? "(?<![^\\s*_~(])www\\." : "www\\.").getRegex() };
var qt = { ...pe, br: g(Ie).replace("{2,}", "*").getRegex(), text: g(pe.text).replace("\\b_", "\\b_| {2,}\\n").replace(/\{2,\}/g, "*").getRegex() };
var ee = { normal: fe, gfm: tt, pedantic: nt };
var F = { normal: me, gfm: pe, breaks: qt, pedantic: Dt };
var vt = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var Be = (l3) => vt[l3];
function y(l3, e) {
  if (e) {
    if (O.escapeTest.test(l3)) return l3.replace(O.escapeReplace, Be);
  } else if (O.escapeTestNoEncode.test(l3)) return l3.replace(O.escapeReplaceNoEncode, Be);
  return l3;
}
function De(l3) {
  return O.numericCharacterReference.test(l3) ? l3.replace(O.numericCharacterReferenceOrAmpersand, (e, t, n) => {
    if (t === void 0 && n === void 0) return "&amp;";
    let r = t === void 0 ? Number.parseInt(n, 16) : Number.parseInt(t, 10);
    return r === 0 || r > 1114111 || r >= 55296 && r <= 57343 ? "\uFFFD" : r === 38 ? "&amp;" : String.fromCodePoint(r);
  }) : l3;
}
function xe(l3) {
  try {
    l3 = encodeURI(l3).replace(O.percentDecode, "%");
  } catch {
    return null;
  }
  return l3;
}
function be(l3, e) {
  let t = l3.replace(O.findPipe, (s, o, i) => {
    let a = false, c = o;
    for (; --c >= 0 && i[c] === "\\"; ) a = !a;
    return a ? "|" : " |";
  }), n = t.split(O.splitPipe), r = 0;
  if (n[0].trim() || n.shift(), n.length > 0 && !n.at(-1)?.trim() && n.pop(), e) if (n.length > e) n.splice(e);
  else for (; n.length < e; ) n.push("");
  for (; r < n.length; r++) n[r] = n[r].trim().replace(O.slashPipe, "|");
  return n;
}
function C(l3, e, t) {
  let n = l3.length;
  if (n === 0) return "";
  let r = 0;
  for (; r < n; ) {
    let s = l3.charAt(n - r - 1);
    if (s === e && !t) r++;
    else if (s !== e && t) r++;
    else break;
  }
  return l3.slice(0, n - r);
}
function Re(l3) {
  let e = l3.split(`
`), t = e.length - 1;
  for (; t >= 0 && O.blankLine.test(e[t]); ) t--;
  return e.length - t <= 2 ? l3 : e.slice(0, t + 1).join(`
`);
}
function W(l3) {
  return l3.trim().replace(O.multipleSpaceGlobal, " ").toLowerCase().toUpperCase().toLowerCase();
}
function Te(l3, e) {
  if (l3.indexOf(e[0]) === -1 && l3.indexOf(e[1]) === -1) return -1;
  let t = 0;
  for (let n = 0; n < l3.length; n++) if (l3[n] === "\\") n++;
  else if (l3[n] === e[0]) t++;
  else if (l3[n] === e[1] && (t--, t < 0)) return n;
  return t > 0 ? -2 : -1;
}
var Q = /* @__PURE__ */ new WeakMap();
function Oe(l3) {
  let e = { "*": -1, _: -1 }, t = -1, n = l3.length;
  for (let r = 0; r < n; r++) {
    let s = l3[r];
    if (s !== "*" && s !== "_" && s !== "~") continue;
    let o = r === 0 ? `
` : l3[r - 1], i = r + 1;
    for (; i < n && l3[i] === s; ) i++;
    o !== " " && o !== "	" && o !== `
` && o !== "\r" && o !== "\f" && (s === "~" ? t = r : e[s] = r), r = i - 1;
  }
  return { maskedSrc: l3, lastPossibleEmStrongCloserIndex: e, lastPossibleDelCloserIndex: t };
}
function qe(l3, e) {
  let t = Oe(e), n = Q.get(l3);
  n ? n.push(t) : Q.set(l3, [t]);
}
function ve(l3) {
  let e = Q.get(l3);
  e && (e.pop(), e.length === 0 && Q.delete(l3));
}
function oe(l3, e, t) {
  let n = Q.get(l3)?.at(-1);
  return n && n.maskedSrc === e ? n.lastPossibleEmStrongCloserIndex[t] : Oe(e).lastPossibleEmStrongCloserIndex[t];
}
function ae(l3, e) {
  let t = Q.get(l3)?.at(-1);
  return t && t.maskedSrc === e ? t.lastPossibleDelCloserIndex : Oe(e).lastPossibleDelCloserIndex;
}
function te(l3, e = 0) {
  let t = e, n = "";
  for (let r of l3) if (r === "	") {
    let s = 4 - t % 4;
    n += " ".repeat(s), t += s;
  } else n += r, t++;
  return n;
}
function Ht(l3, e) {
  let t = "";
  for (let n = 0; n < l3.length; n++) {
    if (l3[n] === "`") {
      let r = e.inline.code.exec(l3.slice(n));
      if (r) {
        t += r[0], n += r[0].length - 1;
        continue;
      }
    }
    if (l3[n] === "\\" && (l3[n + 1] === "[" || l3[n + 1] === "]")) {
      t += l3[n + 1], n++;
      continue;
    }
    t += l3[n];
  }
  return t;
}
function He(l3, e, t, n, r) {
  let s = e.href, o = e.title || null, i = Ht(l3[1], r), a = l3[0].charAt(0) === "!", c = n.state.inLink, u = n.state.linkEmitted, d = n.state.inRawBlock;
  n.state.inLink = true, n.state.linkEmitted = false;
  let h = n.inlineTokens(i), p = n.state.linkEmitted;
  if (n.state.linkEmitted = u, n.state.inLink = c, !a) {
    if (p) {
      n.state.inRawBlock = d;
      return;
    }
    n.state.linkEmitted = true;
  }
  return { type: a ? "image" : "link", raw: t, href: s, title: o, text: i, tokens: h };
}
function Zt(l3, e, t) {
  let n = l3.match(t.other.indentCodeCompensation);
  if (n === null) return e;
  let r = n[1];
  return e.split(`
`).map((s) => {
    let o = s.match(t.other.beginningSpace);
    if (o === null) return s;
    let [i] = o;
    return s.slice(Math.min(i.length, r.length));
  }).join(`
`);
}
function Ze(l3, e, t, n) {
  if (!e.includes("<")) return false;
  for (let r = 0; r < e.length; r++) {
    if (e[r] === "\\") {
      r++;
      continue;
    }
    if (e[r] === "`") {
      let i = n.inline.code.exec(e.slice(r));
      if (i) {
        r += i[0].length - 1;
        continue;
      }
    }
    if (e[r] !== "<") continue;
    let s = l3.slice(t + r), o = n.inline.tag.exec(s) || n.inline.autolink.exec(s);
    if (o) {
      if (o[0].length > e.length - r) return true;
      r += o[0].length - 1;
    }
  }
  return false;
}
var _ = class {
  options;
  rules;
  lexer;
  constructor(e) {
    this.options = e || S;
  }
  space(e) {
    let t = this.rules.block.newline.exec(e);
    if (t && t[0].length > 0) return { type: "space", raw: t[0] };
  }
  code(e) {
    let t = this.rules.block.code.exec(e);
    if (t) {
      let n = this.options.pedantic ? t[0] : Re(t[0]), r = n.replace(this.rules.other.codeRemoveIndent, "");
      return { type: "code", raw: n, codeBlockStyle: "indented", text: r };
    }
  }
  fences(e) {
    let t = this.rules.block.fences.exec(e);
    if (t) {
      let n = t[0], r = Zt(n, t[3] || "", this.rules);
      return t[3] !== void 0 && (r === "" || r.endsWith(`
`)) && (r += `
`), { type: "code", raw: n, lang: t[2] ? t[2].trim().replace(this.rules.inline.anyPunctuation, "$1") : t[2], text: r };
    }
  }
  heading(e) {
    let t = this.rules.block.heading.exec(e);
    if (t) {
      let n = t[2].trim();
      if (this.rules.other.endingHash.test(n)) {
        let r = C(n, "#");
        (this.options.pedantic || !r || this.rules.other.endingSpaceTabChar.test(r)) && (n = r.trim());
      }
      return { type: "heading", raw: C(t[0], `
`), depth: t[1].length, text: n, tokens: this.lexer.inline(n) };
    }
  }
  hr(e) {
    let t = this.rules.block.hr.exec(e);
    if (t) return { type: "hr", raw: C(t[0], `
`) };
  }
  blockquote(e) {
    let t = this.rules.block.blockquote.exec(e);
    if (t) {
      let n = C(t[0], `
`).split(`
`), r = "", s = "", o = [];
      for (; n.length > 0; ) {
        let i = false, a = [], c;
        for (c = 0; c < n.length; c++) if (this.rules.other.blockquoteStart.test(n[c])) a.push(n[c]), i = true;
        else if (!i) a.push(n[c]);
        else break;
        n = n.slice(c);
        let u = a.join(`
`), d = u.replace(this.rules.other.blockquoteMarkerWhitespace, (k, m, b) => b.startsWith(" ") ? m + " " + b.slice(1) : m + te(b, m.length)).replace(this.rules.other.blockquoteSetextReplace, `
    $1`).replace(this.rules.other.blockquoteSetextReplace2, "");
        r = r ? `${r}
${u}` : u, s = s ? `${s}
${d}` : d;
        let h = this.lexer.state.top;
        if (this.lexer.state.top = true, this.lexer.blockTokens(d, o, true), this.lexer.state.top = h, n.length === 0) break;
        let p = o.at(-1);
        if (p?.type === "code" || p?.type === "heading" || p?.type === "hr" || p?.type === "html" || p?.type === "table") break;
        if (p?.type === "blockquote") {
          let k = p, m = n.join(`
`), b = k.raw + `
` + m.replace(this.rules.other.blockquoteSetextReplace2, ""), f = this.blockquote(b);
          o[o.length - 1] = f;
          let R = b.substring(f.raw.length).replace(/^\n/, ""), E = R ? R.split(`
`).length : 0, T = E ? n.slice(0, -E) : n;
          if (T.length > 0 && (r = `${r}
${T.join(`
`)}`), s = s.substring(0, s.length - k.text.length) + f.text, n = n.slice(T.length), n.length > 0 && this.rules.other.blockquoteStart.test(n[0])) continue;
          break;
        } else if (p?.type === "list") {
          let k = p, m = k.raw + `
` + n.join(`
`), b = this.list(m);
          o[o.length - 1] = b;
          let f = b.raw.length > k.raw.length ? m.slice(k.raw.length + 1, b.raw.length).split(`
`).length : 0;
          if (f > 0) {
            let R = n.slice(0, f).join(`
`);
            r = `${r}
${R}`, s = `${s}
${R}`;
          }
          if (n = n.slice(f), n.length > 0 && !this.rules.other.blockquoteStart.test(n[0])) break;
          continue;
        }
      }
      return { type: "blockquote", raw: r, tokens: o, text: s };
    }
  }
  list(e) {
    let t = this.rules.block.list.exec(e);
    if (t) {
      if (!this.options.pedantic && this.lexer.state.lastToken?.type === "text" && !this.rules.other.listInterruptsParagraph.test(e)) return;
      let n = e, r = () => n.length - e.length, s = t[1].trim(), o = s.length > 1, i = { type: "list", raw: "", ordered: o, start: o ? +s.slice(0, -1) : "", loose: false, items: [] };
      s = o ? `\\d{1,9}\\${s.slice(-1)}` : `\\${s}`, this.options.pedantic && (s = o ? s : "[*+-]");
      let a = this.rules.other.listItemRegex(s), c = false;
      for (; e; ) {
        let h = false, p = "";
        if (!(t = a.exec(e)) || this.rules.block.hr.test(e)) break;
        let k = r();
        e = e.substring(t[0].length);
        let m = t[2].split(`
`, 1)[0], b = t[1].length, f = this.options.pedantic ? te(m, b) : m.replace(this.rules.other.leadingSpaceTab, (H) => te(H, b)), R = e.split(`
`, 1)[0], E = !f.trim(), T = 0;
        if (this.options.pedantic ? (T = 2, p = f.trimStart()) : E ? T = b + 1 : (T = f.search(this.rules.other.nonSpaceChar), T = T > 4 ? 1 : T, p = f.slice(T), T += b), E && this.rules.other.blankLine.test(R) && (e = e.substring(R.length + 1), h = true), !h) {
          let H = this.rules.other.nextBulletRegex(T), K = this.rules.other.hrRegex(T), re = this.rules.other.fencesBeginRegex(T), B = this.options.pedantic ? this.rules.other.pedanticHeadingBeginRegex(T) : this.rules.other.headingBeginRegex(T), X = this.rules.other.htmlBeginRegex(T), se = this.rules.other.blockquoteBeginRegex(T), le = false;
          for (; e; ) {
            let we = e.split(`
`, 1)[0], Z;
            if (R = we, this.options.pedantic ? (R = R.replace(this.rules.other.listReplaceNesting, "  "), Z = R) : Z = R.replace(this.rules.other.leadingSpaceTab, ($) => te($)), re.test(R) || B.test(R) || X.test(R) || se.test(R) || H.test(R) || K.test(R)) break;
            if (Z.search(this.rules.other.nonSpaceChar) >= T || !R.trim()) p += `
` + Z.slice(T), le = false;
            else {
              if (E) break;
              let $ = f;
              if (!this.options.pedantic && !p.includes(`
`) && !f.includes("	")) {
                let j;
                for (; !K.test($) && (j = this.rules.other.nestedBlockMarker.exec($)); ) $ = $.slice(j[0].length);
                if (!$.trim()) break;
              }
              if ($.replace(this.rules.other.tabCharGlobal, "    ").search(this.rules.other.nonSpaceChar) >= 4 || re.test($) || B.test($) || X.test($) || K.test($)) break;
              if (!this.options.pedantic && !le) {
                let j = f.replace(this.rules.other.nestedContainerMarkers, "");
                if (this.rules.block.fences.test(j) || this.rules.block.heading.test(j) || this.rules.block.hr.test(j)) break;
              }
              let je = !this.options.pedantic && /^ {0,3}(?:=+|-+) *$/.test(R) && this.rules.block.lheading.test(`${f}
${R}`) ? `    ${Z.replace(/^ {0,3}/, "")}` : R;
              p += `
` + je, le = true;
            }
            E = !R.trim(), e = e.substring(we.length + 1), f = Z.slice(T);
          }
        }
        let U = n.slice(k, r());
        i.loose || (c ? i.loose = true : this.rules.other.doubleBlankLine.test(U) && (c = true)), i.items.push({ type: "list_item", raw: U, task: !!this.options.gfm && this.rules.other.listIsTask.test(p), loose: false, text: p, tokens: [] });
      }
      let u = i.items.at(-1);
      if (u) u.raw = u.raw.trimEnd(), u.text = u.text.trimEnd();
      else return;
      i.raw = n.slice(0, r()).trimEnd();
      let d = [];
      for (let h of i.items) if (this.lexer.state.top = false, d.push(this.lexer.inlineQueue.length), h.tokens = this.lexer.blockTokens(h.text, []), !i.loose) {
        let p = h.tokens.filter((m) => m.type === "space"), k = p.length > 0 && p.some((m) => this.rules.other.anyLine.test(m.raw));
        i.loose = k;
      }
      for (let h = 0; h < i.items.length; h++) {
        let p = i.items[h], k = p.tokens[0];
        if (p.task && (k?.type === "text" || k?.type === "paragraph")) {
          p.text = p.text.replace(this.rules.other.listReplaceTask, ""), k.raw = k.raw.replace(this.rules.other.listReplaceTask, ""), k.text = k.text.replace(this.rules.other.listReplaceTask, "");
          let m = this.lexer.inlineQueue;
          for (let f = d[h]; f < m.length; f++) if (m[f].tokens === k.tokens) {
            m[f].src = m[f].src.replace(this.rules.other.listReplaceTask, "");
            break;
          }
          let b = this.rules.other.listTaskCheckbox.exec(p.raw);
          if (b) {
            let f = { type: "checkbox", raw: b[0] + " ", checked: b[0] !== "[ ]" };
            p.checked = f.checked, i.loose ? p.tokens[0] && ["paragraph", "text"].includes(p.tokens[0].type) && "tokens" in p.tokens[0] && p.tokens[0].tokens ? (p.tokens[0].raw = f.raw + p.tokens[0].raw, p.tokens[0].text = f.raw + p.tokens[0].text, p.tokens[0].tokens.unshift(f)) : p.tokens.unshift({ type: "paragraph", raw: f.raw, text: f.raw, tokens: [f] }) : p.tokens.unshift(f);
          }
        } else p.task && (p.task = false);
      }
      if (i.loose) for (let h of i.items) {
        h.loose = true;
        for (let p of h.tokens) p.type === "text" && (p.type = "paragraph");
      }
      return i;
    }
  }
  html(e) {
    let t = this.rules.block.html.exec(e);
    if (t) {
      if (this.lexer.state.lastToken?.type === "paragraph" && !this.rules.other.htmlBeginRegex(4).test(e)) return;
      let n = Re(t[0]);
      return { type: "html", block: true, raw: n, pre: t[1] === "pre" || t[1] === "script" || t[1] === "style", text: n };
    }
  }
  def(e) {
    let t = this.rules.block.def.exec(e);
    if (t) {
      if (!this.rules.other.startAngleBracket.test(t[2]) && Te(t[2], "()") !== -1) return;
      let n = W(t[1]), r = t[2] ? t[2].replace(this.rules.other.hrefBrackets, "$1").replace(this.rules.inline.anyPunctuation, "$1") : "", s = t[3] ? t[3].substring(1, t[3].length - 1).replace(this.rules.inline.anyPunctuation, "$1") : t[3];
      return { type: "def", tag: n, raw: C(t[0], `
`), href: r, title: s };
    }
  }
  table(e) {
    let t = this.rules.block.table.exec(e);
    if (!t || !this.rules.other.tableDelimiter.test(t[2])) return;
    let n = be(t[1]), r = t[2].replace(this.rules.other.tableAlignChars, "").split("|"), s = t[3]?.trim() ? t[3].replace(this.rules.other.tableRowBlankLine, "").split(`
`) : [], o = { type: "table", raw: C(t[0], `
`), header: [], align: [], rows: [] };
    if (n.length === r.length) {
      for (let i of r) this.rules.other.tableAlignRight.test(i) ? o.align.push("right") : this.rules.other.tableAlignCenter.test(i) ? o.align.push("center") : this.rules.other.tableAlignLeft.test(i) ? o.align.push("left") : o.align.push(null);
      for (let i = 0; i < n.length; i++) o.header.push({ text: n[i], tokens: this.lexer.inline(n[i]), header: true, align: o.align[i] });
      for (let i of s) o.rows.push(be(i, o.header.length).map((a, c) => ({ text: a, tokens: this.lexer.inline(a), header: false, align: o.align[c] })));
      return o;
    }
  }
  lheading(e) {
    let t = this.rules.block.lheading.exec(e);
    if (t) {
      let n = t[1].trim();
      return { type: "heading", raw: C(t[0], `
`), depth: t[2].charAt(0) === "=" ? 1 : 2, text: n, tokens: this.lexer.inline(n) };
    }
  }
  paragraph(e) {
    let t = this.rules.block.paragraph.exec(e);
    if (t) {
      let n = t[1].charAt(t[1].length - 1) === `
` ? t[1].slice(0, -1) : t[1];
      return { type: "paragraph", raw: t[0], text: n, tokens: this.lexer.inline(n) };
    }
  }
  text(e) {
    let t = this.rules.block.text.exec(e);
    if (t) return { type: "text", raw: t[0], text: t[0], tokens: this.lexer.inline(t[0]) };
  }
  escape(e) {
    if (e.charCodeAt(0) !== 92) return;
    let t = this.rules.inline.escape.exec(e);
    if (t) return { type: "escape", raw: t[0], text: t[1] };
  }
  tag(e) {
    if (e.charCodeAt(0) !== 60) return;
    let t = this.rules.inline.tag.exec(e);
    if (t) return !this.lexer.state.inLink && this.rules.other.startATag.test(t[0]) ? this.lexer.state.inLink = true : this.lexer.state.inLink && this.rules.other.endATag.test(t[0]) && (this.lexer.state.inLink = false), !this.lexer.state.inRawBlock && this.rules.other.startPreScriptTag.test(t[0]) ? this.lexer.state.inRawBlock = true : this.lexer.state.inRawBlock && this.rules.other.endPreScriptTag.test(t[0]) && (this.lexer.state.inRawBlock = false), { type: "html", raw: t[0], inLink: this.lexer.state.inLink, inRawBlock: this.lexer.state.inRawBlock, block: false, text: t[0] };
  }
  link(e) {
    if (this.lexer.state.linkParenPossible === false) return;
    let t = e.charCodeAt(0);
    if (t !== 91 && t !== 33) return;
    let n = this.rules.inline.link.exec(e);
    if (n) {
      let r = n[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && Ze(e, n[1], r, this.rules)) return;
      let s = n[2].trim();
      if (!this.options.pedantic && this.rules.other.startAngleBracket.test(s)) {
        if (!this.rules.other.endAngleBracket.test(s)) return;
        let c = C(s.slice(0, -1), "\\");
        if ((s.length - c.length) % 2 === 0) return;
      } else {
        let c = Te(n[2], "()");
        if (c === -2) return;
        if (c > -1) {
          let d = (n[0].indexOf("!") === 0 ? 5 : 4) + n[1].length + c;
          n[2] = n[2].substring(0, c), n[0] = n[0].substring(0, d).trim(), n[3] = "";
        }
      }
      let o = C(n[0].slice(0, -1), "\\");
      if ((n[0].length - o.length) % 2 === 0) return;
      let i = n[2], a = "";
      if (this.options.pedantic) {
        let c = this.rules.other.pedanticHrefTitle.exec(i);
        c && (i = c[1], a = c[3]);
      } else a = n[3] ? n[3].slice(1, -1) : "";
      return i = i.trim(), this.rules.other.startAngleBracket.test(i) && (this.options.pedantic && !this.rules.other.endAngleBracket.test(s) ? i = i.slice(1) : i = i.slice(1, -1)), He(n, { href: i && i.replace(this.rules.inline.anyPunctuation, "$1"), title: a && a.replace(this.rules.inline.anyPunctuation, "$1") }, n[0], this.lexer, this.rules);
    }
  }
  reflink(e, t) {
    let n = e.charCodeAt(0);
    if (n !== 91 && n !== 33) return;
    let r;
    if ((r = this.rules.inline.reflink.exec(e)) || (r = this.rules.inline.nolink.exec(e))) {
      let s = r[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && Ze(e, r[1], s, this.rules)) return;
      let o = t[W(r[2] || r[1])];
      if (!o) {
        let i = r[0].charAt(0);
        return { type: "text", raw: i, text: i };
      }
      return He(r, o, r[0], this.lexer, this.rules);
    }
  }
  emStrong(e, t, n = "") {
    let r = this.rules.inline.emStrongLDelim.exec(e);
    if (!r || !r[1] && !r[2] && !r[3] && !r[4]) return;
    let s = r[0][0], o = n === s, i = t.length - e.length, a = i;
    for (; !this.options.pedantic && a > 0 && t[a - 1] === s; ) a--;
    let c = [...t.slice(Math.max(0, a - 2), a)].at(-1) ?? "", u = c === "*" || c === "_" || !!this.rules.inline.punctuation.exec(c);
    a < i && (n = c);
    let d = a < i ? u : n === "*" || n === "_" || !!this.rules.inline.punctuation.exec(n);
    if (r[4] && n.match(this.rules.other.unicodeAlphaNumeric)) return;
    let h = r[1] || r[3] || "";
    if (!h || !n || d) {
      let p = [...r[0]].length - 1, k, m, b = p, f = 0, R = i - a + p, E = !this.options.pedantic && !!c.trim() && (!!h || s === "*" && !u);
      if (s !== "*" && s !== "_") return;
      let T = s === "*" ? this.rules.inline.emStrongRDelimAst : this.rules.inline.emStrongRDelimUnd, U = oe(this, t, s), H = t.length - e.length + p;
      if (U < H) return;
      t = t.slice(-1 * e.length + p);
      let K = U - H;
      for (T.lastIndex = 0; (r = T.exec(t)) !== null && !(r.index > K); ) {
        if (k = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !k) continue;
        if (m = [...k].length, r[3] || r[4]) {
          b += m;
          continue;
        } else if ((r[5] || r[6] || E) && R % 3 && !((R + m) % 3)) {
          if (o && (r[5] || r[6])) break;
          f += m;
          continue;
        }
        if (b -= m, b > 0) continue;
        m = Math.min(m, m + b + f);
        let re = [...r[0]][0].length, B = e.slice(0, p + r.index + re + m);
        if (Math.min(p, m) % 2) {
          let se = B.slice(1, -1);
          return { type: "em", raw: B, text: se, tokens: this.lexer.inlineTokens(se) };
        }
        let X = B.slice(2, -2);
        return { type: "strong", raw: B, text: X, tokens: this.lexer.inlineTokens(X) };
      }
    }
  }
  codespan(e) {
    if (e.charCodeAt(0) !== 96) return;
    let t = this.rules.inline.code.exec(e);
    if (t) {
      let n = t[2].replace(this.rules.other.newLineCharGlobal, " "), r = this.rules.other.nonSpaceChar.test(n), s = this.rules.other.startingSpaceChar.test(n) && this.rules.other.endingSpaceChar.test(n);
      return r && s && (n = n.substring(1, n.length - 1)), { type: "codespan", raw: t[0], text: n };
    }
  }
  br(e) {
    let t = e.charCodeAt(0);
    if (t !== 32 && t !== 92 && t !== 10) return;
    let n = this.rules.inline.br.exec(e);
    if (n) return { type: "br", raw: n[0] };
  }
  del(e, t, n = "") {
    if (e.charCodeAt(0) !== 126) return;
    let r = this.rules.inline.delLDelim.exec(e);
    if (!r) return;
    if (!(r[1] || "") || !n || this.rules.inline.punctuation.exec(n)) {
      let o = [...r[0]].length - 1, i, a, c = o, u = this.rules.inline.delRDelim, d = ae(this, t), h = t.length - e.length + o;
      if (d < h) return;
      t = t.slice(-1 * e.length + o);
      let p = d - h;
      for (u.lastIndex = 0; (r = u.exec(t)) !== null && !(r.index > p); ) {
        if (i = r[1] || r[2] || r[3] || r[4] || r[5] || r[6], !i || (a = [...i].length, a !== o)) continue;
        if (r[3] || r[4]) {
          c += a;
          continue;
        }
        if (c -= a, c > 0) continue;
        a = Math.min(a, a + c);
        let k = [...r[0]][0].length, m = e.slice(0, o + r.index + k + a), b = m.slice(o, -o);
        return { type: "del", raw: m, text: b, tokens: this.lexer.inlineTokens(b) };
      }
    }
  }
  autolink(e) {
    if (e.charCodeAt(0) !== 60) return;
    let t = this.rules.inline.autolink.exec(e);
    if (t) {
      let n, r;
      return t[2] === "@" ? (n = t[1], r = "mailto:" + n) : (n = t[1], r = n), { type: "link", raw: t[0], text: n, href: r, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  url(e) {
    let t;
    if (t = this.rules.inline.url.exec(e)) {
      let n, r;
      if (t[2] === "@") n = t[0], r = "mailto:" + n;
      else {
        let s;
        do
          s = t[0], t[0] = this.rules.inline._backpedal.exec(t[0])?.[0] ?? "";
        while (s !== t[0]);
        n = t[0], t[1] === "www." ? r = "http://" + t[0] : r = t[0];
      }
      return { type: "link", raw: t[0], text: n, href: r, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  inlineText(e) {
    let t = this.rules.inline.text.exec(e);
    if (t) {
      let n = this.lexer.state.inRawBlock;
      return { type: "text", raw: t[0], text: n ? t[0] : De(t[0]), escaped: n };
    }
  }
};
var w = class l {
  tokens;
  options;
  state;
  inlineQueue;
  tokenizer;
  constructor(e) {
    this.tokens = [], this.tokens.links = /* @__PURE__ */ Object.create(null), this.options = e || S, this.options.tokenizer = this.options.tokenizer || new _(), this.tokenizer = this.options.tokenizer, this.tokenizer.options = this.options, this.tokenizer.lexer = this, this.inlineQueue = [], this.state = { inLink: false, inRawBlock: false, linkEmitted: false, linkParenPossible: true, top: true };
    let t = { other: O, block: ee.normal, inline: F.normal };
    this.options.pedantic ? (t.block = ee.pedantic, t.inline = F.pedantic) : this.options.gfm && (t.block = ee.gfm, this.options.breaks ? t.inline = F.breaks : t.inline = F.gfm), this.tokenizer.rules = t;
  }
  static get rules() {
    return { block: ee, inline: F };
  }
  static lex(e, t) {
    return new l(t).lex(e);
  }
  static lexInline(e, t) {
    return new l(t).inlineTokens(e);
  }
  lex(e) {
    e = e.replace(O.carriageReturn, `
`), this.blockTokens(e, this.tokens);
    for (let t = 0; t < this.inlineQueue.length; t++) {
      let n = this.inlineQueue[t];
      this.state.inRawBlock = false, this.inlineTokens(n.src, n.tokens);
    }
    return this.inlineQueue = [], this.tokens;
  }
  blockTokens(e, t = [], n = false) {
    this.tokenizer.lexer = this;
    let r = this.state.lastToken;
    this.options.pedantic && (e = e.replace(O.tabCharGlobal, "    ").replace(O.spaceLine, ""));
    let s = 1 / 0, o, i = this.options.gfm && !this.options.pedantic && this.tokenizer.paragraph === _.prototype.paragraph;
    for (; e; ) {
      if (e.length < s) s = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      this.state.lastToken = t.at(-1);
      let a;
      if (this.options.extensions?.block?.some((u) => (a = u.call({ lexer: this }, e, t)) ? (e = e.substring(a.raw.length), t.push(a), true) : false)) continue;
      if (a = this.tokenizer.space(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        a.raw.length === 1 && u !== void 0 ? u.raw += `
` : t.push(a);
        continue;
      }
      if (a = this.tokenizer.code(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "paragraph" || u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.at(-1).src = u.text) : t.push(a);
        continue;
      }
      if (a = this.tokenizer.fences(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.heading(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.hr(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.blockquote(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.list(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.html(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.def(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "paragraph" || u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.raw, this.inlineQueue.at(-1).src = u.text) : (this.tokens.links[a.tag] || (this.tokens.links[a.tag] = { href: a.href, title: a.title }), t.push(a));
        continue;
      }
      if (a = this.tokenizer.table(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      if (a = this.tokenizer.lheading(e)) {
        e = e.substring(a.raw.length), t.push(a);
        continue;
      }
      let c = e;
      if (this.options.extensions?.startBlock) {
        let u = 1 / 0, d = e.slice(1), h;
        this.options.extensions.startBlock.forEach((p) => {
          h = p.call({ lexer: this }, d), typeof h == "number" && h >= 0 && (u = Math.min(u, h));
        }), u < 1 / 0 && u >= 0 && (c = e.substring(0, u + 1));
      }
      if (this.state.top && (a = this.tokenizer.paragraph(c))) {
        let u = t.at(-1);
        (n || u === o && i) && u?.type === "paragraph" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = u.text, o = u) : (t.push(a), o = a), n = c.length !== e.length, e = e.substring(a.raw.length);
        continue;
      }
      if (a = this.tokenizer.text(e)) {
        e = e.substring(a.raw.length);
        let u = t.at(-1);
        u?.type === "text" ? (u.raw += (u.raw.endsWith(`
`) ? "" : `
`) + a.raw, u.text += `
` + a.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = u.text) : t.push(a);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return this.state.top = true, this.state.lastToken = r, t;
  }
  inline(e, t = []) {
    return this.inlineQueue.push({ src: e, tokens: t }), t;
  }
  linkInText(e) {
    if (!e.includes("[")) return false;
    let t = this.tokenizer.rules.inline.link;
    for (let n of e.matchAll(this.tokenizer.rules.inline.blockSkip)) if (t.test(n[0]) && e.charAt(n.index - 1) !== "!") return true;
    for (let n of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)) {
      let r = n[0], s = r.lastIndexOf("[");
      if (!(r.charAt(0) === "!" || !Object.hasOwn(this.tokens.links, W(r.slice(s + 1, -1)))) && !(s > 1 && this.linkInText(r.slice(1, s - 1)))) return true;
    }
    return false;
  }
  inlineTokens(e, t = []) {
    this.tokenizer.lexer = this;
    let n = this.state.linkParenPossible;
    this.state.linkParenPossible = e.includes(")");
    try {
      return this.#t(e, t);
    } finally {
      this.state.linkParenPossible = n;
    }
  }
  #t(e, t) {
    let n = e.includes("*") || e.includes("_") || e.includes("~"), r = n || this.options.hooks?.emStrongMask || this.tokenizer.emStrong !== _.prototype.emStrong || this.tokenizer.del !== _.prototype.del ? this.#r(e) : e;
    if (!n) return this.#e(e, r, t);
    qe(this.tokenizer, r);
    try {
      return this.#e(e, r, t);
    } finally {
      ve(this.tokenizer);
    }
  }
  #e(e, t, n) {
    let r = false, s = "", o = 1 / 0;
    for (; e; ) {
      if (e.length < o) o = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      r || (s = ""), r = false;
      let i;
      if (this.options.extensions?.inline?.some((u) => (i = u.call({ lexer: this }, e, n)) ? (e = e.substring(i.raw.length), n.push(i), true) : false)) continue;
      if (i = this.tokenizer.escape(e)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.tag(e)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.link(e)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.reflink(e, this.tokens.links)) {
        e = e.substring(i.raw.length);
        let u = n.at(-1);
        i.type === "text" && u?.type === "text" ? (u.raw += i.raw, u.text += i.text) : n.push(i);
        continue;
      }
      let a = e[0];
      if (a === "*" || a === "_") {
        let u = t.length - e.length;
        if (oe(this.tokenizer, t, a) <= u) {
          let h = 1;
          for (; h < e.length && e.charCodeAt(h) === a.charCodeAt(0); ) h++;
          let p = e.substring(0, h), k = n.at(-1);
          k?.type === "text" && !k.escaped ? (k.raw += p, k.text += p) : n.push({ type: "text", raw: p, text: p, escaped: false }), e = e.substring(h), s = a, r = true;
          continue;
        }
      } else if (a === "~") {
        let u = t.length - e.length;
        if (ae(this.tokenizer, t) <= u) {
          let h = 1;
          for (; h < e.length && e.charCodeAt(h) === 126; ) h++;
          let p = e.substring(0, h), k = n.at(-1);
          k?.type === "text" && !k.escaped ? (k.raw += p, k.text += p) : n.push({ type: "text", raw: p, text: p, escaped: false }), e = e.substring(h), s = a, r = true;
          continue;
        }
      }
      if (i = this.tokenizer.emStrong(e, t, s)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.codespan(e)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.br(e)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.del(e, t, s)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (i = this.tokenizer.autolink(e)) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      if (!this.state.inLink && (i = this.tokenizer.url(e))) {
        e = e.substring(i.raw.length), n.push(i);
        continue;
      }
      let c = e;
      if (this.options.extensions?.startInline) {
        let u = 1 / 0, d = e.slice(1), h;
        this.options.extensions.startInline.forEach((p) => {
          h = p.call({ lexer: this }, d), typeof h == "number" && h >= 0 && (u = Math.min(u, h));
        }), u < 1 / 0 && u >= 0 && (c = e.substring(0, u + 1));
      }
      if (i = this.tokenizer.inlineText(c)) {
        e = e.substring(i.raw.length), i.raw.slice(-1) !== "_" && (s = i.raw.slice(-1)), r = true;
        let u = n.at(-1);
        u?.type === "text" ? (u.raw += i.raw, u.text += i.text) : n.push(i);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return n;
  }
  #n(e) {
    let { blockSkip: t, tag: n, autolink: r } = this.tokenizer.rules.inline, s = "", o = 0, i;
    for (t.lastIndex = 0; i = t.exec(e); ) {
      let a = i.index + (i[2] ? i[2].length : 0), c = i.index + i[0].length;
      if (e.charAt(a) === "<") {
        let u = e.slice(a), d = n.exec(u) || r.exec(u);
        if (!d) {
          t.lastIndex = a + 1;
          continue;
        }
        c = a + d[0].length, t.lastIndex = c;
      }
      s += e.slice(o, a) + "[" + "a".repeat(c - a - 2) + "]", o = c;
    }
    return s + e.slice(o);
  }
  #r(e) {
    let t = e;
    if (this.tokens.links && e.includes("[")) {
      let n = this.tokenizer.rules.inline.reflinkSearch, r = (s) => {
        let o = s.lastIndexOf("[");
        if (!Object.hasOwn(this.tokens.links, W(s.slice(o + 1, -1)))) return s;
        if (o > 1 && s.charAt(0) !== "!") {
          let i = s.slice(1, o - 1);
          if (this.linkInText(i)) return "[" + i.replace(n, r) + "][" + "a".repeat(s.length - o - 2) + "]";
        }
        return "[" + "a".repeat(s.length - 2) + "]";
      };
      t = t.replace(n, r);
    }
    return t = t.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode, (n, r, s) => s ? "+".repeat(n.length) : r ? r + n.slice(r.length, -r.length).replace(/`/g, "+") + r : n), t = this.#n(t), t = this.options.hooks?.emStrongMask?.call({ lexer: this }, t) ?? t, t;
  }
  infiniteLoopError(e) {
    let t = "Infinite loop on byte: " + e;
    if (this.options.silent) console.error(t);
    else throw new Error(t);
  }
};
var I = class {
  options;
  parser;
  constructor(e) {
    this.options = e || S;
  }
  space(e) {
    return "";
  }
  code({ text: e, lang: t, escaped: n }) {
    let r = (t || "").match(O.notSpaceStart)?.[0], s = e ? e.replace(O.endingNewline, "") + `
` : "";
    return r ? '<pre><code class="language-' + y(r) + '">' + (n ? s : y(s, true)) + `</code></pre>
` : "<pre><code>" + (n ? s : y(s, true)) + `</code></pre>
`;
  }
  blockquote({ tokens: e }) {
    return `<blockquote>
${this.parser.parse(e)}</blockquote>
`;
  }
  html({ text: e }) {
    return e;
  }
  def(e) {
    return "";
  }
  heading({ tokens: e, depth: t }) {
    return `<h${t}>${this.parser.parseInline(e)}</h${t}>
`;
  }
  hr(e) {
    return `<hr>
`;
  }
  list(e) {
    let t = e.ordered, n = e.start, r = "";
    for (let i = 0; i < e.items.length; i++) {
      let a = e.items[i];
      r += this.listitem(a);
    }
    let s = t ? "ol" : "ul", o = t && n !== 1 ? ' start="' + n + '"' : "";
    return "<" + s + o + `>
` + r + "</" + s + `>
`;
  }
  listitem(e) {
    return `<li>${this.parser.parse(e.tokens)}</li>
`;
  }
  checkbox({ checked: e }) {
    return "<input " + (e ? 'checked="" ' : "") + 'disabled="" type="checkbox"> ';
  }
  paragraph({ tokens: e }) {
    return `<p>${this.parser.parseInline(e)}</p>
`;
  }
  table(e) {
    let t = "", n = "";
    for (let s = 0; s < e.header.length; s++) n += this.tablecell(e.header[s]);
    t += this.tablerow({ text: n });
    let r = "";
    for (let s = 0; s < e.rows.length; s++) {
      let o = e.rows[s];
      n = "";
      for (let i = 0; i < o.length; i++) n += this.tablecell(o[i]);
      r += this.tablerow({ text: n });
    }
    return r && (r = `<tbody>${r}</tbody>`), `<table>
<thead>
` + t + `</thead>
` + r + `</table>
`;
  }
  tablerow({ text: e }) {
    return `<tr>
${e}</tr>
`;
  }
  tablecell(e) {
    let t = this.parser.parseInline(e.tokens), n = e.header ? "th" : "td";
    return (e.align ? `<${n} align="${e.align}">` : `<${n}>`) + t + `</${n}>
`;
  }
  strong({ tokens: e }) {
    return `<strong>${this.parser.parseInline(e)}</strong>`;
  }
  em({ tokens: e }) {
    return `<em>${this.parser.parseInline(e)}</em>`;
  }
  codespan({ text: e }) {
    return `<code>${y(e, true)}</code>`;
  }
  br(e) {
    return "<br>";
  }
  del({ tokens: e }) {
    return `<del>${this.parser.parseInline(e)}</del>`;
  }
  link({ href: e, title: t, text: n, tokens: r, autolink: s }) {
    let o = s ? y(n, true) : this.parser.parseInline(r), i = xe(e);
    if (i === null) return o;
    e = y(i, s);
    let a = '<a href="' + e + '"';
    return t && (a += ' title="' + y(t) + '"'), a += ">" + o + "</a>", a;
  }
  image({ href: e, title: t, text: n, tokens: r }) {
    r && (n = this.parser.parseInline(r, this.parser.textRenderer));
    let s = xe(e);
    if (s === null) return y(n);
    e = s;
    let o = `<img src="${y(e)}" alt="${y(n)}"`;
    return t && (o += ` title="${y(t)}"`), o += ">", o;
  }
  text(e) {
    return "tokens" in e && e.tokens ? this.parser.parseInline(e.tokens) : "escaped" in e && e.escaped ? e.text : y(e.text);
  }
};
var z = class {
  parser;
  strong({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  em({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  codespan({ text: e }) {
    return e;
  }
  del({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  html({ text: e }) {
    return e;
  }
  text({ text: e }) {
    return e;
  }
  link({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  image({ text: e, tokens: t }) {
    return t ? this.parser.parseInline(t, this) : e;
  }
  br() {
    return `
`;
  }
  checkbox({ raw: e }) {
    return e;
  }
};
var P = class l2 {
  options;
  renderer;
  textRenderer;
  constructor(e) {
    this.options = e || S, this.options.renderer = this.options.renderer || new I(), this.renderer = this.options.renderer, this.renderer.options = this.options, this.renderer.parser = this, this.textRenderer = new z(), this.textRenderer.parser = this;
  }
  static parse(e, t) {
    return new l2(t).parse(e);
  }
  static parseInline(e, t) {
    return new l2(t).parseInline(e);
  }
  parse(e) {
    this.renderer.parser = this;
    let t = "";
    for (let n = 0; n < e.length; n++) {
      let r = e[n];
      if (this.options.extensions?.renderers?.[r.type]) {
        let o = r, i = this.options.extensions.renderers[o.type].call({ parser: this }, o);
        if (i !== false || !["space", "hr", "heading", "code", "table", "blockquote", "list", "checkbox", "html", "def", "paragraph", "text"].includes(o.type)) {
          t += i === false ? "" : i ?? "";
          continue;
        }
      }
      let s = r;
      switch (s.type) {
        case "space": {
          t += this.renderer.space(s);
          break;
        }
        case "hr": {
          t += this.renderer.hr(s);
          break;
        }
        case "heading": {
          t += this.renderer.heading(s);
          break;
        }
        case "code": {
          t += this.renderer.code(s);
          break;
        }
        case "table": {
          t += this.renderer.table(s);
          break;
        }
        case "blockquote": {
          t += this.renderer.blockquote(s);
          break;
        }
        case "list": {
          t += this.renderer.list(s);
          break;
        }
        case "checkbox": {
          t += this.renderer.checkbox(s);
          break;
        }
        case "html": {
          t += this.renderer.html(s);
          break;
        }
        case "def": {
          t += this.renderer.def(s);
          break;
        }
        case "paragraph": {
          t += this.renderer.paragraph(s);
          break;
        }
        case "text": {
          t += this.renderer.text(s);
          break;
        }
        default: {
          let o = 'Token with "' + s.type + '" type was not found.';
          if (this.options.silent) return console.error(o), "";
          throw new Error(o);
        }
      }
    }
    return t;
  }
  parseInline(e, t = this.renderer) {
    this.renderer.parser = this;
    let n = "";
    for (let r = 0; r < e.length; r++) {
      let s = e[r];
      if (this.options.extensions?.renderers?.[s.type]) {
        let i = this.options.extensions.renderers[s.type].call({ parser: this }, s);
        if (i !== false || !["escape", "html", "link", "image", "checkbox", "strong", "em", "codespan", "br", "del", "text"].includes(s.type)) {
          n += i === false ? "" : i ?? "";
          continue;
        }
      }
      let o = s;
      switch (o.type) {
        case "escape": {
          n += t.text(o);
          break;
        }
        case "html": {
          n += t.html(o);
          break;
        }
        case "link": {
          n += t.link(o);
          break;
        }
        case "image": {
          n += t.image(o);
          break;
        }
        case "checkbox": {
          n += t.checkbox(o);
          break;
        }
        case "strong": {
          n += t.strong(o);
          break;
        }
        case "em": {
          n += t.em(o);
          break;
        }
        case "codespan": {
          n += t.codespan(o);
          break;
        }
        case "br": {
          n += t.br(o);
          break;
        }
        case "del": {
          n += t.del(o);
          break;
        }
        case "text": {
          n += t.text(o);
          break;
        }
        default: {
          let i = 'Token with "' + o.type + '" type was not found.';
          if (this.options.silent) return console.error(i), "";
          throw new Error(i);
        }
      }
    }
    return n;
  }
};
var A = class {
  options;
  block;
  constructor(e) {
    this.options = e || S;
  }
  static passThroughHooks = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens", "emStrongMask"]);
  static passThroughHooksRespectAsync = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens"]);
  preprocess(e) {
    return e;
  }
  postprocess(e) {
    return e;
  }
  processAllTokens(e) {
    return e;
  }
  emStrongMask(e) {
    return e;
  }
  provideLexer(e = this.block) {
    return e ? w.lex : w.lexInline;
  }
  provideParser(e = this.block) {
    return e ? P.parse : P.parseInline;
  }
};
function M(l3, e) {
  if (Array.isArray(e)) for (let t = 0; t < e.length; t++) l3.push(e[t]);
  else l3.push(e);
}
var ne = class {
  defaults = G();
  options = this.setOptions;
  parse = this.parseMarkdown(true);
  parseInline = this.parseMarkdown(false);
  Parser = P;
  Renderer = I;
  TextRenderer = z;
  Lexer = w;
  Tokenizer = _;
  Hooks = A;
  constructor(...e) {
    this.use(...e);
  }
  walkTokens(e, t) {
    let n = [];
    for (let r of e) switch (M(n, t.call(this, r)), r.type) {
      case "table": {
        let s = r;
        for (let o of s.header) M(n, this.walkTokens(o.tokens, t));
        for (let o of s.rows) for (let i of o) M(n, this.walkTokens(i.tokens, t));
        break;
      }
      case "list": {
        let s = r;
        M(n, this.walkTokens(s.items, t));
        break;
      }
      default: {
        let s = r;
        this.defaults.extensions?.childTokens?.[s.type] ? this.defaults.extensions.childTokens[s.type].forEach((o) => {
          let i = s[o].flat(1 / 0);
          M(n, this.walkTokens(i, t));
        }) : s.tokens && M(n, this.walkTokens(s.tokens, t));
      }
    }
    return n;
  }
  use(...e) {
    let t = this.defaults.extensions || { renderers: /* @__PURE__ */ Object.create(null), childTokens: /* @__PURE__ */ Object.create(null) };
    return e.forEach((n) => {
      let r = { ...n };
      if (r.async = this.defaults.async || r.async || false, n.extensions && (n.extensions.forEach((s) => {
        if (!s.name) throw new Error("extension name required");
        if ("renderer" in s) {
          let o = t.renderers[s.name];
          o ? t.renderers[s.name] = function(...i) {
            let a = s.renderer.apply(this, i);
            return a === false && (a = o.apply(this, i)), a;
          } : t.renderers[s.name] = s.renderer;
        }
        if ("tokenizer" in s) {
          if (!s.level || s.level !== "block" && s.level !== "inline") throw new Error("extension level must be 'block' or 'inline'");
          let o = t[s.level];
          o ? o.unshift(s.tokenizer) : t[s.level] = [s.tokenizer], s.start && (s.level === "block" ? t.startBlock ? t.startBlock.push(s.start) : t.startBlock = [s.start] : s.level === "inline" && (t.startInline ? t.startInline.push(s.start) : t.startInline = [s.start]));
        }
        "childTokens" in s && s.childTokens && (t.childTokens[s.name] = s.childTokens);
      }), r.extensions = t), n.renderer) {
        let s = this.defaults.renderer || new I(this.defaults);
        for (let o in n.renderer) {
          if (!(o in s)) throw new Error(`renderer '${o}' does not exist`);
          if (["options", "parser"].includes(o)) continue;
          let i = o, a = n.renderer[i], c = s[i];
          s[i] = (...u) => {
            let d = a.apply(s, u);
            return d === false && (d = c.apply(s, u)), d === false ? "" : d ?? "";
          };
        }
        r.renderer = s;
      }
      if (n.tokenizer) {
        let s = this.defaults.tokenizer || new _(this.defaults);
        for (let o in n.tokenizer) {
          if (!(o in s)) throw new Error(`tokenizer '${o}' does not exist`);
          if (["options", "rules", "lexer"].includes(o)) continue;
          let i = o, a = n.tokenizer[i], c = s[i];
          s[i] = (...u) => {
            let d = a.apply(s, u);
            return d === false && (d = c.apply(s, u)), d;
          };
        }
        r.tokenizer = s;
      }
      if (n.hooks) {
        let s = this.defaults.hooks || new A();
        for (let o in n.hooks) {
          if (!(o in s)) throw new Error(`hook '${o}' does not exist`);
          if (["options", "block"].includes(o)) continue;
          let i = o, a = n.hooks[i], c = s[i];
          A.passThroughHooks.has(o) ? s[i] = (u) => {
            if (s.options.async && A.passThroughHooksRespectAsync.has(o)) return (async () => {
              let h = await a.call(s, u);
              return c.call(s, h);
            })();
            let d = a.call(s, u);
            return c.call(s, d);
          } : s[i] = (...u) => {
            if (s.options.async) return (async () => {
              let h = await a.apply(s, u);
              return h === false && (h = await c.apply(s, u)), h;
            })();
            let d = a.apply(s, u);
            return d === false && (d = c.apply(s, u)), d;
          };
        }
        r.hooks = s;
      }
      if (n.walkTokens) {
        let s = this.defaults.walkTokens, o = n.walkTokens;
        r.walkTokens = function(i) {
          let a = [];
          return M(a, o.call(this, i)), s && M(a, s.call(this, i)), a;
        };
      }
      this.defaults = { ...this.defaults, ...r };
    }), this;
  }
  setOptions(e) {
    return this.defaults = { ...this.defaults, ...e }, this;
  }
  lexer(e, t) {
    return w.lex(e, t ?? this.defaults);
  }
  parser(e, t) {
    return P.parse(e, t ?? this.defaults);
  }
  parseMarkdown(e) {
    return (n, r) => {
      let s = { ...r }, o = { ...this.defaults, ...s }, i = this.onError(!!o.silent, !!o.async);
      if (this.defaults.async === true && s.async === false) return i(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));
      if (typeof n > "u" || n === null) return i(new Error("marked(): input parameter is undefined or null"));
      if (typeof n != "string") return i(new Error("marked(): input parameter is of type " + Object.prototype.toString.call(n) + ", string expected"));
      if (o.hooks && (o.hooks.options = o, o.hooks.block = e), o.async) return (async () => {
        let a = o.hooks ? await o.hooks.preprocess(n) : n, u = await (o.hooks ? await o.hooks.provideLexer(e) : e ? w.lex : w.lexInline)(a, o), d = o.hooks ? await o.hooks.processAllTokens(u) : u;
        o.walkTokens && await Promise.all(this.walkTokens(d, o.walkTokens));
        let p = await (o.hooks ? await o.hooks.provideParser(e) : e ? P.parse : P.parseInline)(d, o);
        return o.hooks ? await o.hooks.postprocess(p) : p;
      })().catch(i);
      try {
        o.hooks && (n = o.hooks.preprocess(n));
        let c = (o.hooks ? o.hooks.provideLexer(e) : e ? w.lex : w.lexInline)(n, o);
        o.hooks && (c = o.hooks.processAllTokens(c)), o.walkTokens && this.walkTokens(c, o.walkTokens);
        let d = (o.hooks ? o.hooks.provideParser(e) : e ? P.parse : P.parseInline)(c, o);
        return o.hooks && (d = o.hooks.postprocess(d)), d;
      } catch (a) {
        return i(a);
      }
    };
  }
  onError(e, t) {
    return (n) => {
      if (n.message += `
Please report this to https://github.com/markedjs/marked.`, e) {
        let r = "<p>An error occurred:</p><pre>" + y(n.message + "", true) + "</pre>";
        return t ? Promise.resolve(r) : r;
      }
      if (t) return Promise.reject(n);
      throw n;
    };
  }
};
var v = new ne();
function x(l3, e) {
  return v.parse(l3, e);
}
x.options = x.setOptions = function(l3) {
  return v.setOptions(l3), x.defaults = v.defaults, ue(x.defaults), x;
};
x.getDefaults = G;
x.defaults = S;
function jt(...l3) {
  return v.use(...l3), x.defaults = v.defaults, ue(x.defaults), x;
}
x.use = jt;
x.walkTokens = function(l3, e) {
  return v.walkTokens(l3, e);
};
x.parseInline = v.parseInline;
x.Parser = P;
x.parser = P.parse;
x.Renderer = I;
x.TextRenderer = z;
x.Lexer = w;
x.lexer = w.lex;
x.Tokenizer = _;
x.Hooks = A;
x.parse = x;
var En = x.options;
var zn = x.setOptions;
var Mn = x.walkTokens;
var Bn = x.parseInline;
var qn = P.parse;
var vn = w.lex;

// src/web-markdown-preview.ts
x.use({
  gfm: true,
  breaks: false
});
var SAFE_LINK_PATTERN = /^(?:(?:https?|mailto|tel):|note:\/\/note_[a-f0-9]{32}$|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i;
var NOTE_LINK_PATTERN = /^note:\/\/(note_[a-f0-9]{32})$/;
function renderMarkdown(markdown) {
  return sanitizeMarkdown(x.parse(markdown, { async: false }));
}
function sanitizeMarkdown(rendered) {
  const sanitized = purify_default.sanitize(rendered, {
    FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select", "option", "iframe", "object", "embed", "svg", "math", "video", "audio"],
    FORBID_ATTR: ["style", "data-source-start", "data-source-end"],
    RETURN_TRUSTED_TYPE: false,
    USE_PROFILES: { html: true },
    ALLOWED_URI_REGEXP: SAFE_LINK_PATTERN
  });
  const template = document.createElement("template");
  template.innerHTML = sanitized;
  for (const link of template.content.querySelectorAll("a")) {
    const note = NOTE_LINK_PATTERN.exec(link.getAttribute("href") ?? "");
    if (note?.[1]) {
      link.removeAttribute("href");
      link.dataset.noteId = note[1];
      link.classList.add("note-reference");
      continue;
    }
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  return template.innerHTML;
}

// src/knowledge-activity-markdown.tsx
var import_react5 = require("react");
var import_jsx_runtime3 = require("react/jsx-runtime");
function KnowledgeActivityMarkdown({ html: html2 }) {
  const article = (0, import_react5.useRef)(null);
  const outlineId = (0, import_react5.useId)();
  const [outlineOpen, setOutlineOpen] = (0, import_react5.useState)(true);
  const [headings, setHeadings] = (0, import_react5.useState)([]);
  (0, import_react5.useEffect)(() => {
    setHeadings(Array.from(article.current?.querySelectorAll("h1,h2,h3,h4,h5,h6") ?? []).map((node) => ({
      text: node.textContent?.trim() || "\u672A\u547D\u540D\u6807\u9898",
      level: Number(node.tagName.slice(1))
    })));
  }, [html2]);
  const jump = (index) => {
    const heading = article.current?.querySelectorAll("h1,h2,h3,h4,h5,h6")[index];
    const reader = article.current;
    if (!heading || !reader) return;
    reader.scrollTo({ top: reader.scrollTop + heading.getBoundingClientRect().top - reader.getBoundingClientRect().top - 12, behavior: "auto" });
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  };
  const firstLevel = Math.min(...headings.map((item) => item.level), 6);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsh-knowledge-activity-reading-layout", "data-outline-open": outlineOpen, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("article", { ref: article, className: "dsh-knowledge-activity-markdown", dangerouslySetInnerHTML: { __html: html2 } }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "dsh-knowledge-activity-outline", "aria-label": "\u6B63\u6587\u53F3\u4FA7\u5927\u7EB2", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "dsh-knowledge-activity-outline-toggle", "aria-label": outlineOpen ? "\u6536\u8D77\u5927\u7EB2" : "\u5C55\u5F00\u5927\u7EB2", title: outlineOpen ? "\u6536\u8D77\u5927\u7EB2" : "\u5C55\u5F00\u5927\u7EB2", "aria-expanded": outlineOpen, "aria-controls": outlineId, onClick: () => setOutlineOpen((value) => !value), children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.6", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("path", { d: "M4 5h16v14H4zM14 5v14M17 9h1M17 12h1M17 15h1" }) }),
        outlineOpen && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u5927\u7EB2" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { children: headings.length })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("nav", { id: outlineId, "aria-label": "\u6587\u6863\u5927\u7EB2", hidden: !outlineOpen, children: headings.length ? headings.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", title: item.text, style: { paddingInlineStart: 6 + (item.level - firstLevel) * 10 }, onClick: () => jump(index), children: item.text }, index)) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsh-knowledge-activity-outline-empty", children: "\u6682\u65E0\u6807\u9898" }) })
    ] })
  ] });
}

// src/knowledge-activity-notes.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
function KnowledgeActivityNotes({ sessionId, projectId, controller }) {
  const initial = controller.selection(sessionId);
  const [folderId, setFolderId] = (0, import_react6.useState)(initial.noteFolderId ?? null);
  const [crumbs, setCrumbs] = (0, import_react6.useState)(initial.noteCrumbs ?? [{ id: null, name: "\u5168\u90E8\u7B14\u8BB0" }]);
  const [selectedId, setSelectedId] = (0, import_react6.useState)(initial.noteDocumentId);
  const [nodes, setNodes] = (0, import_react6.useState)([]);
  const [content, setContent] = (0, import_react6.useState)();
  const [queryInput, setQueryInput] = (0, import_react6.useState)("");
  const [query, setQuery] = (0, import_react6.useState)("");
  const [listState, setListState] = (0, import_react6.useState)("loading");
  const [contentState, setContentState] = (0, import_react6.useState)("idle");
  const [error, setError] = (0, import_react6.useState)("");
  const listRequest = (0, import_react6.useRef)(new LatestRequest());
  const [refresh, setRefresh] = (0, import_react6.useState)(0);
  const loadNodes = (0, import_react6.useCallback)(async () => {
    const signal = listRequest.current.start();
    setListState("loading");
    setError("");
    try {
      const value = await loadNoteIndex({
        sessionId,
        ...projectId === void 0 ? {} : { projectId },
        parentId: folderId,
        query,
        ...signal === void 0 ? {} : { signal }
      });
      if (signal.aborted) return;
      setNodes(value);
      setListState("ready");
    } catch (reason) {
      if (signal?.aborted) return;
      setListState("error");
      setError(message(reason));
    }
  }, [folderId, projectId, query, sessionId]);
  (0, import_react6.useEffect)(() => {
    void loadNodes();
    return () => {
      listRequest.current.cancel();
    };
  }, [loadNodes, refresh]);
  (0, import_react6.useEffect)(() => {
    if (selectedId === void 0) {
      setContent(void 0);
      setContentState("idle");
      return;
    }
    const abort = new AbortController();
    setContentState("loading");
    setError("");
    void loadNoteContent({
      id: selectedId,
      sessionId,
      ...projectId === void 0 ? {} : { projectId },
      signal: abort.signal
    }).then((value) => {
      if (abort.signal.aborted) return;
      setContent(value);
      setContentState("ready");
    }).catch((reason) => {
      if (abort.signal.aborted) return;
      setContentState("error");
      setError(message(reason));
    });
    return () => {
      abort.abort();
    };
  }, [projectId, refresh, selectedId, sessionId]);
  const openFolder = (node) => {
    setFolderId(node.id);
    const nextCrumbs = [...crumbs, { id: node.id, name: node.name }];
    setCrumbs(nextCrumbs);
    setQuery("");
    setQueryInput("");
    controller.select(sessionId, { mode: "notes", noteFolderId: node.id, noteDocumentId: void 0, noteCrumbs: nextCrumbs });
  };
  const openCrumb = (crumb, index) => {
    setFolderId(crumb.id);
    const nextCrumbs = crumbs.slice(0, index + 1);
    setCrumbs(nextCrumbs);
    setSelectedId(void 0);
    controller.select(sessionId, { mode: "notes", noteFolderId: crumb.id, noteDocumentId: void 0, noteCrumbs: nextCrumbs });
  };
  const openNode = (node) => {
    if (node.kind === "folder") return openFolder(node);
    if (!node.editable) return;
    setSelectedId(node.id);
    controller.select(sessionId, { ...controller.selection(sessionId), mode: "notes", noteFolderId: folderId, noteDocumentId: node.id });
  };
  const closeDocument = () => {
    setSelectedId(void 0);
    setContent(void 0);
    controller.select(sessionId, { ...controller.selection(sessionId), mode: "notes", noteFolderId: folderId, noteDocumentId: void 0 });
  };
  const submitSearch = (event) => {
    event.preventDefault();
    setSelectedId(void 0);
    setContent(void 0);
    controller.select(sessionId, { noteDocumentId: void 0 });
    setQuery(queryInput.trim());
  };
  if (selectedId !== void 0) return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
    NoteReader,
    {
      value: content,
      state: contentState,
      error,
      onBack: closeDocument,
      onRetry: () => setRefresh((value) => value + 1)
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-browser", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("form", { className: "dsh-knowledge-activity-search", role: "search", onSubmit: submitSearch, children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconSearchOutlineRegular, { size: 16, "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("input", { "aria-label": "\u641C\u7D22\u7B14\u8BB0\u6587\u6863", value: queryInput, placeholder: "\u641C\u7D22\u7B14\u8BB0\u548C\u76EE\u5F55\u2026", onChange: (event) => setQueryInput(event.target.value) }),
      queryInput && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", onClick: () => {
        setQueryInput("");
        setQuery("");
      }, "aria-label": "\u6E05\u9664\u641C\u7D22", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 14 }) })
    ] }),
    !query && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("nav", { className: "dsh-knowledge-activity-breadcrumbs", "aria-label": "\u7B14\u8BB0\u76EE\u5F55\u8DEF\u5F84", children: crumbs.map((crumb, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
      index > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconChevronRightOutlineRegular, { size: 12 }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", "aria-current": index === crumbs.length - 1 ? "location" : void 0, onClick: () => openCrumb(crumb, index), children: crumb.name })
    ] }, `${crumb.id ?? "root"}-${index}`)) }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-list-heading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: query ? `\u201C${query}\u201D \u7684\u7ED3\u679C` : crumbs.at(-1)?.name ?? "\u7B14\u8BB0\u6587\u6863" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("small", { children: query ? "\u641C\u7D22\u5168\u90E8\u7B14\u8BB0" : `\u5F53\u524D\u663E\u793A ${nodes.length} \u9879` })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", className: "dsh-knowledge-activity-icon-button", "aria-label": "\u5237\u65B0\u7B14\u8BB0", title: "\u5237\u65B0", onClick: () => setRefresh((value) => value + 1), children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 14 }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dsh-knowledge-activity-list", "aria-busy": listState === "loading", children: listState === "loading" && nodes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityState, { label: "\u6B63\u5728\u8BFB\u53D6\u7B14\u8BB0\u2026" }) : listState === "error" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityError, { error, onRetry: () => setRefresh((value) => value + 1) }) : nodes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityEmpty, { query }) : nodes.map((node) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("button", { type: "button", className: "dsh-knowledge-activity-row", title: node.name, disabled: node.kind !== "folder" && !node.editable, onClick: () => openNode(node), children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsh-knowledge-activity-row-icon", children: node.kind === "folder" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconFolderOpenOutlineRegular, { size: 16 }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconDataOutlineRegular, { size: 16 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dsh-knowledge-activity-row-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: node.name }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("small", { children: node.kind === "folder" ? "\u76EE\u5F55" : node.editable ? formatSize(node.size) : "\u6682\u4E0D\u652F\u6301\u4FA7\u680F\u9884\u89C8" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dsh-knowledge-activity-row-meta", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("time", { dateTime: node.updatedAt, children: formatDate(node.updatedAt) }),
        node.kind === "folder" && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconChevronRightOutlineRegular, { size: 13 })
      ] })
    ] }, node.id)) })
  ] });
}
function NoteReader({ value, state, error, onBack, onRetry }) {
  const html2 = (0, import_react6.useMemo)(() => value === void 0 ? "" : renderMarkdown(value.content), [value]);
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-reader", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-reader-bar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("button", { type: "button", className: "dsh-knowledge-activity-back", onClick: onBack, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconChevronLeftOutlineRegular, { size: 14 }),
        "\u7B14\u8BB0\u76EE\u5F55"
      ] }),
      value && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
        formatDate(value.node.updatedAt),
        " \u66F4\u65B0"
      ] })
    ] }),
    state === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityState, { label: "\u6B63\u5728\u6253\u5F00\u7B14\u8BB0\u2026" }) : state === "error" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityError, { error, onRetry }) : value === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityState, { label: "\u6B63\u5728\u51C6\u5907\u7B14\u8BB0\u2026" }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-document-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsh-knowledge-activity-document-icon", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconDataOutlineRegular, { size: 18 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h2", { title: value.node.name, children: value.node.name }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("p", { children: [
            "\u7B14\u8BB0\u6587\u6863 \xB7 ",
            formatSize(value.node.size)
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(KnowledgeActivityMarkdown, { html: html2 })
    ] })
  ] });
}
function ActivityState({ label }) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("p", { className: "dsh-knowledge-activity-state", role: "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { "aria-hidden": "true" }),
    label
  ] });
}
function ActivityError({ error, onRetry }) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-error", role: "alert", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", onClick: onRetry, children: "\u91CD\u8BD5" })
  ] });
}
function ActivityEmpty({ query }) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsh-knowledge-activity-empty", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.IconDataOutlineRegular, { size: 20 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: query ? "\u6CA1\u6709\u627E\u5230\u76F8\u5173\u7B14\u8BB0" : "\u8FD9\u4E2A\u76EE\u5F55\u8FD8\u662F\u7A7A\u7684" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { children: query ? "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u9664\u641C\u7D22\u540E\u6D4F\u89C8\u76EE\u5F55\u3002" : "\u53EF\u4EE5\u5728\u5B8C\u6574\u5DE5\u4F5C\u533A\u4E2D\u65B0\u5EFA\u6216\u5BFC\u5165\u7B14\u8BB0\u3002" })
  ] });
}
function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "\u672A\u77E5\u65F6\u95F4";
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(date);
}
function formatSize(value) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
function message(reason) {
  return reason instanceof Error ? reason.message : String(reason);
}

// src/knowledge-activity-scope.tsx
var import_react7 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime5 = require("react/jsx-runtime");
function KnowledgeActivityScope({ mounts, selectedId, onSelect }) {
  const [open, setOpen] = (0, import_react7.useState)(false);
  const root = (0, import_react7.useRef)(null);
  const trigger = (0, import_react7.useRef)(null);
  const id = (0, import_react7.useId)();
  function dismiss(restore = false) {
    setOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  }
  (0, import_react7.useEffect)(() => {
    if (!open) return;
    const selected2 = root.current?.querySelector('[aria-selected="true"]') ?? root.current?.querySelector('[role="option"]');
    selected2?.focus({ preventScroll: true });
    selected2?.scrollIntoView({ block: "nearest" });
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function navigate(event) {
    const items = [...root.current?.querySelectorAll('[role="option"]') ?? []];
    const index = items.indexOf(document.activeElement);
    let next;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismiss(true);
      return;
    }
    if (event.key === "Tab") {
      dismiss(true);
      return;
    }
    if (event.key === "ArrowDown") next = items[(index + 1) % items.length];
    if (event.key === "ArrowUp") next = items[(index - 1 + items.length) % items.length];
    if (event.key === "Home") next = items[0];
    if (event.key === "End") next = items.at(-1);
    if (next) {
      event.preventDefault();
      event.stopPropagation();
      next.focus();
    }
  }
  const selected = mounts.find((mount) => mount.knowledgeBaseId === selectedId)?.base.name || "\u9009\u62E9\u77E5\u8BC6\u5E93";
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { ref: root, className: "dsh-knowledge-activity-scope", onBlur: (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "button",
      {
        ref: trigger,
        type: "button",
        className: "dsh-knowledge-activity-scope-trigger",
        "aria-haspopup": "listbox",
        "aria-controls": id,
        "aria-expanded": open,
        title: selected,
        onClick: () => setOpen((value) => !value),
        onKeyDown: (event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
          if (event.key === "Escape") dismiss();
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "dsh-knowledge-activity-scope-icon", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives2.IconDatabaseOutlineRegular, { size: 15 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("small", { children: "\u5F53\u524D\u77E5\u8BC6\u5E93" }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: selected })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives2.IconChevronDownOutlineRegular, { size: 14, className: open ? "is-open" : "" })
        ]
      }
    ),
    open && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { id, className: "dsh-knowledge-activity-scope-menu", role: "listbox", "aria-label": "\u5207\u6362\u77E5\u8BC6\u5E93", onKeyDown: navigate, children: mounts.map((mount) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "button",
      {
        type: "button",
        role: "option",
        tabIndex: -1,
        "aria-selected": selectedId === mount.knowledgeBaseId,
        title: mount.base.name,
        className: selectedId === mount.knowledgeBaseId ? "is-active" : "",
        onClick: () => {
          dismiss(true);
          onSelect(mount.knowledgeBaseId);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives2.IconDataOutlineRegular, { size: 15 }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: mount.base.name }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("small", { children: mount.inheritedFrom === "project" ? "\u9879\u76EE\u6302\u8F7D" : "\u4F1A\u8BDD\u6302\u8F7D" })
          ] })
        ]
      },
      mount.knowledgeBaseId
    )) })
  ] });
}

// src/collation.ts
var locales = ["en", "ru-RU", "zh-CN"];
function bucket(value) {
  if (/\p{Script=Han}/u.test(value)) return 2;
  if (/\p{Script=Cyrillic}/u.test(value)) return 1;
  return 0;
}
function compareNames(left, right, options) {
  const a = bucket(left), b = bucket(right);
  return a - b || left.localeCompare(right, locales[a], options);
}

// src/knowledge-activity-panel.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function KnowledgeActivityPanel(props) {
  const sessionId = String(props.sessionId);
  const projectId = props.useSessions((state) => state.byId[props.sessionId]?.cwd);
  const initial = props.controller.selection(sessionId);
  const [mode, setMode] = (0, import_react8.useState)(initial.mode ?? "knowledge");
  const [mounts, setMounts] = (0, import_react8.useState)([]);
  const [selectedBaseId, setSelectedBaseId] = (0, import_react8.useState)(initial.knowledgeBaseId);
  const [selectedDocumentId, setSelectedDocumentId] = (0, import_react8.useState)(initial.documentId);
  const [documents, setDocuments] = (0, import_react8.useState)([]);
  const [documentValue, setDocumentValue] = (0, import_react8.useState)();
  const [queryInput, setQueryInput] = (0, import_react8.useState)("");
  const [query, setQuery] = (0, import_react8.useState)("");
  const [mountState, setMountState] = (0, import_react8.useState)("loading");
  const [listState, setListState] = (0, import_react8.useState)("idle");
  const [documentState, setDocumentState] = (0, import_react8.useState)("idle");
  const [documentRefresh, setDocumentRefresh] = (0, import_react8.useState)(0);
  const [error, setError] = (0, import_react8.useState)("");
  const [nextCursor, setNextCursor] = (0, import_react8.useState)();
  const indexRequest = (0, import_react8.useRef)(new LatestRequest());
  const mountRequest = (0, import_react8.useRef)(new LatestRequest());
  const refreshMounts = (0, import_react8.useCallback)(async () => {
    const signal = mountRequest.current.start();
    setMountState("loading");
    setError("");
    try {
      const next = await loadMountedKnowledge(sessionId, projectId, signal);
      if (signal.aborted) return;
      setMounts(next);
      const current = props.controller.selection(sessionId);
      const selected = next.some((item) => item.knowledgeBaseId === current.knowledgeBaseId) ? current.knowledgeBaseId : next[0]?.knowledgeBaseId;
      props.controller.select(sessionId, {
        knowledgeBaseId: selected,
        documentId: selected === current.knowledgeBaseId ? current.documentId : void 0
      });
      setSelectedBaseId(selected);
      if (selected !== current.knowledgeBaseId) {
        setSelectedDocumentId(void 0);
        setDocumentValue(void 0);
      }
      setMountState("ready");
    } catch (reason) {
      if (signal?.aborted) return;
      setMountState("error");
      setError(message2(reason));
    }
  }, [projectId, props.controller, sessionId]);
  (0, import_react8.useEffect)(() => {
    void refreshMounts();
    return () => {
      mountRequest.current.cancel();
    };
  }, [refreshMounts]);
  const loadIndex = (0, import_react8.useCallback)(async (cursor, append = false) => {
    const signal = indexRequest.current.start();
    if (mounts.length === 0 || query.length === 0 && selectedBaseId === void 0) {
      setDocuments([]);
      setNextCursor(void 0);
      setListState("ready");
      return;
    }
    setListState("loading");
    setError("");
    try {
      const result = await loadKnowledgeDocumentIndex({
        sessionId,
        ...projectId === void 0 ? {} : { projectId },
        knowledgeBaseIds: query ? mounts.map((item) => item.knowledgeBaseId) : [selectedBaseId],
        ...query ? { query } : {},
        ...cursor === void 0 ? {} : { cursor },
        ...signal === void 0 ? {} : { signal }
      });
      if (signal.aborted) return;
      setDocuments((current) => append ? [...current, ...result.items] : result.items);
      setNextCursor(result.nextCursor);
      setListState("ready");
    } catch (reason) {
      if (signal?.aborted) return;
      setListState("error");
      setError(message2(reason));
    }
  }, [mounts, projectId, query, selectedBaseId, sessionId]);
  (0, import_react8.useEffect)(() => {
    void loadIndex();
    return () => {
      indexRequest.current.cancel();
    };
  }, [loadIndex]);
  (0, import_react8.useEffect)(() => {
    if (selectedDocumentId === void 0) {
      setDocumentValue(void 0);
      setDocumentState("idle");
      return;
    }
    const controller = new AbortController();
    setDocumentState("loading");
    setError("");
    void loadKnowledgeDocument({
      id: selectedDocumentId,
      sessionId,
      ...projectId === void 0 ? {} : { projectId },
      signal: controller.signal
    }).then((value) => {
      if (controller.signal.aborted) return;
      setDocumentValue(value);
      setDocumentState("ready");
    }).catch((reason) => {
      if (controller.signal.aborted) return;
      setDocumentState("error");
      setError(message2(reason));
    });
    return () => {
      controller.abort();
    };
  }, [documentRefresh, projectId, selectedDocumentId, sessionId]);
  const selectBase = (knowledgeBaseId) => {
    setSelectedBaseId(knowledgeBaseId);
    setSelectedDocumentId(void 0);
    setDocumentValue(void 0);
    setQueryInput("");
    setQuery("");
    props.controller.select(sessionId, { mode: "knowledge", knowledgeBaseId, documentId: void 0 });
  };
  const selectDocument = (document2) => {
    setSelectedBaseId(document2.knowledgeBaseId);
    setSelectedDocumentId(document2.id);
    props.controller.select(sessionId, {
      mode: "knowledge",
      knowledgeBaseId: document2.knowledgeBaseId,
      documentId: document2.id
    });
  };
  const closeDocument = () => {
    setSelectedDocumentId(void 0);
    setDocumentValue(void 0);
    props.controller.select(sessionId, {
      mode: "knowledge",
      documentId: void 0,
      ...selectedBaseId === void 0 ? {} : { knowledgeBaseId: selectedBaseId }
    });
  };
  const submitSearch = (event) => {
    event.preventDefault();
    setSelectedDocumentId(void 0);
    setDocumentValue(void 0);
    props.controller.select(sessionId, { documentId: void 0 });
    setQuery(queryInput.trim());
  };
  const clearSearch = () => {
    setQueryInput("");
    setQuery("");
  };
  const openWorkspace = () => {
    const noteId = props.controller.selection(sessionId).noteDocumentId;
    props.controller.openWorkspace(mode === "notes" ? { view: "notes", ...noteId === void 0 ? {} : { noteId } } : documentValue === void 0 ? void 0 : {
      knowledgeBaseId: documentValue.knowledgeBaseId,
      documentId: documentValue.id
    });
  };
  const selectMode = (nextMode) => {
    setMode(nextMode);
    props.controller.select(sessionId, { ...props.controller.selection(sessionId), mode: nextMode });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("section", { className: "dsh-knowledge-activity-panel", "data-knowledge-surface": "activity", "aria-label": "\u4F1A\u8BDD\u77E5\u8BC6\u5E93", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("header", { className: "dsh-knowledge-activity-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsh-knowledge-activity-mark", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconDatabaseOutlineRegular, { size: 17 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: "\u77E5\u8BC6\u5E93" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("small", { children: [
            "\u5F53\u524D\u4F1A\u8BDD \xB7 ",
            shortId(sessionId)
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-header-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: "dsh-knowledge-activity-icon-button", "aria-label": "\u5728\u5B8C\u6574\u5DE5\u4F5C\u533A\u4E2D\u6253\u5F00", title: "\u5B8C\u6574\u5DE5\u4F5C\u533A", onClick: openWorkspace, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconFullscreenOutlineRegular, { size: 16 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: "dsh-knowledge-activity-icon-button", "aria-label": "\u5173\u95ED\u4F1A\u8BDD\u77E5\u8BC6\u5E93", title: "\u5173\u95ED", onClick: () => props.controller.close(sessionId), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 16 }) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("nav", { className: "dsh-knowledge-activity-tabs", "aria-label": "\u77E5\u8BC6\u5E93\u5185\u5BB9\u7C7B\u578B", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: mode === "knowledge" ? "is-active" : "", "aria-pressed": mode === "knowledge", onClick: () => selectMode("knowledge"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconDatabaseOutlineRegular, { size: 15 }),
        "\u77E5\u8BC6\u6587\u6863"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: mode === "notes" ? "is-active" : "", "aria-pressed": mode === "notes", onClick: () => selectMode("notes"), children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconDataOutlineRegular, { size: 15 }),
        "\u7B14\u8BB0\u6587\u6863"
      ] })
    ] }),
    mode === "notes" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(KnowledgeActivityNotes, { sessionId, projectId, controller: props.controller }) : selectedDocumentId === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-browser", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("form", { className: "dsh-knowledge-activity-search", role: "search", onSubmit: submitSearch, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 16, "aria-hidden": "true" }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("input", { "aria-label": "\u641C\u7D22\u5F53\u524D\u4F1A\u8BDD\u77E5\u8BC6\u6587\u6863", value: queryInput, placeholder: "\u641C\u7D22\u5DF2\u6302\u8F7D\u77E5\u8BC6\u2026", onChange: (event) => setQueryInput(event.target.value) }),
        queryInput && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: clearSearch, "aria-label": "\u6E05\u9664\u641C\u7D22", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 14 }) })
      ] }),
      mountState === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityState2, { label: "\u6B63\u5728\u8BFB\u53D6\u4F1A\u8BDD\u6302\u8F7D\u2026" }) : mountState === "error" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityError2, { message: error, onRetry: () => {
        void refreshMounts();
      } }) : mounts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityEmpty2, { title: "\u5F53\u524D\u4F1A\u8BDD\u6CA1\u6709\u6302\u8F7D\u77E5\u8BC6\u5E93", description: "\u5728\u5B8C\u6574\u5DE5\u4F5C\u533A\u4E2D\u6302\u8F7D\u540E\uFF0C\u5C31\u80FD\u5728\u8FD9\u91CC\u968F\u624B\u67E5\u9605\u6587\u6863\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(KnowledgeActivityScope, { mounts, selectedId: selectedBaseId, onSelect: selectBase }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-list-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: query ? `\u201C${query}\u201D \u7684\u7ED3\u679C` : "\u77E5\u8BC6\u6587\u6863" }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { children: query ? "\u641C\u7D22\u5168\u90E8\u5DF2\u6302\u8F7D\u77E5\u8BC6\u5E93" : `\u5F53\u524D\u663E\u793A ${documents.length} \u9879` })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: "dsh-knowledge-activity-icon-button", "aria-label": "\u5237\u65B0\u6587\u6863", title: "\u5237\u65B0", onClick: () => {
            void loadIndex();
          }, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 14 }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-knowledge-activity-list", "aria-busy": listState === "loading", children: listState === "loading" && documents.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityState2, { label: "\u6B63\u5728\u8BFB\u53D6\u6587\u6863\u2026" }) : listState === "error" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityError2, { message: error, onRetry: () => {
          void loadIndex();
        } }) : documents.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityEmpty2, { title: query ? "\u6CA1\u6709\u627E\u5230\u76F8\u5173\u6587\u6863" : "\u8FD9\u91CC\u8FD8\u6CA1\u6709\u77E5\u8BC6\u6587\u6863", description: query ? "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u9664\u641C\u7D22\u540E\u6D4F\u89C8\u76EE\u5F55\u3002" : "\u5BA1\u6838\u901A\u8FC7\u6216\u76F4\u63A5\u56DE\u5199\u7684\u77E5\u8BC6\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupedDocuments, { documents, mounts, searching: Boolean(query), onSelect: selectDocument }),
          nextCursor && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: "dsh-knowledge-activity-load-more", disabled: listState === "loading", onClick: () => {
            void loadIndex(nextCursor, true);
          }, children: listState === "loading" ? "\u6B63\u5728\u52A0\u8F7D\u2026" : "\u52A0\u8F7D\u66F4\u591A" })
        ] }) })
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      DocumentReader,
      {
        value: documentValue,
        state: documentState,
        error,
        onBack: closeDocument,
        onRetry: () => setDocumentRefresh((value) => value + 1)
      }
    )
  ] });
}
function GroupedDocuments({ documents, mounts, searching, onSelect }) {
  const [opened, setOpened] = (0, import_react8.useState)(() => /* @__PURE__ */ new Set());
  const groups2 = (0, import_react8.useMemo)(() => {
    const result = /* @__PURE__ */ new Map();
    for (const doc of documents) {
      const key = JSON.stringify([doc.knowledgeBaseId, doc.group || ""]);
      const list = result.get(key) ?? [];
      list.push(doc);
      result.set(key, list);
    }
    return [...result].sort((a, b) => {
      const left = a[1][0]?.group || "", right = b[1][0]?.group || "";
      return Number(!left) - Number(!right) || compareNames(left, right);
    });
  }, [documents]);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_jsx_runtime6.Fragment, { children: groups2.map(([key, members]) => {
    const first = members[0];
    const name = first.group || "\u672A\u5206\u7EC4";
    const expanded = searching || opened.has(key);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("section", { className: "dsh-knowledge-activity-document-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: "dsh-knowledge-activity-group-toggle", "aria-expanded": expanded, onClick: () => setOpened((previous) => {
        const next = new Set(previous);
        if (expanded) next.delete(key);
        else next.add(key);
        return next;
      }), children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, { size: 14 }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: name }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { children: members.length })
      ] }),
      expanded && members.map((document2) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DocumentRow, { document: document2, baseName: searching ? mounts.find((item) => item.knowledgeBaseId === document2.knowledgeBaseId)?.base.name : void 0, onClick: () => onSelect(document2) }, document2.id))
    ] }, key);
  }) });
}
function DocumentRow({ document: document2, baseName, onClick }) {
  const stateLabel = document2.documentState === "resolved" ? "\u5DF2\u89E3\u51B3" : document2.documentState === "complete" ? "\u5DF2\u5B8C\u6210" : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: "dsh-knowledge-activity-row", title: `${document2.title}
${document2.relPath}`, onClick, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsh-knowledge-activity-row-icon", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconDataOutlineRegular, { size: 16 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dsh-knowledge-activity-row-copy", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: document2.title }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { children: baseName ? `${baseName} \xB7 ${document2.relPath}` : document2.relPath })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dsh-knowledge-activity-row-meta", children: [
      stateLabel && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("em", { children: stateLabel }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("time", { dateTime: document2.updatedAt, children: formatDate2(document2.updatedAt) })
    ] })
  ] });
}
function DocumentReader({ value, state, error, onBack, onRetry }) {
  const html2 = (0, import_react8.useMemo)(() => value === void 0 ? "" : renderMarkdown(readableMarkdown(value.content)), [value]);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-reader", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-reader-bar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: "dsh-knowledge-activity-back", onClick: onBack, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconChevronLeftOutlineRegular, { size: 14 }),
        "\u6587\u6863\u76EE\u5F55"
      ] }),
      value && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
        formatDate2(value.updatedAt),
        " \u66F4\u65B0"
      ] })
    ] }),
    state === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityState2, { label: "\u6B63\u5728\u6253\u5F00\u6587\u6863\u2026" }) : state === "error" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityError2, { message: error, onRetry }) : value === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ActivityState2, { label: "\u6B63\u5728\u51C6\u5907\u6587\u6863\u2026" }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-document-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsh-knowledge-activity-document-icon", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconDataOutlineRegular, { size: 18 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h2", { title: value.title, children: value.title }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { title: value.relPath, children: value.relPath })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(KnowledgeActivityMarkdown, { html: html2 })
    ] })
  ] });
}
function ActivityState2({ label }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("p", { className: "dsh-knowledge-activity-state", role: "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { "aria-hidden": "true" }),
    label
  ] });
}
function ActivityError2({ message: message3, onRetry }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-error", role: "alert", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6" }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { children: message3 }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: onRetry, children: "\u91CD\u8BD5" })
  ] });
}
function ActivityEmpty2({ title, description }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-knowledge-activity-empty", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives3.IconDatabaseOutlineRegular, { size: 20 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { children: description })
  ] });
}
function readableMarkdown(value) {
  return value.replace(/^---\s*\n[\s\S]*?\n---\s*\n*/u, "").replace(/^#\s+[^\n]+\n*/u, "");
}
function shortId(value) {
  return value.length <= 12 ? value : `${value.slice(0, 7)}\u2026${value.slice(-5)}`;
}
function formatDate2(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "\u672A\u77E5\u65F6\u95F4";
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(date);
}
function message2(reason) {
  return reason instanceof Error ? reason.message : String(reason);
}

// src/knowledge-activity-presentation.tsx
var import_react9 = require("react");
var import_jsx_runtime7 = require("react/jsx-runtime");
function KnowledgeActivityPresentation({ controller, sessionId, onClosed, children }) {
  const root = (0, import_react9.useRef)(null);
  const open = (0, import_react9.useSyncExternalStore)(controller.subscribe, () => controller.isOpen(sessionId));
  (0, import_react9.useLayoutEffect)(() => {
    const viewport = root.current;
    const panel = viewport?.firstElementChild;
    if (!viewport || !panel) return;
    let cancelled = false;
    let timeout;
    let reveal;
    const width = panel.getBoundingClientRect().width;
    panel.style.width = `${width > 1 ? width : 360}px`;
    viewport.toggleAttribute("inert", !open);
    const settle = () => {
      if (cancelled) return;
      cancelled = true;
      if (timeout !== void 0) clearTimeout(timeout);
      reveal?.cancel();
      panel.style.removeProperty("width");
      if (!open) onClosed();
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!open && reducedMotion) {
      settle();
      return;
    }
    const frame = requestAnimationFrame(() => {
      const transitions = [];
      for (let parent = viewport.parentElement; parent; parent = parent.parentElement) {
        for (const animation of parent.getAnimations()) {
          if ("transitionProperty" in animation && animation.transitionProperty === "grid-template-columns") transitions.push(animation);
        }
        if (transitions.length > 0) break;
      }
      if (open && transitions.length > 0) {
        for (const transition of transitions) transition.finish();
        panel.style.removeProperty("width");
        if (!reducedMotion) {
          reveal = panel.animate([
            { transform: "translateX(100%)" },
            { transform: "translateX(0)" }
          ], { duration: 180, easing: "cubic-bezier(.22, 1, .36, 1)" });
        }
      }
      timeout = setTimeout(settle, 1e3);
      void Promise.allSettled((reveal ? [reveal] : transitions).map((animation) => animation.finished)).then(settle);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (timeout !== void 0) clearTimeout(timeout);
      reveal?.cancel();
      panel.style.removeProperty("width");
    };
  }, [open, onClosed]);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { ref: root, className: "dsh-knowledge-activity-viewport", "aria-hidden": !open || void 0, children });
}

// src/knowledge-activity-controller.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
function createKnowledgeActivityController(ctx, options) {
  if (supportsDockedPanels(ctx)) return createDockedKnowledgeController(ctx, options);
  const runtime = ctx;
  const listeners = /* @__PURE__ */ new Set();
  const states = /* @__PURE__ */ new Map();
  let currentSessionId = normalizeSessionId(deriveCurrentSession(runtime.sessions.list.getSnapshot()));
  let mountedSessionId;
  let restoreFrame;
  let disposePanel;
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const cancelRestore = () => {
    if (restoreFrame === void 0) return;
    window.cancelAnimationFrame(restoreFrame);
    restoreFrame = void 0;
  };
  const unmount = () => {
    if (disposePanel === void 0) return false;
    const dispose = disposePanel;
    disposePanel = void 0;
    mountedSessionId = void 0;
    dispose();
    return true;
  };
  const mount = (sessionId, openDetails = true) => {
    if (mountedSessionId === sessionId && disposePanel !== void 0) {
      if (openDetails) ctx.layout.openDetails();
      return;
    }
    unmount();
    mountedSessionId = sessionId;
    const onClosed = () => {
      if (mountedSessionId === sessionId && states.get(sessionId)?.open !== true) unmount();
    };
    disposePanel = ctx.slots.register({ name: "details", priority: -3 }, (props) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(KnowledgeActivityPresentation, { sessionId, controller, onClosed, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(KnowledgeActivityPanel, { ...props, controller }) }, sessionId));
    if (openDetails) ctx.layout.openDetails();
  };
  const syncCurrentSession = () => {
    const nextSessionId = normalizeSessionId(deriveCurrentSession(runtime.sessions.list.getSnapshot()));
    if (nextSessionId === currentSessionId) return;
    cancelRestore();
    const wasMounted = unmount();
    currentSessionId = nextSessionId;
    if (nextSessionId !== void 0 && states.get(nextSessionId)?.open === true) {
      mount(nextSessionId, false);
      restoreFrame = window.requestAnimationFrame(() => {
        restoreFrame = void 0;
        if (currentSessionId === nextSessionId && mountedSessionId === nextSessionId && states.get(nextSessionId)?.open === true) {
          ctx.layout.openDetails();
        }
      });
    } else if (wasMounted) {
      ctx.layout.closeDetails();
    }
    notify();
  };
  const controller = {
    open(sessionId, selection) {
      const previous = states.get(sessionId);
      states.set(sessionId, { ...mergeActivitySelection(previous ?? {}, selection ?? {}), open: true });
      options.beforeOpen();
      if (sessionId === currentSessionId) {
        cancelRestore();
        mount(sessionId);
      }
      notify();
    },
    toggle(sessionId) {
      if (states.get(sessionId)?.open === true) controller.close(sessionId);
      else controller.open(sessionId);
    },
    close(sessionId, immediate = false) {
      const target = sessionId ?? currentSessionId;
      if (target === void 0) return;
      const previous = states.get(target) ?? { open: false };
      states.set(target, { ...previous, open: false });
      if (target === currentSessionId) {
        cancelRestore();
        if (mountedSessionId === target) ctx.layout.closeDetails();
        if (immediate) unmount();
      }
      notify();
    },
    isOpen: (sessionId) => states.get(sessionId)?.open === true,
    selection(sessionId) {
      const state = states.get(sessionId);
      return {
        ...state?.mode === void 0 ? {} : { mode: state.mode },
        ...state?.knowledgeBaseId === void 0 ? {} : { knowledgeBaseId: state.knowledgeBaseId },
        ...state?.documentId === void 0 ? {} : { documentId: state.documentId },
        ...state?.noteFolderId === void 0 ? {} : { noteFolderId: state.noteFolderId },
        ...state?.noteDocumentId === void 0 ? {} : { noteDocumentId: state.noteDocumentId },
        ...state?.noteCrumbs === void 0 ? {} : { noteCrumbs: state.noteCrumbs }
      };
    },
    select(sessionId, selection) {
      const previous = states.get(sessionId) ?? { open: true };
      states.set(sessionId, { ...mergeActivitySelection(previous, selection), open: previous.open });
      notify();
    },
    openWorkspace(target) {
      controller.close(void 0, true);
      options.openWorkspace(target);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      disposeSelection();
      cancelRestore();
      unmount();
      states.clear();
      listeners.clear();
    }
  };
  const disposeSelection = runtime.sessions.list.subscribe(syncCurrentSession);
  return controller;
}
function normalizeSessionId(value) {
  return typeof value === "string" && value.length > 0 ? value : void 0;
}
function createDockedKnowledgeController(ctx, options) {
  const selections = /* @__PURE__ */ new Map();
  const listeners = /* @__PURE__ */ new Set();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const current = () => normalizeSessionId(deriveCurrentSession(ctx.sessions.list.getSnapshot()));
  const panel = createDockedPanel(
    ctx,
    "@lemoncat7/dsh-knowledge/activity",
    "\u77E5\u8BC6\u5E93",
    (props) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(KnowledgeActivityPanel, { ...props, controller }),
    notify
  );
  const controller = {
    open(sessionId, selection) {
      if (selection !== void 0) controller.select(sessionId, selection);
      options.beforeOpen();
      panel.open(sessionId);
    },
    toggle(sessionId) {
      if (panel.isOpen(sessionId)) controller.close(sessionId);
      else controller.open(sessionId);
    },
    close(sessionId) {
      const target = sessionId ?? current();
      if (target !== void 0) panel.close(target);
    },
    isOpen: panel.isOpen,
    selection: (sessionId) => selections.get(sessionId) ?? {},
    select(sessionId, selection) {
      selections.set(sessionId, mergeActivitySelection(selections.get(sessionId) ?? {}, selection));
      notify();
    },
    openWorkspace(target) {
      controller.close();
      options.openWorkspace(target);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      panel.dispose();
      selections.clear();
      listeners.clear();
    }
  };
  return controller;
}

// src/theme-bridge.ts
var KNOWLEDGE_THEME_MESSAGE = "@lemoncat7/dsh-knowledge/host-theme";
var KNOWLEDGE_THEME_READY_MESSAGE = "@lemoncat7/dsh-knowledge/host-theme-ready";
var KNOWLEDGE_THEME_PROTOCOL_VERSION = 1;
function createKnowledgeHostTheme(snapshot) {
  return {
    type: KNOWLEDGE_THEME_MESSAGE,
    version: KNOWLEDGE_THEME_PROTOCOL_VERSION,
    colorScheme: snapshot.active.colorScheme,
    tokens: { ...KNOWLEDGE_PALETTE[snapshot.active.colorScheme] }
  };
}

// src/client.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var PLUGIN_ID = "@lemoncat7/dsh-knowledge";
var STYLE_ID = `${PLUGIN_ID}/client`;
var connectionClient = createConnectionClient();
var requestConnection = connectionClient.request;
var inject = ["slots", "theme", "layout", "sessions"];
function apply3(ctx) {
  ctx.effect(installStyles, "dsh-knowledge: client styles");
  const docked = supportsDockedPanels(ctx);
  let activity;
  const workspace = createKnowledgeWorkspaceController(ctx, () => {
    if (!docked) activity?.close(void 0, true);
  });
  ctx.effect(() => installCitationLinks((citation) => workspace.openDocument({ view: "citation", citation: JSON.stringify(citation) })), "dsh-knowledge: inline source navigation");
  ctx.inject(["inputTriggers"], (scoped) => {
    scoped.effect(() => scoped.inputTriggers.registerSource(createNoteMentionSource(
      (noteId) => workspace.openDocument({ view: "notes", noteId })
    )), "dsh-knowledge: @ note documents");
    scoped.effect(() => scoped.inputTriggers.registerSource(createWikiMentionSource()), "dsh-knowledge: @ wiki pages");
  });
  activity = createKnowledgeActivityController(ctx, {
    beforeOpen: () => {
      workspace.close();
      if (!docked) activatePluginWorkspace(PLUGIN_ID);
    },
    openWorkspace: (target) => {
      if (target === void 0) workspace.open();
      else workspace.openDocument(target);
    }
  });
  ctx.effect(() => observePluginWorkspace(PLUGIN_ID, () => {
    workspace.close();
    if (!docked) activity?.close(void 0, true);
  }), "dsh-knowledge: exclusive workspace");
  ctx.effect(() => () => {
    workspace.close();
    activity?.dispose();
  }, "dsh-knowledge: workspace lifecycle");
  ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
    name: "sidebar.footer.action",
    id: "knowledge",
    order: 21
    // Immediately after the appearance entry (order 20).
  }, (props) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(KnowledgeLauncher, { ...props, workspace, activity, docked: supportsDockedPanels(ctx) })));
  ctx.slots.inject("settings.plugins.tab", () => ctx.slots.register({
    name: "settings.plugins.tab",
    id: "knowledge",
    order: 20,
    label: () => "\u77E5\u8BC6\u5E93"
  }, KnowledgeConnectionCard));
  registerKnowledgeMountSelector(ctx);
  ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
    name: "conversation.chat.turnTail",
    id: "knowledge-writeback-status"
  }, (props) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(KnowledgeWritebackStatus, { sessionId: String(props.sessionId), turn: props.turn.turn, workspace })));
}
function KnowledgeWritebackStatus({
  sessionId,
  turn,
  workspace
}) {
  const [state, setState] = (0, import_react10.useState)();
  const [retrying, setRetrying] = (0, import_react10.useState)(false);
  const [readError, setReadError] = (0, import_react10.useState)();
  const client = (0, import_react10.useRef)();
  const container = (0, import_react10.useRef)(null);
  (0, import_react10.useEffect)(() => {
    setState(void 0);
    setRetrying(false);
    setReadError(void 0);
    const status = new WritebackStatusClient(
      `/knowledge-control/v1/writeback-status?sessionId=${encodeURIComponent(sessionId)}&turn=${turn}`,
      (value, pending, error) => {
        setState(value);
        setRetrying(pending);
        setReadError(error);
      }
    );
    client.current = status;
    const stopVisibility = container.current ? observeWritebackVisibility(
      container.current,
      status,
      () => subscribeWritebackChanges("conversation-web", () => status.invalidate())
    ) : void 0;
    return () => {
      stopVisibility?.();
      status.dispose();
      client.current = void 0;
    };
  }, [sessionId, turn]);
  if (state === void 0) return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { ref: container, children: readError && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-writeback-notice", role: "status", children: [
    readError,
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: () => workspace.openDocument({ view: "writeback", sessionId }), children: "\u7BA1\u7406\u56DE\u5199" })
  ] }) });
  const retry = () => client.current?.retry();
  const destinations = state.destinations ?? [];
  const summary = state.summary.replace(/^知识库回写\s*·\s*/u, "");
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { ref: container, className: "dsh-knowledge-writeback-notice", "data-status": state.status, children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-writeback-summary", role: "status", "aria-atomic": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: "\u77E5\u8BC6\u5E93\u56DE\u5199" }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("strong", { children: "@lemoncat7/dsh-knowledge" }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { title: state.error, children: summary }),
      (state.buffered || state.status === "failed" && state.retryable) && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", disabled: retrying, onClick: () => {
        void retry();
      }, children: retrying ? "\u5904\u7406\u4E2D\u2026" : state.buffered ? "\u7ACB\u5373\u56DE\u5199" : "\u91CD\u8BD5" }),
      state.status !== "completed" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: () => workspace.openDocument({ view: "writeback", sessionId }), children: "\u7BA1\u7406\u56DE\u5199" })
    ] }),
    destinations.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("ul", { className: "dsh-knowledge-writeback-destinations", "aria-label": "\u56DE\u5199\u76EE\u6807", children: destinations.map((destination, index) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("li", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-knowledge-writeback-base", children: destination.knowledgeBaseName }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-knowledge-writeback-separator", "aria-hidden": "true", children: "/" }),
      destination.documentId ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          type: "button",
          className: "dsh-knowledge-writeback-document",
          title: `\u6253\u5F00 ${destination.documentPath ?? destination.documentTitle}`,
          "aria-label": `\u5728\u77E5\u8BC6\u5E93\u4E2D\u6253\u5F00 ${destination.documentTitle}`,
          onClick: () => {
            workspace.openDocument({ knowledgeBaseId: destination.knowledgeBaseId, documentId: destination.documentId });
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("strong", { children: destination.documentPath ?? destination.documentTitle })
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("strong", { title: destination.documentTitle, children: `\u62DF\u65B0\u5EFA\uFF1A${destination.documentTitle}` }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { "data-disposition": destination.disposition, children: destination.disposition === "written" ? destination.documentState === "resolved" ? "\u5DF2\u89E3\u51B3" : destination.documentState === "complete" ? "\u5DF2\u5B8C\u6210" : "\u5DF2\u5199\u5165" : destination.documentState ? "\u5F85\u5BA1\u6838 \xB7 \u6807\u8BB0" + (destination.documentState === "resolved" ? "\u89E3\u51B3" : "\u5B8C\u6210") : "\u5F85\u5BA1\u6838" })
    ] }, `${destination.knowledgeBaseId}:${destination.documentId ?? destination.documentTitle}:${index}`)) }),
    state.status === "failed" && state.error && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "dsh-knowledge-writeback-error", role: "alert", children: state.error }),
    readError && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "dsh-knowledge-writeback-error", role: "status", children: readError })
  ] });
}
function createKnowledgeWorkspaceController(client, beforeOpen) {
  const listeners = /* @__PURE__ */ new Set();
  let disposeWorkspace;
  let target;
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const close = () => {
    if (disposeWorkspace === void 0) return;
    const dispose = disposeWorkspace;
    disposeWorkspace = void 0;
    dispose();
    notify();
  };
  let controller;
  const open = () => {
    if (disposeWorkspace !== void 0) return;
    beforeOpen();
    activatePluginWorkspace(PLUGIN_ID);
    disposeWorkspace = registerMainPanel(client, PLUGIN_ID, -1, (props) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(KnowledgeWorkspace, { ...props, client, workspace: controller }), close);
  };
  controller = {
    isOpen: () => disposeWorkspace !== void 0,
    open: () => {
      target = void 0;
      open();
      notify();
    },
    toggle: () => {
      if (disposeWorkspace !== void 0) return close();
      target = void 0;
      open();
      notify();
    },
    openDocument: (nextTarget) => {
      target = nextTarget;
      open();
      notify();
    },
    currentTarget: () => target,
    close,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
  return controller;
}
function KnowledgeConnectionCard() {
  const [current, setCurrent] = (0, import_react10.useState)();
  const [loadState, setLoadState] = (0, import_react10.useState)("loading");
  const [loadError, setLoadError] = (0, import_react10.useState)("");
  const [open, setOpen] = (0, import_react10.useState)(false);
  const [backend, setBackend] = (0, import_react10.useState)("local");
  const [remoteUrl, setRemoteUrl] = (0, import_react10.useState)("");
  const [remoteToken, setRemoteToken] = (0, import_react10.useState)("");
  const [timeout, setTimeoutValue] = (0, import_react10.useState)("10000");
  const [dirty, setDirty] = (0, import_react10.useState)(false);
  const [saving, setSaving] = (0, import_react10.useState)(false);
  const [message3, setMessage] = (0, import_react10.useState)();
  const load = (0, import_react10.useCallback)(async (signal) => {
    setLoadState("loading");
    setLoadError("");
    try {
      const value = await requestConnection("GET", void 0, signal);
      if (signal?.aborted) return;
      setCurrent(value);
      setLoadState("ready");
    } catch (error) {
      if (signal?.aborted) return;
      setLoadError(connectionErrorMessage(error));
      setLoadState("error");
    }
  }, []);
  (0, import_react10.useEffect)(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => {
      controller.abort();
    };
  }, [load]);
  (0, import_react10.useEffect)(() => {
    if (dirty || current === void 0) return;
    setBackend(current.backend);
    setRemoteUrl(current.remoteUrl ?? "");
    setTimeoutValue(String(current.remoteTimeoutMs ?? 1e4));
  }, [current, dirty]);
  const timeoutNumber = Number(timeout);
  const urlError = backend === "remote" ? validateRemoteUrl(remoteUrl) : void 0;
  const tokenError = backend === "remote" && !current?.tokenConfigured && remoteToken.trim().length === 0 ? "\u9996\u6B21\u8FDE\u63A5\u5FC5\u987B\u586B\u5199\u5BA2\u6237\u7AEF\u4EE4\u724C\u3002" : remoteToken.length > 0 && remoteToken.trim().length < 24 ? "\u4EE4\u724C\u81F3\u5C11\u9700\u8981 24 \u4E2A\u5B57\u7B26\u3002" : void 0;
  const timeoutError = !Number.isInteger(timeoutNumber) || timeoutNumber < 100 || timeoutNumber > 12e4 ? "\u8D85\u65F6\u5FC5\u987B\u662F 100 \u5230 120000 \u6BEB\u79D2\u4E4B\u95F4\u7684\u6574\u6570\u3002" : void 0;
  const invalid = urlError !== void 0 || tokenError !== void 0 || timeoutError !== void 0;
  const edit = (action) => {
    action();
    setDirty(true);
    setMessage(void 0);
  };
  const reset = () => {
    setBackend(current?.backend ?? "local");
    setRemoteUrl(current?.remoteUrl ?? "");
    setRemoteToken("");
    setTimeoutValue(String(current?.remoteTimeoutMs ?? 1e4));
    setDirty(false);
    setMessage(void 0);
  };
  const save = async () => {
    if (!dirty || invalid || !current?.writable || saving) return;
    setSaving(true);
    setMessage(void 0);
    try {
      const next = await requestConnection("PUT", {
        backend,
        remoteTimeoutMs: timeoutNumber,
        ...backend === "remote" ? { remoteUrl: remoteUrl.trim() } : {},
        ...backend === "remote" && remoteToken.trim().length > 0 ? { remoteToken: remoteToken.trim() } : {}
      });
      setCurrent(next);
      setRemoteToken("");
      setDirty(false);
      setMessage({
        kind: "success",
        text: backend === "remote" ? "\u5DF2\u9A8C\u8BC1\u5E76\u5207\u6362\u81F3\u8FDC\u7A0B\u77E5\u8BC6\u5E93\u3002" : "\u5DF2\u5207\u6362\u81F3\u672C\u5730\u77E5\u8BC6\u5E93\u3002"
      });
    } catch (error) {
      setMessage({ kind: "error", text: connectionErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("li", { className: `dsh-plugin-settings dsh-knowledge-settings-card${open ? " dsh-knowledge-settings-card--open" : ""}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("button", { type: "button", className: "dsh-knowledge-settings-header", "aria-expanded": open, onClick: () => {
      setOpen((value) => !value);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("strong", { children: "\u77E5\u8BC6\u5E93\u8FDE\u63A5" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { children: "\u9009\u62E9\u672C\u673A\u77E5\u8BC6\u5E93\uFF0C\u6216\u8FDE\u63A5\u4E00\u53F0\u4E2D\u592E DSH \u77E5\u8BC6\u5E93" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { className: "dsh-knowledge-settings-summary", children: [
        loadState === "loading" ? "\u8BFB\u53D6\u4E2D" : loadState === "error" ? "\u8FDE\u63A5\u5165\u53E3" : current?.backend === "remote" ? "\u8FDC\u7A0B" : "\u672C\u5730",
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("i", { "aria-hidden": "true" })
      ] })
    ] }),
    open && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "dsh-knowledge-settings-body", children: loadState === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "dsh-knowledge-settings-note", role: "status", children: "\u6B63\u5728\u8BFB\u53D6\u8FDE\u63A5\u914D\u7F6E\u2026" }) : loadState === "error" ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-settings-load-error", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: loadError }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: () => {
        void load();
      }, children: "\u91CD\u65B0\u8BFB\u53D6" })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("fieldset", { className: "dsh-knowledge-source-picker", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("legend", { children: "\u77E5\u8BC6\u5E93\u6765\u6E90" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("label", { className: backend === "local" ? "is-selected" : "", children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("input", { type: "radio", name: "dsh-knowledge-backend", checked: backend === "local", onChange: () => edit(() => {
            setBackend("local");
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("strong", { children: "\u672C\u5730" }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { children: "\u6570\u636E\u4FDD\u5B58\u5728\u5F53\u524D DSH \u7684 SQLite \u4E2D" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("label", { className: `${backend === "remote" ? "is-selected" : ""}${!current?.canSwitchRemote ? " is-disabled" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("input", { type: "radio", name: "dsh-knowledge-backend", checked: backend === "remote", disabled: !current?.canSwitchRemote, onChange: () => edit(() => {
            setBackend("remote");
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("strong", { children: "\u8FDC\u7A0B" }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { children: "\u53EC\u56DE\u548C\u56DE\u5199\u7EDF\u4E00\u4F7F\u7528\u4E2D\u592E\u77E5\u8BC6\u5E93" })
          ] })
        ] })
      ] }),
      !current?.canSwitchRemote && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "dsh-knowledge-settings-note", children: "\u5F53\u524D\u5B9E\u4F8B\u662F\u4E2D\u592E\u77E5\u8BC6\u5E93\u670D\u52A1\uFF0C\u4E0D\u80FD\u518D\u5207\u6362\u5230\u53E6\u4E00\u53F0\u8FDC\u7A0B\u670D\u52A1\u3002" }),
      backend === "remote" && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-remote-fields", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("label", { htmlFor: "dsh-knowledge-remote-url", children: [
          "\u670D\u52A1\u5668\u5730\u5740",
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("input", { id: "dsh-knowledge-remote-url", type: "url", value: remoteUrl, placeholder: "https://example.com/knowledge-api/v1", autoComplete: "url", onChange: (event) => edit(() => {
            setRemoteUrl(event.target.value);
          }), "aria-invalid": urlError !== void 0, "aria-describedby": urlError ? "dsh-knowledge-url-error" : void 0 }),
          urlError && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { id: "dsh-knowledge-url-error", className: "dsh-knowledge-field-error", children: urlError })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("label", { htmlFor: "dsh-knowledge-remote-token", children: [
          "\u5BA2\u6237\u7AEF\u4EE4\u724C",
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("input", { id: "dsh-knowledge-remote-token", type: "password", value: remoteToken, placeholder: current?.tokenConfigured ? "\u5DF2\u4FDD\u5B58\uFF1B\u7559\u7A7A\u5219\u4FDD\u6301\u4E0D\u53D8" : "\u7C98\u8D34\u5BA2\u6237\u7AEF\u4EE4\u724C", autoComplete: "new-password", onChange: (event) => edit(() => {
            setRemoteToken(event.target.value);
          }), "aria-invalid": tokenError !== void 0, "aria-describedby": "dsh-knowledge-token-help" }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { id: "dsh-knowledge-token-help", className: tokenError ? "dsh-knowledge-field-error" : void 0, children: tokenError ?? (current?.tokenConfigured ? "\u4EE4\u724C\u5DF2\u5B89\u5168\u4FDD\u5B58\uFF0C\u9875\u9762\u65E0\u6CD5\u8BFB\u53D6\uFF1B\u8F93\u5165\u65B0\u4EE4\u724C\u53EF\u8986\u76D6\u3002" : "\u4EE4\u724C\u4FDD\u5B58\u540E\u4E0D\u53EF\u8BFB\u53D6\uFF0C\u53EA\u80FD\u8986\u76D6\u3002") })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("label", { className: "dsh-knowledge-timeout-field", htmlFor: "dsh-knowledge-timeout", children: [
        "\u8BF7\u6C42\u8D85\u65F6\uFF08\u6BEB\u79D2\uFF09",
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("input", { id: "dsh-knowledge-timeout", type: "number", min: "100", max: "120000", step: "100", value: timeout, onChange: (event) => edit(() => {
          setTimeoutValue(event.target.value);
        }), "aria-invalid": timeoutError !== void 0 }),
        timeoutError && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("small", { className: "dsh-knowledge-field-error", children: timeoutError })
      ] }),
      !current?.writable && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "dsh-knowledge-settings-note", children: "\u5F53\u524D\u63D2\u4EF6\u6CA1\u6709\u914D\u7F6E\u6301\u4E45\u5316\u8DEF\u5F84\uFF0C\u65E0\u6CD5\u4FDD\u5B58\u8FDE\u63A5\u3002" }),
      message3 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: `dsh-knowledge-settings-message is-${message3.kind}`, role: message3.kind === "error" ? "alert" : "status", "aria-live": "polite", children: message3.text }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-settings-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: reset, disabled: !dirty || saving, children: "\u653E\u5F03\u66F4\u6539" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: "is-primary", onClick: () => {
          void save();
        }, disabled: !dirty || invalid || saving || !current?.writable, children: saving ? "\u6B63\u5728\u9A8C\u8BC1\u2026" : "\u9A8C\u8BC1\u5E76\u8FDE\u63A5" })
      ] })
    ] }) })
  ] });
}
function validateRemoteUrl(value) {
  try {
    const url = new URL(value.trim());
    const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return "\u8FDC\u7A0B\u77E5\u8BC6\u5E93\u5FC5\u987B\u4F7F\u7528 HTTPS\u3002";
    return void 0;
  } catch {
    return "\u8BF7\u8F93\u5165\u5B8C\u6574\u7684\u77E5\u8BC6\u5E93 API \u5730\u5740\u3002";
  }
}
function connectionErrorMessage(error) {
  const message3 = error instanceof Error ? error.message : String(error);
  if (message3.includes("Failed to fetch")) return "\u65E0\u6CD5\u8BBF\u95EE\u63D2\u4EF6\u8FDE\u63A5\u63A5\u53E3\uFF0C\u8BF7\u786E\u8BA4\u63D2\u4EF6\u670D\u52A1\u5DF2\u52A0\u8F7D\u3002";
  return message3 || "\u8FDE\u63A5\u914D\u7F6E\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u5730\u5740\u3001\u4EE4\u724C\u548C DSH \u65E5\u5FD7\u3002";
}
function KnowledgeLauncher({ wide, useSessions, workspace, activity, docked }) {
  const [open, setOpen] = (0, import_react10.useState)(workspace.isOpen());
  const currentSessionId = useSessions((state) => availableActivitySession(state, docked));
  const [activityOpen, setActivityOpen] = (0, import_react10.useState)(currentSessionId === void 0 ? false : activity.isOpen(currentSessionId));
  (0, import_react10.useEffect)(() => workspace.subscribe(() => {
    setOpen(workspace.isOpen());
  }), [workspace]);
  (0, import_react10.useEffect)(() => {
    const sync = () => {
      setActivityOpen(currentSessionId === void 0 ? false : activity.isOpen(currentSessionId));
    };
    sync();
    return activity.subscribe(sync);
  }, [activity, currentSessionId]);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: `dsh-knowledge-launcher${wide ? "" : " dsh-knowledge-launcher--rail"}`, role: "group", "aria-label": "\u77E5\u8BC6\u5E93\u5165\u53E3", children: [
    wide && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
      "button",
      {
        type: "button",
        className: `dsh-knowledge-trigger${wide ? "" : " dsh-knowledge-trigger--rail"}${open ? " is-active" : ""}`,
        "aria-label": open ? "\u8FD4\u56DE\u5BF9\u8BDD" : "\u6253\u5F00\u77E5\u8BC6\u5E93\u5DE5\u4F5C\u533A",
        "aria-pressed": open,
        title: open ? "\u8FD4\u56DE\u5BF9\u8BDD" : "\u6253\u5F00\u77E5\u8BC6\u5E93\u5DE5\u4F5C\u533A",
        onClick: () => workspace.toggle(),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives4.IconDataOutlineRegular, { size: wide ? 16 : 18 }),
          wide && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: "\u77E5\u8BC6\u5E93" })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(CalendarReminders, { openCalendar: (day) => workspace.openDocument({ view: "calendar", day }) }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      "button",
      {
        type: "button",
        className: `dsh-knowledge-trigger dsh-knowledge-panel-trigger${activityOpen ? " is-active" : ""}`,
        "aria-label": activityOpen ? "\u6536\u8D77\u4F1A\u8BDD\u77E5\u8BC6\u5E93" : "\u5C55\u5F00\u4F1A\u8BDD\u77E5\u8BC6\u5E93",
        "aria-expanded": activityOpen,
        disabled: currentSessionId === void 0,
        title: currentSessionId === void 0 ? "\u8FDB\u5165\u4F1A\u8BDD\u540E\u53EF\u5C55\u5F00\u77E5\u8BC6\u4FA7\u680F" : activityOpen ? "\u6536\u8D77\u4F1A\u8BDD\u77E5\u8BC6\u5E93" : "\u5C55\u5F00\u4F1A\u8BDD\u77E5\u8BC6\u5E93",
        onClick: () => {
          if (currentSessionId !== void 0) activity.toggle(currentSessionId);
        },
        children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives4.IconPanelLeftOutlineRegular, { size: 16, className: "dsh-knowledge-panel-right-icon" })
      }
    )
  ] });
}
function KnowledgeWorkspace({
  sessionId: scopedSessionId,
  useSessions,
  client,
  workspace
}) {
  const cachedConnectionView = connectionClient.peek();
  const cachedManagementPath = cachedConnectionView?.managementAvailable ? cachedConnectionView.managementPath : void 0;
  const [panelState, setPanelState] = (0, import_react10.useState)(cachedConnectionView === void 0 ? "loading" : cachedManagementPath === void 0 ? "unavailable" : "ready");
  const [managementPath, setManagementPath] = (0, import_react10.useState)(cachedManagementPath);
  const [panelError, setPanelError] = (0, import_react10.useState)("");
  const [target, setTarget] = (0, import_react10.useState)(workspace.currentTarget());
  const selectedSessionId = useSessions((state) => deriveCurrentSession(state));
  const sessionId = scopedSessionId ?? selectedSessionId;
  const projectId = useSessions((state) => sessionId === void 0 ? void 0 : state.byId[sessionId]?.cwd);
  const knowledgeUrl = managementPath === void 0 ? void 0 : knowledgePanelUrl(managementPath, sessionId, projectId, target);
  const frame = (0, import_react10.useRef)(null);
  const themeFrame = (0, import_react10.useRef)(0);
  const connectionRequest = (0, import_react10.useRef)(null);
  const managementPathRef = (0, import_react10.useRef)(managementPath);
  managementPathRef.current = managementPath;
  const loadManagement = (0, import_react10.useCallback)(async (background = false) => {
    connectionRequest.current?.abort();
    const controller = new AbortController();
    connectionRequest.current = controller;
    if (!background) setPanelState("loading");
    setPanelError("");
    try {
      const connection = await requestConnection("GET", void 0, controller.signal);
      if (controller.signal.aborted) return;
      if (!connection.managementAvailable || connection.managementPath === void 0) {
        setManagementPath(void 0);
        setPanelState("unavailable");
        return;
      }
      setManagementPath(connection.managementPath);
      setPanelState("ready");
    } catch (error) {
      if (controller.signal.aborted) return;
      if (background && managementPathRef.current !== void 0 && !(error instanceof ConnectionRequestError && [401, 403, 404].includes(error.status))) {
        setPanelError(connectionErrorMessage(error));
        return;
      }
      setManagementPath(void 0);
      setPanelError(connectionErrorMessage(error));
      setPanelState("error");
    } finally {
      if (connectionRequest.current === controller) connectionRequest.current = null;
    }
  }, []);
  (0, import_react10.useEffect)(() => {
    void loadManagement(managementPathRef.current !== void 0);
    const reconnect = () => {
      void loadManagement(managementPathRef.current !== void 0);
    };
    window.addEventListener("online", reconnect);
    return () => {
      connectionRequest.current?.abort();
      window.removeEventListener("online", reconnect);
    };
  }, [loadManagement]);
  (0, import_react10.useEffect)(() => workspace.subscribe(() => {
    setTarget(workspace.currentTarget());
  }), [workspace]);
  const sendTheme = (0, import_react10.useCallback)(() => {
    const currentFrame = frame.current;
    if (currentFrame === null) return;
    const target2 = currentFrame.contentWindow;
    if (target2 === null) return;
    target2.postMessage(
      createKnowledgeHostTheme(client.theme.getTheme()),
      frameOrigin(currentFrame) ?? "*"
    );
  }, [client]);
  const scheduleTheme = (0, import_react10.useCallback)(() => {
    if (themeFrame.current !== 0) window.cancelAnimationFrame(themeFrame.current);
    themeFrame.current = window.requestAnimationFrame(() => {
      themeFrame.current = 0;
      sendTheme();
    });
  }, [sendTheme]);
  (0, import_react10.useEffect)(() => {
    const off = client.on("theme/change", scheduleTheme);
    const onMessage = (event) => {
      const currentFrame = frame.current;
      if (event.source !== currentFrame?.contentWindow) return;
      const expectedOrigin = frameOrigin(currentFrame);
      if (expectedOrigin !== void 0 && event.origin !== expectedOrigin) return;
      const data = event.data;
      if (data?.type === "@lemoncat7/dsh-worklog/open-session" && typeof data.sessionId === "string" && data.sessionId.length > 0 && data.sessionId.length <= 256) {
        const navigation = client.get("uiWorkspace");
        if (navigation) {
          navigation.openSession(data.sessionId);
          activatePluginWorkspace("conversation");
        }
      }
      if (data?.type === KNOWLEDGE_THEME_READY_MESSAGE && data.version === KNOWLEDGE_THEME_PROTOCOL_VERSION) sendTheme();
    };
    window.addEventListener("message", onMessage);
    scheduleTheme();
    return () => {
      off();
      window.removeEventListener("message", onMessage);
      if (themeFrame.current !== 0) window.cancelAnimationFrame(themeFrame.current);
    };
  }, [client, scheduleTheme, sendTheme]);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("section", { className: "dsh-knowledge-workspace", "data-knowledge-surface": "workspace", "aria-labelledby": "dsh-knowledge-workspace-title", children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("header", { className: "dsh-knowledge-workspace-header", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", "data-knowledge-workspace-close": true, onClick: workspace.close, "aria-label": "\u8FD4\u56DE\u4F1A\u8BDD", title: "\u8FD4\u56DE\u4F1A\u8BDD", children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives4.IconChevronLeftOutlineRegular, { size: 15 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives4.IconDataOutlineRegular, { size: 18 }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("h2", { id: "dsh-knowledge-workspace-title", children: "\u77E5\u8BC6\u5E93" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: "\u6587\u6863\u3001\u5BA1\u6838\u3001\u6302\u8F7D\u4E0E\u8BBF\u95EE\u7BA1\u7406" })
      ] })
    ] }) }),
    panelState === "ready" && panelError && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-connection-warning", role: "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("span", { children: [
        "\u8FDE\u63A5\u590D\u67E5\u6682\u672A\u5B8C\u6210\uFF0C\u5F53\u524D\u9875\u9762\u5DF2\u4FDD\u7559\u3002",
        panelError
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: () => {
        void loadManagement(true);
      }, children: "\u91CD\u8BD5" })
    ] }),
    panelState === "ready" && knowledgeUrl !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("iframe", { ref: frame, className: "dsh-knowledge-frame", src: knowledgeUrl, title: "\u77E5\u8BC6\u5E93\u7BA1\u7406\u53F0", onLoad: sendTheme }) : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "dsh-knowledge-panel-state", role: panelState === "error" ? "alert" : "status", "aria-live": "polite", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "dsh-knowledge-panel-state-icon", "aria-hidden": "true", children: panelState === "loading" ? "\xB7\xB7\xB7" : panelState === "error" ? "!" : "\u2014" }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("h3", { children: panelState === "loading" ? "\u6B63\u5728\u6253\u5F00\u77E5\u8BC6\u5E93\u2026" : panelState === "error" ? "\u6682\u65F6\u65E0\u6CD5\u6253\u5F00\u77E5\u8BC6\u5E93" : "\u8FD9\u53F0 DSH \u672A\u542F\u7528\u77E5\u8BC6\u5E93\u7BA1\u7406\u53F0" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: panelState === "loading" ? "\u6B63\u5728\u786E\u8BA4\u5F53\u524D\u5B9E\u4F8B\u662F\u5426\u63D0\u4F9B\u7BA1\u7406\u9875\u9762\u3002" : panelState === "error" ? panelError : "\u672C\u5730\u53EC\u56DE\u548C\u56DE\u5199\u4ECD\u53EF\u4F7F\u7528\u3002\u5F53\u524D profile \u5DF2\u663E\u5F0F\u5173\u95ED exposeWeb\uFF1B\u91CD\u65B0\u542F\u7528\u540E\u5373\u53EF\u5728\u8FD9\u91CC\u7BA1\u7406\u3002\u4F7F\u7528\u8FDC\u7A0B\u77E5\u8BC6\u5E93\u65F6\uFF0C\u8BF7\u524D\u5F80\u4E2D\u592E DSH \u7684\u77E5\u8BC6\u5E93\u7BA1\u7406\u53F0\u3002" }),
        panelState === "error" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", onClick: () => {
          void loadManagement();
        }, children: "\u91CD\u8BD5" })
      ] })
    ] })
  ] });
}
function knowledgePanelUrl(managementPath, sessionId, projectId, target) {
  const params = new URLSearchParams();
  if (sessionId !== void 0) params.set("sessionId", sessionId);
  if (projectId !== void 0) params.set("projectId", projectId);
  if (target !== void 0) {
    if (target.view === "citation") {
      params.set("citation", target.citation);
    } else if (target.view === "writeback") {
      params.set("view", "writeback");
      params.set("sessionId", target.sessionId);
    } else if (target.view === "notes") {
      params.set("view", "notes");
      if (target.noteId !== void 0) params.set("noteId", target.noteId);
    } else if (target.view === "calendar") {
      params.set("view", "calendar");
      if (target.day !== void 0) params.set("calendarDay", target.day);
    } else {
      params.set("knowledgeBaseId", target.knowledgeBaseId);
      params.set("documentId", target.documentId);
    }
  }
  const query = params.toString();
  return query.length === 0 ? managementPath : `${managementPath}${managementPath.includes("?") ? "&" : "?"}${query}`;
}
function frameOrigin(frame) {
  try {
    const origin = new URL(frame.src).origin;
    return origin === "null" ? void 0 : origin;
  } catch {
    return void 0;
  }
}
function installStyles() {
  const previous = document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`);
  previous?.remove();
  const style = document.createElement("style");
  style.dataset.plugin = PLUGIN_ID;
  style.dataset.pluginCss = STYLE_ID;
  const scope = ":is(.dsh-knowledge-trigger, .dsh-knowledge-activity-panel, .dsh-knowledge-workspace, .dsh-knowledge-settings-card, .dsh-knowledge-writeback-notice)";
  style.textContent = knowledgeDesignCss(scope, "body[data-ds-dark-theme] " + scope, false) + client_default + knowledge_activity_default + settingsSurfaceCss;
  document.head.appendChild(style);
  return () => {
    style.remove();
  };
}
/*! Bundled license information:

dompurify/dist/purify.es.mjs:
  (*! @license DOMPurify 3.4.18 | (c) Cure53 and other contributors | Released under the Apache license 2.0 and Mozilla Public License 2.0 | github.com/cure53/DOMPurify/blob/3.4.18/LICENSE *)
  (*! regenerator-runtime -- Copyright (c) 2014-present, Facebook, Inc. -- license (MIT): https://github.com/babel/babel/blob/main/packages/babel-helpers/LICENSE *)
*/
return module.exports; } });
//# sourceMappingURL=client.js.map
