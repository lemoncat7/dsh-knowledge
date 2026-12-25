import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isEditableNoteNode } from './domain.js';
import { migrateNotes } from './note-store-schema.js';
import { NoteStoreCrud } from './note-store-crud.js';
import { NoteStoreMutations } from './note-store-mutations.js';
import { NoteStoreShares } from './note-store-shares.js';
import { NoteStoreVersions } from './note-store-versions.js';
import { NoteStoreSync } from './note-store-sync.js';
export { normalizeNoteName } from './note-store-internal.js';
/**
 * Node-tree store skeleton: owns the database, filesystem paths, the per-node content lock and the
 * initialization/migration lifecycle, and delegates each note subdomain to its own module.
 */
export class NoteStore {
    rootPath;
    removeOnClose;
    db;
    objectsPath;
    versionsPath;
    contentMutationTails = new Map();
    closed = false;
    crud;
    mutations;
    shares;
    versions;
    sync;
    /** Shared with the sync submodule: manifest reads reuse the last result until SQLite changes. */
    manifestCache = { value: undefined };
    constructor(rootPath, removeOnClose = false) {
        this.rootPath = rootPath;
        this.removeOnClose = removeOnClose;
        this.objectsPath = join(rootPath, 'objects');
        this.versionsPath = join(rootPath, 'versions');
        mkdirSync(this.objectsPath, { recursive: true, mode: 0o700 });
        mkdirSync(this.versionsPath, { recursive: true, mode: 0o700 });
        this.db = new DatabaseSync(join(rootPath, 'notes.sqlite'));
        this.db.function('note_is_editable', { deterministic: true }, (kind, name, mediaType) => isEditableNoteNode({ kind: String(kind), name: String(name),
            mediaType: mediaType === null ? null : String(mediaType) }) ? 1 : 0);
        this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
        migrateNotes(this.db, { objectsPath: this.objectsPath, versionsPath: this.versionsPath });
        this.db.exec('CREATE TABLE IF NOT EXISTS note_version_sources(note_id TEXT NOT NULL, version INTEGER NOT NULL, source TEXT NOT NULL, PRIMARY KEY(note_id,version));');
        this.db.exec(`CREATE TABLE IF NOT EXISTS note_sync_content(note_id TEXT NOT NULL REFERENCES note_nodes(id) ON DELETE CASCADE, version INTEGER NOT NULL, content BLOB NOT NULL, PRIMARY KEY(note_id,version));
      CREATE TABLE IF NOT EXISTS note_sync_receipts(actor TEXT NOT NULL, operation_id TEXT NOT NULL, digest TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(actor,operation_id));
      CREATE TABLE IF NOT EXISTS note_sync_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      PRAGMA user_version=4;`);
        this.db.prepare("INSERT OR IGNORE INTO note_sync_meta VALUES('instance',?)").run(randomUUID());
        this.db.exec("CREATE INDEX IF NOT EXISTS note_page_order ON note_nodes(parent_key, (CASE kind WHEN 'folder' THEN 0 ELSE 1 END), name COLLATE NOCASE, id);");
        const host = {
            db: this.db,
            objectsPath: this.objectsPath,
            versionsPath: this.versionsPath,
            contentMutationTails: this.contentMutationTails,
            manifestCache: this.manifestCache,
            assertOpen: () => this.assertOpen(),
        };
        this.crud = new NoteStoreCrud(host);
        this.mutations = new NoteStoreMutations({ ...host, tree: this.crud.tree() });
        this.shares = new NoteStoreShares({ ...host, tree: this.crud.tree() });
        this.versions = new NoteStoreVersions({ ...host, tree: this.crud.tree() });
        this.sync = new NoteStoreSync({ ...host, tree: this.crud.tree() });
    }
    list(request = {}) { return this.crud.list(request); }
    get(id) { return this.crud.get(id); }
    listPage(request = {}, cursor) { return this.crud.listPage(request, cursor); }
    subtree(id) { return this.crud.subtree(id); }
    listSharedSubtree(id, limit = 500) { return this.shares.listSharedSubtree(id, limit); }
    isWithin(rootId, candidateId) { return this.crud.isWithin(rootId, candidateId); }
    listShares() { return this.shares.listShares(); }
    getShareByNoteId(noteId) { return this.shares.getShareByNoteId(noteId); }
    getShareByToken(token) { return this.shares.getShareByToken(token); }
    createShare(noteId) { return this.shares.createShare(noteId); }
    deleteShare(noteId) { return this.shares.deleteShare(noteId); }
    async createFolder(name, parentId = null) { return this.mutations.createFolder(name, parentId); }
    async createDocument(name, parentId = null, content = '') { return this.mutations.createDocument(name, parentId, content); }
    async upload(upload) { return this.mutations.upload(upload); }
    async read(id) { return this.crud.read(id); }
    async readPreview(id, maximumBytes) { return this.versions.readPreview(id, maximumBytes); }
    async readSnapshot(id) { return this.versions.readSnapshot(id); }
    async updateContent(id, content, expectedVersion, source = '应用修改') {
        return this.versions.updateContent(id, content, expectedVersion, source);
    }
    listVersions(id, limit = 100) { return this.versions.listVersions(id, limit); }
    async readVersion(id, version) {
        return this.versions.readVersion(id, version);
    }
    async restoreVersion(id, version, expectedVersion) {
        return this.versions.restoreVersion(id, version, expectedVersion);
    }
    relocate(id, name, parentId, expected) {
        return this.mutations.relocate(id, name, parentId, expected);
    }
    rename(id, name) { return this.mutations.rename(id, name); }
    move(id, parentId) { return this.mutations.move(id, parentId); }
    async copy(id, parentId, requestedName) {
        return this.mutations.copy(id, parentId, requestedName);
    }
    async delete(id) { return this.mutations.delete(id); }
    syncManifest() { return this.sync.syncManifest(); }
    applySyncChange(actor, change) { return this.sync.applySyncChange(actor, change); }
    async close() {
        if (this.closed)
            return;
        this.closed = true;
        this.db.close();
        if (this.removeOnClose)
            await rm(this.rootPath, { recursive: true, force: true });
    }
    assertOpen() {
        if (this.closed)
            throw new Error('note store is closed');
    }
}
//# sourceMappingURL=store.js.map