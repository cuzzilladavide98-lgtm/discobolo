/* =============================================================================
   DISCOBOLO — export-import.js
   I dati appartengono all'utente. Tutto esce in chiaro, tutto rientra.

   - exportJSON     backup completo e ripristinabile
   - exportCSV      set, misure e test in tre file CSV per analisi esterna
   - importJSON     ripristino con validazione e backup automatico del prima
   - importHevyCSV  migrazione dallo storico HEVY, marcato come tale
   ========================================================================== */

import * as db from './db.js';
import { SCHEMA_VERSION } from './db.js';
import { PROGRAM_VERSION, EXERCISES } from './program.js';

export const APP_VERSION = '1.1.0';

/* --- EXPORT ---------------------------------------------------------------- */

export async function buildExportObject() {
  const data = await db.dumpAll();
  return {
    format: 'discobolo-backup',
    appVersion: APP_VERSION,
    programVersion: PROGRAM_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    counts: {
      sessions: data.sessions.length, sets: data.sets.length,
      measurements: data.measurements.length, tests: data.tests.length
    },
    data
  };
}

export async function exportJSON() {
  const obj = await buildExportObject();
  return { filename: `discobolo-backup-${db.todayISO()}.json`,
    mime: 'application/json', content: JSON.stringify(obj, null, 2) };
}

function csvCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function toCSV(rows, columns) {
  const head = columns.join(',');
  const body = rows.map(r => columns.map(c => csvCell(r[c])).join(',')).join('\n');
  return head + '\n' + body + (body ? '\n' : '');
}

