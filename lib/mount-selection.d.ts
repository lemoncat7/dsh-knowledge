import type { LocalKnowledgeProvider } from './local-provider.js';
import type { RuntimeContextLike } from './runtime.js';
export declare const MOUNT_SELECTION_PATH = "/knowledge-control/v1/mount-selection";
/** One library the in-conversation selector may mount; only active and actually readable libraries qualify. */
export interface MountCandidate {
    knowledgeBaseId: string;
    name: string;
    /** Local libraries are listed only after they connected (ready/partial). */
    conversationEnabled?: boolean;
}
export interface SessionSelectionView {
    sessionId: string;
    /** The session-level library that currently applies to recall; null means "no library selected". */
    selected: MountCandidate | null;
    candidates: MountCandidate[];
}
/**
 * Libraries offered by the selector: every active, readable library. A library with local
 * storage is offered only after it finished connecting; an unconnected one stays out until
 * it is readable, and archived libraries are never selectable.
 */
export declare function mountCandidates(provider: LocalKnowledgeProvider): Promise<MountCandidate[]>;
/** The session selection as recall sees it: an enabled session-level mount, never a project mount. */
export declare function sessionSelectionView(provider: LocalKnowledgeProvider, rawSessionId: string): Promise<SessionSelectionView>;
/**
 * Apply one session selection. Exactly one library is enabled per session afterwards:
 * selecting a library disables every other session-level mount, and `null` clears the
 * selection without touching project-level mounts. Selecting is the user's explicit
 * authorization for this session, so the mount gets `writeMode: 'direct'`; clearing only
 * disables mounts and keeps their records for later re-selection.
 */
export declare function selectSessionKnowledgeBase(provider: LocalKnowledgeProvider, rawSessionId: string, knowledgeBaseId: string | null): Promise<SessionSelectionView>;
/** Same-origin conversation surface for the composer selector; local backend only. */
export declare function registerMountSelectionControl(ctx: RuntimeContextLike, provider: LocalKnowledgeProvider, options?: {
    available?: () => boolean;
}): (() => void) | undefined;
//# sourceMappingURL=mount-selection.d.ts.map