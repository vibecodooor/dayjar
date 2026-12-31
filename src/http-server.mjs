import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  VERSION,
  ValidationError,
  buildReminderIcs,
  localDateString,
  normalizeLanguage,
  parseBoolean,
  parseDailySummaryInput,
  parseDateString,
  parseInteger,
  parseMemoryInput,
  parseMemoryPatch,
  parseMemoryQuery,
  parseMemoryRecord,
  parseSampleItems,
  parseYear,
  yearOf,
} from './domain.mjs'

const BODY_LIMIT = 256 * 1024
// An oversized upload is read to its end so the client gets the 413 instead of
// a reset connection. Past this size the connection is closed.
const DRAIN_LIMIT = 16 * 1024 * 1024

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.sh': 'text/x-shellscript; charset=utf-8',
}

const CLI_PATH = fileURLToPath(new URL('./cli.mjs', import.meta.url))

class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message)
    this.status = status
    this.headers = headers
  }
}

const json = (value, status = 200) => ({
  status,
  headers: { 'content-type': MIME_TYPES['.json'], 'cache-control': 'no-store' },
  body: JSON.stringify(value),
})

const download = (body, contentType, filename) => ({
  status: 200,
  headers: {
    'content-type': contentType,
    'content-disposition': `attachment; filename="${filename}"`,
    'cache-control': 'no-store',
  },
  body,
})

function requireMemory(memory) {
  if (!memory) throw new HttpError(404, 'This memory does not exist.')
  return memory
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size <= BODY_LIMIT) chunks.push(chunk)
    else if (size > DRAIN_LIMIT) break
  }
  if (size > BODY_LIMIT) {
    throw new HttpError(413, `The request body is limited to ${BODY_LIMIT / 1024} KB.`, {
      connection: 'close',
    })
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON.')
  }
}

/**
 * Handlers receive `{ query, lang, id, origin, readBody }`. Exact paths are
 * looked up before the `/api/memories/:id` pattern.
 */
function buildRoutes(store, today) {
  const reviewOptions = ({ query, lang }) => ({
    year: parseYear(query.year, yearOf(today())),
    lang,
    includeSamples: parseBoolean(query.includeSamples, 'includeSamples', true),
  })

  const exact = {
    '/api/health': {
      GET: () => json({ ok: true, version: VERSION }),
    },
    '/api/setup': {
      GET: ({ isLoopback }) =>
        json({
          mcp: isLoopback
            ? { command: 'node', args: [CLI_PATH, 'mcp', '--data-dir', store.dataDir] }
            : null,
        }),
    },
    '/api/today': {
      GET: ({ query, lang }) =>
        json(store.getTodaySnapshot(parseDateString(query.date ?? today()), lang)),
    },
    '/api/daily-summary': {
      POST: async ({ readBody }) =>
        json({
          checkIn: store.saveDailySummary(
            parseDailySummaryInput(await readBody(), { today: today() }),
          ),
        }),
    },
    '/api/memories': {
      GET: ({ query, lang }) => json(store.listMemories({ ...parseMemoryQuery(query), lang })),
      POST: async ({ readBody }) =>
        json(
          { memory: store.addMemory(parseMemoryInput(await readBody(), { today: today() })) },
          201,
        ),
    },
    '/api/memories/draw': {
      GET: ({ query, lang }) =>
        json({
          memory: store.drawRandomMemory({
            year: parseYear(query.year, null),
            excludeId: query.excludeId ?? null,
            lang,
          }),
        }),
    },
    '/api/memories/restore': {
      POST: async ({ readBody, lang }) => {
        const body = await readBody()
        return json({ memory: store.restoreMemory(parseMemoryRecord(body?.memory), lang) })
      },
    },
    '/api/samples/clear': {
      POST: ({ lang }) => json(store.clearSamples(lang)),
    },
    '/api/samples/restore': {
      POST: async ({ readBody }) => json(store.restoreSamples(parseSampleItems(await readBody()))),
    },
    '/api/review': {
      GET: (context) => {
        const { year, ...options } = reviewOptions(context)
        return json(store.getYearReview(year, options))
      },
    },
    '/api/review/export': {
      GET: (context) => {
        const { year, ...options } = reviewOptions(context)
        const format = context.query.format ?? 'md'
        if (format === 'md') {
          const markdown = store.getYearMarkdown(year, options)
          return download(markdown, 'text/markdown; charset=utf-8', `dayjar-${year}.md`)
        }
        if (format === 'json') {
          const { memories } = store.listMemories({ year, ...options })
          const keepsake = { review: store.getYearReview(year, options), memories }
          return download(
            JSON.stringify(keepsake, null, 2),
            MIME_TYPES['.json'],
            `dayjar-${year}.json`,
          )
        }
        throw new ValidationError('format must be one of: md, json.', 'format')
      },
    },
    '/api/widget': {
      GET: ({ query, lang, origin }) =>
        json({
          ...store.getWidgetPayload(parseDateString(query.date ?? today()), lang),
          url: origin,
        }),
    },
    '/api/reminder.ics': {
      GET: ({ query, lang, origin }) =>
        download(
          buildReminderIcs({
            hour: parseInteger(query.hour, 'hour', { min: 0, max: 23, fallback: 21 }),
            minute: parseInteger(query.minute, 'minute', { min: 0, max: 59, fallback: 0 }),
            lang,
            url: origin,
          }),
          'text/calendar; charset=utf-8',
          'dayjar-reminder.ics',
        ),
    },
  }

  const oneMemory = {
    PATCH: async ({ id, lang, readBody }) =>
      json({
        memory: requireMemory(store.updateMemory(id, parseMemoryPatch(await readBody()), lang)),
      }),
    DELETE: ({ id, lang }) => json({ memory: requireMemory(store.deleteMemory(id, lang)) }),
  }

  return (pathname) => {
    if (Object.hasOwn(exact, pathname)) return { handlers: exact[pathname], id: null }
    const id = pathname.match(/^\/api\/memories\/([^/]+)$/)?.[1]
    if (id) return { handlers: oneMemory, id }
    throw new HttpError(404, 'This address does not exist.')
  }
}

