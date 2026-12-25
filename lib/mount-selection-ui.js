import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
/** Same-origin conversation control; the host owns the actual session mount. */
const MOUNT_SELECTION_PATH = '/knowledge-control/v1/mount-selection';
/** Same-origin control surfaces require this marker; without it the host answers 401. */
const CLIENT_HEADER = { 'x-dsh-knowledge-client': 'conversation-web' };
const NO_SELECTION = '';
function isCandidate(value) {
    if (value === null || typeof value !== 'object')
        return false;
    const item = value;
    return typeof item.knowledgeBaseId === 'string' && item.knowledgeBaseId.length > 0
        && typeof item.name === 'string';
}
function isSelectionView(value) {
    if (value === null || typeof value !== 'object')
        return false;
    const view = value;
    return typeof view.sessionId === 'string'
        && (view.selected === null || isCandidate(view.selected))
        && Array.isArray(view.candidates) && view.candidates.every(isCandidate);
}
const ENGLISH_LEAK = /knowledge client header is required|requires an explicit request|connection is being switched/iu;
function errorMessage(value, fallback) {
    const text = value !== null && typeof value === 'object' && typeof value.error === 'string'
        ? value.error
        : fallback;
    // Never surface the host's English protocol strings in the composer.
    return ENGLISH_LEAK.test(text) ? '知识库选择暂不可用，请刷新页面后重试' : text;
}
async function readSelection(sessionId, signal) {
    const response = await fetch(`${MOUNT_SELECTION_PATH}?sessionId=${encodeURIComponent(sessionId)}`, {
        cache: 'no-store', headers: { ...CLIENT_HEADER, accept: 'application/json' }, signal,
    });
    const payload = await response.json().catch(() => undefined);
    if (!response.ok)
        throw new Error(errorMessage(payload, `读取知识库选择失败（HTTP ${response.status}）`));
    if (!isSelectionView(payload))
        throw new Error('知识库选择接口返回了无效数据。');
    return payload;
}
async function writeSelection(sessionId, knowledgeBaseId, signal) {
    const response = await fetch(MOUNT_SELECTION_PATH, {
        method: 'POST', cache: 'no-store',
        headers: { ...CLIENT_HEADER, accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, knowledgeBaseId }), signal,
    });
    const payload = await response.json().catch(() => undefined);
    if (!response.ok)
        throw new Error(errorMessage(payload, `切换知识库失败（HTTP ${response.status}）`));
    if (!isSelectionView(payload))
        throw new Error('知识库选择接口返回了无效数据。');
    return payload;
}
/**
 * Compact composer chip that opens a small list. A native <select> is not used because the
 * composer swallows the first click on form controls, which left the menu unopenable.
 * The default stays "no library": nothing is recalled until the user picks one.
 */
export function KnowledgeMountSelector({ sessionId }) {
    const [view, setView] = useState();
    const [error, setError] = useState();
    const [busy, setBusy] = useState(false);
    const [open, setOpen] = useState(false);
    const revision = useRef(0);
    const root = useRef(null);
    useEffect(() => {
        const controller = new AbortController();
        const token = ++revision.current;
        setView(undefined);
        setError(undefined);
        void readSelection(sessionId, controller.signal).then(value => { if (token === revision.current)
            setView(value); }, (reason) => {
            if (token !== revision.current || controller.signal.aborted)
                return;
            setError(reason instanceof Error ? reason.message : String(reason));
        });
        return () => { revision.current++; controller.abort(); };
    }, [sessionId]);
    useEffect(() => {
        if (!open)
            return;
        const close = (event) => {
            if (root.current !== null && !root.current.contains(event.target))
                setOpen(false);
        };
        const escape = (event) => { if (event.key === 'Escape')
            setOpen(false); };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);
    const selectedId = view?.selected?.knowledgeBaseId ?? NO_SELECTION;
    const selectedName = view?.selected?.name ?? '不使用';
    const candidates = view?.candidates ?? [];
    const selectedMissing = view?.selected !== null && view?.selected !== undefined
        && !candidates.some(candidate => candidate.knowledgeBaseId === view.selected.knowledgeBaseId);
    const choose = useCallback(async (next) => {
        if (busy || view === undefined)
            return;
        setOpen(false);
        setBusy(true);
        setError(undefined);
        try {
            const controller = new AbortController();
            setView(await writeSelection(sessionId, next === NO_SELECTION ? null : next, controller.signal));
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
        }
        finally {
            setBusy(false);
        }
    }, [busy, sessionId, view]);
    const options = [
        { id: NO_SELECTION, label: '不使用知识库' },
        ...(selectedMissing && view?.selected ? [{ id: view.selected.knowledgeBaseId, label: `${view.selected.name}（当前）` }] : []),
        ...candidates.map(candidate => ({ id: candidate.knowledgeBaseId, label: candidate.name })),
    ];
    return _jsxs("span", { className: "dsh-knowledge-mount-selector", ref: root, children: [_jsxs("button", { type: "button", className: "dsh-knowledge-mount-chip", "aria-haspopup": "listbox", "aria-expanded": open, title: view?.selected ? `当前会话使用：${selectedName}（切换后下一次回答生效）` : '当前会话未使用知识库', disabled: busy || view === undefined, onMouseDown: event => { event.stopPropagation(); event.preventDefault(); setOpen(value => !value); }, children: [_jsx("span", { className: "dsh-knowledge-mount-caption", children: "\u77E5\u8BC6\u5E93" }), _jsx("span", { className: "dsh-knowledge-mount-value", children: busy ? '切换中…' : selectedName }), _jsx("span", { className: "dsh-knowledge-mount-caret", "aria-hidden": "true", children: "\u25BE" })] }), open && _jsx("span", { className: "dsh-knowledge-mount-menu", role: "listbox", "aria-label": "\u9009\u62E9\u77E5\u8BC6\u5E93", children: options.map(option => _jsx("button", { type: "button", role: "option", "aria-selected": option.id === selectedId, className: `dsh-knowledge-mount-option${option.id === selectedId ? ' is-selected' : ''}`, onMouseDown: event => event.stopPropagation(), onClick: () => { void choose(option.id); }, children: option.label }, option.id === NO_SELECTION ? '__none' : option.id)) }), error !== undefined && _jsx("span", { className: "dsh-knowledge-mount-error", role: "alert", title: error, children: error })] });
}
function KnowledgeMountSlot(props) {
    return _jsx(KnowledgeMountSelector, { sessionId: String(props.sessionId) });
}
/** Register the selector at the left of the composer tool row. */
export function registerKnowledgeMountSelector(ctx) {
    ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'knowledge-mount-selector',
        order: 12,
    }, KnowledgeMountSlot));
}
//# sourceMappingURL=mount-selection-ui.js.map