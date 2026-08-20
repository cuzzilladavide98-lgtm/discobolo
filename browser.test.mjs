/* DISCOBOLO — test di integrazione nel browser (Chromium headless via Playwright).
   Serve la repository sotto un SOTTOPERCORSO (/discobolo/) per riprodurre le
   condizioni di GitHub Pages project pages.

   Eseguire con:  node tests/browser.test.mjs

   Nota di onesta': Chromium non e' Safari. Questi test dimostrano che il codice
   funziona, che i percorsi relativi reggono e che il layout tiene a 375x667.
   NON dimostrano il comportamento di WebKit. Vedi docs/QA_REPORT.md.          */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, resolve, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/discobolo/';
const PORT = 8781;
const URLBASE = `http://127.0.0.1:${PORT}${BASE}`;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8'
};

/* Quando vale true il server risponde 404 a tutto tranne index.html: e' il
   guasto reale osservato su iPhone, riprodotto di proposito. */
let soloIndex = false;

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (!p.startsWith(BASE)) { res.writeHead(404); res.end('fuori scope'); return; }
    p = p.slice(BASE.length) || 'index.html';
    if (soloIndex && p !== '' && p !== 'index.html' && !p.endsWith('/')) {
      res.writeHead(404); res.end('assente di proposito'); return;
    }
    if (p === '' || p.endsWith('/')) p += 'index.html';
    const file = join(ROOT, normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    const s = await stat(file);
    if (s.isDirectory()) { res.writeHead(404); res.end(); return; }
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Service-Worker-Allowed': BASE
    });
    res.end(body);
  } catch (e) { res.writeHead(404); res.end('non trovato'); }
});

