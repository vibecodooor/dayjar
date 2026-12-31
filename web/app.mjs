import { createConnectSheet } from './connect-sheet.mjs'
import { h, icon } from './dom.mjs'
import { t } from './i18n.mjs'
import { createMemorySheet } from './memory-sheet.mjs'
import { save, state } from './state.mjs'
import { createArchiveView } from './views/archive.mjs'
import { createTodayView } from './views/today.mjs'
import { createYearView } from './views/year.mjs'

const REFRESH_MS = 60_000
const TABS = ['today', 'jar', 'year']
const LANGUAGES = [
  ['en', 'English'],
  ['de', 'Deutsch'],
]

const main = document.querySelector('main')
const topActions = document.querySelector('.top-actions')
const nav = document.querySelector('.tabs')

let current
const scrollPositions = {}
const loadView = () => views[current].load()

const openMemory = createMemorySheet({ onChanged: loadView })
const openConnect = createConnectSheet()
const views = {
  today: createTodayView({ openMemory, onChanged: loadView }),
  jar: createArchiveView({ openMemory }),
  year: createYearView({ openMemory }),
}

const tabFromAddress = () => {
  const name = location.hash.replace(/^#\/?/, '')
  return TABS.includes(name) ? name : 'today'
}

function showOffline() {
  main.replaceChildren(
    h(
      'div',
      { class: 'empty' },
      h('h1', { class: 'display' }, t().offline),
      h('p', {}, t().startIt),
      h('button', { type: 'button', class: 'button', onclick: showView }, t().retry),
    ),
  )
}

async function showView() {
  const name = tabFromAddress()
  const isSwitch = current !== name
  if (current && isSwitch) scrollPositions[current] = window.scrollY
  current = name
  markCurrentTab()
  try {
    await loadView()
  } catch (error) {
    if (!error.reason) throw error
    if (current === name) showOffline()
    return
  }
  if (current !== name || main.firstElementChild === views[name].root) return
  main.replaceChildren(views[name].root)
  if (isSwitch) window.scrollTo(0, scrollPositions[name] ?? 0)
}

/** Picks up a summary that an AI saved while the page was open, and the change of day. */
function refreshQuietly() {
  if (document.hidden || document.querySelector('dialog[open]')) return
  if (current === 'today' && views.today.canRefresh()) showView()
}

function renderNav() {
  nav.setAttribute('aria-label', t().views)
  nav.replaceChildren(
    ...TABS.map((name) =>
      h(
        'a',
        { href: `#/${name}`, 'data-tab': name },
        icon(name),
        t().tabs[name],
      ),
    ),
  )
}

function markCurrentTab() {
  for (const link of nav.children) {
    if (link.dataset.tab === current) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

function renderTop() {
  document.documentElement.lang = state.lang
  topActions.replaceChildren(
    h(
      'div',
      { class: 'language' },
      LANGUAGES.map(([lang, name]) =>
        h(
          'button',
          {
            type: 'button',
            lang,
            'aria-label': name,
            'aria-pressed': String(state.lang === lang),
            onclick: () => setLanguage(lang),
          },
          lang.toUpperCase(),
        ),
      ),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'icon-button connect',
        'aria-label': t().connect,
        onclick: () => openConnect(),
      },
      icon('connect'),
      h('span', {}, t().connect),
    ),
  )
}

function setLanguage(lang) {
  if (state.lang === lang) return
  state.lang = lang
  save()
  renderTop()
  renderNav()
  topActions.querySelector(`[lang="${lang}"]`).focus()
  showView()
}

window.addEventListener('hashchange', showView)
document.addEventListener('visibilitychange', refreshQuietly)
setInterval(refreshQuietly, REFRESH_MS)

renderTop()
renderNav()
showView()

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js')
