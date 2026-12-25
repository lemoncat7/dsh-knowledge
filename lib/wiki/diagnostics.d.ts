/** Human-readable explanations for Wiki rejections. Codes stay stable; reasons are for operators. */
export interface WikiExplanation {
    code: string;
    reason: string;
}
export interface WikiFailure {
    code: string;
    message: string;
}
export declare function wikiErrorCode(error: unknown): string;
export declare function wikiErrorDetail(error: unknown): string | undefined;
/** Explanation for one rejected page: stable code plus why it cannot be registered or searched. */
export declare function explainWikiRejection(input: unknown): WikiExplanation;
/** Explanation for a failed connection attempt: code plus an operator-facing message. */
export declare function explainWikiFailure(error: unknown): WikiFailure;
//# sourceMappingURL=diagnostics.d.ts.map