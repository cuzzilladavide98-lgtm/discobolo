/* =============================================================================
   DISCOBOLO — build.mjs
   Produce index.html: UN SOLO FILE, con CSS e JavaScript dentro.

   Uso:  node build.mjs        (nessuna dipendenza, solo Node)

   PERCHE' UN FILE SOLO
   La prima versione era otto file in tre cartelle. Su GitHub Pages, sul
   telefono di Davide, index.html si e' caricato e css/app.css e js/app.js no:
   risultato, HTML grezzo in Times New Roman bloccato su "Apertura del
   database locale...". I test non l'avevano visto perche' il server di prova
   serviva sempre tutto.

   Con un file solo quel guasto non e' piu' possibile: se index.html si carica,
   l'app funziona. Manifest, icone e service worker restano file separati, ma
   sono TUTTI facoltativi — servono per l'installazione sulla schermata Home e
   per l'offline, non per usare l'app.

   I sorgenti restano moduli separati e leggibili in src/. Questo script li
   unisce in modo meccanico: ogni modulo diventa una funzione che restituisce
   le sue esportazioni, e gli import diventano riferimenti a quelle funzioni.
   Nessun bundler, nessuna dipendenza, nessuna magia.
   ========================================================================== */

import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, 'src');

/* Ordine di dipendenza: ogni modulo puo' usare solo quelli che lo precedono. */
const MODULI = ['alternatives', 'program', 'db', 'customization', 'training-engine', 'analytics', 'export-import', 'ui', 'app'];

const nomeVar = m => '__M_' + m.replace(/-/g, '_');

/**
 * Trasforma un modulo ES in una funzione che restituisce le sue esportazioni.
 * Gestisce esattamente le forme usate in questo progetto — che sono poche e
 * regolari — e si ferma con un errore se ne incontra una che non conosce.
 */
function trasforma(nome, codice) {
  const esportati = new Set();
  let out = codice;

  // import { a, b } from './x.js'   (anche su piu' righe)
  out = out.replace(/^import\s*\{([\s\S]*?)\}\s*from\s*'\.\/([\w-]+)\.js';\s*$/gm,
    (_, nomi, mod) => {
      const lista = nomi.split(',').map(s => s.trim()).filter(Boolean).join(', ');
      return `const { ${lista} } = ${nomeVar(mod)};`;
    });

  // import * as ns from './x.js'
  out = out.replace(/^import\s*\*\s*as\s+(\w+)\s+from\s*'\.\/([\w-]+)\.js';\s*$/gm,
    (_, ns, mod) => `const ${ns} = ${nomeVar(mod)};`);

  // export { a, b };  → solo raccolta
  out = out.replace(/^export\s*\{([^}]*)\};\s*$/gm, (_, nomi) => {
    nomi.split(',').map(s => s.trim()).filter(Boolean).forEach(n => esportati.add(n));
    return '';
  });

  // export [async] function X / export const X
  out = out.replace(/^export\s+(async\s+function|function|const|let|class)\s+(\w+)/gm,
    (_, kind, id) => { esportati.add(id); return `${kind} ${id}`; });

  const residui = out.match(/^\s*(?:import|export)\b.*$/gm);
  if (residui) throw new Error(`${nome}.js: forma import/export non gestita:\n  ` + residui.join('\n  '));

  const elenco = [...esportati].sort().join(', ');
  return `/* ===== ${nome}.js ===== */\nconst ${nomeVar(nome)} = (function () {\n${out}\nreturn { ${elenco} };\n})();\n`;
}

/* --- costruzione ----------------------------------------------------------- */

const parti = [];
for (const m of MODULI) {
  parti.push(trasforma(m, await readFile(join(SRC, m + '.js'), 'utf8')));
}

const css = await readFile(join(SRC, 'app.css'), 'utf8');
const guscio = await readFile(join(SRC, 'index.template.html'), 'utf8');

const bundle = `(function () {
'use strict';
${parti.join('\n')}
/* Esposto per i test automatici, per il recupero manuale dei dati dalla
   console del browser, e per chi vorra' capire cosa fa l'app senza leggere
   il sorgente su GitHub. Non e' usato dall'interfaccia. */
window.DISCOBOLO = {
  program: ${nomeVar('program')}, db: ${nomeVar('db')}, engine: ${nomeVar('training-engine')},
  analytics: ${nomeVar('analytics')}, io: ${nomeVar('export-import')}, ui: ${nomeVar('ui')},
  custom: ${nomeVar('customization')}
};
})();`;

const html = guscio
  .replace('/*__CSS__*/', () => css.trim())
  .replace('/*__JS__*/', () => bundle);

if (html.includes('/*__CSS__*/') || html.includes('/*__JS__*/')) {
  throw new Error('segnaposto non sostituiti nel template');
}

await writeFile(join(ROOT, 'index.html'), html, 'utf8');

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0);
console.log(`index.html scritto — ${kb} KB, ${MODULI.length} moduli, zero file esterni obbligatori`);
