import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { LocalKnowledgeProvider } from '../lib/local-provider.js'
import { createWikiDistiller, WIKI_DISTILL_DEFAULT_MAX_TOKENS } from '../lib/wiki/distill.js'
import { createWikiModel } from '../lib/wiki/model.js'

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-wiki-distill-long-'))
  const provider = new LocalKnowledgeProvider(join(root, 'knowledge.sqlite'))
  const sourceDir = join(root, 'archive'), workspaceRoot = join(root, 'ws')
  await mkdir(sourceDir); await mkdir(workspaceRoot)
  await writeFile(join(workspaceRoot, 'schema.md'), '# 约定\n')
  const base = await provider.createKnowledgeBase({ name: 'Wiki', description: '', defaultTags: [], extractionInstructions: '', writebackPolicy: 'conservative' })
  await provider.wiki.configure({ kbId: base.id, sourceDir, workspaceRoot })
  await mkdir(join(workspaceRoot, 'wiki', 'notes'), { recursive: true })
  await mkdir(join(workspaceRoot, 'raw'), { recursive: true })
  t.after(async () => { await provider.close(); await rm(root, { recursive: true, force: true }) })
  return { provider, kb: base.id, workspaceRoot }
}

function itemFor(sha, raw) {
  return { id: 'item-1', source: 'x', sha, size: 10, stage: 'extracted', archived: '/archive/cat/a.txt', raw }
}
const settings = { python: 'py', provider: 'p', model: 'm', allowModel: true, scope: { kind: 'global' } }
const signal = () => new AbortController().signal
const truncated = () => Object.assign(new Error('WIKI_MODEL_INCOMPLETE:max-tokens'), { code: 'WIKI_MODEL_TRUNCATED' })
const outlineOf = headings => ({ title: '长文成文', sections: headings.map(heading => ({ heading, outline: ['要点一'] })), tags: ['长文'], keywords: ['长文'] })

/**
 * Records every model call and dispatches by stage. `chunk` = fact notes for one input block,
 * `outline`/`section` = the two-stage composition, `single` = the original one-shot JSON answer.
 */
function scriptedModel(script) {
  const calls = []
  const model = async (system, input, _signal, options) => {
    const kind = input?.stage ?? (input?.part === undefined ? 'single' : 'chunk')
    calls.push({ kind, maxTokens: options?.maxTokens, system, input })
    const handler = script[kind]
    if (!handler) throw new Error(`unexpected model call: ${kind}`)
    return handler(input, calls.filter(call => call.kind === kind).length)
  }
  return { model, calls }
}

