import { type WikiModel } from './model.js';
import type { WikiDistiller } from './ingest.js';
import type { WikiProviderBridge } from './provider-bridge.js';
/** Output budgets: chunk notes keep the classification budget, one-shot composition gets its own larger one. */
export interface WikiDistillLimits {
    chunkMaxTokens?: number;
    composeMaxTokens?: number;
}
export declare const WIKI_DISTILL_DEFAULT_MAX_TOKENS = 16384;
/** Notes above this many characters are composed from an outline instead of a single JSON answer. */
export declare const WIKI_DISTILL_SINGLE_PASS_NOTES_LIMIT = 12000;
/**
 * Per-section source budget. Outline calls keep the full notes (global consistency), but each section call only
 * receives the blocks relevant to that section, so one request never repeats the whole document.
 */
export declare const SECTION_CONTEXT_LIMIT = 12000;
/**
 * Structured, tool-free distillation. The host owns all paths, hashes and publication.
 * A suggested update to an existing page is written directly: scope and hash checks are the guards,
 * there is no manual review gate, and log.md keeps the audit trail.
 */
export declare function createWikiDistiller(bridge: WikiProviderBridge, model: WikiModel, limits?: WikiDistillLimits): WikiDistiller;
//# sourceMappingURL=distill.d.ts.map