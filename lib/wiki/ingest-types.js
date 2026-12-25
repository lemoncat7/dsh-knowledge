/** Stable error code for operators and the management API. */
export function jobError(code, message = code) { return Object.assign(new Error(message), { code }); }
//# sourceMappingURL=ingest-types.js.map