import { type NoteNode, type NoteVersion } from './domain.js';
import { type NoteStoreHost, type NoteStoreTreeAccess } from './note-store-internal.js';
export interface NoteStoreVersionDeps extends NoteStoreHost {
    readonly tree: NoteStoreTreeAccess;
}
/** Content preview, version history, snapshots and content edits (the content-mutation lock lives here). */
export declare class NoteStoreVersions {
    private readonly deps;
    constructor(deps: NoteStoreVersionDeps);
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
    private versionSource;
    private updateContentNow;
}
//# sourceMappingURL=note-store-versions.d.ts.map