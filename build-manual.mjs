/* =============================================================================
   DISCOBOLO — genera DISCOBOLO-MANUALE.pdf da docs/manuale.src.html

   Uso:  node tests/build-manual.mjs

   Strumento di sviluppo, non un test. Serve solo se modifichi il manuale.
   Il PDF gia' generato e' nella radice della repository: non serve rifarlo per
   usare l'app.

   Formato tascabile 108 x 170 mm: leggibile su iPhone SE 2022 senza zoom.
   ========================================================================== */

import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'docs', 'manuale.src.html');
const OUT = join(ROOT, 'DISCOBOLO-MANUALE.pdf');

const browser = await chromium.launch(
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM, args: ['--no-sandbox'] } : {}
);
const page = await browser.newPage();
// goto su file:// invece di setContent: serve una base URL perche' la copertina
// carica ../icons/icon-512.png con un percorso relativo.
await page.goto(pathToFileURL(SRC).href, { waitUntil: 'networkidle' });
await page.emulateMedia({ media: 'print' });
await page.pdf({
  path: OUT,
  width: '108mm', height: '170mm',
  margin: { top: '10mm', bottom: '11mm', left: '9mm', right: '9mm' },
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate:
    '<div style="width:100%;font:7pt -apple-system,sans-serif;color:#5b5446;' +
    'padding:0 9mm;display:flex;justify-content:space-between">' +
    '<span>DISCOBOLO v1.1.0</span><span class="pageNumber"></span></div>'
});
await browser.close();
console.log('Scritto ' + OUT);
