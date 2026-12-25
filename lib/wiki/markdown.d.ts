import type { KnowledgeScope } from '../domain.js';
/** Deterministic record of the restricted front-matter salvage that made a legacy page readable. Never implies a file rewrite. */
export interface FrontMatterSalvage {
    kind: 'quoted-scalars';
    fields: string[];
    lines: number[];
}
export interface SalvagedFrontMatter {
    yaml: string;
    salvage: FrontMatterSalvage;
}
export interface ParsedWikiMarkdown {
    original: Uint8Array;
    newline: '\n' | '\r\n';
    bom: boolean;
    hasFrontMatter: boolean;
    yaml: string;
    body: string;
    title: string;
    tags: string[];
    type?: string;
    id?: string;
    scope?: KnowledgeScope;
    provenance?: string;
    /** Present only when strict YAML failed and restricted scalar quoting produced a valid document. */
    salvage?: FrontMatterSalvage;
    frontMatter: {
        values: Record<string, unknown>;
        unknown: Record<string, unknown>;
    };
}
export declare function salvageFrontMatterScalars(yaml: string): SalvagedFrontMatter | undefined;
export declare function parseWikiMarkdown(input: Uint8Array): ParsedWikiMarkdown;
export declare function serializeWikiMarkdown(parsed: ParsedWikiMarkdown): Uint8Array;
export declare function updateWikiFrontMatter(parsed: ParsedWikiMarkdown, patch: Record<string, unknown>): Uint8Array;
export declare function renderWikiPage(input: {
    title: string;
    body: string;
    frontMatter: Record<string, unknown>;
}): Uint8Array;
//# sourceMappingURL=markdown.d.ts.map