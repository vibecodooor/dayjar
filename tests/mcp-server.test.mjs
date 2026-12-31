import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { createMcpHandler } from '../src/mcp-server.mjs'
import { DayjarStore } from '../src/store.mjs'

const today = '2026-12-31'
const serverPath = fileURLToPath(new URL('../src/mcp-server.mjs', import.meta.url))
const cliPath = fileURLToPath(new URL('../src/cli.mjs', import.meta.url))

let dataDir

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'dayjar-mcp-'))
})

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true })
})

describe('handler', () => {
  let store
  let handle

  beforeEach(() => {
    store = new DayjarStore({ dataDir })
    handle = createMcpHandler(store, { today: () => today })
  })

  afterEach(() => store.close())

  const request = (method, params, id = 1) => handle({ jsonrpc: '2.0', id, method, params })
  const call = (name, args) => {
    const { result } = request('tools/call', { name, arguments: args })
    return { isError: result.isError ?? false, data: JSON.parse(result.content[0].text) }
  }

  test('agrees on a protocol version', () => {
    const versionFor = (protocolVersion) =>
      request('initialize', { protocolVersion }).result.protocolVersion
    assert.equal(versionFor('2024-11-05'), '2024-11-05')
    assert.equal(versionFor('2025-03-26'), '2025-03-26')
    assert.equal(versionFor('2099-01-01'), '2025-03-26')
    const { serverInfo, capabilities } = request('initialize', {}).result
    assert.deepEqual(serverInfo, { name: 'dayjar', version: '1.0.0' })
    assert.deepEqual(capabilities, { tools: {}, resources: {} })
  })

  test('answers requests with id 0 and stays silent on notifications', () => {
    assert.deepEqual(request('ping', undefined, 0), { jsonrpc: '2.0', id: 0, result: {} })
    assert.equal(handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null)
    assert.equal(handle({ jsonrpc: '2.0', method: 'notifications/unknown' }), null)
  })

  test('answers a batch without its notifications', () => {
    const batch = handle([
      { jsonrpc: '2.0', id: 'a', method: 'ping' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 'b', method: 'nope' },
    ])
    assert.deepEqual(batch.map(({ id, error }) => [id, error?.code]), [['a', undefined], ['b', -32601]])
    assert.equal(handle([{ jsonrpc: '2.0', method: 'notifications/initialized' }]), null)
    assert.equal(handle([]).error.code, -32600)
  })

  test('reports protocol faults as JSON-RPC errors', () => {
    assert.equal(request('nope').error.code, -32601)
    assert.equal(request('constructor').error.code, -32601)
    assert.equal(request('ping', []).error.code, -32602)
    assert.equal(request('tools/call', { name: 'nope' }).error.code, -32602)
    assert.equal(request('resources/read', { uri: 'dayjar://nope' }).error.code, -32002)
    for (const message of [null, 'text', {}, { id: 1, method: 'ping' }, { jsonrpc: '2.0', id: null, method: 'ping' }]) {
      assert.equal(handle(message).error.code, -32600, JSON.stringify(message))
    }
  })

  test('lists six tools that each describe their input', () => {
    const { tools } = request('tools/list').result
    assert.deepEqual(tools.map(({ name }) => name), [
      'dayjar_get_today',
      'dayjar_save_daily_summary',
      'dayjar_add_memory',
      'dayjar_list_memories',
      'dayjar_draw_memory',
      'dayjar_year_review',
    ])
    for (const tool of tools) {
      assert.equal(tool.inputSchema.type, 'object')
      assert.ok(tool.description)
    }
  })

  test('explains bad arguments and saves nothing', () => {
    const cases = [
      ['dayjar_save_daily_summary', { summary: 'A day.' }, 'question'],
      ['dayjar_add_memory', { note: 'x', tone: 'angry' }, 'tone'],
      ['dayjar_add_memory', undefined, 'note'],
      ['dayjar_get_today', { date: '2026-02-30' }, 'date'],
      ['dayjar_list_memories', { month: 13 }, 'month'],
      ['dayjar_year_review', { year: 'soon' }, 'year'],
      ['dayjar_add_memory', [], null],
    ]
    for (const [name, args, field] of cases) {
      const { isError, data } = call(name, args)
      assert.equal(isError, true, name)
      assert.equal(data.field, field, name)
    }
    assert.equal(call('dayjar_list_memories', {}).data.total, 0)
  })

  test('survives a database failure', () => {
    store.close()
    const write = process.stderr.write
    process.stderr.write = () => true
    try {
      assert.equal(call('dayjar_list_memories', {}).isError, true)
      assert.equal(request('resources/read', { uri: 'dayjar://today' }).error.code, -32603)
    } finally {
      process.stderr.write = write
    }
    assert.deepEqual(request('ping').result, {})
  })

  test('lists, draws and reviews what was added', () => {
    const { memory } = call('dayjar_add_memory', { note: 'Tea.', tone: 'grateful' }).data
    call('dayjar_add_memory', { note: 'Last year.', date: '2025-06-01' })
    assert.equal(call('dayjar_list_memories', { limit: 1 }).data.total, 2)
    assert.deepEqual(call('dayjar_draw_memory', { year: 2026 }).data.memory, memory)
    assert.equal(call('dayjar_draw_memory', { year: 2020 }).data.memory, null)
    assert.equal(call('dayjar_year_review', {}).data.review.totalMemories, 1)
    const german = call('dayjar_year_review', { year: 2025, lang: 'de', includeMarkdown: true }).data
    assert.match(german.markdown, /1 Erinnerung an 1 Tag/)
  })

  test('excludes samples from review and localizes samples in list and draw', () => {
    store.seedIfFresh(today)
    call('dayjar_add_memory', { note: 'Real entry.', date: today })
    const all = call('dayjar_year_review', { year: 2026, includeSamples: true }).data.review
    const realOnly = call('dayjar_year_review', {
      year: 2026,
      includeSamples: false,
      includeMarkdown: true,
    }).data
    assert.ok(all.totalMemories > 1)
    assert.equal(realOnly.review.totalMemories, 1)
    assert.match(realOnly.markdown, /Real entry/)
    assert.doesNotMatch(realOnly.markdown, /Example/)
    const deList = call('dayjar_list_memories', { lang: 'de', year: 2026 }).data.memories
    assert.ok(deList.some((entry) => entry.isSample && /Suppe|Heimweg|Handy/.test(entry.title)))
  })
})

