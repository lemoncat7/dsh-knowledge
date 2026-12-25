import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
import { IconChevronDownOutlineRegular, IconDatabaseOutlineRegular, IconDataOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
/** Controlled selection, with the same focus/keyboard contract as the web select. */
export function KnowledgeActivityScope({ mounts, selectedId, onSelect }) {
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const trigger = useRef(null);
    const id = useId();
    function dismiss(restore = false) {
        setOpen(false);
        if (restore)
            trigger.current?.focus({ preventScroll: true });
    }
    useEffect(() => {
        if (!open)
            return;
        const selected = root.current?.querySelector('[aria-selected="true"]')
            ?? root.current?.querySelector('[role="option"]');
        selected?.focus({ preventScroll: true });
        selected?.scrollIntoView({ block: 'nearest' });
        const outside = (event) => {
            if (!root.current?.contains(event.target))
                setOpen(false);
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open]);
    function navigate(event) {
        const items = [...(root.current?.querySelectorAll('[role="option"]') ?? [])];
        const index = items.indexOf(document.activeElement);
        let next;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            dismiss(true);
            return;
        }
        if (event.key === 'Tab') {
            dismiss(true);
            return;
        }
        if (event.key === 'ArrowDown')
            next = items[(index + 1) % items.length];
        if (event.key === 'ArrowUp')
            next = items[(index - 1 + items.length) % items.length];
        if (event.key === 'Home')
            next = items[0];
        if (event.key === 'End')
            next = items.at(-1);
        if (next) {
            event.preventDefault();
            event.stopPropagation();
            next.focus();
        }
    }
    const selected = mounts.find(mount => mount.knowledgeBaseId === selectedId)?.base.name || '选择知识库';
    return _jsxs("div", { ref: root, className: "dsh-knowledge-activity-scope", onBlur: event => {
            if (!event.currentTarget.contains(event.relatedTarget))
                setOpen(false);
        }, children: [_jsxs("button", { ref: trigger, type: "button", className: "dsh-knowledge-activity-scope-trigger", "aria-haspopup": "listbox", "aria-controls": id, "aria-expanded": open, title: selected, onClick: () => setOpen(value => !value), onKeyDown: event => {
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        event.preventDefault();
                        setOpen(true);
                    }
                    if (event.key === 'Escape')
                        dismiss();
                }, children: [_jsx("span", { className: "dsh-knowledge-activity-scope-icon", children: _jsx(IconDatabaseOutlineRegular, { size: 15 }) }), _jsxs("span", { children: [_jsx("small", { children: "\u5F53\u524D\u77E5\u8BC6\u5E93" }), _jsx("strong", { children: selected })] }), _jsx(IconChevronDownOutlineRegular, { size: 14, className: open ? 'is-open' : '' })] }), open && _jsx("div", { id: id, className: "dsh-knowledge-activity-scope-menu", role: "listbox", "aria-label": "\u5207\u6362\u77E5\u8BC6\u5E93", onKeyDown: navigate, children: mounts.map(mount => _jsxs("button", { type: "button", role: "option", tabIndex: -1, "aria-selected": selectedId === mount.knowledgeBaseId, title: mount.base.name, className: selectedId === mount.knowledgeBaseId ? 'is-active' : '', onClick: () => { dismiss(true); onSelect(mount.knowledgeBaseId); }, children: [_jsx(IconDataOutlineRegular, { size: 15 }), _jsxs("span", { children: [_jsx("strong", { children: mount.base.name }), _jsx("small", { children: mount.inheritedFrom === 'project' ? '项目挂载' : '会话挂载' })] })] }, mount.knowledgeBaseId)) })] });
}
//# sourceMappingURL=knowledge-activity-scope.js.map