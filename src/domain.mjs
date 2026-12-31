export const VERSION = '1.0.0'

export const TONES = ['calm', 'grateful', 'spark', 'tender', 'proud']
export const SOURCES = ['user', 'ai_summary', 'reflection']
export const LANGUAGES = ['en', 'de']

export const LIMITS = {
  note: 5000,
  title: 120,
  aiSummary: 4000,
  promptQuestion: 500,
  tags: 12,
  tag: 40,
  sourceTopics: 12,
  sourceTopic: 80,
  search: 200,
}

const DERIVED_TITLE_LENGTH = 60
const TOP_THEMES = 6
const HIGHLIGHTS = 6

export class ValidationError extends Error {
  constructor(message, field = null) {
    super(message)
    this.name = 'ValidationError'
    this.field = field
  }
}

// ---------------------------------------------------------------------------
// Dates. A day is a plain YYYY-MM-DD string. Arithmetic runs in UTC so that a
// daylight saving change can never skip or repeat a day.
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000

const toUtcMs = (date) => Date.parse(`${date}T00:00:00Z`)

const pad = (value) => String(value).padStart(2, '0')

export function addDays(date, days) {
  return new Date(toUtcMs(date) + days * DAY_MS).toISOString().slice(0, 10)
}

/** The calendar day at `instant` in the machine's own time zone. */
export function localDateString(instant) {
  return `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`
}

export const yearOf = (date) => Number(date.slice(0, 4))

const monthOf = (date) => Number(date.slice(5, 7))

// ---------------------------------------------------------------------------
// Parsing untrusted input
// ---------------------------------------------------------------------------

const isAbsent = (value) => value === undefined || value === null || value === ''

function requireObject(raw, label) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError(`${label} must be a JSON object.`)
  }
  return raw
}

export function parseDateString(value, field = 'date') {
  const valid =
    typeof value === 'string' &&
    /^(19|[2-9]\d)\d{2}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toUtcMs(value)) &&
    new Date(toUtcMs(value)).toISOString().startsWith(value)
  if (!valid) throw new ValidationError(`${field} must be a real date in YYYY-MM-DD format.`, field)
  return value
}

/** Any German locale maps to `de`. Everything else maps to the default, `en`. */
export function normalizeLanguage(value) {
  return typeof value === 'string' && /^de(?:[-_]|$)/i.test(value.trim()) ? 'de' : 'en'
}

export function parseInteger(value, field, { min, max, fallback }) {
  if (isAbsent(value)) return fallback
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new ValidationError(`${field} must be a whole number from ${min} to ${max}.`, field)
  }
  return number
}

export const parseYear = (value, fallback) =>
  parseInteger(value, 'year', { min: 1900, max: 9999, fallback })

export function parseBoolean(value, field, fallback) {
  if (isAbsent(value)) return fallback
  if (value === true || value === 'true' || value === '1') return true
  if (value === false || value === 'false' || value === '0') return false
  throw new ValidationError(`${field} must be true or false.`, field)
}

function parseText(value, field, { max, singleLine = false, required = false }) {
  if (!isAbsent(value) && typeof value !== 'string') {
    throw new ValidationError(`${field} must be text.`, field)
  }
  const normalized = (value ?? '').normalize('NFC').replace(/\r\n?/g, '\n')
  const text = (singleLine ? normalized.replace(/\s+/g, ' ') : normalized).trim()
  if (text.length > max) {
    throw new ValidationError(`${field} must be at most ${max} characters.`, field)
  }
  if (text) return text
  if (required) throw new ValidationError(`${field} is required.`, field)
  return null
}

