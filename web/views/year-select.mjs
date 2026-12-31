import { h } from '../dom.mjs'
import { t } from '../i18n.mjs'
import { session } from '../state.mjs'

/** Nothing to choose while the jar only holds one year. */
export const yearSelect = (options, selected, onPick) =>
  options.length > 1 &&
  h(
    'select',
    {
      class: 'input number',
      id: 'year',
      'aria-label': t().year,
      onchange: (event) => {
        session.year = Number(event.target.value)
        onPick()
      },
    },
    options.map((year) => h('option', { value: year, selected: year === selected }, year)),
  )
