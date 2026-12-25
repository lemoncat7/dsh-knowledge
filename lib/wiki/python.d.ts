export interface PythonCandidate {
    path: string;
    version: string | undefined;
    modules: Record<string, boolean>;
    missing: string[];
    ok: boolean;
}
/** Best-effort discovery; the operator can always type a path instead. */
export declare function detectPython(): Promise<PythonCandidate[]>;
export declare function installHint(missing: string[]): string;
/** Installs only the missing parser packages into the selected interpreter. */
export declare function installModules(executable: string, modules: string[]): Promise<{
    ok: boolean;
    output: string;
}>;
//# sourceMappingURL=python.d.ts.map