import { isAbsolute, resolve, relative, sep, parse, join } from 'node:path';
import { homedir } from 'node:os';
import { lstat, realpath } from 'node:fs/promises';
function fail(code) { throw Object.assign(new Error(code), { code }); }
const reserved = /^(?:_meta|documents|\.wiki-staging|\.git|node_modules)$/i;
export function isPathInside(root, path) {
    const canonical = (s) => process.platform === 'win32' ? resolve(s).toLowerCase() : resolve(s);
    const r = relative(canonical(root), canonical(path));
    return r === '' || (!r.startsWith(`..${sep}`) && r !== '..' && !isAbsolute(r));
}
function overlap(a, b) { return isPathInside(a, b) || isPathInside(b, a); }
export function resolveWikiLayout(input) {
    for (const p of [input.sourceDir, input.workspaceRoot]) {
        if (!isAbsolute(p) || resolve(p) === parse(resolve(p)).root || resolve(p).toLowerCase() === resolve(homedir()).toLowerCase())
            fail('UNSAFE_ROOT');
    }
    const workspaceRoot = resolve(input.workspaceRoot), sourceDir = resolve(input.sourceDir);
    const pageDir = resolve(workspaceRoot, input.pageDir ?? 'wiki'), rawDir = resolve(workspaceRoot, input.rawDir ?? 'raw');
    if (!input.kbId.trim())
        fail('INVALID_ARGUMENT');
    for (const p of [workspaceRoot, pageDir, rawDir]) {
        if (p.split(/[\\/]/).some(segment => reserved.test(segment)))
            fail('RESERVED_PATH');
    }
    if (!isPathInside(workspaceRoot, pageDir) || pageDir === workspaceRoot || overlap(sourceDir, workspaceRoot)
        || overlap(sourceDir, rawDir) || overlap(pageDir, rawDir))
        fail('OVERLAP');
    return { kbId: input.kbId, sourceDir, workspaceRoot, pageDir, rawDir, metaDir: join(workspaceRoot, '_meta', 'knowledge') };
}
export function normalizePageRelPath(path) {
    if (!path || path.includes('\\') || path.includes(':') || path.includes('\0') || path.startsWith('/') || path.split('/').some(p => !p || p === '.' || p === '..'))
        fail('PATH_ESCAPE');
    if (!path.endsWith('.md') || path.split('/').some(p => reserved.test(p) || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))
        || /^(index|log|schema)\.md$/i.test(path))
        fail('RESERVED_PATH');
    return path;
}
export function pageTargetPath(layout, relPath) { return join(layout.pageDir, normalizePageRelPath(relPath)); }
export async function assertPageTargetSafe(layout, relPath) {
    const target = pageTargetPath(layout, relPath);
    const actualRoot = await realpath(layout.pageDir);
    // Inspect every existing ancestor and target; missing descendants are safe only below verified parents.
    let current = layout.pageDir;
    for (const part of normalizePageRelPath(relPath).split('/')) {
        current = join(current, part);
        try {
            await lstat(current);
            const actual = await realpath(current);
            if (!isPathInside(actualRoot, actual))
                fail('PATH_ESCAPE');
        }
        catch (error) {
            if (error.code === 'ENOENT')
                break;
            throw error;
        }
    }
    return target;
}
//# sourceMappingURL=paths.js.map