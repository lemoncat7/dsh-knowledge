import { WikiProposals } from './proposals.js';
import { WikiIngest, type WikiIngestSettings, type WikiIngestJob } from './ingest.js';
import type { DatabaseSync } from 'node:sqlite';
import type { KnowledgeDraft, KnowledgeEntry, KnowledgeScope } from '../domain.js';
import { WikiStore, type WikiImportReport } from './store.js';
export interface WikiConnectionReport {
    state: 'unconfigured' | 'configured' | 'ready' | 'partial' | 'failed';
    layout?: WikiLayout;
    report?: WikiImportReport;
    error?: string;
    /** Stable failure code so the interface can explain a failure instead of showing only prose. */
    errorCode?: string;
    updatedAt?: string;
    scope?: KnowledgeScope;
}
type WikiConnectInput = {
    kbId: string;
    sourceDir: string;
    workspaceRoot?: string;
    wikiDir?: string;
    rawDir?: string;
    conversationEnabled?: boolean;
    scope?: KnowledgeScope;
};
import { type WikiLayout } from './paths.js';
import { type WikiPage } from './identity.js';
export declare class WikiProviderBridge {
    private readonly db;
    private readonly index;
    readonly ingest: WikiIngest;
    /** @deprecated Updates are written directly by distillation; kept for historical proposal rows and API compatibility. */
    readonly proposals: WikiProposals;
    /** Prepared once: this is consulted on every entry sync, so it must stay cheap. */
    private readonly hasStmt;
    private readonly connections;
    private readonly updates;
    constructor(db: DatabaseSync, index: (page: WikiPage, draft: KnowledgeDraft) => void);
    /** Installed by host wiring; absent when the host cannot enumerate models. */
    host?: {
        models(): Promise<Array<{
            provider: string;
            name: string;
            models: Array<{
                id: string;
                name: string;
            }>;
        }>>;
        defaultModel(): {
            provider: string;
            model: string;
        } | undefined;
    };
    has(kbId: string): boolean;
    list(): {
        kbId: string;
        layout: WikiLayout;
        conversationEnabled: boolean;
    }[];
    configure(input: {
        kbId: string;
        sourceDir: string;
        workspaceRoot: string;
        rawDir?: string;
        conversationEnabled?: boolean;
    }): Promise<WikiLayout>;
    connectionStatus(kbId: string): WikiConnectionReport;
    connect(input: WikiConnectInput): Promise<WikiConnectionReport>;
    update(kbId: string, settings: WikiIngestSettings): Promise<{
        connection: WikiConnectionReport;
        job: WikiIngestJob;
        reused: boolean;
    }>;
    private performUpdate;
    store(kbId: string): WikiStore;
    initialize(kbId: string): Promise<void>;
    rebuild(kbId: string, options?: {
        acceptExternal: boolean;
        excludedPaths?: string[];
    }): Promise<void>;
    import(kbId: string, scope: KnowledgeScope, dryRun: boolean): Promise<unknown>;
    write(draft: KnowledgeDraft, target: KnowledgeEntry | undefined, operationId: string): Promise<string>;
}
export {};
//# sourceMappingURL=provider-bridge.d.ts.map