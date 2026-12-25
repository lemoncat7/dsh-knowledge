import type { WikiProviderBridge } from './provider-bridge.js';
export interface WikiChangeLogger {
    warn(message: string): void;
}
export interface WikiChangeCheckSummary {
    checked: string[];
    skipped: string[];
    failed: string[];
}
/**
 * One scheduled round of read-only change detection. Only connected bases are checked, a base with
 * a running ingest job is skipped for this round, and every failure is logged instead of thrown.
 */
export declare function runWikiChangeCheck(wiki: WikiProviderBridge, logger: WikiChangeLogger): Promise<WikiChangeCheckSummary>;
/** Interval driver: a slow round never overlaps itself and failures stay inside this watcher. */
export declare function startWikiChangeWatch(run: () => Promise<unknown>, everyMs: number): () => void;
//# sourceMappingURL=change-watch.d.ts.map