import { api, apiUrl } from '../api.mjs'
import { h, renderInto } from '../dom.mjs'
import { TONES, dateRange, monthName, shortDate, t } from '../i18n.mjs'
import { createJar } from '../jar.mjs'
import { toneDot } from '../parts.mjs'
import { session } from '../state.mjs'
import { showToast } from '../toast.mjs'
import { loadYear } from './library.mjs'
import { yearSelect } from './year-select.mjs'

const LID_MS = 700

export function createYearView({ openMemory }) {
  const root = h('section')
  let library
  let review
  let latest = 0

  const openById = (id, options) =>
    openMemory(
      library.memories.find((memory) => memory.id === id),
      options,
    )
  const jar = createJar({
    onOpen: (id) => openById(id),
    label: (memory) => `${shortDate(memory.date)}, ${memory.title}`,
  })
  const jarBox = h('div', { class: 'jar-box' }, jar.element)

  const ghostYear = () => h('div', { class: 'ghost-year', 'aria-hidden': 'true' }, library.year)

  const range = () =>
    h('p', { class: 'small number' }, dateRange(review.firstDate, review.lastDate))

  async function unseal() {
    const { year } = library
    jar.setLid('open')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await new Promise((resolve) => setTimeout(resolve, LID_MS))
    }
    session.unsealed.add(year)
    if (library.year !== year || !root.isConnected) return
    render()
    window.scrollTo({ top: 0 })
    root.querySelector('h1').focus({ preventScroll: true })
  }

  function renderSealed() {
    renderInto(
      root,
      h(
        'div',
        { class: 'sealed' },
        ghostYear(),
        jarBox,
        h('h1', { class: 'display number' }, t().memories(review.totalMemories)),
        range(),
        h(
          'button',
          { type: 'button', id: 'unseal', class: 'button', onclick: unseal },
          t().unseal(library.year),
        ),
        yearSelect(library.options, library.year, load),
      ),
    )
  }

  function renderEmpty() {
    renderInto(
      root,
      h(
        'div',
        { class: 'sealed' },
        ghostYear(),
        jarBox,
        h('h1', { class: 'title' }, t().emptyYear(library.year)),
        h('a', { class: 'button', href: '#/today' }, t().writeFirst),
        yearSelect(library.options, library.year, load),
      ),
    )
  }

  let drawing = false
  async function draw() {
    if (drawing) return
    drawing = true
    try {
      const { year } = library
      const { memory } = await api.draw({ year })
      if (!memory || library.year !== year || !root.isConnected) return
      await jar.lift(memory.id)
      if (library.year === year && root.isConnected) openMemory(memory, { year })
    } catch (error) {
      showToast(t().offline, t().retry, draw)
      if (!error.reason) throw error
    } finally {
      drawing = false
    }
  }

  const stat = (label, value, unit) =>
    h(
      'div',
      {},
      h('dt', { class: 'small' }, label),
      h('dd', { class: 'counter number' }, h('span', { class: 'display' }, value), unit && h('small', {}, unit)),
    )

  function monthBars() {
    const most = Math.max(...review.monthlyCounts.map(({ count }) => count))
    return h(
      'ol',
      { class: 'months number' },
      review.monthlyCounts.map(({ month, count }) => {
        const bar = h(
          'div',
          { class: 'month-bar', 'data-empty': count === 0, 'aria-hidden': 'true' },
          count > 0 && h('span', {}, count),
          h('i'),
        )
        bar.style.setProperty('--share', count / most)
        return h(
          'li',
          {},
          bar,
          h('span', { 'aria-hidden': 'true' }, monthName(month, 'narrow')),
          h('span', { class: 'sr-only' }, `${monthName(month)}: ${count}`),
        )
      }),
    )
  }

  const section = (title, content) =>
    h('section', { class: 'stack' }, h('h2', { class: 'small' }, title), content)

  const tonePills = () =>
    h(
      'ul',
      { class: 'pills' },
      TONES.filter((tone) => review.toneCounts[tone] > 0).map((tone) =>
        h(
          'li',
          { class: 'pill' },
          toneDot(tone),
          t().tones[tone],
          h('span', { class: 'number' }, review.toneCounts[tone]),
        ),
      ),
    )

  const themePills = () =>
    h(
      'ul',
      { class: 'pills' },
      review.topThemes.map(({ tag, count }) =>
        h('li', { class: 'pill' }, tag, h('span', { class: 'number' }, count)),
      ),
    )

  const answers = () =>
    h(
      'ul',
      { class: 'answers' },
      review.promptMoments.map(({ memoryId, date, question, answer }) =>
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', onclick: () => openById(memoryId) },
            h('span', { class: 'small number' }, shortDate(date)),
            h('span', { class: 'title' }, question),
            h('span', { class: 'clamp' }, answer),
          ),
        ),
      ),
    )

  const exportLink = (format, text) =>
    h(
      'a',
      {
        class: 'link',
        href: apiUrl('/api/review/export', { year: library.year, format }),
        download: true,
      },
      text,
    )

  function renderReview() {
    const picker = yearSelect(library.options, library.year, load)
    renderInto(
      root,
      h(
        'div',
        { class: 'panes' },
        h(
          'div',
          { class: 'pane pane-fixed' },
          h(
            'div',
            { class: 'year-stage' },
            ghostYear(),
            jarBox,
            h('h1', { class: picker ? 'sr-only' : 'display number', tabindex: -1 }, library.year),
            picker,
            range(),
            h(
              'button',
              { type: 'button', id: 'draw-year', class: 'button', onclick: draw },
              t().drawFrom(library.year),
            ),
            h(
              'div',
              { class: 'row exports' },
              exportLink('md', t().booklet),
              exportLink('json', t().json),
            ),
          ),
        ),
        h(
          'div',
          { class: 'year-sections' },
          h(
            'dl',
            { class: 'stats' },
            stat(t().slipsKept, review.totalMemories),
            stat(t().activeDays, review.activeDays),
            stat(t().longestStreak, review.longestStreak, t().dayUnit(review.longestStreak)),
          ),
          section(t().byMonth, monthBars()),
          section(t().tone, tonePills()),
          review.topThemes.length > 0 && section(t().themes, themePills()),
          review.promptMoments.length > 0 && section(t().questions, answers()),
        ),
      ),
    )
  }

  function render() {
    const { year, memories, total } = library
    const unsealed = session.unsealed.has(year)
    jar.setMemories(memories, t().jarOf(memories.length, year))
    jar.setSeal(total > 0 ? year : null)
    jar.setLid(unsealed && total > 0 ? 'open' : 'closed')
    jar.setInteractive(unsealed && total > 0)
    if (total === 0) renderEmpty()
    else if (unsealed) renderReview()
    else renderSealed()
  }

  async function load() {
    const request = (latest += 1)
    const nextLibrary = await loadYear()
    const nextReview = await api.review(nextLibrary.year)
    if (request !== latest) return
    library = nextLibrary
    review = nextReview
    render()
  }

  return { root, load }
}
