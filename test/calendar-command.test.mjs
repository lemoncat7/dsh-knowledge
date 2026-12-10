import assert from 'node:assert/strict'
import test from 'node:test'
import { Context, Service } from '@deepseek-ai/cordis'
import CommandRuntime from '@deepseek-ai/dsh-commands'
import * as KnowledgePlugin from '../lib/index.js'

test('native /knowable-goal submits exactly one user message to the invoking session and exposes the calendar workflow', async t => {
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  const tools = new Map()
  class Llm extends Service {
    constructor(inner) { super(inner, 'llm') }
    listProviders() { return [] }
  }
  class Tools extends Service {
    constructor(inner) { super(inner, 'tools') }
    register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) }
  }
  class Connection extends Service {
    constructor(inner) { super(inner, 'connection') }
    requestRejection() {}
  }
  for (const plugin of [Llm, Tools, Connection, CommandRuntime]) await ctx.plugin(plugin).await()
  const plugin = ctx.plugin(KnowledgePlugin, { backend: 'local', databasePath: ':memory:', extractionEnabled: false })
  await plugin.await()

  const queued = [], lifecycle = []
  const agent = {
    session: { id: 'calendar-command', append(type, data) { lifecycle.push({ type, data }) } },
    followup(message) { queued.push(message) },
  }
  const descriptor = ctx.commands.list(agent).find(item => item.name === 'knowable-goal')
  assert.ok(descriptor?.input?.hint)
  const signal = new AbortController().signal
  const lines = [
    '/knowable-goal 明天提交文稿',
    '/knowable-goal\n把刚才的目标改成 P0',
    '/knowable-goal',
  ]
  for (const line of lines) {
    assert.deepEqual((await ctx.commands.execute(agent, line, [], signal)).result, { kind: 'success' })
  }
  assert.deepEqual(queued.map(message => message.content), lines.map(text => [{ type: 'text', text }]))
  assert.ok(queued.every(message => message.role === 'user' && message.source.kind === 'user'))
  assert.ok(lifecycle.filter(event => event.type === 'command/run').every(event => !Object.hasOwn(event.data, 'args')))
  await assert.rejects(ctx.commands.execute(agent, '/knowable-goal 取消派发', [], AbortSignal.abort()))
  assert.equal(queued.length, lines.length)

  const knowledge = tools.get('knowledge')
  const exec = { agent, signal }
  assert.match(knowledge.description, /\/knowable-goal/)
  const { description } = JSON.parse(await knowledge.execute({ action: 'describe', tool: 'knowledge_calendar' }, exec))
  assert.match(description, /多个候选/)
  const calendar = args => knowledge.execute({ action: 'call', tool: 'knowledge_calendar', arguments: args }, exec).then(JSON.parse)
  const { today, calendarId, cursor } = await calendar({ action: 'info' })
  assert.equal(cursor, 0, 'queuing a request must not itself create a goal')
  const { event } = await calendar({ action: 'create', requestId: 'command-create', calendarId, event: { kind: 'goal', title: '提交文稿', day: today } })
  const { event: current } = await calendar({ action: 'read', id: event.id })
  const { event: updated } = await calendar({ action: 'update', requestId: 'command-update', calendarId, id: current.id, revision: current.revision, patch: { priority: 'P0' } })
  assert.equal(updated.priority, 'P0')
  assert.equal(updated.title, '提交文稿')
  assert.equal(updated.day, today)

  await plugin.dispose()
  assert.equal(ctx.commands.find(agent, 'knowable-goal'), undefined)
})
