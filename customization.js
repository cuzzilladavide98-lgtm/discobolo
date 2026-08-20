/* =============================================================================
   DISCOBOLO — customization.js
   IL PROGRAMMA CONSIGLIATO E IL PROGRAMMA CHE FAI DAVVERO

   Il programma in program.js resta la configurazione costruita sulle prove
   scientifiche: è il punto di partenza consigliato, e non viene mai riscritto.

   Questo modulo aggiunge sopra un secondo strato: le tue modifiche.
   Sono due cose separate di proposito.

     program.js          ciò che sarebbe consigliabile   (non cambia mai)
     personalizzazioni   ciò che hai deciso di fare      (comanda)

   Il motore lavora sempre sul risultato della sovrapposizione. Questo permette
   tre cose che un semplice "modifica il programma" non permetterebbe:

   1. sapere sempre quanto ti sei allontanato dal consiglio, e in cosa;
   2. tornare alla configurazione originale senza aver perso niente;
   3. non toccare lo storico. Le sessioni già fatte restano quello che sono
      state: le personalizzazioni valgono da adesso in avanti.

   Modulo PURO: nessun DOM, nessuna scrittura su database. Riceve dati,
   restituisce dati. Per questo è testabile in Node senza browser.
   ========================================================================== */

import { EXERCISES, ROTATION } from './program.js';

export const CUSTOM_VERSION = 1;

/** Personalizzazioni vuote: l'app parte da qui, cioè dal programma consigliato. */
export function emptyCustom() {
  return { version: CUSTOM_VERSION, updatedAt: null, params: {}, slots: {} };
}

/**
 * Ripulisce quello che arriva dal database o da un backup.
 * Un file manomesso, un backup di una versione futura o un esercizio che non
 * esiste più non devono mandare in errore l'app: quello che non si riconosce
 * viene semplicemente ignorato.
 */
export function normalizeCustom(raw) {
  const out = emptyCustom();
  if (!raw || typeof raw !== 'object') return out;
  out.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;

  if (raw.params && typeof raw.params === 'object') {
    for (const [id, p] of Object.entries(raw.params)) {
      if (!EXERCISES[id] || !p || typeof p !== 'object') continue;
      const clean = {};
      for (const k of ['sets', 'rest', 'reps', 'holdSeconds']) {
        if (Number.isFinite(Number(p[k]))) clean[k] = Number(p[k]);
      }
      for (const k of ['repRange', 'timeRange', 'distRange']) {
        const v = p[k];
        if (Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(Number(x)))) {
          const lo = Number(v[0]), hi = Number(v[1]);
          if (lo > 0 && hi >= lo) clean[k] = [lo, hi];
        }
      }
      if (Object.keys(clean).length) out.params[id] = clean;
    }
  }

  if (raw.slots && typeof raw.slots === 'object') {
    for (const [slotId, sc] of Object.entries(raw.slots)) {
      if (!ROTATION.some(s => s.id === slotId) || !sc || typeof sc !== 'object') continue;
      const clean = { replace: {}, removed: [], added: [] };
      if (sc.replace && typeof sc.replace === 'object') {
        for (const [from, to] of Object.entries(sc.replace)) {
          if (EXERCISES[from] && EXERCISES[to] && from !== to) clean.replace[from] = to;
        }
      }
      if (Array.isArray(sc.removed)) {
        clean.removed = sc.removed.filter(id => typeof id === 'string' && EXERCISES[id]);
      }
      if (Array.isArray(sc.added)) {
        clean.added = sc.added
          .filter(b => b && EXERCISES[b.exerciseId])
          .map(b => ({
            exerciseId: b.exerciseId,
            tag: typeof b.tag === 'string' ? b.tag : null,
            optional: !!b.optional
          }));
      }
      if (Object.keys(clean.replace).length || clean.removed.length || clean.added.length) {
        out.slots[slotId] = clean;
      }
    }
  }
  return out;
}

/* --- lettura dello stato ---------------------------------------------------- */

