import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {LocalKnowledgeProvider} from '../lib/local-provider.js'
import {registerKnowledgeTools} from '../lib/tools.js'
import {ToolMap} from './fixtures/tool-map.mjs'
import {KnowledgeNoteHandleCodec} from '../lib/note-reference-handle.js'
import {KnowledgeHandleCodec} from '../lib/retrieval.js'

async function fixture(t,content='# 甲\n旧甲\n# 乙\n旧乙'){
  const root=await mkdtemp(join(tmpdir(),'note-batch-')),provider=new LocalKnowledgeProvider(join(root,'db.sqlite'))
  t.after(async()=>{await provider.close();await rm(root,{recursive:true,force:true})})
  const tools=new ToolMap(),codec=new KnowledgeNoteHandleCodec(Buffer.alloc(32,1))
  registerKnowledgeTools({tools:{register(tool){tools.set(tool.name,tool)}},llm:{}},provider,new KnowledgeHandleCodec(Buffer.alloc(32,2)),codec)
  const session={id:'batch-test',events:[],snapshotEvents(){return this.events},header:{}}
  const exec={agent:{session},signal:new AbortController().signal}
  const user=text=>session.events.push({type:'turn/start',seq:session.events.length,data:{}},{type:'user/message',seq:session.events.length+1,data:{source:{kind:'user'},content:[{type:'text',text}]}})
  user('把甲乙两章一起优化，先给我看修改预览')
  const node=await provider.createNoteDocument('测试',null,content),handle=codec.encode(session.id,node.id)
  const call=async(name,args,context=exec)=>JSON.parse(await tools.get(name).execute(args,context))
  const update=args=>call('knowledge_note_update',{noteHandle:handle,expectedVersion:node.version,...args})
  const propose=args=>update({...args,previewOnly:true})
  const read=async()=>new TextDecoder().decode((await provider.readNote(node.id)).content)
  return {provider,tools,exec,user,node,handle,call,update,propose,read}
}

test('requested edits save in the first call, retain a restorable snapshot, and reject stale retries', async t => {
  const f = await fixture(t)
  f.user('把甲乙两章一起优化')
  const before = await f.read()
  const args = { operation: 'batch_edit', edits: [
    {oldText: '旧甲', newText: '新甲'}, {oldText: '旧乙', newText: '新乙'},
  ] }
  const result = await f.update(args)
  assert.equal(result.operation, 'updated')
  assert.equal(result.confirmationId, undefined)
  assert.equal(result.note.version, f.node.version + 1)
  assert.equal(await f.read(), before.replace('旧甲', '新甲').replace('旧乙', '新乙'))
  await assert.rejects(() => f.update(args), /笔记已变化/)
  const history = await f.provider.listNoteVersions(f.node.id)
  assert.deepEqual(history.map(row => row.version), [result.note.version, f.node.version])
  assert.equal(history[0].source, 'AI 修改')
  await f.provider.restoreNoteVersion(f.node.id, f.node.version, result.note.version)
  assert.equal(await f.read(), before)
})

test('a successful direct write supersedes only its session’s prior proposal', async t => {
  const f = await fixture(t)
  const other = {...f.exec, agent: {session: {...f.exec.agent.session, id: 'other'}}}
  const makeNote = async (name, exec) => (await f.call('knowledge_note_create', {kind: 'document', name}, exec)).note
  const b = await makeNote('笔记 B', f.exec)
  const c = await makeNote('笔记 C', other)
  const aPlan = await f.call('knowledge_note_delete', {noteHandle: f.handle})
  const cPlan = await f.call('knowledge_note_delete', {noteHandle: c.handle}, other)
  f.user('先更新笔记 B')
  const update = {noteHandle: b.handle, operation: 'append_content', value: '新内容'}
  await assert.rejects(() => f.update({...update, expectedVersion: b.version + 1}), /已变化/)
  await f.call('knowledge_note_preview', {confirmationId: aPlan.confirmationId})
  assert.equal((await f.update({...update, expectedVersion: b.version})).operation, 'updated')
  f.user('确认')
  await assert.rejects(() => f.call('knowledge_note_confirm', {confirmationId: aPlan.confirmationId}), /失效/)
  assert.ok(await f.provider.getNote(f.node.id))
  await f.call('knowledge_note_preview', {confirmationId: cPlan.confirmationId}, other)
})

