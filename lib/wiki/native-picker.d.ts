export interface NativePickResult {
    path: string | null;
}
/** ASCII JSON on the pipe: independent of Console.OutputEncoding / ANSI code page. */
export declare const NATIVE_PICKER_RESULT_SCRIPT = "\nif ($null -eq $selectedPath) {\n  [Console]::Out.Write('{\"cancelled\":true}')\n} else {\n  $encodedPath = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes([string]$selectedPath))\n  [Console]::Out.Write('{\"pathUtf16\":\"' + $encodedPath + '\"}')\n}\n";
export declare function decodeNativePickerResult(output: Uint8Array): NativePickResult;
/** Opens a native chooser. The API provides timeout/caller cancellation. */
export declare function pickDirectoryNative(initial: string | undefined, signal: AbortSignal): Promise<NativePickResult>;
//# sourceMappingURL=native-picker.d.ts.map