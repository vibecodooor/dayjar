const KEY = 'dayjar'

const emptyDraft = () => ({ note: '', tone: 'calm', date: null, promptQuestion: null, aiSummary: null })
const emptySummary = () => ({ summary: '', question: '', date: null })

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}

const saved = readSaved()
const requestedLang = new URLSearchParams(location.search).get('lang')

/** Survives a reload. */
export const state = {
  lang: (requestedLang ?? saved.lang) === 'de' ? 'de' : 'en',
  draft: { ...emptyDraft(), ...saved.draft },
  summary: { ...emptySummary(), ...saved.summary },
}

/** Lasts until the page closes. `year` is null while Dayjar chooses the year itself. */
export const session = {
  year: null,
  filters: { search: '', tone: null, month: null },
  unsealed: new Set(),
  summaryOpen: false,
  composerOpen: false,
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Private browsing can refuse storage. The page then keeps the draft until it closes.
  }
}

export function clearDraft() {
  state.draft = emptyDraft()
  save()
}

export function clearSummary() {
  state.summary = emptySummary()
  save()
}

export function clearFilters() {
  session.filters = { search: '', tone: null, month: null }
}
