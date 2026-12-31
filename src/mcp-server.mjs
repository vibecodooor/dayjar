#!/usr/bin/env node
import { existsSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import {
  LANGUAGES,
  LIMITS,
  SOURCES,
  TONES,
  VERSION,
  ValidationError,
  localDateString,
  normalizeLanguage,
  parseBoolean,
  parseDailySummaryInput,
  parseDateString,
  parseMemoryInput,
  parseMemoryQuery,
  parseYear,
  yearOf,
} from './domain.mjs'
import { DayjarStore } from './store.mjs'

const PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05']
const LIST_LIMIT = 50

const INSTRUCTIONS =
  'Dayjar keeps one short reflection a day. In the evening, save a summary of the day in two or three sentences with one open question. Add a memory only when the user answers or asks for it, because it marks the day as kept. Items with isSample: true are fictional starter content, not the user’s life.'

const RPC = {
  parseError: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internalError: -32603,
  resourceNotFound: -32002,
}

class RpcError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

const dateSchema = { type: 'string', format: 'date', description: 'YYYY-MM-DD. Defaults to today.' }
const langSchema = { type: 'string', enum: LANGUAGES, description: 'Defaults to en.' }
const yearSchema = { type: 'integer', minimum: 1900, maximum: 9999 }

const objectSchema = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})

function buildTools(store, today) {
  return [
    {
      name: 'dayjar_get_today',
      description:
        'Read one day: its state (awaiting_summary, prompt_waiting or kept), the saved summary and question, the memories of that day, the last seven days and the streak.',
      inputSchema: objectSchema({ date: dateSchema, lang: langSchema }),
      annotations: { readOnlyHint: true },
      run: ({ date, lang }) =>
        store.getTodaySnapshot(parseDateString(date ?? today()), normalizeLanguage(lang)),
    },
    {
      name: 'dayjar_save_daily_summary',
      description:
        'Save the summary of a day and one reflection question for the user to answer. Saving again for the same date replaces it.',
      inputSchema: objectSchema(
        {
          summary: {
            type: 'string',
            maxLength: LIMITS.aiSummary,
            description: 'What happened that day, in two or three sentences addressed to the user.',
          },
          question: {
            type: 'string',
            maxLength: LIMITS.promptQuestion,
            description: 'One open question about the day.',
          },
          date: dateSchema,
          sourceTopics: {
            type: 'array',
            items: { type: 'string', maxLength: LIMITS.sourceTopic },
            maxItems: LIMITS.sourceTopics,
            description: 'Short names of what the summary is based on.',
          },
          lang: { ...langSchema, description: 'Language of the text. Defaults to en.' },
        },
        ['summary', 'question'],
      ),
      annotations: { idempotentHint: true, destructiveHint: false },
      run: (args) => ({
        checkIn: store.saveDailySummary(parseDailySummaryInput(args, { today: today() })),
      }),
    },
    {
      name: 'dayjar_add_memory',
      description: 'Put a memory in the jar. The day then counts as kept.',
      inputSchema: objectSchema(
        {
          note: { type: 'string', maxLength: LIMITS.note, description: 'The memory itself.' },
          title: {
            type: 'string',
            maxLength: LIMITS.title,
            description: 'Defaults to the first sentence of the note.',
          },
          date: dateSchema,
          tone: { type: 'string', enum: TONES, description: 'Defaults to calm.' },
          source: {
            type: 'string',
            enum: SOURCES,
            description: 'Defaults to reflection when promptQuestion is set, otherwise to user.',
          },
          tags: {
            type: 'array',
            items: { type: 'string', maxLength: LIMITS.tag },
            maxItems: LIMITS.tags,
          },
          aiSummary: {
            type: 'string',
            maxLength: LIMITS.aiSummary,
            description: 'The summary the user was answering.',
          },
          promptQuestion: {
            type: 'string',
            maxLength: LIMITS.promptQuestion,
            description: 'The question the user was answering.',
          },
        },
        ['note'],
      ),
      annotations: { destructiveHint: false },
      run: (args) => ({ memory: store.addMemory(parseMemoryInput(args, { today: today() })) }),
    },
    {
      name: 'dayjar_list_memories',
      description: 'List memories, newest first. total counts every match, including those past the limit.',
      inputSchema: objectSchema({
        year: yearSchema,
        month: { type: 'integer', minimum: 1, maximum: 12 },
        tone: { type: 'string', enum: TONES },
        search: { type: 'string', maxLength: LIMITS.search },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          description: `Defaults to ${LIST_LIMIT}.`,
        },
        includeSamples: {
          type: 'boolean',
          description: 'Include the fictional starter memories. Defaults to true.',
        },
        lang: langSchema,
      }),
      annotations: { readOnlyHint: true },
      run: (args) =>
        store.listMemories({
          ...parseMemoryQuery(args, { limit: LIST_LIMIT }),
          lang: normalizeLanguage(args.lang),
        }),
    },
    {
      name: 'dayjar_draw_memory',
      description: 'Draw one random memory. memory is null when there is none.',
      inputSchema: objectSchema({ year: yearSchema, lang: langSchema }),
      annotations: { readOnlyHint: true },
      run: ({ year, lang }) => ({
        memory: store.drawRandomMemory({
          year: parseYear(year, null),
          lang: normalizeLanguage(lang),
        }),
      }),
    },
    {
      name: 'dayjar_year_review',
      description:
        'Review a year: memories per month, tones, themes, answered questions, highlights and the longest streak.',
      inputSchema: objectSchema({
        year: { ...yearSchema, description: 'Defaults to the current year.' },
        lang: langSchema,
        includeSamples: {
          type: 'boolean',
          description: 'Include the fictional starter memories. Defaults to true.',
        },
        includeMarkdown: {
          type: 'boolean',
          description: 'Also return the whole year as a Markdown booklet. Defaults to false.',
        },
      }),
      annotations: { readOnlyHint: true },
      run: (args) => {
        const year = parseYear(args.year, yearOf(today()))
        const lang = normalizeLanguage(args.lang)
        const includeSamples = parseBoolean(args.includeSamples, 'includeSamples', true)
        const review = store.getYearReview(year, { lang, includeSamples })
        return parseBoolean(args.includeMarkdown, 'includeMarkdown', false)
          ? { review, markdown: store.getYearMarkdown(year, { lang, includeSamples }) }
          : { review }
      },
    },
  ]
}

