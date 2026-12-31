import { h, renderInto } from '../dom.mjs'
import { monthName, t } from '../i18n.mjs'
import { foldedSlip, tonePicker } from '../parts.mjs'
import { clearFilters, session } from '../state.mjs'
import { loadYear } from './library.mjs'
import { yearSelect } from './year-select.mjs'

const TYPING_PAUSE_MS = 160

export function createArchiveView({ openMemory }) {
  const controls = h('div', { class: 'pane pane-fixed' })
  const results = h('div', { class: 'stack' })
  const root = h('section', { class: 'panes' }, controls, results)
  let latest = 0
  let typing

  const hasFilters = () => Object.values(session.filters).some(Boolean)

  function filter(change) {
    Object.assign(session.filters, change)
    load()
  }

  function renderControls({ year, options, total }) {
    const { search, tone, month } = session.filters
    const heading = h('h1', { class: 'display number' }, year)
    if (total === 0 && !hasFilters()) {
      renderInto(controls, heading, yearSelect(options, year, load))
      return
    }
    renderInto(
      controls,
      heading,
      h(
        'div',
        { class: 'filters' },
        h('input', {
          class: 'input',
          type: 'search',
          id: 'search',
          'aria-label': t().search(year),
          placeholder: t().search(year),
          maxlength: 200,
          autocomplete: 'off',
          value: search,
          oninput: (event) => {
            session.filters.search = event.target.value
            clearTimeout(typing)
            typing = setTimeout(loadResults, TYPING_PAUSE_MS)
          },
        }),
        h(
          'div',
          { class: options.length > 1 ? 'filter-pair' : null },
          h(
            'select',
            {
              class: 'input',
              id: 'month',
              'aria-label': t().month,
              onchange: (event) => filter({ month: Number(event.target.value) || null }),
            },
            h('option', { value: '' }, t().allMonths),
            Array.from({ length: 12 }, (_, index) =>
              h('option', { value: index + 1, selected: month === index + 1 }, monthName(index + 1)),
            ),
          ),
          yearSelect(options, year, load),
        ),
        tonePicker({
          name: 'tone-filter',
          selected: tone,
          onPick: (next) => filter({ tone: next }),
          onClear: () => filter({ tone: null }),
        }),
      ),
    )
  }

  function emptyState(year) {
    const [text, action] = hasFilters()
      ? [
          t().noMatch,
          h(
            'button',
            {
              type: 'button',
              class: 'button',
              'data-kind': 'quiet',
              onclick: () => {
                clearFilters()
                load()
              },
            },
            t().resetFilters,
          ),
        ]
      : [t().emptyYear(year), h('a', { class: 'button', href: '#/today' }, t().writeFirst)]
    return h('div', { class: 'empty' }, h('p', { class: 'title', role: 'status' }, text), action)
  }

  async function load() {
    const library = await loadResults()
    if (library) renderControls(library)
  }

  /** Leaves the search field alone, because replacing it closes the iPhone keyboard. */
  async function loadResults() {
    clearTimeout(typing)
    const request = (latest += 1)
    const library = await loadYear(session.filters)
    if (request !== latest) return null
    renderInto(
      results,
      library.total > 0 &&
        h('p', { class: 'small number', role: 'status' }, t().memories(library.total)),
      library.total > 0
        ? h('ul', { class: 'slips' }, library.memories.map((memory) => foldedSlip(memory, openMemory)))
        : emptyState(library.year),
    )
    return library
  }

  return { root, load }
}
