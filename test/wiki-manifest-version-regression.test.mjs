import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { LocalKnowledgeProvider } from '../lib/local-provider.js'

// A workspace restored from an older backup can carry a manifest whose page versions are behind the
// database. Re-indexing must continue after the highest version already recorded for that entry
// instead of re-inserting an old version number into the append-only knowledge_versions history.
test('a manifest behind the recorded versions continues upward instead of violating the version unique key', async t => {
  const root = await mkdtemp(join(tmpdir(), 'wiki-version-'))
  const dbPath = join(root, 'db.sqlite')
  const provider = new LocalKnowledgeProvider(dbPath)
  t.after(async () => { await provider.close(); await rm(root, { recursive: true, force: true, maxRetries: 5 }) })
  const sourceDir = join(root, 'source'), workspaceRoot = join(root, 'workspace')
  await mkdir(sourceDir); await mkdir(join(workspaceRoot, 'wiki'), { recursive: true })
  const base = await provider.createKnowledgeBase({ name: '回归库', description: '', defaultTags: [], extractionInstructions: '', writebackPolicy: 'conservative' })
  await writeFile(join(workspaceRoot, 'wiki', 'guide.md'), '# 指南\n\n正文第一版。\n')
  const connected = await provider.wiki.connect({ kbId: base.id, sourceDir, workspaceRoot })
  assert.equal(connected.state, 'ready')
  const manifest = await provider.wiki.store(base.id).manifest()
  assert.equal(manifest.pages.length, 1)
  const entryId = manifest.pages[0].entryId

  // Simulate the database having moved on while the manifest returned to an older backup: version 2
  // exists in the derived row and in knowledge_versions, but the manifest still says version 1.
  const side = new DatabaseSync(dbPath)
  side.prepare('UPDATE knowledge_entries SET version=2 WHERE id=?').run(entryId)
  side.prepare('INSERT INTO knowledge_versions(id,knowledge_id,version,snapshot_json,change_kind,created_at) VALUES(?,?,?,?,?,?)')
    .run('probe-version-2', entryId, 2, '{}', 'update', new Date().toISOString())
  side.close()

  await provider.wiki.initialize(base.id)
  const healed = await provider.wiki.store(base.id).manifest()
  assert.equal(healed.pages[0].version, 3, 'continues after the highest recorded version')
  const items = (await provider.list({ knowledgeBaseId: base.id, limit: 10 })).items
  assert.equal(items.length, 1)
  assert.equal(items[0].version, 3)
  // The failing user flow: creating another knowledge base awaits document sync and used to reject.
  const another = await provider.createKnowledgeBase({ name: '回归库二', description: '', defaultTags: [], extractionInstructions: '', writebackPolicy: 'conservative' })
  assert.ok(another.id)
})
