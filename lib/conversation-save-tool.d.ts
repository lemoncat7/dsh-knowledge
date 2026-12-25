import type { KnowledgeProvider } from './provider.js';
import type { ToolDefinitionLike } from './runtime.js';
/**
 * Explicit command write. The write itself is owned by the provider: it resolves the session-selected
 * Wiki library, enforces conversation write + direct permission, and always creates a new page.
 */
export declare function conversationSaveTool(provider: KnowledgeProvider): ToolDefinitionLike;
//# sourceMappingURL=conversation-save-tool.d.ts.map