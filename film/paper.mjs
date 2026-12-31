// Renders what is written on the sheet, one PNG per film frame, with Dayjar's own stylesheet.
// node film/paper.mjs <out dir>
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch } from './browser.mjs'

const here = import.meta.dirname
const out = process.argv[2]
const beats = JSON.parse(readFileSync(join(here, 'beats.json')))
const css = readFileSync(join(here, '../web/styles.css'), 'utf8')

const QUESTION = 'What would you like to keep from today?'
const NOTE = ['Snow on the last train home.', 'You fell asleep on my shoulder.']
const TONES = ['calm', 'grateful', 'spark', 'tender', 'proud']

const page = `<!doctype html><style>${css}
  html { scrollbar-gutter: auto; background: #fff }
  body { width: 620px; height: 331.4px; overflow: hidden; background: #fff; padding: 0 }
  .sheet-page { position: absolute; inset: 0; padding: 46px 38px 0 }
  .date { height: 20px }
  .question { font-size: 27px; line-height: 34px; margin-top: 6px; white-space: nowrap }
  .box { position: relative; margin-top: 16px; height: 84px }
  .box .input { position: absolute; inset: 0; height: 84px; outline: 2px solid var(--accent); border-color: var(--accent) }
  .written { position: absolute; left: 15px; top: 12px; font-size: 19px; line-height: 30px; transform-origin: 0 0; white-space: pre; color: var(--ink) }
  .caret { display: inline-block; width: 2px; height: 23px; margin: 0 0 -5px 1px; background: var(--accent) }
  .foot { display: flex; align-items: center; justify-content: space-between; margin-top: 18px }
  .foot .button { font-size: 16px; min-height: 46px; padding: 10px 26px; transition: none }
  .foot .tones { width: 300px }
  .tone .dot { transition: none }
</style>
<div class="sheet-page">
  <p class="small number date">January 1, 2027</p>
  <h1 class="display question">${QUESTION}</h1>
  <div class="box"><div class="input chrome"></div><div class="written"></div></div>
  <div class="foot chrome">
    <button class="button">Fold into jar</button>
    <div class="tones">${TONES.map(
      (tone) =>
        `<label class="tone" data-tone="${tone}"><input type="radio" name="tone" ${tone === 'tender' ? 'checked' : ''}><i class="dot"></i>${tone[0].toUpperCase()}${tone.slice(1)}</label>`,
    ).join('')}</div>
  </div>
</div>`

/** The number of letters on the page at each frame. People pause between sentences. */
function lettersAt(frame) {
  const total = NOTE.join('').length
  const pause = 0.14
  const t = Math.min(1, Math.max(0, (frame - beats.typingStart) / (beats.typingEnd - beats.typingStart)))
  const first = NOTE[0].length
  const split = (1 - pause) * (first / total)
  if (t < split) return Math.round((t / split) * first)
  if (t < split + pause) return first
  return first + Math.round(((t - split - pause) / (1 - split - pause)) * (total - first))
}

const ease = (frame, start, end) => {
  const x = Math.min(1, Math.max(0, (frame - start) / (end - start)))
  return x * x * x * (x * (x * 6 - 15) + 10)
}

mkdirSync(out, { recursive: true })
const browser = await launch()

const strip = await browser.newPage({ viewport: { width: 224, height: 320 }, deviceScaleFactor: 4 })
await strip.setContent(
  `<style>body{margin:0;background:#fff;display:grid;place-items:center;height:320px;font:88px/1 Optima,Georgia,serif;font-variant-numeric:tabular-nums;color:#152b2d}</style>2027`,
)
await strip.screenshot({ path: join(out, 'seal.png') })

const tab = await browser.newPage({ viewport: { width: 620, height: 331 }, deviceScaleFactor: 5 })
await tab.setContent(page)
await tab.evaluate(() => document.fonts.ready)

const LAST = beats.foldAcross + 4
for (let frame = 0; frame <= LAST; frame += 1) {
  const letters = lettersAt(frame)
  const lines =
    letters <= NOTE[0].length
      ? [NOTE[0].slice(0, letters)]
      : [NOTE[0], NOTE[1].slice(0, letters - NOTE[0].length)]
  const typing = frame >= beats.typingStart && frame < beats.typingEnd
  await tab.evaluate(
    ({ lines, caret, pressed, gone }) => {
      const written = document.querySelector('.written')
      written.textContent = lines.join('\n')
      const mark = document.createElement('i')
      mark.className = 'caret'
      mark.style.opacity = caret
      written.append(mark)
      // Once the note is folded, only the writing stays on the paper.
      written.style.transform = `translate(${-15 * gone}px, ${36 * gone}px) scale(${1 + 0.34 * gone})`
      document.querySelector('.date').style.transform = `translateY(${30 * gone}px)`
      document.querySelector('.question').style.transform = `translateY(${30 * gone}px)`
      for (const part of document.querySelectorAll('.chrome')) part.style.opacity = 1 - Math.min(1, gone * 1.6)
      const button = document.querySelector('.button')
      button.style.transform = `scale(${1 - 0.05 * pressed})`
      button.style.background = pressed > 0.3 ? 'var(--accent-strong)' : ''
      if (lines[0] === '') button.setAttribute('disabled', '')
      else button.removeAttribute('disabled')
    },
    {
      lines,
      caret: (typing || Math.floor(frame / 15) % 2 === 0 ? 1 : 0) * (frame < beats.press ? 1 : 0),
      pressed: ease(frame, beats.press, beats.press + 4) * (1 - ease(frame, beats.press + 5, beats.press + 11)),
      gone: ease(frame, beats.chromeOut, beats.foldAcross),
    },
  )
  await tab.screenshot({ path: join(out, `paper_${String(frame).padStart(4, '0')}.png`) })
}
await browser.close()