test('a direct write finishing later preserves a newer proposal in the same session', async t => {
  const f = await fixture(t)
  const b = (await f.call('knowledge_note_create', {kind: 'document', name: '笔记 B'})).note
  const old = await f.call('knowledge_note_delete', {noteHandle: f.handle})
  const started = Promise.withResolvers(), resume = Promise.withResolvers()
  const write = f.provider.updateNoteContent.bind(f.provider)
  t.mock.method(f.provider, 'updateNoteContent', async (...args) => {
    started.resolve()
    await resume.promise
    return write(...args)
  })
  f.user('更新笔记 B，给笔记 A 生成改写预览')
  const saving = f.update({noteHandle: b.handle, expectedVersion: b.version, operation: 'append_content', value: 'B'})
  await started.promise
  let newer
  try {
    newer = await f.propose({operation: 'replace_content', value: 'A'})
  } finally {
    resume.resolve()
  }
  await saving
  f.user('确认')
  await assert.rejects(() => f.call('knowledge_note_confirm', {confirmationId: old.confirmationId}), /失效/)
  assert.equal((await f.call('knowledge_note_confirm', {confirmationId: newer.confirmationId})).operation, 'updated')
  assert.equal(await f.read(), 'A')
})

test('a new user turn or cancellation during the read prevents a direct save', async t => {
  const f = await fixture(t)
  const readNote = f.provider.readNote.bind(f.provider)
  t.mock.method(f.provider, 'readNote', async (...args) => {
    const snapshot = await readNote(...args)
    f.user('停止修改')
    return snapshot
  })
  f.user('更新第二章')
  const args = {operation: 'replace_range', oldText: '旧乙', value: '新乙'}
  await assert.rejects(() => f.update(args), /最新要求/)
  await assert.rejects(() => f.call('knowledge_note_update', {
    noteHandle: f.handle, expectedVersion: f.node.version, ...args,
  }, {...f.exec, signal: AbortSignal.abort()}), {name: 'AbortError'})
  assert.equal((await f.provider.getNote(f.node.id)).version, f.node.version)
})

test('one multi-section proposal, one confirmation and one version increment with explicit diff',async t=>{
  const f=await fixture(t)
  const plan=await f.propose({operation:'batch_edit',summary:'同步甲乙两章规则',edits:[{oldText:'旧甲',newText:'新甲'},{oldText:'旧乙',newText:'新乙'}]})
  assert.equal(plan.status,'pending_confirmation');assert.equal(plan.changeCount,2);assert.equal(plan.nextPreviewOffset,null)
  assert.equal(await f.read(),'# 甲\n旧甲\n# 乙\n旧乙')
  const rendered=f.tools.get('knowledge_note_update').output.render({},JSON.stringify(plan))[0].text
  for(const term of ['第 2–2 行','第 4–4 行','旧甲','新甲','旧乙','新乙','尚未保存'])assert.ok(rendered.includes(term),term)
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/下一轮/)
  f.user('可以')
  await f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId})
  assert.equal(await f.read(),'# 甲\n新甲\n# 乙\n新乙')
  assert.equal((await f.provider.getNote(f.node.id)).version,f.node.version+1)
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/失效/)
})

test('version conflict never writes a partial batch',async t=>{
  const f=await fixture(t)
  const plan=await f.propose({operation:'batch_edit',edits:[{oldText:'旧甲',newText:'新甲'},{oldText:'旧乙',newText:'新乙'}]})
  await f.provider.updateNoteContent(f.node.id,new TextEncoder().encode('外部新版本'))
  f.user('确认')
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/变化/)
  assert.equal(await f.read(),'外部新版本')
})

test('long preview is pageable and session-bound, missing pages cannot be silently confirmed',async t=>{
  const f=await fixture(t,'# 长章\n'+ '旧内容'.repeat(6000))
  const plan=await f.propose({operation:'replace_content',value:'# 长章\n'+ '新内容'.repeat(6000)})
  assert.ok(plan.nextPreviewOffset>0);assert.ok(plan.previewTotalChars>plan.preview.length)
  await assert.rejects(()=>f.call('knowledge_note_preview',{confirmationId:plan.confirmationId,offset:plan.previewTotalChars-1}),/不可跳过/)
  const other={...f.exec,agent:{session:{...f.exec.agent.session,id:'other'}}}
  await assert.rejects(()=>f.call('knowledge_note_preview',{confirmationId:plan.confirmationId},other),/失效/)
  f.user('确认')
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/预览尚未读取完整/)
  let offset=plan.nextPreviewOffset,complete=plan.preview
  while(offset!==null){const page=await f.call('knowledge_note_preview',{confirmationId:plan.confirmationId,offset});complete+=page.preview;offset=page.nextPreviewOffset}
  assert.equal(complete.length,plan.previewTotalChars);assert.ok(complete.includes('修改后'))
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/下一轮/)
  f.user('按这个改')
  await f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId})
  assert.equal(await f.read(),'# 长章\n'+'新内容'.repeat(6000))
})

