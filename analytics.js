/* =============================================================================
   DISCOBOLO — analytics.js
   Solo numeri che possono cambiare una decisione.
   Nessun punteggio composito inventato: se un valore compare, deriva da dati
   che hai registrato tu e la formula è scritta qui sotto.
   ========================================================================== */

import { EXERCISES, TEST_BATTERY } from './program.js';
import { exposuresFor, bestOfExposure } from './training-engine.js';
import { resolveExercise, addedByFocus } from './customization.js';

const DAY = 86400000;

export function daysBetween(isoA, isoB) {
  return Math.round((new Date(isoB + 'T00:00:00') - new Date(isoA + 'T00:00:00')) / DAY);
}
export function daysAgo(iso, now = new Date()) {
  if (!iso) return null;
  return Math.floor((now - new Date(iso + 'T00:00:00')) / DAY);
}

/* --- volume diretto -------------------------------------------------------- */

/**
 * Serie DIRETTE per settimana su un focus, negli ultimi `days` giorni.
 * "Diretta" = l'esercizio ha quel focus come obiettivo primario. Il lavoro
 * indiretto (corsa per il polpaccio, stacchi per la presa) non viene contato:
 * è esposizione, non dose ipertrofica, e confonderle è il modo più comune
 * per credere di allenare qualcosa che non si sta allenando.
 * Per gli unilaterali una serie per lato conta come una serie.
 */
export function weeklyDirectSets(sets, focus, days = 28, now = new Date()) {
  const cutoff = new Date(now.getTime() - days * DAY).toISOString().slice(0, 10);
  const counted = new Set();
  let n = 0;
  for (const s of sets) {
    if (s.done === false || s.warmup) continue;
    if (!s.date || s.date < cutoff) continue;
    const ex = EXERCISES[s.exerciseId];
    if (!ex || ex.focus !== focus) continue;
    const key = `${s.sessionId}|${s.exerciseId}|${s.setIndex}`;
    if (counted.has(key)) continue;
    counted.add(key); n++;
  }
  return { total: n, perWeek: Math.round((n / days) * 7 * 10) / 10, days };
}

/** Numero di sessioni distinte in cui compare un focus, negli ultimi `days`. */
export function exposureCount(sets, focus, days = 28, now = new Date()) {
  const cutoff = new Date(now.getTime() - days * DAY).toISOString().slice(0, 10);
  const s2 = new Set();
  for (const s of sets) {
    if (s.done === false || s.warmup || !s.date || s.date < cutoff) continue;
    const ex = EXERCISES[s.exerciseId];
    if (ex && ex.focus === focus) s2.add(s.sessionId);
  }
  return s2.size;
}

/* --- serie storiche di un esercizio ---------------------------------------- */

/**
 * Restituisce, per ogni esposizione, un valore confrontabile nel tempo.
 * Per gli esercizi a carico usiamo il carico dell'esposizione e la metrica
 * principale separatamente: NON li fondiamo in un "volume load" totale, che
 * per gli isometrici e i carry non significa nulla.
 */
export function seriesFor(sets, exerciseId) {
  const ex = EXERCISES[exerciseId];
  if (!ex) return [];
  const exps = exposuresFor(sets, exerciseId).slice().reverse(); // dal più vecchio
  return exps.map(e => {
    const b = bestOfExposure(e, ex);
    return {
      date: e.date,
      weightKg: b && b.weightKg != null ? Number(b.weightKg) : null,
      reps: b && b.reps != null ? Number(b.reps) : null,
      seconds: b && b.seconds != null ? Number(b.seconds) : null,
      meters: b && b.meters != null ? Number(b.meters) : null,
      setCount: e.sets.length
    };
  });
}

/** Metrica principale di un esercizio, quella che mostriamo nei riepiloghi. */
export function primaryMetric(exercise) {
  if (exercise.metrics.includes('reps')) return 'reps';
  if (exercise.metrics.includes('seconds')) return 'seconds';
  if (exercise.metrics.includes('meters')) return 'meters';
  return 'weightKg';
}

/** Testo compatto di una prestazione. */
export function formatPerf(p, exercise) {
  if (!p) return '—';
  const bits = [];
  if (p.weightKg != null && p.weightKg > 0) bits.push(`${trimNum(p.weightKg)} kg`);
  if (p.reps != null) bits.push(`${p.reps} rip`);
  if (p.seconds != null) bits.push(formatSeconds(p.seconds));
  if (p.meters != null) bits.push(`${p.meters} m`);
  return bits.length ? bits.join(' × ') : '—';
}

export function trimNum(n) {
  if (n == null) return '';
  return String(Math.round(Number(n) * 100) / 100);
}
export function formatSeconds(s) {
  s = Math.round(Number(s) || 0);
  if (s < 90) return s + 's';
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `${m}′${String(r).padStart(2, '0')}″` : `${m}′`;
}

