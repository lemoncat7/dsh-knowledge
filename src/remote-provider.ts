import {acquireRemoteWorkspace} from './notes/remote-workspace.js'
import { NoteReplica } from './notes/replica.js'
import { NoteVault } from './notes/vault.js'
import type {
  CandidateProposal,
  CandidateBatchReviewResult,
  ExtractionJobCompletion,
  ExtractionJobRecord,
  KnowledgeCandidate,
  KnowledgeBase,
  KnowledgeBaseDraft,
  KnowledgeBasePatch,
  KnowledgeDraft,
  KnowledgeEntry,
  KnowledgeDocument,
  KnowledgeDocumentRevision,
  KnowledgeDocumentIndexRequest,
  KnowledgeDocumentIndexResult,
  KnowledgeStats,
  KnowledgeVersion,
  KnowledgeMount,
  KnowledgeMountBatch,
  KnowledgeMountBatchResult,
  KnowledgeMountDraft,
  KnowledgeMountTargetKind,
  KnowledgeSettings,
  KnowledgeSettingsPatch,
  ResolvedKnowledgeMount,
  DirectWriteResult,
  ListRequest,
  ListResult,
  ReviewDecision,
  SearchHit,
  SearchRequest,
} from './domain.js'
import type { KnowledgeProvider } from './provider.js'
import { normalizeRemoteKnowledgeUrl } from './remote-url.js'
import { buildSearchQuery } from './search-query.js'
import { LEGACY_DIRECT_HINT } from './writeback/errors.js'
import type { KnowledgeNoteReference, KnowledgeNoteReferenceSource, NoteListRequest, NoteNode, NoteVersion } from './notes/domain.js'

const MAX_RESPONSE_BYTES = 10 * 1024 * 1024
const MAX_NOTE_RESPONSE_BYTES = 64 * 1024 * 1024
const MAX_SEARCH_URL_BYTES = 6000

interface RemoteRequestOptions {
  method?: string | undefined
  body?: unknown
  binaryBody?: Uint8Array | undefined
  signal?: AbortSignal | undefined
  accept?: string | undefined
}

export interface RemoteProviderOptions {
  url: string
  token: string
  timeoutMs: number
  workspaceRoot?: string
}

export class RemoteKnowledgeProvider implements KnowledgeProvider {
  readonly mode = 'remote' as const
  readonly noteReplica:NoteReplica|undefined
  readonly noteVault:NoteVault|undefined
  private readonly releaseNoteWorkspace:(()=>Promise<void>)|undefined
  async recordRecallIncident(id: string, value: import('./recall-ranking.js').FrictionInput, signal?: AbortSignal): Promise<{ id: string }> {
    return this.request(`recall/${encodeURIComponent(id)}/feedback`, { method: 'POST', body: value, signal })
  }
  private readonly baseUrl: URL

  constructor(private readonly options: RemoteProviderOptions) {
    this.baseUrl = normalizeRemoteKnowledgeUrl(options.url)
    if(options.workspaceRoot){
      const workspace=acquireRemoteWorkspace(options.workspaceRoot,async(path,method,body)=>path.endsWith('/content')?this.requestBytes(path):this.request(path,{method,body}))
      this.noteReplica=workspace.replica;this.noteVault=workspace.vault;this.releaseNoteWorkspace=workspace.release
    }
  }

  async recordRecallUsage(usage: import('./recall-ranking.js').RecallUsage, signal?: AbortSignal): Promise<void> {
    await this.request('recall/usage', { method: 'POST', body: usage, signal })
  }

  async getSettings(signal?: AbortSignal): Promise<KnowledgeSettings> {
    return this.request<KnowledgeSettings>('settings', { signal })
  }

  async updateSettings(patch: KnowledgeSettingsPatch, signal?: AbortSignal): Promise<KnowledgeSettings> {
    return this.request<KnowledgeSettings>('settings', { method: 'PUT', body: { patch }, signal })
  }

  async listKnowledgeBases(signal?: AbortSignal): Promise<KnowledgeBase[]> {
    return this.request<KnowledgeBase[]>('knowledge-bases', { signal })
  }