function slotCustom(custom, slotId) {
  const c = (custom && custom.slots && custom.slots[slotId]) || null;
  return { replace: (c && c.replace) || {}, removed: (c && c.removed) || [], added: (c && c.added) || [] };
}

/** Vero se qualcosa è stato personalizzato, in generale o su uno slot preciso. */
export function isCustomized(custom, slotId = null) {
  if (!custom) return false;
  if (slotId == null) {
    return Object.keys(custom.params || {}).length > 0 || Object.keys(custom.slots || {}).length > 0;
  }
  const sc = slotCustom(custom, slotId);
  if (Object.keys(sc.replace).length || sc.removed.length || sc.added.length) return true;
  // conta anche un parametro cambiato su un esercizio presente in questo slot
  return effectiveBlocks(slotId, custom)
    .some(b => (custom.params || {})[b.exerciseId]);
}

/* --- sovrapposizione: esercizio --------------------------------------------- */

/**
 * L'esercizio come lo farai davvero: definizione originale più i parametri che
 * hai cambiato. La definizione in program.js non viene mai modificata.
 */
export function effectiveExercise(exerciseId, custom) {
  const base = EXERCISES[exerciseId];
  if (!base) return null;
  const p = custom && custom.params && custom.params[exerciseId];
  if (!p) return base;
  return {
    ...base,
    prescription: { ...base.prescription, ...p },
    customized: true
  };
}

/* --- sovrapposizione: composizione dello slot -------------------------------- */

/**
 * I blocchi dello slot dopo sostituzioni, rimozioni e aggiunte.
 * L'ordine originale viene rispettato; gli esercizi aggiunti vanno in fondo.
 */
export function effectiveBlocks(slotId, custom) {
  const slot = ROTATION.find(s => s.id === slotId);
  if (!slot) return [];
  const sc = slotCustom(custom, slotId);

  const out = [];
  for (const b of slot.blocks) {
    if (sc.removed.includes(b.exerciseId)) continue;
    const finalId = sc.replace[b.exerciseId] || b.exerciseId;
    if (!EXERCISES[finalId]) continue;
    out.push({
      ...b,
      exerciseId: finalId,
      replacedFrom: sc.replace[b.exerciseId] ? b.exerciseId : null
    });
  }
  for (const a of sc.added) {
    if (out.some(b => b.exerciseId === a.exerciseId)) continue;   // niente doppioni
    out.push({ ...a, added: true });
  }
  return out;
}

/** Lo slot come lo farai davvero. */
export function effectiveSlot(slotId, custom) {
  const slot = ROTATION.find(s => s.id === slotId);
  if (!slot) return null;
  return { ...slot, blocks: effectiveBlocks(slotId, custom), customized: isCustomized(custom, slotId) };
}

/** Tutti gli esercizi che compaiono davvero nel programma personalizzato. */
export function effectiveCatalogInUse(custom) {
  const ids = new Set();
  for (const s of ROTATION) for (const b of effectiveBlocks(s.id, custom)) ids.add(b.exerciseId);
  return [...ids].map(id => effectiveExercise(id, custom)).filter(Boolean);
}

/* --- modifiche -------------------------------------------------------------- */

const withStamp = (c) => ({ ...c, version: CUSTOM_VERSION, updatedAt: new Date().toISOString() });

function ensureSlot(custom, slotId) {
  const next = { ...custom, slots: { ...custom.slots } };
  next.slots[slotId] = {
    replace: { ...slotCustom(custom, slotId).replace },
    removed: [...slotCustom(custom, slotId).removed],
    added: [...slotCustom(custom, slotId).added]
  };
  return next;
}

