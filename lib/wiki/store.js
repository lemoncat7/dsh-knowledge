import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { WikiCommitter, wikiHash } from './commit.js';
import { explainWikiRejection } from './diagnostics.js';
import { createWikiPage, validateWikiManifest } from './identity.js';
import { parseWikiMarkdown } from './markdown.js';
import { assertPageTargetSafe } from './paths.js';
// Snapshot CAS belongs to the read, never to a later target-construction read.
const manifestHashes = new WeakMap();
function rejection(item, input) {
    const explanation = explainWikiRejection(input);
    item.error = `${explanation.code}：${explanation.reason}`;
    item.errorCode = explanation.code;
    item.errorReason = explanation.reason;
}
function issuesOf(items) {
    const groups = new Map();
    for (const item of items) {
        if (item.status !== 'invalid' && item.status !== 'too_long')
            continue;
        const code = item.errorCode ?? 'WIKI_PAGE_UNREADABLE';
        const group = groups.get(code) ?? { code, reason: item.errorReason ?? '页面无法读取或解析', count: 0, examples: [] };
        group.count++;
        if (group.examples.length < 3)
            group.examples.push(item.relPath);
        groups.set(code, group);
    }
    return [...groups.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}
export class WikiStore {
    layout;
    committer;
    constructor(layout, finalize) {
        this.layout = layout;
        this.committer = new WikiCommitter(layout.workspaceRoot, finalize);
    }
    manifestPath() { return join(this.layout.metaDir, 'manifest.json'); }
    async manifest() {
        try {
            const bytes = await readFile(this.manifestPath());
            const manifest = validateWikiManifest(JSON.parse(bytes.toString('utf8')));
            if (manifest.kbId !== this.layout.kbId)
                throw new Error('WIKI_BASE_ID_MISMATCH');
            manifestHashes.set(manifest, wikiHash(bytes));
            return manifest;
        }
        catch (e) {
            if (e.code === 'ENOENT') {
                const empty = { format: 1, kbId: this.layout.kbId, pages: [] };
                manifestHashes.set(empty, null);
                return empty;
            }
            throw e;
        }
    }
    async manifestTarget(manifest) {
        validateWikiManifest(manifest);
        if (!manifestHashes.has(manifest))
            throw new Error('WIKI_MANIFEST_SNAPSHOT_REQUIRED');
        const expectedHash = manifestHashes.get(manifest);
        return { relPath: '_meta/knowledge/manifest.json', expectedHash, bytes: Buffer.from(JSON.stringify(manifest, null, 2) + '\n') };
    }
    async inspect() {
        const manifest = await this.manifest(), results = [];
        const walk = async (dir) => {
            let entries;
            try {
                entries = await readdir(dir, { withFileTypes: true });
            }
            catch (e) {
                if (e.code === 'ENOENT')
                    return;
                throw e;
            }
            for (const entry of entries) {
                if (entry.isSymbolicLink())
                    continue;
                const path = join(dir, entry.name);
                if (entry.isDirectory())
                    await walk(path);
                else if (entry.isFile() && entry.name.endsWith('.md')) {
                    const relPath = relative(this.layout.pageDir, path).replaceAll('\\', '/');
                    try {
                        await assertPageTargetSafe(this.layout, relPath);
                        const bytes = await readFile(path), parsed = parseWikiMarkdown(bytes);
                        const item = { relPath, title: parsed.title, sha256: wikiHash(bytes), chars: parsed.body.length,
                            status: parsed.body.length > 50_000 ? 'too_long' : manifest.pages.some(p => p.relPath === `wiki/${relPath}`) ? 'existing' : 'new' };
                        if (item.status === 'too_long')
                            rejection(item, 'WIKI_PAGE_BODY_TOO_LONG');
                        if (parsed.salvage)
                            item.metadataRepair = parsed.salvage;
                        results.push(item);
                    }
                    catch (e) {
                        const item = { relPath, title: '', sha256: '', chars: 0, status: 'invalid' };
                        rejection(item, e);
                        results.push(item);
                    }
                }
            }
        };
        await walk(this.layout.pageDir);
        return results;
    }
    async import(scope, operationId) {
        const report = await this.inspect();
        if (report.some(r => r.status === 'invalid' || r.status === 'too_long'))
            throw new Error('WIKI_IMPORT_REQUIRES_RESOLUTION');
        const manifest = await this.manifest();
        for (const item of report.filter(r => r.status === 'new')) {
            const parsed = parseWikiMarkdown(await readFile(await assertPageTargetSafe(this.layout, item.relPath)));
            const page = createWikiPage(this.layout.kbId, `wiki/${item.relPath}`, parsed.scope ?? scope, { kind: 'import', originalPath: item.relPath });
            page.fileSha256 = item.sha256;
            if (parsed.salvage)
                page.metadataRepair = parsed.salvage;
            manifest.pages.push(page);
        }
        if (report.some(r => r.status === 'new'))
            await this.committer.commit({ operationId, targets: [await this.manifestTarget(manifest)] });
        return report;
    }
    /** Register valid old pages without rewriting them; malformed pages remain visible in the report. */
    async importValid(scope, operationId) {
        const items = await this.inspect(), manifest = await this.manifest();
        const pending = items.filter(item => item.status === 'new');
        const checks = [];
        let repaired = 0;
        for (const item of pending) {
            const path = await assertPageTargetSafe(this.layout, item.relPath);
            const bytes = await readFile(path);
            if (wikiHash(bytes) !== item.sha256)
                throw new Error('WIKI_IMPORT_FILE_CHANGED: ' + item.relPath);
            const parsed = parseWikiMarkdown(bytes);
            if (!parsed.body.trim()) {
                item.status = 'invalid';
                rejection(item, 'WIKI_PAGE_BODY_EMPTY');
                continue;
            }
            const page = createWikiPage(this.layout.kbId, `wiki/${item.relPath}`, parsed.scope ?? scope, { kind: 'import', originalPath: item.relPath });
            page.fileSha256 = item.sha256;
            // The original bytes stay as they are; only the registration records that this page needs metadata repair.
            if (parsed.salvage) {
                page.metadataRepair = parsed.salvage;
                item.metadataRepair = parsed.salvage;
                repaired++;
            }
            manifest.pages.push(page);
            checks.push({ path, hash: item.sha256 });
        }
        if (checks.length)
            await this.committer.commit({ operationId, targets: [await this.manifestTarget(manifest)] }, async () => {
                for (const item of checks)
                    if (wikiHash(await readFile(item.path)) !== item.hash)
                        throw new Error('WIKI_IMPORT_FILE_CHANGED: ' + item.path);
            });
        return { items, registered: checks.length, existing: items.filter(item => item.status === 'existing').length,
            rejected: items.filter(item => item.status === 'invalid' || item.status === 'too_long').length,
            repaired, issues: issuesOf(items) };
    }
    async page(pageId) {
        const page = (await this.manifest()).pages.find(p => p.pageId === pageId || p.entryId === pageId);
        if (!page)
            throw new Error('WIKI_PAGE_NOT_FOUND');
        const rel = page.relPath.replace(/^wiki\//, '');
        return { page, bytes: await readFile(await assertPageTargetSafe(this.layout, rel)) };
    }
    async save(pageId, bytes, expectedHash, provenance, operationId, extra = []) {
        const manifest = await this.manifest(), page = manifest.pages.find(p => p.pageId === pageId || p.entryId === pageId);
        if (!page || page.status !== 'active')
            throw new Error('WIKI_PAGE_NOT_FOUND');
        const parsed = parseWikiMarkdown(bytes);
        if (!parsed.body.trim() || parsed.body.length > 50_000)
            throw new Error('WIKI_PAGE_BODY_LIMIT');
        if (page.lastOperation === operationId && page.fileSha256 === wikiHash(bytes))
            return;
        if (page.fileSha256 !== expectedHash)
            throw new Error('WIKI_INDEX_VERSION_CONFLICT');
        page.fileSha256 = wikiHash(bytes);
        page.version++;
        page.provenance = provenance;
        page.lastOperation = operationId;
        // Keep the registration's repair flag aligned with the bytes now on disk; the write itself is an explicit edit.
        if (parsed.salvage)
            page.metadataRepair = parsed.salvage;
        else
            delete page.metadataRepair;
        await this.committer.commit({ operationId, targets: [{ relPath: page.relPath, expectedHash, bytes }, await this.manifestTarget(manifest), ...extra] });
    }
}
//# sourceMappingURL=store.js.map