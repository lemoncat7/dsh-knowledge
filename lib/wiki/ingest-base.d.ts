import type { DatabaseSync } from 'node:sqlite';
import type { WikiModel } from './model.js';
import type { WikiProviderBridge } from './provider-bridge.js';
import type { WikiDistiller, WikiIngestJob, WikiIngestSettings } from './ingest-types.js';
/** Shared mutable state and job-row storage for the ingest subsystems; one instance per database. */
export declare class IngestSupport {
    protected readonly db: DatabaseSync;
    protected readonly bridge: WikiProviderBridge;
    protected active: Map<string, AbortController>;
    protected pending: Set<Promise<void>>;
    /** The live object a run loop holds, so cancel/dismiss mutate the same instance instead of a DB copy. */
    protected readonly live: Map<string, WikiIngestJob>;
    /** path+size+mtime fingerprints let periodic checks avoid re-reading unchanged files. */
    protected readonly hashCache: Map<string, {
        size: number;
        mtimeMs: number;
        sha: string;
    }>;
    protected readonly changeActive: Set<string>;
    authorize: (() => void) | undefined;
    modelFor: ((settings: WikiIngestSettings) => WikiModel) | undefined;
    distill: WikiDistiller | undefined;
    constructor(db: DatabaseSync, bridge: WikiProviderBridge);
    /** Every persisted job row for one base; id lookups and maintenance never depend on the display window. */
    protected allJobs(kbId: string): WikiIngestJob[];
    protected allJobsAcrossBases(): WikiIngestJob[];
    protected save(job: WikiIngestJob): void;
    protected job(kbId: string, id: string): WikiIngestJob;
    running(kbId: string): WikiIngestJob | undefined;
}
//# sourceMappingURL=ingest-base.d.ts.map