/** Sostituisce un esercizio in uno slot. Lo storico non viene toccato. */
export function replaceExercise(custom, slotId, fromId, toId) {
  if (!EXERCISES[toId] || fromId === toId) return custom;
  const next = ensureSlot(custom, slotId);
  const sc = next.slots[slotId];

  // se si sostituisce qualcosa che era stato aggiunto, si cambia lì
  const iAdded = sc.added.findIndex(a => a.exerciseId === fromId);
  if (iAdded >= 0) {
    sc.added[iAdded] = { ...sc.added[iAdded], exerciseId: toId };
    return cleanup(withStamp(next), slotId);
  }

  // altrimenti si punta all'esercizio ORIGINALE dello slot, non a quello
  // attualmente visibile: così sostituire due volte non crea una catena
  const slot = ROTATION.find(s => s.id === slotId);
  const originale = slot.blocks.find(b => b.exerciseId === fromId)
    ? fromId
    : Object.keys(sc.replace).find(k => sc.replace[k] === fromId);
  if (!originale) return custom;

  if (originale === toId) delete sc.replace[originale];   // tornato all'originale
  else sc.replace[originale] = toId;
  sc.removed = sc.removed.filter(id => id !== originale);
  return cleanup(withStamp(next), slotId);
}

/** Toglie un esercizio dallo slot. Resta nel catalogo e si può rimettere. */
export function removeExercise(custom, slotId, exerciseId) {
  const next = ensureSlot(custom, slotId);
  const sc = next.slots[slotId];

  const iAdded = sc.added.findIndex(a => a.exerciseId === exerciseId);
  if (iAdded >= 0) { sc.added.splice(iAdded, 1); return cleanup(withStamp(next), slotId); }

  const slot = ROTATION.find(s => s.id === slotId);
  const originale = slot.blocks.find(b => b.exerciseId === exerciseId)
    ? exerciseId
    : Object.keys(sc.replace).find(k => sc.replace[k] === exerciseId);
  if (!originale) return custom;

  delete sc.replace[originale];
  if (!sc.removed.includes(originale)) sc.removed.push(originale);
  return cleanup(withStamp(next), slotId);
}

/** Aggiunge un esercizio in fondo allo slot. */
export function addExercise(custom, slotId, exerciseId, opts = {}) {
  if (!EXERCISES[exerciseId]) return custom;
  if (effectiveBlocks(slotId, custom).some(b => b.exerciseId === exerciseId)) return custom;
  const next = ensureSlot(custom, slotId);
  const sc = next.slots[slotId];

  // se era un esercizio originale che avevi tolto, basta rimetterlo
  const iRimosso = sc.removed.indexOf(exerciseId);
  if (iRimosso >= 0) { sc.removed.splice(iRimosso, 1); return cleanup(withStamp(next), slotId); }

  const ex = EXERCISES[exerciseId];
  sc.added.push({
    exerciseId,
    tag: opts.tag !== undefined ? opts.tag : (ex.focus === 'calf' ? 'POLPACCI' : ex.focus === 'grip' ? 'PRESA' : null),
    optional: !!opts.optional
  });
  return cleanup(withStamp(next), slotId);
}

/** Cambia i parametri di un esercizio: serie, ripetizioni, durata, recupero. */
export function setParams(custom, exerciseId, params) {
  if (!EXERCISES[exerciseId]) return custom;
  const base = EXERCISES[exerciseId].prescription;
  const clean = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v == null) continue;
    if (['sets', 'rest', 'reps', 'holdSeconds'].includes(k)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) clean[k] = n;
    } else if (['repRange', 'timeRange', 'distRange'].includes(k)) {
      if (Array.isArray(v) && v.length === 2) {
        const lo = Number(v[0]), hi = Number(v[1]);
        if (Number.isFinite(lo) && Number.isFinite(hi) && lo > 0 && hi >= lo) clean[k] = [lo, hi];
      }
    }
  }
  // se un valore torna identico all'originale, non è più una personalizzazione
  for (const k of Object.keys(clean)) {
    if (JSON.stringify(clean[k]) === JSON.stringify(base[k])) delete clean[k];
  }
  const next = { ...custom, params: { ...custom.params } };
  if (Object.keys(clean).length) next.params[exerciseId] = clean;
  else delete next.params[exerciseId];
  return withStamp(next);
}