test('long notes are composed from an outline and one call per section, all written as one page', async t => {
  const { provider, kb, workspaceRoot } = await fixture(t)
  const rawPath = join(workspaceRoot, 'raw', 'long.md')
  await writeFile(rawPath, '# 长文原件\n\n' + '这是一段足够长的事实内容。'.repeat(1200))
  const { model, calls } = scriptedModel({
    outline: () => outlineOf(['第一节 概述', '第二节 步骤']),
    section: input => ({ body: `本节正文：${input.heading}。` }),
  })
  const distill = createWikiDistiller(provider.wiki, model)

  const produced = await distill(kb, itemFor('1'.repeat(64), rawPath), settings, 'op-long', signal())
  assert.equal(produced.pages.length, 1)
  assert.deepEqual(produced.updated, [])
  assert.equal(calls.filter(call => call.kind === 'single').length, 0, '长文档不再尝试单次 JSON 成文')
  assert.equal(calls.filter(call => call.kind === 'outline').length, 1)
  assert.equal(calls.filter(call => call.kind === 'section').length, 2)
  assert.equal(calls.filter(call => call.kind === 'chunk').length, 0, '单块输入直接用原文，不额外调用')

  const manifest = await provider.wiki.store(kb).manifest()
  assert.equal(manifest.pages.length, 1)
  const page = await readFile(join(workspaceRoot, produced.pages[0]), 'utf8')
  assert.match(page, /title: 长文成文/)
  assert.match(page, /## 第一节 概述/)
  assert.match(page, /## 第二节 步骤/)
  assert.match(page, /本节正文：第一节 概述/)
  assert.match(page, /本节正文：第二节 步骤/)
})

test('short notes keep the single composition call', async t => {
  const { provider, kb, workspaceRoot } = await fixture(t)
  const rawPath = join(workspaceRoot, 'raw', 'short.md')
  await writeFile(rawPath, '短文原件正文，'.repeat(40))
  const { model, calls } = scriptedModel({ single: () => ({ title: '短文', body: '短文正文。', tags: [], keywords: [] }) })
  const distill = createWikiDistiller(provider.wiki, model)

  await distill(kb, itemFor('2'.repeat(64), rawPath), settings, 'op-short', signal())
  assert.deepEqual(calls.map(call => call.kind), ['single'], '短文档只调用一次成文')
  assert.equal(calls[0].maxTokens, WIKI_DISTILL_DEFAULT_MAX_TOKENS, '单次成文使用成文预算')
  assert.equal((await provider.wiki.store(kb).manifest()).pages.length, 1)
})

test('a truncated single answer is retried once as outline plus sections', async t => {
  const { provider, kb, workspaceRoot } = await fixture(t)
  const rawPath = join(workspaceRoot, 'raw', 'retry.md')
  await writeFile(rawPath, '截断重试的原件正文，'.repeat(40))
  const { model, calls } = scriptedModel({
    single: () => { throw truncated() },
    outline: () => outlineOf(['第一节 背景', '第二节 方法']),
    section: input => ({ body: `重试写入：${input.heading}。` }),
  })
  const distill = createWikiDistiller(provider.wiki, model)

  const produced = await distill(kb, itemFor('3'.repeat(64), rawPath), settings, 'op-retry', signal())
  assert.deepEqual(calls.map(call => call.kind), ['single', 'outline', 'section', 'section'])
  assert.equal(produced.pages.length, 1)
  const page = await readFile(join(workspaceRoot, produced.pages[0]), 'utf8')
  assert.match(page, /## 第一节 背景/)
  assert.match(page, /## 第二节 方法/)
  assert.equal((await provider.wiki.store(kb).manifest()).pages.length, 1)
})

test('configured output budgets reach chunk notes and composition calls', async t => {
  const { provider, kb, workspaceRoot } = await fixture(t)
  const rawPath = join(workspaceRoot, 'raw', 'budget.md')
  await writeFile(rawPath, '分块输入正文，'.repeat(3600))
  const { model, calls } = scriptedModel({
    chunk: () => ({ facts: '分块事实要点。'.repeat(2000) }),
    outline: () => outlineOf(['第一节 汇总']),
    section: () => ({ body: '汇总后的正文。' }),
  })
  const distill = createWikiDistiller(provider.wiki, model, { chunkMaxTokens: 4096, composeMaxTokens: 20000 })

  await distill(kb, itemFor('4'.repeat(64), rawPath), settings, 'op-budget', signal())
  const chunkCalls = calls.filter(call => call.kind === 'chunk')
  assert.equal(chunkCalls.length, 2, '两份 24000 字符输入块各调用一次')
  assert.ok(chunkCalls.every(call => call.maxTokens === 4096), '分块事实笔记使用分类预算')
  assert.ok(calls.filter(call => call.kind === 'outline').every(call => call.maxTokens === 20000), '大纲使用成文预算')
  assert.ok(calls.filter(call => call.kind === 'section').every(call => call.maxTokens === 20000), '逐节正文使用成文预算')
  assert.equal((await provider.wiki.store(kb).manifest()).pages.length, 1)
})

test('a truncated section fails with WIKI_DISTILL_OUTPUT_TRUNCATED and writes nothing', async t => {
  const { provider, kb, workspaceRoot } = await fixture(t)
  const rawPath = join(workspaceRoot, 'raw', 'fail.md')
  await writeFile(rawPath, '分节仍超限的原件正文，'.repeat(40))
  const { model } = scriptedModel({
    single: () => { throw truncated() },
    outline: () => outlineOf(['第一节 长节', '第二节 不应生成']),
    section: () => { throw truncated() },
  })
  const distill = createWikiDistiller(provider.wiki, model)

  await assert.rejects(() => distill(kb, itemFor('5'.repeat(64), rawPath), settings, 'op-fail', signal()), /WIKI_DISTILL_OUTPUT_TRUNCATED/)
  assert.equal((await provider.wiki.store(kb).manifest()).pages.length, 0, '失败不留页面')
  await assert.rejects(() => readFile(join(workspaceRoot, 'index.md')), /ENOENT/)
  await assert.rejects(() => readFile(join(workspaceRoot, 'log.md')), /ENOENT/)
  assert.equal(provider.wiki.proposals.list(kb).length, 0)
})

test('an outline beyond 40 sections fails with WIKI_DISTILL_OUTLINE_TOO_LARGE and writes nothing', async t => {
  const { provider, kb, workspaceRoot } = await fixture(t)
  const rawPath = join(workspaceRoot, 'raw', 'huge.md')
  await writeFile(rawPath, '# 超长原件\n\n' + '需要拆成很多节的事实内容。'.repeat(1200))
  const { model, calls } = scriptedModel({
    outline: () => outlineOf(Array.from({ length: 41 }, (_, index) => `第${index + 1}节`)),
  })
  const distill = createWikiDistiller(provider.wiki, model)

  await assert.rejects(() => distill(kb, itemFor('6'.repeat(64), rawPath), settings, 'op-huge', signal()), /WIKI_DISTILL_OUTLINE_TOO_LARGE/)
  assert.equal(calls.filter(call => call.kind === 'section').length, 0, '大纲超限后不再逐节调用')
  assert.equal((await provider.wiki.store(kb).manifest()).pages.length, 0)
})

test('the wiki model honours the per-call output budget and flags max-tokens truncation', async () => {
  const seen = []
  const create = finishKind => {
    const ctx = {
      llm: {
        stream(options) {
          seen.push(options)
          return (async function* () {
            yield { type: 'text-delta', text: '{"title":"x","body":"y"}' }
            yield { type: 'finish', reason: { kind: finishKind } }
          })()
        },
      },
    }
    return createWikiModel(ctx, () => ({ provider: 'p', model: 'm' }))
  }

  const plain = create('stop')
  const result = await plain('s', { a: 1 }, signal())
  assert.deepEqual(result, { title: 'x', body: 'y' })
  assert.equal(seen.at(-1).maxTokens, 8192, '未指定时使用分类默认预算')
  await plain('s', { a: 1 }, signal(), { maxTokens: 20000 })
  assert.equal(seen.at(-1).maxTokens, 20000, '调用方可覆盖单次输出预算')
  const configured = createWikiModel({ llm: { stream(options) { seen.push(options); return (async function* () { yield { type: 'text-delta', text: '{}' }; yield { type: 'finish', reason: { kind: 'stop' } } })() } } },
    () => ({ provider: 'p', model: 'm' }), 4096)
  await configured('s', {}, signal())
  assert.equal(seen.at(-1).maxTokens, 4096, '构造时的默认预算生效')

  await assert.rejects(() => create('max-tokens')('s', {}, signal()), error => {
    assert.match(error.message, /WIKI_MODEL_INCOMPLETE:max-tokens/)
    assert.equal(error.code, 'WIKI_MODEL_TRUNCATED')
    return true
  })
  await assert.rejects(() => create('tool-calls')('s', {}, signal()), error => {
    assert.match(error.message, /WIKI_MODEL_INCOMPLETE:tool-calls/)
    assert.notEqual(error.code, 'WIKI_MODEL_TRUNCATED')
    return true
  })
})

/** Five independent 16000-character fact blocks, each with a unique term and distinguishable head/tail. */
function notesBlocks(terms, size = 16_000) {
  return terms.map((term, index) => {
    const head = `【块${index + 1}头】`, tail = `【块${index + 1}尾】`
    const room = size - head.length - tail.length
    return head + term.repeat(Math.floor(room / term.length)) + term.repeat(room % term.length) + tail
  })
}

const BLOCK_TERMS = ['苹果', '香蕉', '葡萄', '西瓜', '橙子']

function longNotesFixture(t) {
  return fixture(t).then(async context => {
    const rawPath = join(context.workspaceRoot, 'raw', 'sections.md')
    await writeFile(rawPath, '原文内容。'.repeat(24_000)) // 120000 字符 → 5 个 24000 字符输入块
    return { ...context, rawPath }
  })
}

test('section calls carry only their own relevant blocks, never the whole notes document', async t => {
  const { provider, kb, workspaceRoot, rawPath } = await longNotesFixture(t)
  const blocks = notesBlocks(BLOCK_TERMS)
  const headings = Array.from({ length: 8 }, (_, index) => `第${index + 1}节 ${BLOCK_TERMS[index % BLOCK_TERMS.length]}`)
  const { model, calls } = scriptedModel({
    chunk: (_input, nth) => ({ facts: blocks[nth - 1] }),
    outline: () => outlineOf(headings),
    section: (input, nth) => ({ body: `第${nth}节正文，覆盖 ${input.heading}。` + '补充说明。'.repeat(150) }),
  })
  const distill = createWikiDistiller(provider.wiki, model)

  const produced = await distill(kb, itemFor('7'.repeat(64), rawPath), settings, 'op-sections', signal())
  const outlineCall = calls.find(call => call.kind === 'outline')
  assert.deepEqual(outlineCall.input.notes, blocks, '大纲仍拿到完整 notes，作为全局一致性来源')
  assert.equal(calls.filter(call => call.kind === 'chunk').length, 5)
  const sectionCalls = calls.filter(call => call.kind === 'section')
  assert.equal(sectionCalls.length, 8)

  const sizes = sectionCalls.map(call => JSON.stringify(call.input).length)
  assert.ok(Math.max(...sizes) <= 20_000, `每节请求体 ≤20000，实测最大 ${Math.max(...sizes)}`)
  assert.ok(sizes.reduce((total, size) => total + size, 0) <= 8 * 20_000, '总请求体 ≤ 8×20000')

  for (const call of sectionCalls) {
    const payload = JSON.stringify(call.input)
    assert.ok(!('notes' in call.input), '分节请求不再携带完整 notes')
    for (const [index, block] of blocks.entries()) {
      assert.ok(!payload.includes(block), `请求体不含完整第 ${index + 1} 块 16000 字原文`)
      assert.ok(!(payload.includes(`【块${index + 1}头】`) && payload.includes(`【块${index + 1}尾】`)), `请求体不同时包含第 ${index + 1} 块首尾`)
    }
  }
  assert.match(JSON.stringify(sectionCalls[0].input), /苹果/, '本节关键词命中的块被选中')
  sectionCalls.forEach((call, index) => {
    if (index === 0) {
      assert.ok(!('previous' in call.input), '首节没有 previous')
      return
    }
    const previousBody = `第${index}节正文，覆盖 ${headings[index - 1]}。` + '补充说明。'.repeat(150)
    assert.equal(call.input.previous, previousBody.slice(-600), 'previous 取上一节正文尾部')
    assert.equal(call.input.previous.length, 600, 'previous 被截到 ≤600 字符')
  })

  const manifest = await provider.wiki.store(kb).manifest()
  assert.equal(manifest.pages.length, 1)
  const page = await readFile(join(workspaceRoot, produced.pages[0]), 'utf8')
  for (const heading of headings) assert.match(page, new RegExp(`## ${heading}`))
  for (let index = 1; index <= headings.length; index += 1) assert.match(page, new RegExp(`第${index}节正文`), '各节正文非空')
})

test('40 sections stay bounded per call instead of repeating the 80k notes document', async t => {
  const { provider, kb, workspaceRoot, rawPath } = await longNotesFixture(t)
  const blocks = notesBlocks(BLOCK_TERMS)
  const headings = Array.from({ length: 40 }, (_, index) => `第${index + 1}节 ${BLOCK_TERMS[index % BLOCK_TERMS.length]}`)
  const { model, calls } = scriptedModel({
    chunk: (_input, nth) => ({ facts: blocks[nth - 1] }),
    outline: () => outlineOf(headings),
    section: (input, nth) => ({ body: `第${nth}节正文。` }),
  })
  const distill = createWikiDistiller(provider.wiki, model)

  const produced = await distill(kb, itemFor('8'.repeat(64), rawPath), settings, 'op-40-sections', signal())
  const sectionCalls = calls.filter(call => call.kind === 'section')
  assert.equal(sectionCalls.length, 40)
  const sizes = sectionCalls.map(call => JSON.stringify(call.input).length)
  assert.ok(Math.max(...sizes) <= 20_000, `40 节时每节请求体仍 ≤20000，实测最大 ${Math.max(...sizes)}`)
  assert.ok(Math.max(...sizes) < 80_000, '不再出现每节约 80k 的整篇 notes')
  assert.ok(sizes.reduce((total, size) => total + size, 0) <= 40 * 20_000, '总量随节数线性但有界')

  const page = await readFile(join(workspaceRoot, produced.pages[0]), 'utf8')
  for (const heading of headings) assert.match(page, new RegExp(`## ${heading}`))
  assert.equal((await provider.wiki.store(kb).manifest()).pages.length, 1)
})
