import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'

import {
  VERSION,
  ValidationError,
  applyMemoryPatch,
  buildReminderIcs,
  buildYearReview,
  computeStreakDays,
  computeTodayState,
  computeWeekRhythm,
  deriveTitleFromNote,
  formatReviewMarkdown,
  localDateString,
  normalizeLanguage,
  parseDailySummaryInput,
  parseDateString,
  parseMemoryInput,
  parseMemoryPatch,
  parseMemoryQuery,
} from '../src/domain.mjs'

const today = '2026-12-31'

const memory = (overrides) => ({
  id: overrides.id ?? `${overrides.date}-${overrides.title ?? 'x'}`,
  title: 'A title',
  note: 'A note',
  aiSummary: null,
  promptQuestion: null,
  tone: 'calm',
  source: 'user',
  tags: [],
  isSample: false,
  createdAt: `${overrides.date}T20:00:00.000Z`,
  updatedAt: `${overrides.date}T20:00:00.000Z`,
  ...overrides,
  year: Number(overrides.date.slice(0, 4)),
})

test('VERSION matches package.json', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(VERSION, manifest.version)
})

describe('parsing', () => {
  test('accepts real dates only', () => {
    assert.equal(parseDateString('2028-02-29'), '2028-02-29')
    for (const value of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-1-1', '', null, 20260101]) {
      assert.throws(() => parseDateString(value), ValidationError, String(value))
    }
  })

  test('maps German locales to de and everything else to en', () => {
    assert.deepEqual(
      ['de', 'DE', 'de-AT', 'de_DE', 'en-US', 'den', 'fr', undefined, 7].map(normalizeLanguage),
      ['de', 'de', 'de', 'de', 'en', 'en', 'en', 'en', 'en'],
    )
  })

  test('fills in defaults for a bare note', () => {
    assert.deepEqual(parseMemoryInput({ note: '  Coffee on the steps.  ' }, { today }), {
      date: today,
      title: 'Coffee on the steps',
      note: 'Coffee on the steps.',
      aiSummary: null,
      promptQuestion: null,
      tone: 'calm',
      source: 'user',
      tags: [],
    })
  })

  test('an answer to a question is a reflection', () => {
    const parsed = parseMemoryInput({ note: 'The walk.', promptQuestion: 'What helped?' }, { today })
    assert.equal(parsed.source, 'reflection')
  })

  test('cleans tags and drops repeats', () => {
    const parsed = parseMemoryInput({ note: 'x', tags: ['#Walk', ' walk ', '', 'Rain  day'] }, { today })
    assert.deepEqual(parsed.tags, ['Walk', 'Rain day'])
  })

  test('names the field that is wrong', () => {
    const cases = [
      [{}, 'note'],
      [{ note: '   ' }, 'note'],
      [{ note: 5 }, 'note'],
      [{ note: 'x'.repeat(5001) }, 'note'],
      [{ note: 'x', tone: 'angry' }, 'tone'],
      [{ note: 'x', source: 'robot' }, 'source'],
      [{ note: 'x', tags: 'walk' }, 'tags'],
      [{ note: 'x', tags: [1] }, 'tags'],
      [{ note: 'x', date: '2026-02-30' }, 'date'],
    ]
    for (const [input, field] of cases) {
      assert.throws(
        () => parseMemoryInput(input, { today }),
        (error) => error instanceof ValidationError && error.field === field,
        JSON.stringify(input),
      )
    }
    for (const input of [null, [], 'text']) {
      assert.throws(() => parseMemoryInput(input, { today }), ValidationError)
    }
  })

  test('a daily summary needs both a summary and a question', () => {
    assert.deepEqual(
      parseDailySummaryInput(
        { summary: 'A quiet day.', question: 'What stayed?', sourceTopics: ['work'], lang: 'de-AT' },
        { today },
      ),
      {
        date: today,
        aiSummary: 'A quiet day.',
        promptQuestion: 'What stayed?',
        sourceTopics: ['work'],
        language: 'de',
      },
    )
    assert.throws(() => parseDailySummaryInput({ summary: 'A quiet day.' }, { today }), {
      field: 'question',
    })
    assert.throws(() => parseDailySummaryInput({ question: 'What stayed?' }, { today }), {
      field: 'summary',
    })
  })

  test('query strings become typed filters', () => {
    assert.deepEqual(parseMemoryQuery({ year: '2026', month: '3', includeSamples: 'false' }), {
      year: 2026,
      month: 3,
      tone: null,
      search: null,
      includeSamples: false,
      limit: null,
    })
    for (const query of [{ year: 'abc' }, { month: '13' }, { month: '1.5' }, { limit: '0' }]) {
      assert.throws(() => parseMemoryQuery(query), ValidationError, JSON.stringify(query))
    }
  })
})

