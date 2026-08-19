/* =============================================================================
   DISCOBOLO — cattura schermate per l'ispezione visiva.
   Strumento di sviluppo, non un test: non asserisce niente, produce immagini.

   Uso:  node tests/screenshots.mjs [cartella-di-uscita]
   Default della cartella di uscita: ./screenshots (ignorata da git)

   Serve la repository sotto /discobolo/ e usa una viewport 375x667, cioe' le
   condizioni di un iPhone SE 2022 pubblicato su GitHub Pages project pages.
   Chromium non e' Safari: serve a vedere impaginazione e contrasto, non a
   dimostrare il comportamento di WebKit.
   ========================================================================== */

import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { join, extname, resolve, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(process.argv[2] || join(ROOT, 'screenshots'));
const BASE = '/discobolo/';
const PORT = 8791;
const URLBASE = `http://127.0.0.1:${PORT}${BASE}`;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png'
};

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return; }
    p = p.slice(BASE.length) || 'index.html';
    if (p.endsWith('/')) p += 'index.html';
    const file = join(ROOT, normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    if ((await stat(file)).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(404); res.end(); }
});

await mkdir(OUT, { recursive: true });
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch(
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM, args: ['--no-sandbox'] } : {}
);
const ctx = await browser.newContext({
  viewport: { width: 375, height: 667 }, deviceScaleFactor: 2,
  isMobile: true, hasTouch: true, locale: 'it-IT'
});
const page = await ctx.newPage();
const shot = async (name, full = true) => {
  await page.screenshot({ path: join(OUT, name + '.png'), fullPage: full });
  console.log('  ' + name + '.png');
};

console.log('Schermate in ' + OUT);

await page.goto(URLBASE, { waitUntil: 'networkidle' });
await page.waitForSelector('.onb-step.active', { timeout: 15000 });
await shot('01-onboarding', false);

await page.click('button:text-is("Salta, mi alleno")');
await page.waitForSelector('.next-slot h2', { timeout: 15000 });
await shot('02-home');

await page.click('.btn-huge');
await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
await shot('03-checkin');

// slot 04: e' quello con il lavoro principale di polpaccio
await page.evaluate(() => window.DISCOBOLO.db.setMeta('rotationIndex', 3));
await page.goto(URLBASE, { waitUntil: 'networkidle' });
await page.waitForSelector('.btn-huge', { timeout: 15000 });
await page.click('.btn-huge');
await page.waitForSelector('button:text-is("Vai")', { timeout: 15000 });
await page.click('button:text-is("Vai")');
await page.waitForSelector('.exercise-head h2', { timeout: 15000 });
for (let i = 0; i < 6; i++) {
  if (/Calf Raise/.test(await page.textContent('.exercise-head h2'))) break;
  const next = await page.$('button:has-text("Avanti →")');
  if (!next) break;
  await next.click();
  await page.waitForSelector('.exercise-head h2', { timeout: 8000 });
}
await shot('04-sessione');
await page.click('.set-row .tick');
await page.waitForTimeout(700);
await shot('05-serie-registrata');

for (const [hash, name] of [['#/polpacci', '06-polpacci'], ['#/presa', '07-presa'],
  ['#/misure', '08-misure'], ['#/discobolo', '09-atleta'], ['#/dati', '10-dati']]) {
  await page.goto(URLBASE + hash, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await shot(name);
}

const dark = await ctx.newPage();
await dark.emulateMedia({ colorScheme: 'dark' });
await dark.goto(URLBASE, { waitUntil: 'networkidle' });
await dark.waitForTimeout(700);
await dark.screenshot({ path: join(OUT, '11-tema-scuro.png'), fullPage: true });
console.log('  11-tema-scuro.png');
await dark.close();

await browser.close();
server.close();
console.log('Fatto.');
