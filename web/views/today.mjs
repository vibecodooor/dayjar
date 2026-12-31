import { api } from '../api.mjs'
import { autoGrow, h, renderInto } from '../dom.mjs'
import { daysInYear, errorText, formatDate, longDate, shortDate, t } from '../i18n.mjs'
import { SLOT_COUNT, createJar } from '../jar.mjs'
import { field, foldedSlip, sampleMark, submitWith, tonePicker } from '../parts.mjs'
import { clearDraft, clearSummary, save, session, state } from '../state.mjs'
import { showToast } from '../toast.mjs'

const SUBMIT_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘↵' : 'Ctrl ↵'
const LONG_QUESTION = 110

/** An evening question can arrive after the user already kept something today. */
function openQuestionOf({ checkIn, entries = [] }) {
  if (!checkIn) return null
  const answered = entries.some(({ promptQuestion }) =>
    checkIn.isSample ? promptQuestion : promptQuestion === checkIn.promptQuestion,
  )
  return answered ? null : checkIn
}

const hasSummaryDraft = () => state.summary.summary !== '' || state.summary.question !== ''

export function createTodayView({ openMemory, onChanged }) {
  let today
  let memories
  let shownKey
  let latest = 0

  const jar = createJar({
    onOpen: (id) => openMemory(memories.find((memory) => memory.id === id)),
    label: (memory) => `${shortDate(memory.date)}, ${memory.title}`,
  })
  const ghostYear = h('div', { class: 'ghost-year', 'aria-hidden': 'true' })
  const stageText = h('div', { class: 'stage-text' })
  const stage = h(
    'div',
    { class: 'pane pane-fixed' },
    h('div', { class: 'stage' }, ghostYear, h('div', { class: 'jar-box' }, jar.element), stageText),
  )
  const reflection = h('div', { class: 'pane' })
  const root = h('section', { class: 'panes' }, stage, reflection)

  let drawing = false
  async function drawMemory() {
    if (drawing) return
    drawing = true
    try {
      const { year } = today
      const { memory } = await api.draw({ year: memories.length > 0 ? year : null })
      if (!memory || today.year !== year || !root.isConnected) return
      await jar.lift(memory.id)
      if (today.year === year && root.isConnected) openMemory(memory, { year: memory.year })
    } catch (error) {
      showToast(t().offline, t().retry, drawMemory)
      if (!error.reason) throw error
    } finally {
      drawing = false
    }
  }

  async function refreshSafely({ preserveToast = false } = {}) {
    try {
      await onChanged()
    } catch {
      if (!preserveToast) showToast(t().offline, t().retry, refreshSafely)
    }
  }

  async function clearSamples() {
    let cleared
    try {
      cleared = await api.clearSamples()
    } catch {
      showToast(t().offline, t().retry, clearSamples)
      return
    }
    showToast(t().samplesCleared, t().undo, async () => {
      try {
        await api.restoreSamples(cleared)
      } catch {
        showToast(t().undoFailed, t().close, () => {})
        return
      }
      await refreshSafely()
    })
    await refreshSafely({ preserveToast: true })
  }

  function renderStage(jarHasMemories) {
    const { year, jarCount, sampleCount, kind } = today
    ghostYear.textContent = year
    renderInto(
      stageText,
      h(
        'p',
        { class: 'counter number' },
        h('span', { class: 'display' }, jarCount),
        h('small', {}, `/ ${daysInYear(year)}`),
        h('span', { class: 'sr-only' }, t().dayUnit(daysInYear(year))),
      ),
      jarHasMemories &&
        h(
          'button',
          {
            type: 'button',
            id: 'draw',
            class: 'button',
            'data-kind': kind === 'kept' ? null : 'quiet',
            onclick: drawMemory,
          },
          t().draw,
        ),
      sampleCount > 0 &&
        h(
          'button',
          { type: 'button', id: 'clear-samples', class: 'link', 'data-kind': 'muted', onclick: clearSamples },
          t().clearSamples(sampleCount),
        ),
    )
  }

  function summaryCard(checkIn) {
    return h(
      'section',
      { class: 'card', 'aria-label': t().todaySummary },
      h(
        'div',
        { class: 'card-head' },
        h('h2', { class: 'small' }, t().todaySummary),
        checkIn.isSample && sampleMark(),
        h(
          'button',
          { type: 'button', id: 'replace-summary', class: 'link', 'data-kind': 'muted', onclick: toggleSummary },
          t().replaceSummary,
        ),
      ),
      h('p', {}, checkIn.aiSummary),
      checkIn.sourceTopics.length > 0 &&
        h(
          'ul',
          { class: 'pills' },
          checkIn.sourceTopics.map((topic) => h('li', { class: 'pill' }, topic)),
        ),
    )
  }

  function toggleSummary() {
    session.summaryOpen = !session.summaryOpen
    renderReflection()
    if (session.summaryOpen) document.getElementById('summary-text').focus()
  }

  function summaryForm() {
    const error = h('p', { class: 'error', role: 'alert', hidden: true })
    const button = h('button', { class: 'button', 'data-kind': 'quiet' }, t().save)
    const keep = (key) => (event) => {
      const date = hasSummaryDraft() && state.summary.date ? state.summary.date : today.date
      state.summary = { ...state.summary, date, [key]: event.target.value }
      save()
    }
    return h(
      'form',
      {
        class: 'card',
        onsubmit: (event) => {
          event.preventDefault()
          submitWith(
            button,
            error,
            async () => {
              const submitted = state.summary
              await api.saveSummary({
                ...submitted,
                date: submitted.date ?? today.date,
                lang: state.lang,
              })
              if (state.summary !== submitted) return refreshSafely()
              clearSummary()
              session.summaryOpen = false
              await refreshSafely()
              document.getElementById('note')?.focus()
            },
            errorText,
          )
        },
      },
      field(
        t().summaryField,
        autoGrow(
          h('textarea', {
            class: 'input',
            id: 'summary-text',
            rows: 3,
            required: true,
            maxlength: 4000,
            value: state.summary.summary,
            oninput: keep('summary'),
          }),
        ),
      ),
      field(
        t().questionField,
        h('input', {
          class: 'input',
          id: 'summary-question',
          required: true,
          maxlength: 500,
          autocomplete: 'off',
          value: state.summary.question,
          oninput: keep('question'),
        }),
      ),
      error,
      h(
        'div',
        { class: 'row' },
        button,
        h('button', { type: 'button', class: 'link', onclick: toggleSummary }, t().cancel),
      ),
    )
  }

  function composer(checkIn, question) {
    const error = h('p', { class: 'error', role: 'alert', hidden: true })
    const button = h(
      'button',
      { class: 'button', disabled: !state.draft.note.trim() },
      t().fold,
      h('kbd', { class: 'keys', 'aria-hidden': 'true' }, SUBMIT_KEYS),
    )
    const tones = tonePicker({
      name: 'tone',
      selected: state.draft.tone,
      onPick: (tone) => {
        state.draft = { ...state.draft, tone }
        save()
      },
    })
    const form = h(
      'form',
      {
        class: 'stack',
        onsubmit: async (event) => {
          event.preventDefault()
          if (tones.disabled) return
          tones.disabled = true
          try {
            await submitWith(button, error, () => keepMemory(checkIn), errorText)
          } finally {
            tones.disabled = false
            button.disabled = !state.draft.note.trim()
          }
        },
      },
      h(
        'h1',
        { class: 'display question', id: 'question', 'data-long': question.length > LONG_QUESTION },
        question,
      ),
      autoGrow(
        h('textarea', {
          class: 'input',
          id: 'note',
          'aria-labelledby': 'question',
          placeholder: t().notePlaceholder,
          required: true,
          maxlength: 5000,
          value: state.draft.note,
          oninput: (event) => {
            const nextNote = event.target.value
            const wasPinned =
              state.draft.date !== null &&
              (state.draft.date !== today.date ||
                state.draft.promptQuestion !== (openQuestionOf(today)?.promptQuestion ?? null))
            const next = { ...state.draft, note: nextNote }
            if (nextNote !== '' && next.date === null) {
              next.date = today.date
              next.promptQuestion = checkIn?.promptQuestion ?? null
              next.aiSummary = checkIn?.isSample ? null : (checkIn?.aiSummary ?? null)
            } else if (nextNote === '') {
              next.date = null
              next.promptQuestion = null
              next.aiSummary = null
            }
            state.draft = next
            button.disabled = tones.disabled || !nextNote.trim()
            save()
            if (nextNote === '' && wasPinned) {
              renderReflection()
              document.getElementById('note')?.focus()
            }
          },
          onkeydown: (event) => {
            if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return
            event.preventDefault()
            if (!button.disabled) form.requestSubmit()
          },
        }),
      ),
      tones,
      error,
      h('div', { class: 'row' }, button),
    )
    return form
  }

  async function keepMemory(checkIn) {
    const submitted = state.draft
    const { note, tone, date, promptQuestion, aiSummary } = submitted
    const hasPinnedDay = date !== null
    const { memory } = await api.addMemory({
      note,
      tone,
      date: date ?? today.date,
      promptQuestion: hasPinnedDay ? promptQuestion : checkIn?.promptQuestion,
      // The sample summary is fiction, so it never becomes part of the user's memory.
      aiSummary: hasPinnedDay ? aiSummary : checkIn?.isSample ? null : checkIn?.aiSummary,
    })
    if (state.draft !== submitted) return refreshSafely()
    clearDraft()
    session.composerOpen = false
    shownKey = null
    renderReflection()
    await refreshSafely()
    document.getElementById('kept')?.focus({ preventScroll: true })
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
    jar.drop(memory.id)
  }

  function keptSection() {
    return h(
      'section',
      { class: 'stack' },
      h('h1', { class: 'display', id: 'kept', tabindex: -1 }, t().kept),
      h('ul', { class: 'slips' }, today.entries.map((entry) => foldedSlip(entry, openMemory))),
    )
  }

  function week() {
    return h(
      'section',
      { class: 'week', 'aria-label': t().week },
      h(
        'ol',
        {},
        today.weekRhythm.map(({ date, kept, isToday }) =>
          h(
            'li',
            { 'data-kept': kept, 'data-today': isToday },
            h('span', { 'aria-hidden': 'true' }, formatDate(date, { weekday: 'narrow' })),
            h('span', { class: 'sr-only' }, (kept ? t().dayKept : t().dayOpen)(longDate(date))),
          ),
        ),
      ),
      today.streakDays > 0 && h('p', { class: 'small number' }, t().streak(today.streakDays)),
    )
  }

  function renderReflection() {
    const isKept = today.kind === 'kept'
    const openCheckIn = openQuestionOf(today)
    const pinnedDraft =
      state.draft.note !== '' &&
      state.draft.date !== null &&
      (state.draft.date !== today.date ||
        state.draft.promptQuestion !== (openCheckIn?.promptQuestion ?? null))
    const checkIn = pinnedDraft ? null : openCheckIn
    const wantsMore = session.composerOpen || state.draft.note !== ''
    const summary = session.summaryOpen
      ? summaryForm()
      : checkIn
        ? summaryCard(checkIn)
        : !isKept && !pinnedDraft && textButton('add-summary', t().addSummary, toggleSummary)

    renderInto(
      reflection,
      isKept && keptSection(),
      pinnedDraft && composer(null, state.draft.promptQuestion || t().openQuestion),
      !pinnedDraft && checkIn && summary,
      !pinnedDraft && checkIn && composer(checkIn, checkIn.promptQuestion),
      !pinnedDraft && !checkIn && !isKept && composer(null, t().openQuestion),
      !pinnedDraft && !checkIn && !isKept && summary,
      !pinnedDraft && !checkIn && isKept && wantsMore && composer(null, t().anotherQuestion),
      !pinnedDraft &&
        !checkIn &&
        isKept &&
        !wantsMore &&
        textButton('add-another', t().addAnother, () => {
          session.composerOpen = true
          renderReflection()
          document.getElementById('note').focus()
        }),
      week(),
    )
  }

  const textButton = (id, text, onclick) =>
    h('div', { class: 'row' }, h('button', { type: 'button', id, class: 'link', onclick }, text))

  async function load() {
    const request = (latest += 1)
    const nextToday = await api.today()
    const list = await api.memories({ year: nextToday.year, limit: SLOT_COUNT })
    const key = JSON.stringify([state.lang, nextToday, list])
    if (request !== latest || key === shownKey) return
    shownKey = key
    today = nextToday
    memories = list.memories
    jar.setMemories(memories, t().jarOf(list.total, today.year), list.total)
    renderStage(list.years.length > 0)
    renderReflection()
  }

  /** A new day must not replace the question under a draft. */
  const canRefresh = () => state.draft.note === '' && !(session.summaryOpen && hasSummaryDraft())

  return { root, load, canRefresh }
}
