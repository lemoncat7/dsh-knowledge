import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// DSH 0.1.7 renamed size-suffixed icon exports to weight-suffixed ones;
// aliases keep every call site (and the contract tests) on legacy names.
import {
  IconChevronLeftOutlineRegular as IconChevronLeftOutline14,
  IconChevronDownOutlineRegular as IconChevronDownOutline14,
  IconCloseOutlineRegular as IconCloseOutline16,
  IconDatabaseOutlineRegular as IconDatabaseOutline16,
  IconDataOutlineRegular as IconDataOutline16,
  IconRefreshOutlineRegular as IconRefreshOutline14,
  IconSearchOutlineRegular as IconSearchOutline16,
  IconFullscreenOutlineRegular as IconFullscreenOutline16,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { KnowledgeDocument, KnowledgeDocumentSummary, ResolvedKnowledgeMount } from './domain.js'
import {
  loadKnowledgeDocument,
  loadKnowledgeDocumentIndex,
  loadMountedKnowledge,
} from './knowledge-activity-api.js'
import type { KnowledgeActivityController } from './knowledge-activity-controller.js'
import { useActivityReader } from './knowledge-activity-reader.js'
import { KnowledgeActivityNotes } from './knowledge-activity-notes.js'
import { KnowledgeActivityMarkdown } from './knowledge-activity-markdown.js'
import { KnowledgeActivityScope } from './knowledge-activity-scope.js'
import { LatestRequest } from './latest-request.js'
import { renderMarkdown } from './web-markdown-preview.js'
import { compareNames } from './collation.js'

type DetailsProps = PropsRuntime<'details'>

export function KnowledgeActivityPanel(
  props: DetailsProps & { controller: KnowledgeActivityController },
): JSX.Element {
  const sessionId = String(props.sessionId)
  const projectId = props.useSessions((state: SessionListState) => state.byId[props.sessionId]?.cwd)
  const initial = props.controller.selection(sessionId)
  const [mode, setMode] = useState<'knowledge' | 'notes'>(initial.mode ?? 'knowledge')
  const [mounts, setMounts] = useState<ResolvedKnowledgeMount[]>([])
  const [selectedBaseId, setSelectedBaseId] = useState(initial.knowledgeBaseId)
  const [selectedDocumentId, setSelectedDocumentId] = useState(initial.documentId)
  const [documents, setDocuments] = useState<KnowledgeDocumentSummary[]>([])
  const reader = useActivityReader(sessionId, projectId, mode === 'knowledge' ? selectedDocumentId : undefined, loadKnowledgeDocument)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [mountState, setMountState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [listState, setListState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState('')
  const [nextPage, setNextPage] = useState<{ cursor: string; total: number }>()
  const seenCursors = useRef(new Set<string>())
  const indexRequest = useRef(new LatestRequest())
  const mountRequest = useRef(new LatestRequest())

  const refreshMounts = useCallback(async (): Promise<void> => {
    const signal = mountRequest.current.start()
    setMountState('loading')
    setError('')
    try {
      const next = await loadMountedKnowledge(sessionId, projectId, signal)
      if (signal.aborted) return
      setMounts(next)
      const current = props.controller.selection(sessionId)
      const selected = next.some(item => item.knowledgeBaseId === current.knowledgeBaseId)
        ? current.knowledgeBaseId
        : next[0]?.knowledgeBaseId
      props.controller.select(sessionId, {
        knowledgeBaseId: selected,
        documentId: selected === current.knowledgeBaseId ? current.documentId : undefined,
      })
      setSelectedBaseId(selected)
      if (selected !== current.knowledgeBaseId) setSelectedDocumentId(undefined)
      setMountState('ready')
    } catch (reason) {
      if (signal?.aborted) return
      setMountState('error')
      setError(message(reason))
    }
  }, [projectId, props.controller, sessionId])

  useEffect(() => {
    void refreshMounts()
    return () => { mountRequest.current.cancel() }
  }, [refreshMounts])

  const loadIndex = useCallback(async (cursor?: string): Promise<void> => {
    const signal = indexRequest.current.start()
    if (!cursor) {
      seenCursors.current.clear()
      setNextPage(undefined)
    }
    if (mounts.length === 0 || (query.length === 0 && selectedBaseId === undefined)) {
      setListState('ready')
      return
    }
    setListState('loading')
    setError('')
    try {
      const result = await loadKnowledgeDocumentIndex({
        sessionId,
        ...projectId === undefined ? {} : { projectId },
        knowledgeBaseIds: query ? mounts.map(item => item.knowledgeBaseId) : [selectedBaseId!],
        ...query ? { query } : {},
        ...cursor === undefined ? {} : { cursor },
        signal,
      })
      if (signal.aborted) return
      if (result.nextCursor) {
        if (!result.items.length || seenCursors.current.has(result.nextCursor)) throw new Error('文档目录分页异常，请刷新后重试。')
        seenCursors.current.add(result.nextCursor)
      }
      setDocuments(current => {
        if (!cursor) return result.items
        const merged = new Map(current.map(item => [item.id, item]))
        for (const item of result.items) merged.set(item.id, item)
        return [...merged.values()]
      })
      setNextPage(result.nextCursor ? { cursor: result.nextCursor, total: result.total } : undefined)
      setListState('ready')
    } catch (reason) {
      if (signal?.aborted) return
      setListState('error')
      setError(message(reason))
    }
  }, [mounts, projectId, query, selectedBaseId, sessionId])

  useEffect(() => {
    setDocuments([])
    void loadIndex()
    return () => { indexRequest.current.cancel() }
  }, [loadIndex])

  const selectBase = (knowledgeBaseId: string): void => {
    setSelectedBaseId(knowledgeBaseId)
    setSelectedDocumentId(undefined)
    setQueryInput('')
    setQuery('')
    props.controller.select(sessionId, { mode: 'knowledge', knowledgeBaseId, documentId: undefined })
  }
  const selectDocument = (document: KnowledgeDocumentSummary): void => {
    setSelectedBaseId(document.knowledgeBaseId)
    setSelectedDocumentId(document.id)
    props.controller.select(sessionId, {
      mode: 'knowledge',
      knowledgeBaseId: document.knowledgeBaseId,
      documentId: document.id,
    })
  }
  const closeDocument = (): void => {
    if (reader.value) {
      const { content: _, ...summary } = reader.value
      setDocuments(items => items.map(item => item.id === summary.id ? summary : item))
    }
    setSelectedDocumentId(undefined)
    props.controller.select(sessionId, {
      mode: 'knowledge',
      documentId: undefined,
      ...selectedBaseId === undefined ? {} : { knowledgeBaseId: selectedBaseId },
    })
    if (reader.state === 'error') void refreshMounts()
  }
  const submitSearch = (event: FormEvent): void => {
    event.preventDefault()
    setSelectedDocumentId(undefined)
    props.controller.select(sessionId, { documentId: undefined })
    setQuery(queryInput.trim())
  }
  const clearSearch = (): void => {
    setQueryInput('')
    setQuery('')
  }

  const openWorkspace = (): void => {
    const noteId = props.controller.selection(sessionId).noteDocumentId
    const documentValue = reader.value
    props.controller.openWorkspace(mode === 'notes'
      ? { view: 'notes', ...(noteId === undefined ? {} : { noteId }) }
      : documentValue === undefined ? undefined : {
        knowledgeBaseId: documentValue.knowledgeBaseId,
        documentId: documentValue.id,
      })
  }

  const selectMode = (nextMode: 'knowledge' | 'notes'): void => {
    setMode(nextMode)
    props.controller.select(sessionId, { ...props.controller.selection(sessionId), mode: nextMode })
  }

  const retryPage = listState === 'error' ? nextPage : undefined
  const listHint = retryPage ? '部分文档未显示，点右侧重试'
    : query ? '搜索全部已挂载知识库'
      : nextPage ? `当前显示 ${documents.length} / ${nextPage.total} 项` : `当前显示 ${documents.length} 项`

  return <section className="dsh-knowledge-activity-panel" data-knowledge-surface="activity" aria-label="会话知识库">
    <header className="dsh-knowledge-activity-header">
      <div className="dsh-knowledge-activity-title">
        <span className="dsh-knowledge-activity-mark"><IconDatabaseOutline16 size={17} /></span>
        <span><strong>知识库</strong><small>当前会话 · {shortId(sessionId)}</small></span>
      </div>
      <div className="dsh-knowledge-activity-header-actions">
        <button type="button" className="dsh-knowledge-activity-icon-button" aria-label="在完整工作区中打开" title="完整工作区" onClick={openWorkspace}><IconFullscreenOutline16 size={16} /></button>
        <button type="button" className="dsh-knowledge-activity-icon-button" aria-label="关闭会话知识库" title="关闭" onClick={() => props.controller.close(sessionId)}><IconCloseOutline16 size={16} /></button>
      </div>
    </header>

    <nav className="dsh-knowledge-activity-tabs" aria-label="知识库内容类型">
      <button type="button" className={mode === 'knowledge' ? 'is-active' : ''} aria-pressed={mode === 'knowledge'} onClick={() => selectMode('knowledge')}><IconDatabaseOutline16 size={15} />知识文档</button>
      <button type="button" className={mode === 'notes' ? 'is-active' : ''} aria-pressed={mode === 'notes'} onClick={() => selectMode('notes')}><IconDataOutline16 size={15} />笔记文档</button>
    </nav>

    {mode === 'notes'
      ? <KnowledgeActivityNotes sessionId={sessionId} projectId={projectId} controller={props.controller} />
      : selectedDocumentId === undefined
      ? <div className="dsh-knowledge-activity-browser">
        <form className="dsh-knowledge-activity-search" role="search" onSubmit={submitSearch}>
          <IconSearchOutline16 size={16} aria-hidden="true" />
          <input aria-label="搜索当前会话知识文档" value={queryInput} placeholder="搜索已挂载知识…" onChange={event => setQueryInput(event.target.value)} />
          {queryInput && <button type="button" onClick={clearSearch} aria-label="清除搜索"><IconCloseOutline16 size={14} /></button>}
        </form>

        {mountState === 'loading' ? <ActivityState label="正在读取会话挂载…" />
          : mountState === 'error' ? <ActivityError message={error} onRetry={() => { void refreshMounts() }} />
            : mounts.length === 0 ? <ActivityEmpty title="当前会话没有挂载知识库" description="在完整工作区中挂载后，就能在这里随手查阅文档。" />
              : <>
                <KnowledgeActivityScope mounts={mounts} selectedId={selectedBaseId} onSelect={selectBase} />
                <div className="dsh-knowledge-activity-list-heading">
                  <span><strong>{query ? `“${query}” 的结果` : '知识文档'}</strong><small role="status">{listHint}</small></span>
                  <button type="button" className="dsh-knowledge-activity-icon-button"
                    aria-label={retryPage ? '重试加载剩余文档' : '刷新文档'} title={retryPage ? error : '刷新'}
                    onClick={() => { void loadIndex(retryPage?.cursor) }}><IconRefreshOutline14 size={14} /></button>
                </div>
                <div className="dsh-knowledge-activity-list" aria-busy={listState === 'loading'}>
                  {listState === 'loading' && documents.length === 0 ? <ActivityState label="正在读取文档…" />
                    : listState === 'error' && !retryPage ? <ActivityError message={error} onRetry={() => { void loadIndex() }} />
                      : documents.length === 0 ? <ActivityEmpty title={query ? '没有找到相关文档' : '这里还没有知识文档'} description={query ? '换个关键词，或清除搜索后浏览目录。' : '审核通过或直接回写的知识会出现在这里。'} />
                        : <><GroupedDocuments documents={documents} mounts={mounts} searching={Boolean(query)} onSelect={selectDocument} />
                        {nextPage && listState === 'ready' && <DocumentListEnd cursor={nextPage.cursor} load={loadIndex} />}</>}
                </div>
              </>}
      </div>
      : <DocumentReader {...reader} onBack={closeDocument} />}
  </section>
}

// Reobserve after each page so collapsed groups can fill a short list without a scroll event.
function DocumentListEnd({ cursor, load }: { cursor: string; load(cursor: string): Promise<void> }): JSX.Element {
  const marker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const end = marker.current
    if (!end) return
    if (typeof IntersectionObserver === 'undefined') {
      const frame = requestAnimationFrame(() => { void load(cursor) })
      return () => cancelAnimationFrame(frame)
    }
    let active = true
    const observer = new IntersectionObserver(entries => {
      if (!active || !entries.some(entry => entry.isIntersecting)) return
      active = false
      observer.disconnect()
      void load(cursor)
    }, { root: end.parentElement, rootMargin: '0px 0px 120px' })
    observer.observe(end)
    return () => { active = false; observer.disconnect() }
  }, [cursor, load])
  return <div ref={marker} aria-hidden="true" className="dsh-knowledge-activity-list-end" />
}

function GroupedDocuments({ documents, mounts, searching, onSelect }: { documents: KnowledgeDocumentSummary[]; mounts: ResolvedKnowledgeMount[]; searching: boolean; onSelect(value: KnowledgeDocumentSummary): void }): JSX.Element {
  const [opened, setOpened] = useState<Set<string>>(() => new Set())
  const groups = useMemo(() => {
    const result = new Map<string, KnowledgeDocumentSummary[]>()
    for (const doc of documents) { const key = JSON.stringify([doc.knowledgeBaseId, doc.group || '']); const list = result.get(key) ?? []; list.push(doc); result.set(key, list) }
    return [...result].sort((a, b) => {
      const left = a[1][0]?.group || '', right = b[1][0]?.group || ''
      return Number(!left) - Number(!right) || compareNames(left, right)
    })
  }, [documents])
  return <>{groups.map(([key, members]) => {
    const first = members[0]!
    const name = first.group || '未分组'
    const expanded = searching || opened.has(key)
    return <section key={key} className="dsh-knowledge-activity-document-group"><button type="button" className="dsh-knowledge-activity-group-toggle" aria-expanded={expanded} onClick={() => setOpened(previous => { const next = new Set(previous); if (expanded) next.delete(key); else next.add(key); return next })}><IconChevronDownOutline14 size={14} /><strong>{name}</strong><small>{members.length}</small></button>{expanded && members.map(document => <DocumentRow key={document.id} document={document} baseName={searching ? mounts.find(item => item.knowledgeBaseId === document.knowledgeBaseId)?.base.name : undefined} onClick={() => onSelect(document)} />)}</section>
  })}</>
}

function DocumentRow({ document, baseName, onClick }: { document: KnowledgeDocumentSummary; baseName: string | undefined; onClick(): void }): JSX.Element {
  const stateLabel = document.documentState === 'resolved' ? '已解决' : document.documentState === 'complete' ? '已完成' : undefined
  return <button type="button" className="dsh-knowledge-activity-row" title={`${document.title}\n${document.relPath}`} onClick={onClick}>
    <span className="dsh-knowledge-activity-row-icon"><IconDataOutline16 size={16} /></span>
    <span className="dsh-knowledge-activity-row-copy"><strong>{document.title}</strong><small>{baseName ? `${baseName} · ${document.relPath}` : document.relPath}</small></span>
    <span className="dsh-knowledge-activity-row-meta">{stateLabel && <em>{stateLabel}</em>}<time dateTime={document.updatedAt}>{formatDate(document.updatedAt)}</time></span>
  </button>
}

function DocumentReader({ value, state, error, offline, onBack, onRetry }: {
  offline: boolean
  value: KnowledgeDocument | undefined
  state: 'idle' | 'loading' | 'ready' | 'error'
  error: string
  onBack(): void
  onRetry(): void
}): JSX.Element {
  const html = useMemo(() => value === undefined ? '' : renderMarkdown(readableMarkdown(value.content)), [value])
  return <div className="dsh-knowledge-activity-reader">
    <div className="dsh-knowledge-activity-reader-bar">
      <button type="button" className="dsh-knowledge-activity-back" onClick={onBack}><IconChevronLeftOutline14 size={14} />文档目录</button>
      {offline ? <span role="status">同步中断，正在重试…</span> : value && <span>{formatDate(value.updatedAt)} 更新</span>}
    </div>
    {state === 'loading' ? <ActivityState label="正在打开文档…" />
      : state === 'error' ? <ActivityError message={error} onRetry={onRetry} />
        : value === undefined ? <ActivityState label="正在准备文档…" />
          : <><div className="dsh-knowledge-activity-document-heading">
            <span className="dsh-knowledge-activity-document-icon"><IconDataOutline16 size={18} /></span>
            <div><h2 title={value.title}>{value.title}</h2><p title={value.relPath}>{value.relPath}</p></div>
          </div>
          <KnowledgeActivityMarkdown html={html} /></>}
  </div>
}

function ActivityState({ label }: { label: string }): JSX.Element {
  return <p className="dsh-knowledge-activity-state" role="status"><span aria-hidden="true" />{label}</p>
}

function ActivityError({ message, onRetry }: { message: string; onRetry(): void }): JSX.Element {
  return <div className="dsh-knowledge-activity-error" role="alert"><strong>暂时无法读取</strong><p>{message}</p><button type="button" onClick={onRetry}>重试</button></div>
}

function ActivityEmpty({ title, description }: { title: string; description: string }): JSX.Element {
  return <div className="dsh-knowledge-activity-empty"><span><IconDatabaseOutline16 size={20} /></span><strong>{title}</strong><p>{description}</p></div>
}

function readableMarkdown(value: string): string {
  return value.replace(/^---\s*\n[\s\S]*?\n---\s*\n*/u, '').replace(/^#\s+[^\n]+\n*/u, '')
}

function shortId(value: string): string {
  return value.length <= 12 ? value : `${value.slice(0, 7)}…${value.slice(-5)}`
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '未知时间'
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' }).format(date)
}

function message(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason)
}
