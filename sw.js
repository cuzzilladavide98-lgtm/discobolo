/* =============================================================================
   DISCOBOLO — sw.js
   Service worker minimale e deliberatamente prevedibile.

   Principi:
   1. TUTTI i percorsi sono relativi allo scope: l'app deve funzionare sotto
      https://utente.github.io/discobolo/ senza modifiche.
   2. Il documento HTML usa "network first" CON TIMEOUT: un aggiornamento arriva
      appena c'è rete, ma una rete presente-e-morta (Wi-Fi di palestra) non
      lascia l'app su schermo bianco.
   3. Tutta l'app sta dentro index.html. Non esistono piu' moduli separati che
      possano aggiornarsi a meta' e lasciare l'app in uno stato incoerente:
      o arriva il nuovo index.html intero, o resta il vecchio intero.
   6. Le icone e il manifest sono facoltativi. Se non arrivano, l'app funziona
      lo stesso: si perde l'icona sulla Home, non l'allenamento.
   4. La cache vecchia viene eliminata a ogni attivazione. Cambiando CACHE il
      ricambio è completo e senza residui.
   5. Nessuna richiesta di rete verso terzi, mai. Se una richiesta è cross-origin
      il service worker non la tocca.
   ========================================================================== */

const VERSION = '1.1.0';
const CACHE = `discobolo-v${VERSION}`;

/* Percorsi relativi a sw.js, quindi allo scope dell'app. */
const PRECACHE = [
  './',
  'index.html',        // <- l'unico file indispensabile: contiene tutta l'app
  'manifest.webmanifest',
  'icons/icon-64.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // addAll fallisce in blocco se un solo file manca: precarichiamo uno a uno
    // per non lasciare l'app senza cache a causa di un asset secondario.
    await Promise.all(PRECACHE.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res);
      } catch (e) { /* asset non critico: si riprendera' a runtime */ }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Si eliminano TUTTE le cache diverse da quella corrente, non solo quelle
    // con il nostro prefisso: se una versione precedente avesse lasciato in
    // cache dei moduli ormai inesistenti, resterebbero li' a fare danni.
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (e) {}
    }
    await self.clients.claim();
  })());
});

/* L'aggiornamento avviene solo su richiesta esplicita dell'utente:
   niente skipWaiting automatico, niente ricariche a sorpresa a metà serie. */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // niente terze parti, mai

  // Navigazioni (apertura dell'app): rete con timeout, poi la copia in cache.
  if (req.mode === 'navigate') {
    event.respondWith(handleNavigate(event, req));
    return;
  }

  // Asset dell'app: prima la cache della versione corrente. Se manca, rete.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: false });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (isOurs(res)) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline e non in cache' });
    }
  })());
});

const NAV_TIMEOUT_MS = 4000;

async function handleNavigate(event, req) {
  const cache = await caches.open(CACHE);
  const fromCache = async () =>
    (await cache.match('index.html')) || (await cache.match('./')) || offlineFallback();

  try {
    const preload = await event.preloadResponse;
    if (isOurs(preload)) { cache.put('index.html', preload.clone()).catch(() => {}); return preload; }
    if (preload) return await fromCache();      // risposta sospetta: meglio la copia buona

    // Timeout: una rete che risponde ma non conclude (portale captive, hotspot
    // saturo) altrimenti terrebbe l'app su schermo bianco a tempo indefinito.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), NAV_TIMEOUT_MS);
    let net;
    try { net = await fetch(req, { signal: ctrl.signal }); } finally { clearTimeout(timer); }

    if (!isOurs(net)) return await fromCache();
    cache.put('index.html', net.clone()).catch(() => {});
    return net;
  } catch (e) {
    return await fromCache();
  }
}

/**
 * Vera risposta della nostra origine, non un reindirizzamento e non la pagina
 * di login di un Wi-Fi pubblico. Senza questo controllo il portale captive di
 * una palestra risponde 200 con il proprio HTML, noi lo salviamo al posto della
 * app, e l'app resta sostituita dalla pagina di login anche offline.
 */
function isOurs(res) {
  if (!res || !res.ok) return false;
  if (res.redirected) return false;
  if (res.type !== 'basic') return false;
  try { if (new URL(res.url).origin !== self.location.origin) return false; } catch (e) { /* url vuoto: va bene */ }
  return true;
}

function offlineFallback() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>DISCOBOLO offline</title>' +
    '<body style="font:17px/1.5 -apple-system,system-ui,sans-serif;background:#f2ede1;color:#1f1c17;padding:24px">' +
    '<h1 style="font-family:ui-serif,Georgia,serif;letter-spacing:2px">DISCOBOLO</h1>' +
    '<p>Questa copia non è ancora stata scaricata del tutto. Collegati una volta a internet e riapri l\'app: da quel momento funziona anche senza rete.</p>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 200 });
}
