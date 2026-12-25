import type { DatabaseSync } from 'node:sqlite';
import type { WikiProviderBridge } from './provider-bridge.js';
import type { WikiProvenance } from './identity.js';
/**
 * @deprecated Distillation no longer stages updates for review: a suggested update to an existing page
 * is written directly behind a scope check and a hash compare-and-set, so nothing calls put/review.
 * The table, the type and the HTTP routes stay only so historical rows remain readable and the
 * management API keeps its shape.
 */
export interface WikiUpdateProposal {
    id: string;
    kbId: string;
    pageId: string;
    expectedHash: string;
    bytes: string;
    provenance: WikiProvenance;
    state: 'pending' | 'approved' | 'rejected';
    sourceSha: string;
    createdAt: string;
}
/** @deprecated Kept for backward compatibility and audit of historical proposals; not part of the distill workflow. */
export declare class WikiProposals {
    private readonly db;
    private readonly bridge;
    constructor(db: DatabaseSync, bridge: WikiProviderBridge);
    list(kbId: string): WikiUpdateProposal[];
    put(value: WikiUpdateProposal): void;
    review(kbId: string, id: string, approve: boolean): Promise<void>;
}
//# sourceMappingURL=proposals.d.ts.map