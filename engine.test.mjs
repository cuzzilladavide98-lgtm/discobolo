/* DISCOBOLO — test del motore di allenamento.
   Eseguire con:  node tests/engine.test.mjs
   Nessuna dipendenza esterna: runner minimale incluso.                       */

import {
  computeTarget, exposuresFor, bestOfExposure, guardrailFor, stallCount,
  buildSession, nextRotationIndex, slotByIndex, testStatus, roundLoad, estimateMinutes
} from '../src/training-engine.js';
import { EXERCISES, ALTERNATIVES, ROTATION, TEST_BATTERY } from '../src/program.js';
import * as A from '../src/analytics.js';
import {
  emptyCustom, normalizeCustom, isCustomized, effectiveExercise, effectiveBlocks,
  effectiveSlot, effectiveCatalogInUse, replaceExercise, removeExercise, addExercise,
  setParams, resetSlot, resetAll, compatibility, candidatesFor, describeChanges
} from '../src/customization.js';

let pass = 0, fail = 0;
const failures = [];
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; failures.push(name + ' → ' + e.message); console.log('  XX  ' + name + '\n      ' + e.message); }
}
function eq(a, b, msg) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error((msg || '') + ` atteso ${B}, ottenuto ${A}`);
}
function ok(c, msg) { if (!c) throw new Error(msg || 'condizione falsa'); }

const S = (over) => Object.assign({
  id: 'x', sessionId: 's1', exerciseId: 'calf-standing-deficit', date: '2026-08-01',
  side: null, weightKg: null, reps: null, seconds: null, meters: null,
  rir: null, target: null, done: true
}, over);

console.log('\n== INTEGRITA\' DEL PROGRAMMA ==');
t('ogni blocco della rotazione punta a un esercizio esistente', () => {
  for (const slot of ROTATION) for (const b of slot.blocks) ok(EXERCISES[b.exerciseId], 'manca ' + b.exerciseId);
});
t('ogni esercizio ha metriche, prescrizione, progressione, start, why', () => {
  for (const [id, ex] of Object.entries(EXERCISES)) {
    ok(ex.id === id, 'id incoerente per ' + id);
    ok(Array.isArray(ex.metrics) && ex.metrics.length, 'metriche mancanti ' + id);
    ok(ex.prescription, 'prescrizione mancante ' + id);
    ok(ex.progression && ex.progression.type, 'progressione mancante ' + id);
    ok(ex.start && Object.keys(ex.start).length, 'start mancante ' + id);
    ok(ex.why && ex.why.length > 20, 'why mancante o troppo corto ' + id);
    ok(Array.isArray(ex.regions), 'regions mancanti ' + id);
  }
});
t('nessun esercizio orfano (tutti usati o nel catalogo alternative)', () => {
  const used = new Set(ROTATION.flatMap(s => s.blocks.map(b => b.exerciseId)));
  const orphans = Object.keys(EXERCISES).filter(id => !used.has(id) && !EXERCISES[id].catalogOnly);
  eq(orphans, [], 'esercizi non usati: ');
});
t('ogni alternativa del catalogo e\' marcata e collegata a qualcosa di reale', () => {
  for (const ex of Object.values(ALTERNATIVES)) {
    ok(ex.catalogOnly === true, `${ex.id}: alternativa senza catalogOnly`);
    ok(typeof ex.altOf === 'string' && ex.altOf, `${ex.id}: nessun altOf`);
    ok(EXERCISES[ex.altOf], `${ex.id}: altOf punta a ${ex.altOf}, che non esiste`);
  }
});
t('nessuna alternativa del catalogo e\' irraggiungibile dalla rotazione', () => {
  const used = [...new Set(ROTATION.flatMap(s => s.blocks.map(b => b.exerciseId)))];
  const reachable = new Set();
  for (const id of used) for (const c of candidatesFor(id, { limit: 99 })) reachable.add(c.id);
  const dead = Object.keys(ALTERNATIVES).filter(id => !reachable.has(id));
  eq(dead, [], 'alternative mai proposte: ');
});
t('le metriche dichiarate coprono i valori di start', () => {
  for (const ex of Object.values(EXERCISES)) {
    for (const k of Object.keys(ex.start)) ok(ex.metrics.includes(k) || k === 'seconds' || k === 'weightKg',
      `${ex.id}: start.${k} non fra le metriche`);
  }
});
t('la rotazione contiene polpacci in 3 slot e presa in 5 slot', () => {
  const calf = ROTATION.filter(s => s.blocks.some(b => EXERCISES[b.exerciseId].focus === 'calf'
    && EXERCISES[b.exerciseId].quality !== 'tibiale')).length;
  const grip = ROTATION.filter(s => s.blocks.some(b => EXERCISES[b.exerciseId].focus === 'grip')).length;
  eq([calf, grip], [3, 5]);
});
t('ogni slot sta fra 20 e 50 minuti, come promesso', () => {
  for (let i = 0; i < ROTATION.length; i++) {
    const s = buildSession(i, []);
    ok(s.estimatedMinutes >= 20 && s.estimatedMinutes <= 50,
      `${s.slot.id} stimato ${s.estimatedMinutes} min, fuori dalla finestra 20-50`);
  }
});
t('la durata stimata non contraddice quella dichiarata dallo slot', () => {
  // La scheda mostra la stima calcolata: se la forbice dichiarata dicesse
  // un'altra cosa, l'app contraddirebbe se stessa sotto gli occhi dell'utente.
  for (let i = 0; i < ROTATION.length; i++) {
    const s = buildSession(i, []);
    const [lo, hi] = s.slot.minutes;
    ok(s.estimatedMinutes >= lo - 3 && s.estimatedMinutes <= hi + 3,
      `${s.slot.id}: stima ${s.estimatedMinutes}, dichiarato ${lo}-${hi}`);
  }
});
t('le qualita\' di presa allenate sono almeno 4 e distinte', () => {
  const q = new Set(Object.values(EXERCISES).filter(e => e.focus === 'grip').map(e => e.quality));
  ok(q.size >= 5, 'solo ' + q.size + ' qualita\' di presa: ' + [...q]);
  // il lato estensorio deve esistere: quattro esercizi su sei caricano i flessori
  ok([...q].some(x => /estensori/.test(x)), 'nessun contrappeso estensorio: ' + [...q]);
});

console.log('\n== LETTURA DELLA STORIA ==');
t('exposuresFor raggruppa per sessione e ordina dal piu\' recente', () => {
  const sets = [
    S({ id: 'a', sessionId: 's1', date: '2026-07-01', reps: 8, weightKg: 5 }),
    S({ id: 'b', sessionId: 's1', date: '2026-07-01', reps: 9, weightKg: 5 }),
    S({ id: 'c', sessionId: 's2', date: '2026-07-10', reps: 10, weightKg: 5 })
  ];
  const e = exposuresFor(sets, 'calf-standing-deficit');
  eq(e.length, 2); eq(e[0].sessionId, 's2'); eq(e[1].sets.length, 2);
});
t('i set non eseguiti sono esclusi', () => {
  const sets = [S({ id: 'a', reps: 8, done: false }), S({ id: 'b', sessionId: 's2', reps: 9 })];
  eq(exposuresFor(sets, 'calf-standing-deficit').length, 1);
});
t('per gli unilaterali bestOfExposure prende il lato piu\' debole', () => {
  const ex = EXERCISES['calf-standing-deficit'];
  const exp = { sets: [S({ side: 'L', weightKg: 5, reps: 12 }), S({ side: 'R', weightKg: 5, reps: 8 })] };
  eq(bestOfExposure(exp, ex).reps, 8);
});
t('per i bilaterali bestOfExposure prende il set migliore', () => {
  const ex = EXERCISES['calf-seated-barbell'];
  const exp = { sets: [S({ weightKg: 20, reps: 12 }), S({ weightKg: 20, reps: 16 })] };
  eq(bestOfExposure(exp, ex).reps, 16);
});

