import { h } from './dom.mjs'
import { TONES, shortDate, t } from './i18n.mjs'

export const toneDot = (tone) => h('i', { class: 'dot', 'data-size': 'small', 'data-tone': tone })

export const sampleMark = () => h('span', { class: 'sample' }, t().sample)

/** A derived title repeats the start of the note, so it is only shown when it says something else. */
export const titleRepeatsNote = ({ title, note }) =>
  note.replace(/\s+/g, ' ').startsWith(title.replace(/…$/, ''))

function previewLine(memory) {
  const note = memory.note.replace(/\s+/g, ' ')
  if (!titleRepeatsNote(memory)) return note
  return note.slice(memory.title.replace(/…$/, '').length).replace(/^[\s.!?…,;:]+/, '')
}

export function foldedSlip(memory, openMemory) {
  const line = previewLine(memory)
  return h(
    'li',
    {},
    h(
      'button',
      {
        type: 'button',
        class: 'folded',
        'data-tone': memory.tone,
        'data-id': memory.id,
        onclick: () => openMemory(memory),
      },
      h(
        'span',
        { class: 'folded-meta' },
        toneDot(memory.tone),
        h('span', { class: 'number' }, shortDate(memory.date)),
        h('span', { class: 'sr-only' }, t().tones[memory.tone]),
        memory.isSample && sampleMark(),
      ),
      h('span', { class: 'folded-title' }, memory.title),
      line && h('span', { class: 'folded-line' }, line),
    ),
  )
}

/** The five tones as dots with their names. With `onClear`, choosing the selected one again clears it. */
export function tonePicker({ name, selected, onPick, onClear }) {
  return h(
    'fieldset',
    { class: 'tones' },
    h('legend', { class: 'sr-only' }, t().tone),
    TONES.map((tone) => {
      const input = h('input', {
        type: onClear ? 'checkbox' : 'radio',
        id: `${name}-${tone}`,
        name,
        value: tone,
        checked: tone === selected,
        onchange: () => (input.checked ? onPick(tone) : onClear()),
      })
      return h(
        'label',
        { class: 'tone', 'data-tone': tone },
        input,
        h('i', { class: 'dot' }),
        t().tones[tone],
      )
    }),
  )
}

export const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control)

/** Disables the button that started `work` and shows a failure next to it. */
export async function submitWith(button, errorLine, work, describe) {
  button.disabled = true
  errorLine.hidden = true
  try {
    await work()
  } catch (error) {
    if (!error.reason) throw error
    errorLine.textContent = describe(error)
    errorLine.hidden = false
  } finally {
    button.disabled = false
  }
}
