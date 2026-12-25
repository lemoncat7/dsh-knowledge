import { createHash } from 'node:crypto';
export const NOTE_SYNC_PROTOCOL = 1;
export function noteFingerprint(node) {
    return node
        ? hash(JSON.stringify([
            node.id,
            node.kind,
            node.parentId,
            node.name,
            node.mediaType,
            node.sha256,
            node.version,
            node.createdAt,
            node.updatedAt,
        ]))
        : null;
}
export function treeFingerprint(nodes) {
    return hash(JSON.stringify(nodes.map((n) => [n.id, noteFingerprint(n)]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))));
}
export function hash(value) {
    return createHash('sha256').update(value).digest('hex');
}
export function syncError(status, message) {
    return Object.assign(new Error(message), { status });
}
//# sourceMappingURL=sync-protocol.js.map