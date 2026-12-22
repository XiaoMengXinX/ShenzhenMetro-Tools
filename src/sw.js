// __APP_VERSION__ and __APP_ASSETS__ are filled in by vite.config.js.
const CACHE_PREFIX = 'shenzhen-metro-'
const CACHE_NAME = `${CACHE_PREFIX}${__APP_VERSION__}`
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/metro-icon.svg',
  '/icons/metro-icon-192.png',
  '/icons/metro-icon-512.png',
  '/icons/apple-touch-icon.png',
  '/data/metro-fare-stations.json',
  '/data/metro-fares-standard.json',
  '/data/metro-fares-business.json',
  '/data/metro-line-metrics.json',
  ...__APP_ASSETS__
]

const matchCached = async request => (await caches.open(CACHE_NAME)).match(request)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    await cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'no-cache' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names
      .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const cacheKey = request.mode === 'navigate' ? '/' : request
  event.respondWith(matchCached(cacheKey).then(cached => cached || fetch(request)))
})
