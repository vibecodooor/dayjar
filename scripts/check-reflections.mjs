import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempDisposableSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { addDays, parseMemoryInput } from '../src/domain.mjs'
import { createAppServer } from '../src/http-server.mjs'
import { DayjarStore } from '../src/store.mjs'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const temp = mkdtempDisposableSync(path.join(tmpdir(), 'dayjar-reflections-'))
const store = new DayjarStore({ dataDir: temp.path })
let day = '2026-12-31'
const webDir = fileURLToPath(new URL('../web', import.meta.url))
const server = createAppServer({ store, webDir, today: () => day })

try {
  for (let i = 0; i < 365; i++) {
    const date = addDays('2026-01-01', i)
    store.addMemory(parseMemoryInput({ note: 'Morning light.' }, { today: date }))
  }
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  await page.waitForSelector('#kept')
  assert.equal(await page.locator('.jar .slip').count(), 60)
  assert.match(await page.getAttribute('.jar', 'aria-label'), /365/)

  async function editWhileSaving(endpoint, field, nextText) {
    const gate = Promise.withResolvers()
    const pending = page.waitForRequest((req) => req.method() === 'POST' && req.url().includes(endpoint))
    await page.route(`**/api/${endpoint}?*`, (route) => gate.promise.then(() => route.continue()), { times: 1 })
    await page.locator('form').filter({ has: field }).locator('button.button').click()
    await pending
    const previous = await field.elementHandle()
    if (endpoint === 'memories') {
      assert.ok(await page.locator('#tone-proud').isDisabled(), 'Lock the submitted tone until the save finishes')
    }
    await field.fill(nextText)
    const saved = page.waitForResponse((res) => res.request().method() === 'POST' && res.url().includes(endpoint))
    gate.resolve()
    assert.ok((await saved).ok())
    await previous.waitForElementState('hidden')
    assert.ok(await field.isVisible(), 'A newer draft must stay visible')
    assert.equal(await field.inputValue(), nextText)
  }

  await page.click('#draw')
  await page.click('[data-tab="jar"]')
  await page.waitForSelector('#search')
  await page.waitForTimeout(1000)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.click('[data-tab="today"]')
  await page.waitForSelector('#add-another')
  assert.ok(await page.locator('#add-summary').isVisible(), 'Allow a first summary after a free entry')
  await page.click('#add-summary')
  await page.waitForSelector('#summary-text')
  await page.reload()
  await page.click('#add-another')
  const note = page.locator('#note')
  await note.fill('The last sunset.')
  await editWhileSaving('memories', note, 'The last walk.')
  assert.equal(store.getTodaySnapshot(day).entries[0].note, 'The last sunset.')
  assert.ok(await page.locator('#tone-proud').isEnabled())
  await note.fill('')
  day = '2027-01-01'
  await page.reload()
  await page.click('#add-summary')
  const summary = page.locator('#summary-text')
  await summary.fill('Erase me')
  await summary.fill('')
  day = '2027-01-02'
  await page.reload()
  await page.click('#add-summary')
  await summary.fill('Breakfast outside.')
  await page.fill('#summary-question', 'What stood out?')
  await editWhileSaving('daily-summary', summary, 'Dinner outside.')
  assert.equal(store.getTodaySnapshot(day).checkIn.aiSummary, 'Breakfast outside.')

  store.addMemory(parseMemoryInput({ note: 'January.' }, { today: day }))
  await page.click('[data-tab="year"]')
  await page.selectOption('#year', '2026')
  await page.getByRole('button', { name: 'Unseal 2026' }).click()
  await page.selectOption('#year', '2027')
  await page.waitForTimeout(850)
  assert.ok(await page.locator('#unseal').isVisible(), 'The next jar must stay sealed')
  await page.selectOption('#year', '2026')
  await page.click('#draw-year')
  await page.selectOption('#year', '2027')
  await page.waitForTimeout(1000)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Full jar, pending saves, summary dates and year switches passed.')
} finally {
  await browser.close()
  server.close()
  store.close()
  temp.remove()
}
