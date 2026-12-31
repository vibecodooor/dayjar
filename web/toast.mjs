import { h } from './dom.mjs'

const VISIBLE_MS = 10_000

const element = h('div', { class: 'toast', popover: 'manual', role: 'status' })
document.body.append(element)

let timer

function hide() {
  clearTimeout(timer)
  if (element.matches(':popover-open')) element.hidePopover()
}

const hideLater = () => {
  clearTimeout(timer)
  timer = setTimeout(hide, VISIBLE_MS)
}

element.addEventListener('pointerenter', () => clearTimeout(timer))
element.addEventListener('pointerleave', hideLater)
element.addEventListener('focusin', () => clearTimeout(timer))
element.addEventListener('focusout', hideLater)

/** Shows one line with one action. A new message replaces the old one. */
export function showToast(text, action, onAction) {
  hide()
  element.showPopover()
  element.replaceChildren(
    h('p', {}, text),
    h(
      'button',
      {
        type: 'button',
        onclick: () => {
          hide()
          onAction()
        },
      },
      action,
    ),
  )
  hideLater()
}
