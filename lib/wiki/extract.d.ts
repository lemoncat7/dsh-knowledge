export interface WikiExtractResult {
    quality: 'full' | 'partial' | 'none' | 'failed';
    chars: number;
    parser?: string;
    error?: string | null;
    preview?: string;
}
export declare function extractWikiFile(python: string, src: string, dst: string | undefined, signal: AbortSignal): Promise<WikiExtractResult>;
//# sourceMappingURL=extract.d.ts.map