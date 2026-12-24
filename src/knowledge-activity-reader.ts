import { useEffect, useMemo, useState } from 'react'
import { createDocumentSync } from '../web/document-sync.js'
import { subscribeWritebackChanges } from '../web/writeback-live.js'
import type { KnowledgeDocument } from './domain.js'
import { loadActivityRevision, type ActivityReadRequest, type KnowledgeActivityNoteContent } from './knowledge-activity-api.js'

type Preview = KnowledgeDocument | KnowledgeActivityNoteContent

/** A reader owns its requests only while the corresponding sidebar tab is open. */
export function useActivityReader<T extends Preview>(
  sessionId: string, projectId: string | undefined, id: string | undefined,
  load: (input: ActivityReadRequest) => Promise<T>,
) {
  const [retry, setRetry] = useState(0)
  const request = useMemo(() => id === undefined ? undefined : {
    id, sessionId, ...projectId === undefined ? {} : { projectId },
  }, [id, sessionId, projectId, retry])
  const [result, setResult] = useState<{ request: ActivityReadRequest; value?: T; error?: string; offline?: boolean }>()

  useEffect(() => {
    if (!request) { setResult(undefined); return }
    const controller = new AbortController()
    let stop: (() => void) | undefined
    const fail = (error: unknown): void => {
      setResult({ request, error: error instanceof Error ? error.message : String(error) })
    }
    void load({ ...request, signal: controller.signal }).then(initial => {
      if (controller.signal.aborted) return
      setResult({ request, value: initial })
      let value = initial
      const kind = 'node' in initial ? 'notes' : 'documents'
      const sync = createDocumentSync({
        interval: 2000,
        current: () => ({
          key: request.id, identity: value, busy: () => false,
          version: 'node' in value ? value.node.version : value.contentHash,
          updatedAt: 'node' in value ? value.node.updatedAt : value.updatedAt,
        }),
        check: (_, signal) => loadActivityRevision(kind, { ...request, signal }),
        refresh: async (_, signal, valid) => {
          const next = await load({ ...request, signal })
          if (!valid()) return
          value = next
          setResult({ request, value })
        },
        notify: (_, status, error) => {
          if (error?.status && [401, 403, 404, 409, 413, 415].includes(error.status)) {
            // Never leave a revoked, removed or no longer previewable document on screen.
            stop?.()
            fail(error)
            return
          }
          const offline = status === 'offline'
          setResult(previous => !!previous?.offline === offline ? previous : { request, value, offline })
        },
      })
      const visibility = (): void => { if (document.hidden) sync.pause(); else sync.wake() }
      document.addEventListener('visibilitychange', visibility)
      window.addEventListener('focus', sync.wake)
      window.addEventListener('online', sync.wake)
      const unsubscribe = kind === 'documents' ? subscribeWritebackChanges('conversation-web', sync.wake) : undefined
      sync.schedule()
      stop = () => {
        stop = undefined
        sync.stop()
        unsubscribe?.()
        document.removeEventListener('visibilitychange', visibility)
        window.removeEventListener('focus', sync.wake)
        window.removeEventListener('online', sync.wake)
      }
    }).catch(error => { if (!controller.signal.aborted) fail(error) })
    return () => { controller.abort(); stop?.() }
  }, [request, load])

  const active = result?.request === request ? result : undefined
  return {
    value: active?.value,
    error: active?.error ?? '',
    offline: !!active?.offline,
    state: !request ? 'idle' : !active ? 'loading' : active.value ? 'ready' : 'error',
    onRetry: () => setRetry(count => count + 1),
  } as const
}
