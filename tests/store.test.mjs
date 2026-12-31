import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, afterEach, describe, test } from 'node:test'
import { promisify } from 'node:util'

import {
  parseDailySummaryInput,
  parseMemoryInput,
  parseMemoryPatch,
  parseMemoryRecord,
  parseSampleItems,
} from '../src/domain.mjs'
import { DayjarStore } from '../src/store.mjs'

const today = '2026-12-31'

let dataDir
let store

beforeEach(() => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'dayjar-store-'))
  store = new DayjarStore({ dataDir })
})

afterEach(() => {
  store.close()
  rmSync(dataDir, { recursive: true, force: true })
})

const reopen = () => {
  store.close()
  store = new DayjarStore({ dataDir })
}
const add = (input) => store.addMemory(parseMemoryInput(input, { today }))
const summarize = (input) => store.saveDailySummary(parseDailySummaryInput(input, { today }))
const titles = (query) => store.listMemories(query).memories.map((memory) => memory.title)

describe('memories', () => {
  test('survive a restart', () => {
    const memory = add({ note: 'Tea on the balcony.', tone: 'grateful', tags: ['tea'] })
    assert.equal(memory.year, 2026)
    reopen()
    assert.deepEqual(store.getMemoryById(memory.id), memory)
  })

  test('can be edited, and a missing one reports null', () => {
    const { id } = add({ note: 'Tea.' })
    store.updateMemory(id, parseMemoryPatch({ note: 'Coffee.', tone: 'spark' }))
    const { note, title, tone } = store.getMemoryById(id)
    assert.deepEqual({ note, title, tone }, { note: 'Coffee.', title: 'Coffee', tone: 'spark' })
    assert.equal(store.updateMemory('missing', { tone: 'calm' }), null)
    assert.equal(store.deleteMemory('missing'), null)
  })

  test('a deleted memory comes back unchanged, however often it is restored, without overwriting newer edits', () => {
    const memory = add({ note: 'Tea.', promptQuestion: 'What helped?', aiSummary: 'A day.' })
    const deleted = store.deleteMemory(memory.id)
    assert.equal(store.getMemoryById(memory.id), null)
    store.restoreMemory(parseMemoryRecord(deleted))
    store.updateMemory(memory.id, parseMemoryPatch({ note: 'Oolong tea.' }))
    const restored = store.restoreMemory(parseMemoryRecord(deleted))
    assert.equal(restored.note, 'Oolong tea.')
    assert.equal(store.getMemoryById(memory.id).note, 'Oolong tea.')
  })

  test('filter by year, month, tone and limit', () => {
    add({ note: 'One', date: '2025-03-01' })
    add({ note: 'Two', date: '2026-03-01', tone: 'proud' })
    add({ note: 'Three', date: '2026-04-01', tone: 'proud' })
    assert.deepEqual(titles(), ['Three', 'Two', 'One'])
    assert.deepEqual(titles({ year: 2026 }), ['Three', 'Two'])
    assert.deepEqual(titles({ month: 3 }), ['Two', 'One'])
    assert.deepEqual(titles({ tone: 'proud', month: 4 }), ['Three'])
    const limited = store.listMemories({ limit: 1 })
    assert.equal(limited.memories.length, 1)
    assert.equal(limited.total, 3)
    assert.deepEqual(limited.years, [2026, 2025])
  })

  test('a limited list keeps the newest first and counts every match', () => {
    for (const date of ['2025-03-01', '2026-03-01', '2026-03-02', '2026-04-01']) {
      add({ note: `Early ${date}`, date, tone: 'proud' })
      add({ note: `Late ${date}`, date, tone: 'proud' })
    }
    add({ note: 'Calm', date: '2026-03-03', tone: 'calm' })
    const list = (query) => {
      const { memories, total } = store.listMemories(query)
      return [memories.map(({ note }) => note), total]
    }
    assert.deepEqual(list({ limit: 3 }), [['Late 2026-04-01', 'Early 2026-04-01', 'Calm'], 9])
    assert.deepEqual(list({ year: 2026, limit: 1 }), [['Late 2026-04-01'], 7])
    assert.deepEqual(list({ month: 3, tone: 'proud', limit: 3 }), [
      ['Late 2026-03-02', 'Early 2026-03-02', 'Late 2026-03-01'],
      6,
    ])
    assert.deepEqual(list({ search: 'early', limit: 1 }), [['Early 2026-04-01'], 4])
    assert.deepEqual(list({ year: 2024, limit: 5 }), [[], 0])
    assert.equal(list({ limit: 50 })[0].length, 9)
  })

  test('search ignores case and accents and treats % as text', () => {
    add({ note: 'Übung macht müde' })
    add({ note: 'Battery at 100% again', tags: ['Phone'] })
    assert.deepEqual(titles({ search: 'übung' }), ['Übung macht müde'])
    assert.deepEqual(titles({ search: 'UBUNG' }), ['Übung macht müde'])
    assert.deepEqual(titles({ search: '%' }), ['Battery at 100% again'])
    assert.deepEqual(titles({ search: 'phone' }), ['Battery at 100% again'])
    assert.deepEqual(titles({ search: 'nothing' }), [])
  })

  test('drawing respects the year and avoids the last slip', () => {
    assert.equal(store.drawRandomMemory(), null)
    const first = add({ note: 'One', date: '2025-01-01' })
    assert.equal(store.drawRandomMemory({ year: 2026 }), null)
    assert.equal(store.drawRandomMemory({ excludeId: first.id }).id, first.id)
    const second = add({ note: 'Two' })
    for (let i = 0; i < 20; i += 1) {
      assert.equal(store.drawRandomMemory({ excludeId: first.id }).id, second.id)
    }
    assert.equal(store.drawRandomMemory({ year: 2025 }).id, first.id)
  })
})

