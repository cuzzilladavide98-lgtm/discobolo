/* =============================================================================
   DISCOBOLO — training-engine.js
   Motore deterministico. Nessuna dipendenza dal DOM, nessuna I/O: riceve dati,
   restituisce prescrizioni. Questo lo rende testabile in Node senza browser.

   Responsabilita':
   - sapere dove siamo nella rotazione;
   - leggere l'ultima prestazione di ogni esercizio;
   - proporre un target;
   - applicare le regole di progressione;
   - applicare i guardrail (fastidi segnalati, recupero scarso, stallo);
   - decidere quando è ora di un retest.
   ========================================================================== */

import {
  EXERCISES, ROTATION, TEST_BATTERY, TEST_INTERVAL_SESSIONS, TEST_INTERVAL_DAYS
} from './program.js';
import { effectiveExercise, effectiveBlocks, isCustomized } from './customization.js';

/* --- arrotondamenti -------------------------------------------------------- */

export function roundTo(value, step) {
  if (!isFinite(value)) return value;
  return Math.round(value / step) * step;
}

/** Incremento minimo realmente caricabile in casa per quell'attrezzo. */
export function loadGranularity(exercise) {
  const barbell = ['rdl-barbell', 'calf-seated-barbell'].includes(exercise && exercise.id);
  return barbell ? 1 : 0.5;
}

/** Arrotonda un carico a un incremento realmente caricabile in casa. */
export function roundLoad(kg, exercise) {
  if (kg == null) return kg;
  return Math.max(0, roundTo(kg, loadGranularity(exercise)));
}

/** Come roundLoad, ma non supera mai il valore dato (usato per i tetti). */
export function roundLoadDown(kg, exercise) {
  if (kg == null) return kg;
  const step = loadGranularity(exercise);
  return Math.max(0, Math.floor((kg + 1e-9) / step) * step);
}

/* --- lettura della storia -------------------------------------------------- */

/**
 * Raggruppa i set in "esposizioni": tutti i set di un esercizio nella stessa
 * sessione. Restituisce le esposizioni più recenti per prime.
 * sets: array di record { id, sessionId, exerciseId, date, side, weightKg, reps,
 *                         seconds, meters, rir, done }
 */
export function exposuresFor(sets, exerciseId) {
  const bySession = new Map();
  let seq = 0;
  for (const s of sets) {
    if (s.exerciseId !== exerciseId) continue;
    if (s.done === false) continue;
    if (s.warmup) continue;        // i riscaldamenti non guidano la progressione
    if (!bySession.has(s.sessionId)) {
      bySession.set(s.sessionId, {
        sessionId: s.sessionId, date: s.date, sets: [],
        order: 0, held: false, seq: seq++
      });
    }
    const e = bySession.get(s.sessionId);
    e.sets.push(s);
    // Ordinamento fine: la sola data non basta, perché due sessioni possono
    // cadere nello stesso giorno (mattina e sera, o una sessione rifatta) e in
    // quel caso il motore leggerebbe come "ultima" quella sbagliata.
    const ts = s.createdAt ? Date.parse(s.createdAt) : NaN;
    if (Number.isFinite(ts) && ts > e.order) e.order = ts;
    if (s.held) e.held = true;
  }
  return Array.from(bySession.values()).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.order !== b.order) return b.order - a.order;
    return b.seq - a.seq;                       // ultima inserita = più recente
  });
}

/**
 * Estrae la "prestazione di riferimento" di un'esposizione.
 * Per gli esercizi unilaterali usiamo il LATO PIU' DEBOLE: la progressione
 * segue il lato che fatica, così l'asimmetria si chiude invece di allargarsi.
 */
