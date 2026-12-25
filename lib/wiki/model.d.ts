import type { RuntimeContextLike } from '../runtime.js';
/** Output budget for one model call; `maxTokens` overrides the model's configured default. */
export interface WikiModelOptions {
    maxTokens?: number;
}
export type WikiModel = (system: string, input: unknown, signal: AbortSignal, options?: WikiModelOptions) => Promise<Record<string, unknown>>;
export declare const WIKI_MODEL_DEFAULT_MAX_TOKENS = 8192;
/**
 * A truncated (max-tokens) answer is retryable: callers can shrink the request instead of failing the item.
 * The message keeps the historical `WIKI_MODEL_INCOMPLETE:<reason>` shape for diagnostics.
 */
export declare function isWikiModelTruncated(error: unknown): boolean;
/** No tools or agent preset are provided. All output is untrusted candidate data. */
export declare function createWikiModel(ctx: RuntimeContextLike, route: () => {
    provider: string;
    model: string;
} | undefined, defaultMaxTokens?: number): WikiModel;
//# sourceMappingURL=model.d.ts.map