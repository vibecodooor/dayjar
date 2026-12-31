import { h, icon } from './dom.mjs'
import { t } from './i18n.mjs'

/** A modal sheet that closes by button, Escape and backdrop. `onClose` runs after each of them. */
export function createSheet({ onClose } = {}) {
  const heading = h('div')
  const body = h('div', { class: 'sheet-body', tabindex: -1 })
  const foot = h('div', { class: 'sheet-foot' })
  const closeButton = h(
    'button',
    { type: 'button', class: 'icon-button', onclick: () => dialog.close() },
    icon('close'),
  )
  const dialog = h(
    'dialog',
    { class: 'sheet' },
    h('div', { class: 'sheet-head' }, heading, closeButton),
    body,
    foot,
  )
  document.body.append(dialog)

  // A text selection that ends outside the sheet also clicks the backdrop, so the press decides.
  let pressedBackdrop = false
  dialog.addEventListener('pointerdown', (event) => {
    pressedBackdrop = event.target === dialog
  })
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && pressedBackdrop) dialog.close()
  })
  dialog.addEventListener('close', () => {
    onClose?.()
    if (document.activeElement === document.body) {
      document.querySelector('main').focus({ preventScroll: true })
    }
  })

  /** `title` names the dialog, `head` is what its top line shows. */
  function show({ title, head, content, actions = [] }) {
    dialog.setAttribute('aria-label', title)
    closeButton.setAttribute('aria-label', t().close)
    heading.replaceChildren(...head)
    body.replaceChildren(...content.filter(Boolean))
    foot.replaceChildren(...actions.filter(Boolean))
    foot.hidden = foot.childElementCount === 0
    body.scrollTop = 0
    if (!dialog.open) dialog.showModal()
    body.focus()
  }

  return { dialog, show }
}
