const CACHE = 'dayjar-1'

const SHELL = [
  '/',
  '/styles.css',
  '/app.mjs',
  '/api.mjs',
  '/connect-sheet.mjs',
  '/dom.mjs',
  '/i18n.mjs',
  '/jar.mjs',
  '/memory-sheet.mjs',
  '/parts.mjs',
  '/sheet.mjs',
  '/state.mjs',
  '/toast.mjs',
  '/views/archive.mjs',
  '/views/library.mjs',
  '/views/today.mjs',
  '/views/year-select.mjs',
  '/views/year.mjs',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('dayjar-') && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

/** The network comes first, so an update shows at once. The copy only serves while Dayjar is off. */
async function fromNetworkFirst(request) {
  const cache = await caches.open(CACHE)
  const key = new URL(request.url).pathname
  try {
    const response = await fetch(request)
    if (response.ok && SHELL.includes(key)) await cache.put(key, response.clone())
    return response
  } catch (error) {
    const copy = await cache.match(key)
    if (copy) return copy
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { pathname, origin } = new URL(event.request.url)
  const isOwnFile = origin === location.origin && !pathname.startsWith('/api/')
  // Memories are private and change, so API answers are never stored.
  if (event.request.method === 'GET' && isOwnFile) event.respondWith(fromNetworkFirst(event.request))
})