export function bestOfExposure(exposure, exercise) {
  if (!exposure || !exposure.sets.length) return null;
  const key = exercise.metrics.includes('reps') ? 'reps'
    : exercise.metrics.includes('seconds') ? 'seconds'
      : exercise.metrics.includes('meters') ? 'meters' : 'reps';

  const score = s => (Number(s.weightKg) || 0) * 1000 + (Number(s[key]) || 0);

  if (exercise.unilateral) {
    const sides = { L: [], R: [], null: [] };
    for (const s of exposure.sets) (sides[s.side] || sides.null).push(s);
    const pick = arr => arr.length ? arr.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
    const l = pick(sides.L), r = pick(sides.R), n = pick(sides.null);
    const candidates = [l, r, n].filter(Boolean);
    if (!candidates.length) return null;
    // lato più debole = punteggio minore
    return candidates.reduce((a, b) => (score(b) < score(a) ? b : a));
  }
  return exposure.sets.reduce((a, b) => (score(b) > score(a) ? b : a));
}

/* --- guardrail ------------------------------------------------------------- */

/**
 * Decide il modificatore per un esercizio dato lo stato di oggi.
 * flagsNow      array di id regione segnalati adesso
 * flagsPrev     array di id regione segnalati nella sessione precedente
 * readiness     'pronto' | 'medio' | 'scarico'
 */
export function guardrailFor(exercise, flagsNow = [], flagsPrev = [], readiness = 'medio') {
  const regions = exercise.regions || [];
  const hitNow = regions.filter(r => flagsNow.includes(r));
  const hitPrev = regions.filter(r => flagsPrev.includes(r));
  const repeated = hitNow.filter(r => hitPrev.includes(r));

  if (repeated.length) {
    return {
      level: 'scarico', loadFactor: 0.8, allowProgress: false, useAlt: !!exercise.alt,
      reason: `${labelRegions(repeated)} segnalato due volte di seguito: scarico e variante più gentile.`
    };
  }
  if (hitNow.length) {
    return {
      level: 'cautela', loadFactor: 0.9, allowProgress: false, useAlt: false,
      reason: `${labelRegions(hitNow)} segnalato: stesso carico meno il 10%, niente progressione.`
    };
  }
  if (readiness === 'scarico') {
    return {
      level: 'mantenimento', loadFactor: 1, allowProgress: false, useAlt: false,
      reason: 'Recupero scarso: ripeti l\'ultima prestazione, non aggiungere.'
    };
  }
  return { level: 'ok', loadFactor: 1, allowProgress: true, useAlt: false, reason: null };
}

function labelRegions(ids) {
  const map = { achille: 'Achille', polpaccio: 'Polpaccio', gomito: 'Gomito', polso: 'Polso',
    dita: 'Dita', ginocchio: 'Ginocchio', schiena: 'Schiena', spalla: 'Spalla' };
  return ids.map(i => map[i] || i).join(' e ');
}

/* --- rilevamento stallo ---------------------------------------------------- */

/**
 * Conta quante esposizioni consecutive (dalla più recente) NON hanno migliorato
 * rispetto alla precedente. Serve a distinguere "sta salendo" da "è fermo".
 */
export function stallCount(exposures, exercise) {
  if (exposures.length < 2) return 0;
  const key = exercise.metrics.includes('reps') ? 'reps'
    : exercise.metrics.includes('seconds') ? 'seconds'
      : exercise.metrics.includes('meters') ? 'meters' : 'reps';
  const val = e => {
    const b = bestOfExposure(e, exercise);
    if (!b) return -Infinity;
    return (Number(b.weightKg) || 0) * 1000 + (Number(b[key]) || 0);
  };
  // Le esposizioni bloccate da un guardrail (fastidio segnalato, giornata
  // scarica) NON sono stalli: il carico non è salito perché glielo abbiamo
  // impedito noi. Contarle porterebbe a scaricare chi si è solo riguardato.
  const free = exposures.filter(e => !e.held);
  if (free.length < 2) return 0;
  let count = 0;
  for (let i = 0; i < free.length - 1; i++) {
    if (val(free[i]) > val(free[i + 1])) break;
    count++;
  }
  return count;
}

/* --- calcolo del target ---------------------------------------------------- */

/**
 * Cuore del motore. Restituisce l'oggetto prescrizione mostrato in sessione.
 */