describe('titles', () => {
  test('uses the first sentence', () => {
    assert.equal(deriveTitleFromNote('Lunch outside today. Then rain.'), 'Lunch outside today')
    assert.equal(deriveTitleFromNote('Was that really it? Yes.'), 'Was that really it?')
    assert.equal(deriveTitleFromNote('First line\nsecond line'), 'First line')
  })

  test('does not split German dates and abbreviations', () => {
    assert.equal(deriveTitleFromNote('Heute war der 3. Mai und warm. Schön.'), 'Heute war der 3. Mai und warm')
    assert.equal(deriveTitleFromNote('Kleine Dinge, z. B. Tee. Mehr nicht.'), 'Kleine Dinge, z. B. Tee')
  })

  test('cuts a long sentence at a word and keeps emoji whole', () => {
    assert.equal(
      deriveTitleFromNote(`${'walking '.repeat(12)}home`),
      `${'walking '.repeat(7).trim()}…`,
    )
    assert.equal(deriveTitleFromNote('🌿'.repeat(80)), `${'🌿'.repeat(59)}…`)
  })

  test('a derived title follows the note and a written title stays', () => {
    const derived = memory({ date: today, title: 'Old note', note: 'Old note.' })
    assert.equal(applyMemoryPatch(derived, parseMemoryPatch({ note: 'New note.' })).title, 'New note')

    const written = memory({ date: today, title: 'My title', note: 'Old note.' })
    assert.equal(applyMemoryPatch(written, parseMemoryPatch({ note: 'New note.' })).title, 'My title')
    assert.equal(applyMemoryPatch(written, parseMemoryPatch({ title: '' })).title, 'Old note')
  })

  test('an empty change is rejected', () => {
    assert.throws(() => parseMemoryPatch({}), ValidationError)
    assert.throws(() => parseMemoryPatch({ date: today }), ValidationError)
  })
})