async function serveStatic(webDir, pathname) {
  const notFound = new HttpError(404, 'This page does not exist.')
  if (!webDir) throw notFound
  const root = path.resolve(webDir)
  const file = path.resolve(root, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`)
  if (!file.startsWith(root + path.sep)) throw notFound
  try {
    return {
      status: 200,
      headers: {
        'content-type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      },
      body: await readFile(file),
    }
  } catch (error) {
    if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) throw notFound
    throw error
  }
}

function requireMethod(handlers, method) {
  if (Object.hasOwn(handlers, method)) return handlers[method]
  const allow = Object.keys(handlers).flatMap((name) => (name === 'GET' ? ['GET', 'HEAD'] : [name]))
  throw new HttpError(405, `Use ${allow.join(' or ')} here.`, { allow: allow.join(', ') })
}

function decodePathname(rawPathname) {
  let pathname
  try {
    pathname = decodeURIComponent(rawPathname)
  } catch {
    throw new HttpError(400, 'The address is not valid.')
  }
  if (pathname.includes('\0')) throw new HttpError(400, 'The address is not valid.')
  return pathname
}

/** The address the client used, unless a public one is configured. */
function resolveOrigin(request, publicUrl) {
  if (publicUrl) return publicUrl.replace(/\/+$/, '')
  const host = request.headers.host ?? ''
  if (!/^[\w.:[\]-]+$/.test(host)) return null
  const scheme = request.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
  return `${scheme}://${host}`
}

function isLoopbackRequest(request) {
  if (request.headers['x-forwarded-for']) return false
  const address = request.socket?.remoteAddress ?? ''
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

/** The jar has no login, so another website open in the browser must not write to it. */
function rejectForeignWrites(request, method, origin) {
  const caller = request.headers.origin
  if (method === 'GET' || caller === undefined) return
  const trusted = [origin, `http://${request.headers.host}`, `https://${request.headers.host}`]
  if (!trusted.includes(caller)) throw new HttpError(403, 'Other websites cannot change this jar.')
}

function toErrorResponse(error) {
  if (error instanceof ValidationError) {
    return json({ error: error.message, field: error.field }, 400)
  }
  if (error instanceof HttpError) {
    const response = json({ error: error.message }, error.status)
    return { ...response, headers: { ...response.headers, ...error.headers } }
  }
  process.stderr.write(`dayjar: ${error?.stack ?? error}\n`)
  return json({ error: 'Dayjar could not complete this request.' }, 500)
}

export function createAppServer({
  store,
  webDir,
  publicUrl,
  today = () => localDateString(new Date()),
}) {
  const findRoute = buildRoutes(store, today)

  async function respond(request) {
    const [rawPathname, search = ''] = request.url.split(/\?(.*)/s, 2)
    const pathname = decodePathname(rawPathname)
    const method = request.method === 'HEAD' ? 'GET' : request.method

    if (pathname !== '/api' && !pathname.startsWith('/api/')) {
      requireMethod({ GET: true }, method)
      return serveStatic(webDir, pathname)
    }

    const { handlers, id } = findRoute(pathname)
    const handler = requireMethod(handlers, method)
    const origin = resolveOrigin(request, publicUrl)
    rejectForeignWrites(request, method, origin)
    const query = Object.fromEntries(new URLSearchParams(search))
    return handler({
      query,
      lang: normalizeLanguage(query.lang),
      id,
      origin,
      isLoopback: isLoopbackRequest(request),
      readBody: () => readJsonBody(request),
    })
  }

  return createServer(async (request, response) => {
    const { status, headers, body } = await respond(request).catch(toErrorResponse)
    response.writeHead(status, {
      ...headers,
      'content-length': Buffer.byteLength(body),
      'x-content-type-options': 'nosniff',
    })
    response.end(body)
  })
}
