const SVG = 'http://www.w3.org/2000/svg'

// The heap has a fixed set of places. A memory keeps its place while the year
// fills up, and from the 61st on the newest slip takes the place of the oldest.
export const SLOT_COUNT = 60
const SLIP_WIDTH = 58
const SLIP_HEIGHT = 31
const FLOOR = 391
const LEFT = 60
const RIGHT = 300
const REACH = 34

const INTERIOR =
  'M92 100 C92 126 57 130 57 172 L57 350 C57 384 76 398 108 400 Q180 408 252 400 C284 398 303 384 303 350 L303 172 C303 130 268 126 268 100 Z'
const OUTLINE =
  'M84 100 C84 122 46 128 46 170 L46 354 C46 392 70 408 106 410 Q180 418 254 410 C290 408 314 392 314 354 L314 170 C314 128 276 122 276 100 Z'

function seededRandom(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** Lets each slip fall to the lowest of a few spots, so the slips form a heap instead of rows. */
function pileSlots() {
  const random = seededRandom(20)
  const step = 4
  const heights = new Array((RIGHT - LEFT) / step).fill(0)
  const levelAt = (x) => {
    const middle = Math.round((x - LEFT) / step)
    const under = heights.slice(Math.max(0, middle - 5), middle + 6)
    return under.reduce((sum, height) => sum + height, 0) / under.length
  }
  return Array.from({ length: SLOT_COUNT }, () => {
    const spots = Array.from({ length: 7 }, () => LEFT + 26 + random() * (RIGHT - LEFT - 52))
    const x = spots.reduce((best, spot) => (levelAt(spot) < levelAt(best) ? spot : best))
    const level = levelAt(x)
    const cornerLift = Math.max(0, Math.abs(x - 180) - 74) * 0.32
    const slope = Math.atan2(levelAt(x - 20) - levelAt(x + 20), 40) * (180 / Math.PI)
    heights.forEach((height, index) => {
      const distance = Math.abs(LEFT + index * step - x)
      if (distance < 34) heights[index] = Math.max(height, level + 19 * (1 - (distance / 34) ** 2 * 0.7))
    })
    return {
      x,
      y: FLOOR - 13 - cornerLift - level * 1.02,
      angle: slope * 0.6 + (random() - 0.5) * 44,
      scale: 0.92 + random() * 0.16,
      opensLeft: random() < 0.5,
    }
  })
}

const SLOTS = pileSlots()

const place = ({ x, y, angle, scale }) =>
  `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(1)}deg) scale(${scale.toFixed(2)})`

function svg(name, attributes = {}, ...children) {
  const element = document.createElementNS(SVG, name)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
  element.append(...children)
  return element
}

const drawing = (id) => `
  <defs>
    <clipPath id="${id}-inside"><path d="${INTERIOR} M92 -140 H268 V104 H92 Z"/></clipPath>
    <clipPath id="${id}-glass"><path d="${OUTLINE}"/></clipPath>
    <radialGradient id="${id}-ground">
      <stop offset="0" stop-color="#4b3d26" stop-opacity=".34"/>
      <stop offset=".55" stop-color="#4b3d26" stop-opacity=".12"/>
      <stop offset="1" stop-color="#4b3d26" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}-glow">
      <stop offset="0" stop-color="#fffdf6" stop-opacity=".9"/>
      <stop offset="1" stop-color="#fffdf6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-back" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".62"/>
      <stop offset=".6" stop-color="#f7f8f4" stop-opacity=".42"/>
      <stop offset="1" stop-color="#dfe5dd" stop-opacity=".62"/>
    </linearGradient>
    <linearGradient id="${id}-walls">
      <stop offset="0" stop-color="#2d5a4a" stop-opacity=".34"/>
      <stop offset=".035" stop-color="#7c9a8c" stop-opacity=".2"/>
      <stop offset=".1" stop-color="#ffffff" stop-opacity=".3"/>
      <stop offset=".22" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset=".78" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset=".91" stop-color="#5d8070" stop-opacity=".1"/>
      <stop offset=".965" stop-color="#ffffff" stop-opacity=".38"/>
      <stop offset="1" stop-color="#2d5a4a" stop-opacity=".36"/>
    </linearGradient>
    <linearGradient id="${id}-frost" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".5"/>
      <stop offset=".3" stop-color="#ffffff" stop-opacity=".1"/>
      <stop offset=".82" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset=".94" stop-color="#ffffff" stop-opacity=".34"/>
      <stop offset="1" stop-color="#7f9c8e" stop-opacity=".42"/>
    </linearGradient>
    <linearGradient id="${id}-shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/>
      <stop offset=".5" stop-color="#ffffff" stop-opacity=".5"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity=".05"/>
    </linearGradient>
    <linearGradient id="${id}-rim">
      <stop offset="0" stop-color="#6d8b7d" stop-opacity=".62"/>
      <stop offset=".12" stop-color="#ffffff" stop-opacity=".85"/>
      <stop offset=".4" stop-color="#eef2ec" stop-opacity=".42"/>
      <stop offset=".72" stop-color="#d4ded6" stop-opacity=".5"/>
      <stop offset=".9" stop-color="#ffffff" stop-opacity=".85"/>
      <stop offset="1" stop-color="#6d8b7d" stop-opacity=".62"/>
    </linearGradient>
    <linearGradient id="${id}-cork">
      <stop offset="0" stop-color="#a5855c"/>
      <stop offset=".2" stop-color="#cfb088"/>
      <stop offset=".42" stop-color="#dcc19c"/>
      <stop offset=".75" stop-color="#c3a27a"/>
      <stop offset="1" stop-color="#977650"/>
    </linearGradient>
    <linearGradient id="${id}-corktop" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ecd8ba"/>
      <stop offset="1" stop-color="#d3b48c"/>
    </linearGradient>
    <linearGradient id="${id}-fold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".75"/>
      <stop offset=".35" stop-color="#ffffff" stop-opacity=".1"/>
      <stop offset="1" stop-color="#5c5138" stop-opacity=".13"/>
    </linearGradient>
    <filter id="${id}-soft" x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter>
  </defs>

  <ellipse cx="196" cy="414" rx="190" ry="22" fill="url(#${id}-ground)"/>
  <ellipse cx="180" cy="411" rx="126" ry="8" fill="#3d3220" opacity=".2" filter="url(#${id}-soft)"/>
  <ellipse cx="196" cy="419" rx="70" ry="6" fill="url(#${id}-glow)"/>

  <path d="${OUTLINE}" fill="url(#${id}-back)"/>
  <path d="M57 350 C57 384 76 398 108 400 Q180 408 252 400 C284 398 303 384 303 350 C303 368 256 380 180 380 C104 380 57 368 57 350 Z" fill="#cfd8cf" opacity=".5"/>
  <ellipse cx="180" cy="89" rx="102" ry="10" fill="#e4e9e2" stroke="#86a194" stroke-opacity=".5"/>

  <g clip-path="url(#${id}-inside)"><g class="jar-slips"></g></g>

  <g class="jar-lid">
    <path d="M95 58 L101 116 Q180 127 259 116 L265 58 Z" fill="url(#${id}-cork)"/>
    <path d="M88 40 L90 74 Q180 88 270 74 L272 40 Z" fill="url(#${id}-cork)"/>
    <path d="M90 74 Q180 88 270 74 L269 79 Q180 93 91 79 Z" fill="#6b4f2e" opacity=".22"/>
    <ellipse cx="180" cy="40" rx="92" ry="11" fill="url(#${id}-corktop)"/>
    <path d="M89 42 Q180 63 271 42" fill="none" stroke="#fff4df" stroke-opacity=".55" stroke-width="1.2"/>
    <g class="jar-grain" fill="#7c5c37" opacity=".42"></g>
    <path class="jar-seal" d="M152 30.4 H208 V83 L203 85 L197 82.5 L190 85.5 L182 83 L174 85.5 L166 82.5 L158 85 L152 83 Z"/>
  </g>

  <path d="${OUTLINE}" fill="url(#${id}-frost)"/>
  <path d="${OUTLINE}" fill="url(#${id}-walls)"/>
  <path d="${OUTLINE}" fill="none" stroke="#5b7c6d" stroke-opacity=".5" stroke-width="1.3"/>
  <path d="${INTERIOR}" fill="none" stroke="#ffffff" stroke-opacity=".62" stroke-width="1.6"/>
  <g clip-path="url(#${id}-glass)">
    <path d="M52 366 C66 398 120 404 180 404 C240 404 294 398 308 366" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width="3" filter="url(#${id}-soft)"/>
    <path d="M70 384 Q180 410 290 384" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.4"/>
  </g>
  <path d="M72 184 C72 160 82 152 92 146 L104 146 C92 156 89 168 89 188 L89 330 C89 342 86 350 80 352 C74 348 72 340 72 330 Z" fill="url(#${id}-shine)" opacity=".8"/>
  <path d="M97 192 L97 296" stroke="#ffffff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M290 176 C292 214 292 290 288 344" fill="none" stroke="#ffffff" stroke-opacity=".75" stroke-width="3.4" stroke-linecap="round"/>

  <path d="M76 88 C76 76 80 76 84 79 Q180 97 276 79 C280 76 284 76 284 88 C284 99 280 101 276 103 Q180 121 84 103 C80 101 76 99 76 88 Z" fill="url(#${id}-rim)" stroke="#5b7c6d" stroke-opacity=".5" stroke-width="1.1"/>
  <path d="M84 84 Q180 102 276 84" fill="none" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.8" stroke-linecap="round"/>
  <g class="jar-seal">
    <path d="M152 82.6 L158 84.6 L166 82.1 L174 85.1 L182 82.6 L190 85.1 L197 82.1 L203 84.6 L208 82.6 V161 Q208 166 203 166 H157 Q152 166 152 161 Z"/>
    <text x="180" y="150" text-anchor="middle"></text>
  </g>
`

const GRAIN = seededRandom(7)
const GRAIN_MARKS = Array.from({ length: 34 }, () => {
  const x = 94 + GRAIN() * 172
  return {
    cx: x.toFixed(1),
    cy: (54 + GRAIN() * 20 + 5 * (1 - ((x - 180) / 92) ** 2)).toFixed(1),
    rx: (0.8 + GRAIN() * 2.2).toFixed(1),
    ry: (0.5 + GRAIN() * 0.8).toFixed(1),
  }
})

function drawSlip(memory, slot) {
  const left = -SLIP_WIDTH / 2
  const top = -SLIP_HEIGHT / 2
  const peek = slot.opensLeft ? -3.5 : 3.5
  const face = { x: left, y: top, width: SLIP_WIDTH, height: SLIP_HEIGHT, rx: 2 }
  const slip = svg(
    'g',
    { class: 'slip', 'data-id': memory.id, 'data-tone': memory.tone, role: 'button', tabindex: -1 },
    svg('rect', { ...face, x: left + 1.5, y: top + 3.5, class: 'slip-shadow' }),
    svg('path', {
      class: 'slip-back',
      d: `M${left} ${top + 1} L${left + peek} ${top + SLIP_HEIGHT + 4} H${-left + peek} L${-left} ${top + 1} Z`,
    }),
    svg('rect', { ...face, class: 'slip-face' }),
    svg('path', {
      class: 'slip-ink',
      d: `M${left + 9} ${top + 14} H${-left - 10} M${left + 9} ${top + 21} H${-left - 24}`,
    }),
    svg('path', { class: 'slip-crease', d: `M${left + 1} ${top + 0.8} H${-left - 1}` }),
  )
  slip.style.transform = place(slot)
  return slip
}

let instances = 0

/**
 * A glass jar with one folded slip per memory.
 * `onOpen(id)` runs when a slip is chosen, `label(memory)` names it for screen readers.
 */
export function createJar({ onOpen, label }) {
  const id = `jar${(instances += 1)}`
  const element = svg('svg', { class: 'jar', viewBox: '0 0 360 440', role: 'group', 'data-lid': 'closed' })
  // A constant drawing. The slips, which carry user text, are added as nodes.
  element.innerHTML = drawing(id)
  element.querySelector('.jar-grain').append(...GRAIN_MARKS.map((mark) => svg('ellipse', mark)))
  element.style.setProperty('--fold', `url(#${id}-fold)`)
  const heap = element.querySelector('.jar-slips')

  let shown = []
  const slipOf = (memoryId) => heap.children[shown.findIndex(({ memory }) => memory.id === memoryId)]
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  function setLid(lid) {
    element.dataset.lid = lid
  }

  /** `memories` runs newest first and may leave out older ones. `total` counts those too. */
  function setMemories(memories, title, total = memories.length) {
    const bySlot = memories
      .slice(0, SLOT_COUNT)
      .map((memory, index) => [(total - 1 - index) % SLOT_COUNT, memory])
      .sort(([a], [b]) => a - b)
    const focusedId = heap.contains(document.activeElement) && document.activeElement.dataset.id
    shown = bySlot.map(([index, memory]) => ({ memory, slot: SLOTS[index] }))
    heap.replaceChildren(
      ...shown.map(({ memory, slot }) => {
        const slip = drawSlip(memory, slot)
        slip.setAttribute('aria-label', label(memory))
        return slip
      }),
    )
    element.setAttribute('aria-label', title)
    syncInteractive(focusedId)
  }

  let interactive = true

  function syncInteractive(focusedId = null) {
    for (const child of heap.children) child.removeAttribute('tabindex')
    if (!interactive) {
      markHover(null)
      return
    }
    const entry = (focusedId && slipOf(focusedId)) || heap.lastElementChild
    entry?.setAttribute('tabindex', 0)
    if (focusedId) entry?.focus()
  }

  function setInteractive(enabled) {
    interactive = Boolean(enabled)
    syncInteractive()
  }

  /** The slip under the pointer, or the nearest one, because slips are small on a phone. */
  function slipAt(event) {
    const hit = event.target.closest?.('.slip')
    if (hit) return hit
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      element.getScreenCTM().inverse(),
    )
    const distance = ({ slot }) => Math.hypot(slot.x - point.x, slot.y - point.y)
    const nearest = shown.reduce(
      (best, item) => (!best || distance(item) < distance(best) ? item : best),
      null,
    )
    return nearest && distance(nearest) < REACH ? slipOf(nearest.memory.id) : null
  }

  function markHover(slip) {
    heap.querySelector('[data-hover]')?.removeAttribute('data-hover')
    slip?.setAttribute('data-hover', '')
    element.style.cursor = slip ? 'pointer' : ''
  }

  element.addEventListener('pointermove', (event) => {
    if (interactive && event.pointerType === 'mouse') markHover(slipAt(event))
  })
  element.addEventListener('pointerleave', () => markHover(null))
  element.addEventListener('click', (event) => {
    if (!interactive) return
    const slip = slipAt(event)
    if (slip) onOpen(slip.dataset.id)
  })
  element.addEventListener('keydown', (event) => {
    if (!interactive) return
    const slip = event.target.closest('.slip')
    if (!slip) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(slip.dataset.id)
      return
    }
    const neighbors = {
      ArrowRight: slip.nextElementSibling,
      ArrowUp: slip.nextElementSibling,
      ArrowLeft: slip.previousElementSibling,
      ArrowDown: slip.previousElementSibling,
      Home: heap.firstElementChild,
      End: heap.lastElementChild,
    }
    const next = neighbors[event.key]
    if (!next) return
    event.preventDefault()
    slip.setAttribute('tabindex', -1)
    next.setAttribute('tabindex', 0)
    next.focus()
  })

  /** Lifts the lid and lets the slip of a new memory fall onto the heap. */
  async function drop(memoryId) {
    const slip = slipOf(memoryId)
    if (!slip || calm()) return
    const { slot } = shown.find(({ memory }) => memory.id === memoryId)
    const above = place({ ...slot, x: 122, y: 14, angle: -38, scale: 1.12 })
    const atNeck = place({ ...slot, x: 150, y: 98, angle: -20 })
    const settled = place(slot)
    const lidWasOpen = element.dataset.lid === 'open'
    setLid('open')
    await slip.animate(
      [
        { transform: above, opacity: 0 },
        { transform: above, opacity: 1, offset: 0.25, easing: 'cubic-bezier(.4,0,.8,.6)' },
        { transform: atNeck, offset: 0.55, easing: 'cubic-bezier(.3,.3,.7,1)' },
        { transform: place({ ...slot, y: slot.y - 7, angle: slot.angle + 5 }), offset: 0.88 },
        { transform: settled },
      ],
      { duration: 1500, fill: 'backwards' },
    ).finished
    if (!lidWasOpen) setLid('closed')
  }

  /** Lifts a drawn memory out through the neck. One without a slip of its own borrows the top one. */
  async function lift(memoryId) {
    if (calm()) return
    const lidWasOpen = element.dataset.lid === 'open'
    setLid('open')
    const own = shown.findIndex(({ memory }) => memory.id === memoryId)
    const index = own === -1 ? shown.length - 1 : own
    const slip = heap.children[index]
    if (slip) {
      const { slot } = shown[index]
      heap.append(slip)
      await slip.animate(
        [
          { transform: place(slot), easing: 'cubic-bezier(.4,0,.5,1)' },
          { transform: place({ ...slot, x: 156, y: 122, angle: slot.angle * 0.4 }), offset: 0.6 },
          { transform: place({ ...slot, x: 124, y: 26, angle: -10, scale: 1.2 }), opacity: 1, offset: 0.9 },
          { transform: place({ ...slot, x: 118, y: 6, angle: -12, scale: 1.3 }), opacity: 0 },
        ],
        { duration: 850 },
      ).finished
      if (slip.isConnected) heap.insertBefore(slip, heap.children[index] ?? null)
    }
    if (!lidWasOpen) setLid('closed')
  }

  function setSeal(year) {
    element.toggleAttribute('data-sealed', year !== null)
    element.querySelector('.jar-seal text').textContent = year ?? ''
  }

  return { element, setMemories, drop, lift, setLid, setSeal, setInteractive }
}
