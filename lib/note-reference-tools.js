import { readMountedKnowledge } from './retrieval.js';
import { assertExplicitKnowledgeNoteReferenceRequest, assertExplicitKnowledgeNoteRequest } from './tool-authorization.js';
import { optionalToolInteger, requiredToolString, requireToolAgent, toolRecord } from './tool-input.js';
const textOutput = {
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: String(value) }],
};
export function registerKnowledgeNoteReferenceTools(ctx, provider, knowledgeCodec, noteCodec, register = (tool) => ctx.tools.register(tool)) {
    register(searchNotesTool(provider, noteCodec));
    register(manageNoteReferencesTool(provider, knowledgeCodec, noteCodec));
}
function searchNotesTool(provider, codec) {
    return {
        name: 'knowledge_note_search',
        description: 'Search note-document and editable-file metadata without an extra user authorization request. This never reads note content or authorizes modifications. Pass exact returned handles to knowledge_note_read/update/move/delete or knowledge_note_references; never invent a handle.',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                query: { type: 'string', description: 'A focused note filename or title query.' },
                limit: { type: 'integer', description: 'Maximum results, default 10 and maximum 20.' },
            },
            required: ['query'],
        },
        output: textOutput,
        isConcurrencySafe: () => true,
        async execute(raw, exec) {
            const agent = requireToolAgent(exec, 'knowledge note tools');
            assertExplicitKnowledgeNoteRequest(agent, 'inspect');
            const args = toolRecord(raw);
            const query = requiredToolString(args.query, 'query', 1000);
            const limit = optionalToolInteger(args.limit, 'limit', 1, 20) ?? 10;
            const notes = await provider.searchNotes(query, limit, exec.signal);
            if (notes.length === 0)
                return `No note document matches ${JSON.stringify(query)}.`;
            return [
                `${notes.length} note document(s) match ${JSON.stringify(query)} (metadata only):`,
                ...notes.map(note => `- ${note.name} (${note.kind === 'document' ? 'note document' : note.mediaType ?? 'file'}, handle: ${codec.encode(agent.session.id, note.id)})`),
            ].join('\n');
        },
    };
}
function manageNoteReferencesTool(provider, knowledgeCodec, noteCodec) {
    return {
        name: 'knowledge_note_references',
        description: 'List structured note references of a mounted knowledge document. Referenced notes may be read without extra user authorization, but updating them still requires an explicit current user instruction. Partner heartbeat uses its explicitly selected recording target instead. Adding/removing references requires an explicit current user request and a writable mounted knowledge base. Never modify the knowledge body through note tools.',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                knowledgeHandle: { type: 'string', description: 'Exact signed knowledge handle returned by knowledge_search.' },
                operation: { type: 'string', enum: ['list', 'add', 'remove'] },
                noteHandles: { type: 'array', items: { type: 'string' }, maxItems: 16, description: 'Exact note handles. Required for add/remove; omitted for list.' },
            },
            required: ['knowledgeHandle', 'operation'],
        },
        output: textOutput,
        isConcurrencySafe: args => toolRecord(args).operation === 'list',
        async execute(raw, exec) {
            const agent = requireToolAgent(exec, 'knowledge note tools');
            const args = toolRecord(raw);
            const operation = parseOperation(args.operation);
            if (operation !== 'list')
                assertExplicitKnowledgeNoteReferenceRequest(agent, operation);
            const knowledgeHandle = requiredToolString(args.knowledgeHandle, 'knowledgeHandle', 4096);
            const { entry, mount } = await readMountedKnowledge(provider, agent, knowledgeHandle, knowledgeCodec, exec.signal);
            if (operation !== 'list' && mount.writeMode === 'none') {
                throw new Error('the knowledge document is mounted read-only in this session');
            }
            const noteHandles = parseNoteHandles(args.noteHandles, operation);
            const noteIds = [...new Set(noteHandles.map(handle => noteCodec.decode(handle, agent.session.id).noteId))];
            let changed = 0;
            if (operation === 'add') {
                const before = new Set((await provider.listKnowledgeNoteReferences(entry.id, exec.signal)).map(reference => reference.note.id));
                for (const noteId of noteIds) {
                    await provider.addKnowledgeNoteReference(entry.id, noteId, 'agent', agent.session.id, exec.signal);
                    if (!before.has(noteId))
                        changed += 1;
                }
            }
            if (operation === 'remove') {
                const current = new Set((await provider.listKnowledgeNoteReferences(entry.id, exec.signal)).map(reference => reference.note.id));
                for (const noteId of noteIds) {
                    if (!current.has(noteId))
                        continue;
                    await provider.deleteKnowledgeNoteReference(entry.id, noteId, exec.signal);
                    changed += 1;
                }
            }
            const references = await provider.listKnowledgeNoteReferences(entry.id, exec.signal);
            return JSON.stringify({
                storage: provider.mode,
                operation,
                changed,
                knowledgeDocument: { id: entry.id, title: entry.title, knowledgeBaseId: entry.knowledgeBaseId },
                references: references.map(reference => ({
                    name: reference.note.name,
                    kind: reference.note.kind,
                    mediaType: reference.note.mediaType,
                    handle: noteCodec.encode(agent.session.id, reference.note.id),
                })),
            }, null, 2);
        },
    };
}
function parseOperation(value) {
    if (value !== 'list' && value !== 'add' && value !== 'remove')
        throw new Error('operation must be list, add, or remove');
    return value;
}
function parseNoteHandles(value, operation) {
    if (operation === 'list') {
        if (value !== undefined)
            throw new Error('noteHandles must be omitted when operation is list');
        return [];
    }
    if (!Array.isArray(value) || value.length === 0 || value.length > 16) {
        throw new Error('noteHandles must contain 1-16 signed handles for add/remove');
    }
    return value.map((handle, index) => requiredToolString(handle, `noteHandles[${index}]`, 4096));
}
//# sourceMappingURL=note-reference-tools.js.map