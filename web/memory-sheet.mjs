import { api } from './api.mjs'
import { autoGrow, h } from './dom.mjs'
import { errorText, longDate, t } from './i18n.mjs'
import { field, sampleMark, submitWith, titleRepeatsNote, toneDot, tonePicker } from './parts.mjs'
import { createSheet } from './sheet.mjs'
import { showToast } from './toast.mjs'

const SHORT_NOTE = 140

const parseTags = (text) =>
  text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)

const editableParts = ({ title, note, tone, tags }) => ({ title, note, tone, tags: tags.join(', ') })

/** Unfolds one memory for reading, editing and removing. */
export function createMemorySheet({ onChanged }) {
  let memory
  let drawnFrom
  /** The fields being edited, or null while reading. */
  let edit = null

  const { dialog, show } = createSheet({ onClose: keepUnsavedEdit })

  const changedParts = () => {
    const before = editableParts(memory)
    return Object.fromEntries(Object.entries(edit).filter(([key, value]) => value !== before[key]))
  }

  function keepUnsavedEdit() {
    const unsaved = edit
    if (!unsaved || Object.keys(changedParts()).length === 0) return
    const edited = memory
    showToast(t().notSaved, t().keepEditing, () => {
      memory = edited
      edit = unsaved
      showEditor()
    })
  }

  function present(content, actions) {
    dialog.dataset.tone = memory.tone
    show({
      title: memory.title,
      head: [
        h(
          'p',
          { class: 'small number' },
          longDate(memory.date),
          toneDot(memory.tone),
          t().tones[memory.tone],
          memory.isSample && sampleMark(),
        ),
      ],
      content,
      actions,
    })
  }

  function showMemory() {
    edit = null
    const { title, note, promptQuestion, aiSummary, tags } = memory
    const isShort = note.length <= SHORT_NOTE && !promptQuestion && titleRepeatsNote(memory)
    present(
      [
        promptQuestion && h('p', { class: 'title question' }, promptQuestion),
        !titleRepeatsNote(memory) &&
          h('h2', { class: promptQuestion ? 'folded-title wrap' : 'title' }, title),
        h('p', { class: isShort ? 'title question' : 'note' }, note),
        aiSummary &&
          h('div', { class: 'aside' }, h('p', { class: 'small' }, t().aiSummary), h('p', {}, aiSummary)),
        tags.length > 0 &&
          h('ul', { class: 'pills' }, tags.map((tag) => h('li', { class: 'pill' }, tag))),
      ],
      [
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              type: 'button',
              class: 'link',
              onclick: () => {
                edit = editableParts(memory)
                showEditor()
              },
            },
            t().edit,
          ),
          h(
            'button',
            { type: 'button', class: 'link', 'data-kind': 'danger', onclick: remove },
            t().remove,
          ),
        ),
        drawnFrom &&
          h(
            'button',
            { type: 'button', class: 'button', 'data-kind': 'quiet', onclick: drawAnother },
            t().drawAnother,
          ),
      ],
    )
  }

  function showEditor() {
    const keep = (key) => (event) => {
      edit[key] = event.target.value
    }
    const error = h('p', { class: 'error', role: 'alert', hidden: true })
    const saveButton = h('button', { class: 'button', form: 'edit-memory' }, t().save)
    const form = h(
      'form',
      {
        class: 'stack',
        id: 'edit-memory',
        onsubmit: (event) => {
          event.preventDefault()
          submitWith(saveButton, error, saveEdit, errorText)
        },
      },
      field(
        t().note,
        autoGrow(
          h('textarea', {
            class: 'input',
            id: 'edit-note',
            required: true,
            maxlength: 5000,
            value: edit.note,
            oninput: keep('note'),
          }),
        ),
      ),
      field(
        t().title,
        h('input', {
          class: 'input',
          maxlength: 120,
          autocomplete: 'off',
          value: edit.title,
          oninput: keep('title'),
        }),
      ),
      tonePicker({
        name: 'edit-tone',
        selected: edit.tone,
        onPick: (tone) => {
          edit.tone = tone
          dialog.dataset.tone = tone
        },
      }),
      field(
        t().tags,
        h('input', { class: 'input', autocomplete: 'off', value: edit.tags, oninput: keep('tags') }),
      ),
      error,
    )
    present(
      [form],
      [
        h(
          'div',
          { class: 'row' },
          saveButton,
          h('button', { type: 'button', class: 'link', onclick: showMemory }, t().cancel),
        ),
      ],
    )
    dialog.dataset.tone = edit.tone
    form.querySelector('textarea').focus()
  }

  async function refreshSafely({ preserveToast = false } = {}) {
    try {
      await onChanged()
    } catch {
      if (!preserveToast) showToast(t().offline, t().retry, refreshSafely)
    }
  }

  async function saveEdit() {
    const patch = changedParts()
    if (patch.tags !== undefined) patch.tags = parseTags(patch.tags)
    if (Object.keys(patch).length > 0) {
      memory = (await api.editMemory(memory.id, patch)).memory
    }
    showMemory()
    await refreshSafely()
  }

  async function remove() {
    let removed
    try {
      removed = await api.removeMemory(memory.id)
    } catch (error) {
      dialog.close()
      showToast(errorText(error), t().close, () => {})
      return
    }
    dialog.close()
    showToast(t().removed, t().undo, () => restore(removed))
    await refreshSafely({ preserveToast: true })
  }

  async function restore(removed) {
    try {
      await api.restoreMemory(removed)
    } catch {
      showToast(t().undoFailed, t().retry, () => restore(removed))
      return
    }
    await refreshSafely()
  }

  async function drawAnother() {
    try {
      const { memory: next } = await api.draw({ year: drawnFrom.year, excludeId: memory.id })
      if (!next) return
      memory = next
      showMemory()
    } catch (error) {
      dialog.close()
      showToast(errorText(error), t().close, () => {})
    }
  }

  /** `from` holds the year a memory was drawn from and offers another draw. */
  return function openMemory(next, from = null) {
    memory = next
    drawnFrom = from
    showMemory()
  }
}
