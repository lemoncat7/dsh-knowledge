import { randomUUID } from 'node:crypto'
import type { RuntimeContextLike } from '../runtime.js'

/** Output budget for one model call; `maxTokens` overrides the model's configured default. */
export interface WikiModelOptions { maxTokens?: number }

export type WikiModel = (system: string, input: unknown, signal: AbortSignal, options?: WikiModelOptions) => Promise<Record<string, unknown>>

export const WIKI_MODEL_DEFAULT_MAX_TOKENS = 8192

/**
 * A truncated (max-tokens) answer is retryable: callers can shrink the request instead of failing the item.
 * The message keeps the historical `WIKI_MODEL_INCOMPLETE:<reason>` shape for diagnostics.
 */
export function isWikiModelTruncated(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'WIKI_MODEL_TRUNCATED'
}

/** No tools or agent preset are provided. All output is untrusted candidate data. */
export function createWikiModel(ctx: RuntimeContextLike, route: () => { provider: string; model: string } | undefined, defaultMaxTokens: number = WIKI_MODEL_DEFAULT_MAX_TOKENS): WikiModel {
  return async (system, input, signal, options) => {
    const selection = route()
    if (!selection) throw new Error('WIKI_MODEL_NOT_CONFIGURED')
    const timeout = AbortSignal.timeout(180_000)
    const combined = AbortSignal.any([signal, timeout])
    const maxTokens = options?.maxTokens ?? defaultMaxTokens
    let deltas = '', completed = ''
    for await (const chunk of ctx.llm.stream({ ...selection, sessionId: `wiki-internal:${randomUUID()}`, system,
      messages: [{ id: randomUUID(), role: 'user', source: { kind: 'plugin:dsh-knowledge-wiki' }, content: [{ type: 'text', text: JSON.stringify(input) }] }],
      temperature: 0, maxTokens, signal: combined })) {
      if (chunk.type === 'text-delta' && 'text' in chunk && typeof chunk.text === 'string') deltas += chunk.text
      if (chunk.type === 'block-end' && 'block' in chunk && chunk.block.type === 'text') completed += chunk.block.text ?? ''
      if (chunk.type === 'finish' && 'reason' in chunk && chunk.reason.kind !== 'stop') {
        if (chunk.reason.kind === 'max-tokens') {
          throw Object.assign(new Error('WIKI_MODEL_INCOMPLETE:max-tokens'), { code: 'WIKI_MODEL_TRUNCATED' })
        }
        throw new Error(`WIKI_MODEL_INCOMPLETE:${chunk.reason.kind}`)
      }
    }
    const text = (deltas || completed).trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '')
    const result: unknown = JSON.parse(text)
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('WIKI_MODEL_RESULT_INVALID')
    return result as Record<string, unknown>
  }
}
