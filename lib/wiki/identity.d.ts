import type { KnowledgeScope } from '../domain.js';
import type { FrontMatterSalvage } from './markdown.js';
export type WikiProvenance = {
    kind: 'import';
    originalPath: string;
} | {
    kind: 'manual';
    actor: string;
} | {
    kind: 'conversation';
    sessionId: string;
    turn: number;
    messageId?: string; /** Document referenced by the saved conversation piece, kept for traceability. */
    sourcePath?: string;
} | {
    kind: 'distill';
    sourceId: string;
    sourceSha256: string;
};
export interface WikiPage {
    kbId: string;
    pageId: string;
    entryId: string;
    relPath: string;
    scope: KnowledgeScope;
    provenance: WikiProvenance;
    version: number;
    status: 'active' | 'archived';
    fileSha256: string | null;
    lastOperation?: string;
    /** Set when the original bytes are only readable through the restricted front-matter salvage. The file itself is never rewritten. */
    metadataRepair?: FrontMatterSalvage;
}
export interface WikiManifest {
    format: 1;
    kbId: string;
    pages: WikiPage[];
}
export declare function validateWikiRelativePath(value: unknown): string;
export declare function createWikiPage(kbId: string, relPath: string, scope: KnowledgeScope, provenance: WikiProvenance): WikiPage;
export declare function validateWikiManifest(value: unknown): WikiManifest;
export declare function wikiStorageKey(page: Pick<WikiPage, 'kbId' | 'pageId'>): string;
//# sourceMappingURL=identity.d.ts.map