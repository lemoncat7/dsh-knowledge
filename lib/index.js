import { createWikiModel } from './wiki/model.js';
import { createWikiDistiller } from './wiki/distill.js';
import { runWikiChangeCheck, startWikiChangeWatch } from './wiki/change-watch.js';
import { normalizeWritebackFrequency } from './service-settings.js';
import { NoteVault } from './notes/vault.js';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { apply as registerWorklog } from './worklog-runtime.js';
import { assertKnowledgeBrowserRequest, LOCAL_MANAGEMENT_API_PREFIX, registerKnowledgeApi } from './api.js';
import { registerKnowledgeActivityControl } from './activity-control.js';
import { registerWritebackControl } from './writeback/control.js';
import { registerWritebackLive } from './writeback/live-control.js';
import { registerMountSelectionControl } from './mount-selection.js';
import { connectionSettingsBase, createConnectionProvider, loadStoredConnection, sameConnection, storeConnection, validateConnectionSettings, } from './connection.js';
import { Config as ConfigSchema, resolveConfig } from './config.js';
import { registerKnowledgeControl } from './control.js';
import { ExtractionCoordinator } from './extraction.js';
import { LocalKnowledgeProvider } from './local-provider.js';
import { registerRemoteManagementProxy } from './management-proxy.js';
import { KnowledgeProviderRouter } from './provider-router.js';
import { registerKnowledgeCatalog, registerKnowledgeRecall } from './recall.js';
import { KnowledgeHandleCodec } from './retrieval.js';
import { KnowledgeNoteHandleCodec } from './note-reference-handle.js';
import { RemoteProviderError } from './remote-provider.js';
import { loadServiceSettings, serviceSettingsPath, storeServiceSettings } from './service-settings.js';
import { registerKnowledgeTools } from './tools.js';
import { createKnowledgeTrackingService, KNOWLEDGE_TRACKING_SERVICE } from './tracking.js';
import { createKnowledgeMountManagement, KNOWLEDGE_MOUNT_MANAGEMENT_SERVICE } from './mount-management.js';
import { createNoteRecording } from './note-recording.js';
import { registerKnowledgeWeb } from './web.js';
import { WritebackQueue, WritebackDeferred } from './writeback/queue.js';
export const Config = ConfigSchema;
export * from './domain.js';
export * from './provider.js';
export * from './notes/domain.js';
export { LocalKnowledgeProvider } from './local-provider.js';
export { RemoteKnowledgeProvider, RemoteProviderError } from './remote-provider.js';
/** Human-readable Cordis plugin name. */
export const name = 'dsh-knowledge';
/** Extraction and native retrieval tools require the corresponding DSH host services. */
export const inject = ['llm', 'tools'];
/** Mount storage, hybrid retrieval, extraction, and the optional authenticated HTTP API. */
export function apply(ctx, config) {
    const runtime = ctx;
    const resolved = resolveConfig(config);
    const trustedShareOrigins = [...resolved.trustedShareOrigins];
    const trust = runtime.get('remoteSettingsTrust');
    if (trust !== undefined) {
        const sync = () => {
            const merged = new Set([...resolved.trustedShareOrigins, ...(trust.origins ?? [])]);
            trustedShareOrigins.splice(0, trustedShareOrigins.length, ...merged);
        };
        sync();
        if (typeof trust.subscribe === 'function')
            runtime.effect(() => trust.subscribe(sync), 'dsh-knowledge: trusted share origin synchronization');
    }
    // rc.2 projects settings from Loader entries; no synthetic namespace is needed.
    // Keep the native generated form hidden because the plugin owns its connection UI.
    runtime.inject?.(['settings'], settingsRuntime => {
        settingsRuntime.effect(() => settingsRuntime.settings.configure({ auto: false }, ctx.fiber));
    });
    const persistedServicePath = serviceSettingsPath(resolved.connectionPath);
    let publicApiEnabled = resolved.exposeApi;
    let clientSettings = { publicApiEnabled };
    try {
        const storedService = loadServiceSettings(persistedServicePath);
        if (storedService !== undefined) {
            clientSettings = storedService;
            publicApiEnabled = storedService.publicApiEnabled;
        }
    }
    catch (error) {
        runtime.logger.warn(`dsh-knowledge: ignored invalid service settings: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (resolved.backend === 'remote') {
        publicApiEnabled = false;
        clientSettings = { ...clientSettings, publicApiEnabled: false };
    }
    const baseConnection = connectionSettingsBase(resolved);
    let initialConnection = baseConnection;
    try {
        const stored = loadStoredConnection(resolved.connectionPath);
        if (stored !== undefined) {
            validateConnectionSettings(stored, publicApiEnabled, resolved.databasePath !== undefined && resolved.databasePath.trim().length > 0);
            initialConnection = stored;
        }
    }
    catch (error) {
        runtime.logger.warn(`dsh-knowledge: ignored invalid stored connection: ${error instanceof Error ? error.message : String(error)}`);
    }
    const managementProvider = resolved.databasePath === undefined || resolved.databasePath.trim().length === 0
        ? undefined
        : new LocalKnowledgeProvider(resolved.databasePath);
    const localNoteVault = managementProvider && resolved.databasePath && resolved.databasePath !== ':memory:' ? new NoteVault(resolved.databasePath + '.note-workspaces/local/vault', {
        all: () => managementProvider.notes.syncManifest().nodes,
        read: id => managementProvider.readNote(id),
        readVersion: (id, version) => managementProvider.readNoteVersion(id, version),
        relocate: (id, name, parent, expected) => managementProvider.notes.relocate(id, name, parent, expected),
        update: (id, bytes, version) => managementProvider.updateNoteContent(id, bytes, undefined, version, '外部文件修改'),
        create: (kind, name, parentId, bytes) => kind === 'folder' ? managementProvider.createNoteFolder(name, parentId) : managementProvider.createNoteDocument(name, parentId, Buffer.from(bytes).toString('utf8')),
    }, resolved.databasePath + '.note-workspaces/local/vault-index.json') : undefined;
    const connectionProvider = (settings) => {
        if (settings.backend === 'local' && managementProvider !== undefined) {
            return { provider: managementProvider, owned: false };
        }
        return { provider: createConnectionProvider(resolved, settings, publicApiEnabled), owned: true };
    };
    const initial = connectionProvider(initialConnection);
    const providerRouter = new KnowledgeProviderRouter(initial.provider, { owned: initial.owned });
    const provider = providerRouter.provider;
    let activeConnection = initialConnection;
    let connectionChanging = false;
    if (managementProvider) {
        managementProvider.wiki.host = {
            defaultModel: () => {
                const selector = runtime.get('agentDefaultModel');
                try {
                    return selector?.currentSelection();
                }
                catch {
                    return undefined;
                }
            },
            models: async () => {
                const llm = runtime.get('llm');
                if (!llm)
                    return [];
                const providers = llm.listProviders();
                return Promise.all(providers.map(async (provider) => ({
                    provider: provider.id, name: provider.name,
                    models: await llm.listModels(provider.id).then(list => list.map(model => ({ id: model.id, name: model.name }))).catch(() => []),
                })));
            },
        };
        managementProvider.wiki.ingest.authorize = () => {
            if (connectionChanging || activeConnection.backend !== 'local')
                throw new Error('WIKI_CONNECTION_CHANGED');
        };
        managementProvider.wiki.ingest.modelFor = settings => createWikiModel(runtime, () => {
            if (connectionChanging || activeConnection.backend !== 'local')
                throw new Error('WIKI_CONNECTION_CHANGED');
            return { provider: settings.provider, model: settings.model };
        }, resolved.wikiModelMaxTokens);
        managementProvider.wiki.ingest.distill = (kbId, item, settings, operationId, signal) => {
            const model = managementProvider.wiki.ingest.modelFor(settings);
            return createWikiDistiller(managementProvider.wiki, model, { chunkMaxTokens: resolved.wikiModelMaxTokens, composeMaxTokens: resolved.wikiDistillMaxTokens })(kbId, item, settings, operationId, signal);
        };
    }
    // Read-only material change detection for connected local Wiki bases. Failures are logged, never thrown.
    if (managementProvider !== undefined && resolved.wikiChangeCheckMinutes > 0) {
        const wiki = managementProvider.wiki;
        runtime.effect(() => startWikiChangeWatch(async () => {
            if (connectionChanging || activeConnection.backend !== 'local')
                return;
            await runWikiChangeCheck(wiki, runtime.logger);
        }, resolved.wikiChangeCheckMinutes * 60_000), 'dsh-knowledge.wiki-change-watch');
    }
    let journalRuntime;
    ctx.inject?.(['connection'], journal => {
        const connection = journal.get('connection');
        if (typeof connection?.requestRejection !== 'function')
            return;
        const base = resolved.databasePath || resolved.connectionPath;
        if (!base)
            return;
        const legacy = join(dirname(dirname(base)), 'worklog', 'worklog.sqlite');
        const databasePath = base === ':memory:' ? ':memory:' : existsSync(legacy) ? legacy : `${base}.worklog.sqlite`;
        journalRuntime = registerWorklog(journal, { databasePath, current: () => ({ ...activeConnection, paused: connectionChanging }), onDispose: () => { journalRuntime = undefined; } });
    });
    const journalDispatch = (method, path, data, query) => {
        if (!journalRuntime)
            throw connectionError(503, '中央日报服务尚未就绪');
        return journalRuntime.dispatch(method, path, data, query);
    };
    const coordinator = new ExtractionCoordinator(runtime, provider, resolved, () => (clientSettings.writebackProvider && clientSettings.writebackModel
        ? { provider: clientSettings.writebackProvider, model: clientSettings.writebackModel }
        : undefined));
    const writebackStatuses = new Map();
    const writebackSources = new Map();
    const destination = () => activeConnection.backend === 'local' ? `local:${resolved.databasePath}` : `remote:${activeConnection.remoteUrl}`;
    const writebackQueue = resolved.extractionEnabled ? new WritebackQueue(resolved.writebackQueuePath, async (work, checkpoint, signal) => {
        if (connectionChanging)
            throw new WritebackDeferred('知识库连接正在切换，等待稳定后回写');
        if (work.destination !== destination())
            throw new Error('知识库连接已切换，旧回写仍绑定原目标；请恢复原连接后重试');
        const existing = await provider.extractionJob(work.snapshot.sourceKey, signal);
        if (existing?.status === 'completed')
            return statusFromExtractionJob(existing, false);
        if (existing?.status === 'failed' && existing.attempts >= 3)
            await provider.resetExtraction(work.snapshot.sourceKey, signal);
        const result = await coordinator.runSnapshot(work.snapshot, signal, checkpoint);
        if (result.status !== 'duplicate')
            return statusFromExtractionResult(result);
        const job = await provider.extractionJob(work.snapshot.sourceKey, signal);
        if (job?.status === 'completed')
            return statusFromExtractionJob(job, false);
        if (job?.status === 'running')
            throw new WritebackDeferred('上一次远端回写租约尚未释放，等待恢复');
        throw new Error(job?.lastError ?? '未能确认远端回写状态，请重试');
    }, message => runtime.logger.warn(message), () => ({ everyTurns: clientSettings.extractionEveryTurns ?? 1, idleSeconds: clientSettings.extractionIdleSeconds ?? 180, maxChars: resolved.extractionMaxInputChars })) : undefined;
    const handleCodec = new KnowledgeHandleCodec(randomBytes(32), () => createHash('sha256').update(destination()).digest('hex'));
    const noteHandleCodec = new KnowledgeNoteHandleCodec(randomBytes(32));
    const managementEmbedToken = randomBytes(32).toString('base64url');
    registerKnowledgeRecall(runtime, provider, resolved, handleCodec);
    registerKnowledgeCatalog(runtime, provider, resolved);
    registerKnowledgeTools(runtime, provider, handleCodec, noteHandleCodec, (path, query, signal) => {
        if (!journalRuntime)
            throw connectionError(503, '工作日报读取服务尚未就绪');
        return journalRuntime.read(path, query, signal);
    }, (method, path, data, query, signal) => {
        if (!journalRuntime)
            throw connectionError(503, '工作日历服务尚未就绪');
        return journalRuntime.calendar(method, path, data, query, signal);
    });
    runtime.provide?.(KNOWLEDGE_TRACKING_SERVICE, createKnowledgeTrackingService(provider));
    runtime.provide?.(KNOWLEDGE_MOUNT_MANAGEMENT_SERVICE, createKnowledgeMountManagement(provider, () => providerRouter.revision));
    runtime.provide?.('dshKnowledgeNoteRecording', createNoteRecording(provider));
    let refreshManagementApi = () => { };
    let switching = Promise.resolve();
    const updateConnection = (input) => {
        const pending = switching.then(async () => {
            const next = {
                backend: input.backend,
                remoteTimeoutMs: input.remoteTimeoutMs,
                ...input.remoteUrl !== undefined ? { remoteUrl: input.remoteUrl } : activeConnection.remoteUrl !== undefined ? { remoteUrl: activeConnection.remoteUrl } : {},
                ...input.remoteToken !== undefined ? { remoteToken: input.remoteToken } : activeConnection.remoteToken !== undefined ? { remoteToken: activeConnection.remoteToken } : {},
            };
            validateConnectionSettings(next, publicApiEnabled, resolved.databasePath !== undefined && resolved.databasePath.trim().length > 0);
            if (sameConnection(next, activeConnection))
                return activeConnection;
            if (writebackQueue?.isRunning)
                throw connectionError(409, '回写正在执行，请完成后再切换知识库连接');
            if (journalRuntime?.isRunning())
                throw connectionError(409, '日报正在整理，请完成或取消后再切换知识库连接');
            if (resolved.connectionPath === undefined)
                throw connectionError(409, '当前插件没有配置持久化路径，无法保存连接。');
            const candidate = connectionProvider(next);
            connectionChanging = true;
            let persisted = false;
            let installed = false;
            let managementRouteChanged = false;
            const previous = activeConnection;
            const restoreManagementApi = () => {
                activeConnection = previous;
                try {
                    refreshManagementApi();
                }
                catch (rollbackError) {
                    runtime.logger.error(`dsh-knowledge: failed to restore management API route: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`);
                }
            };
            try {
                if (next.backend === 'remote')
                    await candidate.provider.stats();
                await storeConnection(resolved.connectionPath, next);
                persisted = true;
                activeConnection = next;
                try {
                    refreshManagementApi();
                    managementRouteChanged = true;
                }
                catch (error) {
                    restoreManagementApi();
                    throw error;
                }
                await providerRouter.replace(candidate.provider, { owned: candidate.owned });
                handleCodec.clear();
                installed = true;
                runtime.logger.info(`dsh-knowledge: verified and switched to ${next.backend} provider`);
                return activeConnection;
            }
            catch (error) {
                if (installed)
                    return next;
                if (candidate.owned)
                    await candidate.provider.close().catch(() => { });
                activeConnection = previous;
                if (managementRouteChanged)
                    restoreManagementApi();
                if (persisted) {
                    await storeConnection(resolved.connectionPath, previous).catch(rollbackError => {
                        runtime.logger.error(`dsh-knowledge: failed to restore connection settings: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`);
                    });
                }
                throw error;
            }
            finally {
                connectionChanging = false;
            }
        });
        const operation = pending.catch(error => {
            runtime.logger.warn(`dsh-knowledge: connection switch rejected: ${error instanceof Error ? error.message : String(error)}`);
            throw publicConnectionError(error);
        });
        switching = operation.catch(() => { });
        return operation;
    };
    const registerHttpSurfaces = (httpRuntime) => {
        const disposeActivityControl = registerKnowledgeActivityControl(httpRuntime, provider, {
            codec: noteHandleCodec,
            wiki: { codec: handleCodec, isWiki: id => activeConnection.backend === 'local' && !!managementProvider?.wiki.has(id), projectFor: async (sessionId) => {
                    const agents = runtime.get('agents');
                    const agent = agents?.get(sessionId);
                    if (!agent)
                        throw connectionError(403, '会话未激活，请重新打开会话');
                    return agent.session.header.cwd;
                } },
            sourceKey: () => createHash('sha256').update(destination()).digest('hex'),
        });
        httpRuntime.effect(() => disposeActivityControl, 'dsh-knowledge.activity-control');
        let disposePublicApi;
        const publicApiView = () => ({
            publicApiEnabled,
            publicApiPrefix: resolved.apiPrefix,
            extractionEveryTurns: clientSettings.extractionEveryTurns ?? 1,
            extractionIdleSeconds: clientSettings.extractionIdleSeconds ?? 180,
            ...clientSettings.writebackProvider && clientSettings.writebackModel
                ? { writebackProvider: clientSettings.writebackProvider, writebackModel: clientSettings.writebackModel }
                : {},
        });
        const applyPublicApiRoute = (enabled) => {
            disposePublicApi?.();
            disposePublicApi = undefined;
            if (enabled) {
                if (managementProvider === undefined)
                    throw connectionError(409, '当前 DSH 没有可供远程访问的本地知识库。');
                disposePublicApi = registerKnowledgeApi(httpRuntime, managementProvider, resolved.apiPrefix, {
                    worklog: journalDispatch,
                    shareRequestPolicy: () => ({ trustedPrivateOrigins: trustedShareOrigins }),
                });
            }
        };
        const updateClientSettings = async (patch) => {
            const enabled = patch.publicApiEnabled ?? publicApiEnabled;
            if (enabled && activeConnection.backend !== 'local')
                throw connectionError(409, '请先把知识库来源切换为本地，再开启远程 API。');
            if (persistedServicePath === undefined)
                throw connectionError(409, '当前插件没有配置持久化路径，无法保存远程 API 状态。');
            const clearRoute = patch.writebackProvider === null || patch.writebackModel === null;
            const provider = typeof patch.writebackProvider === 'string' ? patch.writebackProvider.trim() : clientSettings.writebackProvider;
            const model = typeof patch.writebackModel === 'string' ? patch.writebackModel.trim() : clientSettings.writebackModel;
            if (!clearRoute && ((provider === undefined) !== (model === undefined)))
                throw connectionError(400, '本机回写模型需要同时选择提供方和模型。');
            if (!clearRoute && provider && model) {
                try {
                    await runtime.llm.resolveModelInfo(provider, model);
                }
                catch (error) {
                    throw connectionError(400, `当前客户端无法使用 ${provider} / ${model}：${error instanceof Error ? error.message : String(error)}`);
                }
            }
            const previous = clientSettings;
            const next = {
                publicApiEnabled: enabled,
                ...normalizeWritebackFrequency({ ...clientSettings, ...patch }),
                ...!clearRoute && provider && model ? { writebackProvider: provider, writebackModel: model } : {},
            };
            if (enabled !== publicApiEnabled)
                applyPublicApiRoute(enabled);
            publicApiEnabled = enabled;
            clientSettings = next;
            try {
                await storeServiceSettings(persistedServicePath, next);
            }
            catch (error) {
                clientSettings = previous;
                if (publicApiEnabled !== previous.publicApiEnabled)
                    applyPublicApiRoute(previous.publicApiEnabled);
                publicApiEnabled = previous.publicApiEnabled;
                throw error;
            }
            return publicApiView();
        };
        if (resolved.exposeApi && managementProvider !== undefined && resolved.apiToken !== undefined) {
            managementProvider.ensureBootstrapToken(resolved.apiToken);
        }
        let disposeManagementApi;
        const applyManagementApiRoute = () => {
            disposeManagementApi?.();
            disposeManagementApi = undefined;
            if (!resolved.exposeWeb)
                return;
            if (activeConnection.backend === 'remote') {
                disposeManagementApi = registerRemoteManagementProxy(httpRuntime, LOCAL_MANAGEMENT_API_PREFIX, () => activeConnection, {
                    current: publicApiView,
                    update: updateClientSettings,
                }, () => ({ replica: provider.noteReplica, vault: provider.noteVault }));
            }
            else if (managementProvider !== undefined) {
                disposeManagementApi = registerKnowledgeApi(httpRuntime, managementProvider, LOCAL_MANAGEMENT_API_PREFIX, {
                    authMode: 'same-origin',
                    ...(localNoteVault ? { noteWorkspace: { vault: localNoteVault } } : {}),
                    service: { current: publicApiView, update: updateClientSettings },
                    shareRequestPolicy: () => ({ trustedPrivateOrigins: trustedShareOrigins }),
                });
            }
        };
        refreshManagementApi = applyManagementApiRoute;
        applyManagementApiRoute();
        httpRuntime.effect(() => () => { disposeManagementApi?.(); }, 'dsh-knowledge.management-api');
        if (resolved.exposeWeb) {
            const disposeWeb = registerKnowledgeWeb(httpRuntime, resolved.webPath, LOCAL_MANAGEMENT_API_PREFIX, 'same-origin', managementEmbedToken);
            httpRuntime.effect(() => disposeWeb, 'dsh-knowledge.web');
        }
        applyPublicApiRoute(publicApiEnabled);
        httpRuntime.effect(() => () => { disposePublicApi?.(); }, 'dsh-knowledge.public-api');
        const disposeControl = registerKnowledgeControl(httpRuntime, {
            current: () => activeConnection,
            canSwitchRemote: () => !publicApiEnabled,
            writable: resolved.connectionPath !== undefined,
            managementAvailable: () => resolved.exposeWeb && (activeConnection.backend === 'remote' || managementProvider !== undefined),
            ...resolved.exposeWeb
                ? { managementPath: `${resolved.webPath}?embed=${encodeURIComponent(managementEmbedToken)}` }
                : {},
            update: updateConnection,
        });
        httpRuntime.effect(() => disposeControl, 'dsh-knowledge.connection-control');
        const disposeWritebackControl = registerWritebackControl(httpRuntime, writebackQueue);
        const disposeWritebackLive = registerWritebackLive(httpRuntime, writebackQueue);
        if (disposeWritebackLive)
            httpRuntime.effect(() => disposeWritebackLive, 'dsh-knowledge.writeback-live');
        if (disposeWritebackControl)
            httpRuntime.effect(() => disposeWritebackControl, 'dsh-knowledge.writeback-control');
        const disposeWritebackStatus = httpRuntime.webServer?.register({
            kind: 'exact',
            path: '/knowledge-control/v1/writeback-status',
            async handler(req, res) {
                try {
                    if (req.method !== 'GET' && req.method !== 'POST') {
                        res.writeHead(405, { allow: 'GET, POST' }).end();
                        return;
                    }
                    assertKnowledgeBrowserRequest(req, 'conversation-web');
                    const url = new URL(req.url ?? '/', 'http://localhost');
                    const sessionId = url.searchParams.get('sessionId')?.trim();
                    const turn = Number(url.searchParams.get('turn'));
                    if (!sessionId || !Number.isInteger(turn) || turn < 0)
                        throw connectionError(400, 'sessionId and a non-negative integer turn are required');
                    const key = `${sessionId}:${turn}`;
                    let state = writebackQueue?.status(key) ?? writebackStatuses.get(key);
                    if (state === undefined) {
                        // Transport failure is not authoritative absence. Return an error so
                        // clients retain their last known state with a disconnected warning.
                        const job = await provider.extractionJob(key);
                        state = job === undefined ? undefined : statusFromExtractionJob(job, false);
                        if (state && job?.status !== 'completed') {
                            state = { ...state, summary: `${state.summary}（历史服务端记录；本客户端无恢复快照，请到发起回写的客户端核对）` };
                        }
                    }
                    if (req.method === 'POST') {
                        if (!writebackQueue)
                            throw connectionError(409, '知识库回写已停用');
                        const source = writebackSources.get(key);
                        state = source ? writebackQueue.enqueue(source) : writebackQueue.status(key)?.buffered ? writebackQueue.flush(key) : writebackQueue.retry(key);
                        writebackSources.delete(key);
                        writebackStatuses.delete(key);
                    }
                    // An absent record is a successful status lookup, not a missing route.
                    res.writeHead(200, {
                        'content-type': 'application/json; charset=utf-8',
                        'cache-control': 'no-store',
                    }).end(JSON.stringify(state === undefined ? { status: 'missing' } : state));
                }
                catch (error) {
                    sendControlError(res, error);
                }
            },
        });
        if (disposeWritebackStatus !== undefined)
            httpRuntime.effect(() => disposeWritebackStatus, 'dsh-knowledge.writeback-status');
        const disposeModelCatalog = httpRuntime.webServer?.register({
            kind: 'exact', path: '/knowledge-control/v1/models',
            async handler(req, res) {
                try {
                    if (req.method !== 'GET') {
                        res.writeHead(405, { allow: 'GET' }).end();
                        return;
                    }
                    assertKnowledgeBrowserRequest(req, 'management-web');
                    const providers = await Promise.all(runtime.llm.listProviders().map(async (provider) => ({
                        ...provider, models: await runtime.llm.listModels(provider.id).catch(() => []),
                    })));
                    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify({ providers }));
                }
                catch (error) {
                    sendControlError(res, error);
                }
            },
        });
        if (disposeModelCatalog !== undefined)
            httpRuntime.effect(() => disposeModelCatalog, 'dsh-knowledge.model-catalog');
        const disposeMountSelection = managementProvider === undefined
            ? undefined
            : registerMountSelectionControl(httpRuntime, managementProvider, {
                available: () => !connectionChanging && activeConnection.backend === 'local',
            });
        if (disposeMountSelection !== undefined)
            httpRuntime.effect(() => disposeMountSelection, 'dsh-knowledge.mount-selection');
    };
    if (runtime.inject !== undefined) {
        runtime.inject(['webServer'], registerHttpSurfaces);
    }
    else if (runtime.webServer !== undefined) {
        registerHttpSurfaces(runtime);
    }
    else {
        runtime.logger.warn('dsh-knowledge: webServer is unavailable; management and connection settings are disabled');
    }
    if (resolved.extractionEnabled) {
        runtime.on('agent/turn-stopping', async ({ agent, turn }) => {
            const key = `${agent.session.id}:${turn}`;
            let work;
            try {
                // No selected library means no automatic extraction work: nothing is queued,
                // nothing is written, and the conversation shows no fault-like notice.
                const writable = (await provider.resolveMounts(agent.session.id, agent.session.header.cwd))
                    .some(mount => mount.writeMode !== 'none');
                if (!writable) {
                    writebackStatuses.delete(key);
                    writebackSources.delete(key);
                    return;
                }
                const snapshot = coordinator.capture(agent.session, turn);
                if (snapshot)
                    work = { snapshot, destination: destination() };
                if (work)
                    writebackQueue.enqueue(work);
                else
                    writebackQueue.completeEmpty(key, agent.session.id);
                writebackStatuses.delete(key);
                writebackSources.delete(key);
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                // Disk/queue failures are explicit; never pretend an unsaved job succeeded.
                rememberWritebackStatus(writebackStatuses, writebackSources, key, {
                    status: 'failed', summary: '知识库回写 · 未能可靠入队', error: message, retryable: work !== undefined,
                });
                if (work)
                    writebackSources.set(key, work);
                runtime.logger.warn(`dsh-knowledge: writeback enqueue failed: ${message}`);
            }
        });
        writebackQueue?.start();
    }
    runtime.effect(() => async () => {
        await writebackQueue?.close();
        await coordinator.close();
        await providerRouter.close();
        await localNoteVault?.close();
        await managementProvider?.close();
    }, 'dsh-knowledge.close');
    runtime.logger.info(`dsh-knowledge: ${provider.mode} provider ready`);
}
function statusFromExtractionResult(result) {
    if (result.status === 'unmounted')
        return { status: 'completed', summary: '知识库回写 · 未选择知识库', retryable: false };
    if (result.status === 'skipped')
        return { status: 'completed', summary: '知识库回写 · 当前回答无可提取内容', retryable: false };
    if (result.status === 'duplicate')
        return { status: 'completed', summary: '知识库回写 · 已处理', retryable: false };
    if (result.candidateCount === 0)
        return { status: 'completed', summary: '知识库回写 · 无需收录', retryable: false };
    return {
        status: 'completed',
        summary: summarizeWritebackCounts(result.bases),
        retryable: false,
        destinations: result.destinations,
    };
}
function statusFromExtractionJob(job, retryable) {
    if (job.status === 'running')
        return { status: 'running', summary: '知识库回写 · 正在处理', retryable: false };
    if (job.status === 'failed')
        return {
            status: 'failed', summary: '知识库回写 · 失败', error: job.lastError ?? '知识库回写失败', retryable,
        };
    const completion = job.completion;
    if (completion === undefined)
        return {
            status: 'completed', summary: job.candidateCount > 0 ? `知识库回写 · 已处理 ${job.candidateCount} 项` : '知识库回写 · 无需收录', retryable: false,
        };
    if (completion.outcome === 'unmounted')
        return { status: 'completed', summary: '知识库回写 · 未选择知识库', retryable: false };
    if (completion.outcome === 'skipped')
        return { status: 'completed', summary: '知识库回写 · 当前回答无可提取内容', retryable: false };
    if (completion.candidateCount === 0)
        return { status: 'completed', summary: '知识库回写 · 无需收录', retryable: false };
    const grouped = new Map();
    for (const destination of completion.destinations) {
        const current = grouped.get(destination.knowledgeBaseId) ?? {
            name: destination.knowledgeBaseName, directCount: 0, auditCount: 0,
        };
        if (destination.disposition === 'written')
            current.directCount += 1;
        else
            current.auditCount += 1;
        grouped.set(destination.knowledgeBaseId, current);
    }
    return {
        status: 'completed',
        summary: grouped.size === 0
            ? `知识库回写 · 已处理 ${completion.candidateCount} 项`
            : summarizeWritebackCounts([...grouped.values()]),
        retryable: false,
        destinations: completion.destinations,
    };
}
function summarizeWritebackCounts(bases) {
    return `知识库回写 · ${bases.map(base => {
        const parts = [base.directCount > 0 ? `直写 ${base.directCount}` : '', base.auditCount > 0 ? `待审 ${base.auditCount}` : ''].filter(Boolean);
        return `${base.name}：${parts.join('、')}`;
    }).join('；')}`;
}
function rememberWritebackStatus(statuses, sources, key, state) {
    statuses.set(key, state);
    while (statuses.size > 1000) {
        const oldest = statuses.keys().next().value;
        if (oldest === undefined)
            break;
        statuses.delete(oldest);
        sources.delete(oldest);
    }
}
function publicConnectionError(error) {
    if (error instanceof RemoteProviderError) {
        if (error.status === 401)
            return connectionError(400, '客户端令牌无效或已被撤销。');
        if (error.status === 403)
            return connectionError(400, '客户端令牌没有读取该知识库的权限。');
        if (error.status === 404)
            return connectionError(400, '服务器地址不是有效的知识库 API 地址。');
        if (error.status === 0)
            return connectionError(400, '无法连接远程知识库，请检查地址、网络和证书。');
        return connectionError(400, `远程知识库验证失败（HTTP ${error.status}）。`);
    }
    if (error instanceof Error && typeof error.status === 'number')
        return error;
    if (error instanceof Error) {
        if (/server URL and client token|24 characters/i.test(error.message))
            return connectionError(400, '首次连接需要填写至少 24 个字符的客户端令牌。');
        if (/HTTPS/i.test(error.message))
            return connectionError(400, '远程知识库必须使用 HTTPS。');
        if (/timeout/i.test(error.message))
            return connectionError(400, '请求超时时间不正确。');
        if (/databasePath/i.test(error.message))
            return connectionError(409, '当前 DSH 没有可用的本地知识库。');
    }
    return error instanceof Error ? error : new Error(String(error));
}
function connectionError(status, message) {
    return Object.assign(new Error(message), { status });
}
function sendControlError(res, error) {
    const status = error instanceof Error && typeof error.status === 'number'
        ? error.status
        : 500;
    const message = status >= 500 ? 'internal knowledge control error' : error instanceof Error ? error.message : String(error);
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
    }).end(JSON.stringify({ error: message }));
}
//# sourceMappingURL=index.js.map