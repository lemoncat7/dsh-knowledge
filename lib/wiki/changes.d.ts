import type { WikiChangeReport } from './ingest-types.js';
import { ScanSupport } from './scan.js';
/** Read-only comparison of the source folder against durable archive evidence. */
export declare class ChangeSupport extends ScanSupport {
    /**
     * Read-only comparison of the source folder against recorded archive evidence. It never moves,
     * deletes or rewrites source files, never calls the model and never writes Wiki pages.
     *
     * Only the source folder is expected to gain material, so `new` is the main signal. Archive
     * records are checked without touching the archive again: existence/size always, content only
     * for document-sized files. Hashes are memoised on size+mtime, so a 15-minute round mostly stats.
     */
    changes(kbId: string): Promise<WikiChangeReport>;
    /**
     * Every path the archive records say was filed, with its recorded hash. Evidence only:
     * receipts (SQLite / _meta/knowledge/sources), knowledge-archive.csv and root inventory ledgers.
     */
    private archiveRecords;
    /** Last persisted change report, for the management interface. */
    changeReport(kbId: string): WikiChangeReport | undefined;
    private saveChangeReport;
}
//# sourceMappingURL=changes.d.ts.map