  async getKnowledgeBase(id: string, signal?: AbortSignal): Promise<KnowledgeBase | undefined> {
    try {
      return await this.request<KnowledgeBase>(`knowledge-bases/${encodeURIComponent(id)}`, { signal })
    } catch (error) {
      if (error instanceof RemoteProviderError && error.status === 404) return undefined
      throw error
    }
  }

  async createKnowledgeBase(draft: KnowledgeBaseDraft, signal?: AbortSignal): Promise<KnowledgeBase> {
    return this.request<KnowledgeBase>('knowledge-bases', { method: 'POST', body: { draft }, signal })
  }

  async updateKnowledgeBase(id: string, draft: KnowledgeBaseDraft, signal?: AbortSignal): Promise<KnowledgeBase> {
    return this.request<KnowledgeBase>(`knowledge-bases/${encodeURIComponent(id)}`, { method: 'PUT', body: { draft }, signal })
  }

  async patchKnowledgeBase(id: string, patch: KnowledgeBasePatch, signal?: AbortSignal): Promise<KnowledgeBase> {
    return this.request<KnowledgeBase>(`knowledge-bases/${encodeURIComponent(id)}`, { method: 'PATCH', body: { patch }, signal })
  }

  async assignKnowledgeBaseGroup(ids: string[], group: string, signal?: AbortSignal): Promise<KnowledgeBase[]> {
    return this.request<KnowledgeBase[]>('knowledge-bases/group', { method: 'POST', body: { ids, group }, signal })
  }

  async archiveKnowledgeBase(id: string, signal?: AbortSignal): Promise<KnowledgeBase> {
    return this.request<KnowledgeBase>(`knowledge-bases/${encodeURIComponent(id)}/archive`, { method: 'POST', signal })
  }

  async restoreKnowledgeBase(id: string, signal?: AbortSignal): Promise<KnowledgeBase> {
    return this.request<KnowledgeBase>(`knowledge-bases/${encodeURIComponent(id)}/restore`, { method: 'POST', signal })
  }

  async deleteKnowledgeBase(id: string, signal?: AbortSignal): Promise<void> {
    await this.request<void>(`knowledge-bases/${encodeURIComponent(id)}`, { method: 'DELETE', signal })
  }

  async listDocuments(knowledgeBaseId?: string, query?: string, signal?: AbortSignal): Promise<KnowledgeDocument[]> {
    const params = new URLSearchParams()
    if (knowledgeBaseId !== undefined) params.set('knowledgeBaseId', knowledgeBaseId)
    if (query !== undefined && query.trim().length > 0) params.set('q', query.trim())
    return this.request<KnowledgeDocument[]>(`documents?${params}`, { signal })
  }

  async listDocumentGroups(knowledgeBaseId: string, signal?: AbortSignal): Promise<import('./document-groups.js').KnowledgeDocumentGroup[]> {
    return this.request(`document-groups?${new URLSearchParams({ knowledgeBaseId })}`, { signal })
  }

  async assignDocumentGroup(knowledgeBaseId: string, ids: string[], group: string, signal?: AbortSignal): Promise<KnowledgeEntry[]> {
    return this.request('document-groups', { method: 'POST', body: { knowledgeBaseId, ids, group }, signal })
  }

  async listDocumentIndex(request: KnowledgeDocumentIndexRequest, signal?: AbortSignal): Promise<KnowledgeDocumentIndexResult> {
    const params = new URLSearchParams({ limit: String(request.limit) })
    for (const id of request.knowledgeBaseIds ?? []) params.append('knowledgeBaseId', id)
    if (request.activeKnowledgeBasesOnly) params.set('active', '1')
    if (request.query !== undefined && request.query.trim().length > 0) params.set('q', request.query.trim())
    if (request.cursor !== undefined) params.set('cursor', request.cursor)
    return this.request<KnowledgeDocumentIndexResult>(`document-index?${params}`, { signal })
  }

  async getDocument(id: string, signal?: AbortSignal): Promise<KnowledgeDocument | undefined> {
    return this.readDocument<KnowledgeDocument>(id, '', signal)
  }