function buildResources(store, today) {
  return [
    {
      uri: 'dayjar://today',
      name: 'Today',
      description: 'The state of today, its summary, question and memories.',
      mimeType: 'application/json',
      read: () => store.getTodaySnapshot(today()),
    },
    {
      uri: 'dayjar://year/current',
      name: 'This year',
      description: 'The review of the current year so far.',
      mimeType: 'application/json',
      read: () => store.getYearReview(yearOf(today())),
    },
  ]
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const toJsonText = (value) => JSON.stringify(value, null, 2)

/** Escapes the two line separators that JSON allows but line-based clients split on. */
const toFrame = (message) =>
  JSON.stringify(message).replace(/[\u2028\u2029]/g, (character) =>
    character === '\u2028' ? '\\u2028' : '\\u2029',
  )

const rpcFailure = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })

function logUnexpected(error) {
  process.stderr.write(`dayjar: ${error?.stack ?? error}\n`)
}

/**
 * Returns a function that maps one decoded JSON-RPC message, or a batch of
 * them, to its response. The result is null when nothing must be sent.
 */
export function createMcpHandler(store, { today = () => localDateString(new Date()) } = {}) {
  const tools = new Map(buildTools(store, today).map((tool) => [tool.name, tool]))
  const resources = new Map(buildResources(store, today).map((item) => [item.uri, item]))

  function callTool({ name, arguments: args = {} }) {
    const tool = tools.get(name)
    if (!tool) throw new RpcError(RPC.invalidParams, `Unknown tool: ${name}`)
    try {
      if (!isObject(args)) throw new ValidationError('arguments must be a JSON object.')
      return { content: [{ type: 'text', text: toJsonText(tool.run(args)) }] }
    } catch (error) {
      const expected = error instanceof ValidationError
      if (!expected) logUnexpected(error)
      const problem = expected
        ? { error: error.message, field: error.field }
        : { error: 'Dayjar could not read or write the jar.', field: null }
      return { content: [{ type: 'text', text: toJsonText(problem) }], isError: true }
    }
  }

  function readResource({ uri }) {
    const resource = resources.get(uri)
    if (!resource) throw new RpcError(RPC.resourceNotFound, `Resource not found: ${uri}`)
    const { mimeType, read } = resource
    return { contents: [{ uri, mimeType, text: toJsonText(read()) }] }
  }

  const methods = {
    initialize: ({ protocolVersion }) => ({
      protocolVersion: PROTOCOL_VERSIONS.includes(protocolVersion)
        ? protocolVersion
        : PROTOCOL_VERSIONS[0],
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: 'dayjar', version: VERSION },
      instructions: INSTRUCTIONS,
    }),
    ping: () => ({}),
    'tools/list': () => ({ tools: [...tools.values()].map(({ run, ...tool }) => tool) }),
    'tools/call': callTool,
    'resources/list': () => ({
      resources: [...resources.values()].map(({ read, ...resource }) => resource),
    }),
    'resources/read': readResource,
  }

  function handleOne(message) {
    const id = message?.id
    const validId = typeof id === 'string' || Number.isInteger(id)
    const wellFormed =
      isObject(message) &&
      message.jsonrpc === '2.0' &&
      typeof message.method === 'string' &&
      (id === undefined || validId)
    if (!wellFormed) {
      return rpcFailure(validId ? id : null, RPC.invalidRequest, 'Invalid JSON-RPC request.')
    }
    if (id === undefined) return null

    const { method, params = {} } = message
    try {
      if (!Object.hasOwn(methods, method)) {
        throw new RpcError(RPC.methodNotFound, `Method not found: ${method}`)
      }
      if (!isObject(params)) throw new RpcError(RPC.invalidParams, 'params must be an object.')
      return { jsonrpc: '2.0', id, result: methods[method](params) }
    } catch (error) {
      if (error instanceof RpcError) return rpcFailure(id, error.code, error.message)
      logUnexpected(error)
      return rpcFailure(id, RPC.internalError, 'Internal error.')
    }
  }

  return function handle(message) {
    if (!Array.isArray(message)) return handleOne(message)
    if (message.length === 0) return handleOne(null)
    const responses = message.map(handleOne).filter((response) => response !== null)
    return responses.length > 0 ? responses : null
  }
}

/** Serves newline-delimited JSON-RPC until the client closes stdin. */
export async function runMcpServer({ dataDir } = {}) {
  const store = new DayjarStore({ dataDir })
  const handle = createMcpHandler(store)

  const send = (response) => {
    if (response !== null) process.stdout.write(`${toFrame(response)}\n`)
  }
  const answer = (line) => {
    if (!line.trim()) return
    let message
    try {
      message = JSON.parse(line)
    } catch {
      send(rpcFailure(null, RPC.parseError, 'Invalid JSON.'))
      return
    }
    send(handle(message))
  }
  // The client may exit without reading the last answer.
  process.stdout.on('error', () => process.exit(0))
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      store.close()
      process.exit(0)
    })
  }

  // Split by hand, because node:readline also splits on U+2028.
  process.stdin.setEncoding('utf8')
  let pending = ''
  for await (const chunk of process.stdin) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()
    lines.forEach(answer)
  }
  answer(pending)
  store.close()
}

// Real paths, because npm starts a bin through a symlink.
const isEntryPoint =
  existsSync(process.argv[1] ?? '') &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)

if (isEntryPoint) {
  runMcpServer().catch((error) => {
    logUnexpected(error)
    process.exitCode = 1
  })
}