export async function exportCSV() {
  const data = await db.dumpAll();
  const sessionById = new Map(data.sessions.map(s => [s.id, s]));

  const setRows = data.sets.map(s => {
    const sess = sessionById.get(s.sessionId);
    const ex = EXERCISES[s.exerciseId];
    return {
      date: s.date, created_at: s.createdAt || '', slot: sess ? sess.slotId : '', slot_title: sess ? sess.slotTitle || '' : '',
      exercise_id: s.exerciseId, exercise: ex ? ex.name : s.exerciseName || s.exerciseId,
      focus: ex ? ex.focus : '', set_index: s.setIndex, side: s.side || '',
      weight_kg: s.weightKg, reps: s.reps, seconds: s.seconds, meters: s.meters,
      rir: s.rir, held: s.held ? 1 : 0, warmup: s.warmup ? 1 : 0,
      source: s.source || 'discobolo', note: s.note || ''
    };
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const measureRows = data.measurements.map(m => ({
    date: m.date, weight_kg: m.weightKg, calf_left_cm: m.calfL, calf_right_cm: m.calfR,
    forearm_left_cm: m.forearmL, forearm_right_cm: m.forearmR, note: m.note || ''
  })).sort((a, b) => (a.date < b.date ? -1 : 1));

  const testRows = data.tests.map(t => ({
    date: t.date, test_id: t.testId, test: t.testName || '', side: t.side || '',
    value: t.value, unit: t.unit, note: t.note || ''
  })).sort((a, b) => (a.date < b.date ? -1 : 1));

  // Le sessioni contengono recupero dichiarato e zone segnalate: sono gli
  // ingressi di ogni decisione dei guardrail, quindi devono poter uscire.
  const sessionRows = data.sessions.map(x => ({
    date: x.date, slot: x.slotId || '', slot_title: x.slotTitle || '',
    status: x.status, partial: x.partial ? 1 : 0,
    readiness: x.readiness || '', flags: (x.flags || []).join('|'),
    started_at: x.startedAt || '', ended_at: x.endedAt || '',
    source: x.source || 'discobolo', note: x.note || ''
  })).sort((a, b) => (a.date < b.date ? -1 : 1));

  const stamp = db.todayISO();
  return [
    { filename: `discobolo-set-${stamp}.csv`, mime: 'text/csv', content: toCSV(setRows,
      ['date', 'created_at', 'slot', 'slot_title', 'exercise_id', 'exercise', 'focus', 'set_index', 'side',
        'weight_kg', 'reps', 'seconds', 'meters', 'rir', 'held', 'warmup', 'source', 'note']) },
    { filename: `discobolo-misure-${stamp}.csv`, mime: 'text/csv', content: toCSV(measureRows,
      ['date', 'weight_kg', 'calf_left_cm', 'calf_right_cm', 'forearm_left_cm', 'forearm_right_cm', 'note']) },
    { filename: `discobolo-test-${stamp}.csv`, mime: 'text/csv', content: toCSV(testRows,
      ['date', 'test_id', 'test', 'side', 'value', 'unit', 'note']) },
    { filename: `discobolo-sessioni-${stamp}.csv`, mime: 'text/csv', content: toCSV(sessionRows,
      ['date', 'slot', 'slot_title', 'status', 'partial', 'readiness', 'flags',
        'started_at', 'ended_at', 'source', 'note']) }
  ];
}

/* --- VALIDAZIONE ----------------------------------------------------------- */

export function validateBackup(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return { valid: false, errors: ['Il file non contiene un oggetto JSON.'] };
  if (obj.format !== 'discobolo-backup') errors.push('Non è un backup DISCOBOLO (campo "format" assente o diverso).');
  if (!obj.data || typeof obj.data !== 'object') errors.push('Manca la sezione "data".');
  else {
    for (const k of ['meta', 'sessions', 'sets', 'measurements', 'tests']) {
      if (!Array.isArray(obj.data[k])) errors.push(`La sezione "${k}" manca o non è una lista.`);
    }
  }
  if (obj.schemaVersion != null && Number(obj.schemaVersion) > SCHEMA_VERSION) {
    errors.push(`Il backup usa lo schema v${obj.schemaVersion}, questa app arriva a v${SCHEMA_VERSION}. Aggiorna l'app prima di importare.`);
  }
  if (!errors.length) {
    // Ogni riga di ogni store deve essere un oggetto con la sua chiave: se
    // anche una sola fosse malformata, la transazione di ripristino verrebbe
    // annullata a metà strada. Meglio scoprirlo PRIMA di toccare il database.
    const checks = [
      ['meta', obj.data.meta, r => r && typeof r === 'object' && typeof r.key === 'string'],
      ['sessions', obj.data.sessions, r => r && typeof r === 'object' && r.id],
      ['sets', obj.data.sets, r => r && typeof r === 'object' && r.id && r.exerciseId && r.sessionId],
      ['measurements', obj.data.measurements, r => r && typeof r === 'object' && r.id],
      ['tests', obj.data.tests, r => r && typeof r === 'object' && r.id]
    ];
    for (const [name, rows, valid] of checks) {
      const bad = rows.filter(r => !valid(r)).length;
      if (bad) errors.push(`${bad} righe non valide nella sezione "${name}": file danneggiato o incompleto.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/* --- MIGRAZIONE DI UN BACKUP PIU' VECCHIO ---------------------------------- */

export function migrateBackup(obj) {
  const from = Number(obj.schemaVersion || 1);
  const data = obj.data;
  // v1 è lo schema iniziale: nessuna trasformazione necessaria.
  // Le migrazioni future si aggiungono qui, in ordine crescente.
  return { data, migratedFrom: from, migratedTo: SCHEMA_VERSION };
}

/* --- IMPORT ---------------------------------------------------------------- */

/**
 * Ripristino distruttivo, protetto: prima di sovrascrivere produce il backup
 * dello stato attuale, che viene restituito al chiamante perché lo salvi.
 */
/**
 * Ripristino distruttivo, protetto da tre cose:
 * 1. validazione completa PRIMA di toccare il database;
 * 2. backup di sicurezza dello stato attuale, consegnato al chiamante tramite
 *    onSafetyBackup PRIMA che la scrittura cominci (se lo si consegnasse dopo,
 *    un errore lo farebbe sparire proprio quando serve);
 * 3. ripristino atomico: o passa tutto, o non cambia niente.
 */
export async function importJSON(text, onSafetyBackup) {
  let obj;
  try { obj = JSON.parse(text); }
  catch (e) { throw new Error('Il file non è JSON valido. Controlla di aver scelto il backup giusto.'); }

  const check = validateBackup(obj);
  if (!check.valid) throw new Error('Backup non valido:\n· ' + check.errors.join('\n· '));

  const safetyFile = {
    filename: `discobolo-prima-import-${db.todayISO()}.json`,
    mime: 'application/json',
    content: JSON.stringify(await buildExportObject(), null, 2)
  };
  if (typeof onSafetyBackup === 'function') await onSafetyBackup(safetyFile);

  const { data } = migrateBackup(obj);
  await db.restoreAll(data);

  return {
    imported: {
      sessions: (data.sessions || []).length, sets: (data.sets || []).length,
      measurements: (data.measurements || []).length, tests: (data.tests || []).length
    },
    safetyBackup: safetyFile
  };
}

/* --- IMPORT HEVY ----------------------------------------------------------- */

const MESI_IT = { gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12 };

/** Parser CSV conforme: gestisce virgolette, virgole interne e a capo interni. */
export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  const src = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).filter(r => r.length > 1 && r.some(c => c !== ''))
    .map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** "15 ago 2026, 12:36" → { iso: '2026-08-15', ts } . Restituisce null se illeggibile. */
export function parseHevyDate(s) {
  if (!s) return null;
  const m = /^(\d{1,2})\s+([a-zA-Zàéìòù]{3,})\.?\s+(\d{4})(?:,\s*(\d{1,2}):(\d{2}))?/.exec(s.trim());
  if (!m) {
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
    if (iso) return { iso: iso[0], ts: new Date(iso[0] + 'T00:00:00').getTime() };
    return null;
  }
  const mon = MESI_IT[m[2].slice(0, 3).toLowerCase()];
  if (!mon) return null;
  const d = new Date(Number(m[3]), mon - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
  return { iso: db.todayISO(d), ts: d.getTime() };
}

/**
 * Mappatura prudente dei nomi HEVY sugli esercizi DISCOBOLO.
 * Quello che non è riconosciuto NON viene inventato: entra comunque con
 * exerciseId 'hevy:<nome originale>' e resta consultabile nello storico,
 * ma non alimenta il motore di progressione.
 */
export const HEVY_MAP = {
  'calf raise in piedi a una gamba (manubrio)': 'calf-standing-deficit',
  'tibialis raise': 'tibialis-raise',
  'dead hang': 'hang-weighted',
  'farmers walk': 'farmer-long',
  "farmer's walk": 'farmer-long',
  'arm wrest': 'armwrestling-work',
  'dip tricipiti (con peso aggiunto)': 'dip-weighted',
  'trazione supina (con peso aggiunto)': 'chinup-weighted',
  'trazione presa supina': 'chinup-weighted',
  'stacco da terra rumeno (bilanciere)': 'rdl-barbell',
  'kickstand rdl': 'rdl-barbell',
  'split squat (manubrio)': 'split-squat',
  'reverse nordic': 'reverse-nordic',
  'kettlebell swing': 'kb-swing',
  'goblet squat con kettlebell': 'goblet-squat',
  'backward sled drag + push': 'sled-drag-push',
  'correre': 'zone2-run',
  'camminata': 'walk-warmup',
  'bicicletta ad aria': 'bike-recovery',
  'plank laterale': 'side-plank',
  'piegamenti declinato': 'pushup-decline',
  '90/90 breathing': 'breathing-9090',
  'dead bug': 'dead-bug',
  'ponte glutei': 'glute-bridge',
  'kneeling hip flexor stretch': 'hipflexor-stretch',
  'single leg balance': 'single-leg-balance',
  'upper warm-up': 'upper-warmup',
  'external rotation': 'external-rotation'
};

function num(v) {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * Importa un export HEVY. NON è distruttivo: aggiunge righe marcate
 * source:'hevy'. Reimportare lo stesso file non duplica, perché gli id sono
 * derivati in modo deterministico dal contenuto della riga.
 */
export async function importHevyCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) throw new Error('Il CSV è vuoto o non leggibile.');
  const needed = ['title', 'start_time', 'exercise_title'];
  const missing = needed.filter(c => !(c in rows[0]));
  if (missing.length) throw new Error('Non sembra un export HEVY: mancano le colonne ' + missing.join(', ') + '.');

  const sessions = new Map();
  const sets = [];
  const occurrence = new Map();       // quante volte un esercizio compare in una sessione
  let skipped = 0, warmups = 0;
  const unmapped = new Set();

  // Hash stabile del nome completo: troncare a 24 caratteri farebbe collidere
  // "Calf Raise ... (manubrio)" e "Calf Raise ... (macchina)", e i set dell'uno
  // sovrascriverebbero silenziosamente quelli dell'altro.
  const hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  };

  for (const r of rows) {
    const d = parseHevyDate(r.start_time);
    if (!d) { skipped++; continue; }
    const sessionKey = 'hevy_' + d.ts + '_' + (r.title || '').slice(0, 24).replace(/\W+/g, '');
    if (!sessions.has(sessionKey)) {
      const end = parseHevyDate(r.end_time);
      sessions.set(sessionKey, {
        id: sessionKey, slotId: null, slotTitle: r.title || 'Sessione HEVY',
        date: d.iso, startedAt: new Date(d.ts).toISOString(),
        endedAt: end ? new Date(end.ts).toISOString() : null,
        status: 'completed', readiness: null, flags: [], source: 'hevy',
        note: r.description || ''
      });
    }
    const rawName = (r.exercise_title || '').trim();
    const mapped = HEVY_MAP[rawName.toLowerCase()] || null;
    if (!mapped && rawName) unmapped.add(rawName);
    const setIndex = num(r.set_index) ?? 0;
    // HEVY può ripetere lo stesso esercizio in una sessione (secondo giro,
    // superserie) e in quel caso set_index riparte da 0. Contiamo le
    // occorrenze, altrimenti il secondo blocco cancellerebbe il primo.
    const occKey = `${sessionKey}|${rawName}`;
    if (setIndex === 0) occurrence.set(occKey, (occurrence.get(occKey) || 0) + 1);
    const occ = occurrence.get(occKey) || 1;

    const setType = (r.set_type || 'normal').toLowerCase();
    const isWarmup = setType === 'warmup';
    if (isWarmup) warmups++;

    sets.push({
      id: `${sessionKey}__${hash(rawName)}__${occ}__${setIndex}`,
      sessionId: sessionKey,
      exerciseId: mapped || ('hevy:' + rawName.toLowerCase()),
      exerciseName: rawName,
      date: d.iso, createdAt: new Date(d.ts).toISOString(), setIndex, side: null,
      weightKg: num(r.weight_kg), reps: num(r.reps),
      seconds: num(r.duration_seconds),
      meters: r.distance_km ? Math.round(num(r.distance_km) * 1000) : null,
      rir: null,          // HEVY registra RPE, non RIR: scale diverse, non convertiamo
      done: true, source: 'hevy', setType,
      // I riscaldamenti non sono dose di allenamento: contarli gonfierebbe il
      // volume settimanale del polpaccio e falserebbe la decisione principale
      // che l'app deve aiutare a prendere.
      warmup: isWarmup,
      note: r.exercise_notes || ''
    });
  }

  await db.putMany(db.STORES.sessions, Array.from(sessions.values()));
  await db.putMany(db.STORES.sets, sets);

  return {
    sessions: sessions.size, sets: sets.length, skipped, warmups,
    mapped: sets.filter(s => !s.exerciseId.startsWith('hevy:')).length,
    unmapped: Array.from(unmapped).sort()
  };
}

/* --- download nel browser -------------------------------------------------- */

export function downloadFile({ filename, mime, content }) {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
}