  async getDocumentRevision(id: string, signal?: AbortSignal): Promise<KnowledgeDocumentRevision | undefined> {
    // Older central servers ignore the query and return the full projection.
    const value = await this.readDocument<KnowledgeDocumentRevision>(id, '?revision=1', signal)
    if (!value) return undefined
    return { id: value.id, knowledgeBaseId: value.knowledgeBaseId, contentHash: value.contentHash, updatedAt: value.updatedAt }
  }

  private async readDocument<T>(id: string, query: string, signal?: AbortSignal): Promise<T | undefined> {
    try {
      return await this.request<T>(`documents/${encodeURIComponent(id)}${query}`, { signal })
    } catch (error) {
      if (error instanceof RemoteProviderError && error.status === 404) return undefined
      throw error
    }
  }

  async listMounts(targetKind?: KnowledgeMountTargetKind, targetId?: string, signal?: AbortSignal): Promise<KnowledgeMount[]> {
    const params = new URLSearchParams()
    if (targetKind !== undefined) params.set('targetKind', targetKind)
    if (targetId !== undefined) params.set('targetId', targetId)
    return this.request<KnowledgeMount[]>(`mounts?${params}`, { signal })
  }

  async upsertMount(draft: KnowledgeMountDraft, signal?: AbortSignal): Promise<KnowledgeMount> {
    return this.request<KnowledgeMount>('mounts', { method: 'POST', body: { draft }, signal })
  }

  async applyMountBatch(batch: KnowledgeMountBatch, signal?: AbortSignal): Promise<KnowledgeMountBatchResult> {
    return this.request<KnowledgeMountBatchResult>('mounts/bulk', { method: 'POST', body: batch, signal })
  }

  async deleteMount(id: string, signal?: AbortSignal): Promise<void> {
    await this.request<unknown>(`mounts/${encodeURIComponent(id)}`, { method: 'DELETE', signal })
  }

  async resolveMounts(sessionId: string, projectId?: string, signal?: AbortSignal): Promise<ResolvedKnowledgeMount[]> {
    const params = new URLSearchParams({ sessionId })
    if (projectId !== undefined) params.set('projectId', projectId)
    return this.request<ResolvedKnowledgeMount[]>(`mounts/resolve?${params}`, { signal })
  }

  async search(request: SearchRequest, signal?: AbortSignal): Promise<SearchHit[]> {
    const params = new URLSearchParams({ q: request.text, limit: String(request.limit) })
    if (request.includePassage) params.set('includePassage', '1')
    if (request.projectId !== undefined) params.set('projectId', request.projectId)
    for (const id of request.knowledgeBaseIds ?? []) params.append('knowledgeBaseId', id)
    for (const tag of request.includeTags ?? []) params.append('includeTag', tag)
    for (const tag of request.excludeTags ?? []) params.append('excludeTag', tag)
    for (const type of request.types ?? []) params.append('type', type)
    const path = `search?${params}`
    if (Buffer.byteLength(new URL(path, this.baseUrl).href) <= MAX_SEARCH_URL_BYTES) {
      return this.request<SearchHit[]>(path, { signal })
    }
    try {
      return await this.request<SearchHit[]>('search', { method: 'POST', body: request, signal })
    } catch (error) {
      // Old servers expose GET only. Never retry auth, validation, network or
      // server failures, and never remove the caller's scope/tag filters.
      if (!(error instanceof RemoteProviderError) || ![404, 405, 501].includes(error.status)) throw error
      const query = buildSearchQuery(request.text)
      if (!query) throw new RemoteProviderError('knowledge server does not support long searches; upgrade the server or use a shorter query', error.status)
      params.set('q', query)
      const fallback = `search?${params}`
      if (Buffer.byteLength(new URL(fallback, this.baseUrl).href) > MAX_SEARCH_URL_BYTES) {
        throw new RemoteProviderError('knowledge search filters exceed the legacy URL limit; upgrade the knowledge server', error.status)
      }
      return this.request<SearchHit[]>(fallback, { signal })
    }
  }

  async stats(signal?: AbortSignal): Promise<KnowledgeStats> {
    return this.request<KnowledgeStats>('stats', { signal })
  }