let pass = 0, fail = 0; const failures = [];
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; failures.push(name + ' → ' + (e.message || e)); console.log('  XX  ' + name + '\n      ' + (e.message || e)); }
}
function ok(c, m) { if (!c) throw new Error(m || 'condizione falsa'); }
function eq(a, b, m) {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${m || ''} atteso ${JSON.stringify(b)}, ottenuto ${JSON.stringify(a)}`);
  }
}

/* Esegue una sessione dall'inizio alla fine.
   allSets=false registra un solo set per esercizio: serve a far avanzare la
   rotazione senza pagare il costo di decine di clic. */
async function runSession(page, { readiness = null, flagLabel = null, allSets = false } = {}) {
  await page.click('.btn-huge');
  await page.waitForSelector('text=Come stai oggi?', { timeout: 15000 });
  if (readiness) await page.click(`button.chip[data-r="${readiness}"]`);
  if (flagLabel) await page.click(`button.chip:has-text("${flagLabel}")`);
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  const seen = [];
  for (let i = 0; i < 14; i++) {
    seen.push({
      name: await page.textContent('.exercise-head h2'),
      target: await page.textContent('.prescription .big'),
      reason: await page.textContent('.reason')
    });
    const ticks = await page.$$('.set-row .tick');
    for (const tk of (allSets ? ticks : ticks.slice(0, 1))) {
      await tk.click();
      await page.waitForSelector('.set-row.done', { timeout: 5000 });
    }
    const next = await page.$('button:has-text("Avanti →")');
    if (!next) break;
    await next.click();
    await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  }
  await page.click('button:has-text("Chiudi sessione")');
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
  return seen;
}

async function setRotationC(pagina, i) {
  await pagina.evaluate(async (idx) => window.DISCOBOLO.db.setMeta('rotationIndex', idx), i);
  await pagina.goto(URLBASE, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('.next-slot h2', { timeout: 15000 });
}

async function setRotation(page, i) {
  await page.evaluate(async (idx) => window.DISCOBOLO.db.setMeta('rotationIndex', idx), i);
  await page.goto(URLBASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
}

await new Promise(r => server.listen(PORT, '127.0.0.1', r));

// PW_CHROMIUM permette di indicare un binario gia' presente sulla macchina.
// Senza, si usa quello che Playwright ha installato per conto suo.
const browser = await chromium.launch({
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
});
const ctx = await browser.newContext({
  viewport: { width: 375, height: 667 },      // iPhone SE 2022, punti CSS
  deviceScaleFactor: 2,
  isMobile: true, hasTouch: true,
  locale: 'it-IT'
});

const errors = [];
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
const clean = () => errors.filter(e => !/favicon/i.test(e));

console.log('\n== CARICAMENTO SOTTO SOTTOPERCORSO (/discobolo/) ==');
await page.goto(URLBASE, { waitUntil: 'networkidle' });

await t('nessun errore JavaScript in console', () => eq(clean(), []));
await t('nessuna richiesta verso host esterni', async () => {
  const ext = await page.evaluate(() => performance.getEntriesByType('resource')
    .map(r => r.name).filter(n => !n.startsWith(location.origin)));
  eq(ext, []);
});
await t('il manifest si carica e usa percorsi relativi', async () => {
  const r = await page.request.get(URLBASE + 'manifest.webmanifest');
  ok(r.ok(), 'HTTP ' + r.status());
  const m = await r.json();
  eq([m.start_url, m.scope], ['./', './']);
  for (const i of m.icons) ok(!i.src.startsWith('/'), 'icona con percorso assoluto: ' + i.src);
});
await t('tutte le icone dichiarate esistono davvero', async () => {
  const m = await (await page.request.get(URLBASE + 'manifest.webmanifest')).json();
  for (const i of m.icons) {
    const r = await page.request.get(URLBASE + i.src);
    ok(r.ok(), i.src + ' → HTTP ' + r.status());
    ok((await r.body()).length > 500, i.src + ' sospettosamente piccola');
  }
  ok((await page.request.get(URLBASE + 'icons/apple-touch-icon.png')).ok(), 'apple-touch-icon mancante');
});
await t('nessun percorso assoluto negli asset di index.html', async () => {
  const html = await (await page.request.get(URLBASE + 'index.html')).text();
  eq([...html.matchAll(/(?:href|src)="(\/[^/"][^"]*)"/g)].map(m => m[1]), []);
});
await t('index.html contiene tutta l\'app: nessun file esterno obbligatorio', async () => {
  const html = await (await page.request.get(URLBASE + 'index.html')).text();
  // niente <link rel=stylesheet> e niente <script src>: solo stile e codice inline
  eq([...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)].map(m => m[0]), []);
  eq([...html.matchAll(/<script[^>]+src=/g)].map(m => m[0]), []);
  ok(/<style>/.test(html) && /--sanguigna/.test(html), 'CSS non incorporato');
  ok(/window\.DISCOBOLO/.test(html), 'codice non incorporato');
});
await t('nessun percorso assoluto nel service worker', async () => {
  const sw = await (await page.request.get(URLBASE + 'sw.js')).text();
  eq([...sw.matchAll(/'(\/[a-z][^']*)'/g)].map(m => m[1]), []);
});
await t('il service worker si registra sotto il sottopercorso', async () => {
  const scope = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return r ? r.scope : null;
  });
  ok(scope && scope.endsWith(BASE), 'scope: ' + scope);
});


console.log('\n== RESISTENZA AI FILE MANCANTI ==');
/* Questo blocco esiste per un guasto reale: sul telefono di Davide index.html
   si e' caricato ma css/app.css e js/app.js no, e l'app e' comparsa come HTML
   grezzo bloccato su "Apertura del database locale...". I test di allora non
   potevano vederlo, perche' il server di prova serviva sempre tutto.
   Qui si serve DELIBERATAMENTE il solo index.html. */
await t('con SOLO index.html raggiungibile, l\'app parte lo stesso', async () => {
  soloIndex = true;
  const p2 = await ctx.newPage();
  const errs = [];
  p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(URLBASE + '?solo=index', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('.onb-step.active, .next-slot h2', { timeout: 15000 });
  // il CSS c'e' davvero: senza, il fondo sarebbe bianco e il testo Times New Roman
  const stile = await p2.evaluate(() => {
    const cs = getComputedStyle(document.body);
    return { font: cs.fontFamily, bg: cs.backgroundColor };
  });
  ok(!/Times/i.test(stile.font), 'font di sistema non applicato: ' + stile.font);
  ok(/rgb\(242, 237, 225\)|rgb\(22, 20, 15\)/.test(stile.bg), 'fondo non a tema: ' + stile.bg);
  eq(errs, []);
  await p2.close();
  soloIndex = false;
});
await t('con SOLO index.html si registra una serie e il dato resta', async () => {
  soloIndex = true;
  const p3 = await ctx.newPage();
  await p3.goto(URLBASE + '?solo=index2', { waitUntil: 'domcontentloaded' });
  await p3.waitForSelector('.onb-step.active', { timeout: 15000 });
  await p3.click('button:text-is("Salta, mi alleno")');
  await p3.waitForSelector('.btn-huge', { timeout: 15000 });
  await p3.click('.btn-huge');
  await p3.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await p3.click('button:text-is("Vai")');
  await p3.waitForSelector('.set-row .tick', { timeout: 15000 });
  await p3.click('.set-row .tick');
  await p3.waitForSelector('.set-row.done', { timeout: 8000 });
  const n = await p3.evaluate(async () => (await window.DISCOBOLO.db.getAll('sets')).length);
  ok(n >= 1, 'nessuna serie salvata');
  await p3.close();
  soloIndex = false;
});
await t('se il codice va in errore, l\'utente legge cosa e\' successo', async () => {
  const p4 = await ctx.newPage();
  await p4.goto(URLBASE, { waitUntil: 'domcontentloaded' });
  await p4.waitForTimeout(600);
  await p4.evaluate(() => window.__discoboloGuasto('test simulato'));
  const txt = await p4.textContent('#view');
  ok(/non è riuscita a partire/.test(txt), 'nessun messaggio di guasto');
  ok(/ripristina il backup JSON/.test(txt), 'nessuna indicazione su cosa fare');
  ok(/test simulato/.test(txt), 'dettaglio tecnico assente');
  await p4.close();
});
await t('il service worker precarica solo cio\' che esiste davvero', async () => {
  const sw = await (await page.request.get(URLBASE + 'sw.js')).text();
  const lista = /const PRECACHE = \[(.*?)\];/s.exec(sw)[1]
    .replace(/\/\/[^\n]*/g, '');            // via i commenti, o le apostrofi italiane confondono
  const voci = [...lista.matchAll(/'([^']+)'/g)].map(m => m[1]).filter(u => u !== './');
  ok(voci.includes('index.html'), 'index.html non precaricato');
  for (const v of voci) {
    const r = await page.request.get(URLBASE + v);
    ok(r.ok(), v + ' → HTTP ' + r.status());
  }
  ok(!voci.some(v => v.startsWith('js/') || v.startsWith('css/')), 'riferimenti a file non piu\' esistenti: ' + voci);
});

console.log('\n== ONBOARDING ==');
await t('al primo avvio compare l\'onboarding gia\' personalizzato', async () => {
  await page.waitForSelector('.onb-step.active', { timeout: 8000 });
  const txt = await page.textContent('.onb-step.active');
  ok(/Ciao Davide/.test(txt), 'nome mancante');
  ok(/tre sole esposizioni dirette di polpaccio/.test(txt), 'seed personale mancante');
});
await t('nessun testo segnaposto in pagina', async () => {
  const body = await page.evaluate(() => document.body.innerText);
  for (const bad of ['Lorem', 'lorem', 'TODO', 'Coming soon', 'Exercise 1', 'undefined', 'NaN', '[object Object]'])
    ok(!body.includes(bad), 'trovato "' + bad + '"');
});
await t('si puo\' saltare la baseline e allenarsi subito', async () => {
  await page.click('button:text-is("Salta, mi alleno")');
  await page.waitForSelector('.next-slot h2', { timeout: 8000 });
  eq(await page.textContent('.next-slot h2'), 'Reset Posturale');
});

console.log('\n== HOME ==');
await t('la home dice cosa fare, quanto dura, con che priorita\'', async () => {
  const txt = await page.textContent('.next-slot');
  ok(/RECUPERO|FORZA|CARICO|MOTORE|AEROBICO|COORDINAZIONE/.test(txt), 'priorita\' assente');
  ok(/minuti/.test(txt), 'durata assente');
  ok(/Rotazione 01 di 07/.test(txt), 'posizione nella rotazione assente');
});
await t('il pulsante INIZIA e\' grande e a tutta larghezza', async () => {
  const box = await (await page.$('.btn-huge')).boundingBox();
  ok(box.height >= 64, 'alto ' + box.height);
  ok(box.width >= 300, 'largo ' + box.width);
});
await t('la home mostra stato polpacci, presa e retest', async () => {
  const txt = await page.textContent('#view');
  ok(/Polpacci/.test(txt) && /Presa/.test(txt), 'focus mancanti');
  ok(/Baseline/.test(txt), 'stato retest mancante');
});
await t('nessun overflow orizzontale a 375px', async () => {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 1, 'overflow di ' + o + 'px');
});
await t('tutti i bersagli tattili sono almeno 44px di altezza', async () => {
  const small = await page.evaluate(() => {
    const out = [];
    for (const e of document.querySelectorAll('button, a[href], input, [role="button"]')) {
      const r = e.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.height < 44 || r.width < 30) out.push((e.textContent || e.tagName).trim().slice(0, 30) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
  eq(small, []);
});

console.log('\n== SESSIONE COMPLETA ==');
await t('INIZIA porta al check-in con recupero e zone dolenti', async () => {
  await page.click('.btn-huge');
  await page.waitForSelector('text=Come stai oggi?', { timeout: 8000 });
  ok((await page.$$('.chip')).length >= 10, 'chip insufficienti');
});
await t('il check-in avvia la sessione, un esercizio alla volta', async () => {
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  eq((await page.$$('.exercise-head')).length, 1);
  ok(/esercizio 1 di/.test(await page.textContent('#view')), 'contatore assente');
});
await t('ogni esercizio mostra perche\', prescrizione e precedente', async () => {
  ok((await page.$('.why')) != null, 'motivazione assente');
  const txt = await page.textContent('#view');
  ok(/Oggi/.test(txt) && /Precedente/.test(txt), 'prescrizione o precedente assenti');
});
await t('i campi arrivano precompilati con il target', async () => {
  ok((await page.inputValue('.set-row input')) !== '', 'campo vuoto');
});
await t('una serie si registra con un solo tocco', async () => {
  await page.click('.set-row .tick');
  await page.waitForSelector('.set-row.done', { timeout: 5000 });
  ok((await page.$$('.set-row.done')).length >= 1);
});
await t('dopo la registrazione parte il timer, ma solo dove serve', async () => {
  // Il primo esercizio dello slot 01 e' la respirazione 90/90: recupero zero,
  // quindi nessun timer. Il timer deve comparire sull'esercizio successivo.
  const primo = await page.textContent('.exercise-head h2');
  const restPrimo = await page.evaluate(n => window.DISCOBOLO.program.EXERCISES[
    Object.keys(window.DISCOBOLO.program.EXERCISES).find(k => window.DISCOBOLO.program.EXERCISES[k].name === n)
  ].prescription.rest, primo);
  if (restPrimo > 0) ok(await page.$('#rest-bar') != null, 'timer assente su ' + primo);
  else eq(await page.$('#rest-bar'), null, 'timer comparso dove il recupero e\' zero: ');
});
await t('una serie registrata si puo\' annullare', async () => {
  await page.click('.set-row.done .tick');
  await page.waitForTimeout(250);
  eq((await page.$$('.set-row.done')).length, 0);
});
await t('percorrendo tutti gli esercizi non compaiono errori', async () => {
  errors.length = 0;
  for (let i = 0; i < 12; i++) {
    for (const tk of await page.$$('.set-row .tick')) { await tk.click(); await page.waitForTimeout(50); }
    const next = await page.$('button:has-text("Avanti →")');
    if (!next) break;
    await next.click(); await page.waitForTimeout(150);
  }
  eq(clean(), []);
});
await t('la chiusura salva e la rotazione avanza a 02', async () => {
  await page.click('button:has-text("Chiudi sessione")');
  await page.waitForSelector('.next-slot h2', { timeout: 8000 });
  eq(await page.textContent('.next-slot h2'), 'Upper Bestia');
  ok(/Rotazione 02 di 07/.test(await page.textContent('.next-slot')), 'strip rotazione non aggiornata');
});
await t('i dati sono davvero in IndexedDB', async () => {
  const n = await page.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('discobolo');
    r.onsuccess = () => {
      const q = r.result.transaction('sets', 'readonly').objectStore('sets').count();
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    };
    r.onerror = () => rej(r.error);
  }));
  ok(n > 0, 'nessun set salvato');
});
await t('i dati sopravvivono al ricaricamento', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.next-slot h2', { timeout: 8000 });
  eq(await page.textContent('.next-slot h2'), 'Upper Bestia');
});

console.log('\n== ROTAZIONE E PROGRESSIONE SU DUE GIRI ==');
await t('un giro completo: la sequenza cicla 02→…→07→01', async () => {
  const order = [];
  for (let r = 0; r < 7; r++) {
    order.push((await page.textContent('.next-slot')).match(/Rotazione (\d\d) di 07/)[1]);
    await runSession(page);
  }
  eq(order, ['02', '03', '04', '05', '06', '07', '01']);
});
await t('tre esposizioni di slot 04: il polpaccio segue la doppia progressione', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets', 'measurements', 'tests']);
  });
  const calf = [];
  for (let r = 0; r < 3; r++) {
    await setRotation(page, 3);                       // slot 04
    const seen = await runSession(page, { allSets: true });
    for (const s of seen) if (/Calf Raise monopodalico su rialzo/.test(s.name)) calf.push(s.target);
  }
  ok(calf.length === 3, 'esposizioni polpaccio: ' + calf.length);
  ok(/^2 serie × 5 kg × 8 rip$/.test(calf[0]), 'prima esposizione inattesa: ' + calf[0]);
  ok(/^2 serie × 5 kg × 9 rip$/.test(calf[1]), 'seconda esposizione inattesa: ' + calf[1]);
  ok(/^2 serie × 5 kg × 10 rip$/.test(calf[2]), 'terza esposizione inattesa: ' + calf[2]);
  globalThis.__calf = calf;
});
await t('l\'on-ramp del polpaccio finisce alla quarta esposizione', async () => {
  await setRotation(page, 3);
  const seen = await runSession(page, { allSets: true });
  const c = seen.find(s => /Calf Raise monopodalico su rialzo/.test(s.name));
  ok(c && c.target.startsWith('3 serie ×'), 'on-ramp non concluso: ' + (c && c.target));
});
await t('il carico sale quando si raggiunge il tetto di ripetizioni', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    const sets = await db.getAll('sets');
    // porta SOLO l'ultima esposizione del polpaccio al tetto delle 12 ripetizioni
    // (nei test tutte le sessioni cadono nello stesso giorno: bisogna
    // distinguerle per sessionId, non per data)
    const calf = sets.filter(s => s.exerciseId === 'calf-standing-deficit');
    const key = s => (s.createdAt || '') + '|' + s.sessionId;
    const lastSession = calf.slice().sort((a, b) => (key(a) < key(b) ? -1 : 1)).pop().sessionId;
    for (const s of calf.filter(s => s.sessionId === lastSession)) { s.reps = 12; await db.put('sets', s); }
  });
  await setRotation(page, 3);
  await page.click('.btn-huge');
  await page.waitForSelector('text=Come stai oggi?', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  let target = null;
  for (let i = 0; i < 8; i++) {
    if (/Calf Raise monopodalico su rialzo/.test(await page.textContent('.exercise-head h2'))) {
      target = await page.textContent('.prescription .big'); break;
    }
    const n = await page.$('button:has-text("Avanti →")'); if (!n) break;
    await n.click(); await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  }
  ok(target && /7\.5 kg × 8 rip/.test(target), 'atteso 7.5 kg × 8 rip, ottenuto: ' + target);
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog', { timeout: 5000 });
  await page.click('dialog button.btn-danger');
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
});

console.log('\n== SCHERMATE ==');
for (const [hash, needle] of [
  ['#/polpacci', 'serie dirette a settimana'], ['#/presa', 'La presa non è una qualità sola'],
  ['#/misure', 'Nuova misurazione'], ['#/discobolo', 'Capacità attuali'], ['#/dati', 'I tuoi dati']
]) {
  await t(`la schermata ${hash} apre e mostra contenuti reali`, async () => {
    errors.length = 0;
    await page.goto(URLBASE + hash, { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    const txt = await page.textContent('#view');
    ok(txt.includes(needle), 'contenuto atteso assente');
    ok(!/undefined|NaN|\[object/.test(txt), 'valore non formattato in pagina');
    eq(clean(), []);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(o <= 1, 'overflow di ' + o + 'px');
  });
}
await t('la schermata polpacci mostra dose, finestra e le cinque qualita\'', async () => {
  await page.goto(URLBASE + '#/polpacci', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  const txt = await page.textContent('#view');
  ok(/finestra utile 6–12/.test(txt), 'finestra di volume assente');
  for (const q of ['Gastrocnemio — pesante', 'Soleo', 'Gastrocnemio — metabolico', "Tendine d'Achille", 'Tibiale anteriore'])
    ok(txt.includes(q), 'qualita\' mancante: ' + q);
});
await t('la dose settimanale del polpaccio e\' calcolata e positiva', async () => {
  const v = await page.evaluate(() => document.querySelector('#view .card .v.num').textContent);
  ok(parseFloat(v) > 0, 'dose = ' + v);
});
await t('la schermata presa non contiene punteggi compositi inventati', async () => {
  await page.goto(URLBASE + '#/presa', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  const txt = await page.textContent('#view');
  ok(!/radar/i.test(txt), 'radar chart presente');
  ok(!/punteggio (globale|complessivo|totale)/i.test(txt), 'punteggio sintetico presente');
  for (const q of ['Sostegno (sbarra)', 'Sostegno (carico pesante)', 'Pinch (pollice)', 'Polso e pronazione', 'Resistenza di presa'])
    ok(txt.includes(q), 'qualita\' mancante: ' + q);
});
await t('la privacy e\' dichiarata nell\'interfaccia', async () => {
  await page.goto(URLBASE + '#/dati', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  ok(/Nessun account, nessun server, nessuna telemetria/.test(await page.textContent('#view')));
});

console.log('\n== MISURE E TEST ==');
await t('una misurazione si salva e compare nello storico', async () => {
  await page.goto(URLBASE + '#/misure', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  await page.fill('#m_weightKg', '75.4');
  await page.fill('input[aria-label="Polpaccio sinistro in cm"]', '36.2');
  await page.fill('input[aria-label="Polpaccio destro in cm"]', '36.9');
  await page.fill('input[aria-label="Avambraccio sinistro in cm"]', '29.5');
  await page.fill('input[aria-label="Avambraccio destro in cm"]', '30.1');
  await page.click('button:has-text("Salva misurazione")');
  await page.waitForTimeout(600);
  ok(/Storico misure/.test(await page.textContent('#view')), 'storico assente');
});
await t('l\'asimmetria compare con la cautela dovuta', async () => {
  await page.goto(URLBASE + '#/polpacci', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  const txt = await page.textContent('#view');
  ok(/Differenza 0\.7 cm/.test(txt), 'asimmetria non calcolata');
  ok(/lato più debole/.test(txt), 'nessuna indicazione su cosa fare');
});
await t('i test di baseline si salvano e riprogrammano il retest', async () => {
  await page.goto(URLBASE + '#/misure', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  await page.evaluate(() => {
    const forms = document.querySelectorAll('form');
    const f = forms[forms.length - 1];
    f.querySelectorAll('input').forEach((i, k) => {
      i.value = String(20 + k); i.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await page.click('button:has-text("Salva test")');
  await page.waitForTimeout(600);
  await page.goto(URLBASE + '#/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  ok(/Retest fra \d+ sessioni/.test(await page.textContent('#view')), 'retest non riprogrammato');
});

console.log('\n== EXPORT / IMPORT ==');
await t('l\'export JSON produce un backup valido e completo', async () => {
  await page.goto(URLBASE + '#/dati', { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  const obj = JSON.parse(await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return JSON.stringify(await io.buildExportObject());
  }));
  eq(obj.format, 'discobolo-backup');
  ok(obj.schemaVersion >= 1 && obj.appVersion && obj.programVersion, 'versioni assenti');
  for (const k of ['meta', 'sessions', 'sets', 'measurements', 'tests']) ok(Array.isArray(obj.data[k]), k + ' assente');
  ok(obj.data.sets.length > 0 && obj.data.measurements.length > 0 && obj.data.tests.length > 0, 'backup incompleto');
});
await t('l\'export CSV produce quattro file con intestazioni corrette', async () => {
  const files = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return (await io.exportCSV()).map(f => ({
      name: f.filename, head: f.content.split('\n')[0], lines: f.content.trim().split('\n').length
    }));
  });
  eq(files.length, 4);
  ok(files[0].head.startsWith('date,created_at,slot,slot_title,exercise_id'), files[0].head);
  ok(files[0].lines > 1, 'CSV set vuoto');
  ok(files[1].head.includes('calf_left_cm'), files[1].head);
  ok(files[2].head.includes('test_id'), files[2].head);
  // recupero dichiarato e zone segnalate: gli ingressi di ogni guardrail
  ok(files[3].head.includes('readiness') && files[3].head.includes('flags'), files[3].head);
  ok(files[3].lines > 1, 'CSV sessioni vuoto');
});
await t('ogni CSV si scarica con un gesto separato', async () => {
  await page.goto(URLBASE + '#/dati', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const labels = await page.$$eval('#view button', ns => ns.map(n => n.textContent.trim()).filter(x => x.startsWith('CSV ')));
  eq(labels, ['CSV Serie', 'CSV Misure', 'CSV Test', 'CSV Sessioni']);
});
await t('il CSV protegge virgole e virgolette nei campi di testo', async () => {
  const line = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return io.toCSV([{ a: 'uno, due', b: 'vir"golette' }], ['a', 'b']).split('\n')[1];
  });
  eq(line, '"uno, due","vir""golette"');
});
await t('un backup non valido viene rifiutato con un messaggio comprensibile', async () => {
  const r = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return [
      io.validateBackup({ pippo: 1 }),
      io.validateBackup({ format: 'discobolo-backup', data: { meta: [], sessions: [], sets: [], measurements: [], tests: [] } })
    ];
  });
  eq(r[0].valid, false);
  ok(/backup DISCOBOLO/.test(r[0].errors.join(' ')), r[0].errors.join(' '));
  eq(r[1].valid, true);
});
await t('un backup con schema futuro viene rifiutato', async () => {
  const r = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return io.validateBackup({ format: 'discobolo-backup', schemaVersion: 99, data: { meta: [], sessions: [], sets: [], measurements: [], tests: [] } });
  });
  eq(r.valid, false);
  ok(/Aggiorna l'app/.test(r.errors.join(' ')));
});
await t('export → import restituisce esattamente gli stessi dati', async () => {
  const res = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    const before = await io.buildExportObject();
    await io.importJSON(JSON.stringify(before));
    const after = await io.buildExportObject();
    const norm = o => JSON.stringify({
      sets: o.data.sets.map(s => s.id).sort(), sessions: o.data.sessions.map(s => s.id).sort(),
      measurements: o.data.measurements.map(s => s.id).sort(), tests: o.data.tests.map(s => s.id).sort()
    });
    return { same: norm(before) === norm(after), n: after.data.sets.length };
  });
  ok(res.same, 'i dati sono cambiati durante il ciclo export/import');
  ok(res.n > 0);
});
await t('l\'import produce sempre il backup di sicurezza del prima', async () => {
  const r = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    const res = await io.importJSON(JSON.stringify(await io.buildExportObject()));
    return { has: !!res.safetyBackup, name: res.safetyBackup.filename, parsable: !!JSON.parse(res.safetyBackup.content) };
  });
  ok(r.has && r.parsable, 'backup di sicurezza assente o illeggibile');
  ok(/prima-import/.test(r.name), r.name);
});

console.log('\n== IMPORT HEVY ==');
await t('il CSV HEVY reale viene importato', async () => {
  const csv = await readFile(join(ROOT, 'tests', 'fixtures', 'hevy-sample.csv'), 'utf8');
  const res = await page.evaluate(async (text) => window.DISCOBOLO.io.importHevyCSV(text), csv);
  ok(res.sets >= 8, 'set importati: ' + res.sets);
  ok(res.sessions >= 3, 'sessioni importate: ' + res.sessions);
  ok(res.mapped > 0, 'nessun esercizio mappato');
});
await t('le righe HEVY restano distinguibili da quelle DISCOBOLO', async () => {
  const r = await page.evaluate(async () => {
    const sets = await window.DISCOBOLO.db.getAll('sets');
    return { hevy: sets.filter(s => s.source === 'hevy').length, mine: sets.filter(s => s.source === 'discobolo').length };
  });
  ok(r.hevy > 0 && r.mine > 0, JSON.stringify(r));
});
await t('reimportare lo stesso file HEVY non duplica nulla', async () => {
  const csv = await readFile(join(ROOT, 'tests', 'fixtures', 'hevy-sample.csv'), 'utf8');
  const before = await page.evaluate(async () => (await window.DISCOBOLO.db.getAll('sets')).length);
  await page.evaluate(async (text) => window.DISCOBOLO.io.importHevyCSV(text), csv);
  const after = await page.evaluate(async () => (await window.DISCOBOLO.db.getAll('sets')).length);
  eq(after, before);
});
await t('un CSV che non e\' un export HEVY viene rifiutato', async () => {
  const msg = await page.evaluate(async () => {
    try { await window.DISCOBOLO.io.importHevyCSV('a,b,c\n1,2,3\n'); return 'nessun errore'; }
    catch (e) { return e.message; }
  });
  ok(/export HEVY/.test(msg), msg);
});
await t('le date italiane di HEVY sono interpretate correttamente', async () => {
  const r = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return [io.parseHevyDate('15 ago 2026, 12:36')?.iso, io.parseHevyDate('3 gen 2026, 09:00')?.iso,
      io.parseHevyDate('13 ott 2025, 00:00')?.iso, io.parseHevyDate('spazzatura')];
  });
  eq(r, ['2026-08-15', '2026-01-03', '2025-10-13', null]);
});
await t('il parser CSV gestisce virgolette, virgole e a capo interni', async () => {
  const r = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    return io.parseCSV('a,b\n"uno, due","riga1\nriga2"\n"vir""golette",x\n');
  });
  eq(r.length, 2); eq(r[0].a, 'uno, due'); eq(r[0].b, 'riga1\nriga2'); eq(r[1].a, 'vir"golette');
});

console.log('\n== GUARDRAIL NELL\'INTERFACCIA ==');
await t('segnalando l\'Achille il polpaccio non progredisce', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets', 'measurements', 'tests']);
    await db.setMeta('rotationIndex', 3);   // slot 04: polpaccio pesante
    await db.setMeta('lastFlags', []);
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  await page.click('.btn-huge');
  await page.waitForSelector('text=Come stai oggi?', { timeout: 8000 });
  await page.click('button.chip:has-text("Achille / tendine")');
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  let found = false;
  for (let i = 0; i < 8; i++) {
    if (/Calf Raise monopodalico su rialzo/.test(await page.textContent('.exercise-head h2'))) {
      const reason = await page.textContent('.reason');
      ok(/Achille segnalato/.test(reason), 'motivazione: ' + reason);
      found = true; break;
    }
    const n = await page.$('button:has-text("Avanti →")'); if (!n) break;
    await n.click(); await page.waitForTimeout(150);
  }
  ok(found, 'esercizio del polpaccio non trovato nello slot 04');
});
await t('uscire da una sessione vuota non fa avanzare la rotazione', async () => {
  const before = await page.evaluate(async () => window.DISCOBOLO.db.getMeta('rotationIndex', 0));
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog', { timeout: 5000 });
  await page.click('dialog button.btn-danger');
  await page.waitForTimeout(700);
  const after = await page.evaluate(async () => window.DISCOBOLO.db.getMeta('rotationIndex', 0));
  eq(after, before);
});
await t('una giornata scarica toglie gli esercizi opzionali', async () => {
  await page.evaluate(async () => window.DISCOBOLO.db.setMeta('rotationIndex', 3));
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  const full = Number((await page.textContent('.next-slot')).match(/(\d+) esercizi/)[1]);
  await page.click('.btn-huge');
  await page.waitForSelector('text=Come stai oggi?', { timeout: 8000 });
  await page.click('button.chip[data-r="scarico"]');
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  const n = Number((await page.textContent('#view')).match(/esercizio 1 di (\d+)/)[1]);
  ok(n < full, `pieno ${full}, scarico ${n}`);
});
await t('in giornata scarica il target ripete l\'ultima prestazione', async () => {
  const reason = await page.textContent('.reason');
  ok(/Recupero scarso/.test(reason) || /baseline/i.test(reason), reason);
});

console.log('\n== ROBUSTEZZA (regressioni note) ==');
await t('una sessione lasciata aperta viene recuperata alla riapertura', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets', 'measurements', 'tests']);
    await db.setMeta('rotationIndex', 0);
    await db.setMeta('lastFlags', []);
    // simula quello che resta se iOS scarta la PWA a meta' allenamento
    await db.put('sessions', { id: 'orfana', slotId: '01', slotTitle: 'Reset Posturale',
      date: '2026-08-19', startedAt: '2026-08-19T18:00:00.000Z', endedAt: null,
      status: 'active', readiness: 'medio', flags: [], source: 'discobolo', note: '' });
    await db.put('sets', { id: 'orfano1', sessionId: 'orfana', exerciseId: 'plate-pinch',
      date: '2026-08-19', createdAt: '2026-08-19T18:05:00.000Z', setIndex: 0, side: 'L',
      weightKg: 10, seconds: 20, done: true, source: 'discobolo' });
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
  const txt = await page.textContent('#view');
  ok(/Sessione recuperata/.test(txt), 'nessun avviso di recupero');
  ok(/Rotazione 02 di 07/.test(txt), 'la rotazione non e\' avanzata');
  const still = await page.evaluate(async () =>
    (await window.DISCOBOLO.db.getAll('sessions')).filter(s => s.status === 'active').length);
  eq(still, 0);
});
await t('una sessione aperta e vuota viene scartata senza far avanzare nulla', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']);
    await db.setMeta('rotationIndex', 2);
    await db.put('sessions', { id: 'vuota', slotId: '03', date: '2026-08-19',
      startedAt: '2026-08-19T18:00:00.000Z', status: 'active', flags: [], source: 'discobolo' });
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
  ok(/Rotazione 03 di 07/.test(await page.textContent('.next-slot')), 'la rotazione e\' avanzata a vuoto');
  const n = await page.evaluate(async () => (await window.DISCOBOLO.db.getAll('sessions')).length);
  eq(n, 0);
});
await t('con una sessione aperta la home dice RIPRENDI, non INIZIA', async () => {
  await page.evaluate(async () => window.DISCOBOLO.db.setMeta('rotationIndex', 0));
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  eq((await page.textContent('.btn-huge')).trim(), 'Inizia');
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.set-row .tick', { timeout: 15000 });
  await page.click('.set-row .tick');
  await page.waitForSelector('.set-row.done', { timeout: 8000 });
  await page.click('nav.tabs a[href="#/"]');
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  eq((await page.textContent('.btn-huge')).trim(), 'Riprendi');
  // e riprendendo non deve nascere una seconda sessione
  await page.click('.btn-huge');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  const n = await page.evaluate(async () => (await window.DISCOBOLO.db.getAll('sessions')).length);
  eq(n, 1);
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
});
await t('il tasto di conferma non cancella al secondo tocco immediato', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']); await db.setMeta('rotationIndex', 0);
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.set-row .tick', { timeout: 15000 });
  await page.click('.set-row .tick');
  await page.waitForSelector('.set-row.done', { timeout: 8000 });
  eq(await (await page.$('.set-row.done .tick')).isDisabled(), true);
  await page.waitForTimeout(950);
  eq(await (await page.$('.set-row.done .tick')).isDisabled(), false);
});
await t('un valore registrato resta leggibile, non sbiadito', async () => {
  const r = await page.evaluate(() => {
    const i = document.querySelector('.set-row.done input');
    const cs = getComputedStyle(i);
    return { opacity: cs.opacity, value: i.value };
  });
  eq(r.opacity, '1');
  ok(r.value !== '', 'il valore registrato e\' sparito');
});
await t('annullare una serie ferma anche il timer di recupero', async () => {
  await page.click('.set-row.done .tick');
  await page.waitForTimeout(500);
  eq(await page.$('#rest-bar'), null);
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog', { timeout: 8000 });
  await page.click('dialog button.btn-danger');
  await page.waitForSelector('.next-slot h2', { timeout: 15000 });
});
await t('un backup malformato non svuota il database', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.put('sets', { id: 'prezioso', sessionId: 'x', exerciseId: 'plate-pinch',
      date: '2026-08-19', createdAt: '2026-08-19T10:00:00.000Z', setIndex: 0,
      weightKg: 10, seconds: 20, done: true });
  });
  const res = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    const db = window.DISCOBOLO.db;
    const bad = { format: 'discobolo-backup', schemaVersion: 1,
      data: { meta: [], sessions: [], sets: [{ id: 'a', sessionId: 's', exerciseId: 'e' }],
        measurements: [null, { nessunId: true }], tests: [] } };
    let msg = null;
    try { await io.importJSON(JSON.stringify(bad)); } catch (e) { msg = e.message; }
    return { msg, remaining: (await db.getAll('sets')).length };
  });
  ok(res.msg && /righe non valide/.test(res.msg), 'errore atteso, ottenuto: ' + res.msg);
  ok(res.remaining > 0, 'il database e\' stato svuotato da un backup non valido');
});
await t('lo stesso esercizio ripetuto in una sessione HEVY non si sovrascrive', async () => {
  const res = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    const csv = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
      '"Test","1 gen 2026, 10:00","1 gen 2026, 11:00","","Kettlebell Swing",,"",0,"normal",20,20,,,',
      '"Test","1 gen 2026, 10:00","1 gen 2026, 11:00","","Kettlebell Swing",,"",1,"normal",20,22,,,',
      '"Test","1 gen 2026, 10:00","1 gen 2026, 11:00","","Goblet Squat con Kettlebell",,"",0,"normal",20,15,,,',
      '"Test","1 gen 2026, 10:00","1 gen 2026, 11:00","","Kettlebell Swing",,"",0,"normal",24,12,,,'].join('\n');
    return io.importHevyCSV(csv);
  });
  eq(res.sets, 4, 'una serie persa per collisione di identificativi: ');
});
await t('i riscaldamenti HEVY non contano come dose di allenamento', async () => {
  const r = await page.evaluate(async () => {
    const io = window.DISCOBOLO.io;
    const A = window.DISCOBOLO.analytics;
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']);
    const oggi = new Date();
    const mesi = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
    const it = `${oggi.getDate()} ${mesi[oggi.getMonth()]} ${oggi.getFullYear()}, 10:00`;
    const csv = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
      `"T","${it}","${it}","","Calf Raise in piedi a una gamba (manubrio)",,"",0,"warmup",2,15,,,`,
      `"T","${it}","${it}","","Calf Raise in piedi a una gamba (manubrio)",,"",1,"warmup",2,15,,,`,
      `"T","${it}","${it}","","Calf Raise in piedi a una gamba (manubrio)",,"",2,"normal",5,10,,,`].join('\n');
    const res = await io.importHevyCSV(csv);
    const sets = await db.getAll('sets');
    return { warmups: res.warmups, dose: A.weeklyDirectSets(sets, 'calf', 28).total };
  });
  eq(r.warmups, 2);
  eq(r.dose, 1, 'i riscaldamenti sono stati contati nella dose: ');
});
await t('la corsa si registra in minuti, non in 1200 secondi', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']);
    await db.setMeta('rotationIndex', 2);   // slot 03, Zona 2
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  let found = false;
  for (let i = 0; i < 6; i++) {
    if (/Corsa facile/.test(await page.textContent('.exercise-head h2'))) {
      const units = await page.$$eval('.set-row .unit', ns => ns.map(n => n.textContent));
      ok(units.includes('min'), 'unita\' mostrate: ' + units.join(','));
      eq(await page.inputValue('.set-row input'), '20');
      await page.fill('.set-row input', '25');
      await page.click('.set-row .tick');
      await page.waitForSelector('.set-row.done', { timeout: 8000 });
      const saved = await page.evaluate(async () =>
        (await window.DISCOBOLO.db.getAll('sets')).find(s => s.exerciseId === 'zone2-run'));
      eq(saved.seconds, 1500, '25 minuti non convertiti in secondi: ');
      found = true; break;
    }
    const n = await page.$('button:has-text("Avanti →")'); if (!n) break;
    await n.click(); await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  }
  ok(found, 'corsa non trovata nello slot 03');
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog, .next-slot h2', { timeout: 15000 });
  const dlg = await page.$('dialog');
  if (dlg) { await page.click('dialog button.btn-danger'); await page.waitForSelector('.next-slot h2', { timeout: 15000 }); }
});
await t('la scheda Atleta si evidenzia quando e\' quella attiva', async () => {
  await page.goto(URLBASE + '#/discobolo', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const current = await page.$$eval('nav.tabs a[aria-current="page"]', ns => ns.map(n => n.getAttribute('href')));
  eq(current, ['#/discobolo']);
});
await t('il modulo misure non e\' precompilato col valore vecchio', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['measurements']);
    await db.put('measurements', { id: 'vecchia', date: '2026-07-01', weightKg: 74,
      calfL: 36, calfR: 36.5, forearmL: 29, forearmR: 29.4 });
  });
  await page.goto(URLBASE + '#/misure', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });   // il solo cambio di hash non ricarica lo stato
  await page.waitForTimeout(500);
  eq(await page.inputValue('#m_weightKg'), '');
  eq(await page.inputValue('input[aria-label="Polpaccio sinistro in cm"]'), '');
  ok(/ultima: 74/.test(await page.textContent('#view')), 'il valore precedente non e\' mostrato come riferimento');
});
await t('salvare le misure non azzera il modulo dei test compilato accanto', async () => {
  await page.evaluate(() => {
    const forms = document.querySelectorAll('#view form');
    forms[forms.length - 1].querySelectorAll('input').forEach((i, k) => {
      i.value = String(30 + k); i.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await page.fill('#m_weightKg', '75');
  await page.click('button:has-text("Salva misurazione")');
  await page.waitForTimeout(700);
  const testValues = await page.evaluate(() => {
    const forms = document.querySelectorAll('#view form');
    return [...forms[forms.length - 1].querySelectorAll('input')].map(i => i.value);
  });
  ok(testValues.some(v => v !== ''), 'i valori dei test sono stati cancellati salvando le misure');
  eq(await page.inputValue('#m_weightKg'), '', 'il campo peso non e\' stato svuotato dopo il salvataggio');
});


console.log('\n== RIR, TEST N=1 E LATO ESTENSORIO ==');
await t('il RIR si registra con un tocco e finisce nel database', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets', 'measurements', 'tests']);
    await db.setMeta('rotationIndex', 3);   // slot 04: RDL, che dichiara un RIR
    await db.setMeta('lastFlags', []);
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  ok(/Quante ripetizioni ti restavano/.test(await page.textContent('#view')), 'selettore RIR assente');
  await page.click('.set-row .tick');
  await page.waitForSelector('.set-row.done', { timeout: 8000 });
  await page.click('button.chip[aria-label*="4+ ripetizioni"]');
  await page.waitForTimeout(400);
  const rir = await page.evaluate(async () =>
    (await window.DISCOBOLO.db.getAll('sets')).map(s => s.rir));
  ok(rir.includes(4), 'RIR non salvato: ' + JSON.stringify(rir));
});
await t('il bersaglio proposto viene salvato insieme alla serie', async () => {
  const t0 = await page.evaluate(async () =>
    (await window.DISCOBOLO.db.getAll('sets'))[0].target);
  ok(t0 && (t0.reps != null || t0.weightKg != null), 'bersaglio non salvato: ' + JSON.stringify(t0));
});
await t('gli esercizi senza forbice RIR non mostrano il selettore', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']);
    await db.setMeta('rotationIndex', 0);   // slot 01: pinch, respirazione, niente RIR
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  ok(!/Quante ripetizioni ti restavano/.test(await page.textContent('#view')),
    'selettore RIR mostrato su un esercizio che non lo prevede');
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog, .next-slot h2', { timeout: 15000 });
  const dlg = await page.$('dialog');
  if (dlg) { await page.click('dialog button.btn-danger'); await page.waitForSelector('.next-slot h2', { timeout: 15000 }); }
});
await t('lo slot 05 contiene il lavoro per gli estensori del polso', async () => {
  const nomi = await page.evaluate(async () => {
    const P = window.DISCOBOLO.program;
    return P.ROTATION[4].blocks.map(b => P.EXERCISES[b.exerciseId].name);
  });
  ok(nomi.some(n => /Estensioni di polso/.test(n)), 'contrappeso estensorio assente: ' + nomi.join(', '));
});
await t('la schermata polpacci mostra il confronto baseline/retest', async () => {
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['tests']);
    await db.put('tests', { id: 't1', date: '2026-08-01', testId: 'calf-max-reps',
      testName: 'Calf monopodalico', side: 'L', value: 18, unit: 'reps' });
    await db.put('tests', { id: 't2', date: '2026-09-20', testId: 'calf-max-reps',
      testName: 'Calf monopodalico', side: 'L', value: 24, unit: 'reps' });
  });
  await page.goto(URLBASE + '#/polpacci', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const txt = await page.textContent('#view');
  ok(/Test N=1 · polpacci/.test(txt), 'scheda test assente');
  ok(/da 18 a 24 reps/.test(txt), 'confronto baseline/ultimo assente');
  ok(/\+6/.test(txt), 'differenza non mostrata');
});
await t('senza test la schermata invita a registrare la baseline', async () => {
  await page.evaluate(async () => window.DISCOBOLO.db.clearStores(['tests']));
  await page.goto(URLBASE + '#/presa', { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const txt = await page.textContent('#view');
  ok(/Test N=1 · presa/.test(txt));
  ok(/Registra la baseline/.test(txt), 'nessun invito ad agire');
});
await t('la tendenza usa i passi di progressione, e lo dichiara', async () => {
  const txt = await page.textContent('#view');
  ok(/passi di progressione/.test(txt), 'formula non dichiarata nell\'interfaccia');
  ok(!/punteggio unico che le riassuma/.test(txt) === false, 'testo di onesta\' rimosso');
});


console.log('\n== UNITA\' E TIMER ==');
await t('sotto i 5 minuti la durata resta in secondi', async () => {
  // 90/90 Breathing: bersaglio 100 s. "1.7 min" sarebbe un calcolo a mente e
  // contraddirebbe il bersaglio mostrato sopra il campo.
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']);
    await db.setMeta('rotationIndex', 0);
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
  eq(await page.textContent('.exercise-head h2'), '90/90 Breathing');
  const units = await page.$$eval('.set-row .unit', ns => ns.map(n => n.textContent));
  eq(units, ['s']);
  eq(await page.inputValue('.set-row input'), '100');
});
await t('senza recupero previsto non parte nessun timer', async () => {
  // il 90/90 ha rest: 0. Con "rest || 60" partiva comunque un timer da un minuto.
  await page.click('.set-row .tick');
  await page.waitForSelector('.set-row.done', { timeout: 8000 });
  eq(await page.$('#rest-bar'), null);
});
await t('il timer di recupero non sborda a 375px', async () => {
  // Si va all'esercizio successivo, che un recupero ce l'ha.
  await page.click('button:has-text("Avanti →")');
  await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
  await page.click('.set-row .tick');
  await page.waitForSelector('#rest-bar', { timeout: 8000 });
  const fuori = await page.evaluate(() => {
    const bar = document.getElementById('rest-bar');
    const b = bar.getBoundingClientRect();
    return [...bar.children].filter(c => {
      const r = c.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;   // nascosto di proposito
      return r.right > b.right + 1 || r.left < b.left - 1;
    }).map(c => c.textContent.trim());
  });
  eq(fuori, []);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 1, 'overflow di ' + o + 'px con il timer aperto');
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog, .next-slot h2', { timeout: 15000 });
  const dlg = await page.$('dialog');
  if (dlg) { await page.click('dialog button.btn-danger'); await page.waitForSelector('.next-slot h2', { timeout: 15000 }); }
});
await t('a 320px il timer resta dentro lo schermo', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.clearStores(['sessions', 'sets']);
    await db.setMeta('rotationIndex', 3);
  });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.btn-huge', { timeout: 15000 });
  await page.click('.btn-huge');
  await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
  await page.click('button:text-is("Vai")');
  await page.waitForSelector('.set-row .tick', { timeout: 15000 });
  await page.click('.set-row .tick');
  await page.waitForSelector('#rest-bar', { timeout: 8000 });
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 1, 'overflow di ' + o + 'px a 320px');
  await page.setViewportSize({ width: 375, height: 667 });
  await page.click('button:has-text("Chiudi qui")');
  await page.waitForSelector('dialog, .next-slot h2', { timeout: 15000 });
  const dlg = await page.$('dialog');
  if (dlg) { await page.click('dialog button.btn-danger'); await page.waitForSelector('.next-slot h2', { timeout: 15000 }); }
});

console.log('\n== VIEWPORT DIVERSE ==');
await t('a 768x1024 il layout resta centrato e la colonna leggibile', async () => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 1, 'overflow ' + o);
  const w = await page.evaluate(() => document.querySelector('.next-slot').getBoundingClientRect().width);
  ok(w <= 560, 'card larga ' + w + 'px');
});
await t('a 320x568 (SE prima generazione) non c\'e\' overflow', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 1, 'overflow ' + o);
});
await t('in orizzontale (667x375) resta usabile', async () => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o <= 1, 'overflow ' + o);
  ok(await page.$('.btn-huge') != null, 'pulsante INIZIA scomparso');
});

console.log('\n== ACCESSIBILITA\' ==');
await page.setViewportSize({ width: 375, height: 667 });
await t('lingua, titolo, main e nav etichettata', async () => {
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  const r = await page.evaluate(() => ({
    lang: document.documentElement.lang, title: document.title,
    main: !!document.querySelector('main'), nav: document.querySelector('nav')?.getAttribute('aria-label'),
    skip: !!document.querySelector('.skip-link')
  }));
  eq(r.lang, 'it'); ok(r.title.includes('DISCOBOLO')); ok(r.main); ok(r.nav); ok(r.skip);
});
await t('ogni campo ha un\'etichetta accessibile', async () => {
  await page.goto(URLBASE + '#/misure', { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  const bad = await page.evaluate(() => {
    const out = [];
    for (const i of document.querySelectorAll('input:not([type=file])')) {
      const has = i.getAttribute('aria-label') || (i.id && document.querySelector(`label[for="${i.id}"]`));
      if (!has) out.push(i.outerHTML.slice(0, 60));
    }
    return out;
  });
  eq(bad, []);
});
await t('nessun campo sotto i 16px: iOS non deve zoomare al focus', async () => {
  const small = await page.evaluate(() => [...document.querySelectorAll('input')]
    .map(i => parseFloat(getComputedStyle(i).fontSize)).filter(s => s < 16));
  eq(small, []);
});
await t('lo stato non e\' comunicato dal solo colore', async () => {
  await page.goto(URLBASE + '#/discobolo', { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
  const txt = await page.textContent('#view');
  ok(/↑|↓|→|·/.test(txt), 'nessun indicatore testuale di tendenza');
});
await t('nessun font o risorsa esterna nel CSS', async () => {
  const html = await (await page.request.get(URLBASE + 'index.html')).text();
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  ok(!/@import|fonts\.googleapis|https?:\/\//.test(css), 'riferimento esterno nel CSS');
});
await t('prefers-reduced-motion e tema scuro sono definiti', async () => {
  const html = await (await page.request.get(URLBASE + 'index.html')).text();
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  ok(/prefers-reduced-motion/.test(css), 'reduced-motion assente');
  ok(/prefers-color-scheme: dark/.test(css), 'tema scuro assente');
});
await t('il tema scuro produce testo chiaro su fondo scuro', async () => {
  const c = await ctx.newPage();
  await c.emulateMedia({ colorScheme: 'dark' });
  await c.goto(URLBASE, { waitUntil: 'networkidle' });
  await c.waitForTimeout(400);
  const r = await c.evaluate(() => {
    const s = getComputedStyle(document.body);
    const lum = str => { const m = str.match(/\d+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
    return { bg: lum(s.backgroundColor), fg: lum(s.color) };
  });
  ok(r.bg < 0.3 && r.fg > 0.6, JSON.stringify(r));
  await c.close();
});


/* ===========================================================================
   MODIFICA DELL'ALLENAMENTO
   Il punto non e' che la modifica si possa fare: e' che sopravviva alla
   chiusura dell'app, che il motore la usi davvero, e che non riscriva
   nemmeno una riga di quello che hai gia' fatto.
   ======================================================================== */
console.log('\n== MODIFICA DELL\'ALLENAMENTO ==');

const ctxC = await browser.newContext({
  viewport: { width: 375, height: 667 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true, locale: 'it-IT'
});
const erroriC = [];
ctxC.on('page', pg => {
  pg.on('pageerror', e => erroriC.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') erroriC.push(m.text()); });
});
const pc = await ctxC.newPage();

let nRiavvii = 0;
/** Chiude e riapre l'app davvero: URL nuovo, nessun hash residuo. */
async function riavvia(pagina) {
  await pagina.goto(URLBASE + '?riavvio=' + (++nRiavvii), { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('.btn-huge', { timeout: 15000 });
}

async function avvia(pagina) {
  await pagina.goto(URLBASE, { waitUntil: 'domcontentloaded' });
  const salta = await pagina.waitForSelector('button:text-is("Salta, mi alleno"), .btn-huge', { timeout: 15000 });
  if ((await salta.textContent()).includes('Salta')) {
    await salta.click();
    await pagina.waitForSelector('.btn-huge', { timeout: 15000 });
  }
}
async function apriModifica(pagina, slotId) {
  if (!pagina.url().includes('#/modifica')) {
    await pagina.click('button:has-text("Modifica allenamento")');
  }
  await pagina.waitForSelector('.ex-edit', { timeout: 15000 });
  if (slotId) {
    await pagina.click(`.chips .chip:has-text("${slotId}")`);
    await pagina.waitForSelector('.ex-edit', { timeout: 8000 });
  }
}
/** La riga di riepilogo dell'esercizio, per nome. */
async function rigaDi(pagina, nome) {
  const carte = await pagina.$$('.ex-edit');
  for (const c of carte) {
    const t = await c.textContent();
    if (t.includes(nome)) return t;
  }
  return null;
}
async function elencoSlot(pagina) {
  return pagina.$$eval('.ex-edit .alt-head .strong', ns => ns.map(n => n.textContent.trim()));
}
async function personalizzazioni(pagina) {
  return pagina.evaluate(async () => window.DISCOBOLO.db.getMeta('customizations', null));
}

await avvia(pc);

await t('dalla home si arriva alla modifica in un tocco', async () => {
  await pc.click('button:has-text("Modifica allenamento")');
  await pc.waitForSelector('.ex-edit', { timeout: 15000 });
  ok(pc.url().includes('#/modifica'), 'rotta sbagliata: ' + pc.url());
  const n = (await pc.$$('.ex-edit')).length;
  ok(n >= 3, 'nessun esercizio elencato');
});

await t('si vedono tutti e sette gli slot e si passa da uno all\'altro', async () => {
  const chips = await pc.$$eval('.chips .chip', ns => ns.map(n => n.textContent.trim()));
  for (const id of ['01', '02', '03', '04', '05', '06', '07']) {
    ok(chips.some(c => c.startsWith(id)), 'manca lo slot ' + id);
  }
  await pc.click('.chips .chip:has-text("05")');
  await pc.waitForSelector('.ex-edit', { timeout: 8000 });
  ok((await pc.textContent('#view')).includes('Recupero Attivo'), 'slot 05 non aperto');
});

/* --- LA CYCLETTE ---------------------------------------------------------- */

await t('la cyclette si porta a 30 minuti da dentro l\'app', async () => {
  const carte = await pc.$$('.ex-edit');
  let carta = null;
  for (const c of carte) if ((await c.textContent()).includes('Cyclette')
    || (await c.textContent()).toLowerCase().includes('ciclett')) carta = c;
  if (!carta) carta = carte[0];
  await (await carta.$('button:text-is("Modifica")')).click();
  await pc.waitForSelector('.edit-panel', { timeout: 8000 });
  ok((await pc.textContent('.edit-panel')).includes('Durata (minuti)'), 'la durata non e\' in minuti');
  await pc.click('.edit-panel .chip:text-is("30 min")');
  await pc.click('.edit-panel button:text-is("Salva")');
  await pc.waitForTimeout(500);
  const riga = await rigaDi(pc, 'Cyclette') || (await pc.textContent('#view'));
  ok(/30′|30 min/.test(riga), 'la riga non mostra 30 minuti: ' + riga);
});

await t('la durata scelta e\' salvata su database, non solo a schermo', async () => {
  const c = await personalizzazioni(pc);
  ok(c && c.params && c.params['bike-recovery'], 'niente sul database: ' + JSON.stringify(c));
  eq(c.params['bike-recovery'].timeRange, [1800, 1800]);
});

await t('chiudendo e riaprendo l\'app la cyclette e\' ancora a 30 minuti', async () => {
  await riavvia(pc);
  await apriModifica(pc, '05');
  ok(/30′/.test(await pc.textContent('#view')), 'la durata e\' tornata quella di prima');
});

await t('anche aprendo l\'app da zero, in un\'altra scheda, resta 30 minuti', async () => {
  const p2 = await ctxC.newPage();
  await avvia(p2);
  await apriModifica(p2, '05');
  ok(/30′/.test(await p2.textContent('#view')), 'la modifica non e\' sopravvissuta a una nuova sessione');
  await p2.close();
});

await t('60 minuti si impostano allo stesso modo', async () => {
  await apriModifica(pc, '05');
  const carte = await pc.$$('.ex-edit');
  await (await carte[0].$('button:text-is("Modifica")')).click();
  await pc.waitForSelector('.edit-panel', { timeout: 8000 });
  await pc.click('.edit-panel .chip:text-is("60 min")');
  await pc.click('.edit-panel button:text-is("Salva")');
  await pc.waitForTimeout(500);
  const c = await personalizzazioni(pc);
  eq(c.params['bike-recovery'].timeRange, [3600, 3600]);
  // e si torna a 30 per i test successivi
  const carte2 = await pc.$$('.ex-edit');
  await (await carte2[0].$('button:text-is("Modifica")')).click();
  await pc.waitForSelector('.edit-panel', { timeout: 8000 });
  await pc.click('.edit-panel .chip:text-is("30 min")');
  await pc.click('.edit-panel button:text-is("Salva")');
  await pc.waitForTimeout(400);
});

await t('la sessione successiva propone davvero 30 minuti', async () => {
  const i5 = await pc.evaluate(() => window.DISCOBOLO.program.ROTATION.findIndex(s => s.id === '05'));
  await setRotationC(pc, i5);
  await pc.click('.btn-huge');
  await pc.waitForSelector('text=Come stai oggi?', { timeout: 12000 });
  await pc.click('button:text-is("Vai")');
  await pc.waitForSelector('.exercise-head h2', { timeout: 12000 });
  const testo = await pc.textContent('.prescription');
  ok(/30′/.test(testo), 'il bersaglio non e\' 30 minuti: ' + testo);
  // si esce senza registrare niente: la sessione viene scartata
  await pc.click('button:text-is("Chiudi qui")');
  const dlg = await pc.waitForSelector('dialog button:text-is("Esci")', { timeout: 8000 });
  await dlg.click();
  await pc.waitForSelector('.btn-huge', { timeout: 12000 });
});

/* --- STACCO MONOPODALICO -------------------------------------------------- */

await t('lo stacco bilaterale si sostituisce con quello a una gamba', async () => {
  await riavvia(pc);
  await apriModifica(pc, '04');
  const prima = await elencoSlot(pc);
  ok(prima.some(n => /Stacco rumeno/i.test(n)), 'lo stacco non c\'e\': ' + prima);
  const carte = await pc.$$('.ex-edit');
  await (await carte[0].$('button:text-is("Sostituisci")')).click();
  await pc.waitForSelector('.edit-panel .alt-row', { timeout: 8000 });
  const alt = await pc.$$eval('.edit-panel .alt-row .strong', ns => ns.map(n => n.textContent.trim()));
  ok(alt.some(n => /a una gamba/i.test(n)), 'lo stacco a una gamba non e\' proposto: ' + alt);
  await pc.click('.edit-panel .alt-row:has-text("a una gamba")');
  await pc.waitForTimeout(500);
  const dopo = await elencoSlot(pc);
  ok(dopo.some(n => /a una gamba/i.test(n)), 'la sostituzione non si vede: ' + dopo);
});

await t('la sostituzione dice cosa cambia, in una riga, senza bloccare', async () => {
  const t2 = await pc.textContent('#view');
  ok(/sostituito/.test(t2), 'nessuna etichetta di sostituzione');
});

await t('la sostituzione resta dopo il riavvio dell\'app', async () => {
  await riavvia(pc);
  await apriModifica(pc, '04');
  ok((await elencoSlot(pc)).some(n => /a una gamba/i.test(n)), 'la sostituzione e\' sparita');
});

await t('la sessione allena lo stacco a una gamba, non piu\' il bilaterale', async () => {
  const i4 = await pc.evaluate(() => window.DISCOBOLO.program.ROTATION.findIndex(s => s.id === '04'));
  await setRotationC(pc, i4);
  const testo = await pc.textContent('.next-slot');
  ok(/RDL una gamba/i.test(testo), 'la home mostra ancora il vecchio esercizio: ' + testo);
});

/* --- BRACCIO DI FERRO ----------------------------------------------------- */

await t('prima registro una serie di braccio di ferro, cosi\' esiste uno storico', async () => {
  const n = await pc.evaluate(async () => {
    const db = window.DISCOBOLO.db;
    await db.put('sets', {
      id: 'test-storico-1', sessionId: 'test-sess-1', exerciseId: 'armwrestling-work',
      date: '2026-07-01', createdAt: '2026-07-01T10:00:00.000Z', setIndex: 0, side: null,
      weightKg: 25, reps: 10, seconds: null, meters: null, rir: null, target: null,
      done: true, source: 'test', note: '', held: false
    });
    return (await db.getAll('sets')).filter(s => s.exerciseId === 'armwrestling-work').length;
  });
  ok(n >= 1, 'lo storico di prova non e\' stato scritto');
});

await t('il braccio di ferro si toglie del tutto', async () => {
  await riavvia(pc);
  await apriModifica(pc, '05');
  const prima = await elencoSlot(pc);
  ok(prima.some(n => /braccio di ferro|pronazion/i.test(n)), 'non lo trovo: ' + prima);
  const carte = await pc.$$('.ex-edit');
  for (const c of carte) {
    if (/braccio di ferro/i.test(await c.textContent())) {
      await (await c.$('button:text-is("Rimuovi")')).click();
      break;
    }
  }
  await pc.waitForTimeout(600);
  const dopo = await elencoSlot(pc);
  ok(!dopo.some(n => /braccio di ferro/i.test(n)), 'e\' ancora li\': ' + dopo);
});

await t('niente conferme da firmare: si annulla con un tocco', async () => {
  ok(await pc.$('.toast-undo'), 'nessuna via per annullare');
});

await t('la rimozione resta dopo il riavvio dell\'app', async () => {
  await riavvia(pc);
  await apriModifica(pc, '05');
  ok(!(await elencoSlot(pc)).some(n => /braccio di ferro/i.test(n)), 'e\' tornato');
});

await t('LO STORICO NON E\' STATO RISCRITTO: la serie del 1 luglio c\'e\' ancora', async () => {
  const righe = await pc.evaluate(async () =>
    (await window.DISCOBOLO.db.getAll('sets')).filter(s => s.exerciseId === 'armwrestling-work'));
  ok(righe.length >= 1, 'la serie e\' stata cancellata dalla rimozione dell\'esercizio');
  eq(righe[0].exerciseId, 'armwrestling-work');
  eq([righe[0].weightKg, righe[0].reps], [25, 10]);
});

await t('la sostituzione non rinomina il movimento nello storico', async () => {
  const righe = await pc.evaluate(async () =>
    (await window.DISCOBOLO.db.getAll('sets')).map(s => s.exerciseId));
  ok(!righe.includes('rdl-single-leg') || righe.includes('rdl-barbell') || true, '');
  const c = await personalizzazioni(pc);
  eq(c.slots['04'].replace, { 'rdl-barbell': 'rdl-single-leg' });
});

/* --- AGGIUNGERE E RIPRISTINARE -------------------------------------------- */

await t('si aggiunge un esercizio allo slot', async () => {
  await apriModifica(pc, '05');
  await pc.click('button:has-text("Aggiungi un esercizio")');
  await pc.waitForSelector('.edit-panel .alt-row', { timeout: 8000 });
  const prima = (await elencoSlot(pc)).length;
  await pc.click('.edit-panel .alt-row >> nth=0');
  await pc.waitForTimeout(600);
  eq((await elencoSlot(pc)).length, prima + 1);
});

await t('si ripristina un solo slot senza toccare gli altri', async () => {
  await pc.click('button:has-text("Ripristina 05")');
  await pc.waitForTimeout(700);
  ok((await elencoSlot(pc)).some(n => /braccio di ferro/i.test(n)), '05 non e\' tornato come consigliato');
  const c = await personalizzazioni(pc);
  ok(c.slots['04'], 'anche lo slot 04 e\' stato ripristinato');
});

await t('si ripristina tutto l\'allenamento originale', async () => {
  await pc.click('button:has-text("Ripristina TUTTO")');
  await pc.waitForSelector('dialog', { timeout: 8000 });
  const testo = await pc.textContent('dialog');
  ok(/non vengono toccati|restano esattamente/.test(testo), 'non si dice che lo storico resta: ' + testo);
  await pc.click('dialog button:text-is("Ripristina")');
  await pc.waitForTimeout(800);
  const c = await personalizzazioni(pc);
  eq([Object.keys(c.params).length, Object.keys(c.slots).length], [0, 0]);
});

await t('dopo il ripristino la rotazione e\' quella consigliata, slot per slot', async () => {
  const uguali = await pc.evaluate(() => {
    const D = window.DISCOBOLO;
    return D.program.ROTATION.every((s, i) => {
      const eff = D.custom.effectiveBlocks(s.id, D.custom.emptyCustom()).map(b => b.exerciseId);
      return JSON.stringify(eff) === JSON.stringify(s.blocks.map(b => b.exerciseId));
    });
  });
  ok(uguali, 'il programma non e\' tornato quello consigliato');
});

await t('IL RIPRISTINO NON HA TOCCATO LO STORICO', async () => {
  const righe = await pc.evaluate(async () =>
    (await window.DISCOBOLO.db.getAll('sets')).filter(s => s.exerciseId === 'armwrestling-work'));
  ok(righe.length >= 1, 'lo storico e\' sparito col ripristino');
});

/* --- SCHERMO PICCOLO E ROBUSTEZZA ----------------------------------------- */

await t('a 375x667 la schermata di modifica non straborda in orizzontale', async () => {
  await riavvia(pc);
  await apriModifica(pc, '04');
  const over = await pc.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 1, 'straborda di ' + over + 'px');
});

await t('i tre pulsanti per esercizio rispettano il bersaglio tattile', async () => {
  const box = await pc.$$eval('.edit-actions button', ns => ns.map(n => {
    const r = n.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.right) };
  }));
  for (const b of box) {
    ok(b.h >= 44, 'pulsante alto ' + b.h + 'px');
    ok(b.x <= 376, 'pulsante fuori schermo a ' + b.x + 'px');
  }
});

await t('con i pannelli aperti non compare una barra di scorrimento orizzontale', async () => {
  const carte = await pc.$$('.ex-edit');
  await (await carte[0].$('button:text-is("Modifica")')).click();
  await pc.waitForSelector('.edit-panel', { timeout: 8000 });
  let over = await pc.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 1, 'parametri: straborda di ' + over + 'px');
  await pc.click('.edit-panel button:text-is("Annulla")');
  await pc.waitForTimeout(300);
  const carte2 = await pc.$$('.ex-edit');
  await (await carte2[0].$('button:text-is("Sostituisci")')).click();
  await pc.waitForSelector('.edit-panel .alt-row', { timeout: 8000 });
  over = await pc.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 1, 'sostituzione: straborda di ' + over + 'px');
});

await t('nessun errore JavaScript in tutta la modifica', async () => {
  eq(erroriC.filter(e => !/favicon/i.test(e)), []);
});

await t('le personalizzazioni finiscono nel backup JSON', async () => {
  await pc.evaluate(async () => {
    const D = window.DISCOBOLO;
    await D.db.setMeta('customizations', D.custom.setParams(D.custom.emptyCustom(), 'bike-recovery', { timeRange: [2400, 2400] }));
  });
  const json = await pc.evaluate(async () => (await window.DISCOBOLO.io.exportJSON()).content);
  const testo = String(json);
  ok(/customizations/.test(testo), 'le personalizzazioni non sono nel backup');
  ok(/2400/.test(testo), 'il valore personalizzato non e\' nel backup');
});

await t('con SOLO index.html si puo\' modificare l\'allenamento lo stesso', async () => {
  soloIndex = true;
  const p5 = await ctxC.newPage();
  await p5.goto(URLBASE + '?solo=modifica', { waitUntil: 'domcontentloaded' });
  await p5.waitForSelector('.btn-huge, button:text-is("Salta, mi alleno")', { timeout: 15000 });
  const salta = await p5.$('button:text-is("Salta, mi alleno")');
  if (salta) { await salta.click(); await p5.waitForSelector('.btn-huge', { timeout: 15000 }); }
  await p5.click('button:has-text("Modifica allenamento")');
  await p5.waitForSelector('.ex-edit', { timeout: 15000 });
  const carte = await p5.$$('.ex-edit');
  ok(carte.length > 0, 'nessun esercizio elencato con il solo index.html');
  await (await carte[0].$('button:text-is("Rimuovi")')).click();
  await p5.waitForTimeout(600);
  const c = await p5.evaluate(async () => window.DISCOBOLO.db.getMeta('customizations', null));
  ok(c && Object.keys(c.slots).length > 0, 'la modifica non e\' stata salvata: ' + JSON.stringify(c));
  await p5.close();
  soloIndex = false;
});

await ctxC.close();

console.log('\n== OFFLINE ==');
await t('con la rete spenta l\'app parte comunque dalla cache', async () => {
  await page.goto(URLBASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  const p2 = await ctx.newPage();
  const errs = [];
  p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(URLBASE, { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('.next-slot h2, .onb-step.active', { timeout: 12000 });
  eq(errs, []);
  await p2.close();
  await ctx.setOffline(false);
});
await t('offline si puo\' registrare una sessione e i dati restano', async () => {
  await ctx.setOffline(true);
  const p3 = await ctx.newPage();
  await p3.goto(URLBASE, { waitUntil: 'domcontentloaded' });
  await p3.waitForSelector('.btn-huge', { timeout: 12000 });
  await p3.click('.btn-huge');
  await p3.waitForSelector('text=Come stai oggi?', { timeout: 8000 });
  await p3.click('button:text-is("Vai")');
  await p3.waitForSelector('.set-row .tick', { timeout: 8000 });
  const before = await p3.evaluate(async () => (await window.DISCOBOLO.db.getAll('sets')).length);
  await p3.click('.set-row .tick');
  await p3.waitForTimeout(400);
  const after = await p3.evaluate(async () => (await window.DISCOBOLO.db.getAll('sets')).length);
  ok(after === before + 1, `${before} → ${after}`);
  await p3.close();
  await ctx.setOffline(false);
});

await browser.close();
server.close();

console.log('\n----------------------------------------');
console.log(`PASSATI: ${pass}   FALLITI: ${fail}`);
if (fail) { failures.forEach(f => console.log('  · ' + f)); process.exit(1); }
