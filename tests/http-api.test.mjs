import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { createAppServer } from '../src/http-server.mjs'
import { DayjarStore } from '../src/store.mjs'

const today = '2026-12-31'
const cliPath = fileURLToPath(new URL('../src/cli.mjs', import.meta.url))

let root
let store
let server
let baseUrl

async function start(options = {}) {
  store = new DayjarStore({ dataDir: path.join(root, 'data') })
  server = createAppServer({
    store,
    webDir: path.join(root, 'web'),
    today: () => today,
    ...options,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
}

async function stop() {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  store.close()
}

beforeEach(async () => {
  root = mkdtempSync(path.join(tmpdir(), 'dayjar-http-'))
  await start()
})

afterEach(async () => {
  await stop()
  rmSync(root, { recursive: true, force: true })
})

async function api(method, address, body, headers = {}) {
  const response = await fetch(baseUrl + address, {
    method,
    headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, headers: response.headers, data: await response.json() }
}

/** Sends the path as written. `fetch` would resolve `..` before sending. */
async function rawGet(address, headers = {}) {
  const { hostname, port } = new URL(baseUrl)
  const request = http.get({ hostname, port, path: address, headers })
  const [response] = await once(request, 'response')
  let body = ''
  for await (const chunk of response) body += chunk
  return { status: response.statusCode, headers: response.headers, body }
}

describe('a day in the jar', () => {
  test('from the first summary to the year booklet', async () => {
    store.seedIfFresh(today)
    const seeded = (await api('GET', '/api/today')).data
    assert.equal(seeded.kind, 'prompt_waiting')
    assert.equal(seeded.sampleCount, 14)

    const summary = { summary: 'You repaired the bike.', question: 'What felt good?' }
    assert.equal((await api('POST', '/api/daily-summary', summary)).status, 200)
    assert.equal((await api('POST', '/api/daily-summary', summary)).status, 200)
    const waiting = (await api('GET', '/api/today')).data
    assert.equal(waiting.kind, 'prompt_waiting')
    assert.equal(waiting.checkIn.promptQuestion, 'What felt good?')
    assert.equal(waiting.checkIn.isSample, false)

    const added = await api('POST', '/api/memories', {
      note: 'The first ride around the block.',
      tone: 'proud',
      promptQuestion: 'What felt good?',
      tags: ['bike'],
    })
    assert.equal(added.status, 201)
    const { memory } = added.data
    const kept = (await api('GET', '/api/today')).data
    assert.equal(kept.kind, 'kept')
    assert.deepEqual(kept.entries, [memory])
    assert.equal(kept.weekRhythm.at(-1).kept, true)

    const deleted = await api('DELETE', `/api/memories/${memory.id}`)
    assert.deepEqual(deleted.data, { memory })
    assert.equal((await api('GET', '/api/today')).data.kind, 'prompt_waiting')
    assert.equal((await api('DELETE', `/api/memories/${memory.id}`)).status, 404)
    assert.deepEqual((await api('POST', '/api/memories/restore', deleted.data)).data, { memory })
    assert.equal((await api('GET', '/api/today')).data.kind, 'kept')

    const cleared = await api('POST', '/api/samples/clear?lang=de')
    assert.equal(cleared.data.memories.length, 14)
    assert.deepEqual((await api('GET', '/api/memories')).data.memories, [memory])
    assert.deepEqual((await api('POST', '/api/samples/restore', cleared.data)).data, { sampleCount: 14 })
    await api('POST', '/api/samples/clear')

    await stop()
    await start()
    assert.equal(store.seedIfFresh(today), false)
    const reloaded = (await api('GET', '/api/memories')).data
    assert.deepEqual(reloaded, { memories: [memory], total: 1, years: [2026], sampleCount: 0 })

    const widget = (await api('GET', '/api/widget?lang=de')).data
    assert.equal(widget.kind, 'kept')
    assert.equal(widget.headline, 'The first ride around the block')
    assert.equal(widget.jarCount, 1)
    assert.equal(widget.url, baseUrl)

    const review = (await api('GET', '/api/review?year=2026')).data
    assert.equal(review.totalMemories, 1)
    assert.equal(review.promptMoments[0].answer, memory.note)

    const markdown = await rawGet('/api/review/export?year=2026&lang=de')
    assert.equal(markdown.headers['content-disposition'], 'attachment; filename="dayjar-2026.md"')
    assert.match(markdown.body, /### 31\. Dezember: The first ride around the block/)
    const keepsake = JSON.parse((await rawGet('/api/review/export?format=json')).body)
    assert.deepEqual(keepsake, { review, memories: [memory] })
  })

  test('edits, filters and draws memories', async () => {
    const { memory } = (await api('POST', '/api/memories', { note: 'Tea.' })).data
    const patched = await api('PATCH', `/api/memories/${memory.id}`, { tone: 'spark', tags: ['x'] })
    assert.equal(patched.data.memory.tone, 'spark')
    assert.equal((await api('GET', '/api/memories?tone=spark&month=12')).data.total, 1)
    assert.equal((await api('GET', '/api/memories?tone=calm')).data.total, 0)
    assert.equal((await api('GET', '/api/memories?search=TEA')).data.total, 1)
    const drawn = await api('GET', '/api/memories/draw?year=2026')
    assert.deepEqual(drawn.data.memory, patched.data.memory)
    assert.equal((await api('GET', '/api/memories/draw?year=2020')).data.memory, null)
    assert.equal((await api('PATCH', '/api/memories/missing', { tone: 'calm' })).status, 404)
  })
})

describe('the calendar reminder', () => {
  test('uses the requested time and the address of the caller', async () => {
    const reminder = await rawGet('/api/reminder.ics?hour=7&minute=5&lang=de')
    assert.equal(reminder.status, 200)
    assert.match(reminder.headers['content-type'], /^text\/calendar/)
    assert.match(reminder.body, /DTSTART:\d{8}T070500\r\n/)
    assert.match(reminder.body, /SUMMARY:Abendreflexion\r\n/)
    assert.ok(reminder.body.includes(`URL:${baseUrl}\r\n`))
    assert.match((await rawGet('/api/reminder.ics')).body, /T210000\r\n/)
    assert.equal((await rawGet('/api/reminder.ics?hour=24')).status, 400)
  })

  test('prefers the configured public address', async () => {
    await stop()
    await start({ publicUrl: 'https://jar.example/' })
    assert.equal((await api('GET', '/api/widget')).data.url, 'https://jar.example')
  })
})

describe('errors', () => {
  test('bad input is a 400 that names the field', async () => {
    const cases = [
      ['GET', '/api/today?date=2026-02-30', undefined, 'date'],
      ['GET', '/api/memories?year=soon', undefined, 'year'],
      ['GET', '/api/review/export?format=pdf', undefined, 'format'],
      ['POST', '/api/memories', {}, 'note'],
      ['POST', '/api/daily-summary', { summary: 'x' }, 'question'],
      ['POST', '/api/memories/restore', { memory: { id: '../x', note: 'x', date: today } }, 'id'],
      ['POST', '/api/samples/restore', { memories: 'x' }, 'memories'],
    ]
    for (const [method, address, body, field] of cases) {
      const { status, data } = await api(method, address, body)
      assert.equal(status, 400, address)
      assert.equal(data.field, field, address)
      assert.ok(data.error)
    }
    for (const body of [null, [], 'text']) {
      assert.equal((await api('POST', '/api/memories', body)).status, 400)
      assert.equal((await api('POST', '/api/memories/restore', body)).status, 400)
    }
    const broken = await fetch(`${baseUrl}/api/memories`, { method: 'POST', body: '{broken' })
    assert.equal(broken.status, 400)
  })

  test('the user’s own memories cannot be passed off as samples', async () => {
    const { memory } = (await api('POST', '/api/memories', { note: 'Mine.' })).data
    const response = await api('POST', '/api/samples/restore', { memories: [memory], checkIns: [] })
    assert.equal(response.status, 400)
  })

  test('unknown addresses are 404 and wrong methods are 405 with Allow', async () => {
    assert.equal((await api('GET', '/api/nope')).status, 404)
    assert.equal((await api('GET', '/api')).status, 404)
    const wrong = await api('DELETE', '/api/memories/draw')
    assert.equal(wrong.status, 405)
    assert.equal(wrong.headers.get('allow'), 'GET, HEAD')
    assert.equal((await api('POST', '/index.html')).status, 405)
  })

  test('an oversized body is a 413 the client can read', async () => {
    const { status, data } = await api('POST', '/api/memories', { note: 'x'.repeat(2_000_000) })
    assert.equal(status, 413)
    assert.match(data.error, /256 KB/)
    assert.equal((await api('GET', '/api/health')).data.ok, true)
  })

  test('another website cannot write to the jar', async () => {
    const write = (origin) => api('POST', '/api/memories', { note: 'Hi.' }, { origin })
    assert.equal((await write('https://evil.example')).status, 403)
    assert.equal((await write('null')).status, 403)
    assert.equal((await write(baseUrl)).status, 201)
  })
})

describe('static files', () => {
  beforeEach(() => {
    mkdirSync(path.join(root, 'web', 'icons'), { recursive: true })
    writeFileSync(path.join(root, 'web', 'index.html'), '<h1>Jar</h1>')
    writeFileSync(path.join(root, 'web', 'app.webmanifest'), '{}')
    writeFileSync(path.join(root, 'web', 'app.mjs'), 'export {}')
    writeFileSync(path.join(root, 'secret.txt'), 'secret')
  })

  test('are served with their type', async () => {
    const index = await rawGet('/?lang=de')
    assert.equal(index.body, '<h1>Jar</h1>')
    assert.equal(index.headers['content-type'], 'text/html; charset=utf-8')
    assert.match((await rawGet('/app.webmanifest')).headers['content-type'], /^application\/manifest\+json/)
    assert.match((await rawGet('/app.mjs')).headers['content-type'], /^text\/javascript/)
    const head = await fetch(baseUrl, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(head.headers.get('content-length'), '12')
  })

  test('never leave the web folder', async () => {
    for (const address of [
      '/../secret.txt',
      '/%2e%2e/secret.txt',
      '/%2e%2e%2fsecret.txt',
      '/icons/..%2f..%2fsecret.txt',
      '//../secret.txt',
    ]) {
      const { status, body } = await rawGet(address)
      assert.equal(status, 404, address)
      assert.ok(!body.includes('secret'), address)
    }
    assert.equal((await rawGet('/%zz')).status, 400)
    assert.equal((await rawGet('/a%00b')).status, 400)
  })

  test('that are missing, or a folder, are a JSON 404', async () => {
    for (const address of ['/nope.css', '/icons', '/icons/', '/index.html/x']) {
      const { status, body } = await rawGet(address)
      assert.equal(status, 404, address)
      assert.ok(JSON.parse(body).error)
    }
    rmSync(path.join(root, 'web'), { recursive: true })
    assert.equal((await rawGet('/')).status, 404)
  })
})

describe('command line', { timeout: 20_000 }, () => {
  const run = (t, args, env = {}) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', cliPath, ...args], {
      env: { ...process.env, DAYJAR_DATA_DIR: path.join(root, 'cli'), ...env },
    })
    t.after(() => child.kill())
    return child
  }

  const collect = async (child) => {
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    const [code] = await once(child, 'close')
    return { code, stdout, stderr }
  }

  test('serve starts with samples and stops cleanly', async (t) => {
    const child = run(t, ['serve', '--port', '0'])
    const finished = collect(child)
    const [line] = await once(child.stdout, 'data')
    const address = String(line).match(/http:\S+/)[0]
    const snapshot = await (await fetch(`${address}/api/today`)).json()
    assert.equal(snapshot.sampleCount, 14)
    child.kill('SIGTERM')
    const { code, stderr } = await finished
    assert.deepEqual({ code, stderr }, { code: 0, stderr: '' })
  })

  test('explains wrong usage and a busy port', async (t) => {
    assert.equal((await collect(run(t, ['--help']))).code, 0)
    for (const args of [['brew'], ['serve', '--port', 'x'], ['serve', '--nope']]) {
      const { code, stderr } = await collect(run(t, args))
      assert.equal(code, 2, args.join(' '))
      assert.match(stderr, /dayjar --help/)
    }
    const busy = await collect(run(t, ['serve'], { PORT: String(server.address().port), HOST: '127.0.0.1' }))
    assert.equal(busy.code, 1)
    assert.match(busy.stderr, /already in use/)
  })
})