export function computeTarget(exercise, exposures, opts = {}) {
  const { flagsNow = [], flagsPrev = [], readiness = 'medio' } = opts;
  const p = exercise.prescription;
  const prog = exercise.progression || { type: 'fixed' };
  const guard = guardrailFor(exercise, flagsNow, flagsPrev, readiness);

  const last = exposures.length ? bestOfExposure(exposures[0], exercise) : null;
  const stalls = stallCount(exposures, exercise);

  /* RIR dell'ultima esposizione, quando l'utente lo ha registrato.
     Serve a distinguere due casi che i soli numeri non distinguono:
     - target mancato ma serbatoio vuoto  → si consolida, non si insiste;
     - target raggiunto col serbatoio pieno → l'incremento era troppo timido. */
  const lastRir = (exposures.length && exposures[0].sets.length)
    ? exposures[0].sets.map(x => x.rir).find(r => r != null)
    : null;

  let sets = p.sets || 1;
  let target = {};
  let mode = 'progress';
  let reason = '';

  /* --- nessuna storia: si parte dai valori di riferimento ---------------- */
  if (!last) {
    target = { ...exercise.start };
    mode = 'baseline';
    reason = 'Prima esposizione: questo è il punto di partenza, non un massimale.';
  } else {
    const lw = Number(last.weightKg) || 0;
    const lr = Number(last.reps) || 0;
    const ls = Number(last.seconds) || 0;
    const lm = Number(last.meters) || 0;

    switch (prog.type) {
      case 'double': {
        const [lo, hi] = p.repRange;
        if (stalls >= 3) {
          target = { weightKg: roundLoad(lw * 0.9, exercise), reps: lo };
          mode = 'deload';
          reason = 'Tre esposizioni ferme: si scarica del 10% e si ricostruisce. Non è un passo indietro, è una rincorsa.';
        } else if (lr >= hi) {
          target = { weightKg: roundLoad(lw + prog.loadStep, exercise), reps: lo };
          mode = 'progress';
          reason = `Tetto di ${hi} ripetizioni raggiunto: +${prog.loadStep} kg e si riparte da ${lo}.`;
        } else {
          target = { weightKg: roundLoad(lw, exercise), reps: Math.min(lr + 1, hi) };
          mode = 'progress';
          reason = `Stesso carico, una ripetizione in più (${lr} → ${target.reps}).`;
        }
        break;
      }
      case 'reps': {
        const [lo, hi] = p.repRange;
        if (lr >= hi) {
          target = { reps: hi };
          mode = 'variant';
          reason = `Sei al tetto (${hi}): mantieni e passa alla variante più dura indicata nelle note.`;
        } else {
          target = { reps: Math.min(lr + (prog.repStep || 1), hi) };
          mode = 'progress';
          reason = `Obiettivo: ${target.reps} ripetizioni (ultima volta ${lr}).`;
        }
        if (last.weightKg) target.weightKg = lw;
        break;
      }
      case 'time': {
        const [lo, hi] = p.timeRange;
        if (ls >= hi && prog.loadStep != null) {
          target = { weightKg: roundLoad(lw + prog.loadStep, exercise), seconds: lo };
          mode = 'progress';
          reason = `Tetto di ${hi}s raggiunto: +${prog.loadStep} kg e si riparte da ${lo}s.`;
        } else if (ls >= hi) {
          target = { seconds: hi, weightKg: lw || undefined };
          mode = 'hold';
          reason = `Sei al tetto di ${hi}s: consolidalo.`;
        } else {
          target = { seconds: Math.min(ls + (prog.timeStep || 5), hi) };
          if (lw) target.weightKg = lw;
          mode = 'progress';
          reason = `Obiettivo: ${target.seconds}s (ultima volta ${ls}s).`;
        }
        break;
      }
      case 'distance': {
        const [lo, hi] = p.distRange;
        if (lm >= hi) {
          target = { weightKg: roundLoad(lw + prog.loadStep, exercise), meters: lo };
          mode = 'progress';
          reason = `Tetto di ${hi} m raggiunto: +${prog.loadStep} kg e si riparte da ${lo} m.`;
        } else {
          target = { weightKg: roundLoad(lw, exercise), meters: Math.min(lm + (prog.distStep || 10), hi) };
          mode = 'progress';
          reason = `Obiettivo: ${target.meters} m a ${target.weightKg} kg (ultima volta ${lm} m).`;
        }
        break;
      }
      case 'load': {
        // isometrie per il tendine: la durata resta fissa, sale solo il carico
        const dur = (p.reps || 4) * (p.holdSeconds || 3);
        const completed = exposures[0].sets.length >= sets;
        if (completed && stalls < 2) {
          target = { weightKg: roundLoad(lw + prog.loadStep, exercise), seconds: dur };
          mode = 'progress';
          reason = `Tenute complete l'ultima volta: +${prog.loadStep} kg, stessa durata.`;
        } else {
          target = { weightKg: roundLoad(lw, exercise), seconds: dur };
          mode = 'hold';
          reason = 'Consolida il carico attuale prima di salire: il tendine va più piano del muscolo.';
        }
        break;
      }
      default: {
        target = { ...exercise.start };
        if (last.seconds) target.seconds = ls;
        if (last.reps) target.reps = lr;
        mode = 'fixed';
        reason = 'Qualità di esecuzione, non numeri. Ripeti bene.';
      }
    }
  }

  /* --- correzione in base al RIR dichiarato ------------------------------ */
  if (last && lastRir != null && mode === 'progress' && exercise.prescription.rir) {
    const [rirMin, rirMax] = exercise.prescription.rir;
    const key = exercise.metrics.includes('reps') ? 'reps'
      : exercise.metrics.includes('seconds') ? 'seconds'
        : exercise.metrics.includes('meters') ? 'meters' : null;

    /* "Bersaglio centrato" si valuta sul bersaglio che era stato PROPOSTO
       allora, salvato insieme alla serie. Confrontarlo con quello di oggi
       sarebbe circolare. Per lo storico importato, che non ha un bersaglio
       salvato, si ripiega sul fatto che la prestazione sia migliorata. */
    const bersaglio = last.target && key ? Number(last.target[key]) : null;
    const raggiunto = Number.isFinite(bersaglio)
      ? Number(last[key]) >= bersaglio
      : stalls === 0;

    if (lastRir <= rirMin - 1 && !raggiunto) {
      // era gia' al limite e non ha centrato il bersaglio: consolidare
      target = { ...target };
      if (last.weightKg != null) target.weightKg = roundLoad(Number(last.weightKg), exercise);
      if (key && last[key] != null) target[key] = Number(last[key]);
      mode = 'hold';
      reason = 'L\'ultima volta eri al limite senza centrare il bersaglio: si ripete, non si aggiunge.';
    } else if (lastRir >= rirMax + 1 && raggiunto && target.reps != null) {
      // serbatoio ancora pieno a bersaglio centrato: un passo in piu'
      const [, hi] = p.repRange || [0, target.reps];
      target = { ...target, reps: Math.min(target.reps + 1, hi) };
      reason += ' Avevi ancora margine: una ripetizione in più.';
    }
  }

  /* --- on-ramp tessuti: i polpacci partono da quasi zero di storia diretta - */
  let onRamp = false;
  if (exercise.focus === 'calf' && exposures.length < 3 && exercise.progression.type !== 'fixed') {
    sets = Math.max(2, (p.sets || 3) - 1);
    onRamp = true;
  }

  /* --- tetto di sicurezza sull'incremento di carico ----------------------
     Protegge dai salti assurdi (dato inserito male, storia importata da un
     periodo diverso) senza mai bloccare l'incremento previsto dal programma:
     un loadStep è sempre concesso, oltre a quello si taglia al +15%.        */
  if (target.weightKg != null && last && last.weightKg > 0 && mode === 'progress') {
    const step = (prog.loadStep != null) ? prog.loadStep : 0;
    const cap = Math.max(last.weightKg * 1.15, last.weightKg + step);
    if (target.weightKg > cap) {
      target.weightKg = roundLoadDown(cap, exercise);
      reason += ' Incremento limitato per rispetto dei tessuti.';
    }
  }

  /* --- applicazione del guardrail ---------------------------------------- */
  let useAlt = false;
  if (guard.level !== 'ok') {
    if (!guard.allowProgress && last) {
      // si ripete l'ultima prestazione, eventualmente ridotta
      target = {};
      if (last.weightKg != null) target.weightKg = roundLoad((Number(last.weightKg) || 0) * guard.loadFactor, exercise);
      if (last.reps != null) target.reps = Number(last.reps) || undefined;
      if (last.seconds != null) target.seconds = Number(last.seconds) || undefined;
      if (last.meters != null) target.meters = Number(last.meters) || undefined;
    } else if (!guard.allowProgress && !last) {
      if (target.weightKg != null) target.weightKg = roundLoad(target.weightKg * guard.loadFactor, exercise);
    }
    mode = guard.level === 'scarico' ? 'deload' : guard.level === 'cautela' ? 'cautela' : 'hold';
    reason = guard.reason;
    useAlt = guard.useAlt;
    if (guard.level === 'scarico') sets = Math.max(1, sets - 1);
  }

  /* --- il bersaglio non esce mai dalla forbice prescritta -----------------
     Serve soprattutto quando la forbice l'hai cambiata tu: se porti la
     cyclette a 40 minuti, la prima seduta deve proporre 40 minuti, non i 15
     del punto di partenza scritto nel programma consigliato.
     Il tetto vale sempre; il pavimento solo alla prima esposizione, perche'
     altrimenti rialzerebbe un bersaglio abbassato di proposito da un
     guardrail o da uno scarico.                                            */
  const forbici = [['reps', p.repRange], ['seconds', p.timeRange], ['meters', p.distRange]];
  for (const [k, range] of forbici) {
    if (!range || target[k] == null) continue;
    // le isometrie a carico calcolano la durata dalle tenute: non e' una forbice
    if (k === 'seconds' && prog.type === 'load') continue;
    const [lo, hi] = range;
    if (target[k] > hi) target[k] = hi;
    if (!last && target[k] < lo) target[k] = lo;
  }

  // pulizia: niente chiavi undefined o NaN nel target
  for (const k of Object.keys(target)) {
    if (target[k] == null || Number.isNaN(target[k])) delete target[k];
  }

  return {
    exerciseId: exercise.id,
    sets,
    target,
    mode,
    reason,
    onRamp,
    useAlt,
    last: last ? {
      date: exposures[0].date,
      weightKg: last.weightKg != null ? Number(last.weightKg) : null,
      reps: last.reps != null ? Number(last.reps) : null,
      seconds: last.seconds != null ? Number(last.seconds) : null,
      meters: last.meters != null ? Number(last.meters) : null,
      side: last.side || null
    } : null,
    exposureCount: exposures.length,
    stalls
  };
}

