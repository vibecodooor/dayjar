import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import {
  applyMemoryPatch,
  buildYearReview,
  computeStreakDays,
  computeTodayState,
  computeWeekRhythm,
  formatReviewMarkdown,
  yearOf,
} from './domain.mjs'
import { buildSamples, localizeCheckIn, localizeMemory } from './samples.mjs'

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    note TEXT NOT NULL,
    ai_summary TEXT,
    prompt_question TEXT,
    tone TEXT NOT NULL,
    source TEXT NOT NULL,
    tags TEXT NOT NULL,
    is_sample INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS memories_by_date ON memories (date);
  CREATE TABLE IF NOT EXISTS daily_checkins (
    date TEXT PRIMARY KEY,
    ai_summary TEXT NOT NULL,
    prompt_question TEXT NOT NULL,
    source_topics TEXT NOT NULL,
    language TEXT NOT NULL,
    is_sample INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) STRICT;
`

const INSERT_MEMORY = `
  INSERT INTO memories
    (id, date, title, note, ai_summary, prompt_question, tone, source, tags, is_sample, created_at, updated_at)
  VALUES
    (:id, :date, :title, :note, :aiSummary, :promptQuestion, :tone, :source, :tags, :isSample, :createdAt, :updatedAt)
`

const REPLACE_MEMORY = `
  ${INSERT_MEMORY}
  ON CONFLICT (id) DO UPDATE SET
    date = excluded.date, title = excluded.title, note = excluded.note,
    ai_summary = excluded.ai_summary, prompt_question = excluded.prompt_question,
    tone = excluded.tone, source = excluded.source, tags = excluded.tags,
    is_sample = excluded.is_sample, created_at = excluded.created_at, updated_at = excluded.updated_at
`

const RESTORE_MEMORY = `${INSERT_MEMORY} ON CONFLICT (id) DO NOTHING`

const INSERT_CHECK_IN = `
  INSERT INTO daily_checkins
    (date, ai_summary, prompt_question, source_topics, language, is_sample, updated_at)
  VALUES
    (:date, :aiSummary, :promptQuestion, :sourceTopics, :language, :isSample, :updatedAt)
`

const REPLACE_CHECK_IN = `
  ${INSERT_CHECK_IN}
  ON CONFLICT (date) DO UPDATE SET
    ai_summary = excluded.ai_summary, prompt_question = excluded.prompt_question,
    source_topics = excluded.source_topics, language = excluded.language,
    is_sample = excluded.is_sample, updated_at = excluded.updated_at