/** Toglie ogni personalizzazione da uno slot: torna al programma consigliato. */
export function resetSlot(custom, slotId) {
  const next = { ...custom, slots: { ...custom.slots }, params: { ...custom.params } };
  const idsPrima = effectiveBlocks(slotId, custom).map(b => b.exerciseId);
  delete next.slots[slotId];
  // si tolgono anche i parametri degli esercizi che restano solo in questo slot
  const altrove = new Set();
  for (const s of ROTATION) {
    if (s.id === slotId) continue;
    for (const b of effectiveBlocks(s.id, next)) altrove.add(b.exerciseId);
  }
  for (const id of idsPrima) if (!altrove.has(id)) delete next.params[id];
  return withStamp(next);
}

/** Toglie ogni personalizzazione. Lo storico degli allenamenti non si tocca. */
export function resetAll() {
  return withStamp(emptyCustom());
}

/** Elimina le voci diventate vuote, così il salvataggio non accumula scorie. */
function cleanup(custom, slotId) {
  const sc = custom.slots[slotId];
  if (sc && !Object.keys(sc.replace).length && !sc.removed.length && !sc.added.length) {
    const slots = { ...custom.slots };
    delete slots[slotId];
    return { ...custom, slots };
  }
  return custom;
}

/* --- alternative compatibili -------------------------------------------------
   La scienza guida, non blocca: l'app dice in una riga cosa cambia, poi
   decidi tu. Nessun muro, nessuna conferma da firmare.
   -------------------------------------------------------------------------- */

const NOME_FOCUS = {
  calf: 'polpacci', grip: 'presa', strength: 'forza',
  endurance: 'motore aerobico', core: 'tronco', mobility: 'mobilità'
};

/**
 * Quanto un esercizio sostituisce bene un altro, da 0 a 100, e la riga di
 * testo che l'app mostra. Il punteggio serve solo a ORDINARE le proposte:
 * qualunque esercizio del catalogo resta scegliibile.
 */
export function compatibility(fromId, toId) {
  const a = EXERCISES[fromId], b = EXERCISES[toId];
  if (!a || !b) return { score: 0, level: 'diverso', note: '' };

  let score = 0;
  if (b.altOf === fromId || a.altOf === toId) score += 30;   // erano già variante l'uno dell'altro
  if (a.focus === b.focus) score += 25;
  if (a.quality === b.quality) score += 25;
  if (a.pattern === b.pattern) score += 15;
  if (a.unilateral === b.unilateral) score += 3;
  const metricheUguali = JSON.stringify([...a.metrics].sort()) === JSON.stringify([...b.metrics].sort());
  if (metricheUguali) score += 2;

  let level, note;
  if (a.focus === b.focus && a.quality === b.quality) {
    level = 'mantiene';
    note = 'Mantiene la stessa funzione nel programma.';
  } else if (a.focus === b.focus) {
    level = 'compatibile';
    note = `Resta lavoro di ${NOME_FOCUS[b.focus] || b.focus}, ma cambia qualità: da ${a.quality} a ${b.quality}.`;
  } else {
    level = 'diverso';
    note = `Riduce il lavoro specifico su ${NOME_FOCUS[a.focus] || a.focus} e lo sposta su ${NOME_FOCUS[b.focus] || b.focus}.`;
  }

  // avvertimenti aggiuntivi, brevissimi e solo quando servono davvero
  const extra = [];
  if (a.unilateral && !b.unilateral) extra.push('Perdi il lavoro sull\'asimmetria destra/sinistra.');
  if (!a.unilateral && b.unilateral) extra.push('Aggiunge lavoro sull\'asimmetria destra/sinistra.');
  const nuoveRegioni = (b.regions || []).filter(r => !(a.regions || []).includes(r));
  if (nuoveRegioni.includes('gomito') && !(a.regions || []).includes('gomito')) {
    extra.push('Carica anche il gomito.');
  }
  if (extra.length) note += ' ' + extra[0];

  return { score, level, note };
}

/**
 * Le alternative per sostituire un esercizio, dalla più simile alla più
 * lontana. Nessun filtro: alla fine dell'elenco ci sono anche le scelte che
 * cambiano obiettivo, perché la decisione è tua.
 */
