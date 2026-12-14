/* Таңдау service worker: the app opens on a weak or missing connection.
 * - Next's static files (hashed names): cache first, they never change.
 * - Public pages (home, invitations, rules...): network first; after 4 s or without network, the copy saved last time.
 * - Anything else without network: the offline page in the right language.
 * - Personal pages (booking, parent card, cabinets, admin) and the API are never stored here.
 */
const VERSION = 'tandau-v2'
const SHELL = `${VERSION}-shell`
const PAGES = `${VERSION}-pages`
const STATIC = `${VERSION}-static`
const PRECACHE = ['/ru/offline', '/kk/offline', '/icons/icon-192.png', '/manifest.webmanifest']
const READABLE_OFFLINE = /^\/(kk|ru)(\/(opportunities|opportunities\/map|o\/[0-9a-f-]{36}|privacy|rules|report|offline|calc|ladder|lesson))?\/?$/
const SLOW_MS = 4000

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

// The offline page must work with its scripts and fonts too: take them from its own HTML.
async function precache() {
  const shell = await caches.open(SHELL)
  await shell.addAll(PRECACHE)
  const assets = new Set()
  for (const path of ['/ru/offline', '/kk/offline']) {
    const html = await (await shell.match(path)).text()
    for (const m of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?]+)"/g)) assets.add(m[1])
  }
  await (await caches.open(STATIC)).addAll([...assets]).catch(() => null)
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  // React Server Component requests: Next itself waits and retries them while offline.
  if (req.headers.get('RSC') || url.searchParams.has('_rsc')) return
  if (url.pathname.startsWith('/_next/static/')) return event.respondWith(cacheFirst(req, STATIC))
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') return event.respondWith(cacheFirst(req, SHELL))
  if (req.mode === 'navigate') return event.respondWith(page(event, req, url))
})

async function cacheFirst(req, name) {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) (await caches.open(name)).put(req, res.clone())
  return res
}

function offlinePage(url) {
  const lang = url.pathname.startsWith('/kk') ? 'kk' : 'ru'
  return caches.match(`/${lang}/offline`, { ignoreVary: true })
}

// The same address first; for a list with other filters, the last copy of that page is better than nothing.
async function savedCopy(url) {
  const cache = await caches.open(PAGES)
  return (
    (await cache.match(url.pathname + url.search, { ignoreVary: true })) ||
    (await cache.match(url.pathname, { ignoreVary: true, ignoreSearch: true }))
  )
}

async function page(event, req, url) {
  const keep = READABLE_OFFLINE.test(url.pathname)
  let copy = null
  const network = fetch(req).then((res) => {
    if (keep && res.ok && !res.redirected) copy = res.clone()
    return res
  })
  // Save in the background, registered now (a late waitUntil is refused); the page streams to the screen meanwhile.
  if (keep)
    event.waitUntil(
      network
        .then(async () => {
          if (!copy) return
          const cache = await caches.open(PAGES)
          const html = await copy.clone().text()
          // This catalog can contain personal booking links. Never store them offline.
          if (html.includes('data-offline-private')) {
            for (const key of await cache.keys()) {
              if (new URL(key.url).pathname === url.pathname) await cache.delete(key)
            }
            return
          }
          await cache.put(url.pathname + url.search, copy)
        })
        .catch(() => null),
    )
  const saved = keep ? await savedCopy(url) : undefined
  if (!saved) {
    try {
      return await network
    } catch {
      return (await offlinePage(url)) || Response.error()
    }
  }
  // A saved copy exists: give the network a few seconds, then show the copy and let the network refresh it.
  const slow = new Promise((resolve) => setTimeout(() => resolve(saved), SLOW_MS))
  return Promise.race([network.catch(() => saved), slow])
}
