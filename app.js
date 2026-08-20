/* =============================================================================
   DISCOBOLO — app.js
   Orchestrazione: stato, routing, sessione attiva, onboarding, schermata dati.
   ========================================================================== */

import * as db from './db.js';
import { SEED_PROFILE, PROGRAM_VERSION, TEST_BATTERY } from './program.js';
import * as E from './training-engine.js';
import * as A from './analytics.js';
import * as UI from './ui.js';
import * as IO from './export-import.js';
import * as C from './customization.js';

const APP_VERSION = IO.APP_VERSION;

/* --- stato ----------------------------------------------------------------- */

const state = {
  ready: false,
  profile: null,
  rotationIndex: 0,
  lastFlags: [],
  sessions: [], sets: [], measurements: [], tests: [],
  active: null,            // { session, plan, entries:Map, index }
  busy: false,             // impedisce doppio avvio / doppia chiusura di sessione
  wantsReload: false,      // ricarica SOLO se l'utente ha chiesto l'aggiornamento
  custom: C.emptyCustom(),  // le tue modifiche al programma; vuote = programma consigliato
  editSlotId: null,         // quale slot stai modificando
  restTimerId: null, restEndsAt: 0, restRemaining: 0,
  wakeLock: null,
  storageWarning: null
};

const $app = () => document.getElementById('view');

/* --- caricamento ----------------------------------------------------------- */

async function loadAll() {
  const [sessions, sets, measurements, tests] = await Promise.all([
    db.getAll(db.STORES.sessions), db.getAll(db.STORES.sets),
    db.getAll(db.STORES.measurements), db.getAll(db.STORES.tests)
  ]);
  state.sessions = sessions; state.sets = sets;
  state.measurements = measurements; state.tests = tests;
  state.profile = await db.getMeta('profile', null);
  state.rotationIndex = Number(await db.getMeta('rotationIndex', 0)) || 0;
  state.lastFlags = (await db.getMeta('lastFlags', [])) || [];
  // normalizeCustom regge un backup vecchio, uno manomesso o un esercizio
  // sparito dal catalogo: nel dubbio si torna al programma consigliato.
  state.custom = C.normalizeCustom(await db.getMeta('customizations', null));
  state.ready = true;
}

/**
 * iOS può scartare una PWA lasciata in secondo piano. In quel caso la sessione
 * in corso resta segnata 'active' per sempre: non viene contata nelle
 * statistiche, la rotazione non avanza, e rifacendo lo stesso slot le serie
 * già salvate verrebbero contate due volte.
 * Alla partenza chiudiamo quello che era rimasto aperto: se aveva serie
 * registrate diventa una sessione conclusa (e la rotazione avanza), se era
 * vuota si cancella.
 */
async function recoverOrphanSessions() {
  const orphans = state.sessions.filter(s => s.status === 'active');
  if (!orphans.length) return null;
  let recovered = 0, discarded = 0;
  for (const o of orphans) {
    const n = state.sets.filter(x => x.sessionId === o.id).length;
    if (n) {
      o.status = 'completed'; o.partial = true;
      o.endedAt = o.endedAt || new Date().toISOString();
      o.note = (o.note ? o.note + ' · ' : '') + 'chiusa automaticamente alla riapertura';
      await db.put(db.STORES.sessions, o);
      state.rotationIndex = E.nextRotationIndex(state.rotationIndex, true);
      await db.setMeta('rotationIndex', state.rotationIndex);
      await db.setMeta('lastFlags', o.flags || []);
      state.lastFlags = o.flags || [];
      recovered++;
    } else {
      await db.del(db.STORES.sessions, o.id);
      state.sessions = state.sessions.filter(x => x.id !== o.id);
      discarded++;
    }
  }
  if (recovered) {
    const next = E.slotByIndex(state.rotationIndex);
    return `Ho ritrovato una sessione lasciata aperta e l'ho chiusa: le serie che avevi registrato sono salve. Prossima: ${next.id} ${next.title}.`;
  }
  return null;
}

/* --- routing --------------------------------------------------------------- */

/**
 * Salva le personalizzazioni. Scrive PRIMA sul database e solo dopo aggiorna la
 * memoria: se la scrittura fallisce, quello che vedi resta quello che c'e'
 * davvero salvato, e non una modifica che al riavvio sarebbe sparita.
 */
async function saveCustom(next) {
  await db.setMeta('customizations', next);
  state.custom = next;
  return next;
}

const ROUTES = ['#/', '#/polpacci', '#/presa', '#/misure', '#/dati', '#/discobolo', '#/sessione', '#/checkin', '#/onboarding', '#/modifica'];

function currentRoute() {
  const h = location.hash || '#/';
  return ROUTES.includes(h) ? h : '#/';
}
function go(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}

window.addEventListener('hashchange', render);

/* --- render ---------------------------------------------------------------- */