/** Speaks newline-delimited JSON-RPC to a real child process. */
function connect(t, args) {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', ...args], {
    env: { ...process.env, DAYJAR_DATA_DIR: dataDir },
  })
  t.after(() => child.kill())
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let stderr = ''
  child.stderr.on('data', (chunk) => (stderr += chunk))
  let nextId = 0
  const receive = async () => {
    const { value, done } = await lines.next()
    assert.equal(done, false, `the server closed early: ${stderr}`)
    return JSON.parse(value)
  }
  const request = async (method, params) => {
    const id = (nextId += 1)
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    const response = await receive()
    assert.equal(response.id, id)
    return response.result
  }
  return {
    child,
    receive,
    request,
    callTool: async (name, args) => {
      const result = await request('tools/call', { name, arguments: args })
      return JSON.parse(result.content[0].text)
    },
    finish: async () => {
      const exited = once(child, 'exit')
      child.stdin.end()
      const [code] = await exited
      assert.equal((await lines.next()).done, true, 'nothing may follow the last response')
      return { code, stderr }
    },
  }
}

describe('stdio', { timeout: 20_000 }, () => {
  test('a client can run a whole evening over pipes', async (t) => {
    const client = connect(t, [serverPath])
    const initialized = await client.request('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    })
    assert.equal(initialized.serverInfo.name, 'dayjar')
    client.child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
    assert.equal((await client.request('tools/list')).tools.length, 6)

    const date = '2026-11-05'
    const { checkIn } = await client.callTool('dayjar_save_daily_summary', {
      date,
      summary: 'Du warst spazieren.',
      question: 'Was war schön?',
      lang: 'de',
    })
    assert.equal(checkIn.language, 'de')
    assert.equal((await client.callTool('dayjar_get_today', { date })).kind, 'prompt_waiting')

    const { memory } = await client.callTool('dayjar_add_memory', {
      date,
      note: 'Die Füße im Laub.',
      promptQuestion: checkIn.promptQuestion,
    })
    const day = await client.callTool('dayjar_get_today', { date })
    assert.equal(day.kind, 'kept')
    assert.deepEqual(day.entries, [memory])

    const { review } = await client.callTool('dayjar_year_review', { year: 2026 })
    assert.equal(review.totalMemories, 1)
    assert.equal(review.promptMoments[0].question, 'Was war schön?')

    const { resources } = await client.request('resources/list')
    assert.deepEqual(resources.map(({ uri }) => uri), ['dayjar://today', 'dayjar://year/current'])
    const { contents } = await client.request('resources/read', { uri: 'dayjar://today' })
    assert.equal(JSON.parse(contents[0].text).kind, 'awaiting_summary')

    assert.deepEqual(await client.finish(), { code: 0, stderr: '' })

    const store = new DayjarStore({ dataDir })
    assert.deepEqual(store.getMemoryById(memory.id), memory)
    store.close()
  })

  test('framing survives broken lines, split characters and U+2028', async (t) => {
    const client = connect(t, [serverPath])
    client.child.stdin.write('{broken\n\n')
    assert.equal((await client.receive()).error.code, -32700)

    const note = 'Zeile eins\u2028Zeile zwei: Grüße 🌿'
    const frame = Buffer.from(
      `{"jsonrpc":"2.0","id":"x","method":"tools/call","params":{"name":"dayjar_add_memory","arguments":{"note":"${note}"}}}\n`,
    )
    const middleOfEmoji = frame.indexOf(Buffer.from('🌿')) + 2
    client.child.stdin.write(frame.subarray(0, middleOfEmoji))
    await new Promise((resolve) => setTimeout(resolve, 50))
    client.child.stdin.write(frame.subarray(middleOfEmoji))
    await client.receive()
    const { memories } = await client.callTool('dayjar_list_memories', {})
    assert.deepEqual(memories.map((memory) => memory.note), [note])
    assert.equal((await client.finish()).code, 0)
  })

  test('starts through a symlink and through the CLI', async (t) => {
    const link = path.join(dataDir, 'dayjar-mcp')
    symlinkSync(serverPath, link)
    for (const args of [[link], [cliPath, 'mcp', '--data-dir', dataDir]]) {
      const client = connect(t, args)
      assert.deepEqual(await client.request('ping'), {})
      assert.deepEqual(await client.finish(), { code: 0, stderr: '' })
    }
  })
})