/* --- passi di progressione -------------------------------------------------
   PERCHE' NON USIAMO UN PUNTEGGIO COMPOSITO ARBITRARIO

   Confrontare due prestazioni richiede un numero solo. La tentazione e'
   sommare carico e ripetizioni con un peso inventato (es. kg x 100 + reps):
   e' esattamente il tipo di falsa precisione che questo progetto rifiuta, e in
   pratica non funziona — con quella formula una progressione da 5 kg x 8 a
   5 kg x 12 varia dello 0,4% e viene letta come "stabile", cioe' il motore
   fa progredire il polpaccio e l'app dice che e' fermo.

   Qui usiamo invece una quantita' che il programma definisce gia' da solo:
   il numero di PASSI DI PROGRESSIONE completati rispetto al punto di partenza.
   Un passo = un incremento che il motore avrebbe proposto.

     passi = passiDiCarico x ampiezzaForbice + (metrica - minimoForbice)

   dove passiDiCarico = (carico - caricoIniziale) / incrementoDiCarico.

   Non e' un indice inventato: e' la stessa scala su cui il motore decide.
   Salire da 8 a 12 ripetizioni vale 4 passi; passare a +2,5 kg e tornare a 8
   ne vale altrettanti. Le due cose diventano finalmente confrontabili.
   -------------------------------------------------------------------------- */

/**
 * Passi di progressione completati da una prestazione, rispetto al punto di
 * partenza dichiarato nel programma. Puo' essere negativo dopo uno scarico.
 */
export function progressSteps(exercise, perf) {
  if (!exercise || !perf) return null;
  const pr = exercise.prescription || {};
  const prog = exercise.progression || {};
  const key = primaryMetric(exercise);
  const value = Number(perf[key]);
  if (!Number.isFinite(value)) return null;

  const range = pr.repRange || pr.timeRange || pr.distRange || null;
  const lo = range ? range[0] : 0;
  const span = range ? Math.max(1, range[1] - range[0]) : 1;

  const startW = (exercise.start && Number(exercise.start.weightKg)) || 0;
  const step = Number(prog.loadStep) || 0;
  const w = Number(perf.weightKg);
  const loadSteps = (step > 0 && Number.isFinite(w)) ? (w - startW) / step : 0;

  return Math.round((loadSteps * span + (value - lo)) * 100) / 100;
}

/** Serie di passi di progressione, pronta per trend() e sparkline. */
export function stepSeries(exercise, series) {
  return series.map(p => progressSteps(exercise, p)).filter(x => x != null);
}

/* --- tendenza -------------------------------------------------------------- */

/**
 * Tendenza su una serie di PASSI DI PROGRESSIONE: confronta la media degli
 * ultimi `k` punti con quella dei `k` precedenti.
 *
 * La soglia e' ASSOLUTA, non percentuale: mezzo passo. Una soglia percentuale
 * sarebbe insensata su una scala che parte da zero (una divisione per zero al
 * primo confronto) e nasconderebbe i progressi reali quando i numeri sono
 * grandi. Mezzo passo significa: meno di mezza ripetizione, o meno di mezzo
 * incremento di carico, e' rumore.
 *
 * Servono almeno 3 punti: con meno dati non dichiariamo tendenze.
 */
export function trend(values, k = 3, epsilon = 0.5) {
  const v = values.filter(x => x != null && isFinite(x));
  if (v.length < 3) return { direction: 'unknown', delta: null, label: 'dati insufficienti' };
  const kk = Math.max(1, Math.min(k, Math.floor(v.length / 2)));
  const recent = v.slice(-kk), prev = v.slice(-2 * kk, -kk);
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const delta = avg(recent) - avg(prev);
  const dir = Math.abs(delta) < epsilon ? 'flat' : (delta > 0 ? 'up' : 'down');
  return {
    direction: dir,
    delta: Math.round(delta * 100) / 100,
    label: dir === 'up' ? 'in crescita' : dir === 'down' ? 'in calo' : 'stabile'
  };
}

export const ARROW = { up: '↑', down: '↓', flat: '→', unknown: '·' };

/* --- sparkline ------------------------------------------------------------- */

/** Path SVG normalizzato in una viewBox 100x30. Nessuna libreria. */
export function sparklinePath(values, w = 100, h = 30, pad = 3) {
  const v = values.filter(x => x != null && isFinite(x));
  if (v.length < 2) return null;
  const min = Math.min(...v), max = Math.max(...v);
  const span = (max - min) || 1;
  const step = (w - pad * 2) / (v.length - 1);
  return v.map((y, i) => {
    const x = pad + i * step;
    const yy = h - pad - ((y - min) / span) * (h - pad * 2);
    return `${i ? 'L' : 'M'}${x.toFixed(1)},${yy.toFixed(1)}`;
  }).join(' ');
}

