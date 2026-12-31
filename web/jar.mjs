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
  'M92 104 C92 128 57 136 57 188 L57 346 C57 380 80 393 112 397 Q180 405 248 397 C280 393 303 380 303 346 L303 188 C303 136 268 128 268 104 Z'
const OUTLINE =
  'M88 104 C88 124 46 132 46 186 L46 340 C46 390 74 408 112 414 Q180 424 248 414 C286 408 314 390 314 340 L314 186 C314 132 272 124 272 104 Z'
const RIM =
  'M76 94 C76 85 79 82 85 82 A97 12.5 0 0 0 275 82 C281 82 284 85 284 94 C284 103 281 107 275 107 A97 13.5 0 0 1 85 107 C79 107 76 103 76 94 Z'
// The seal tears between the glass and the lid. Both edges match, so the tear only shows once it opens.
const SEAL =
  'M152 82.6 L158 84.6 L166 82.1 L174 85.1 L182 82.6 L190 85.1 L197 82.1 L203 84.6 L208 82.6 V161 Q208 166 203 166 H157 Q152 166 152 161 Z'
const LID_TEAR = 'V83 L203 85 L197 82.5 L190 85.5 L182 83 L174 85.5 L166 82.5 L158 85 L152 83 Z'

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

/** One closed, uneven spot. Cork is a pressed heap of these. */
function spot(random, x, y, width, height) {
  const corners = Array.from({ length: 5 }, (_, index) => {
    const turn = ((index + random() * 0.7) / 5) * Math.PI * 2
    const reach = 0.65 + random() * 0.5
    return [x + Math.cos(turn) * width * reach, y + Math.sin(turn) * height * reach]
  })
  const between = ([ax, ay], [bx, by]) => `${((ax + bx) / 2).toFixed(1)} ${((ay + by) / 2).toFixed(1)}`
  const curves = corners.map((corner, index) => {
    const [cx, cy] = corner
    return `Q${cx.toFixed(1)} ${cy.toFixed(1)} ${between(corner, corners[(index + 1) % 5])}`
  })
  return `M${between(corners[4], corners[0])}${curves.join('')}Z`
}

/** Spots that wrap around the lid and get narrower towards its sides. */
function corkSpots(random, count, size) {
  const around = (radius, top, bottom) => {
    const turn = (random() - 0.5) * 2.9
    const width = size * (0.4 + random() * 0.6)
    const y = top + random() * (bottom - top) + 12 * Math.cos(turn)
    return spot(random, 180 + (radius - 4) * Math.sin(turn), y, Math.max(0.5, width * Math.cos(turn)), width * 0.8)
  }
  const onTop = () => {
    const turn = random() * Math.PI * 2
    const reach = Math.sqrt(random()) * 0.92
    const width = size * (0.4 + random() * 0.6)
    return spot(random, 180 + 86 * reach * Math.cos(turn), 40 + 10 * reach * Math.sin(turn), width, width * 0.2)
  }
  return Array.from({ length: count }, (_, index) => {
    if (index % 5 < 2) return onTop()
    return index % 5 < 4 ? around(91, 43, 70) : around(82, 80, 104)
  }).join('')
}

const CORK = seededRandom(27)
const CORK_LIGHT = corkSpots(CORK, 170, 4.6)
const CORK_DARK = corkSpots(CORK, 200, 4)
const CORK_FLECKS = corkSpots(CORK, 200, 1.5)
const CORK_PITS = corkSpots(CORK, 60, 1.5)

/** The dark bend of thick glass at the lower left corner, in thin layers so that its edge is soft. */
const HEEL = Array.from({ length: 11 }, (_, layer) => {
  const depth = 3 + layer * 1.6
  const inner = `C152 418 134 ${416 - depth * 0.3} ${114 + depth * 0.4} ${414 - depth} C${76 + depth} ${407 - depth} ${46 + depth * 1.1} ${388 - depth} 46 ${336 - depth} Z`
  const opacity = layer === 0 ? 0.7 : 0.26 - layer * 0.02
  return `<path d="M46 ${336 - depth} L46 340 C46 390 74 408 112 414 Q146 419 180 419 ${inner}" opacity="${opacity.toFixed(2)}"/>`
}).join('')

