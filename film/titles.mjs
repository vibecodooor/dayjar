// Renders the type that lies over the film, one transparent PNG per frame that has any.
// node film/titles.mjs <cache dir> <out dir>
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch } from './browser.mjs'

const here = import.meta.dirname
const [cache, out] = process.argv.slice(2)
const beats = JSON.parse(readFileSync(join(here, 'beats.json')))
const landed = JSON.parse(readFileSync(join(cache, 'landed.json')))

const page = `<!doctype html><style>
  body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; color: #152b2d;
    font-family: Optima, 'Iowan Old Style', Georgia, serif; -webkit-font-smoothing: antialiased }
  div { position: absolute; white-space: nowrap }
  #hook { left: 170px; top: 330px; font-size: 112px; line-height: 1.1; letter-spacing: -0.015em; white-space: pre }
  #caption { left: 0; right: 0; top: 360px; text-align: center; font-size: 72px; line-height: 1.15; letter-spacing: -0.01em }
  #month { left: 170px; top: 418px; font-size: 104px; line-height: 1.12; letter-spacing: -0.01em }
  #count { left: 174px; top: 548px; font-size: 54px; font-variant-numeric: tabular-nums }
  #count small { font: 400 32px/1 -apple-system, 'SF Pro Text', system-ui, sans-serif; color: #4f5857; margin-left: 0.3em }
  #mark { left: 1010px; top: 196px; font-size: 176px; line-height: 1; letter-spacing: -0.02em }
  #line { left: 1022px; top: 404px; font-size: 50px; line-height: 1.3; white-space: pre }
</style>
<div id="hook">What will
you remember
of 2027?</div>
<div id="caption">One small moment a day.</div>
<div id="month"></div><div id="count"><span></span><small>/ 365</small></div>
<div id="mark">Dayjar</div><div id="line">A memory jar app.
Keep your 2027.</div>`

const ease = (frame, start, end) => {
  const x = Math.min(1, Math.max(0, (frame - start) / (end - start)))
  return x * x * (3 - 2 * x)
}
const inOut = (frame, from, to, fade = 14) =>
  ease(frame, from, from + fade) * (1 - ease(frame, to - fade, to))

/** The first note is day 1, and every slip that lands is one more day. */
const dayAt = (frame) => 1 + landed.filter((at) => at <= frame).length
const monthOf = (day) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2027, 0, day))

mkdirSync(out, { recursive: true })
const browser = await launch()
const tab = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
await tab.setContent(page)
await tab.evaluate(() => document.fonts.ready)

for (let frame = 0; frame < beats.frames; frame += 1) {
  const state = {
    hook: [ease(frame, -6, 6) * (1 - ease(frame, beats.hookOut - 14, beats.hookOut)), 0],
    caption: [inOut(frame, beats.captionIn, beats.captionOut, 8), 0],
    month: [inOut(frame, beats.monthIn, beats.cut, 10), 0],
    count: [inOut(frame, beats.monthIn, beats.cut, 10), 0],
    mark: [ease(frame, beats.wordmark, beats.wordmark + 22), 14 * (1 - ease(frame, beats.wordmark, beats.wordmark + 30))],
    line: [ease(frame, beats.wordmark + 6, beats.wordmark + 20), 0],
  }
  await tab.evaluate(
    ({ state, day, month }) => {
      for (const [id, [opacity, shift]] of Object.entries(state)) {
        const { style } = document.getElementById(id)
        style.opacity = opacity
        style.transform = `translateY(${shift}px)`
      }
      document.getElementById('month').textContent = month
      document.querySelector('#count span').textContent = day
    },
    { state, day: dayAt(frame), month: monthOf(dayAt(frame)) },
  )
  await tab.screenshot({ path: join(out, `title_${String(frame).padStart(4, '0')}.png`), omitBackground: true })
}
await browser.close()