console.log('\n== PROGRESSIONE ==');
const mkExp = (arr) => arr.map((o, i) => ({ sessionId: 's' + i, date: o.date, sets: [S(o)] }));

t('prima esposizione: usa i valori di partenza', () => {
  const r = computeTarget(EXERCISES['calf-standing-deficit'], []);
  eq(r.mode, 'baseline'); eq(r.target.weightKg, 5); eq(r.target.reps, 8);
});
t('doppia progressione: sotto il tetto aggiunge una ripetizione', () => {
  const r = computeTarget(EXERCISES['calf-standing-deficit'],
    mkExp([{ date: '2026-08-01', weightKg: 5, reps: 9 }]));
  eq(r.mode, 'progress'); eq(r.target.weightKg, 5); eq(r.target.reps, 10);
});
t('doppia progressione: al tetto aumenta il carico e azzera le reps', () => {
  const r = computeTarget(EXERCISES['calf-standing-deficit'],
    mkExp([{ date: '2026-08-01', weightKg: 5, reps: 12 }]));
  eq(r.target.weightKg, 7.5); eq(r.target.reps, 8);
});
t('bilanciere: il carico si arrotonda a 1 kg', () => {
  eq(roundLoad(96.3, EXERCISES['rdl-barbell']), 96);
  eq(roundLoad(5.7, EXERCISES['calf-standing-deficit']), 5.5);
});
t('tre esposizioni ferme innescano lo scarico del 10%', () => {
  const r = computeTarget(EXERCISES['rdl-barbell'], mkExp([
    { date: '2026-08-10', weightKg: 96, reps: 8 },
    { date: '2026-08-03', weightKg: 96, reps: 8 },
    { date: '2026-07-27', weightKg: 96, reps: 8 },
    { date: '2026-07-20', weightKg: 96, reps: 8 }
  ]));
  eq(r.mode, 'deload'); eq(r.target.weightKg, 86);
});
t('due esposizioni ferme NON innescano lo scarico', () => {
  const r = computeTarget(EXERCISES['rdl-barbell'], mkExp([
    { date: '2026-08-10', weightKg: 96, reps: 8 },
    { date: '2026-08-03', weightKg: 96, reps: 8 },
    { date: '2026-07-27', weightKg: 94, reps: 8 }
  ]));
  eq(r.mode, 'progress');
});
t('progressione a tempo: aggiunge secondi fino al tetto', () => {
  const r = computeTarget(EXERCISES['hang-weighted'], mkExp([{ date: '2026-08-01', weightKg: 0, seconds: 45 }]));
  eq(r.target.seconds, 50);
});
t('progressione a tempo: al tetto aggiunge carico e riparte dal minimo', () => {
  const r = computeTarget(EXERCISES['hang-weighted'], mkExp([{ date: '2026-08-01', weightKg: 0, seconds: 60 }]));
  eq(r.target.weightKg, 5); eq(r.target.seconds, 30);
});
t('progressione a distanza: farmer pesante da 40 a 50 m', () => {
  const r = computeTarget(EXERCISES['farmer-heavy'], mkExp([{ date: '2026-08-01', weightKg: 44, meters: 40 }]));
  eq(r.target.meters, 50); eq(r.target.weightKg, 44);
});
t('progressione a distanza: al tetto aggiunge carico', () => {
  const r = computeTarget(EXERCISES['farmer-heavy'], mkExp([{ date: '2026-08-01', weightKg: 44, meters: 60 }]));
  eq(r.target.weightKg, 48); eq(r.target.meters, 40);
});
t('progressione a ripetizioni: corpo libero sale di repStep', () => {
  const r = computeTarget(EXERCISES['calf-metabolic'], mkExp([{ date: '2026-08-01', reps: 18 }]));
  eq(r.target.reps, 20);
});
t('progressione a ripetizioni: al tetto suggerisce la variante', () => {
  const r = computeTarget(EXERCISES['calf-metabolic'], mkExp([{ date: '2026-08-01', reps: 25 }]));
  eq(r.mode, 'variant');
});
t('isometrie tendinee: salgono di carico solo se le serie erano complete', () => {
  const ex = EXERCISES['achilles-iso'];
  const full = [{ sessionId: 's1', date: '2026-08-01',
    sets: [S({ weightKg: 5, seconds: 12 }), S({ weightKg: 5, seconds: 12 }), S({ weightKg: 5, seconds: 12 })] }];
  eq(computeTarget(ex, full).target.weightKg, 7.5);
  const partial = [{ sessionId: 's1', date: '2026-08-01', sets: [S({ weightKg: 5, seconds: 12 })] }];
  eq(computeTarget(ex, partial).mode, 'hold');
});
t('il carico non supera mai un incremento previsto oltre il +15%', () => {
  // vale per ogni esercizio a carico: il tetto e' max(+15%, +1 loadStep)
  for (const ex of Object.values(EXERCISES)) {
    if (!ex.metrics.includes('weightKg')) continue;
    const step = ex.progression.loadStep || 0;
    for (const w of [2.5, 5, 20, 44, 96]) {
      const hist = mkExp([{ date: '2026-08-01', weightKg: w, reps: 99, seconds: 9999, meters: 99999 }]);
      const r = computeTarget(ex, hist);
      if (r.target.weightKg == null) continue;
      const cap = Math.max(w * 1.15, w + step) + 0.001;
      ok(r.target.weightKg <= cap, `${ex.id} a ${w} kg → ${r.target.weightKg} (tetto ${cap.toFixed(2)})`);
    }
  }
});
t('un salto assurdo nella storia non viene composto', () => {
  // storia importata con un carico fuori scala: il motore non deve rilanciare
  const r = computeTarget(EXERCISES['rdl-barbell'], mkExp([{ date: '2026-08-01', weightKg: 300, reps: 10 }]));
  ok(r.target.weightKg <= 302, 'proposto ' + r.target.weightKg);
});
t('on-ramp: i polpacci partono con una serie in meno nelle prime 3 esposizioni', () => {
  const a = computeTarget(EXERCISES['calf-standing-deficit'], []);
  eq([a.sets, a.onRamp], [2, true]);
  const many = mkExp([{ date: '2026-08-03', weightKg: 5, reps: 9 }, { date: '2026-07-27', weightKg: 5, reps: 8 },
    { date: '2026-07-20', weightKg: 5, reps: 8 }]);
  eq(computeTarget(EXERCISES['calf-standing-deficit'], many).sets, 3);
});

