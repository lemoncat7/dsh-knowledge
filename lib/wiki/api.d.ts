import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LocalKnowledgeProvider } from '../local-provider.js';
/** Only call after same-origin local management authentication; never public API. */
export declare function handleWikiApi(provider: LocalKnowledgeProvider, segments: string[], req: IncomingMessage, res: ServerResponse): Promise<void>;
//# sourceMappingURL=api.d.ts.map