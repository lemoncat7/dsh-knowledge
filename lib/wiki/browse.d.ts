export interface BrowseEntry {
    name: string;
    path: string;
}
export interface BrowseResult {
    path: string;
    parent: string | null;
    entries: BrowseEntry[];
    shortcuts: BrowseEntry[];
    truncated: boolean;
}
/** Local read-only listing; invalid/unavailable paths have an explicit visible error. */
export declare function browseDirectory(input?: string): Promise<BrowseResult>;
//# sourceMappingURL=browse.d.ts.map