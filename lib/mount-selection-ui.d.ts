import type { Context as ClientContext } from '@deepseek-ai/cordis';
export interface MountCandidate {
    knowledgeBaseId: string;
    name: string;
    conversationEnabled?: boolean;
}
export interface SessionSelectionView {
    sessionId: string;
    selected: MountCandidate | null;
    candidates: MountCandidate[];
}
/**
 * Compact composer chip that opens a small list. A native <select> is not used because the
 * composer swallows the first click on form controls, which left the menu unopenable.
 * The default stays "no library": nothing is recalled until the user picks one.
 */
export declare function KnowledgeMountSelector({ sessionId }: {
    sessionId: string;
}): import("react/jsx-runtime").JSX.Element;
/** Register the selector at the left of the composer tool row. */
export declare function registerKnowledgeMountSelector(ctx: ClientContext): void;
//# sourceMappingURL=mount-selection-ui.d.ts.map