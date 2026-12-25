import type { Dirent } from 'node:fs';
import type { WikiScanResult, WikiSourceCandidate } from './ingest-types.js';
import { ReceiptSupport } from './receipts.js';
export declare const registration: Set<string>;
export declare const archivePathHeader: RegExp;
/** Split a path below a delivery folder; absolute or escaping segments are rejected before any write. */
export declare function archiveSegments(value: string): string[];
/** Streamed SHA-256: register-only sources can be many gigabytes and must never sit in one buffer. */
export declare function hashSource(path: string): Promise<string>;
/** Copy into a fresh temp file while hashing the copy, so the published bytes are verified without buffering. */
export declare function copySource(source: string, temp: string, sha: string): Promise<void>;
/** One ledger/receipt archive path, normalised to an absolute path inside the source root. */
interface InventoryLedger {
    header: string[];
    rows: string[][];
}
export declare const shaHeader: RegExp;
export declare const sizeHeader: RegExp;
/** Root inventory ledgers (CSV) written by the archiving workflow; they are evidence, never source material. */
export declare function inventoryLedgers(root: string, entries: Dirent[]): Promise<InventoryLedger[]>;
/** Source scanning and delivery-folder classification. */
export declare class ScanSupport extends ReceiptSupport {
    /** Cached hash for an unchanged file; undefined means the file must be read again. */
    private cachedHash;
    /** Streamed hash memoised on size+mtime; any touch of the file forces a re-read. */
    protected hashedFile(kbId: string, path: string, stat: {
        size: number;
        mtimeMs: number;
    }): Promise<{
        sha: string;
        cached: boolean;
    }>;
    /** Split root entries into established archive categories and delivery folders. */
    protected sourceRoot(kbId: string): Promise<{
        root: string;
        entries: Dirent[];
        categories: string[];
        deliveries: string[];
    }>;
    /**
     * A delivery folder may declare "no archive / no split / standalone" through a root notice file or
     * its own name. Returns the operator-facing reason plus the declaration files to exclude as sources.
     */
    private standaloneDeclaration;
    /** Recursively collect a delivery folder; links and reserved directories never leave the source root. */
    private deliveryFiles;
    /** Destination below the category: a folder delivery keeps its name and relative hierarchy. */
    private sourceCandidates;
    scanSources(kbId: string): Promise<WikiScanResult>;
    /** Candidate files only; `scanSources` additionally explains what was skipped. */
    discover(kbId: string): Promise<WikiSourceCandidate[]>;
}
export {};
//# sourceMappingURL=scan.d.ts.map