  async list(request: ListRequest, signal?: AbortSignal): Promise<ListResult<KnowledgeEntry>> {
    const params = new URLSearchParams({ limit: String(request.limit) })
    if (request.status !== undefined) params.set('status', request.status)
    if (request.projectId !== undefined) params.set('projectId', request.projectId)
    if (request.knowledgeBaseId !== undefined) params.set('knowledgeBaseId', request.knowledgeBaseId)
    if (request.type !== undefined) params.set('type', request.type)
    if (request.cursor !== undefined) params.set('cursor', request.cursor)
    return this.request<ListResult<KnowledgeEntry>>(`entries?${params}`, { signal })
  }

  async get(id: string, signal?: AbortSignal): Promise<KnowledgeEntry | undefined> {
    try {
      return await this.request<KnowledgeEntry>(`entries/${encodeURIComponent(id)}`, { signal })
    } catch (error) {
      if (error instanceof RemoteProviderError && error.status === 404) return undefined
      throw error
    }
  }

  async versions(id: string, signal?: AbortSignal): Promise<KnowledgeVersion[]> {
    return this.request<KnowledgeVersion[]>(`entries/${encodeURIComponent(id)}/versions`, { signal })
  }

  async create(draft: KnowledgeDraft, signal?: AbortSignal): Promise<KnowledgeEntry> {
    return this.request<KnowledgeEntry>('entries', { method: 'POST', body: { draft }, signal })
  }

  async update(id: string, draft: KnowledgeDraft, signal?: AbortSignal, expectedVersion?: number): Promise<KnowledgeEntry> {
    return this.request<KnowledgeEntry>(`entries/${encodeURIComponent(id)}`, { method: 'PUT', body: { draft, expectedVersion }, signal })
  }

  async finalize(id: string, state: 'resolved' | 'complete', note?: string, signal?: AbortSignal): Promise<KnowledgeEntry> {
    return this.request<KnowledgeEntry>(`documents/${encodeURIComponent(id)}/finalize`, {
      method: 'POST', body: { state, ...note === undefined ? {} : { note } }, signal,
    })
  }

  async reopen(id: string, signal?: AbortSignal): Promise<KnowledgeEntry> {
    return this.request<KnowledgeEntry>(`documents/${encodeURIComponent(id)}/reopen`, { method: 'POST', signal })
  }

  async moveDocument(id: string, knowledgeBaseId: string, signal?: AbortSignal): Promise<KnowledgeEntry> {
    return this.request<KnowledgeEntry>(`documents/${encodeURIComponent(id)}/move`, {
      method: 'POST', body: { knowledgeBaseId }, signal,
    })
  }

  async archive(id: string, signal?: AbortSignal): Promise<KnowledgeEntry> {
    return this.request<KnowledgeEntry>(`entries/${encodeURIComponent(id)}/archive`, { method: 'POST', signal })
  }

  async delete(id: string, signal?: AbortSignal): Promise<void> {
    await this.request<unknown>(`entries/${encodeURIComponent(id)}`, { method: 'DELETE', signal })
  }

  async listNotes(request: NoteListRequest = {}, signal?: AbortSignal): Promise<NoteNode[]> {
    if(this.noteReplica)return this.noteReplica.list(request)
    const params = new URLSearchParams({ limit: String(request.limit ?? 200) })
    const query = request.query?.trim()
    if (query) params.set('q', query)
    else if (request.parentId !== undefined && request.parentId !== null) params.set('parentId', request.parentId)
    else if (request.parentId === null) params.set('parentId', '')
    if (request.kind !== undefined) params.set('kind', request.kind)
    if (request.recursive) params.set('recursive', '1')
    if (request.editableOnly) params.set('editableOnly', '1')
    return this.request<NoteNode[]>(`notes?${params}`, { signal })
  }

  async getNote(id: string, signal?: AbortSignal): Promise<NoteNode | undefined> {
    if(this.noteReplica)return this.noteReplica.get(id)
    try {
      return await this.request<NoteNode>(`notes/${encodeURIComponent(id)}`, { signal })
    } catch (error) {
      if (error instanceof RemoteProviderError && error.status === 404) return undefined
      throw error
    }
  }

