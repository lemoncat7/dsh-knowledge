export interface WikiLayout {
    kbId: string;
    sourceDir: string;
    workspaceRoot: string;
    pageDir: string;
    rawDir: string;
    metaDir: string;
}
export declare function isPathInside(root: string, path: string): boolean;
export declare function resolveWikiLayout(input: {
    kbId: string;
    sourceDir: string;
    workspaceRoot: string;
    pageDir?: string;
    rawDir?: string;
}): WikiLayout;
export declare function normalizePageRelPath(path: string): string;
export declare function pageTargetPath(layout: WikiLayout, relPath: string): string;
export declare function assertPageTargetSafe(layout: WikiLayout, relPath: string): Promise<string>;
//# sourceMappingURL=paths.d.ts.map