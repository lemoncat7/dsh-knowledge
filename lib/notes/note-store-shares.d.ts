import type { NoteShare } from './domain.js';
import { type NoteStoreHost, type NoteStoreTreeAccess } from './note-store-internal.js';
export interface NoteStoreShareDeps extends NoteStoreHost {
    readonly tree: NoteStoreTreeAccess;
}
/** Share tokens plus the shared subtree a token exposes. */
export declare class NoteStoreShares {
    private readonly deps;
    constructor(deps: NoteStoreShareDeps);
    listShares(): NoteShare[];
    getShareByNoteId(noteId: string): NoteShare | undefined;
    getShareByToken(token: string): NoteShare | undefined;
    createShare(noteId: string): NoteShare;
    deleteShare(noteId: string): boolean;
    listSharedSubtree(id: string, limit?: number): import('./domain.js').NoteNode[];
    private mapShare;
}
//# sourceMappingURL=note-store-shares.d.ts.map