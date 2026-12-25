import type { NoteListRequest, NoteNode } from './domain.js';
import { type NoteStoreHost, type NoteStoreTreeAccess } from './note-store-internal.js';
/** Node-tree reads plus the tree primitives the other note-store submodules share. */
export declare class NoteStoreCrud {
    private readonly host;
    constructor(host: NoteStoreHost);
    list(request?: NoteListRequest): NoteNode[];
    get(id: string): NoteNode | undefined;
    listPage(request?: NoteListRequest, cursor?: string): {
        items: NoteNode[];
        total: number;
        nextCursor: string | undefined;
    };
    subtree(id: string): NoteNode[];
    isWithin(rootId: string, candidateId: string): boolean;
    read(id: string): Promise<{
        node: NoteNode;
        content: Buffer;
    }>;
    /** Controlled access for the sibling submodules (shares/versions/sync/mutations). */
    tree(): NoteStoreTreeAccess;
    private requireNode;
    private assertFolder;
    private assertNameAvailable;
    private nameExists;
    private isDescendant;
    private children;
}
//# sourceMappingURL=note-store-crud.d.ts.map