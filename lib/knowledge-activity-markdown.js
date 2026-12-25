import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
/** Shared read-only document body. Headings come from the sanitized rendered DOM,
 * so code fences, duplicate names and inline formatting match the actual page. */
export function KnowledgeActivityMarkdown({ html }) {
    const article = useRef(null);
    const outlineId = useId();
    const [outlineOpen, setOutlineOpen] = useState(true);
    const [headings, setHeadings] = useState([]);
    useEffect(() => {
        setHeadings(Array.from(article.current?.querySelectorAll('h1,h2,h3,h4,h5,h6') ?? []).map(node => ({
            text: node.textContent?.trim() || '未命名标题', level: Number(node.tagName.slice(1)),
        })));
    }, [html]);
    const jump = (index) => {
        const heading = article.current?.querySelectorAll('h1,h2,h3,h4,h5,h6')[index];
        const reader = article.current;
        if (!heading || !reader)
            return;
        reader.scrollTo({ top: reader.scrollTop + heading.getBoundingClientRect().top - reader.getBoundingClientRect().top - 12, behavior: 'auto' });
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
    };
    const firstLevel = Math.min(...headings.map(item => item.level), 6);
    return _jsxs("div", { className: "dsh-knowledge-activity-reading-layout", "data-outline-open": outlineOpen, children: [_jsx("article", { ref: article, className: "dsh-knowledge-activity-markdown", dangerouslySetInnerHTML: { __html: html } }), _jsxs("aside", { className: "dsh-knowledge-activity-outline", "aria-label": "\u6B63\u6587\u53F3\u4FA7\u5927\u7EB2", children: [_jsxs("button", { type: "button", className: "dsh-knowledge-activity-outline-toggle", "aria-label": outlineOpen ? '收起大纲' : '展开大纲', title: outlineOpen ? '收起大纲' : '展开大纲', "aria-expanded": outlineOpen, "aria-controls": outlineId, onClick: () => setOutlineOpen(value => !value), children: [_jsx("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.6", "aria-hidden": "true", children: _jsx("path", { d: "M4 5h16v14H4zM14 5v14M17 9h1M17 12h1M17 15h1" }) }), outlineOpen && _jsxs(_Fragment, { children: [_jsx("strong", { children: "\u5927\u7EB2" }), _jsx("small", { children: headings.length })] })] }), _jsx("nav", { id: outlineId, "aria-label": "\u6587\u6863\u5927\u7EB2", hidden: !outlineOpen, children: headings.length ? headings.map((item, index) => _jsx("button", { type: "button", title: item.text, style: { paddingInlineStart: 6 + (item.level - firstLevel) * 10 }, onClick: () => jump(index), children: item.text }, index))
                            : _jsx("span", { className: "dsh-knowledge-activity-outline-empty", children: "\u6682\u65E0\u6807\u9898" }) })] })] });
}
//# sourceMappingURL=knowledge-activity-markdown.js.map