import type { Item, WikiIngestJob } from './ingest-types.js';
import { IngestSupport } from './ingest-base.js';
/** Durable source receipts: the database is authoritative, meta files are the fallback. */
export declare class ReceiptSupport extends IngestSupport {
    protected receiptExists(kbId: string, sha: string): Promise<boolean>;
    /** Durable source receipts; the database is authoritative, meta files are the fallback after a rebuild. */
    protected receiptItems(kbId: string): Promise<Item[]>;
    /**
     * Archive categories already established for this library. They are read from durable archive
     * evidence (receipts, jobs, the archive ledger and root inventory ledgers) so that an existing
     * archive subtree is never mistaken for a delivery folder and reorganized.
     */
    protected receiptCategories(kbId: string, root: string): Promise<Set<string>>;
    protected receipt(job: WikiIngestJob, item: Item): Promise<void>;
}
//# sourceMappingURL=receipts.d.ts.map