/* --- costruzione della sessione -------------------------------------------- */

export function slotByIndex(index) {
  const i = ((index % ROTATION.length) + ROTATION.length) % ROTATION.length;
  return ROTATION[i];
}

export function slotById(id) {
  return ROTATION.find(s => s.id === id) || null;
}

/**
 * Costruisce la prescrizione completa della prossima sessione.
 * allSets: tutti i set memorizzati (di qualunque sessione, anche importati).
 */
export function buildSession(rotationIndex, allSets, opts = {}) {
  const slot = slotByIndex(rotationIndex);
  const { readiness = 'medio', flagsNow = [], flagsPrev = [], custom = null } = opts;

  // Il motore non legge mai il programma consigliato direttamente: legge il
  // programma EFFETTIVO, cioe' il consigliato piu' le tue modifiche. Senza
  // personalizzazioni i due coincidono, e non cambia niente.
  const blocks = custom ? effectiveBlocks(slot.id, custom) : slot.blocks;

  const items = blocks.map(block => {
    const ex = custom ? effectiveExercise(block.exerciseId, custom) : EXERCISES[block.exerciseId];
    if (!ex) return null;
    const exps = exposuresFor(allSets, ex.id);
    const plan = computeTarget(ex, exps, { readiness, flagsNow, flagsPrev });
    return {
      ...plan,
      exercise: ex,
      tag: block.tag || null,
      optional: !!block.optional,
      replacedFrom: block.replacedFrom || null,
      added: !!block.added,
      customized: !!ex.customized
    };
  }).filter(Boolean);

  // in giornata scarica si tolgono gli esercizi opzionali
  const kept = readiness === 'scarico' ? items.filter(i => !i.optional) : items;

  return {
    slot: { ...slot, blocks, customized: custom ? isCustomized(custom, slot.id) : false },
    rotationIndex: ((rotationIndex % ROTATION.length) + ROTATION.length) % ROTATION.length,
    readiness,
    flags: flagsNow,
    items: kept,
    estimatedMinutes: estimateMinutes(kept, slot)
  };
}