describe('today', () => {
  test('saving a summary twice keeps the latest one', () => {
    summarize({ summary: 'Morning.', question: 'First?' })
    summarize({ summary: 'Evening.', question: 'Second?', lang: 'de' })
    const snapshot = store.getTodaySnapshot(today)
    assert.equal(snapshot.kind, 'prompt_waiting')
    assert.equal(snapshot.checkIn.promptQuestion, 'Second?')
    assert.equal(snapshot.checkIn.language, 'de')
  })

  test('the streak runs across the new year while the jar count starts over', () => {
    add({ note: 'One', date: '2026-12-30' })
    add({ note: 'Two', date: '2026-12-31' })
    const open = store.getTodaySnapshot('2027-01-01')
    assert.equal(open.kind, 'awaiting_summary')
    assert.equal(open.streakDays, 2)
    assert.equal(open.jarCount, 0)
    add({ note: 'Three', date: '2027-01-01' })
    const kept = store.getTodaySnapshot('2027-01-01')
    assert.equal(kept.streakDays, 3)
    assert.equal(kept.jarCount, 1)
  })

  test('the widget shows what matters in each state', () => {
    assert.equal(store.getWidgetPayload(today, 'de').headline, 'Was möchtest du von heute behalten?')
    summarize({ summary: 'A day.', question: 'What stayed?' })
    assert.equal(store.getWidgetPayload(today).headline, 'What stayed?')
    add({ note: 'The walk.' })
    const kept = store.getWidgetPayload(today)
    assert.equal(kept.kind, 'kept')
    assert.equal(kept.headline, 'The walk')
    assert.equal(kept.jarCount, 1)
  })
})