export function candidatesFor(exerciseId, opts = {}) {
  const { limit = 0, excludeIds = [] } = opts;
  const esclusi = new Set([exerciseId, ...excludeIds]);
  const out = [];
  for (const [id, ex] of Object.entries(EXERCISES)) {
    if (esclusi.has(id)) continue;
    const c = compatibility(exerciseId, id);
    out.push({ id, exercise: ex, ...c });
  }
  out.sort((x, y) => y.score - x.score || x.exercise.name.localeCompare(y.exercise.name, 'it'));
  return limit > 0 ? out.slice(0, limit) : out;
}

/* --- differenze rispetto al programma consigliato ---------------------------- */

/**
 * Elenco leggibile di cosa hai cambiato. Serve alla schermata di ripristino:
 * prima di tornare indietro devi vedere cosa stai per perdere.
 */
export function describeChanges(custom) {
  const righe = [];
  if (!custom) return righe;

  for (const slot of ROTATION) {
    const sc = slotCustom(custom, slot.id);
    for (const [from, to] of Object.entries(sc.replace)) {
      righe.push({ slotId: slot.id, tipo: 'sostituito',
        testo: `${EXERCISES[from] ? EXERCISES[from].short : from} → ${EXERCISES[to] ? EXERCISES[to].short : to}` });
    }
    for (const id of sc.removed) {
      righe.push({ slotId: slot.id, tipo: 'rimosso',
        testo: EXERCISES[id] ? EXERCISES[id].short : id });
    }
    for (const a of sc.added) {
      righe.push({ slotId: slot.id, tipo: 'aggiunto',
        testo: EXERCISES[a.exerciseId] ? EXERCISES[a.exerciseId].short : a.exerciseId });
    }
  }
  for (const id of Object.keys(custom.params || {})) {
    const ex = EXERCISES[id];
    righe.push({ slotId: null, tipo: 'parametri', testo: ex ? ex.short : id });
  }
  return righe;
}

/* --- dove è finito un esercizio ---------------------------------------------
   Le schermate Polpacci e Presa erano scritte sui nomi degli esercizi
   originali. Se sostituisci il calf in piedi, quella riga non deve diventare
   «mai registrato»: deve seguire l'esercizio che hai messo al suo posto.
   -------------------------------------------------------------------------- */

/**
 * Segue un esercizio del programma consigliato dentro il programma effettivo.
 * Restituisce { id, status, from }: id è null solo se lo hai tolto ovunque.
 */
export function resolveExercise(baseId, custom) {
  if (!custom || !EXERCISES[baseId]) return { id: baseId, status: 'invariato', from: null };
  let sostituito = null, rimosso = false, presente = false, trovato = false;
  for (const slot of ROTATION) {
    if (!slot.blocks.some(b => b.exerciseId === baseId)) continue;
    trovato = true;
    const sc = slotCustom(custom, slot.id);
    if (sc.replace[baseId]) sostituito = sc.replace[baseId];
    else if (sc.removed.includes(baseId)) rimosso = true;
    else presente = true;
  }
  if (!trovato || presente) return { id: baseId, status: 'invariato', from: null };
  if (sostituito) return { id: sostituito, status: 'sostituito', from: baseId };
  if (rimosso) return { id: null, status: 'rimosso', from: baseId };
  return { id: baseId, status: 'invariato', from: null };
}

/**
 * Gli esercizi di un certo obiettivo che hai AGGIUNTO tu e che quindi non
 * comparirebbero in nessuna schermata di controllo.
 */
export function addedByFocus(custom, focus) {
  if (!custom) return [];
  const base = new Set(ROTATION.flatMap(s => s.blocks.map(b => b.exerciseId)));
  const out = new Set();
  for (const slot of ROTATION) {
    for (const a of slotCustom(custom, slot.id).added) {
      const ex = EXERCISES[a.exerciseId];
      if (ex && ex.focus === focus && !base.has(a.exerciseId)) out.add(a.exerciseId);
    }
  }
  return [...out];
}
