import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { createAppServer } from '../src/http-server.mjs'
import { DayjarStore } from '../src/store.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const webDir = path.join(root, 'web')

let dataDir
let store
let server
let baseUrl

before(async () => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'dayjar-web-'))
  store = new DayjarStore({ dataDir })
  server = createAppServer({ store, webDir })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  store.close()
  rmSync(dataDir, { recursive: true, force: true })
})

async function load(address) {
  const response = await fetch(baseUrl + address)
  assert.equal(response.status, 200, address)
  return { type: response.headers.get('content-type'), body: Buffer.from(await response.arrayBuffer()) }
}

const pngSize = (png) => {
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.toString('latin1', 12, 16), 'IHDR')
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}

describe('the web app', () => {
  test('serves its files with the right types', async () => {
    const types = {
      '/': /^text\/html/,
      '/styles.css': /^text\/css/,
      '/app.mjs': /^text\/javascript/,
      '/sw.js': /^text\/javascript/,
      '/manifest.webmanifest': /^application\/manifest\+json/,
      '/icons/icon.svg': /^image\/svg\+xml/,
      '/widgets/ios-scriptable/DayjarWidget.js': /^text\/javascript/,
      '/widgets/macos-menubar/dayjar.5m.sh': /^text\/x-shellscript/,
    }
    for (const [address, type] of Object.entries(types)) {
      assert.match((await load(address)).type, type, address)
    }
  })

  test('has icons in the sizes that the manifest and iOS expect', async () => {
    const manifest = JSON.parse((await load('/manifest.webmanifest')).body)
    for (const { src, sizes, type } of manifest.icons) {
      const icon = await load(src)
      assert.equal(icon.type, type)
      if (type === 'image/png') assert.equal(pngSize(icon.body).join('x'), sizes)
    }
    assert.deepEqual(pngSize((await load('/icons/apple-touch-icon.png')).body), [180, 180])
  })

  test('keeps every module for offline starts', async () => {
    const worker = readFileSync(path.join(webDir, 'sw.js'), 'utf8')
    const shell = worker.match(/const SHELL = \[(.*?)\]/s)[1].match(/'[^']+'/g).map((entry) => entry.slice(1, -1))
    await Promise.all(shell.map(load))
    const modules = readdirSync(webDir, { recursive: true }).filter((file) => file.endsWith('.mjs'))
    assert.ok(modules.length > 0)
    for (const file of modules) assert.ok(shell.includes(`/${file}`), `${file} is missing in sw.js`)
  })

  test('has every text in English and German', async () => {
    globalThis.location = { search: '' }
    const { t } = await import('../web/i18n.mjs')
    const { state } = await import('../web/state.mjs')
    const keysOf = (value, prefix = '') =>
      Object.entries(value).flatMap(([key, item]) =>
        typeof item === 'object' ? keysOf(item, `${prefix}${key}.`) : `${prefix}${key}`,
      )
    state.lang = 'en'
    const english = keysOf(t())
    state.lang = 'de'
    assert.deepEqual(keysOf(t()), english)
  })
})

test('/api/health stays minimal and /api/setup returns the local MCP command', async (t) => {
  const health = JSON.parse((await load('/api/health')).body)
  assert.equal(health.ok, true)
  assert.equal('dataDir' in health, false)
  assert.equal('mcp' in health, false)

  const { mcp } = JSON.parse((await load('/api/setup')).body)
  const forwarded = await fetch(`${baseUrl}/api/setup`, {
    headers: { 'x-forwarded-for': '100.64.0.10' },
  })
  assert.equal((await forwarded.json()).mcp, null)

  store.addMemory({
    date: '2026-12-31',
    title: 'Snow',
    note: 'Snow',
    aiSummary: null,
    promptQuestion: null,
    tone: 'calm',
    source: 'user',
    tags: [],
  })
  const child = spawn(mcp.command, mcp.args, { stdio: ['pipe', 'pipe', 'inherit'] })
  t.after(() => child.kill())
  child.stdin.end(
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'dayjar_list_memories' } })}\n`,
  )
  let output = ''
  for await (const chunk of child.stdout) output += chunk
  const { memories } = JSON.parse(JSON.parse(output).result.content[0].text)
  assert.deepEqual(memories.map(({ title }) => title), ['Snow'])
})

test('the menu bar plugin can be executed', () => {
  const { mode } = statSync(path.join(root, 'widgets/macos-menubar/dayjar.5m.sh'))
  assert.equal(mode & 0o111, 0o111)
})