function render() {
  if (!state.ready) return;
  const view = $app();
  if (!view) return;

  if (!state.profile || !state.profile.onboarded) { renderOnboarding(view); syncTabs('#/'); return; }

  const route = currentRoute();
  UI.clear(view);
  window.scrollTo(0, 0);   // #view non ha overflow: scrollTop qui non farebbe nulla

  switch (route) {
    case '#/polpacci':  view.appendChild(UI.renderCalf(A.calfSummary(state.sets, state.measurements, state.tests, new Date(), state.custom))); break;
    case '#/presa':     view.appendChild(UI.renderGrip(A.gripSummary(state.sets, state.measurements, state.tests, new Date(), state.custom))); break;
    case '#/modifica':  view.appendChild(viewCustomize()); break;
    case '#/misure':    view.appendChild(viewMeasures()); break;
    case '#/dati':      view.appendChild(viewData()); break;
    case '#/discobolo': view.appendChild(UI.renderDiscobolo({
      caps: A.capabilities(state.sets), cons: A.consistency(state.sessions), profile: state.profile })); break;
    case '#/checkin':   view.appendChild(viewCheckin()); break;
    case '#/sessione':  view.appendChild(viewSession()); break;
    default:            view.appendChild(viewHome());
  }
  syncTabs(route);
  setHeaderSub(route);
}