// The light comes from the upper left, so edges darken and shadows fall to the lower right.
const drawing = (id) => `
  <defs>
    <clipPath id="${id}-inside"><path d="${INTERIOR} M92 -140 H268 V104 H92 Z"/></clipPath>
    <radialGradient id="${id}-shadow">
      <stop offset="0" stop-color="#3f3524" stop-opacity=".42"/>
      <stop offset=".45" stop-color="#4b3f2b" stop-opacity=".2"/>
      <stop offset="1" stop-color="#4b3f2b" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}-contact">
      <stop offset="0" stop-color="#1f211b" stop-opacity=".6"/>
      <stop offset=".72" stop-color="#1f211b" stop-opacity=".42"/>
      <stop offset="1" stop-color="#1f211b" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}-caustic">
      <stop offset="0" stop-color="#fffaf0" stop-opacity=".95"/>
      <stop offset=".5" stop-color="#fff6e6" stop-opacity=".45"/>
      <stop offset="1" stop-color="#fff6e6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-back" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7f9a90" stop-opacity=".2"/>
      <stop offset=".45" stop-color="#8fa79d" stop-opacity=".13"/>
      <stop offset=".8" stop-color="#c3d0c9" stop-opacity=".12"/>
      <stop offset="1" stop-color="#6f8a80" stop-opacity=".3"/>
    </linearGradient>
    <linearGradient id="${id}-floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5f776e" stop-opacity=".3"/>
      <stop offset=".6" stop-color="#dbe4de" stop-opacity=".5"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity=".7"/>
    </linearGradient>
    <linearGradient id="${id}-body">
      <stop offset="0" stop-color="#22332d" stop-opacity=".34"/>
      <stop offset=".022" stop-color="#4d655c" stop-opacity=".12"/>
      <stop offset=".045" stop-color="#ffffff" stop-opacity=".34"/>
      <stop offset=".07" stop-color="#31463e" stop-opacity=".2"/>
      <stop offset=".2" stop-color="#31463e" stop-opacity="0"/>
      <stop offset=".78" stop-color="#22332d" stop-opacity="0"/>
      <stop offset=".93" stop-color="#22332d" stop-opacity=".26"/>
      <stop offset=".958" stop-color="#ffffff" stop-opacity=".42"/>
      <stop offset=".98" stop-color="#4d655c" stop-opacity=".14"/>
      <stop offset="1" stop-color="#22332d" stop-opacity=".4"/>
    </linearGradient>
    <linearGradient id="${id}-edge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26352f" stop-opacity=".62"/>
      <stop offset=".3" stop-color="#3a4c45" stop-opacity=".42"/>
      <stop offset=".68" stop-color="#33453e" stop-opacity=".4"/>
      <stop offset=".9" stop-color="#121a17" stop-opacity=".7"/>
      <stop offset="1" stop-color="#26352f" stop-opacity=".3"/>
    </linearGradient>
    <linearGradient id="${id}-heel" gradientUnits="userSpaceOnUse" x1="46" y1="322" x2="170" y2="424">
      <stop offset="0" stop-color="#141c19" stop-opacity="0"/>
      <stop offset=".34" stop-color="#141c19" stop-opacity=".62"/>
      <stop offset=".62" stop-color="#141c19" stop-opacity=".5"/>
      <stop offset="1" stop-color="#141c19" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${id}-pane" x1="0" y1="0" x2=".25" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".78"/>
      <stop offset=".5" stop-color="#ffffff" stop-opacity=".4"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${id}-rim">
      <stop offset="0" stop-color="#131c18" stop-opacity=".78"/>
      <stop offset=".018" stop-color="#2c3d36" stop-opacity=".42"/>
      <stop offset=".045" stop-color="#5d766b" stop-opacity=".12"/>
      <stop offset=".07" stop-color="#ffffff" stop-opacity=".7"/>
      <stop offset=".1" stop-color="#2c3d36" stop-opacity=".3"/>
      <stop offset=".19" stop-color="#5d766b" stop-opacity=".08"/>
      <stop offset=".78" stop-color="#5d766b" stop-opacity=".08"/>
      <stop offset=".895" stop-color="#22312b" stop-opacity=".4"/>
      <stop offset=".93" stop-color="#ffffff" stop-opacity=".66"/>
      <stop offset=".96" stop-color="#5d766b" stop-opacity=".16"/>
      <stop offset=".982" stop-color="#2c3d36" stop-opacity=".46"/>
      <stop offset="1" stop-color="#131c18" stop-opacity=".8"/>
    </linearGradient>
    <linearGradient id="${id}-lip" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".4"/>
      <stop offset=".3" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset=".7" stop-color="#22332d" stop-opacity=".04"/>
      <stop offset="1" stop-color="#22332d" stop-opacity=".34"/>
    </linearGradient>
    <linearGradient id="${id}-cork">
      <stop offset="0" stop-color="#a98450"/>
      <stop offset=".3" stop-color="#cfab73"/>
      <stop offset=".55" stop-color="#c7a169"/>
      <stop offset="1" stop-color="#8d6839"/>
    </linearGradient>
    <linearGradient id="${id}-corktop" x1="0" y1="0" x2="1" y2=".3">
      <stop offset="0" stop-color="#e0c290"/>
      <stop offset="1" stop-color="#c29c65"/>
    </linearGradient>
    <linearGradient id="${id}-corkshade">
      <stop offset="0" stop-color="#4a3013" stop-opacity=".3"/>
      <stop offset=".22" stop-color="#4a3013" stop-opacity=".04"/>
      <stop offset=".5" stop-color="#4a3013" stop-opacity=".02"/>
      <stop offset="1" stop-color="#3a240c" stop-opacity=".46"/>
    </linearGradient>
    <linearGradient id="${id}-under" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2b1a08" stop-opacity=".62"/>
      <stop offset=".5" stop-color="#2b1a08" stop-opacity=".2"/>
      <stop offset="1" stop-color="#2b1a08" stop-opacity=".34"/>
    </linearGradient>
    <linearGradient id="${id}-fold" x1="0" y1="0" x2=".12" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".25"/>
      <stop offset=".07" stop-color="#ffffff" stop-opacity=".7"/>
      <stop offset=".2" stop-color="#ffffff" stop-opacity=".22"/>
      <stop offset=".6" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#1f2a2a" stop-opacity=".2"/>
    </linearGradient>
    <radialGradient id="${id}-drop">
      <stop offset="0" stop-color="#17211d" stop-opacity=".7"/>
      <stop offset=".62" stop-color="#17211d" stop-opacity=".42"/>
      <stop offset="1" stop-color="#17211d" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-paper">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".4"/>
      <stop offset=".4" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#6b5836" stop-opacity=".2"/>
    </linearGradient>
    <linearGradient id="${id}-bend" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".04" stop-color="#6b5836" stop-opacity="0"/>
      <stop offset=".11" stop-color="#6b5836" stop-opacity=".2"/>
      <stop offset=".17" stop-color="#ffffff" stop-opacity=".5"/>
      <stop offset=".3" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset=".41" stop-color="#6b5836" stop-opacity=".3"/>
      <stop offset=".48" stop-color="#ffffff" stop-opacity=".4"/>
      <stop offset=".7" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#6b5836" stop-opacity=".1"/>
    </linearGradient>
  </defs>

  <ellipse cx="216" cy="416" rx="172" ry="20" fill="url(#${id}-shadow)"/>
  <ellipse cx="184" cy="414" rx="122" ry="11" fill="url(#${id}-contact)"/>
  <ellipse cx="262" cy="422" rx="62" ry="6" fill="url(#${id}-caustic)"/>

  <path d="${OUTLINE}" fill="url(#${id}-back)"/>
  <ellipse cx="180" cy="378" rx="116" ry="20" fill="url(#${id}-floor)"/>
  <ellipse cx="180" cy="83" rx="102" ry="11" fill="#a9bcb3" fill-opacity=".34" stroke="#33453e" stroke-opacity=".5" stroke-width=".9"/>
  <ellipse cx="180" cy="84" rx="91" ry="8.6" fill="#4d655c" fill-opacity=".16" stroke="#ffffff" stroke-opacity=".8" stroke-width="1.2"/>

  <g clip-path="url(#${id}-inside)"><g class="jar-slips"></g></g>

  <g class="jar-lid">
    <path d="M95 68 L100 109 A80 12.5 0 0 0 260 109 L265 68 Z" fill="url(#${id}-cork)"/>
    <path d="M88 40 L89 70 Q89.3 74 92 75.5 A93 12 0 0 0 268 75.5 Q270.7 74 271 70 L272 40 Z" fill="url(#${id}-cork)"/>
    <ellipse cx="180" cy="40" rx="92" ry="11" fill="url(#${id}-corktop)"/>
    <path d="${CORK_LIGHT}" fill="#f0d8a8" opacity=".34"/>
    <path d="${CORK_DARK}" fill="#8f6731" opacity=".26"/>
    <path d="${CORK_FLECKS}" fill="#75501f" opacity=".5"/>
    <path d="${CORK_PITS}" fill="#3f260c" opacity=".78"/>
    <path d="M95.6 76 L100 109 A80 12.5 0 0 0 260 109 L264.4 76 A93 12 0 0 1 95.6 76 Z" fill="url(#${id}-under)"/>
    <path d="M88 40 L89 70 Q89.3 74 92 75.5 A93 12 0 0 0 268 75.5 Q270.7 74 271 70 L272 40 A92 11 0 0 1 88 40 Z" fill="url(#${id}-corkshade)"/>
    <g class="jar-seal">
      <path d="M152 30.4 H208 ${LID_TEAR}"/>
      <path d="M152 50.4 Q180 52 208 50.4 ${LID_TEAR}" fill="url(#${id}-paper)"/>
    </g>
  </g>

  <path d="${OUTLINE}" fill="url(#${id}-body)"/>
  <path fill-rule="evenodd" d="${OUTLINE} M90.2 104 C90.2 125.4 47.8 133.4 47.4 187 L47.4 339 C48 387 77 404.5 113 410.5 Q180 420.5 247 410.5 C283 404.5 312 387 312.6 339 L312.6 187 C312.2 133.4 269.8 125.4 269.8 104 Z" fill="url(#${id}-edge)"/>
  <g id="${id}-corner" fill="url(#${id}-heel)">
    ${HEEL}
  </g>
  <use href="#${id}-corner" transform="matrix(-1 0 0 1 360 0)"/>

  <path d="M108 407.5 Q180 418.5 252 407.5 Q180 413 108 407.5 Z" fill="#ffffff" opacity=".85"/>
  <path d="M76 385 C100 400 140 403.5 196 402.5 C146 400 104 395 76 385 Z" fill="#ffffff" opacity=".9"/>
  <path d="M232 399.5 C258 397 276 391 288 382 C274 388.5 256 394 232 399.5 Z" fill="#ffffff" opacity=".8"/>

  <path d="M80 190 C80 174 85 163 94 155 Q104 152.5 113 152 C105 160 102 172 102 188 L102 268 Q91 269 80 271 Z" fill="url(#${id}-pane)"/>
  <path d="M107 188 C107 172 110 160 117.5 152 Q124 151.7 131 152 C125 160 122.5 172 122.5 187 L122.5 266.5 Q115 267 107 267.7 Z" fill="url(#${id}-pane)" opacity=".62"/>
  <path d="M262 138 C284 146 297 160 298.5 190 Q299 206 297.5 222 Q294 206 293 190 C291 168 281 152 262 138 Z" fill="#ffffff" opacity=".86"/>
  <path d="M297 236 C298.5 280 298 316 294 344 C293 316 293.5 280 293.5 236 Z" fill="#ffffff" opacity=".42"/>
  <path d="M90 121 C78 131 62 138 55 164 C61 147 76 137 90 121 Z" fill="#ffffff" opacity=".85"/>

  <path d="M88 110 A95 13 0 0 0 272 110 L271 114.5 A96 13 0 0 1 89 114.5 Z" fill="#1b2723" opacity=".34"/>
  <path d="M176 124.5 Q226 123.5 262 116.5 L262.5 118.6 Q226 126.5 176 127 Z" fill="#ffffff" opacity=".92"/>
  <path d="${RIM}" fill="url(#${id}-rim)"/>
  <path d="${RIM}" fill="url(#${id}-lip)"/>
  <path d="M85 82 A97 12.5 0 0 0 275 82 L277 83 A98 13.5 0 0 1 83 83 Z" fill="#1b2723" opacity=".5"/>
  <path d="M84 85.5 A98 13 0 0 0 276 85.5 L275 88 A98 13 0 0 1 85 88 Z" fill="#ffffff" opacity=".86"/>
  <path d="M80 103.5 A99 14 0 0 0 280 103.5 L275 107 A97 13.5 0 0 1 85 107 Z" fill="#1b2723" opacity=".42"/>
  <path d="M100 93.5 L116 96.2 L116.5 106.5 L101 104 Z M120 96.8 L126 97.5 L126.3 107.7 L120.4 107 Z" fill="#ffffff" opacity=".62"/>
  <path d="M236 97.3 L258 94 L257 103.5 L235.5 106.6 Z" fill="#ffffff" opacity=".5"/>
  <g class="jar-seal">
    <path d="${SEAL}"/>
    <path d="${SEAL}" fill="url(#${id}-paper)"/>
    <path d="${SEAL}" fill="url(#${id}-bend)"/>
    <text x="180" y="150" text-anchor="middle"></text>
  </g>
`

