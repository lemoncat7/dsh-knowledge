import { type NoteFileUpload, type NoteNode } from './domain.js';
import { type NoteStoreHost, type NoteStoreTreeAccess } from './note-store-internal.js';
export interface NoteStoreMutationDeps extends NoteStoreHost {
    readonly tree: NoteStoreTreeAccess;
}
/** Node-tree mutations: creation, rename/move/relocate, copy and delete. */
export declare class NoteStoreMutations {
    private readonly deps;
    constructor(deps: NoteStoreMutationDeps);
    createFolder(name: string, parentId?: string | null): Promise<NoteNode>;
    createDocument(name: string, parentId?: string | null, content?: string): Promise<NoteNode>;
    upload(upload: NoteFileUpload): Promise<NoteNode>;
    relocate(id: string, name: string, parentId: string | null, expected: string): Promise<NoteNode>;
    rename(id: string, name: string): NoteNode;
    move(id: string, parentId: string | null): NoteNode;
    copy(id: string, parentId?: string | null, requestedName?: string): Promise<NoteNode>;
    delete(id: string): Promise<void>;
    private createNode;
    private copyNode;
    private availableCopyName;
}
//# sourceMappingURL=note-store-mutations.d.ts.map