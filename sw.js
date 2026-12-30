// Hält die App-Dateien für den Betrieb ohne Netz vor.
// Bei JEDER Änderung an der App die Version erhöhen, sonst bleibt auf dem Gerät der alte Stand.
const VERSION = '1.0.0';

const PRAEFIX = 'trainingslog-';
const VORRAT = PRAEFIX + VERSION;
const DATEIEN = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/ansicht-mehr.js',
  './js/ansicht-plaene.js',
  './js/ansicht-rueckblick.js',
  './js/ansicht-training.js',
  './js/ansicht-uebungen.js',
  './js/db.js',
  './js/logik.js',
  './js/satzzeile.js',
  './js/speicher.js',
  './js/ui.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  // "reload" umgeht den HTTP-Zwischenspeicher, damit nie alte und neue Dateien gemischt werden.
  e.waitUntil(caches.open(VORRAT).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Nur eigene Vorräte: Auf github.io teilen sich mehrere Projekte denselben Ursprung.
    for (const name of await caches.keys()) {
      if (name.startsWith(PRAEFIX) && name !== VORRAT) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data === 'version') e.ports[0]?.postMessage(VERSION);
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const vorrat = await caches.open(VORRAT);
    const navigation = request.mode === 'navigate';
    const treffer = await vorrat.match(request, { ignoreSearch: navigation });
    if (treffer) return treffer;
    try {
      return await fetch(request);
    } catch (fehler) {
      const start = navigation && (await vorrat.match('./index.html'));
      if (start) return start;
      throw fehler;
    }
  })());
});
