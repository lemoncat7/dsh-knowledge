import { type KnowledgeHandleCodec } from './retrieval.js';
import type { KnowledgeProvider } from './provider.js';
import type { RuntimeContextLike } from './runtime.js';
import type { KnowledgeNoteHandleCodec } from './note-reference-handle.js';
export interface NoteMentionOptions {
    codec: KnowledgeNoteHandleCodec;
    wiki?: {
        codec: KnowledgeHandleCodec;
        projectFor(sessionId: string): Promise<string | undefined>;
        isWiki(baseId: string): boolean;
    };
    sourceKey(): string;
}
export declare const KNOWLEDGE_ACTIVITY_PATH = "/knowledge-control/v1/activity";
/** Same-origin, read-only surface for the conversation details panel. */
export declare function registerKnowledgeActivityControl(ctx: RuntimeContextLike, provider: KnowledgeProvider, mentions?: NoteMentionOptions): () => void;
//# sourceMappingURL=activity-control.d.ts.map