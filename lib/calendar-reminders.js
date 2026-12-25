import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { nextAckRequestId } from './calendar-ack-id.js';
const endpoint = '/worklog-control/v1/calendar-';
export function CalendarReminders({ openCalendar }) {
    const [value, setValue] = useState(), [open, setOpen] = useState(false), [error, setError] = useState('');
    const [pending, setPending] = useState(), [refresh, setRefresh] = useState(0);
    const popover = useRef(null), locked = useRef(false), ids = useRef(new Map());
    const seenMemory = useRef(new Set());
    useEffect(() => {
        const controller = new AbortController();
        let timer, reading = false;
        async function load() {
            if (document.hidden || reading || controller.signal.aborted)
                return;
            clearTimeout(timer);
            reading = true;
            let delay = 60_000;
            try {
                const response = await fetch(endpoint + 'reminders', { credentials: 'same-origin', signal: controller.signal, headers: { 'x-dsh-worklog-client': 'workspace' } });
                if (!response.ok)
                    throw Error('到期提醒暂时无法读取');
                const next = await response.json();
                if (controller.signal.aborted)
                    return;
                setValue(next);
                setError('');
                const key = '@lemoncat7/calendar-reminders/seen/' + next.calendarId;
                let seen = [];
                try {
                    seen = JSON.parse(localStorage.getItem(key) ?? '[]');
                    if (!Array.isArray(seen))
                        seen = [];
                }
                catch { /* Storage is optional. */ }
                const incoming = next.items.map(item => item.id + ':' + item.remindAt);
                if (incoming.some(id => !seen.includes(id) && !seenMemory.current.has(key + ':' + id))) {
                    setOpen(true);
                    for (const id of incoming)
                        seenMemory.current.add(key + ':' + id);
                    try {
                        localStorage.setItem(key, JSON.stringify([...new Set([...seen, ...incoming])].slice(-500)));
                    }
                    catch { /* Badge remains available without persistence. */ }
                }
                if (next.nextAt)
                    delay = Math.max(1000, Math.min(delay, next.nextAt - Date.now()));
            }
            catch (e) {
                if (!controller.signal.aborted)
                    setError(e instanceof Error ? e.message : '到期提醒暂时无法读取');
            }
            finally {
                reading = false;
                if (!controller.signal.aborted)
                    timer = setTimeout(() => { void load(); }, delay);
            }
        }
        const visible = () => { clearTimeout(timer); if (!document.hidden)
            void load(); };
        document.addEventListener('visibilitychange', visible);
        void load();
        return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible); };
    }, [refresh]);
    useEffect(() => {
        const element = popover.current;
        if (!element || !open)
            return;
        if (typeof element.showPopover === 'function') {
            element.setAttribute('popover', 'manual');
            element.showPopover();
        }
    }, [open]);
    async function acknowledge(item) {
        if (locked.current || !value)
            return;
        locked.current = true;
        setPending(item.id);
        setError('');
        const signature = value.calendarId + ':' + item.id + ':' + item.remindAt;
        try {
            // Minted inside the try so a throwing id source can never skip `finally` and
            // leave locked/pending set (that disabled every "知道了" button for good).
            if (!ids.current.has(signature))
                ids.current.set(signature, nextAckRequestId());
            const response = await fetch(endpoint + 'reminder-ack', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-dsh-worklog-client': 'workspace' },
                body: JSON.stringify({ calendarId: value.calendarId, id: item.id, remindAt: item.remindAt, requestId: ids.current.get(signature) }) });
            if (!response.ok) {
                const result = await response.json();
                throw Error(result.error ?? '提醒确认失败，请重试');
            }
            ids.current.delete(signature);
            setValue(current => current && ({ ...current, items: current.items.filter(row => row.id !== item.id || row.remindAt !== item.remindAt), total: Math.max(0, current.total - 1) }));
            setRefresh(n => n + 1);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : '提醒确认失败，请重试');
        }
        finally {
            locked.current = false;
            setPending(undefined);
        }
    }
    const count = value?.total ?? 0;
    return _jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "dsh-knowledge-trigger dsh-calendar-reminder-trigger", "aria-label": `到期提醒${count ? '，' + count + ' 项' : ''}`, "aria-expanded": open, title: error || '到期提醒', onClick: () => setOpen(current => !current), children: [_jsxs("svg", { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: "1", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [_jsx("path", { d: "M3.5 6a4.5 4.5 0 0 1 9 0v3l1 2v.5h-11V11l1-2V6Z" }), _jsx("path", { d: "M6.5 13a1.5 1.5 0 0 0 3 0" })] }), count > 0 && _jsx("small", { children: count > 99 ? '99+' : count })] }), open && _jsxs("div", { ref: popover, className: "dsh-calendar-reminders", role: "region", "aria-label": "\u5230\u671F\u63D0\u9192", children: [_jsxs("header", { children: [_jsxs("strong", { children: ["\u5230\u671F\u63D0\u9192", count > 0 ? ' · ' + count : ''] }), _jsx("button", { type: "button", "aria-label": "\u6536\u8D77\u5230\u671F\u63D0\u9192", onClick: () => setOpen(false), children: "\u6536\u8D77" })] }), error && _jsxs("p", { role: "alert", children: [error, _jsx("button", { type: "button", onClick: () => setRefresh(n => n + 1), children: "\u91CD\u8BD5" })] }), !count && _jsx("p", { children: "\u6CA1\u6709\u5F85\u5904\u7406\u7684\u5230\u671F\u63D0\u9192\u3002" }), _jsx("div", { className: "dsh-calendar-reminder-list", children: value?.items.map(item => _jsxs("article", { children: [_jsxs("button", { type: "button", className: "dsh-calendar-reminder-open", onClick: () => { openCalendar(item.day); setOpen(false); }, children: [_jsx("strong", { children: item.title }), _jsx("time", { children: new Intl.DateTimeFormat('zh-CN', { timeZone: value.timeZone, dateStyle: 'short', timeStyle: 'short' }).format(item.remindAt) })] }), _jsx("button", { type: "button", disabled: pending !== undefined, onClick: () => { void acknowledge(item); }, children: pending === item.id ? '保存中…' : '知道了' })] }, item.id + ':' + item.remindAt)) }), _jsx("p", { className: "dsh-calendar-reminder-help", children: "\u77E5\u6653\u540E\u4ECE\u8FD9\u91CC\u79FB\u9664\uFF0C\u65E5\u5386\u6761\u76EE\u548C iCloud \u63D0\u9192\u4FDD\u6301\u4E0D\u53D8\u3002" })] })] });
}
//# sourceMappingURL=calendar-reminders.js.map