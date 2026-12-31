import { api } from '../api.mjs'
import { session } from '../state.mjs'

/**
 * Loads the memories of the selected year. Without a selection that is the
 * current year, or the latest year with memories while the current one is empty.
 */
export async function loadYear(filters = {}) {
  const [{ year: currentYear }, { years }] = await Promise.all([
    api.today(),
    api.memories({ limit: 1 }),
  ])
  const options = [...new Set([currentYear, ...years])].sort((a, b) => b - a)
  if (!options.includes(session.year)) session.year = null
  const year = session.year ?? (years.includes(currentYear) ? currentYear : (years[0] ?? currentYear))
  const { memories, total } = await api.memories({ year, ...filters })
  return { year, options, memories, total }
}