export function estimateMinutes(items, slot) {
  if (!items.length) return slot ? slot.minutes[0] : 0;
  let seconds = 180; // preparazione e transizioni
  for (const it of items) {
    const p = it.exercise.prescription;
    const t = it.target || {};
    // durata di una serie: si usa il target effettivo se esiste, altrimenti il
    // tetto della forbice prescritta (caso peggiore).
    const perRep = p.secondsPerRep || 4;                   // ~4 s a ripetizione controllata
    const work =
      t.seconds != null ? t.seconds
        : t.meters != null ? t.meters / 1.1                 // ~1,1 m/s con carico in mano
          : t.reps != null ? t.reps * perRep
            : p.timeRange ? p.timeRange[1]
              : p.distRange ? p.distRange[1] / 1.1
                : p.repRange ? p.repRange[1] * perRep
                  : (p.reps || 4) * ((p.holdSeconds || 3) * 2);
    const rest = (p.rest || 60);
    const sides = it.exercise.unilateral ? 2 : 1;
    seconds += it.sets * sides * work + it.sets * rest;
  }
  return Math.max(10, Math.round(seconds / 60));
}

/* --- avanzamento della rotazione ------------------------------------------- */

/**
 * La rotazione avanza se la sessione ha prodotto almeno un set registrato.
 * Nessun concetto di "giorno saltato": se passano tre giorni, la prossima
 * sessione resta comunque la successiva della sequenza.
 */