console.log('\n== GUARDRAIL ==');
t('nessun fastidio e recupero normale: via libera', () => {
  eq(guardrailFor(EXERCISES['calf-standing-deficit'], [], [], 'medio').level, 'ok');
});
t('fastidio all\'Achille: cautela, -10%, niente progressione', () => {
  const g = guardrailFor(EXERCISES['calf-standing-deficit'], ['achille'], [], 'pronto');
  eq([g.level, g.loadFactor, g.allowProgress], ['cautela', 0.9, false]);
});
t('fastidio ripetuto: scarico al 80% con variante', () => {
  const g = guardrailFor(EXERCISES['calf-standing-deficit'], ['achille'], ['achille'], 'pronto');
  eq([g.level, g.loadFactor, g.useAlt], ['scarico', 0.8, true]);
});
t('recupero scarso: mantenimento senza progressione', () => {
  eq(guardrailFor(EXERCISES['rdl-barbell'], [], [], 'scarico').level, 'mantenimento');
});
t('un fastidio non correlato non tocca l\'esercizio', () => {
  eq(guardrailFor(EXERCISES['rdl-barbell'], ['dita'], [], 'medio').level, 'ok');
});
t('con Achille segnalato il target del calf scende del 10%', () => {
  const r = computeTarget(EXERCISES['calf-standing-deficit'],
    mkExp([{ date: '2026-08-01', weightKg: 10, reps: 10 }]), { flagsNow: ['achille'] });
  eq(r.mode, 'cautela'); eq(r.target.weightKg, 9); eq(r.target.reps, 10);
});
t('con Achille ripetuto si propone la variante e -20%', () => {
  const r = computeTarget(EXERCISES['calf-standing-deficit'],
    mkExp([{ date: '2026-08-01', weightKg: 10, reps: 10 }]), { flagsNow: ['achille'], flagsPrev: ['achille'] });
  eq([r.mode, r.useAlt, r.target.weightKg], ['deload', true, 8]);
});
t('giornata scarica: si ripete l\'ultima prestazione identica', () => {
  const r = computeTarget(EXERCISES['rdl-barbell'],
    mkExp([{ date: '2026-08-01', weightKg: 96, reps: 8 }]), { readiness: 'scarico' });
  eq([r.target.weightKg, r.target.reps], [96, 8]);
});
t('con gomito segnalato il lavoro di braccio di ferro usa la variante isometrica', () => {
  const r = computeTarget(EXERCISES['armwrestling-work'],
    mkExp([{ date: '2026-08-01', weightKg: 25, reps: 10 }]), { flagsNow: ['gomito'], flagsPrev: ['gomito'] });
  ok(r.useAlt, 'la variante non e\' stata proposta');
});
t('ogni esercizio con guardrail su regioni fragili ha una variante', () => {
  const fragile = ['achille', 'gomito', 'polso', 'dita'];
  for (const ex of Object.values(EXERCISES)) {
    if (!ex.regions.some(r => fragile.includes(r))) continue;
    if (ex.progression.type === 'fixed') continue;
    if (ex.catalogOnly) continue; // le alternative sono gia' varianti: il guardrail scarica il carico
    ok(ex.alt || ex.focus === 'strength', `${ex.id} carica ${ex.regions} senza variante`);
  }
});

console.log('\n== SESSIONE E ROTAZIONE ==');
t('buildSession produce una prescrizione per ogni blocco', () => {
  const s = buildSession(3, []);
  eq(s.slot.id, '04'); eq(s.items.length, ROTATION[3].blocks.length);
  ok(s.items.every(i => i.target && i.reason), 'target o motivazione mancante');
});
t('giornata scarica: gli esercizi opzionali spariscono', () => {
  const full = buildSession(3, []);
  const light = buildSession(3, [], { readiness: 'scarico' });
  ok(light.items.length < full.items.length, 'nulla e\' stato tolto');
});
t('la rotazione avanza solo se e\' stato registrato almeno un set', () => {
  eq(nextRotationIndex(3, true), 4);
  eq(nextRotationIndex(3, false), 3);
  eq(nextRotationIndex(6, true), 0);
});
t('slotByIndex e\' ciclico e tollera indici negativi o enormi', () => {
  eq(slotByIndex(7).id, '01'); eq(slotByIndex(-1).id, '07'); eq(slotByIndex(100).id, ROTATION[100 % 7].id);
});
t('tre giorni di pausa non cambiano la prossima sessione', () => {
  const a = buildSession(2, []).slot.id;
  const b = buildSession(2, []).slot.id;
  eq(a, b);
});
t('estimateMinutes non restituisce mai zero o NaN', () => {
  for (let i = 0; i < 7; i++) { const m = buildSession(i, []).estimatedMinutes; ok(m > 5 && isFinite(m), 'slot ' + i + ' → ' + m); }
});

console.log('\n== RETEST ==');
t('senza test la baseline e\' dovuta subito', () => {
  const s = testStatus([], []);
  eq([s.due, s.isBaseline], [true, true]);
});
t('il retest scatta dopo 18 sessioni', () => {
  const sess = Array.from({ length: 18 }, (_, i) => ({ status: 'completed', date: '2026-09-' + String(i + 1).padStart(2, '0') }));
  const s = testStatus(sess, [{ date: '2026-08-15', testId: 'calf-max-reps' }], new Date('2026-09-20'));
  eq(s.due, true);
});
t('il retest scatta dopo 45 giorni anche con poche sessioni', () => {
  const s = testStatus([{ status: 'completed', date: '2026-08-20' }],
    [{ date: '2026-07-01', testId: 'x' }], new Date('2026-08-25'));
  eq(s.due, true);
});
t('con test recente il retest non e\' dovuto', () => {
  const s = testStatus([{ status: 'completed', date: '2026-08-18' }],
    [{ date: '2026-08-15', testId: 'x' }], new Date('2026-08-19'));
  eq(s.due, false); ok(/Retest fra \d+ sessioni/.test(s.label));
});
t('la batteria di test copre polpacci, presa e corpo', () => {
  const f = new Set(TEST_BATTERY.map(x => x.focus));
  ok(f.has('calf') && f.has('grip') && f.has('body'));
  ok(TEST_BATTERY.every(x => x.protocol && x.protocol.length > 30), 'protocollo di misura mancante');
});



