/** Shared mutable state and job-row storage for the ingest subsystems; one instance per database. */
export class IngestSupport {
    db;
    bridge;
    active = new Map();
    pending = new Set();
    /** The live object a run loop holds, so cancel/dismiss mutate the same instance instead of a DB copy. */
    live = new Map();
    /** path+size+mtime fingerprints let periodic checks avoid re-reading unchanged files. */
    hashCache = new Map();
    changeActive = new Set();
    authorize;
    modelFor;
    distill;
    constructor(db, bridge) {
        this.db = db;
        this.bridge = bridge;
        db.exec('CREATE TABLE IF NOT EXISTS wiki_ingest_jobs(id TEXT PRIMARY KEY,kb_id TEXT NOT NULL,body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS wiki_source_receipts(kb_id TEXT NOT NULL,sha TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(kb_id,sha)); CREATE TABLE IF NOT EXISTS wiki_change_reports(kb_id TEXT PRIMARY KEY,body TEXT NOT NULL);');
    }
    /** Every persisted job row for one base; id lookups and maintenance never depend on the display window. */
    allJobs(kbId) {
        return this.db.prepare('SELECT body FROM wiki_ingest_jobs WHERE kb_id=? ORDER BY rowid DESC').all(kbId).map(r => JSON.parse(r.body));
    }
    allJobsAcrossBases() {
        return this.db.prepare('SELECT body FROM wiki_ingest_jobs').all().map(r => JSON.parse(r.body));
    }
    save(job) { job.updatedAt = new Date().toISOString(); this.db.prepare('INSERT INTO wiki_ingest_jobs VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(job.id, job.kbId, JSON.stringify(job)); }
    job(kbId, id) {
        const row = this.db.prepare('SELECT body FROM wiki_ingest_jobs WHERE kb_id=? AND id=?').get(kbId, id);
        if (row === undefined)
            throw new Error('WIKI_JOB_NOT_FOUND');
        return JSON.parse(row.body);
    }
    running(kbId) { return this.allJobs(kbId).find(job => this.active.has(job.id)); }
}
//# sourceMappingURL=ingest-base.js.map