  async readNote(id: string, signal?: AbortSignal): Promise<{ node: NoteNode; content: Uint8Array }> {
    if(this.noteReplica)return this.noteReplica.read(id)
    const node = await this.getNote(id, signal)
    if (node === undefined) throw new RemoteProviderError(`note node "${id}" was not found`, 404)
    const content = await this.requestBytes(node.editable ? `notes/${encodeURIComponent(id)}/versions/${node.version}/content` : `notes/${encodeURIComponent(id)}/content`, { signal })
    return { node, content }
  }

  async listNoteVersions(id: string, limit = 100, signal?: AbortSignal): Promise<NoteVersion[]> {
    if(this.noteReplica)return this.noteReplica.versions(id,limit)
    const params = new URLSearchParams({ limit: String(limit) })
    return this.request<NoteVersion[]>(`notes/${encodeURIComponent(id)}/versions?${params}`, { signal })
  }

  async readNoteVersion(id: string, version: number, signal?: AbortSignal): Promise<{ node: NoteNode; version: NoteVersion; content: Uint8Array }> {
    if(this.noteReplica)return this.noteReplica.readVersion(id,version)
    const [node, versions, content] = await Promise.all([
      this.getNote(id, signal),
      this.listNoteVersions(id, 200, signal),
      this.requestBytes(`notes/${encodeURIComponent(id)}/versions/${version}/content`, { signal }),
    ])
    if (node === undefined) throw new RemoteProviderError(`note node "${id}" was not found`, 404)
    const snapshot = versions.find(item => item.version === version)
    if (snapshot === undefined) throw new RemoteProviderError(`note version "${id}@${version}" was not found`, 404)
    return { node, version: snapshot, content }
  }

  async restoreNoteVersion(id: string, version: number, expectedVersion?: number, signal?: AbortSignal): Promise<NoteNode> {
    if(this.noteReplica)return this.noteReplica.restore(id,version,expectedVersion)
    return this.request<NoteNode>(`notes/${encodeURIComponent(id)}/versions/${version}/restore`, {
      method: 'POST', body: { expectedVersion }, signal,
    })
  }

  async createNoteFolder(name: string, parentId: string | null = null, signal?: AbortSignal): Promise<NoteNode> {
    if(this.noteReplica)return this.noteReplica.create('folder',name,parentId)
    return this.request<NoteNode>('notes/folders', { method: 'POST', body: { name, parentId }, signal })
  }

  async createNoteDocument(name: string, parentId: string | null = null, content = '', signal?: AbortSignal): Promise<NoteNode> {
    if(this.noteReplica)return this.noteReplica.create('document',name,parentId,Buffer.from(content))
    return this.request<NoteNode>('notes/documents', { method: 'POST', body: { name, parentId, content }, signal })
  }

  async updateNoteContent(id: string, content: Uint8Array, signal?: AbortSignal, expectedVersion?: number, source = '应用修改'): Promise<NoteNode> {
    if(this.noteReplica)return this.noteReplica.change(id,{content},expectedVersion,undefined,source)
    const query = `?origin=${encodeURIComponent(source)}${expectedVersion === undefined ? '' : `&expectedVersion=${expectedVersion}`}`
    const response = await this.requestBytes(`notes/${encodeURIComponent(id)}/content${query}`, {
      method: 'PUT', binaryBody: content, signal, accept: 'application/json',
    })
    return safeJson(new TextDecoder().decode(response)) as NoteNode
  }

