import { randomUUID } from 'node:crypto';
export function messageText(message) {
    return message.content
        .filter(block => block.type === 'text' && typeof block.text === 'string')
        .map(block => block.text ?? '')
        .join('\n')
        .trim();
}
export function createRecallMessage(text) {
    return {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        // DSH 0.1.7 retired the { kind: 'plugin', plugin } wrapper on durable
        // messages ("format v4 message requires a producer-owned source kind");
        // producers carry their own kind and keep non-identity metadata.
        source: { kind: 'plugin:dsh-knowledge', form: 'recall' },
    };
}
//# sourceMappingURL=runtime.js.map