function syncTabs(route) {
  const map = { '#/': '#/', '#/sessione': '#/', '#/checkin': '#/', '#/modifica': '#/' };
  const active = map[route] || route;
  document.querySelectorAll('nav.tabs a').forEach(a => {
    if (a.getAttribute('href') === active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function setHeaderSub(route) {
  const s = document.getElementById('headsub');
  if (!s) return;
  s.textContent = state.active ? 'in sessione' : (state.profile ? state.profile.name : '');
}

/* --- HOME ------------------------------------------------------------------ */

function viewHome() {
  const plan = E.buildSession(state.rotationIndex, state.sets, { custom: state.custom });
  return UI.renderHome({
    plan,
    calf: A.calfSummary(state.sets, state.measurements, state.tests, new Date(), state.custom),
    grip: A.gripSummary(state.sets, state.measurements, state.tests, new Date(), state.custom),
    cons: A.consistency(state.sessions),
    test: E.testStatus(state.sessions, state.tests),
    storageWarning: state.storageWarning,
    resuming: !!state.active,
    onStart: () => go(state.active ? '#/sessione' : '#/checkin'),
    onGoto: go
  });
}

/* --- MODIFICA ALLENAMENTO --------------------------------------------------
   Il programma di program.js resta il consiglio. Qui si costruisce quello che
   fai davvero. Lo storico non viene toccato: le personalizzazioni valgono
   dalla prossima sessione in poi.
   -------------------------------------------------------------------------- */

function viewCustomize() {
  return UI.renderCustomize({
    custom: state.custom,
    slotId: state.editSlotId || E.slotByIndex(state.rotationIndex).id,
    onSelectSlot: (id) => { state.editSlotId = id; },
    save: saveCustom,
    onBack: () => go('#/')
  });
}

/* --- CHECK-IN -------------------------------------------------------------- */

function viewCheckin() {
  if (state.active) { go('#/sessione'); return document.createElement('div'); }
  const slot = E.slotByIndex(state.rotationIndex);
  return UI.renderReadiness({
    slot,
    onCancel: () => go('#/'),
    onConfirm: ({ readiness, flags }) => startSession(readiness, flags)
  });
}

/* --- SESSIONE -------------------------------------------------------------- */

async function startSession(readiness, flags) {
  if (state.busy || state.active) { go('#/sessione'); return; }
  state.busy = true;
  try {
  const plan = E.buildSession(state.rotationIndex, state.sets, {
    readiness, flagsNow: flags, flagsPrev: state.lastFlags, custom: state.custom
  });
  const session = {
    id: db.uid('sess'), slotId: plan.slot.id, slotTitle: plan.slot.title,
    date: db.todayISO(), startedAt: new Date().toISOString(), endedAt: null,
    status: 'active', readiness, flags, source: 'discobolo', note: ''
  };
  await db.put(db.STORES.sessions, session);
  state.sessions.push(session);
  const entries = new Map();
  for (const it of plan.items) entries.set(it.exerciseId, []);
  state.active = { session, plan, entries, index: 0, rir: new Map() };
  await requestWakeLock();
  go('#/sessione');
  } finally { state.busy = false; }
}

function viewSession() {
  if (!state.active) { go('#/'); return document.createElement('div'); }
  const a = state.active;
  return UI.renderSession({
    plan: a.plan, index: a.index, entries: a.entries,
    restTimer: buildRestTimer(),
    onNav: (i) => { a.index = Math.max(0, Math.min(a.plan.items.length - 1, i)); render(); },
    onLog: logSet, onUnlog: unlogSet, onRir: setRir,
    onFinish: () => finishSession('completed'),
    onAbort: () => finishSession('partial')
  });
}

async function logSet(exerciseId, setIndex, side, values) {
  const a = state.active; if (!a) return;
  const plan = a.plan.items.find(i => i.exerciseId === exerciseId);
  const rec = {
    id: db.uid('set'), sessionId: a.session.id, exerciseId,
    date: a.session.date, createdAt: new Date().toISOString(),
    setIndex, side: side || null,
    weightKg: values.weightKg ?? null, reps: values.reps ?? null,
    seconds: values.seconds ?? null, meters: values.meters ?? null,
    rir: (a.rir && a.rir.has(exerciseId)) ? a.rir.get(exerciseId) : null,
    // Il bersaglio proposto viene salvato insieme al risultato: senza, alla
    // prossima esposizione non sapremmo se era stato centrato o mancato, e il
    // RIR dichiarato resterebbe interpretabile solo a occhio.
    target: plan ? { ...plan.target } : null,
    done: true, source: 'discobolo', note: '',
    // "held" marca le serie svolte sotto guardrail: non contano come stallo.
    held: !!plan && ['hold', 'cautela', 'deload'].includes(plan.mode)
  };
  await db.put(db.STORES.sets, rec);
  state.sets.push(rec);
  if (!a.entries.has(exerciseId)) a.entries.set(exerciseId, []);
  a.entries.get(exerciseId).push(rec);   // stessa referenza letta dalle righe

  // Nessun render() globale: la riga si sostituisce da sola. Ricostruire tutta
  // la pagina a ogni serie farebbe perdere lo scorrimento e i valori digitati
  // nelle altre righe, e con le mani sudate è un modo sicuro di perdere dati.
  UI.updateSessionProgress(a.plan, a.entries);
  // rest puo' valere 0 (mobilita', respirazione): con || diventerebbe 60 e
  // partirebbe un timer di recupero dove non serve alcun recupero.
  const rest = plan && plan.exercise.prescription.rest != null
    ? plan.exercise.prescription.rest : 60;
  if (rest > 0) startRest(rest);
  return rec;
}

/**
 * Il RIR e' per esercizio, non per serie: chiederlo a ogni tocco sarebbe
 * attrito su ogni singola conferma. Viene applicato a tutte le serie di
 * quell'esercizio nella sessione corrente, anche a quelle gia' salvate.
 */
async function setRir(exerciseId, rir) {
  const a = state.active; if (!a) return;
  a.rir = a.rir || new Map();
  if (rir == null) a.rir.delete(exerciseId); else a.rir.set(exerciseId, rir);
  const list = a.entries.get(exerciseId) || [];
  for (const rec of list) {
    rec.rir = rir;
    await db.put(db.STORES.sets, rec);
    const inState = state.sets.find(s => s.id === rec.id);
    if (inState) inState.rir = rir;
  }
}

async function unlogSet(exerciseId, setIndex, side) {
  const a = state.active; if (!a) return;
  const list = a.entries.get(exerciseId) || [];
  const i = list.findIndex(l => l.setIndex === setIndex && (l.side || null) === (side || null));
  if (i < 0) return;
  const rec = list[i];
  // Prima si cancella davvero, POI si aggiorna la memoria: al contrario, un
  // errore lascerebbe il set nel database ma non nella sessione, e rifacendolo
  // si otterrebbero due record per la stessa serie.
  await db.del(db.STORES.sets, rec.id);
  list.splice(i, 1);
  state.sets = state.sets.filter(s => s.id !== rec.id);
  UI.updateSessionProgress(a.plan, a.entries);
  stopRest(); state.restRemaining = 0; state.restEndsAt = 0; mountRestTimer();
  return rec;
}

async function finishSession(status) {
  if (state.busy) return;                 // doppio tocco su schermo bagnato
  const a = state.active; if (!a) return;
  state.busy = true;
  try {
  const recorded = Array.from(a.entries.values()).reduce((n, l) => n + l.length, 0);

  if (!recorded) {
    const ok = await UI.confirmDialog({
      title: 'Nessuna serie registrata',
      body: ['Se esci ora la sessione viene scartata e la rotazione non avanza.', 'Va bene così?'],
      confirmText: 'Esci', danger: true
    });
    if (!ok) return;
    await db.del(db.STORES.sessions, a.session.id);
    state.sessions = state.sessions.filter(s => s.id !== a.session.id);
    endSessionState();
    go('#/');
    return;
  }

  // Una sessione con almeno una serie registrata è completata, comunque sia
  // finita: "partial" ricorda solo che è stata chiusa in anticipo.
  a.session.status = 'completed';
  a.session.partial = status === 'partial';
  a.session.endedAt = new Date().toISOString();
  await db.put(db.STORES.sessions, a.session);

  state.rotationIndex = E.nextRotationIndex(state.rotationIndex, true);
  await db.setMeta('rotationIndex', state.rotationIndex);
  await db.setMeta('lastFlags', a.session.flags || []);
  state.lastFlags = a.session.flags || [];

  const next = E.slotByIndex(state.rotationIndex);
  endSessionState();
  await maybeRemindBackup();
  go('#/');
  UI.toast(`${recorded} serie salvate. Prossima: ${next.id} ${next.title}.`, 4000);
  } finally { state.busy = false; }
}

function endSessionState() {
  state.active = null;
  stopRest();
  releaseWakeLock();
}

/* --- timer di recupero ----------------------------------------------------- */

function mountRestTimer() {
  const slot = document.getElementById('timer-slot');
  if (!slot) return;
  const node = buildRestTimer();
  UI.clear(slot);
  if (node) slot.appendChild(node);
}

/* Il timer è ancorato all'orologio, non a un contatore decrementato ogni
   secondo: iOS congela gli intervalli quando l'app va in secondo piano o si
   blocca lo schermo, e un contatore mostrerebbe al ritorno un tempo residuo
   inventato. Così, riaprendo, il numero è quello vero. */
function startRest(seconds) {
  stopRest();
  state.restEndsAt = Date.now() + seconds * 1000;
  state.restRemaining = seconds;
  mountRestTimer();
  state.restTimerId = setInterval(tickRest, 500);
}
function tickRest() {
  state.restRemaining = Math.max(0, Math.ceil((state.restEndsAt - Date.now()) / 1000));
  const t = document.getElementById('rest-t');
  if (t) t.textContent = state.restRemaining > 0 ? formatClock(state.restRemaining) : 'pronto';
  if (state.restRemaining <= 0) {
    stopRest();
    // navigator.vibrate non esiste su iOS: se c'è è un extra, non un requisito.
    if (navigator.vibrate) { try { navigator.vibrate([120, 80, 120]); } catch (e) {} }
  }
}
function stopRest() { if (state.restTimerId) clearInterval(state.restTimerId); state.restTimerId = null; }
function formatClock(s) {
  s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function buildRestTimer() {
  if (!state.restTimerId && state.restRemaining <= 0) return null;
  return UI.el('div', { class: 'timer', id: 'rest-bar', role: 'timer', 'aria-live': 'off' }, [
    UI.el('span', { class: 'label', style: 'color:inherit;opacity:.7', text: 'Recupero' }),
    UI.el('span', { class: 't', id: 'rest-t', text: formatClock(state.restRemaining) }),
    UI.el('button', { type: 'button', text: '+30s', onclick: () => { state.restRemaining += 30; const t = document.getElementById('rest-t'); if (t) t.textContent = formatClock(state.restRemaining); if (!state.restTimerId) startRest(state.restRemaining); } }),
    UI.el('button', { type: 'button', text: 'Salta', onclick: () => { stopRest(); state.restRemaining = 0; render(); } })
  ]);
}

/* --- schermo acceso durante l'allenamento ---------------------------------- */

async function requestWakeLock() {
  try {
    if (!('wakeLock' in navigator)) return;              // iOS < 18.4: nessun blocco, si degrada in silenzio
    state.wakeLock = await navigator.wakeLock.request('screen');
    state.wakeLock.addEventListener('release', () => { state.wakeLock = null; });
  } catch (e) { state.wakeLock = null; }
}
function releaseWakeLock() {
  if (state.wakeLock) { try { state.wakeLock.release(); } catch (e) {} state.wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (state.active && !state.wakeLock) requestWakeLock();
  if (state.restTimerId) tickRest();      // riallinea dopo la sospensione di iOS
});

/* --- MISURE ---------------------------------------------------------------- */

function viewMeasures() {
  return UI.renderMeasures({
    measurements: state.measurements, tests: state.tests,
    testState: E.testStatus(state.sessions, state.tests),
    onSaveMeasure: async (rec) => {
      const row = { id: db.uid('meas'), date: db.todayISO(), ...rec, note: '' };
      await db.put(db.STORES.measurements, row);
      state.measurements.push(row);
      UI.toast('Misurazione salvata.');
      // NIENTE render(): ricostruirebbe anche il modulo dei test qui accanto,
      // cancellando i valori appena misurati. Si svuota il modulo e si
      // sostituisce il solo blocco dello storico.
      document.querySelectorAll('#view form:first-of-type input').forEach(i => { i.value = ''; });
      const hist = document.getElementById('misure-storico');
      if (hist) hist.replaceWith(UI.measureHistory(state.measurements));
    },
    onSaveTests: async (rows) => {
      const date = db.todayISO();
      const recs = rows.map(r => ({ id: db.uid('test'), date, ...r, note: '' }));
      await db.putMany(db.STORES.tests, recs);
      state.tests.push(...recs);
      UI.toast(`${recs.length} valori di test salvati.`);
      render();
    }
  });
}

/* --- DATI ------------------------------------------------------------------ */

function viewData() {
  const root = UI.el('div');
  const counts = { sessioni: state.sessions.length, serie: state.sets.length,
    misure: state.measurements.length, test: state.tests.length };

  root.appendChild(UI.el('section', { class: 'card' }, [
    UI.el('div', { class: 'label', text: 'I tuoi dati' }),
    UI.el('div', { class: 'rows', style: 'margin-top:8px' }, Object.entries(counts).map(([k, v]) =>
      UI.el('div', { class: 'row-item' }, [
        UI.el('div', { class: 'main' }, [UI.el('div', { class: 't', text: k[0].toUpperCase() + k.slice(1) })]),
        UI.el('div', { class: 'val' }, [UI.el('div', { class: 'v num', text: String(v) })])
      ]))),
    UI.el('div', { class: 'note note-ok', style: 'margin-top:12px' },
      'Tutto resta su questo iPhone. Nessun account, nessun server, nessuna telemetria, nessuna richiesta di rete dopo l\'installazione. Nessuno — Anthropic inclusa — vede questi dati.')
  ]));

  /* export */
  root.appendChild(UI.el('section', { class: 'card' }, [
    UI.el('div', { class: 'label', text: 'Esporta' }),
    UI.el('div', { class: 'tiny', style: 'margin:6px 0 12px', text:
      'Il JSON è il backup completo: è l\'unico file che rimette tutto a posto. I CSV servono per analizzarli altrove.' }),
    UI.el('button', { class: 'btn-primary btn-block', type: 'button', text: 'Backup completo (JSON)',
      onclick: async () => { IO.downloadFile(await IO.exportJSON()); await db.setMeta('lastBackupAt', new Date().toISOString()); state.storageWarning = null; UI.toast('Backup generato.'); } }),
    // Un file per tocco: iOS Safari concede un solo download programmatico per
    // gesto dell'utente, quindi tre click() di fila ne salverebbero uno e
    // basta, in silenzio.
    UI.el('div', { class: 'tiny', style: 'margin-top:14px', text: 'CSV per analizzarli altrove — un file per volta:' }),
    ...[['Serie', 0], ['Misure', 1], ['Test', 2], ['Sessioni', 3]].map(([label, i]) =>
      UI.el('button', { class: 'btn-block', type: 'button', style: 'margin-top:8px', text: 'CSV ' + label,
        onclick: async () => { IO.downloadFile((await IO.exportCSV())[i]); UI.toast('CSV ' + label + ' generato.'); } }))
  ]));

  /* import */
  const jsonInput = UI.el('input', { type: 'file', accept: '.json,application/json', class: 'sr-only', id: 'imp-json' });
  const hevyInput = UI.el('input', { type: 'file', accept: '.csv,text/csv', class: 'sr-only', id: 'imp-hevy' });

  jsonInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    e.target.value = '';
    if (state.active) {
      await UI.confirmDialog({ title: 'Prima chiudi la sessione',
        body: ['Stai registrando un allenamento. Ripristinare un backup adesso cancellerebbe le serie appena salvate.'],
        confirmText: 'Ho capito' });
      return;
    }
    try {
      const text = await file.text();
      const check = IO.validateBackup(JSON.parse(text));
      if (!check.valid) { await UI.confirmDialog({ title: 'Backup non valido', body: check.errors, confirmText: 'Ho capito' }); return; }
      const ok = await UI.confirmDialog({
        title: 'Sovrascrivere tutto?',
        body: ['L\'import sostituisce completamente i dati attuali.',
          'Prima di procedere scarico un backup di sicurezza di quello che hai adesso.'],
        confirmText: 'Sovrascrivi', danger: true
      });
      if (!ok) return;
      const res = await IO.importJSON(text, (safety) => { IO.downloadFile(safety); });
      await loadAll();
      UI.toast(`Importate ${res.imported.sets} serie e ${res.imported.sessions} sessioni.`, 4000);
      render();
    } catch (err) {
      await UI.confirmDialog({ title: 'Import fallito', body: [String(err.message || err)], confirmText: 'Ho capito' });
    }
  });

  hevyInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const ok = await UI.confirmDialog({
        title: 'Importare lo storico HEVY?',
        body: ['Non cancella niente: aggiunge le sessioni HEVY marcate come tali.',
          'Gli esercizi che non hanno un corrispondente in DISCOBOLO restano consultabili nello storico ma non alimentano la progressione.'],
        confirmText: 'Importa'
      });
      if (!ok) return;
      const res = await IO.importHevyCSV(text);
      await loadAll();
      render();
      const msg = `${res.sets} serie da ${res.sessions} sessioni. ${res.mapped} mappate sugli esercizi DISCOBOLO.`;
      await UI.confirmDialog({
        title: 'Import HEVY completato',
        body: [msg, res.unmapped.length ? 'Non mappati: ' + res.unmapped.slice(0, 14).join(', ') : 'Tutti gli esercizi sono stati riconosciuti.'],
        confirmText: 'Ho capito'
      });
    } catch (err) {
      await UI.confirmDialog({ title: 'Import HEVY fallito', body: [String(err.message || err)], confirmText: 'Ho capito' });
    }
  });

  root.appendChild(UI.el('section', { class: 'card' }, [
    UI.el('div', { class: 'label', text: 'Importa' }),
    UI.el('div', { class: 'tiny', style: 'margin:6px 0 12px', text: 'Il ripristino da backup sostituisce tutto. L\'import HEVY aggiunge soltanto.' }),
    jsonInput, hevyInput,
    UI.el('button', { class: 'btn-block', type: 'button', text: 'Ripristina da backup JSON', onclick: () => jsonInput.click() }),
    UI.el('button', { class: 'btn-block', type: 'button', style: 'margin-top:10px', text: 'Importa storico HEVY (CSV)', onclick: () => hevyInput.click() })
  ]));

  /* manutenzione */
  root.appendChild(UI.el('section', { class: 'card' }, [
    UI.el('div', { class: 'label', text: 'Manutenzione' }),
    UI.el('button', { class: 'btn-block', type: 'button', style: 'margin-top:10px', text: 'Cerca aggiornamenti dell\'app',
      onclick: async () => {
        if (!('serviceWorker' in navigator)) { UI.toast('Questo browser non supporta gli aggiornamenti offline.'); return; }
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) { UI.toast('Nessuna copia offline installata: sei già sulla versione del sito.'); return; }
        if (reg.waiting) { UI.toast('Aggiornamento pronto: applico e ricarico.'); await applyUpdate(reg.waiting); return; }
        try { await reg.update(); } catch (e) { UI.toast('Serve la rete per cercare aggiornamenti.'); return; }
        if (reg.waiting) { UI.toast('Aggiornamento trovato: applico e ricarico.'); await applyUpdate(reg.waiting); }
        else if (reg.installing) UI.toast('Aggiornamento in scaricamento…');
        else UI.toast('Sei già all\'ultima versione.');
      } }),
    // Due tocchi separati, di proposito: il primo scarica il backup, il secondo
    // cancella. Scaricare e cancellare nello stesso gesto significherebbe
    // cancellare anche quando iOS blocca silenziosamente il download.
    (() => {
      const btn = UI.el('button', { class: 'btn-block btn-danger', type: 'button', style: 'margin-top:10px',
        text: 'Cancella tutti i dati' });
      let armed = false;
      btn.addEventListener('click', async () => {
        if (!armed) {
          IO.downloadFile(await IO.exportJSON());
          await db.setMeta('lastBackupAt', new Date().toISOString());
          armed = true;
          btn.textContent = 'Backup scaricato — tocca per cancellare';
          UI.toast('Controlla di avere il file, poi tocca di nuovo.', 5000);
          setTimeout(() => { if (armed) { armed = false; btn.textContent = 'Cancella tutti i dati'; } }, 60000);
          return;
        }
        const ok = await UI.confirmDialog({
          title: 'Cancellare tutto?',
          body: ['Sessioni, serie, misure e test verranno eliminati da questo dispositivo.',
            'Assicurati di avere davvero il file di backup fra i download: senza, non si torna indietro.'],
          confirmText: 'Cancella tutto', danger: true
        });
        if (!ok) { armed = false; btn.textContent = 'Cancella tutti i dati'; return; }
        await db.clearStores([db.STORES.sessions, db.STORES.sets, db.STORES.measurements, db.STORES.tests]);
        await db.setMeta('rotationIndex', 0);
        await loadAll();
        armed = false; btn.textContent = 'Cancella tutti i dati';
        UI.toast('Dati cancellati.');
        go('#/');
      });
      return btn;
    })()
  ]));

  root.appendChild(UI.el('section', { class: 'card' }, [
    UI.el('div', { class: 'label', text: 'Versione' }),
    UI.el('div', { class: 'rows', style: 'margin-top:8px' }, [
      ['App', 'DISCOBOLO v' + APP_VERSION], ['Programma', 'v' + PROGRAM_VERSION],
      ['Schema dati', 'v' + db.SCHEMA_VERSION]
    ].map(([k, v]) => UI.el('div', { class: 'row-item' }, [
      UI.el('div', { class: 'main' }, [UI.el('div', { class: 't', text: k })]),
      UI.el('div', { class: 'val' }, [UI.el('div', { class: 'k', text: v })])
    ]))),
    UI.el('div', { class: 'tiny', style: 'margin-top:12px', text:
      'Il programma completo, le fonti scientifiche e i protocolli di misurazione sono nella cartella docs/ della repository, non dentro l\'app: sono documenti da leggere una volta, non schermate da consultare in palestra.' })
  ]));

  return root;
}