export function nextRotationIndex(currentIndex, setsRecorded) {
  if (!setsRecorded) return ((currentIndex % ROTATION.length) + ROTATION.length) % ROTATION.length;
  return (currentIndex + 1) % ROTATION.length;
}

/* --- retest ---------------------------------------------------------------- */

export function testStatus(sessions, tests, now = new Date()) {
  const completed = sessions.filter(s => s.status === 'completed');
  const testDates = tests.map(t => t.date).filter(Boolean).sort();
  const lastTestDate = testDates.length ? testDates[testDates.length - 1] : null;

  if (!lastTestDate) {
    return { due: true, isBaseline: true, sessionsSince: completed.length, daysSince: null,
      label: 'Baseline da registrare' };
  }
  const sessionsSince = completed.filter(s => s.date > lastTestDate).length;
  const daysSince = Math.floor((now - new Date(lastTestDate + 'T00:00:00')) / 86400000);
  const due = sessionsSince >= TEST_INTERVAL_SESSIONS || daysSince >= TEST_INTERVAL_DAYS;
  const remaining = Math.max(0, TEST_INTERVAL_SESSIONS - sessionsSince);
  return {
    due, isBaseline: false, sessionsSince, daysSince, lastTestDate,
    label: due ? 'Retest disponibile' : `Retest fra ${remaining} sessioni`
  };
}

export { TEST_BATTERY };