test('rejected proposals do not write; replaced plans invalidate old confirmation IDs',async t=>{
  const f=await fixture(t)
  const args={operation:'batch_edit',edits:[{oldText:'旧甲',newText:'新甲'}]}
  const first=await f.propose(args),second=await f.propose({...args,edits:[...args.edits,{oldText:'旧乙',newText:'新乙'}]})
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:first.confirmationId}),/失效/)
  f.user('取消')
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:second.confirmationId}),/取消/)
  assert.equal(await f.read(),'# 甲\n旧甲\n# 乙\n旧乙')
})

test('expired previews and aborted preview requests cannot be used to write',async t=>{
  const f=await fixture(t)
  const plan=await f.propose({operation:'batch_edit',edits:[{oldText:'旧甲',newText:'新甲'}]})
  const controller=new AbortController();controller.abort()
  await assert.rejects(()=>f.call('knowledge_note_preview',{confirmationId:plan.confirmationId},{...f.exec,signal:controller.signal}),{name:'AbortError'})
  const now=Date.now();t.mock.method(Date,'now',()=>now+16*60_000)
  await assert.rejects(()=>f.call('knowledge_note_preview',{confirmationId:plan.confirmationId}),/失效/)
  f.user('确认')
  await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/失效/)
  assert.equal(await f.read(),'# 甲\n旧甲\n# 乙\n旧乙')
})

test('new folders and documents batch writes immediately; invalid batch writes nothing',async t=>{
 const f=await fixture(t)
 const before=(await f.provider.listNotes({recursive:true,limit:500})).length
 await assert.rejects(()=>f.call('knowledge_note_create',{items:[{kind:'folder',name:'new'},{kind:'document',name:'bad',parentIndex:1}]}),/earlier folder/)
 assert.equal((await f.provider.listNotes({recursive:true,limit:500})).length,before)
 const result=await f.call('knowledge_note_create',{items:[{kind:'folder',name:'new'},{kind:'document',name:'one',content:'one',parentIndex:0},{kind:'document',name:'two',content:'two',parentIndex:0}]})
 assert.equal(result.status,'completed');assert.equal(result.created.length,3)
 const read=await f.call('knowledge_note_read',{noteHandle:result.created[1].note.handle});assert.equal(read.content,'one')
 const partial=await f.call('knowledge_note_create',{items:[{kind:'document',name:'unique',content:'ok'},{kind:'document',name:'测试',content:'must not overwrite'},{kind:'document',name:'not-attempted'}]})
 assert.equal(partial.status,'incomplete');assert.equal(partial.created.length,1);assert.equal(partial.failed.index,1);assert.equal(partial.notAttempted[0].index,2);assert.equal(await f.read(),'# 甲\n旧甲\n# 乙\n旧乙')
})
test('delete requires next-turn confirmation and rejects changed folder contents',async t=>{
 const f=await fixture(t)
 const result=await f.call('knowledge_note_create',{items:[{kind:'folder',name:'delete-parent'},{kind:'document',name:'child',parentIndex:0}]})
 const handle=result.created[0].note.handle
 const plan=await f.call('knowledge_note_delete',{noteHandle:handle});assert.equal(plan.status,'pending_confirmation');assert.match(plan.preview,/child/)
 await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/下一轮/)
 const folder=(await f.provider.listNotes({parentId:null})).find(n=>n.name==='delete-parent')
 await f.provider.createNoteDocument('new-child',folder.id,'new')
 f.user('确认');await assert.rejects(()=>f.call('knowledge_note_confirm',{confirmationId:plan.confirmationId}),/变化/)
 assert.ok(await f.provider.getNote(folder.id))
 const again=await f.call('knowledge_note_delete',{noteHandle:handle});f.user('确认');await f.call('knowledge_note_confirm',{confirmationId:again.confirmationId});assert.equal(await f.provider.getNote(folder.id),undefined)
})