  async renameNote(id: string, name: string, signal?: AbortSignal): Promise<NoteNode> {
    if(this.noteReplica)return this.noteReplica.change(id,{name})
    return this.request<NoteNode>(`notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name }, signal })
  }

  async moveNote(id: string, parentId: string | null, signal?: AbortSignal): Promise<NoteNode> {
    if(this.noteReplica)return this.noteReplica.change(id,{parentId})
    return this.request<NoteNode>(`notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { parentId }, signal })
  }

  async deleteNote(id: string, signal?: AbortSignal): Promise<void> {
    if(this.noteReplica)return this.noteReplica.delete(id)
    await this.request<unknown>(`notes/${encodeURIComponent(id)}`, { method: 'DELETE', signal })
  }

  async searchNotes(query: string, limit: number, signal?: AbortSignal): Promise<NoteNode[]> {
    if(this.noteReplica)return this.noteReplica.list({query,limit,recursive:true}).filter(n=>n.kind!=='folder')
    const params = new URLSearchParams({ q: query, limit: String(limit) })
    return this.request<NoteNode[]>(`notes?${params}`, { signal })
  }

  async listKnowledgeNoteReferences(knowledgeId: string, signal?: AbortSignal): Promise<KnowledgeNoteReference[]> {
    return this.request<KnowledgeNoteReference[]>(`entries/${encodeURIComponent(knowledgeId)}/note-references`, { signal })
  }

  async addKnowledgeNoteReference(
    knowledgeId: string,
    noteId: string,
    source: KnowledgeNoteReferenceSource,
    sourceSessionId?: string,
    signal?: AbortSignal,
  ): Promise<KnowledgeNoteReference> {
    return this.request<KnowledgeNoteReference>(`entries/${encodeURIComponent(knowledgeId)}/note-references`, {
      method: 'POST', body: { noteId, source, sourceSessionId }, signal,
    })
  }

  async deleteKnowledgeNoteReference(knowledgeId: string, noteId: string, signal?: AbortSignal): Promise<void> {
    await this.request<unknown>(`entries/${encodeURIComponent(knowledgeId)}/note-references/${encodeURIComponent(noteId)}`, {
      method: 'DELETE', signal,
    })
  }

  async propose(proposal: CandidateProposal, sourceKey?: string, signal?: AbortSignal): Promise<KnowledgeCandidate> {
    return this.request<KnowledgeCandidate>('candidates', { method: 'POST', body: { proposal, sourceKey }, signal })
  }

  async writeDirect(proposal: CandidateProposal, sourceKey?: string, signal?: AbortSignal): Promise<DirectWriteResult> {
    return this.request<DirectWriteResult>('candidates/direct', { method: 'POST', body: { proposal, sourceKey }, signal })
  }

  async listCandidates(status: 'pending' | 'approved' | 'rejected', limit: number, signal?: AbortSignal): Promise<KnowledgeCandidate[]> {
    const result: KnowledgeCandidate[] = []
    const size = Math.max(1, Math.min(limit, 100))
    let cursor = ''
    do {
      const params = new URLSearchParams({ status, limit: String(size - result.length), paged: '1' })
      if (cursor) params.set('cursor', cursor)
      const page = await this.request<ListResult<KnowledgeCandidate> | KnowledgeCandidate[]>(`candidates?${params}`, { signal })
      if (Array.isArray(page)) return page
      result.push(...page.items)
      if (!page.items.length || !page.nextCursor || page.nextCursor === cursor) break
      cursor = page.nextCursor
    } while (result.length < size)
    return result
  }

  async review(id: string, decision: ReviewDecision, signal?: AbortSignal): Promise<KnowledgeCandidate> {
    return this.request<KnowledgeCandidate>(`candidates/${encodeURIComponent(id)}/review`, { method: 'POST', body: decision, signal })
  }

  async approvePendingBatch(limit: number, excludeIds: string[] = [], signal?: AbortSignal): Promise<CandidateBatchReviewResult> {
    return this.request<CandidateBatchReviewResult>('candidates/bulk-review', {
      method: 'POST', body: { limit, excludeIds }, signal,
    })
  }

  async claimExtraction(sourceKey: string, signal?: AbortSignal): Promise<boolean> {
    const result = await this.request<{ claimed: boolean }>(`extraction-jobs/${encodeURIComponent(sourceKey)}/claim`, { method: 'POST', signal })
    return result.claimed
  }

  async completeExtraction(sourceKey: string, completion: ExtractionJobCompletion | number, signal?: AbortSignal): Promise<void> {
    const candidateCount = typeof completion === 'number' ? completion : completion.candidateCount
    await this.request<unknown>(`extraction-jobs/${encodeURIComponent(sourceKey)}/complete`, {
      method: 'POST', body: { candidateCount, ...typeof completion === 'number' ? {} : { completion } }, signal,
    })
  }

  async failExtraction(sourceKey: string, error: string, signal?: AbortSignal): Promise<void> {
    await this.request<unknown>(`extraction-jobs/${encodeURIComponent(sourceKey)}/fail`, { method: 'POST', body: { error }, signal })
  }

  async resetExtraction(sourceKey: string, signal?: AbortSignal): Promise<void> {
    await this.request<unknown>(`extraction-jobs/${encodeURIComponent(sourceKey)}/reset`, { method: 'POST', signal })
  }

  async extractionJob(sourceKey: string, signal?: AbortSignal): Promise<ExtractionJobRecord | undefined> {
    try {
      return await this.request<ExtractionJobRecord>(`extraction-jobs/${encodeURIComponent(sourceKey)}`, { signal })
    } catch (error) {
      if (error instanceof RemoteProviderError && error.status === 404) return undefined
      throw error
    }
  }

  async writebackProtocol(signal?: AbortSignal): Promise<{ idempotentDirectWrites: boolean }> {
    try { return await this.request('writeback-protocol', { signal }) }
    catch (error) {
      if (error instanceof RemoteProviderError && error.status === 404) return { idempotentDirectWrites: false }
      throw error
    }
  }

  async close(): Promise<void> {await this.releaseNoteWorkspace?.()}

  private async request<T>(
    path: string,
    options: RemoteRequestOptions = {},
  ): Promise<T> {
    return this.withResponse(path, options, async response => {
      const text = await readBoundedResponse(response, MAX_RESPONSE_BYTES)
      if (!response.ok) {
        let payload: unknown
        try { payload = text.length === 0 ? undefined : JSON.parse(text) } catch { /* Proxy errors may be HTML or plain text. */ }
        throw remoteResponseError(path, response.status, payload, text)
      }
      const payload = text.length === 0 ? undefined : safeJson(text)
      return payload as T
    })
  }

  private async requestBytes(path: string, options: RemoteRequestOptions = {}): Promise<Uint8Array> {
    return this.withResponse(path, { ...options, accept: options.accept ?? 'application/octet-stream' }, async response => {
      if (!response.ok) {
        const text = await readBoundedResponse(response, MAX_RESPONSE_BYTES)
        let payload: unknown
        try { payload = text.length === 0 ? undefined : safeJson(text) } catch { payload = undefined }
        throw remoteResponseError(path, response.status, payload, text)
      }
      return readBoundedBytes(response, MAX_NOTE_RESPONSE_BYTES)
    })
  }

  private async withResponse<T>(path: string, options: RemoteRequestOptions, consume: (response: Response) => Promise<T>): Promise<T> {
    if (options.body !== undefined && options.binaryBody !== undefined) throw new Error('remote request cannot contain both JSON and binary bodies')
    const timeout = AbortSignal.timeout(this.options.timeoutMs)
    const signal = options.signal === undefined ? timeout : AbortSignal.any([options.signal, timeout])
    let phase: 'headers' | 'body' = 'headers'
    try {
      const response = await this.fetchResponse(path, { ...options, signal })
      phase = 'body'
      return await consume(response)
    } catch (error) {
      if (error instanceof RemoteProviderError) throw error
      // Report the first abort reason and the failed phase, never the URL,
      // query, token or an arbitrary upstream error message. Do not retry writes.
      const route = path.split(/[/?]/u)[0] || 'request'
      const operation = /^[a-z-]+$/u.test(route) ? route : 'request'
      const stage = phase === 'headers' ? '等待响应头' : '接收响应内容'
      const kind = signal.aborted && signal.reason === timeout.reason ? 'timeout'
        : options.signal?.aborted ? 'cancelled' : 'network'
      const detail = kind === 'timeout'
        ? `知识库请求超时（${operation}，${this.options.timeoutMs} ms，${stage}）；请检查知识库服务和网络链路。这不表示没有搜索结果，也无法据此确认服务端是否已完成操作。`
        : kind === 'cancelled' ? `知识库请求已取消（${operation}，${stage}）。`
        : `知识库连接失败（${operation}，${stage}）；请检查服务可用性和网络链路。`
      throw new RemoteProviderError(`knowledge server request failed: ${detail}`, 0, kind, phase)
    }
  }

  private async fetchResponse(path: string, options: RemoteRequestOptions): Promise<Response> {
    return await fetch(new URL(path, this.baseUrl), {
      method: options.method ?? 'GET',
      headers: {
        accept: options.accept ?? 'application/json',
        authorization: `Bearer ${this.options.token}`,
        ...options.body === undefined ? {} : { 'content-type': 'application/json' },
        ...options.binaryBody === undefined ? {} : { 'content-type': 'application/octet-stream' },
      },
      ...options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : options.binaryBody !== undefined ? { body: Buffer.from(options.binaryBody) } : {},
      signal: options.signal ?? null,
    })
  }
}

