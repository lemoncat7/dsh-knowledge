import { type NoteFileUpload, type NoteListRequest, type NoteNode, type NoteShare, type NoteVersion } from './domain.js';
import type { NoteSyncChange, NoteManifest } from './sync-protocol.js';
export { normalizeNoteName } from './note-store-internal.js';
/**
 * Node-tree store skeleton: owns the database, filesystem paths, the per-node content lock and the
 * initialization/migration lifecycle, and delegates each note subdomain to its own module.
 */
export declare class NoteStore {
    private readonly rootPath;
    private readonly removeOnClose;
    private readonly db;
    private readonly objectsPath;
    private readonly versionsPath;
    private readonly contentMutationTails;
    private closed;
    private readonly crud;
    private readonly mutations;
    private readonly shares;
    private readonly versions;
    private readonly sync;
    /** Shared with the sync submodule: manifest reads reuse the last result until SQLite changes. */
    private readonly manifestCache;
    constructor(rootPath: string, removeOnClose?: boolean);
    list(request?: NoteListRequest): NoteNode[];
    get(id: string): NoteNode | undefined;
    listPage(request?: NoteListRequest, cursor?: string): {
        items: NoteNode[];
        total: number;
        nextCursor: string | undefined;
    };
    subtree(id: string): NoteNode[];
    listSharedSubtree(id: string, limit?: number): NoteNode[];
    isWithin(rootId: string, candidateId: string): boolean;
    listShares(): NoteShare[];
    getShareByNoteId(noteId: string): NoteShare | undefined;
    getShareByToken(token: string): NoteShare | undefined;
    createShare(noteId: string): NoteShare;
    deleteShare(noteId: string): boolean;
    createFolder(name: string, parentId?: string | null): Promise<NoteNode>;
    createDocument(name: string, parentId?: string | null, content?: string): Promise<NoteNode>;
    upload(upload: NoteFileUpload): Promise<NoteNode>;
    read(id: string): Promise<{
        node: NoteNode;
        content: Buffer;
    }>;
    readPreview(id: string, maximumBytes: number): Promise<{
        node: NoteNode;
        content: Buffer;
        truncated: boolean;
    }>;
    readSnapshot(id: string): Promise<{
        node: NoteNode;
        content: Buffer;
    }>;
    updateContent(id: string, content: Uint8Array, expectedVersion?: number, source?: string): Promise<NoteNode>;
    listVersions(id: string, limit?: number): NoteVersion[];
    readVersion(id: string, version: number): Promise<{
        node: NoteNode;
        version: NoteVersion;
        content: Buffer;
    }>;
    restoreVersion(id: string, version: number, expectedVersion?: number): Promise<NoteNode>;
    relocate(id: string, name: string, parentId: string | null, expected: string): Promise<NoteNode>;
    rename(id: string, name: string): NoteNode;
    move(id: string, parentId: string | null): NoteNode;
    copy(id: string, parentId?: string | null, requestedName?: string): Promise<NoteNode>;
    delete(id: string): Promise<void>;
    syncManifest(): NoteManifest;
    applySyncChange(actor: string, change: NoteSyncChange): NoteNode | null;
    close(): Promise<void>;
    private assertOpen;
}
//# sourceMappingURL=store.d.ts.map