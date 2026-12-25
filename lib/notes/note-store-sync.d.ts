import { type NoteSyncChange, type NoteManifest } from './sync-protocol.js';
import { type NoteNode } from './domain.js';
import { type NoteStoreHost, type NoteStoreTreeAccess } from './note-store-internal.js';
export interface NoteStoreSyncDeps extends NoteStoreHost {
    readonly tree: NoteStoreTreeAccess;
}
/** Offline-workspace manifest and idempotent sync application. */
export declare class NoteStoreSync {
    private readonly deps;
    constructor(deps: NoteStoreSyncDeps);
    syncManifest(): NoteManifest;
    /** Content, metadata and deduplication receipt commit in one SQLite transaction. */
    applySyncChange(actor: string, change: NoteSyncChange): NoteNode | null;
}
//# sourceMappingURL=note-store-sync.d.ts.map