describe('today', () => {
  const checkIn = { date: today, aiSummary: 'A day.', promptQuestion: 'What stayed?' }

  test('moves from awaiting to waiting to kept', () => {
    const entry = memory({ date: today })
    assert.deepEqual(computeTodayState(today, null, []), { kind: 'awaiting_summary' })
    assert.deepEqual(computeTodayState(today, checkIn, []), { kind: 'prompt_waiting', checkIn })
    assert.deepEqual(computeTodayState(today, checkIn, [entry]), {
      kind: 'kept',
      entries: [entry],
      checkIn,
    })
    assert.deepEqual(computeTodayState(today, null, [entry]), {
      kind: 'kept',
      entries: [entry],
      checkIn: null,
    })
  })

  test('ignores entries from other days', () => {
    assert.equal(computeTodayState(today, null, [memory({ date: '2026-12-30' })]).kind, 'awaiting_summary')
  })

  test('uses the local calendar day', () => {
    assert.equal(localDateString(new Date(2026, 0, 5, 0, 1)), '2026-01-05')
    assert.equal(localDateString(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
  })
})

describe('rhythm', () => {
  test('shows seven days ending today, across a new year', () => {
    const week = computeWeekRhythm('2027-01-02', new Set(['2026-12-31', '2027-01-02']))
    assert.deepEqual(
      week.map((day) => day.date),
      ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'],
    )
    assert.deepEqual(week.map((day) => day.weekdayIndex), [0, 1, 2, 3, 4, 5, 6])
    assert.deepEqual(week.map((day) => day.kept), [false, false, false, false, true, false, true])
    assert.deepEqual(week.map((day) => day.isToday), [false, false, false, false, false, false, true])
  })

  test('an open today keeps the streak, a missed yesterday ends it', () => {
    const dates = new Set(['2026-12-29', '2026-12-30', '2026-12-31'])
    assert.equal(computeStreakDays('2026-12-31', dates), 3)
    assert.equal(computeStreakDays('2027-01-01', dates), 3)
    assert.equal(computeStreakDays('2027-01-02', dates), 0)
    assert.equal(computeStreakDays('2027-01-01', new Set([...dates, '2027-01-01'])), 4)
    assert.equal(computeStreakDays('2027-01-01', new Set()), 0)
  })

  test('counts every day across both clock changes', () => {
    assert.equal(computeStreakDays('2026-03-30', new Set(['2026-03-28', '2026-03-29', '2026-03-30'])), 3)
    assert.equal(computeStreakDays('2026-10-26', new Set(['2026-10-24', '2026-10-25', '2026-10-26'])), 3)
  })
})

describe('year review', () => {
  const memories = [
    memory({ id: 'd', date: '2026-03-02', title: 'Late', note: 'Longest note of March', tags: ['walk'] }),
    memory({ id: 'a', date: '2025-12-31', tags: ['other year'] }),
    memory({ id: 'b', date: '2026-01-31', tone: 'proud', tags: ['Walk', 'tea'] }),
    memory({ id: 'c', date: '2026-02-01', tone: 'proud', source: 'reflection', note: 'The call' }),
    memory({ id: 'e', date: '2026-03-02', title: 'Early', note: 'Short', createdAt: '2026-03-02T08:00:00.000Z' }),
  ]
  const checkIns = [
    { date: '2026-02-01', aiSummary: 'You called home.', promptQuestion: 'Who did you miss?', isSample: false },
    { date: '2026-03-02', aiSummary: 'You walked.', promptQuestion: 'Where to?', isSample: false },
  ]
  const review = buildYearReview(2026, memories, checkIns)

  test('does not attach a sample or mismatched check-in summary to a real memory', () => {
    const real = memory({
      id: 'r1',
      date: '2026-05-01',
      source: 'reflection',
      promptQuestion: 'What stayed?',
      aiSummary: null,
      note: 'Quiet walk.',
      isSample: false,
    })
    const sampleCheckIn = {
      date: '2026-05-01',
      aiSummary: 'Fictional sample summary.',
      promptQuestion: 'What stayed?',
      isSample: true,
    }
    const replacedCheckIn = {
      date: '2026-05-01',
      aiSummary: 'Different real summary.',
      promptQuestion: 'A different question?',
      isSample: false,
    }
    assert.equal(buildYearReview(2026, [real], [sampleCheckIn]).promptMoments[0].aiSummary, null)
    assert.equal(buildYearReview(2026, [real], [replacedCheckIn]).promptMoments[0].aiSummary, null)
  })

  test('summarizes only the requested year', () => {
    assert.equal(review.totalMemories, 4)
    assert.equal(review.activeDays, 3)
    assert.equal(review.longestStreak, 2)
    assert.equal(review.firstDate, '2026-01-31')
    assert.equal(review.lastDate, '2026-03-02')
    assert.deepEqual(
      review.monthlyCounts.map(({ count }) => count),
      [1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    )
    assert.deepEqual(review.toneCounts, { calm: 2, grateful: 0, spark: 0, tender: 0, proud: 2 })
    assert.deepEqual(review.topThemes, [{ tag: 'Walk', count: 2 }, { tag: 'tea', count: 1 }])
    assert.deepEqual(review.highlights.map(({ id }) => id), ['b', 'c', 'd'])
  })

  test('pairs a reflection with the question asked that day', () => {
    assert.deepEqual(review.promptMoments, [
      {
        memoryId: 'c',
        date: '2026-02-01',
        question: 'Who did you miss?',
        answer: 'The call',
        aiSummary: 'You called home.',
      },
    ])
  })

  test('an empty year is still a complete review', () => {
    const empty = buildYearReview(2030, memories, checkIns)
    assert.equal(empty.totalMemories, 0)
    assert.equal(empty.longestStreak, 0)
    assert.equal(empty.monthlyCounts.length, 12)
    assert.equal(empty.firstDate, null)
    assert.equal(formatReviewMarkdown(empty, memories, 'en'), '# Dayjar 2030\n\nNo memories this year.\n')
  })

  test('the booklet reads in date order and in the chosen language', () => {
    const english = formatReviewMarkdown(review, memories, 'en')
    assert.match(english, /^# Dayjar 2026\n\n4 memories on 3 days, longest streak: 2 days\n/)
    assert.ok(english.indexOf('### March 2: Early') < english.indexOf('### March 2: Late'))
    assert.ok(!english.includes('other year'))

    const german = formatReviewMarkdown(review, memories, 'de')
    assert.match(german, /4 Erinnerungen an 3 Tagen, längste Serie: 2 Tage/)
    assert.match(german, /## März\n\n### 2\. März: Early/)
  })

  test('a note cannot add headings to the booklet', () => {
    const entry = memory({ date: '2026-05-05', note: '# Big\nline two\n---\nend' })
    const markdown = formatReviewMarkdown(buildYearReview(2026, [entry], []), [entry], 'en')
    assert.ok(markdown.includes('\\# Big  \nline two  \n\\---  \nend'))
  })
})

describe('calendar reminder', () => {
  const now = new Date(2026, 11, 31, 9, 0)
  const unfold = (ics) => ics.replace(/\r\n /g, '')

  test('repeats daily at the chosen local time, including midnight', () => {
    const lines = buildReminderIcs({ hour: 21, minute: 0, lang: 'en', now }).split('\r\n')
    assert.ok(lines.includes('DTSTART:20261231T210000'))
    assert.ok(lines.includes('RRULE:FREQ=DAILY'))
    assert.ok(lines.includes('SUMMARY:Evening reflection'))
    for (const name of ['UID', 'DTSTAMP', 'TRIGGER', 'ACTION']) {
      assert.ok(lines.some((line) => line.startsWith(`${name}:`)), name)
    }
    assert.match(buildReminderIcs({ hour: 0, minute: 0, lang: 'en', now }), /DTSTART:20261231T000000\r\n/)
  })

  test('folds long lines at 75 octets and escapes text', () => {
    const url = `https://dayjar.example/${'ü,'.repeat(60)}`
    const ics = buildReminderIcs({ hour: 21, minute: 5, lang: 'de', url, now })
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
    assert.ok(!/[^\r]\n/.test(ics))
    for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line)
    assert.ok(unfold(ics).includes(`URL:${url}\r\n`))
    assert.ok(
      unfold(ics).includes(
        `DESCRIPTION:Was möchtest du von heute behalten?\\n${url.replaceAll(',', '\\,')}\r\n`,
      ),
    )
  })
})