describe('samples', () => {
  test('fill a new jar and leave today open', () => {
    for (const day of ['2027-01-01', '2028-02-29', today]) {
      const dir = mkdtempSync(path.join(tmpdir(), 'dayjar-seed-'))
      const fresh = new DayjarStore({ dataDir: dir })
      assert.equal(fresh.seedIfFresh(day), true)
      const { memories, sampleCount } = fresh.listMemories()
      assert.equal(sampleCount, 14)
      assert.ok(memories.every((memory) => memory.isSample && memory.date < day))
      assert.ok(new Set(memories.map((memory) => memory.date.slice(0, 7))).size >= 6)
      assert.equal(fresh.getTodaySnapshot(day).kind, 'prompt_waiting')
      fresh.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('never return after being cleared', () => {
    store.seedIfFresh(today)
    store.clearSamples()
    assert.equal(store.seedIfFresh(today), false)
    reopen()
    assert.equal(store.seedIfFresh('2027-01-01'), false)
    assert.equal(store.listMemories().total, 0)
    assert.equal(store.getTodaySnapshot(today).kind, 'awaiting_summary')
  })

  test('do not appear in a jar that already holds something', () => {
    summarize({ summary: 'A day.', question: 'What stayed?' })
    assert.equal(store.seedIfFresh(today), false)
    assert.equal(store.listMemories().total, 0)
  })

  test('clear and undo leave the user’s own memories alone', () => {
    store.seedIfFresh(today)
    const before = store.listMemories().memories
    const own = add({ note: 'Mine.' })
    const cleared = store.clearSamples()
    assert.equal(cleared.memories.length, 14)
    assert.equal(cleared.checkIns.length, 1)
    assert.deepEqual(store.listMemories().memories, [own])

    const items = parseSampleItems(JSON.parse(JSON.stringify(cleared)))
    assert.deepEqual(items, cleared)
    assert.deepEqual(store.restoreSamples(items), { sampleCount: 14 })
    store.restoreSamples(items)
    assert.deepEqual(store.listMemories().memories, [own, ...before])
  })

  test('a real summary replaces the sample one and survives clear and undo', () => {
    store.seedIfFresh(today)
    const cleared = store.clearSamples()
    const real = summarize({ summary: 'My day.', question: 'Mine?' })
    store.restoreSamples(cleared)
    assert.deepEqual(store.getTodaySnapshot(today).checkIn, real)
    assert.equal(store.clearSamples().checkIns.length, 0)
    assert.deepEqual(store.getTodaySnapshot(today).checkIn, real)
  })

  test('an edited sample becomes the user’s own', () => {
    store.seedIfFresh(today)
    const edited = store.updateMemory('sample-01', parseMemoryPatch({ title: 'Mein Titel' }), 'de')
    assert.match(edited.note, /^Ich bin zwei Stationen früher/)
    const cleared = store.clearSamples()
    store.restoreSamples(cleared)
    store.clearSamples()
    assert.deepEqual(store.listMemories().memories, [edited])
  })

  test('read in English and German, including search and review', () => {
    store.seedIfFresh(today)
    assert.equal(store.listMemories({ search: 'balkon', lang: 'de' }).total, 1)
    assert.equal(store.listMemories({ search: 'balkon', lang: 'en' }).total, 0)
    assert.equal(store.listMemories({ search: 'balkon', lang: 'de', limit: 1 }).memories.length, 1)
    const english = store.listMemories({ lang: 'en' }).memories
    const german = store.listMemories({ lang: 'de' }).memories
    english.forEach((memory, index) => {
      assert.equal(memory.id, german[index].id)
      assert.notEqual(memory.title, german[index].title)
      assert.notEqual(memory.note, german[index].note)
      assert.equal(memory.promptQuestion === null, german[index].promptQuestion === null)
    })
    assert.equal(store.getTodaySnapshot(today, 'de').checkIn.language, 'de')
    assert.match(store.getYearMarkdown(2026, { lang: 'de' }), /Der längere Heimweg/)
  })

  test('can be left out of lists and reviews', () => {
    store.seedIfFresh(today)
    add({ note: 'Mine.' })
    assert.equal(store.listMemories({ includeSamples: false }).total, 1)
    assert.equal(store.listMemories({ includeSamples: false, limit: 1 }).total, 1)
    assert.equal(store.listMemories({ limit: 1 }).total, 15)
    assert.equal(store.getYearReview(2026, { includeSamples: false }).totalMemories, 1)
    assert.equal(store.getYearReview(2026).totalMemories, 15)
  })
})

test('two open stores share one jar', () => {
  const other = new DayjarStore({ dataDir })
  assert.equal(store.seedIfFresh(today), true)
  assert.equal(other.seedIfFresh(today), false)
  const memory = add({ note: 'From the browser.' })
  assert.deepEqual(other.getMemoryById(memory.id), memory)
  other.close()
})

test('processes that create the same jar together all succeed and seed it once', async () => {
  const script = `
    const { DayjarStore } = await import(process.argv[1])
    const store = new DayjarStore({ dataDir: process.argv[2] })
    const seeded = store.seedIfFresh('${today}')
    console.log(JSON.stringify([seeded, store.listMemories().total]))
    store.close()
  `
  const storeUrl = new URL('../src/store.mjs', import.meta.url).href
  const openJar = async (dir) => {
    const args = ['--input-type=module', '-e', script, storeUrl, dir]
    const { stdout } = await promisify(execFile)(process.execPath, args)
    return JSON.parse(stdout)
  }
  for (const name of ['a', 'b', 'c', 'd']) {
    const dir = path.join(dataDir, name)
    const results = await Promise.all(Array.from({ length: 6 }, () => openJar(dir)))
    assert.equal(results.filter(([seeded]) => seeded).length, 1)
    assert.ok(results.every(([, total]) => total === 14))
  }
})
