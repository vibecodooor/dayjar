import { state } from './state.mjs'

export class ApiError extends Error {
  /** `reason` is `offline`, `gone` or `rejected`. */
  constructor(reason, field = null) {
    super(reason)
    this.reason = reason
    this.field = field
  }
}

export function apiUrl(path, query = {}) {
  const url = new URL(path, location.origin)
  for (const [key, value] of Object.entries({ ...query, lang: state.lang })) {
    if (value !== null && value !== undefined && value !== '') url.searchParams.set(key, value)
  }
  return url.pathname + url.search
}

async function request(method, path, { query, body } = {}) {
  let response
  let data
  try {
    response = await fetch(apiUrl(path, query), {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    data = await response.json()
  } catch {
    throw new ApiError('offline')
  }
  if (response.ok) return data
  throw new ApiError(response.status === 404 ? 'gone' : 'rejected', data.field)
}

const memoryPath = (id) => `/api/memories/${encodeURIComponent(id)}`

export const api = {
  health: () => request('GET', '/api/health'),
  setup: () => request('GET', '/api/setup'),
  today: () => request('GET', '/api/today'),
  widget: () => request('GET', '/api/widget'),
  review: (year) => request('GET', '/api/review', { query: { year } }),
  memories: (query) => request('GET', '/api/memories', { query }),
  draw: (query) => request('GET', '/api/memories/draw', { query }),
  saveSummary: (body) => request('POST', '/api/daily-summary', { body }),
  addMemory: (body) => request('POST', '/api/memories', { body }),
  editMemory: (id, body) => request('PATCH', memoryPath(id), { body }),
  removeMemory: (id) => request('DELETE', memoryPath(id)),
  restoreMemory: (body) => request('POST', '/api/memories/restore', { body }),
  clearSamples: () => request('POST', '/api/samples/clear'),
  restoreSamples: (body) => request('POST', '/api/samples/restore', { body }),
}
