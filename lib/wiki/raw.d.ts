import type { WikiLayout } from './paths.js';
export declare function listRaw(layout: WikiLayout): Promise<{
    path: string;
    bytes: number;
}[]>;
export declare function readRaw(layout: WikiLayout, rel: string, offset: number): Promise<{
    text: string;
    offset: number;
    nextOffset?: number;
    sha256: string;
}>;
/** Versioned supplemental CSV; never rewrite an unknown legacy archive schema. */
export declare function recordArchiveCsv(sourceRoot: string, item: {
    id: string;
    sha: string;
    size: number;
    category?: string;
    archived?: string;
}): Promise<void>;
//# sourceMappingURL=raw.d.ts.map