/* --- batteria di test N=1 --------------------------------------------------
   I test erano registrati ma non venivano mai riletti: senza confronto fra
   baseline e retest il ciclo N=1 non si chiude e i numeri non servono a
   niente. Qui li rimettiamo in circolo.
   -------------------------------------------------------------------------- */

/**
 * Storia di un test, lato per lato: baseline (primo valore registrato),
 * ultimo valore, differenza. Nessuna interpolazione, nessuna stima.
 */
export function testHistory(tests, testId, side = null) {
  const rows = tests
    .filter(t => t.testId === testId && (t.side || null) === (side || null))
    .filter(t => Number.isFinite(Number(t.value)))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!rows.length) return null;
  const first = rows[0], last = rows[rows.length - 1];
  const delta = Number(last.value) - Number(first.value);
  return {
    testId, side,
    unit: last.unit || first.unit || '',
    baseline: Number(first.value), baselineDate: first.date,
    latest: Number(last.value), latestDate: last.date,
    delta: Math.round(delta * 100) / 100,
    count: rows.length,
    series: rows.map(r => Number(r.value)),
    // Con un solo valore non c'e' confronto: e' la baseline, e basta.
    direction: rows.length < 2 ? 'unknown' : (delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat')
  };
}

/** Tutti i test di un focus ('calf' | 'grip'), gia' divisi per lato. */
export function testsForFocus(tests, battery, focus) {
  const out = [];
  for (const t of battery.filter(b => b.focus === focus)) {
    for (const side of (t.sided ? ['L', 'R'] : [null])) {
      const h = testHistory(tests, t.id, side);
      if (h) out.push({ ...h, name: t.name, sideLabel: side === 'L' ? 'SX' : side === 'R' ? 'DX' : null });
    }
  }
  return out;
}

/* --- riepilogo POLPACCI ---------------------------------------------------- */

export function calfSummary(sets, measurements, tests = [], now = new Date(), custom = null) {
  // se hai sostituito un esercizio, la riga segue il sostituto; se lo hai
  // tolto, la riga resta vuota perche' quel lavoro non lo fai piu'.
  const via = (id) => { const r = resolveExercise(id, custom); return r.id ? seriesFor(sets, r.id) : []; };
  const exOf = (id) => { const r = resolveExercise(id, custom); return r.id ? EXERCISES[r.id] : EXERCISES[id]; };

  const heavy = via('calf-standing-deficit');
  const soleus = via('calf-seated-barbell');
  const metabolic = via('calf-metabolic');
  const tendon = via('achilles-iso');
  const tib = via('tibialis-raise');
  // il polpaccio che hai aggiunto tu conta come lavoro pesante, non sparisce
  for (const id of addedByFocus(custom, 'calf')) heavy.push(...seriesFor(sets, id));
  heavy.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const vol = weeklyDirectSets(sets, 'calf', 28, now);
  const exp = exposureCount(sets, 'calf', 28, now);

  const meas = measurements.filter(m => m.calfL != null || m.calfR != null)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastMeas = meas[meas.length - 1] || null;
  const asym = lastMeas && lastMeas.calfL != null && lastMeas.calfR != null
    ? Math.round((lastMeas.calfR - lastMeas.calfL) * 10) / 10 : null;

  const allDates = [heavy, soleus, metabolic].flat().map(p => p.date).sort();
  return {
    tests: testsForFocus(tests, TEST_BATTERY, 'calf'),
    lastExposure: allDates.length ? allDates[allDates.length - 1] : null,
    weeklySets: vol.perWeek, exposures28: exp,
    target: { min: 6, good: 9, max: 12 },     // vedi SCIENTIFIC_BASIS: rese decrescenti oltre ~9-12
    heavy, soleus, metabolic, tendon, tibialis: tib,
    heavyExercise: exOf('calf-standing-deficit'),
    performanceTrend: trend(stepSeries(exOf('calf-standing-deficit'), heavy)),
    circumference: {
      series: meas.map(m => ({ date: m.date, L: m.calfL, R: m.calfR })),
      last: lastMeas ? { date: lastMeas.date, L: lastMeas.calfL, R: lastMeas.calfR } : null,
      asymmetryCm: asym,
      trendL: trend(meas.map(m => m.calfL)), trendR: trend(meas.map(m => m.calfR))
    }
  };
}

/* --- riepilogo PRESA ------------------------------------------------------- */

/**
 * La presa non è una qualità sola: mostriamo le quattro che alleniamo,
 * ognuna con la sua metrica reale. Nessun punteggio unico, nessun radar.
 */