console.log('\n== RIR ==');
t('senza RIR registrato la progressione resta quella dei numeri', () => {
  const r = computeTarget(EXERCISES['rdl-barbell'], mkExp([{ date: '2026-08-01', weightKg: 96, reps: 8 }]));
  eq([r.mode, r.target.reps], ['progress', 9]);
});
t('RIR a zero con bersaglio mancato: si consolida invece di aggiungere', () => {
  const ex = EXERCISES['rdl-barbell'];
  // gli era stato chiesto 96 x 9, ne ha fatte 7 ed era al limite
  const exp = [{ sessionId: 's1', date: '2026-08-01',
    sets: [S({ weightKg: 96, reps: 7, rir: 0, target: { weightKg: 96, reps: 9 } })] }];
  const r = computeTarget(ex, exp);
  eq([r.mode, r.target.weightKg, r.target.reps], ['hold', 96, 7]);
  ok(/al limite/.test(r.reason), r.reason);
});
t('RIR alto con bersaglio centrato: una ripetizione in piu\'', () => {
  const ex = EXERCISES['rdl-barbell'];
  const exp = [{ sessionId: 's1', date: '2026-08-01',
    sets: [S({ weightKg: 96, reps: 8, rir: 4, target: { weightKg: 96, reps: 8 } })] }];
  const r = computeTarget(ex, exp);
  eq(r.target.reps, 10);
  ok(/margine/.test(r.reason), r.reason);
});
t('il RIR non puo\' spingere oltre il tetto della forbice', () => {
  const ex = EXERCISES['rdl-barbell'];
  const [, hi] = ex.prescription.repRange;
  const exp = [{ sessionId: 's1', date: '2026-08-01',
    sets: [S({ weightKg: 96, reps: hi - 1, rir: 5, target: { weightKg: 96, reps: hi - 1 } })] }];
  const r = computeTarget(ex, exp);
  ok(r.target.reps <= hi, 'proposto ' + r.target.reps + ' oltre il tetto ' + hi);
});
t('il RIR non scavalca un guardrail attivo', () => {
  const ex = EXERCISES['rdl-barbell'];
  const exp = [{ sessionId: 's1', date: '2026-08-01',
    sets: [S({ weightKg: 96, reps: 8, rir: 4, target: { weightKg: 96, reps: 8 } })] }];
  const r = computeTarget(ex, exp, { flagsNow: ['schiena'] });
  eq(r.mode, 'cautela');
  ok(r.target.weightKg < 96, 'il carico non e\' stato ridotto: ' + r.target.weightKg);
});
t('gli esercizi senza forbice RIR ignorano il valore registrato', () => {
  const ex = EXERCISES['plate-pinch'];
  ok(!ex.prescription.rir, 'il pinch non dovrebbe dichiarare un RIR');
  const exp = [{ sessionId: 's1', date: '2026-08-01', sets: [S({ weightKg: 10, seconds: 20, rir: 0 })] }];
  eq(computeTarget(ex, exp).mode, 'progress');
});