function parseEnum(value, field, allowed, fallback) {
  if (isAbsent(value)) return fallback
  if (!allowed.includes(value)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}.`, field)
  }
  return value
}

function parseTextList(value, field, { maxItems, maxLength }) {
  if (isAbsent(value)) return []
  if (!Array.isArray(value)) throw new ValidationError(`${field} must be a list of text.`, field)
  const unique = new Map()
  for (const item of value) {
    const text = parseText(item, field, { max: maxLength, singleLine: true })
    if (text && !unique.has(text.toLowerCase())) unique.set(text.toLowerCase(), text)
  }
  if (unique.size > maxItems) {
    throw new ValidationError(`${field} can hold at most ${maxItems} items.`, field)
  }
  return [...unique.values()]
}

function parseTags(value) {
  const withoutHashes = Array.isArray(value)
    ? value.map((tag) => (typeof tag === 'string' ? tag.trim().replace(/^#+/, '') : tag))
    : value
  return parseTextList(withoutHashes, 'tags', { maxItems: LIMITS.tags, maxLength: LIMITS.tag })
}

const parseSourceTopics = (value) =>
  parseTextList(value, 'sourceTopics', {
    maxItems: LIMITS.sourceTopics,
    maxLength: LIMITS.sourceTopic,
  })

const parseNote = (value) => parseText(value, 'note', { max: LIMITS.note, required: true })

const parseTitle = (value) => parseText(value, 'title', { max: LIMITS.title, singleLine: true })

/**
 * The first sentence of the note, cut at a word boundary when it is long.
 * A period after a digit or a single letter does not end a sentence, so
 * "am 3. Mai" and "z. B." stay whole.
 */
export function deriveTitleFromNote(note) {
  const firstLine = note.trim().split('\n', 1)[0].replace(/\s+/g, ' ')
  const sentence = firstLine.match(
    /^.{12,}?(?:[!?…]|(?<!\d|(?<!\p{L})\p{L})\.)(?=\s|$)/u,
  )?.[0]
  const title = (sentence ?? firstLine).replace(/\.$/, '')
  const characters = Array.from(title)
  if (characters.length <= DERIVED_TITLE_LENGTH) return title
  const cut = characters.slice(0, DERIVED_TITLE_LENGTH - 1).join('')
  const lastSpace = cut.lastIndexOf(' ')
  const kept = lastSpace > DERIVED_TITLE_LENGTH / 2 ? cut.slice(0, lastSpace) : cut
  return `${kept.replace(/[\s,;:–-]+$/, '')}…`
}

function parseMemoryContent(input) {
  const note = parseNote(input.note)
  const promptQuestion = parseText(input.promptQuestion, 'promptQuestion', {
    max: LIMITS.promptQuestion,
  })
  return {
    title: parseTitle(input.title) ?? deriveTitleFromNote(note),
    note,
    aiSummary: parseText(input.aiSummary, 'aiSummary', { max: LIMITS.aiSummary }),
    promptQuestion,
    tone: parseEnum(input.tone, 'tone', TONES, 'calm'),
    source: parseEnum(input.source, 'source', SOURCES, promptQuestion ? 'reflection' : 'user'),
    tags: parseTags(input.tags),
  }
}

export function parseMemoryInput(raw, { today }) {
  const input = requireObject(raw, 'The memory')
  return { date: parseDateString(input.date ?? today), ...parseMemoryContent(input) }
}

export function parseMemoryPatch(raw) {
  const input = requireObject(raw, 'The change')
  const patch = {}
  if (input.note !== undefined) patch.note = parseNote(input.note)
  if (input.title !== undefined) patch.title = parseTitle(input.title)
  if (input.tone !== undefined) patch.tone = parseEnum(input.tone, 'tone', TONES, 'calm')
  if (input.tags !== undefined) patch.tags = parseTags(input.tags)
  if (Object.keys(patch).length === 0) {
    throw new ValidationError('Provide at least one of: note, title, tone, tags.')
  }
  return patch
}

/**
 * A title that was derived from the note follows the note. A title the user
 * wrote stays until they change it, and clearing it brings the derived one back.
 */
export function applyMemoryPatch(memory, patch) {
  const next = { ...memory, ...patch }
  const titleWasDerived = memory.title === deriveTitleFromNote(memory.note)
  if (patch.title === null || (patch.title === undefined && titleWasDerived)) {
    next.title = deriveTitleFromNote(next.note)
  }
  return next
}

export function parseDailySummaryInput(raw, { today }) {
  const input = requireObject(raw, 'The daily summary')
  return {
    date: parseDateString(input.date ?? today),
    aiSummary: parseText(input.summary, 'summary', { max: LIMITS.aiSummary, required: true }),
    promptQuestion: parseText(input.question, 'question', {
      max: LIMITS.promptQuestion,
      required: true,
    }),
    sourceTopics: parseSourceTopics(input.sourceTopics),
    language: normalizeLanguage(input.lang),
  }
}

export function parseMemoryQuery(raw, { limit = null } = {}) {
  return {
    year: parseYear(raw.year, null),
    month: parseInteger(raw.month, 'month', { min: 1, max: 12, fallback: null }),
    tone: parseEnum(raw.tone, 'tone', TONES, null),
    search: parseText(raw.search, 'search', { max: LIMITS.search, singleLine: true }),
    includeSamples: parseBoolean(raw.includeSamples, 'includeSamples', true),
    limit: parseInteger(raw.limit, 'limit', { min: 1, max: 1000, fallback: limit }),
  }
}

function parseTimestamp(value, field) {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN
  if (Number.isNaN(ms)) throw new ValidationError(`${field} must be an ISO timestamp.`, field)
  return new Date(ms).toISOString()
}

/** A complete memory that an earlier delete returned. */
export function parseMemoryRecord(raw) {
  const input = requireObject(raw, 'memory')
  if (typeof input.id !== 'string' || !/^[\w-]{1,64}$/.test(input.id)) {
    throw new ValidationError('id is missing or malformed.', 'id')
  }
  const date = parseDateString(input.date)
  return {
    id: input.id,
    date,
    year: yearOf(date),
    ...parseMemoryContent(input),
    isSample: parseBoolean(input.isSample, 'isSample', false),
    createdAt: parseTimestamp(input.createdAt, 'createdAt'),
    updatedAt: parseTimestamp(input.updatedAt, 'updatedAt'),
  }
}

function parseCheckInRecord(raw) {
  const input = requireObject(raw, 'checkIn')
  return {
    date: parseDateString(input.date),
    aiSummary: parseText(input.aiSummary, 'aiSummary', { max: LIMITS.aiSummary, required: true }),
    promptQuestion: parseText(input.promptQuestion, 'promptQuestion', {
      max: LIMITS.promptQuestion,
      required: true,
    }),
    sourceTopics: parseSourceTopics(input.sourceTopics),
    language: normalizeLanguage(input.language),
    isSample: parseBoolean(input.isSample, 'isSample', false),
    updatedAt: parseTimestamp(input.updatedAt, 'updatedAt'),
  }
}

/** The samples that an earlier clear returned. */
export function parseSampleItems(raw) {
  const input = requireObject(raw, 'The samples')
  const parseList = (value, field, parseItem) => {
    if (!Array.isArray(value)) throw new ValidationError(`${field} must be a list.`, field)
    const items = value.map(parseItem)
    if (!items.every((item) => item.isSample)) {
      throw new ValidationError(`${field} may only contain samples.`, field)
    }
    return items
  }
  return {
    memories: parseList(input.memories, 'memories', parseMemoryRecord),
    checkIns: parseList(input.checkIns, 'checkIns', parseCheckInRecord),
  }
}

// ---------------------------------------------------------------------------
// Today and rhythm
// ---------------------------------------------------------------------------

export function computeTodayState(date, checkIn, entriesForDate) {
  const entries = entriesForDate.filter((entry) => entry.date === date)
  if (entries.length > 0) return { kind: 'kept', entries, checkIn: checkIn ?? null }
  if (checkIn?.aiSummary || checkIn?.promptQuestion) return { kind: 'prompt_waiting', checkIn }
  return { kind: 'awaiting_summary' }
}

/** Seven days ending on `todayDate`. `weekdayIndex` follows JavaScript: 0 is Sunday. */
export function computeWeekRhythm(todayDate, reflectedDatesSet) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(todayDate, index - 6)
    return {
      date,
      weekdayIndex: new Date(toUtcMs(date)).getUTCDay(),
      kept: reflectedDatesSet.has(date),
      isToday: date === todayDate,
    }
  })
}

/** An open today does not break the streak. It counts up to yesterday until today is kept. */
export function computeStreakDays(todayDate, reflectedDatesSet) {
  let day = reflectedDatesSet.has(todayDate) ? todayDate : addDays(todayDate, -1)
  let streak = 0
  while (reflectedDatesSet.has(day)) {
    streak += 1
    day = addDays(day, -1)
  }
  return streak
}

function computeLongestStreak(sortedDates) {
  let longest = 0
  let current = 0
  let previous = null
  for (const date of sortedDates) {
    current = previous !== null && addDays(previous, 1) === date ? current + 1 : 1
    longest = Math.max(longest, current)
    previous = date
  }
  return longest
}

// ---------------------------------------------------------------------------
// Year review
// ---------------------------------------------------------------------------

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

const inOrder = (memories) =>
  memories.toSorted(
    (a, b) => compareText(a.date, b.date) || compareText(a.createdAt, b.createdAt),
  )

function countThemes(memories) {
  const themes = new Map()
  for (const tag of memories.flatMap((memory) => memory.tags)) {
    const key = tag.toLowerCase()
    const theme = themes.get(key) ?? { tag, count: 0 }
    theme.count += 1
    themes.set(key, theme)
  }
  return [...themes.values()]
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, TOP_THEMES)
}

/** The fullest note of each month, limited to the longest few, in date order. */
function pickHighlights(memories) {
  const fullestByMonth = new Map()
  for (const memory of memories) {
    const month = monthOf(memory.date)
    const fullest = fullestByMonth.get(month)
    if (!fullest || memory.note.length > fullest.note.length) fullestByMonth.set(month, memory)
  }
  const longest = [...fullestByMonth.values()]
    .sort((a, b) => b.note.length - a.note.length)
    .slice(0, HIGHLIGHTS)
  return inOrder(longest)
}

export function buildYearReview(year, memories, checkIns) {
  const entries = inOrder(memories.filter((memory) => yearOf(memory.date) === year))
  const dates = [...new Set(entries.map((entry) => entry.date))]
  const checkInByDate = new Map(checkIns.map((checkIn) => [checkIn.date, checkIn]))

  const monthlyCounts = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, count: 0 }))
  const toneCounts = Object.fromEntries(TONES.map((tone) => [tone, 0]))
  const promptMoments = []

  for (const entry of entries) {
    monthlyCounts[monthOf(entry.date) - 1].count += 1
    toneCounts[entry.tone] += 1
    if (entry.source !== 'reflection' && !entry.promptQuestion) continue
    const checkIn = checkInByDate.get(entry.date)
    const matchingCheckIn =
      checkIn &&
      (entry.isSample || !checkIn.isSample) &&
      (!entry.promptQuestion || checkIn.promptQuestion === entry.promptQuestion)
        ? checkIn
        : null
    const question = entry.promptQuestion ?? matchingCheckIn?.promptQuestion
    if (!question) continue
    promptMoments.push({
      memoryId: entry.id,
      date: entry.date,
      question,
      answer: entry.note,
      aiSummary: entry.aiSummary ?? matchingCheckIn?.aiSummary ?? null,
    })
  }

  return {
    year,
    totalMemories: entries.length,
    activeDays: dates.length,
    longestStreak: computeLongestStreak(dates),
    monthlyCounts,
    toneCounts,
    topThemes: countThemes(entries),
    promptMoments,
    highlights: pickHighlights(entries),
    firstDate: dates.at(0) ?? null,
    lastDate: dates.at(-1) ?? null,
  }
}

const REVIEW_TEXT = {
  en: {
    locale: 'en-US',
    empty: 'No memories this year.',
    memories: (n) => (n === 1 ? '1 memory' : `${n} memories`),
    days: (n) => (n === 1 ? 'on 1 day' : `on ${n} days`),
    streak: (n) => `longest streak: ${n === 1 ? '1 day' : `${n} days`}`,
    tones: { calm: 'Calm', grateful: 'Grateful', spark: 'Spark', tender: 'Tender', proud: 'Proud' },
    toneHeading: 'Tones',
    themeHeading: 'Themes',
    highlightHeading: 'Highlights',
    sample: 'Example',
  },
  de: {
    locale: 'de-DE',
    empty: 'Keine Erinnerungen in diesem Jahr.',
    memories: (n) => (n === 1 ? '1 Erinnerung' : `${n} Erinnerungen`),
    days: (n) => (n === 1 ? 'an 1 Tag' : `an ${n} Tagen`),
    streak: (n) => `längste Serie: ${n === 1 ? '1 Tag' : `${n} Tage`}`,
    tones: { calm: 'Ruhig', grateful: 'Dankbar', spark: 'Funke', tender: 'Zart', proud: 'Stolz' },
    toneHeading: 'Stimmungen',
    themeHeading: 'Themen',
    highlightHeading: 'Höhepunkte',
    sample: 'Beispiel',
  },
}

/** Keeps the user's line breaks and stops a note from adding headings to the booklet. */
function noteToMarkdown(note) {
  return note
    .replace(/^ {0,3}(?=#{1,6}(?:\s|$)|=+\s*$|-+\s*$)/gm, '\\')
    .replace(/([^\n])\n(?=[^\n])/g, '$1  \n')
}

export function formatReviewMarkdown(review, memories, lang) {
  const text = REVIEW_TEXT[lang]
  const format = (options) => {
    const formatter = new Intl.DateTimeFormat(text.locale, { timeZone: 'UTC', ...options })
    return (date) => formatter.format(toUtcMs(date))
  }
  const dayAndMonth = format({ day: 'numeric', month: 'long' })
  const monthName = format({ month: 'long' })

  const blocks = [`# Dayjar ${review.year}`]
  if (review.totalMemories === 0) return `${[...blocks, text.empty].join('\n\n')}\n`

  blocks.push(
    `${text.memories(review.totalMemories)} ${text.days(review.activeDays)}, ${text.streak(review.longestStreak)}`,
  )
  const tones = TONES.filter((tone) => review.toneCounts[tone] > 0)
  blocks.push(
    `## ${text.toneHeading}`,
    tones.map((tone) => `- ${text.tones[tone]}: ${review.toneCounts[tone]}`).join('\n'),
  )
  if (review.topThemes.length > 0) {
    blocks.push(
      `## ${text.themeHeading}`,
      review.topThemes.map(({ tag, count }) => `- ${tag}: ${count}`).join('\n'),
    )
  }
  blocks.push(
    `## ${text.highlightHeading}`,
    review.highlights.map(({ date, title }) => `- ${dayAndMonth(date)}: ${title}`).join('\n'),
  )

  let currentMonth = null
  for (const entry of inOrder(memories.filter((memory) => yearOf(memory.date) === review.year))) {
    if (monthOf(entry.date) !== currentMonth) {
      currentMonth = monthOf(entry.date)
      blocks.push(`## ${monthName(entry.date)}`)
    }
    blocks.push(`### ${dayAndMonth(entry.date)}: ${entry.title}`)
    if (entry.promptQuestion) {
      blocks.push(entry.promptQuestion.split(/\n+/).map((line) => `> ${line}`).join('\n'))
    }
    blocks.push(noteToMarkdown(entry.note))
    const details = [text.tones[entry.tone], ...entry.tags]
    if (entry.isSample) details.push(text.sample)
    blocks.push(`*${details.join(' · ')}*`)
  }
  return `${blocks.join('\n\n')}\n`
}