`

const NEWEST_FIRST = 'ORDER BY date DESC, created_at DESC, rowid DESC'

const toMemory = (row) => ({
  id: row.id,
  date: row.date,
  year: yearOf(row.date),
  title: row.title,
  note: row.note,
  aiSummary: row.ai_summary,
  promptQuestion: row.prompt_question,
  tone: row.tone,
  source: row.source,
  tags: JSON.parse(row.tags),
  isSample: row.is_sample === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const toCheckIn = (row) => ({
  date: row.date,
  aiSummary: row.ai_summary,
  promptQuestion: row.prompt_question,
  sourceTopics: JSON.parse(row.source_topics),
  language: row.language,
  isSample: row.is_sample === 1,
  updatedAt: row.updated_at,
})

const memoryParams = ({ year, ...memory }) => ({
  ...memory,
  tags: JSON.stringify(memory.tags),
  isSample: Number(memory.isSample),
})

const checkInParams = (checkIn) => ({
  ...checkIn,
  sourceTopics: JSON.stringify(checkIn.sourceTopics),
  isSample: Number(checkIn.isSample),
})

const HEADLINES = {
  en: 'What would you like to keep from today?',
  de: 'Was möchtest du von heute behalten?',
}

/** Lets "ubung" find "Übung". SQLite's LIKE only ignores case for ASCII. */
const foldForSearch = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

const matchesSearch = (memory, needle) =>
  [memory.title, memory.note, memory.aiSummary, memory.promptQuestion, ...memory.tags].some(
    (text) => text && foldForSearch(text).includes(needle),
  )

const BUSY_TIMEOUT_MS = 5000
const SQLITE_BUSY = 5

/**
 * SQLite can skip busy_timeout while it switches a new file to WAL, so two
 * processes that create the jar together would otherwise fail.
 */
function enableWal(db) {
  const deadline = Date.now() + BUSY_TIMEOUT_MS
  for (;;) {
    try {
      db.exec('PRAGMA journal_mode = WAL')
      return
    } catch (error) {
      if (error.errcode !== SQLITE_BUSY || Date.now() > deadline) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  }
}

/** Expects input that the parsers in domain.mjs have already accepted. */
export class DayjarStore {
  #db

  constructor({ dataDir } = {}) {
    this.dataDir = path.resolve(
      dataDir || process.env.DAYJAR_DATA_DIR || path.join(homedir(), '.dayjar'),
    )
    mkdirSync(this.dataDir, { recursive: true, mode: 0o700 })
    this.#db = new DatabaseSync(path.join(this.dataDir, 'dayjar.db'))
    // The web server and the MCP server open the same file, so wait for the other writer.
    this.#db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`)
    enableWal(this.#db)
    this.#db.exec('PRAGMA foreign_keys = ON')
    this.#db.exec(SCHEMA)
  }

  close() {
    if (this.#db.isOpen) this.#db.close()
  }

  // --- Daily summaries ---

  saveDailySummary(input) {
    const checkIn = { ...input, isSample: false, updatedAt: new Date().toISOString() }
    this.#run(REPLACE_CHECK_IN, checkInParams(checkIn))
    return checkIn
  }

  // --- Memories ---

  addMemory(input) {
    const now = new Date().toISOString()
    const memory = {
      id: randomUUID(),
      ...input,
      year: yearOf(input.date),
      isSample: false,
      createdAt: now,
      updatedAt: now,
    }
    this.#run(INSERT_MEMORY, memoryParams(memory))
    return this.getMemoryById(memory.id)
  }

  /** An edited sample becomes the user's own memory, so clearing samples keeps it. */
  updateMemory(id, patch, lang = 'en') {
    return this.#transaction(() => {
      const memory = this.getMemoryById(id, lang)
      if (!memory) return null
      const updated = {
        ...applyMemoryPatch(memory, patch),
        isSample: false,
        updatedAt: new Date().toISOString(),
      }
      this.#run(REPLACE_MEMORY, memoryParams(updated))
      return updated
    })
  }

  deleteMemory(id, lang = 'en') {
    const row = this.#get('DELETE FROM memories WHERE id = ? RETURNING *', id)
    return row ? localizeMemory(toMemory(row), lang) : null
  }

  restoreMemory(memory, lang = 'en') {
    this.#run(RESTORE_MEMORY, memoryParams(memory))
    return this.getMemoryById(memory.id, lang)
  }

  getMemoryById(id, lang = 'en') {
    const row = this.#get('SELECT * FROM memories WHERE id = ?', id)
    return row ? localizeMemory(toMemory(row), lang) : null
  }

  listMemories({
    year = null,
    month = null,
    tone = null,
    search = null,
    includeSamples = true,
    limit = null,
    lang = 'en',
  } = {}) {
    const needle = search && foldForSearch(search)
    const filtered = `FROM memories
       WHERE (:year IS NULL OR CAST(substr(date, 1, 4) AS INTEGER) = :year)
         AND (:month IS NULL OR CAST(substr(date, 6, 2) AS INTEGER) = :month)
         AND (:tone IS NULL OR tone = :tone)
         AND (:includeSamples = 1 OR is_sample = 0)`
    // One statement, so a write from another process cannot come between the rows and their total.
    // Search runs on the localized text, so it needs every row. SQLite reads -1 as no limit.
    const rows = this.#all(
      `SELECT *, CASE WHEN :limit >= 0 THEN (SELECT count(*) ${filtered}) END AS total
       ${filtered} ${NEWEST_FIRST} LIMIT :limit`,
      {
        year,
        month,
        tone,
        includeSamples: Number(includeSamples),
        limit: needle || limit === null ? -1 : limit,
      },
    )
    const matches = rows
      .map((row) => localizeMemory(toMemory(row), lang))
      .filter((memory) => !needle || matchesSearch(memory, needle))
    return {
      memories: needle && limit !== null ? matches.slice(0, limit) : matches,
      total: rows[0]?.total ?? matches.length,
      years: this.#all(
        'SELECT DISTINCT CAST(substr(date, 1, 4) AS INTEGER) AS year FROM memories ORDER BY year DESC',
      ).map((row) => row.year),
      sampleCount: this.#countSamples(),
    }
  }

  /** Avoids `excludeId` unless it is the only memory there is. */
  drawRandomMemory({ year = null, excludeId = null, lang = 'en' } = {}) {
    const row = this.#get(
      `SELECT * FROM memories
       WHERE :year IS NULL OR CAST(substr(date, 1, 4) AS INTEGER) = :year
       ORDER BY id IS :excludeId, random() LIMIT 1`,
      { year, excludeId },
    )
    return row ? localizeMemory(toMemory(row), lang) : null
  }

  // --- Samples ---

  /** Seeds an empty database once. Returns whether it did. */
  seedIfFresh(todayDate) {
    return this.#transaction(() => {
      if (this.#get("SELECT 1 FROM meta WHERE key = 'seeded'")) return false
      this.#setMeta('seeded', '1')
      const hasData = this.#get(
        'SELECT 1 FROM memories UNION ALL SELECT 1 FROM daily_checkins LIMIT 1',
      )
      if (hasData) return false
      this.#insertMissingSamples(buildSamples(todayDate))
      return true
    })
  }

  clearSamples(lang = 'en') {
    return this.#transaction(() => {
      const memories = this.#all('DELETE FROM memories WHERE is_sample = 1 RETURNING *')
      const checkIns = this.#all('DELETE FROM daily_checkins WHERE is_sample = 1 RETURNING *')
      this.#setMeta('samples_cleared', '1')
      return {
        memories: memories.map((row) => localizeMemory(toMemory(row), lang)),
        checkIns: checkIns.map((row) => localizeCheckIn(toCheckIn(row), lang)),
      }
    })
  }

  /** Never replaces something the user has written since the samples were cleared. */
  restoreSamples(items) {
    return this.#transaction(() => {
      this.#insertMissingSamples(items)
      this.#setMeta('samples_cleared', '0')
      return { sampleCount: this.#countSamples() }
    })
  }

  // --- Read models ---

  getTodaySnapshot(date, lang = 'en') {
    const checkInRow = this.#get('SELECT * FROM daily_checkins WHERE date = ?', date)
    const checkIn = checkInRow ? localizeCheckIn(toCheckIn(checkInRow), lang) : null
    const entries = this.#all(`SELECT * FROM memories WHERE date = ? ${NEWEST_FIRST}`, date).map(
      (row) => localizeMemory(toMemory(row), lang),
    )
    const reflectedDates = new Set(
      this.#all('SELECT DISTINCT date FROM memories').map((row) => row.date),
    )
    const year = yearOf(date)
    return {
      ...computeTodayState(date, checkIn, entries),
      date,
      lang,
      year,
      jarCount: this.#get(
        'SELECT count(*) AS count FROM memories WHERE CAST(substr(date, 1, 4) AS INTEGER) = ?',
        year,
      ).count,
      weekRhythm: computeWeekRhythm(date, reflectedDates),
      streakDays: computeStreakDays(date, reflectedDates),
      sampleCount: this.#countSamples(),
    }
  }

  getYearReview(year, { lang = 'en', includeSamples = true } = {}) {
    const { memories } = this.listMemories({ year, includeSamples, lang })
    const checkIns = this.#all(
      `SELECT * FROM daily_checkins
       WHERE CAST(substr(date, 1, 4) AS INTEGER) = ? AND (? = 1 OR is_sample = 0)`,
      year,
      Number(includeSamples),
    ).map((row) => localizeCheckIn(toCheckIn(row), lang))
    return buildYearReview(year, memories, checkIns)
  }

  getYearMarkdown(year, { lang = 'en', includeSamples = true } = {}) {
    const review = this.getYearReview(year, { lang, includeSamples })
    const { memories } = this.listMemories({ year, includeSamples, lang })
    return formatReviewMarkdown(review, memories, lang)
  }

  getWidgetPayload(date, lang = 'en') {
    const { kind, checkIn, entries, year, jarCount, streakDays, weekRhythm } =
      this.getTodaySnapshot(date, lang)
    const headline = entries?.[0].title ?? checkIn?.promptQuestion ?? HEADLINES[lang]
    return { date, lang, kind, headline, year, jarCount, streakDays, weekRhythm }
  }

  // --- Database helpers ---

  #insertMissingSamples({ memories, checkIns }) {
    for (const memory of memories) {
      this.#run(`${INSERT_MEMORY} ON CONFLICT (id) DO NOTHING`, memoryParams(memory))
    }
    for (const checkIn of checkIns) {
      this.#run(`${INSERT_CHECK_IN} ON CONFLICT (date) DO NOTHING`, checkInParams(checkIn))
    }
  }

  #countSamples() {
    return this.#get('SELECT count(*) AS count FROM memories WHERE is_sample = 1').count
  }

  #setMeta(key, value) {
    this.#run(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      value,
    )
  }

  /** IMMEDIATE takes the write lock first, so another process cannot write between our reads and writes. */
  #transaction(work) {
    this.#db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.#db.exec('COMMIT')
      return result
    } catch (error) {
      this.#db.exec('ROLLBACK')
      throw error
    }
  }

  #run(sql, ...params) {
    return this.#db.prepare(sql).run(...params)
  }

  #get(sql, ...params) {
    return this.#db.prepare(sql).get(...params)
  }

  #all(sql, ...params) {
    return this.#db.prepare(sql).all(...params)
  }
}