async function readBoundedBytes(response: Response, maximumBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (Number.isFinite(declared) && declared > maximumBytes) {
    await response.body?.cancel().catch(() => {})
    throw new RemoteProviderError('knowledge server response is too large', 502)
  }
  if (response.body === null) return new Uint8Array()
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > maximumBytes) {
        await reader.cancel().catch(() => {})
        throw new RemoteProviderError('knowledge server response is too large', 502)
      }
      chunks.push(chunk.value)
    }
  } finally {
    reader.releaseLock()
  }
  const result = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.byteLength
  }
  return result
}

async function readBoundedResponse(response: Response, maximumBytes: number): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (Number.isFinite(declared) && declared > maximumBytes) {
    await response.body?.cancel().catch(() => {})
    throw new RemoteProviderError('knowledge server response is too large', 502)
  }
  if (response.body === null) return ''
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > maximumBytes) {
        await reader.cancel().catch(() => {})
        throw new RemoteProviderError('knowledge server response is too large', 502)
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    return text + decoder.decode()
  } finally {
    reader.releaseLock()
  }
}

export class RemoteProviderError extends Error {
  constructor(message: string, readonly status: number, readonly kind?: 'timeout' | 'cancelled' | 'network', readonly phase?: 'headers' | 'body', readonly code?: string) {
    super(message)
    this.name = 'RemoteProviderError'
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new RemoteProviderError('knowledge server returned invalid JSON', 502)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function remoteErrorDetail(payload: unknown, text: string): string | undefined {
  if (isRecord(payload)) {
    if (typeof payload.error === 'string') return payload.error
    if (isRecord(payload.error) && typeof payload.error.message === 'string') return payload.error.message
    if (typeof payload.message === 'string') return payload.message
  }
  const compact = text.replace(/\s+/g, ' ').trim()
  return compact.length === 0 ? undefined : compact.slice(0, 500)
}

function remoteResponseError(path: string, status: number, payload: unknown, text: string): RemoteProviderError {
  // Query strings can contain complete conversations, paths or share tokens.
  // Search intermediaries may also echo the URL in their error body.
  const endpoint = path.split('?')[0] ?? path
  if (endpoint === 'candidates/direct' || endpoint === 'candidates') {
    const operation = endpoint === 'candidates/direct' ? '直接回写' : '提交审核'
    const code = isRecord(payload) && typeof payload.code === 'string' && /^[A-Z0-9_]{1,64}$/u.test(payload.code) ? payload.code : undefined
    const reason = isRecord(payload) && typeof payload.error === 'string' ? payload.error.trim().slice(0, 500) : ''
    if (endpoint === 'candidates/direct' && reason === 'internal knowledge API error') {
      return new RemoteProviderError(`${LEGACY_DIRECT_HINT}（HTTP ${status}）`, status)
    }
    const hint = reason && reason !== 'internal knowledge API error' ? reason
      : status === 413 ? '请求体过大，请缩小本次写入内容或检查代理的上传限制。'
      : status === 401 || status === 403 ? '请检查知识库连接和令牌的写入权限。'
      : status >= 500 ? '服务端未返回具体原因，请按失败时间查看知识库服务日志。'
      : '请检查知识库连接和待写入的内容。'
    return new RemoteProviderError(`知识库${operation}失败（HTTP ${status}）\n${hint}`, status, undefined, undefined, code)
  }
  const detail = endpoint === 'search' ? undefined : remoteErrorDetail(payload, text)
  const hint = endpoint === 'search' && [400, 414, 431].includes(status)
    ? '; search request rejected (check query size and server/proxy limits)'
    : ''
  const message = detail === undefined
    ? `knowledge server returned HTTP ${status} for ${endpoint}${hint}`
    : `knowledge server rejected ${endpoint}: ${detail}`
  return new RemoteProviderError(message, status)
}