function drawSlip(memory, slot, id) {
  const x = SLIP_WIDTH / 2
  const y = SLIP_HEIGHT / 2
  // Some slips lie flat, others spring open a little.
  const gap = 1.6 + (slot.scale - 0.92) * 15
  const peek = (slot.opensLeft ? -0.9 : 0.9) * gap
  // A slip that leans to the right turns away from the light.
  const depth = 60 + Math.max(-26, Math.min(26, slot.angle * 0.8))
  const face = `M${-x} ${3 - y} Q${-x} ${-y} ${3 - x} ${-y} H${x - 3} Q${x} ${-y} ${x} ${3 - y} L${x - 0.6} ${y - 1} Q0 ${y + 0.6} ${0.6 - x} ${y - 1} Z`
  const slip = svg(
    'g',
    { class: 'slip', 'data-id': memory.id, 'data-tone': memory.tone, role: 'button', tabindex: -1 },
    svg('rect', {
      fill: `url(#${id}-drop)`,
      x: -x - 5,
      y: -y - 2,
      width: SLIP_WIDTH + 14,
      height: SLIP_HEIGHT + 15,
    }),
    svg('path', {
      class: 'slip-back',
      d: `M${-x} ${3 - y} L${-x + peek} ${y + gap} Q${peek} ${y + gap + 1.6} ${x + peek} ${y + gap} L${x} ${3 - y} Z`,
    }),
    svg('path', {
      class: 'slip-page',
      d: `M${-x} ${3 - y} L${-x + peek * 0.7} ${y - 1.2 + gap * 0.7} Q${peek * 0.7} ${y + 0.4 + gap * 0.7} ${x + peek * 0.7} ${y - 1.2 + gap * 0.7} L${x} ${3 - y} Z`,
    }),
    svg('path', { class: 'slip-face', d: face }),
    svg('path', { fill: `url(#${id}-fold)`, d: face }),
  )
  slip.style.setProperty('--depth', `${depth.toFixed(0)}%`)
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
        const slip = drawSlip(memory, slot, id)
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