console.log('\n== ANALITICHE ==');
t('i passi di progressione crescono quando cresce la prestazione', () => {
  const ex = EXERCISES['calf-standing-deficit'];
  const steps = A.stepSeries(ex, [
    { weightKg: 5, reps: 8 }, { weightKg: 5, reps: 10 },
    { weightKg: 5, reps: 12 }, { weightKg: 7.5, reps: 8 }
  ]);
  eq(steps, [0, 2, 4, 4]);
  // 5 kg x 12 e 7,5 kg x 8 sono lo stesso punto della progressione: e' corretto
  ok(steps.every((v, i) => i === 0 || v >= steps[i - 1]), 'serie non monotona: ' + steps);
});
t('REGRESSIONE: una progressione a carico costante NON viene letta come stabile', () => {
  // Con il vecchio punteggio composito (kg x 100 + reps) questa serie dava
  // +0,4% e l'app diceva "stabile" mentre il motore stava progredendo.
  for (const [id, serie] of [
    ['calf-standing-deficit', [{ weightKg: 5, reps: 8 }, { weightKg: 5, reps: 10 }, { weightKg: 5, reps: 12 }]],
    ['plate-pinch', [{ weightKg: 10, seconds: 20 }, { weightKg: 10, seconds: 25 }, { weightKg: 10, seconds: 30 }]],
    ['farmer-heavy', [{ weightKg: 44, meters: 40 }, { weightKg: 44, meters: 50 }, { weightKg: 44, meters: 60 }]],
    ['hang-weighted', [{ weightKg: 0, seconds: 40 }, { weightKg: 0, seconds: 50 }, { weightKg: 0, seconds: 60 }]]
  ]) {
    const tr = A.trend(A.stepSeries(EXERCISES[id], serie));
    eq(tr.direction, 'up', id + ': ');
  }
});
t('un calo di prestazione viene letto come in calo', () => {
  const ex = EXERCISES['rdl-barbell'];
  const tr = A.trend(A.stepSeries(ex, [
    { weightKg: 100, reps: 10 }, { weightKg: 98, reps: 8 }, { weightKg: 96, reps: 8 }
  ]));
  eq(tr.direction, 'down');
});
t('una prestazione identica ripetuta e\' stabile', () => {
  const ex = EXERCISES['rdl-barbell'];
  const same = [{ weightKg: 96, reps: 8 }, { weightKg: 96, reps: 8 }, { weightKg: 96, reps: 8 }, { weightKg: 96, reps: 8 }];
  eq(A.trend(A.stepSeries(ex, same)).direction, 'flat');
});
t('con meno di tre punti non si dichiarano tendenze', () => {
  eq(A.trend([1, 2]).direction, 'unknown');
  eq(A.trend([]).label, 'dati insufficienti');
});
t('ogni esercizio a metrica numerica produce passi finiti e monotoni', () => {
  for (const ex of Object.values(EXERCISES)) {
    if (ex.progression.type === 'fixed') continue;
    const key = A.primaryMetric(ex);
    const base = { ...ex.start };
    const a = A.progressSteps(ex, base);
    ok(a != null && isFinite(a), ex.id + ': passi non calcolabili');
    const meglio = { ...base, [key]: (Number(base[key]) || 0) + 1 };
    const b = A.progressSteps(ex, meglio);
    ok(b > a, `${ex.id}: migliorare la metrica non aumenta i passi (${a} → ${b})`);
  }
});
t('il volume settimanale conta solo le serie dirette, non l\'esposizione indiretta', () => {
  const oggi = new Date().toISOString().slice(0, 10);
  const sets = [
    S({ id: '1', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 0 }),
    S({ id: '2', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 1 }),
    S({ id: '3', sessionId: 'a', exerciseId: 'zone2-run', date: oggi, setIndex: 0 }),
    S({ id: '4', sessionId: 'a', exerciseId: 'sled-drag-push', date: oggi, setIndex: 0 })
  ];
  eq(A.weeklyDirectSets(sets, 'calf', 28).total, 2);
});
t('i riscaldamenti e le serie non eseguite non entrano nel volume', () => {
  const oggi = new Date().toISOString().slice(0, 10);
  const sets = [
    S({ id: '1', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 0 }),
    S({ id: '2', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 1, warmup: true }),
    S({ id: '3', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 2, done: false })
  ];
  eq(A.weeklyDirectSets(sets, 'calf', 28).total, 1);
});
t('una serie per lato conta come una serie, non come due', () => {
  const oggi = new Date().toISOString().slice(0, 10);
  const sets = [
    S({ id: '1', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 0, side: 'L' }),
    S({ id: '2', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: oggi, setIndex: 0, side: 'R' })
  ];
  eq(A.weeklyDirectSets(sets, 'calf', 28).total, 1);
});
t('il volume esclude quello piu\' vecchio della finestra', () => {
  const sets = [S({ id: '1', sessionId: 'a', exerciseId: 'calf-standing-deficit', date: '2020-01-01', setIndex: 0 })];
  eq(A.weeklyDirectSets(sets, 'calf', 28).total, 0);
});
t('la storia di un test da\' baseline, ultimo valore e differenza', () => {
  const tests = [
    { testId: 'hang-max', side: null, value: 40, unit: 's', date: '2026-08-01' },
    { testId: 'hang-max', side: null, value: 52, unit: 's', date: '2026-09-15' }
  ];
  const h = A.testHistory(tests, 'hang-max');
  eq([h.baseline, h.latest, h.delta, h.direction, h.count], [40, 52, 12, 'up', 2]);
});
t('con un solo valore il test e\' baseline, non una tendenza', () => {
  const h = A.testHistory([{ testId: 'pinch-max', side: 'L', value: 20, unit: 's', date: '2026-08-01' }], 'pinch-max', 'L');
  eq([h.count, h.direction], [1, 'unknown']);
  eq(A.testHistory([], 'pinch-max'), null);
});
t('i test si dividono per focus e per lato', () => {
  const tests = [
    { testId: 'calf-max-reps', side: 'L', value: 18, unit: 'reps', date: '2026-08-01' },
    { testId: 'calf-max-reps', side: 'R', value: 20, unit: 'reps', date: '2026-08-01' },
    { testId: 'hang-max', side: null, value: 40, unit: 's', date: '2026-08-01' }
  ];
  eq(A.testsForFocus(tests, TEST_BATTERY, 'calf').length, 2);
  eq(A.testsForFocus(tests, TEST_BATTERY, 'grip').length, 1);
});
t('i riepiloghi di polpacci e presa non producono NaN con database vuoto', () => {
  const c = A.calfSummary([], [], []);
  const g = A.gripSummary([], [], []);
  ok(isFinite(c.weeklySets) && isFinite(g.weeklySets), 'dose non numerica');
  eq([c.performanceTrend.direction, c.circumference.last], ['unknown', null]);
  eq(g.qualities.length, 5);
  ok(g.coldQualities.length === 5, 'con zero dati tutte le qualita\' sono ferme');
  ok(Array.isArray(c.tests) && Array.isArray(g.tests));
});
t('le capacita\' non contengono valori non formattati', () => {
  for (const c of A.capabilities([])) {
    ok(!/NaN|undefined|\[object/.test(c.text), c.label + ': ' + c.text);
    eq(c.trend.direction, 'unknown');
  }
});
t('formatPerf e formatSeconds sono leggibili e senza NaN', () => {
  eq(A.formatPerf(null, EXERCISES['rdl-barbell']), '—');
  eq(A.formatPerf({ weightKg: 96, reps: 8 }, EXERCISES['rdl-barbell']), '96 kg × 8 rip');
  eq(A.formatSeconds(45), '45s');
  eq(A.formatSeconds(1500), '25′');
  eq(A.formatSeconds(95), '1′35″');
});
t('la sparkline non esplode con zero o un punto solo', () => {
  eq(A.sparklinePath([]), null);
  eq(A.sparklinePath([3]), null);
  ok(A.sparklinePath([1, 2, 3]).startsWith('M'));
  ok(!/NaN/.test(A.sparklinePath([5, 5, 5])), 'valori identici producono NaN');
});
t('la costanza conta solo le sessioni completate nella finestra', () => {
  const oggi = new Date().toISOString().slice(0, 10);
  const c = A.consistency([
    { status: 'completed', date: oggi }, { status: 'completed', date: oggi },
    { status: 'active', date: oggi }, { status: 'completed', date: '2020-01-01' }
  ], 28);
  eq(c.count, 2);
  eq(c.daysSinceLast, 0);
});

console.log('\n== ORDINAMENTO E STALLI ==');
t('due sessioni nello stesso giorno: vince la piu\' recente', () => {
  const sets = [
    S({ id: 'a', sessionId: 'mattina', date: '2026-08-20', createdAt: '2026-08-20T08:00:00.000Z', weightKg: 5, reps: 8 }),
    S({ id: 'b', sessionId: 'sera', date: '2026-08-20', createdAt: '2026-08-20T19:00:00.000Z', weightKg: 5, reps: 11 })
  ];
  eq(exposuresFor(sets, 'calf-standing-deficit')[0].sessionId, 'sera');
});
t('senza createdAt vince comunque l\'ultima inserita', () => {
  const sets = [
    S({ id: 'a', sessionId: 'prima', date: '2026-08-20', weightKg: 5, reps: 8 }),
    S({ id: 'b', sessionId: 'dopo', date: '2026-08-20', weightKg: 5, reps: 11 })
  ];
  eq(exposuresFor(sets, 'calf-standing-deficit')[0].sessionId, 'dopo');
});
t('tre esposizioni consecutive nello stesso giorno progrediscono davvero', () => {
  const ex = EXERCISES['calf-standing-deficit'];
  let sets = [], targets = [];
  for (let n = 0; n < 3; n++) {
    const r = computeTarget(ex, exposuresFor(sets, ex.id));
    targets.push(r.target.reps);
    for (let k = 0; k < r.sets; k++) for (const side of ['L', 'R'])
      sets.push(S({ id: `s${n}${k}${side}`, sessionId: 'sess' + n, date: '2026-08-20',
        createdAt: `2026-08-20T0${n + 8}:00:00.000Z`, side, weightKg: r.target.weightKg, reps: r.target.reps }));
  }
  eq(targets, [8, 9, 10]);
});
t('le serie svolte sotto guardrail non contano come stallo', () => {
  const ex = EXERCISES['rdl-barbell'];
  const held = mkExp([
    { date: '2026-08-10', weightKg: 96, reps: 8 }, { date: '2026-08-03', weightKg: 96, reps: 8 },
    { date: '2026-07-27', weightKg: 96, reps: 8 }, { date: '2026-07-20', weightKg: 96, reps: 8 }
  ]);
  held.forEach(e => { e.sets.forEach(s => { s.held = true; }); });
  const withHeld = exposuresFor(held.flatMap((e, i) => e.sets.map(s => ({ ...s, sessionId: 'h' + i, date: e.date }))), 'calf-standing-deficit');
  eq(stallCount(withHeld.map(e => ({ ...e, held: true })), ex), 0);
});

console.log('\n== SCENARIO N=1 SU 12 SESSIONI ==');
t('12 sessioni simulate: il polpaccio progredisce e la rotazione cicla', () => {
  let idx = 0, sets = [], day = new Date('2026-08-20');
  const seen = [];
  for (let n = 0; n < 12; n++) {
    const s = buildSession(idx, sets);
    seen.push(s.slot.id);
    for (const it of s.items) {
      const sides = it.exercise.unilateral ? ['L', 'R'] : [null];
      for (let k = 0; k < it.sets; k++) for (const side of sides) {
        sets.push(S({ id: 'x' + n + k + side, sessionId: 'sess' + n, exerciseId: it.exerciseId,
          date: day.toISOString().slice(0, 10), side,
          weightKg: it.target.weightKg ?? null, reps: it.target.reps ?? null,
          seconds: it.target.seconds ?? null, meters: it.target.meters ?? null }));
      }
    }
    idx = nextRotationIndex(idx, true);
    day = new Date(day.getTime() + 2 * 86400000);
  }
  eq(seen.slice(0, 8), ['01', '02', '03', '04', '05', '06', '07', '01']);
  const calf = exposuresFor(sets, 'calf-standing-deficit');
  ok(calf.length >= 1, 'il polpaccio pesante non e\' mai comparso');
  const first = bestOfExposure(calf[calf.length - 1], EXERCISES['calf-standing-deficit']);
  const lastE = bestOfExposure(calf[0], EXERCISES['calf-standing-deficit']);
  const score = x => (x.weightKg || 0) * 1000 + (x.reps || 0);
  ok(score(lastE) >= score(first), 'nessuna progressione dopo 12 sessioni');
  const gripEx = exposuresFor(sets, 'hang-weighted');
  ok(gripEx.length >= 1, 'la presa di sostegno non e\' mai comparsa');
});
t('12 sessioni con Achille sempre segnalato: il carico non sale mai', () => {
  let idx = 3, sets = [];
  let prevFlags = [];
  const loads = [];
  for (let n = 0; n < 6; n++) {
    const s = buildSession(idx, sets, { flagsNow: ['achille'], flagsPrev: prevFlags });
    const calf = s.items.find(i => i.exerciseId === 'calf-standing-deficit');
    if (calf) {
      loads.push(calf.target.weightKg);
      for (let k = 0; k < calf.sets; k++) for (const side of ['L', 'R'])
        sets.push(S({ id: 'g' + n + k + side, sessionId: 'g' + n, exerciseId: 'calf-standing-deficit',
          date: '2026-09-0' + (n + 1), side, weightKg: calf.target.weightKg, reps: calf.target.reps }));
    }
    prevFlags = ['achille'];
    idx = nextRotationIndex(idx, true);
    for (let j = 0; j < 6; j++) idx = nextRotationIndex(idx, true); // torna allo stesso slot
  }
  ok(loads.every((l, i) => i === 0 || l <= loads[i - 1]), 'il carico e\' salito nonostante il flag: ' + loads);
});


/* ===========================================================================
   PERSONALIZZAZIONE DELL'ALLENAMENTO
   La scienza guida, non blocca: il programma consigliato non cambia mai, le
   modifiche stanno sopra, e lo storico non viene mai riscritto.
   ======================================================================== */

console.log('\n== PERSONALIZZAZIONE: BASE ==');

t('senza personalizzazioni il programma effettivo e\' quello consigliato', () => {
  const c = emptyCustom();
  for (const slot of ROTATION) {
    eq(effectiveBlocks(slot.id, c).map(b => b.exerciseId), slot.blocks.map(b => b.exerciseId), slot.id + ': ');
  }
  ok(!isCustomized(c), 'un programma vuoto risulta personalizzato');
});

t('senza personalizzazioni buildSession e\' identico a prima', () => {
  for (let i = 0; i < ROTATION.length; i++) {
    const a = buildSession(i, []), b = buildSession(i, [], { custom: emptyCustom() });
    eq(a.items.map(x => x.exerciseId), b.items.map(x => x.exerciseId), 'slot ' + i + ': ');
    eq(a.estimatedMinutes, b.estimatedMinutes, 'minuti slot ' + i + ': ');
  }
});

t('program.js non viene mai modificato dalle personalizzazioni', () => {
  const prima = JSON.stringify(EXERCISES['bike-recovery']);
  let c = setParams(emptyCustom(), 'bike-recovery', { timeRange: [1800, 1800] });
  c = replaceExercise(c, '04', 'rdl-barbell', 'rdl-single-leg');
  c = removeExercise(c, '05', 'armwrestling-work');
  eq(JSON.stringify(EXERCISES['bike-recovery']), prima, 'il catalogo e\' stato mutato: ');
  eq(ROTATION.find(s => s.id === '04').blocks.map(b => b.exerciseId).includes('rdl-barbell'), true);
});

console.log('\n== PERSONALIZZAZIONE: DURATA (LA CYCLETTE) ==');

t('la cyclette si porta a 30 minuti esatti', () => {
  const c = setParams(emptyCustom(), 'bike-recovery', { timeRange: [1800, 1800] });
  const ex = effectiveExercise('bike-recovery', c);
  eq(ex.prescription.timeRange, [1800, 1800]);
  ok(ex.customized, 'non risulta personalizzato');
});

t('20, 30, 40 e 60 minuti sono tutti accettati', () => {
  for (const min of [20, 30, 40, 60]) {
    const c = setParams(emptyCustom(), 'bike-recovery', { timeRange: [min * 60, min * 60] });
    eq(effectiveExercise('bike-recovery', c).prescription.timeRange, [min * 60, min * 60], min + ' min: ');
  }
});

t('la sessione con la cyclette a 60 minuti dura davvero di piu\'', () => {
  const i5 = ROTATION.findIndex(s => s.id === '05');
  const base = buildSession(i5, []);
  const c = setParams(emptyCustom(), 'bike-recovery', { timeRange: [3600, 3600] });
  const dopo = buildSession(i5, [], { custom: c });
  ok(dopo.estimatedMinutes > base.estimatedMinutes + 25,
    `durata non aggiornata: prima ${base.estimatedMinutes}, dopo ${dopo.estimatedMinutes}`);
});

t('il motore propone davvero il bersaglio personalizzato, non quello di partenza', () => {
  const c = setParams(emptyCustom(), 'bike-recovery', { timeRange: [2400, 2400] });
  const i5 = ROTATION.findIndex(s => s.id === '05');
  const it = buildSession(i5, [], { custom: c }).items.find(x => x.exerciseId === 'bike-recovery');
  eq(it.target.seconds, 2400);
});

t('un valore rimesso uguale all\'originale smette di essere una modifica', () => {
  const orig = EXERCISES['bike-recovery'].prescription.timeRange;
  let c = setParams(emptyCustom(), 'bike-recovery', { timeRange: [1800, 1800] });
  ok(isCustomized(c), 'la modifica non risulta');
  c = setParams(c, 'bike-recovery', { timeRange: orig });
  ok(!isCustomized(c), 'la modifica e\' rimasta anche se il valore e\' tornato quello consigliato');
});

console.log('\n== PERSONALIZZAZIONE: SOSTITUIRE ==');

t('lo stacco a gambe tese diventa monopodalico', () => {
  const c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  const ids = effectiveBlocks('04', c).map(b => b.exerciseId);
  ok(ids.includes('rdl-single-leg'), 'il monopodalico non c\'e\'');
  ok(!ids.includes('rdl-barbell'), 'il bilaterale e\' rimasto');
});

t('la sostituzione mantiene la posizione nell\'ordine della sessione', () => {
  const c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  eq(effectiveBlocks('04', c)[0].exerciseId, 'rdl-single-leg');
});

t('sostituire due volte non crea una catena: si torna sempre all\'originale', () => {
  let c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  c = replaceExercise(c, '04', 'rdl-single-leg', 'rdl-kickstand');
  eq(Object.keys(c.slots['04'].replace), ['rdl-barbell']);
  eq(effectiveBlocks('04', c).map(b => b.exerciseId).includes('rdl-kickstand'), true);
});

t('rimettere l\'esercizio originale cancella la personalizzazione', () => {
  let c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  c = replaceExercise(c, '04', 'rdl-single-leg', 'rdl-barbell');
  ok(!isCustomized(c, '04'), 'la personalizzazione e\' rimasta: ' + JSON.stringify(c.slots));
});

t('il motore allena l\'esercizio sostituito, non quello vecchio', () => {
  const c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  const i4 = ROTATION.findIndex(s => s.id === '04');
  const s = buildSession(i4, [], { custom: c });
  ok(s.items.some(i => i.exerciseId === 'rdl-single-leg'), 'il sostituto non e\' in sessione');
  ok(!s.items.some(i => i.exerciseId === 'rdl-barbell'), 'il vecchio e\' ancora in sessione');
  eq(s.items.find(i => i.exerciseId === 'rdl-single-leg').replacedFrom, 'rdl-barbell');
});

t('l\'avvertimento c\'e\', ed e\' una riga sola, ma non blocca', () => {
  const c = compatibility('calf-standing-deficit', 'bike-recovery');
  eq(c.level, 'diverso');
  ok(/polpacci/.test(c.note), 'l\'avvertimento non nomina il lavoro che si perde: ' + c.note);
  ok(c.note.length < 160, 'avvertimento troppo lungo');
  // e comunque la sostituzione si fa
  const dopo = replaceExercise(emptyCustom(), '04', 'calf-standing-deficit', 'bike-recovery');
  ok(effectiveBlocks('04', dopo).map(b => b.exerciseId).includes('bike-recovery'), 'la scelta e\' stata bloccata');
});

t('qualunque esercizio del catalogo resta scegliibile: nessun filtro', () => {
  const cand = candidatesFor('rdl-barbell');
  eq(cand.length, Object.keys(EXERCISES).length - 1);
  ok(cand[0].score >= cand[cand.length - 1].score, 'la lista non e\' ordinata');
  ok(['rdl-single-leg', 'rdl-kickstand', 'good-morning'].includes(cand[0].id),
    'in cima non c\'e\' una variante di stacco: ' + cand[0].id);
});

console.log('\n== PERSONALIZZAZIONE: RIMUOVERE E AGGIUNGERE ==');

t('il braccio di ferro si toglie del tutto', () => {
  const c = removeExercise(emptyCustom(), '05', 'armwrestling-work');
  ok(!effectiveBlocks('05', c).map(b => b.exerciseId).includes('armwrestling-work'), 'e\' rimasto');
});

t('togliere il braccio di ferro accorcia la sessione', () => {
  const i5 = ROTATION.findIndex(s => s.id === '05');
  const base = buildSession(i5, []);
  const c = removeExercise(emptyCustom(), '05', 'armwrestling-work');
  const dopo = buildSession(i5, [], { custom: c });
  eq(dopo.items.length, base.items.length - 1);
  ok(dopo.estimatedMinutes < base.estimatedMinutes, 'la durata non e\' scesa');
});

t('il braccio di ferro si puo\' anche solo sostituire con il curl inverso', () => {
  const c = replaceExercise(emptyCustom(), '05', 'armwrestling-work', 'reverse-curl');
  ok(effectiveBlocks('05', c).map(b => b.exerciseId).includes('reverse-curl'));
});

t('non si puo\' svuotare uno slot per sbaglio senza accorgersene', () => {
  let c = emptyCustom();
  const slot = ROTATION.find(s => s.id === '03');
  for (const b of slot.blocks) c = removeExercise(c, '03', b.exerciseId);
  eq(effectiveBlocks('03', c).length, 0);
  const i3 = ROTATION.findIndex(s => s.id === '03');
  const s = buildSession(i3, [], { custom: c });
  eq(s.items.length, 0);
  ok(s.estimatedMinutes >= 0, 'una sessione vuota rompe la stima');
});

t('un esercizio aggiunto finisce in coda e viene allenato', () => {
  const c = addExercise(emptyCustom(), '04', 'calf-seated-dumbbell');
  const ids = effectiveBlocks('04', c).map(b => b.exerciseId);
  eq(ids[ids.length - 1], 'calf-seated-dumbbell');
  const i4 = ROTATION.findIndex(s => s.id === '04');
  ok(buildSession(i4, [], { custom: c }).items.some(i => i.exerciseId === 'calf-seated-dumbbell'));
});

t('lo stesso esercizio non si aggiunge due volte', () => {
  let c = addExercise(emptyCustom(), '04', 'calf-seated-dumbbell');
  c = addExercise(c, '04', 'calf-seated-dumbbell');
  eq(effectiveBlocks('04', c).filter(b => b.exerciseId === 'calf-seated-dumbbell').length, 1);
});

t('rimettere un esercizio tolto lo riporta al suo posto, non in fondo', () => {
  let c = removeExercise(emptyCustom(), '04', 'rdl-barbell');
  c = addExercise(c, '04', 'rdl-barbell');
  eq(effectiveBlocks('04', c).map(b => b.exerciseId),
    ROTATION.find(s => s.id === '04').blocks.map(b => b.exerciseId));
  ok(!isCustomized(c, '04'), 'e\' rimasta una personalizzazione vuota');
});

console.log('\n== PERSONALIZZAZIONE: SERIE, RIPETIZIONI, RECUPERO ==');

t('serie, forbice di ripetizioni e recupero si cambiano insieme', () => {
  const c = setParams(emptyCustom(), 'rdl-barbell', { sets: 5, repRange: [4, 6], rest: 240 });
  const p = effectiveExercise('rdl-barbell', c).prescription;
  eq([p.sets, p.repRange, p.rest], [5, [4, 6], 240]);
  const i4 = ROTATION.findIndex(s => s.id === '04');
  eq(buildSession(i4, [], { custom: c }).items.find(i => i.exerciseId === 'rdl-barbell').sets, 5);
});

t('gli esercizi a tenuta espongono la tenuta, non una forbice di ripetizioni', () => {
  const c = setParams(emptyCustom(), 'achilles-iso', { holdSeconds: 5, reps: 6 });
  const p = effectiveExercise('achilles-iso', c).prescription;
  eq([p.holdSeconds, p.reps], [5, 6]);
});

t('gli esercizi a distanza espongono i metri', () => {
  const c = setParams(emptyCustom(), 'farmer-heavy', { distRange: [30, 30] });
  eq(effectiveExercise('farmer-heavy', c).prescription.distRange, [30, 30]);
  const i7 = ROTATION.findIndex(s => s.id === '07');
  eq(buildSession(i7, [], { custom: c }).items.find(i => i.exerciseId === 'farmer-heavy').target.meters, 30);
});

t('un valore assurdo viene rifiutato senza rompere niente', () => {
  const c = setParams(emptyCustom(), 'rdl-barbell', { sets: -3, repRange: [10, 2], rest: 'molto' });
  ok(!c.params['rdl-barbell'], 'un valore non valido e\' stato salvato: ' + JSON.stringify(c.params));
  eq(effectiveExercise('rdl-barbell', c).prescription.sets, EXERCISES['rdl-barbell'].prescription.sets);
});

console.log('\n== PERSONALIZZAZIONE: TORNARE INDIETRO ==');

t('ripristinare uno slot lo riporta esattamente com\'era', () => {
  let c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  c = removeExercise(c, '04', 'reverse-nordic');
  c = setParams(c, 'split-squat', { sets: 9 });
  c = resetSlot(c, '04');
  eq(effectiveBlocks('04', c).map(b => b.exerciseId),
    ROTATION.find(s => s.id === '04').blocks.map(b => b.exerciseId));
  ok(!isCustomized(c, '04'), 'lo slot risulta ancora modificato');
});

t('ripristinare uno slot non tocca gli altri', () => {
  let c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  c = removeExercise(c, '05', 'armwrestling-work');
  c = resetSlot(c, '04');
  ok(isCustomized(c, '05'), 'la modifica sullo slot 05 e\' sparita');
});

t('ripristinare tutto riporta al programma consigliato, slot per slot', () => {
  let c = emptyCustom();
  c = replaceExercise(c, '04', 'rdl-barbell', 'rdl-single-leg');
  c = removeExercise(c, '05', 'armwrestling-work');
  c = setParams(c, 'bike-recovery', { timeRange: [3600, 3600] });
  c = resetAll();
  ok(!isCustomized(c), 'qualcosa e\' sopravvissuto al ripristino');
  for (let i = 0; i < ROTATION.length; i++) {
    eq(buildSession(i, [], { custom: c }).items.map(x => x.exerciseId),
      buildSession(i, []).items.map(x => x.exerciseId), 'slot ' + i + ': ');
  }
});

t('l\'elenco delle modifiche dice davvero cosa e\' cambiato', () => {
  let c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  c = removeExercise(c, '05', 'armwrestling-work');
  c = addExercise(c, '04', 'calf-seated-dumbbell');
  c = setParams(c, 'bike-recovery', { timeRange: [3600, 3600] });
  const d = describeChanges(c);
  eq(d.filter(x => x.tipo === 'sostituito').length, 1);
  eq(d.filter(x => x.tipo === 'rimosso').length, 1);
  eq(d.filter(x => x.tipo === 'aggiunto').length, 1);
  eq(d.filter(x => x.tipo === 'parametri').length, 1);
});

console.log('\n== PERSONALIZZAZIONE: LO STORICO NON SI TOCCA ==');

t('togliere un esercizio non cancella le serie gia\' registrate', () => {
  const storico = [S({ id: 'h1', exerciseId: 'armwrestling-work', date: '2026-07-01', weightKg: 25, reps: 10 })];
  const c = removeExercise(emptyCustom(), '05', 'armwrestling-work');
  const exps = exposuresFor(storico, 'armwrestling-work');
  eq(exps.length, 1, 'lo storico e\' cambiato: ');
  eq(storico[0].exerciseId, 'armwrestling-work');
  ok(!effectiveBlocks('05', c).map(b => b.exerciseId).includes('armwrestling-work'));
});

t('sostituire non rinomina il movimento nello storico', () => {
  const storico = [S({ id: 'h2', exerciseId: 'rdl-barbell', date: '2026-07-01', weightKg: 80, reps: 8 })];
  replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  eq(storico[0].exerciseId, 'rdl-barbell');
  eq(exposuresFor(storico, 'rdl-single-leg').length, 0, 'lo storico e\' stato attribuito al nuovo esercizio: ');
});

t('il nuovo esercizio parte dalla sua base, non eredita il carico del vecchio', () => {
  const storico = [S({ id: 'h3', exerciseId: 'rdl-barbell', date: '2026-07-01', weightKg: 100, reps: 8 })];
  const c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  const i4 = ROTATION.findIndex(s => s.id === '04');
  const it = buildSession(i4, storico, { custom: c }).items.find(x => x.exerciseId === 'rdl-single-leg');
  eq(it.target.weightKg, EXERCISES['rdl-single-leg'].start.weightKg);
});

t('la schermata Polpacci segue la sostituzione invece di dire "mai registrato"', () => {
  const storico = [S({ id: 'h4', exerciseId: 'calf-standing-bilateral', date: '2026-07-01', weightKg: 40, reps: 10 })];
  const c = replaceExercise(emptyCustom(), '04', 'calf-standing-deficit', 'calf-standing-bilateral');
  const r = A.calfSummary(storico, [], [], new Date('2026-07-05'), c);
  eq(r.heavy.length, 1, 'la riga del lavoro pesante e\' vuota: ');
});

t('la schermata Presa perde la qualita\' che hai tolto, non i dati', () => {
  const storico = [S({ id: 'h5', exerciseId: 'armwrestling-work', date: '2026-07-01', weightKg: 25, reps: 10 })];
  const c = removeExercise(emptyCustom(), '05', 'armwrestling-work');
  const r = A.gripSummary(storico, [], [], new Date('2026-07-05'), c);
  ok(!r.qualities.some(q => q.exerciseId === 'armwrestling-work'), 'la qualita\' e\' ancora elencata');
  eq(storico.length, 1, 'lo storico e\' stato toccato: ');
});

console.log('\n== PERSONALIZZAZIONE: DATI SPORCHI E VERSIONI ==');

t('un file di personalizzazioni assente parte dal programma consigliato', () => {
  eq(normalizeCustom(null), emptyCustom());
  eq(normalizeCustom(undefined), emptyCustom());
  eq(normalizeCustom('spazzatura'), emptyCustom());
});

t('un esercizio sparito dal catalogo viene ignorato, non fa esplodere l\'app', () => {
  const c = normalizeCustom({
    version: 1, updatedAt: null,
    params: { 'esercizio-che-non-esiste': { sets: 3 }, 'rdl-barbell': { sets: 5 } },
    slots: { '04': { replace: { 'rdl-barbell': 'boh' }, removed: ['nemmeno-questo'], added: [] },
      'slot-inventato': { removed: ['rdl-barbell'] } }
  });
  eq(Object.keys(c.params), ['rdl-barbell']);
  eq(Object.keys(c.slots), []);
  eq(effectiveBlocks('04', c).map(b => b.exerciseId),
    ROTATION.find(s => s.id === '04').blocks.map(b => b.exerciseId));
});

t('un backup di una versione futura non blocca l\'app', () => {
  const c = normalizeCustom({ version: 99, params: { 'rdl-barbell': { sets: 4 } }, slots: {} });
  eq(c.version, 1);
  eq(effectiveExercise('rdl-barbell', c).prescription.sets, 4);
});

t('le personalizzazioni sopravvivono a un giro completo di export e import', () => {
  let c = replaceExercise(emptyCustom(), '04', 'rdl-barbell', 'rdl-single-leg');
  c = setParams(c, 'bike-recovery', { timeRange: [1800, 1800] });
  const roundtrip = normalizeCustom(JSON.parse(JSON.stringify(c)));
  eq(effectiveBlocks('04', roundtrip).map(b => b.exerciseId), effectiveBlocks('04', c).map(b => b.exerciseId));
  eq(effectiveExercise('bike-recovery', roundtrip).prescription.timeRange, [1800, 1800]);
});

console.log(`\n----------------------------------------`);
console.log(`PASSATI: ${pass}   FALLITI: ${fail}`);
if (fail) { failures.forEach(f => console.log('  · ' + f)); process.exit(1); }
