import type { DatabaseSync } from 'node:sqlite';
export interface NoteStoreSchemaPaths {
    readonly objectsPath: string;
    readonly versionsPath: string;
}
/** Creates or upgrades the notes schema; SQL, ordering and PRAGMAs are unchanged from the original store. */
export declare function migrateNotes(db: DatabaseSync, paths: NoteStoreSchemaPaths): void;
//# sourceMappingURL=note-store-schema.d.ts.map