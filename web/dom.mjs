/** Builds an element. Strings always become text nodes, so stored text is never parsed as HTML. */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue
    if (key.startsWith('on')) element.addEventListener(key.slice(2), value)
    else if (key === 'value') element.value = value
    else element.setAttribute(key, value === true ? '' : value)
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false))
  return element
}

const ICONS = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  jar: '<path d="M8 3.5h8v3H8zM8.5 6.5C8.5 8.5 6 8.5 6 11.5v6.5a2.5 2.5 0 0 0 2.5 2.5h7A2.5 2.5 0 0 0 18 18v-6.5c0-3-2.5-3-2.5-5M8.5 16.5l3.5-1.5 3.5 2"/>',
  year: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 9.5h16M8.5 3v3.5M15.5 3v3.5"/>',
  connect: '<path d="M10 14a4 4 0 0 0 5.7 0l2.9-2.9a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-2.9 2.9a4 4 0 0 0 5.7 5.7l1-1"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
}

export function icon(name) {
  const template = document.createElement('template')
  template.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`
  return template.content.firstChild
}

/** Replaces what a container shows and keeps the caret where the user was typing. */
export function renderInto(container, ...children) {
  const active = container.contains(document.activeElement) ? document.activeElement : null
  const { id, selectionStart, selectionEnd } = active ?? {}
  container.replaceChildren(...children.flat().filter(Boolean))
  if (!id) return
  const next = document.getElementById(id)
  next?.focus({ preventScroll: true })
  if (typeof selectionStart === 'number') next?.setSelectionRange(selectionStart, selectionEnd)
}

/** Grows a textarea with its text where CSS `field-sizing` is missing. */
export function autoGrow(textarea) {
  if (CSS.supports('field-sizing', 'content')) return textarea
  const fit = () => {
    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight + 2}px`
  }
  textarea.addEventListener('input', fit)
  requestAnimationFrame(fit)
  return textarea
}
