import type { KnowledgeScope } from '../domain.js';
import { WikiCommitter, type WikiTarget } from './commit.js';
import { type WikiManifest, type WikiPage, type WikiProvenance } from './identity.js';
import { type FrontMatterSalvage } from './markdown.js';
import { type WikiLayout } from './paths.js';
export interface WikiImportItem {
    relPath: string;
    title: string;
    sha256: string;
    chars: number;
    status: 'existing' | 'new' | 'too_long' | 'invalid';
    error?: string;
    errorCode?: string;
    errorReason?: string;
    /** Present when the page is only readable through the restricted front-matter salvage; the file bytes are untouched. */
    metadataRepair?: FrontMatterSalvage;
}
/** Grouped explanation for rejected pages so a count alone is never the whole story. */
export interface WikiImportIssue {
    code: string;
    reason: string;
    count: number;
    examples: string[];
}
export interface WikiImportReport {
    items: WikiImportItem[];
    registered: number;
    existing: number;
    rejected: number;
    /** Pages admitted through the restricted front-matter salvage (still flagged as needing metadata repair). */
    repaired: number;
    issues: WikiImportIssue[];
}
export declare class WikiStore {
    readonly layout: WikiLayout;
    readonly committer: WikiCommitter;
    constructor(layout: WikiLayout, finalize?: (operationId: string) => Promise<void>);
    private manifestPath;
    manifest(): Promise<WikiManifest>;
    manifestTarget(manifest: WikiManifest): Promise<WikiTarget>;
    inspect(): Promise<WikiImportItem[]>;
    import(scope: KnowledgeScope, operationId: string): Promise<WikiImportItem[]>;
    /** Register valid old pages without rewriting them; malformed pages remain visible in the report. */
    importValid(scope: KnowledgeScope, operationId: string): Promise<WikiImportReport>;
    page(pageId: string): Promise<{
        page: WikiPage;
        bytes: Buffer;
    }>;
    save(pageId: string, bytes: Uint8Array, expectedHash: string, provenance: WikiProvenance, operationId: string, extra?: WikiTarget[]): Promise<void>;
}
//# sourceMappingURL=store.d.ts.map