/* --- promemoria backup ----------------------------------------------------- */

async function maybeRemindBackup() {
  const last = await db.getMeta('lastBackupAt', null);
  const n = state.sets.length;
  if (!last && n > 40) {
    state.storageWarning = { title: 'Esporta ogni tanto',
      body: 'Hai più di 40 serie registrate e nessun backup. Safari può liberare lo spazio di una web app rimasta inattiva a lungo: scarica il JSON dalla scheda Dati.' };
    return;
  }
  if (last) {
    const days = Math.floor((Date.now() - new Date(last)) / 86400000);
    if (days > 30) state.storageWarning = { title: 'Esporta ogni tanto',
      body: `Ultimo backup ${days} giorni fa. Un JSON dalla scheda Dati e sei tranquillo.` };
  }
}

/* --- ONBOARDING ------------------------------------------------------------ */

function renderOnboarding(view) {
  UI.clear(view);
  let step = 0;
  const data = { weightKg: null, calfL: null, calfR: null, forearmL: null, forearmR: null, flags: [] };
  const inputs = {};

  const dots = UI.el('div', { class: 'onb-dots' }, [0, 1, 2].map(i => UI.el('i', { class: i === 0 ? 'on' : '' })));

  const mkNum = (key, label, placeholder) => {
    const inp = UI.el('input', { type: 'text', inputmode: 'decimal', id: 'onb_' + key, placeholder: placeholder || '' });
    inputs[key] = inp;
    return UI.el('div', { class: 'field-group' }, [UI.el('label', { for: 'onb_' + key, text: label }), inp]);
  };

  const steps = [
    UI.el('div', { class: 'onb-step active' }, [
      UI.el('section', { class: 'card' }, [
        UI.el('h2', { style: 'margin-top:0;font-size:26px', text: 'Ciao Davide.' }),
        UI.el('div', { class: 'hint' }, [
          'Questa app conosce già il tuo obiettivo, la tua attrezzatura, la rotazione a sette slot e i tuoi riferimenti storici da HEVY. ',
          'Sa anche che in dodici mesi hai fatto ', UI.el('span', { class: 'strong', text: 'tre sole esposizioni dirette di polpaccio' }),
          ' e che la presa pesante si è fermata a febbraio. Quel buco è il motivo di questo blocco.'
        ]),
        UI.el('div', { class: 'why', style: 'margin-top:14px', text:
          'Restano quattro numeri che non posso dedurre: quanto pesi oggi e quanto misurano polpacci e avambracci. Servono per sapere fra due mesi se il blocco ha funzionato. Due minuti, oppure li salti e li metti dopo.' })
      ]),
      UI.el('div', { class: 'btn-row', style: 'margin-top:14px' }, [
        UI.el('button', { class: 'btn-ghost', type: 'button', text: 'Salta, mi alleno', onclick: () => finish(true) }),
        UI.el('button', { class: 'btn-primary', type: 'button', text: 'Due minuti', onclick: () => setStep(1) })
      ])
    ]),

    UI.el('div', { class: 'onb-step' }, [
      UI.el('section', { class: 'card' }, [
        UI.el('div', { class: 'label', text: 'Misure di partenza' }),
        UI.el('div', { class: 'tiny', style: 'margin:6px 0 14px', text:
          'Metro da sarto, punto più largo, in piedi e rilassato. Segna il punto con una penna: la prossima volta dovrai misurare esattamente lì. La ripetibilità conta più della precisione.' }),
        mkNum('weightKg', 'Peso oggi (kg)', '75'),
        UI.el('div', { class: 'field-group' }, [
          UI.el('label', { text: 'Polpaccio (cm)' }),
          UI.el('div', { class: 'pair' }, [
            UI.el('div', {}, [UI.el('div', { class: 'tiny', text: 'sinistro' }), (inputs.calfL = UI.el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Polpaccio sinistro' }))]),
            UI.el('div', {}, [UI.el('div', { class: 'tiny', text: 'destro' }), (inputs.calfR = UI.el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Polpaccio destro' }))])
          ])
        ]),
        UI.el('div', { class: 'field-group' }, [
          UI.el('label', { text: 'Avambraccio (cm)' }),
          UI.el('div', { class: 'pair' }, [
            UI.el('div', {}, [UI.el('div', { class: 'tiny', text: 'sinistro' }), (inputs.forearmL = UI.el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Avambraccio sinistro' }))]),
            UI.el('div', {}, [UI.el('div', { class: 'tiny', text: 'destro' }), (inputs.forearmR = UI.el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Avambraccio destro' }))])
          ])
        ]),
        UI.el('div', { class: 'tiny', text: 'Puoi lasciare vuoto quello che non hai voglia di misurare adesso.' })
      ]),
      UI.el('div', { class: 'btn-row', style: 'margin-top:14px' }, [
        UI.el('button', { type: 'button', text: 'Indietro', onclick: () => setStep(0) }),
        UI.el('button', { class: 'btn-primary', type: 'button', text: 'Avanti', onclick: () => setStep(2) })
      ])
    ]),

    UI.el('div', { class: 'onb-step' }, [
      UI.el('section', { class: 'card' }, [
        UI.el('div', { class: 'label', text: 'Qualcosa che fa male, adesso?' }),
        UI.el('div', { class: 'tiny', style: 'margin:6px 0 12px', text:
          'Se segnali una zona, gli esercizi che la caricano partono più leggeri e non progrediscono finché non la togli. Puoi cambiarla prima di ogni sessione.' }),
        UI.el('div', { class: 'chips' }, [
          { id: 'achille', label: 'Achille / tendine' }, { id: 'polpaccio', label: 'Polpaccio' },
          { id: 'gomito', label: 'Gomito' }, { id: 'polso', label: 'Polso' },
          { id: 'dita', label: 'Dita / mano' }, { id: 'ginocchio', label: 'Ginocchio' },
          { id: 'schiena', label: 'Schiena bassa' }, { id: 'spalla', label: 'Spalla' }
        ].map(r => UI.el('button', {
          class: 'chip', type: 'button', 'aria-pressed': 'false', text: r.label,
          onclick: (e) => {
            const on = e.currentTarget.getAttribute('aria-pressed') === 'true';
            e.currentTarget.setAttribute('aria-pressed', String(!on));
            data.flags = on ? data.flags.filter(x => x !== r.id) : data.flags.concat(r.id);
          }
        }))),
        UI.el('div', { class: 'note note-ok', style: 'margin-top:16px' },
          'I test di baseline (calf a +5 kg, dead hang, pinch) li trovi nella scheda Misure. Falli quando hai dodici minuti: non servono per iniziare.')
      ]),
      UI.el('div', { class: 'btn-row', style: 'margin-top:14px' }, [
        UI.el('button', { type: 'button', text: 'Indietro', onclick: () => setStep(1) }),
        UI.el('button', { class: 'btn-primary', type: 'button', text: 'Iniziamo', onclick: () => finish(false) })
      ])
    ])
  ];

  function setStep(i) {
    step = i;
    steps.forEach((s, k) => s.classList.toggle('active', k === i));
    dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i));
    view.scrollTop = 0; window.scrollTo(0, 0);
  }

  async function finish(skipped) {
    const num = (k) => {
      const inp = inputs[k]; if (!inp) return null;
      const s = String(inp.value).replace(',', '.').trim();
      const n = Number(s);
      return s === '' || !Number.isFinite(n) ? null : n;
    };
    const rec = skipped ? {} : {
      weightKg: num('weightKg'), calfL: num('calfL'), calfR: num('calfR'),
      forearmL: num('forearmL'), forearmR: num('forearmR')
    };
    if (Object.values(rec).some(v => v != null)) {
      const row = { id: db.uid('meas'), date: db.todayISO(), ...rec, note: 'baseline onboarding' };
      await db.put(db.STORES.measurements, row);
      state.measurements.push(row);
    }
    const profile = { ...SEED_PROFILE, onboarded: true, onboardedAt: new Date().toISOString(), skippedBaseline: !!skipped };
    await db.setMeta('profile', profile);
    await db.setMeta('rotationIndex', 0);
    await db.setMeta('lastFlags', skipped ? [] : data.flags);
    state.profile = profile; state.rotationIndex = 0; state.lastFlags = skipped ? [] : data.flags;
    UI.toast(skipped ? 'Pronto. Le misure le metti quando vuoi.' : 'Baseline salvata.');
    go('#/');
  }

  const box = UI.el('div');
  steps.forEach(s => box.appendChild(s));
  box.appendChild(dots);
  view.appendChild(box);
}

/* --- service worker -------------------------------------------------------- */

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  // boot() è asincrono: quando arriva qui l'evento "load" può essere già
  // passato, e in quel caso un listener non scatterebbe mai. Si registra subito
  // se il documento è pronto, altrimenti si aspetta.
  const start = async () => {
    try {
      // percorso RELATIVO: l'app deve funzionare anche sotto /nomerepo/ su GitHub Pages
      const reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
      state.swRegistration = reg;
      // Un aggiornamento può essere già in attesa da una visita precedente:
      // senza questo controllo "updatefound" non scatterebbe mai più e il
      // pulsante di aggiornamento resterebbe inutile per sempre.
      if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(nw);
        });
      });
    } catch (e) { /* offline al primo avvio: l'app funziona comunque, senza cache */ }
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });

  // Ricarica SOLO se è stato l'utente a chiedere l'aggiornamento. Al primo
  // avvio clients.claim() fa scattare controllerchange su una pagina che non
  // era controllata: ricaricare li' cancellerebbe l'onboarding a metà.
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!state.wantsReload || reloading) return;
    reloading = true;
    location.reload();
  });
}

/** Attiva un aggiornamento già scaricato, chiedendo conferma se si sta allenando. */
async function applyUpdate(worker) {
  if (!worker) return;
  if (state.active) {
    const ok = await UI.confirmDialog({
      title: 'Aggiornare adesso?',
      body: ['Stai registrando una sessione. Aggiornare ricarica l\'app: le serie già salvate restano, quelle scritte e non ancora confermate no.',
        'Puoi aggiornare con calma dopo, dalla scheda Dati.'],
      confirmText: 'Aggiorna ora', danger: true
    });
    if (!ok) return;
  }
  state.wantsReload = true;
  worker.postMessage({ type: 'SKIP_WAITING' });
}

/* L'avviso di aggiornamento non compare durante una sessione: un banner
   toccabile sopra il timer di recupero, con le mani sudate, è un modo sicuro
   di ricaricare l'app a metà serie. L'aggiornamento resta comunque
   disponibile dalla scheda Dati. */
function showUpdateBanner(worker) {
  if (state.active) return;
  if (document.getElementById('upd-banner')) return;
  const b = UI.el('div', { class: 'toast', id: 'upd-banner', role: 'status', style: 'cursor:pointer' },
    ['Nuova versione pronta — tocca per aggiornare']);
  b.addEventListener('click', () => { b.remove(); applyUpdate(worker); });
  document.body.appendChild(b);
  setTimeout(() => { const n = document.getElementById('upd-banner'); if (n) n.remove(); }, 20000);
}

/* --- avvio ----------------------------------------------------------------- */

async function boot() {
  try {
    await db.open();
  } catch (err) {
    const v = $app();
    if (v) {
      UI.clear(v);
      v.appendChild(UI.el('div', { class: 'note note-warn' }, [
        UI.el('div', { class: 'strong', text: 'Il database locale non si apre' }),
        UI.el('div', { text: String(err.message || err) }),
        UI.el('div', { style: 'margin-top:8px', text:
          'Su iPhone succede quasi solo con la Navigazione privata attiva, o con DISCOBOLO aperto in più schede. Chiudi le altre schede e riapri dalla schermata Home.' })
      ]));
    }
    return;
  }
  const p = await db.requestPersistence();
  await loadAll();
  const recovered = await recoverOrphanSessions();
  await maybeRemindBackup();
  if (recovered) state.storageWarning = { title: 'Sessione recuperata', body: recovered };
  if (p.supported && !p.persisted) {
    state.storageWarning = state.storageWarning || { title: 'Esporta ogni tanto',
      body: 'Safari non ha concesso lo storage permanente. Non è un problema immediato, ma esporta il JSON ogni tanto.' };
  }
  registerSW();
  render();
}

window.addEventListener('beforeunload', (e) => {
  if (state.active) { e.preventDefault(); e.returnValue = ''; }
});

boot();
