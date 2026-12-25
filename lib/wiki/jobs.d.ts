import type { WikiIngestJob, WikiIngestSettings } from './ingest-types.js';
import { ChangeSupport } from './changes.js';
/** Job lifecycle, execution and the one-base-at-a-time rule. */
export declare class JobSupport extends ChangeSupport {
    /** Display list only: newest first, dismissed rows excluded unless requested, capped for the UI. `limit=0` means unlimited (audit). */
    jobs(kbId: string, includeHidden?: boolean, limit?: number): WikiIngestJob[];
    private archiveTarget;
    /**
     * Read-only scan: every candidate plus an explicit reason for files that are deliberately skipped.
     * Register-only formats have no size cap; extractable formats above the cap are reported, never silently dropped.
     */
    /** Enumerate processable source candidates without reading them; a stable order keeps batch cursors valid. */
    start(kbId: string, settings: WikiIngestSettings): Promise<WikiIngestJob>;
    /** A cancelled job is final: it is never resumed or re-classified, only inspected or dismissed. */
    resume(kbId: string, id: string): WikiIngestJob;
    /** Cancel keeps the record for audit, hides it from the default list and clears transient progress text. */
    cancel(kbId: string, id: string): void;
    /** Hide a finished job; a running job must be cancelled first so its progress and stop control stay visible. */
    dismiss(kbId: string, id: string): WikiIngestJob;
    /** Hide every finished (done/cancelled) job that is not running; returns how many records changed. */
    dismissFinished(kbId: string): number;
    classify(kbId: string, id: string, itemId: string, category: string): WikiIngestJob;
    /**
     * One base at a time: scan every base's persisted jobs, pause stale running rows without a live
     * controller, and refuse while another base's task is still active. Shared by start/resume/classify
     * through launch(), so no entry point can bypass it.
     */
    private assertSingleRunningBase;
    private launch;
    private run;
    close(): Promise<void>;
}
//# sourceMappingURL=jobs.d.ts.map