export function gripSummary(sets, measurements, tests = [], now = new Date(), custom = null) {
  const extra = addedByFocus(custom, 'grip').map(id => ({
    key: 'agg-' + id, label: EXERCISES[id].short, exerciseId: id,
    metric: EXERCISES[id].metrics[0], aggiunto: true
  }));
  const qualities = [
    { key: 'sostegno-sbarra', label: 'Sostegno (sbarra)', exerciseId: 'hang-weighted', metric: 'seconds' },
    { key: 'sostegno-carico', label: 'Sostegno (carico pesante)', exerciseId: 'farmer-heavy', metric: 'meters' },
    { key: 'pinch', label: 'Pinch (pollice)', exerciseId: 'plate-pinch', metric: 'seconds' },
    { key: 'polso', label: 'Polso e pronazione', exerciseId: 'armwrestling-work', metric: 'reps' },
    { key: 'resistenza', label: 'Resistenza di presa', exerciseId: 'farmer-long', metric: 'meters' }
  ].map(q => {
    // segue la sostituzione; se l'hai tolto del tutto, la qualita' sparisce
    const r = resolveExercise(q.exerciseId, custom);
    if (!r.id) return null;
    return { ...q, exerciseId: r.id, sostituito: r.status === 'sostituito' };
  }).filter(Boolean).concat(extra).map(q => {
    const s = seriesFor(sets, q.exerciseId);
    const ex = EXERCISES[q.exerciseId];
    return {
      ...q, exercise: ex, series: s, steps: stepSeries(ex, s),
      label: (q.sostituito || q.aggiunto) ? ex.short : q.label,
      last: s.length ? s[s.length - 1] : null,
      lastText: s.length ? formatPerf(s[s.length - 1], ex) : '—',
      daysSince: s.length ? daysAgo(s[s.length - 1].date, now) : null,
      trend: trend(stepSeries(ex, s))
    };
  });

  const meas = measurements.filter(m => m.forearmL != null || m.forearmR != null)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastMeas = meas[meas.length - 1] || null;

  return {
    qualities,
    tests: testsForFocus(tests, TEST_BATTERY, 'grip'),
    weeklySets: weeklyDirectSets(sets, 'grip', 28, now).perWeek,
    exposures28: exposureCount(sets, 'grip', 28, now),
    coldQualities: qualities.filter(q => q.daysSince == null || q.daysSince > 21).map(q => q.label),
    circumference: {
      series: meas.map(m => ({ date: m.date, L: m.forearmL, R: m.forearmR })),
      last: lastMeas ? { date: lastMeas.date, L: lastMeas.forearmL, R: lastMeas.forearmR } : null,
      asymmetryCm: lastMeas && lastMeas.forearmL != null && lastMeas.forearmR != null
        ? Math.round((lastMeas.forearmR - lastMeas.forearmL) * 10) / 10 : null
    }
  };
}

/* --- riepilogo generale ---------------------------------------------------- */

export function consistency(sessions, days = 28, now = new Date()) {
  const cutoff = new Date(now.getTime() - days * DAY).toISOString().slice(0, 10);
  const done = sessions.filter(s => s.status === 'completed' && s.date >= cutoff);
  const dates = done.map(s => s.date).sort();
  const last = dates.length ? dates[dates.length - 1] : null;
  return {
    count: done.length,
    perWeek: Math.round((done.length / days) * 7 * 10) / 10,
    lastSessionDate: last,
    daysSinceLast: last ? daysAgo(last, now) : null
  };
}

/** Righe pronte per la vista Discobolo: capacità reali, non estetica. */
export function capabilities(sets) {
  const rows = [
    { label: 'Spinta', exerciseId: 'dip-weighted' },
    { label: 'Tirata', exerciseId: 'chinup-weighted' },
    { label: 'Catena posteriore', exerciseId: 'rdl-barbell' },
    { label: 'Monopodalico', exerciseId: 'split-squat' },
    { label: 'Polpaccio', exerciseId: 'calf-standing-deficit' },
    { label: 'Presa di sostegno', exerciseId: 'hang-weighted' },
    { label: 'Presa a pizzico', exerciseId: 'plate-pinch' },
    { label: 'Aerobico', exerciseId: 'zone2-run' }
  ];
  return rows.map(r => {
    const ex = EXERCISES[r.exerciseId];
    const s = seriesFor(sets, r.exerciseId);
    return {
      ...r, exercise: ex,
      last: s.length ? s[s.length - 1] : null,
      text: s.length ? formatPerf(s[s.length - 1], ex) : 'da registrare',
      trend: trend(stepSeries(ex, s)),
      steps: stepSeries(ex, s),
      points: s.length
    };
  });
}
