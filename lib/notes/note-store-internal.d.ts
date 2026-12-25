import type { DatabaseSync } from 'node:sqlite';
import { type NoteNode, type NoteVersion } from './domain.js';
import type { NoteManifest } from './sync-protocol.js';
export type SqlRow = Record<string, unknown>;
export declare const MAX_NOTE_BYTES: number;
export declare const MAX_NOTE_NAME_LENGTH = 255;
export declare const NOTE_SHARE_TOKEN_PATTERN: RegExp;
export declare const NOTE_COLUMNS = "id,parent_id,parent_key,kind,name,media_type,size,sha256,version,created_at,updated_at";
export declare const NOTE_SHARE_COLUMNS = "\n  s.id AS share_id,s.note_id,s.token,s.created_at AS share_created_at,s.updated_at AS share_updated_at,\n  n.id AS node_id,n.parent_id AS node_parent_id,n.parent_key AS node_parent_key,n.kind AS node_kind,\n  n.name AS node_name,n.media_type AS node_media_type,n.size AS node_size,n.sha256 AS node_sha256,\n  n.version AS node_version,n.created_at AS node_created_at,n.updated_at AS node_updated_at\n";
/** The shared, controlled surface every note-store submodule receives from NoteStore. */
export interface NoteStoreHost {
    readonly db: DatabaseSync;
    readonly objectsPath: string;
    readonly versionsPath: string;
    readonly contentMutationTails: Map<string, Promise<void>>;
    /** Mutable holder so cached manifest reads survive across submodule calls. */
    readonly manifestCache: {
        value: {
            revision: string;
            manifest: NoteManifest;
        } | undefined;
    };
    assertOpen(): void;
}
/** Node-tree operations other submodules may call; never expands NoteStore's public API. */
export interface NoteStoreTreeAccess {
    get(id: string): NoteNode | undefined;
    read(id: string): Promise<{
        node: NoteNode;
        content: Buffer;
    }>;
    subtree(id: string): NoteNode[];
    requireNode(id: string): NoteNode;
    assertFolder(id: string): void;
    assertNameAvailable(parentId: string | null, name: string, exceptId?: string): void;
    nameExists(parentId: string | null, name: string): boolean;
    isDescendant(candidateId: string, ancestorId: string): boolean;
    children(parentId: string): NoteNode[];
}
/** Serializes content mutations per node; the only lock boundary for note content. */
export declare function enqueueContentMutation<T>(tails: Map<string, Promise<void>>, id: string, operation: () => Promise<T>): Promise<T>;
export declare function objectPath(objectsPath: string, id: string): string;
export declare function versionDirectory(versionsPath: string, id: string): string;
export declare function versionPath(versionsPath: string, id: string, version: number): string;
export declare function normalizeNoteName(value: string): string;
export declare function normalizeMediaType(value: string): string;
export declare function normalizeParentId(value: string | null | undefined): string | null;
export declare function parentKey(value: string | null): string;
export declare function normalizeLimit(value: number | undefined): number;
export declare function mapNoteNode(row: SqlRow): NoteNode;
export declare function mapNoteVersion(row: SqlRow): NoteVersion;
export declare function normalizeVersion(value: number): number;
export declare function assertNoteId(id: string): void;
export declare function escapeLike(value: string): string;
export declare function inputError(message: string): Error;
export declare function sizeError(message: string): Error;
export declare function conflict(message: string): Error;
export declare function notFound(message: string): Error;
export declare function isNodeError(error: unknown, code: string): boolean;
//# sourceMappingURL=note-store-internal.d.ts.map