// ---------------------------------------------------------------------------
// Calendar reminder
// ---------------------------------------------------------------------------

const REMINDER_TEXT = {
  en: { title: 'Evening reflection', body: 'What would you like to keep from today?' },
  de: { title: 'Abendreflexion', body: 'Was möchtest du von heute behalten?' },
}

const escapeIcsText = (value) =>
  value.replace(/[\\;,]/g, (character) => `\\${character}`).replace(/\r?\n/g, '\\n')

/** RFC 5545 limits a line to 75 octets, so umlauts count twice. */
function foldIcsLine(line) {
  const parts = []
  let part = ''
  let octets = 0
  for (const character of line) {
    const size = new TextEncoder().encode(character).length
    if (octets + size > 75) {
      parts.push(part)
      part = ' '
      octets = 1
    }
    part += character
    octets += size
  }
  return [...parts, part].join('\r\n')
}

/** The start time has no zone, so the reminder rings at the same local hour everywhere. */
export function buildReminderIcs({ hour, minute, lang, url = null, now = new Date() }) {
  const text = REMINDER_TEXT[lang]
  const day = localDateString(now).replaceAll('-', '')
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dayjar//Daily Reflection//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:daily-reflection@dayjar.local',
    `DTSTAMP:${stamp}`,
    `DTSTART:${day}T${pad(hour)}${pad(minute)}00`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeIcsText(text.title)}`,
    `DESCRIPTION:${escapeIcsText(url ? `${text.body}\n${url}` : text.body)}`,
    ...(url ? [`URL:${url}`] : []),
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0S',
    `DESCRIPTION:${escapeIcsText(text.body)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`
}
