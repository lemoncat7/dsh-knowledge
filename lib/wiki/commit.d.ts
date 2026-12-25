export declare const wikiHash: (bytes: Uint8Array) => string;
export interface WikiTarget {
    relPath: string;
    expectedHash: string | null;
    bytes: Uint8Array;
}
export interface WikiCommitRequest {
    operationId: string;
    targets: WikiTarget[];
}
/** Recoverable multi-file commit, not an externally atomic filesystem transaction. */
export declare class WikiCommitter {
    readonly root: string;
    private readonly finalize;
    constructor(root: string, finalize?: (operationId: string) => Promise<void>);
    private target;
    private journalDir;
    private journalPath;
    private save;
    private serialize;
    commit(request: WikiCommitRequest, authorize?: () => void | Promise<void>): Promise<void>;
    assertSettled(exceptOperation?: string): Promise<void>;
    private parse;
    private finish;
    recover(): Promise<{
        operationId: string;
        state: string;
    }[]>;
}
//# sourceMappingURL=commit.d.ts.map