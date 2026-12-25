import { wikiHash } from './commit.js';
/** @deprecated Kept for backward compatibility and audit of historical proposals; not part of the distill workflow. */
export class WikiProposals {
    db;
    bridge;
    constructor(db, bridge) {
        this.db = db;
        this.bridge = bridge;
        db.exec('CREATE TABLE IF NOT EXISTS wiki_update_proposals(id TEXT PRIMARY KEY,kb_id TEXT NOT NULL,body TEXT NOT NULL)');
    }
    list(kbId) { return this.db.prepare('SELECT body FROM wiki_update_proposals WHERE kb_id=? ORDER BY rowid DESC LIMIT 100').all(kbId).map(r => JSON.parse(r.body)); }
    put(value) { this.db.prepare('INSERT INTO wiki_update_proposals VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').run(value.id, value.kbId, JSON.stringify(value)); }
    async review(kbId, id, approve) {
        const proposal = this.list(kbId).find(p => p.id === id);
        if (!proposal)
            throw new Error('WIKI_PROPOSAL_NOT_FOUND');
        await this.bridge.store(kbId).committer.recover();
        if (proposal.state === 'approved' && approve)
            return;
        if (proposal.state !== 'pending')
            throw new Error('WIKI_PROPOSAL_ALREADY_REVIEWED');
        if (approve) {
            const store = this.bridge.store(kbId), page = await store.page(proposal.pageId);
            if (page.page.lastOperation === `proposal:${proposal.id}`) {
                proposal.state = 'approved';
                this.db.prepare('UPDATE wiki_update_proposals SET body=? WHERE id=?').run(JSON.stringify(proposal), id);
                return;
            }
            if (wikiHash(page.bytes) !== proposal.expectedHash)
                throw new Error('WIKI_PROPOSAL_STALE');
            await store.save(proposal.pageId, Buffer.from(proposal.bytes, 'base64'), proposal.expectedHash, proposal.provenance, `proposal:${proposal.id}`);
        }
        proposal.state = approve ? 'approved' : 'rejected';
        this.db.prepare('UPDATE wiki_update_proposals SET body=? WHERE id=?').run(JSON.stringify(proposal), id);
    }
}
//# sourceMappingURL=proposals.js.map