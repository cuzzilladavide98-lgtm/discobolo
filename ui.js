/* =============================================================================
   DISCOBOLO — ui.js
   Costruzione del DOM. Nessun template engine, nessuna innerHTML con dati
   dell'utente: tutto quello che l'utente scrive passa da textContent.
   ========================================================================== */

import { EXERCISES, ROTATION, REGIONS, TEST_BATTERY } from './program.js';
import * as A from './analytics.js';
import {
  effectiveExercise, effectiveBlocks, isCustomized, candidatesFor, compatibility,
  describeChanges, setParams, replaceExercise, removeExercise, addExercise,
  resetSlot, resetAll
} from './customization.js';

/* --- micro-helper di costruzione ------------------------------------------ */

export function el(tag, props = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'html') n.innerHTML = v;                 // solo per markup nostro, mai per dati utente
    else if (k === 'style') n.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(children)) {
    if (c == null || c === false) continue;
    n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return n;
}

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

export function toast(msg, ms = 2600) {
  // NON toccare l'avviso di aggiornamento: condivide la classe .toast e
  // rimuoverlo qui significherebbe far sparire l'unica via per aggiornare.
  const old = document.querySelector('.toast:not(#upd-banner)'); if (old) old.remove();
  const t = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite', text: msg });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function confirmDialog({ title, body, confirmText = 'Conferma', danger = false }) {
  return new Promise(resolve => {
    const dlg = el('dialog');
    const close = (v) => { try { dlg.close(); } catch (e) {} dlg.remove(); resolve(v); };
    dlg.appendChild(el('h2', { text: title }));
    for (const line of [].concat(body)) dlg.appendChild(el('p', { class: 'hint', text: line }));
    dlg.appendChild(el('div', { class: 'btn-row', style: 'margin-top:16px' }, [
      el('button', { type: 'button', text: 'Annulla', onclick: () => close(false) }),
      el('button', { type: 'button', class: danger ? 'btn-danger' : 'btn-primary', text: confirmText, onclick: () => close(true) })
    ]));
    document.body.appendChild(dlg);
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(false); });
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  });
}

/* --- formattazione --------------------------------------------------------- */

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

export function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MESI[m - 1]} ${y}`;
}
export function relDays(iso, now = new Date()) {
  const n = A.daysAgo(iso, now);
  if (n == null) return 'mai';
  if (n <= 0) return 'oggi';
  if (n === 1) return 'ieri';
  if (n < 30) return n + ' giorni fa';
  return formatDate(iso);
}
export function fmt(n) { return A.trimNum(n); }

export function sparkline(values) {
  const p = A.sparklinePath(values);
  if (!p) return null;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 30');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'spark');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', p);
  svg.appendChild(path);
  return svg;
}

/** Freccia + parola: il verso non è comunicato dal solo colore. */
export function trendBadge(tr) {
  const cls = tr.direction === 'up' ? 'up' : tr.direction === 'down' ? 'down' : 'flat';
  return el('span', { class: 'tiny ' + cls, text: `${A.ARROW[tr.direction]} ${tr.label}` });
}

/* --- descrizione della prescrizione --------------------------------------- */

export function targetText(item) {
  const t = item.target, ex = item.exercise, p = ex.prescription;
  const bits = [];
  if (t.weightKg != null && t.weightKg > 0) bits.push(fmt(t.weightKg) + ' kg');
  if (t.reps != null) bits.push(t.reps + ' rip');
  if (t.seconds != null && ex.progression.type !== 'load') bits.push(A.formatSeconds(t.seconds));
  if (t.meters != null) bits.push(t.meters + ' m');
  let core = bits.length ? bits.join(' × ') : 'esecuzione libera';
  if (ex.progression.type === 'load') core += ` — ${p.reps} tenute da ${p.holdSeconds}s`;
  return `${item.sets} serie × ${core}`;
}

export function lastText(item) {
  if (!item.last) return 'nessuno storico';
  const side = item.last.side ? ` (${item.last.side === 'L' ? 'SX' : 'DX'}, lato guida)` : '';
  return `${A.formatPerf(item.last, item.exercise)}${side} · ${relDays(item.last.date)}`;
}

/* --- HOME ------------------------------------------------------------------ */

export function renderHome(ctx) {  // eslint-disable-line complexity
  const { plan, calf, grip, cons, test, onStart, onGoto, storageWarning, resuming } = ctx;
  const slot = plan.slot;
  const root = el('div');

  // L'avviso NON va sopra la sessione: la prima cosa che si vede deve restare
  // "cosa faccio adesso". Viene inserito subito dopo la scheda della sessione.
  const warning = storageWarning ? (() => {
    const w = typeof storageWarning === 'string'
      ? { title: 'Esporta ogni tanto', body: storageWarning } : storageWarning;
    return el('div', { class: 'note note-warn', style: 'margin-top:12px' }, [
      el('div', { class: 'strong', text: w.title }),
      el('div', { text: w.body })
    ]);
  })() : null;

  /* prossima sessione */
  const card = el('section', { class: 'card next-slot' }, [
    el('div', { class: 'kicker' }, [
      el('span', { class: 'pill pill-sanguigna', text: slot.priority }),
      el('span', { class: 'label', text: `Rotazione ${slot.id} di 07` })
    ]),
    el('h2', { text: slot.title }),
    el('div', { class: 'meta', text: plan.items.map(i => i.exercise.short).join(' · ') }),
    el('div', { class: 'tiny', style: 'margin:6px 0 14px', text: `≈ ${plan.estimatedMinutes} minuti · ${plan.items.length} esercizi · ${slot.subtitle}` }),
    el('button', { class: 'btn-primary btn-huge', type: 'button', onclick: onStart,
      text: resuming ? 'Riprendi' : 'Inizia' }),
    resuming ? el('div', { class: 'tiny', style: 'margin-top:8px;text-align:center',
      text: 'Sessione già aperta: riprendi da dove eri.' }) : null,
    // La modifica sta qui, accanto a quello che stai per fare: e' il momento
    // in cui uno guarda la lista e pensa "questo oggi non lo faccio".
    el('button', { class: 'btn-ghost btn-block', type: 'button', style: 'margin-top:10px',
      onclick: () => onGoto('#/modifica'),
      text: slot.customized ? 'Modifica allenamento · modificato da te' : 'Modifica allenamento' }),
    el('div', { class: 'rotation-strip', 'aria-hidden': 'true' },
      ROTATION.map((s, i) => el('div', {
        class: 'dot' + (s.id === slot.id ? ' now' : (i < ctx.plan.rotationIndex ? ' done' : '')),
        text: s.id
      }))),
    el('div', { class: 'tiny', style: 'margin-top:10px', text: slot.intent })
  ]);
  root.appendChild(card);
  if (warning) root.appendChild(warning);

  if (cons.daysSinceLast != null && cons.daysSinceLast > 6) {
    root.appendChild(el('div', { class: 'note note-act', style: 'margin-top:12px' },
      `Ultima sessione ${relDays(cons.lastSessionDate)}. La rotazione non è un calendario: riprendi da qui, non sei indietro di niente.`));
  }

  /* stato dei due focus */
  const grid = el('section', { class: 'status-grid' });
  grid.appendChild(focusCard({
    title: 'Polpacci', onClick: () => onGoto('#/polpacci'),
    value: fmt(calf.weeklySets), unit: 'serie/sett.',
    detail: dosageLabel(calf.weeklySets, calf.target),
    series: A.stepSeries(calf.heavyExercise || EXERCISES['calf-standing-deficit'], calf.heavy),
    trend: calf.performanceTrend
  }));
  grid.appendChild(focusCard({
    title: 'Presa', onClick: () => onGoto('#/presa'),
    value: fmt(grip.weeklySets), unit: 'serie/sett.',
    detail: grip.coldQualities.length
      ? `${grip.coldQualities.length} qualità ferme da 3+ settimane`
      : 'tutte le qualità attive',
    series: (grip.qualities.find(q => q.key === 'sostegno-sbarra') || { steps: [] }).steps,
    trend: (grip.qualities.find(q => q.key === 'sostegno-sbarra') || {}).trend || { direction: 'unknown', label: '' }
  }));
  root.appendChild(grid);

  /* retest */
  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: test.isBaseline ? 'Baseline' : 'Test N=1' }),
    el('div', { class: 'strong', style: 'font-size:18px;margin-top:3px', text: test.label }),
    el('div', { class: 'tiny', style: 'margin-top:4px', text: test.isBaseline
      ? 'Senza un punto di partenza non sapremo se il blocco ha funzionato. Sono 12 minuti, una volta.'
      : test.lastTestDate ? `Ultimo test: ${formatDate(test.lastTestDate)} · ${test.sessionsSince} sessioni fa` : '' }),
    el('button', {
      class: test.due ? 'btn-primary btn-block' : 'btn-block', type: 'button',
      style: 'margin-top:12px', onclick: () => onGoto('#/misure'),
      text: test.due ? (test.isBaseline ? 'Registra la baseline' : 'Esegui il retest') : 'Vedi misure e test'
    })
  ]));

  /* costanza */
  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: 'Ultimi 28 giorni' }),
    el('div', { class: 'row-item', style: 'border-top:0' }, [
      el('div', { class: 'main' }, [el('div', { class: 't', text: 'Sessioni completate' })]),
      el('div', { class: 'val' }, [el('div', { class: 'v num', text: String(cons.count) }),
        el('div', { class: 'k', text: fmt(cons.perWeek) + '/sett.' })])
    ]),
    el('div', { class: 'row-item' }, [
      el('div', { class: 'main' }, [el('div', { class: 't', text: 'Esposizioni polpaccio' })]),
      el('div', { class: 'val' }, [el('div', { class: 'v num', text: String(calf.exposures28) })])
    ]),
    el('div', { class: 'row-item', style: 'border-bottom:0' }, [
      el('div', { class: 'main' }, [el('div', { class: 't', text: 'Esposizioni presa' })]),
      el('div', { class: 'val' }, [el('div', { class: 'v num', text: String(grip.exposures28) })])
    ])
  ]));

  return root;
}

function dosageLabel(perWeek, target) {
  if (perWeek < target.min) return `sotto la dose utile (obiettivo ${target.good})`;
  if (perWeek <= target.max) return `nella finestra utile (${target.min}–${target.max})`;
  return `oltre la finestra: più volume non aggiunge`;
}

function focusCard({ title, value, unit, detail, series, trend: tr, onClick }) {
  const c = el('div', { class: 'card stat', role: 'button', tabindex: '0', 'aria-label': `${title}: ${value} ${unit}. ${detail}` });
  c.appendChild(el('div', { class: 'label', text: title }));
  c.appendChild(el('div', { class: 'v num', text: value }));
  c.appendChild(el('div', { class: 'u', text: unit }));
  c.appendChild(el('div', { class: 'd', text: detail }));
  if (tr && tr.direction !== 'unknown') c.appendChild(el('div', { style: 'margin-top:4px' }, [trendBadge(tr)]));
  const sp = sparkline(series || []);
  if (sp) c.appendChild(sp);
  const go = () => onClick && onClick();
  c.addEventListener('click', go);
  c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  return c;
}

/* --- CHECK-IN PRIMA DELLA SESSIONE ---------------------------------------- */

export function renderReadiness({ slot, onConfirm, onCancel }) {
  let readiness = 'medio';
  const flags = new Set();
  const root = el('div');

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: `Rotazione ${slot.id}` }),
    el('h2', { style: 'margin:4px 0 12px;font-size:24px', text: slot.title }),
    el('div', { class: 'label', style: 'margin-bottom:8px', text: 'Come stai oggi?' }),
    el('div', { class: 'chips' }, [
      ['pronto', 'Pronto'], ['medio', 'Nella media'], ['scarico', 'Scarico']
    ].map(([v, label]) => el('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(v === 'medio'), dataset: { r: v }, text: label,
      onclick: (e) => {
        readiness = v;
        root.querySelectorAll('.chip[data-r]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.r === v)));
      }
    }))),
    el('hr', { class: 'rule' }),
    el('div', { class: 'label', style: 'margin-bottom:4px', text: 'Qualcosa che fa male?' }),
    el('div', { class: 'tiny', style: 'margin-bottom:9px', text: 'Facoltativo. Se lo segnali, oggi quella zona non progredisce.' }),
    el('div', { class: 'chips' }, REGIONS.map(r => el('button', {
      class: 'chip', type: 'button', 'aria-pressed': 'false', text: r.label,
      onclick: (e) => {
        const on = e.currentTarget.getAttribute('aria-pressed') === 'true';
        e.currentTarget.setAttribute('aria-pressed', String(!on));
        if (on) flags.delete(r.id); else flags.add(r.id);
      }
    })))
  ]));

  root.appendChild(el('div', { class: 'btn-row sticky-actions' }, [
    el('button', { type: 'button', text: 'Indietro', onclick: onCancel }),
    el('button', { class: 'btn-primary', type: 'button', text: 'Vai',
      onclick: () => onConfirm({ readiness, flags: Array.from(flags) }) })
  ]));
  return root;
}

/* --- SESSIONE: una cosa alla volta ---------------------------------------- */

/** RIR gia' registrato per un esercizio in questa sessione, se c'e'. */
function ctxRir(entries, exerciseId) {
  const list = entries.get(exerciseId) || [];
  const withRir = list.find(l => l.rir != null);
  return withRir ? withRir.rir : null;
}

export function renderSession(ctx) {
  const { plan, index, entries, onLog, onUnlog, onNav, onFinish, onAbort, onRir, restTimer } = ctx;
  const ctxEntries = entries;
  const item = plan.items[index];
  const ex = item.exercise;
  const root = el('div');

  /* barra di avanzamento */
  const doneCount = plan.items.filter(it => (entries.get(it.exerciseId) || []).length > 0).length;
  root.appendChild(el('div', {}, [
    el('div', { class: 'label', text: `${plan.slot.id} · ${plan.slot.title} — esercizio ${index + 1} di ${plan.items.length}` }),
    el('div', { class: 'progress-bar' }, [el('i', { style: `width:${Math.round((doneCount / plan.items.length) * 100)}%` })])
  ]));

  /* scheda esercizio */
  const card = el('section', { class: 'card', style: 'margin-top:12px' });
  card.appendChild(el('div', { class: 'exercise-head' }, [
    el('h2', { text: item.useAlt && ex.alt ? ex.alt.name : ex.name }),
    item.tag ? el('span', { class: 'pill pill-sanguigna', text: item.tag }) : null,
    item.optional ? el('span', { class: 'pill pill-ink', text: 'extra' }) : null
  ]));
  if (item.useAlt && ex.alt) {
    card.appendChild(el('div', { class: 'note note-warn', style: 'margin:10px 0' }, [
      el('div', { class: 'strong', text: 'Variante di oggi: ' + ex.alt.name }),
      el('div', { text: ex.alt.note })
    ]));
  }

  // La prescrizione viene per prima: è l'unica cosa che serve sapere adesso.
  // Il tempo di esecuzione È l'esercizio, quindi non è una nota a pie' di
  // pagina: sta in chiaro, alla stessa taglia del resto del testo utile.
  const pres = el('div', { class: 'prescription' }, [
    el('div', { class: 'label', text: 'Oggi' }),
    el('div', { class: 'big num', text: targetText(item) }),
    ex.prescription.tempo
      ? el('div', { class: 'hint', style: 'margin-top:5px' }, [
        ex.prescription.tempo,
        ex.prescription.rir ? ` · lascia ${ex.prescription.rir[0]}–${ex.prescription.rir[1]} nel serbatoio` : null
      ]) : null,
    el('div', { class: 'reason ' + item.mode, text: item.reason }),
    item.onRamp ? el('div', { class: 'tiny', style: 'margin-top:4px', text: 'Serie ridotta: le prime esposizioni servono a far tollerare il carico ai tessuti.' }) : null
  ]);
  card.appendChild(pres);
  card.appendChild(el('div', { class: 'tiny' }, [el('span', { class: 'label', text: 'Precedente: ' }), lastText(item)]));

  /* righe di registrazione */
  card.appendChild(el('hr', { class: 'rule' }));
  const sides = ex.unilateral ? ['L', 'R'] : [null];
  const rows = el('div');
  for (let s = 0; s < item.sets; s++) {
    for (const side of sides) {
      rows.appendChild(setRow({ item, setIndex: s, side, entries, onLog, onUnlog }));
    }
  }
  card.appendChild(rows);

  if (ex.prescription.rir) {
    const scelte = [
      { v: 0, label: '0–1', hint: 'ero al limite' },
      { v: 2, label: '2–3', hint: 'come previsto' },
      { v: 4, label: '4+', hint: 'troppo facile' }
    ];
    const box = el('div', { style: 'margin-top:14px' }, [
      el('div', { class: 'label', style: 'margin-bottom:6px', text: 'Quante ripetizioni ti restavano? (facoltativo)' }),
      el('div', { class: 'chips rir-row' }, scelte.map(c => el('button', {
        class: 'chip rir', type: 'button',
        'aria-pressed': String(ctxRir(ctxEntries, ex.id) === c.v),
        'aria-label': `${c.label} ripetizioni di riserva, ${c.hint}`,
        onclick: (e) => {
          const on = e.currentTarget.getAttribute('aria-pressed') === 'true';
          box.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', 'false'));
          if (!on) e.currentTarget.setAttribute('aria-pressed', 'true');
          onRir(ex.id, on ? null : c.v);
        }
      }, [
        el('span', { class: 'v', text: c.label }),
        el('span', { class: 'h', text: c.hint })
      ])))
    ]);
    card.appendChild(box);
  }

  card.appendChild(el('details', { style: 'margin-top:12px' }, [
    el('summary', { class: 'label', style: 'min-height:44px;display:flex;align-items:center', text: 'Come si esegue, e perché' }),
    el('div', { class: 'why', style: 'margin:8px 0 10px', text: ex.why }),
    (ex.cues && ex.cues.length) ? el('ul', { class: 'cues' }, ex.cues.map(c => el('li', { text: c }))) : null
  ]));
  if (ex.alt && !item.useAlt) {
    card.appendChild(el('details', {}, [
      el('summary', { class: 'label', style: 'min-height:44px;display:flex;align-items:center', text: 'Alternativa' }),
      el('div', { class: 'hint' }, [el('span', { class: 'strong', text: ex.alt.name + ' — ' }), ex.alt.note])
    ]));
  }
  root.appendChild(card);

  // Slot stabile per il timer: viene riempito da app.js senza ricostruire la
  // pagina, così registrare una serie non fa perdere lo scorrimento ne' i
  // valori digitati nelle altre righe.
  root.appendChild(el('div', { id: 'timer-slot' }, restTimer ? [restTimer] : []));

  root.appendChild(el('div', { class: 'btn-row', style: 'margin-top:14px' }, [
    el('button', { type: 'button', text: '← Prec.', disabled: index === 0, onclick: () => onNav(index - 1) }),
    index < plan.items.length - 1
      ? el('button', { class: 'btn-primary', type: 'button', text: 'Avanti →', onclick: () => onNav(index + 1) })
      : el('button', { class: 'btn-primary', type: 'button', text: 'Chiudi sessione', onclick: onFinish })
  ]));

  // Un solo modo per uscire prima della fine. La fila di scorciatoie che c'era
  // qui duplicava "Prec./Avanti" e occupava lo spazio senza aggiungere niente.
  root.appendChild(el('button', {
    class: 'btn-ghost btn-block', type: 'button', style: 'margin-top:14px',
    text: 'Chiudi qui', onclick: onAbort
  }));

  return root;
}

export function setRow(ctx) {
  const { item, setIndex, side, entries, onLog, onUnlog } = ctx;
  const ex = item.exercise;
  const logged = entries.get(ex.id) || [];
  const existing = logged.find(l => l.setIndex === setIndex && (l.side || null) === (side || null));
  const done = !!existing;
  const key = `${ex.id}|${setIndex}|${side || ''}`;
  const row = el('div', { class: 'set-row' + (done ? ' done' : ''), dataset: { key } });

  // Sostituisce SOLO questa riga dopo un'operazione, senza toccare il resto.
  const swap = () => {
    const fresh = setRow(ctx);
    if (!row.isConnected) return fresh;
    row.replaceWith(fresh);
    // Dopo il salvataggio lo stesso pulsante, nella stessa posizione, diventa
    // "annulla". Un secondo tocco involontario cancellerebbe la serie appena
    // registrata: per 800 ms non risponde.
    const t = fresh.querySelector('.tick');
    if (t) { t.disabled = true; setTimeout(() => { t.disabled = false; }, 800); }
    return fresh;
  };

  row.appendChild(el('div', { class: 'idx' }, [
    `S${setIndex + 1}`, side ? ' ' : null,
    side ? el('span', { class: 'side-tag', text: side === 'L' ? 'SX' : 'DX' }) : null
  ]));

  const fields = {};
  const metrics = ex.progression.type === 'load' ? ['weightKg', 'seconds'] : ex.metrics;
  // Una corsa da 25 minuti non si scrive "1500": quando la durata prevista è
  // lunga il campo passa ai minuti e la conversione la fa l'app.
  // Sopra i cinque minuti il campo passa ai minuti e la conversione la fa
  // l'app. Sotto no: "1.7 min" per una respirazione da 100 secondi sarebbe un
  // calcolo a mente, e contraddirebbe il bersaglio scritto due righe sopra.
  const inMinutes = m => m === 'seconds' && Number(item.target.seconds) >= 300;

  for (const m of metrics) {
    const asMin = inMinutes(m);
    const unit = m === 'weightKg' ? 'kg' : m === 'reps' ? 'rip' : m === 'seconds' ? (asMin ? 'min' : 's') : 'm';
    let val = existing ? existing[m] : (item.target[m] != null ? item.target[m] : '');
    if (asMin && val !== '' && val != null) val = Math.round((Number(val) / 60) * 10) / 10;
    const input = el('input', {
      type: 'text', inputmode: 'decimal', enterkeyhint: 'done',
      value: val === null || val === undefined ? '' : String(val),
      'aria-label': `${ex.name}, serie ${setIndex + 1}${side ? ', lato ' + (side === 'L' ? 'sinistro' : 'destro') : ''}, ${unit}`,
      disabled: done
    });
    input.addEventListener('focus', () => input.select());
    fields[m] = input;
    input.dataset.minutes = asMin ? '1' : '';
    row.appendChild(el('div', { class: 'field' }, [input, el('span', { class: 'unit', text: unit })]));
  }

  const tick = el('button', {
    class: 'tick', type: 'button',
    'aria-label': done ? 'Annulla questa serie' : 'Registra questa serie',
    text: done ? '↺' : '✓'
  });
  tick.addEventListener('click', async () => {
    if (tick.disabled) return;
    tick.disabled = true;                       // niente doppio salvataggio da doppio tocco
    try {
      if (done) await onUnlog(ex.id, setIndex, side);
      else {
        const values = {};
        for (const [m, inp] of Object.entries(fields)) {
          const raw = String(inp.value).replace(',', '.').trim();
          let v = raw === '' ? null : Number(raw);
          if (v != null && !Number.isFinite(v)) v = null;
          if (v != null && inp.dataset.minutes === '1') v = Math.round(v * 60);
          values[m] = v;
        }
        await onLog(ex.id, setIndex, side, values);
      }
      swap();
    } catch (err) {
      tick.disabled = false;
      toast('Non sono riuscito a salvare: ' + (err && err.message ? err.message : err), 4000);
    }
  });
  row.appendChild(tick);
  return row;
}

/** Aggiorna la barra di avanzamento senza ricostruire la sessione. */
export function updateSessionProgress(plan, entries) {
  const bar = document.querySelector('.progress-bar i');
  if (!bar) return;
  const done = plan.items.filter(it => (entries.get(it.exerciseId) || []).length > 0).length;
  bar.style.width = Math.round((done / plan.items.length) * 100) + '%';
}

/* --- FOCUS POLPACCI -------------------------------------------------------- */

export function renderCalf(calf) {
  const root = el('div');

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: 'Dose diretta, ultimi 28 giorni' }),
    el('div', { class: 'v num', style: 'font-size:34px;font-weight:700', text: fmt(calf.weeklySets) }),
    el('div', { class: 'u', text: 'serie dirette a settimana' }),
    doseBar(calf.weeklySets, calf.target),
    el('div', { class: 'tiny', style: 'margin-top:8px', text:
      'La finestra 6–12 viene dalla letteratura sul volume per il tricipite surale: sopra le ~9–12 serie settimanali i guadagni aggiuntivi diventano trascurabili. Camminata, corsa e slitta NON sono contate: sono esposizione, non dose diretta.' }),
    el('div', { class: 'tiny', style: 'margin-top:6px' }, [
      el('span', { class: 'label', text: 'Ultimo lavoro diretto: ' }), relDays(calf.lastExposure)
    ])
  ]));

  root.appendChild(qualityCard('Gastrocnemio — pesante', calf.heavy, EXERCISES['calf-standing-deficit'],
    'Ginocchio esteso, su rialzo, con pausa in allungamento: la variante con l\'effetto meglio documentato.'));
  root.appendChild(qualityCard('Soleo', calf.soleus, EXERCISES['calf-seated-barbell'],
    'Ginocchio flesso. Il soleo non cresce dal lavoro in piedi quanto il gastrocnemio: gli serve il suo slot.'));
  root.appendChild(qualityCard('Gastrocnemio — metabolico', calf.metabolic, EXERCISES['calf-metabolic'],
    'Serie lunghe a corpo libero: volume senza carico aggiuntivo sul tendine.'));
  root.appendChild(qualityCard('Tendine d\'Achille', calf.tendon, EXERCISES['achilles-iso'],
    'Isometrie brevi ad alta tensione. Il tendine risponde alla tensione, non al volume.'));
  root.appendChild(qualityCard('Tibiale anteriore', calf.tibialis, EXERCISES['tibialis-raise'],
    'Bilanciamento della caviglia. Prove dirette limitate, costo bassissimo.'));

  root.appendChild(testCard('Test N=1 · polpacci', calf.tests || []));

  /* circonferenza */
  const c = calf.circumference;
  const card = el('section', { class: 'card' }, [el('div', { class: 'label', text: 'Circonferenza polpaccio' })]);
  if (!c.last) {
    card.appendChild(el('div', { style: 'margin-top:6px' }, [
      el('div', { class: 'hint', text: 'Nessuna misura registrata. Senza un punto di partenza non sapremo se questo blocco ha funzionato.' }),
      el('a', { class: 'btn btn-block', href: '#/misure', style: 'margin-top:10px', text: 'Prendi le misure' })
    ]));
  } else {
    card.appendChild(el('div', { class: 'status-grid', style: 'margin-top:10px' }, [
      sideStat('Sinistro', c.last.L, c.trendL, c.series.map(s => s.L)),
      sideStat('Destro', c.last.R, c.trendR, c.series.map(s => s.R))
    ]));
    if (c.asymmetryCm != null) {
      const abs = Math.abs(c.asymmetryCm);
      card.appendChild(el('div', { class: 'note ' + (abs >= 1 ? 'note-warn' : 'note-ok'), style: 'margin-top:12px' },
        abs < 0.5
          ? `Differenza ${fmt(abs)} cm: dentro l'errore di misura. Nessuna asimmetria da inseguire.`
          : `Differenza ${fmt(abs)} cm a favore del ${c.asymmetryCm > 0 ? 'destro' : 'sinistro'}. Il motore fa già progredire il lato più debole: non aggiungere serie extra da solo.`));
    }
    card.appendChild(el('div', { class: 'tiny', style: 'margin-top:8px', text: `Ultima misura: ${formatDate(c.last.date)}` }));
  }
  root.appendChild(card);
  return root;
}

function doseBar(value, target) {
  const scale = target.max * 1.4;                       // fondo scala
  const pc = v => Math.max(0, Math.min(100, (v / scale) * 100));
  return el('div', { style: 'margin-top:10px' }, [
    el('div', { class: 'dose', role: 'img',
      'aria-label': `${value} serie dirette a settimana; finestra utile da ${target.min} a ${target.max}` }, [
      el('span', { class: 'win', style: `left:${pc(target.min)}%;width:${pc(target.max) - pc(target.min)}%` }),
      el('span', { class: 'now', style: `width:${pc(value)}%` }),
      el('span', { class: 'mark', style: `left:${pc(target.good)}%` })
    ]),
    el('div', { class: 'dose-scale' }, [
      el('span', { class: 'tiny', text: '0' }),
      el('span', { class: 'tiny', text: `finestra utile ${target.min}–${target.max} · obiettivo ${target.good}` }),
      el('span', { class: 'tiny', text: String(Math.round(scale)) })
    ])
  ]);
}

function sideStat(label, value, tr, series) {
  return el('div', { class: 'stat' }, [
    el('div', { class: 'label', text: label }),
    el('div', { class: 'v num', text: value != null ? fmt(value) : '—' }),
    el('div', { class: 'u', text: 'cm' }),
    tr && tr.direction !== 'unknown' ? trendBadge(tr) : null,
    sparkline(series || [])
  ]);
}

/** Chiude il ciclo N=1: baseline, ultimo retest, differenza. Niente stime. */
export function testCard(title, tests) {
  const card = el('section', { class: 'card' }, [el('div', { class: 'label', text: title })]);
  if (!tests.length) {
    card.appendChild(el('div', { style: 'margin-top:6px' }, [
      el('div', { class: 'hint', text: 'Nessun test registrato. È il confronto fra baseline e retest che dice se il blocco ha funzionato: senza, restano solo impressioni.' }),
      el('a', { class: 'btn btn-block', href: '#/misure', style: 'margin-top:10px', text: 'Registra la baseline' })
    ]));
    return card;
  }
  const rows = el('div', { class: 'rows', style: 'margin-top:8px' });
  for (const t of tests) {
    const soloBaseline = t.count < 2;
    rows.appendChild(el('div', { class: 'row-item' }, [
      el('div', { class: 'main' }, [
        el('div', { class: 't', text: t.name + (t.sideLabel ? ' · ' + t.sideLabel : '') }),
        el('div', { class: 's', text: soloBaseline
          ? `baseline ${fmt(t.baseline)} ${t.unit} · ${formatDate(t.baselineDate)}`
          : `da ${fmt(t.baseline)} a ${fmt(t.latest)} ${t.unit} · ${t.count} misure` })
      ]),
      el('div', { class: 'val' }, [
        el('div', { class: 'v num', text: soloBaseline ? fmt(t.baseline) : (t.delta > 0 ? '+' : '') + fmt(t.delta) }),
        el('div', { class: 'k ' + (soloBaseline ? '' : t.direction),
          text: soloBaseline ? t.unit : `${A.ARROW[t.direction]} ${t.unit}` })
      ])
    ]));
  }
  card.appendChild(rows);
  card.appendChild(el('div', { class: 'tiny', style: 'margin-top:8px', text:
    'Differenza fra il primo valore registrato e l\'ultimo. Il primo retest misura anche quanto sei diventato bravo a fare il test: il secondo è il primo davvero informativo.' }));
  return card;
}

function qualityCard(title, series, ex, note) {
  const last = series.length ? series[series.length - 1] : null;
  const steps = ex ? A.stepSeries(ex, series) : [];
  const tr = A.trend(steps);
  const card = el('section', { class: 'card' }, [
    el('div', { class: 'label', text: title }),
    el('div', { class: 'row-item', style: 'border-top:0;border-bottom:0;padding-bottom:4px' }, [
      el('div', { class: 'main' }, [
        el('div', { class: 't', text: last ? A.formatPerf(last, ex) : 'mai registrato' }),
        el('div', { class: 's', text: last ? `${relDays(last.date)} · ${series.length} esposizioni` : 'comparirà dopo la prima sessione' })
      ]),
      el('div', { class: 'val' }, [tr.direction !== 'unknown' ? trendBadge(tr) : el('span', { class: 'tiny flat', text: '· pochi dati' })])
    ]),
    note ? el('div', { class: 'tiny', text: note }) : null
  ]);
  const sp = sparkline(steps);
  if (sp) card.appendChild(sp);
  return card;
}

/* --- FOCUS PRESA ----------------------------------------------------------- */

export function renderGrip(grip) {
  const root = el('div');

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: 'La presa non è una qualità sola' }),
    el('div', { class: 'hint', style: 'margin-top:6px', text:
      'Sostegno, pizzico, polso e resistenza si allenano in modo diverso e trasferiscono poco l\'una all\'altra. Per questo qui non trovi un punteggio unico che le riassuma: trovi cinque prestazioni reali, ognuna con la sua unità di misura.' }),
    el('details', { style: 'margin-top:8px' }, [
      el('summary', { class: 'tiny', style: 'min-height:40px;display:flex;align-items:center', text: 'Come leggo la tendenza' }),
      el('div', { class: 'tiny', text:
        'La freccia confronta i passi di progressione, non un punteggio inventato: un passo è un incremento che il motore avrebbe proposto (una ripetizione, cinque secondi, dieci metri, o un incremento di carico). Sotto mezzo passo di differenza è rumore, e la tendenza resta stabile. Formula in docs/DATA_MODEL.md.' })
    ])
  ]));

  if (grip.coldQualities.length) {
    root.appendChild(el('div', { class: 'note note-warn', style: 'margin-top:12px' }, [
      el('div', { class: 'strong', text: 'Ferme da più di tre settimane' }),
      el('div', { text: grip.coldQualities.join(' · ') })
    ]));
  }

  for (const q of grip.qualities) {
    const card = el('section', { class: 'card' }, [
      el('div', { class: 'label', text: q.label }),
      el('div', { class: 'row-item', style: 'border-top:0;border-bottom:0' }, [
        el('div', { class: 'main' }, [
          el('div', { class: 't', text: q.lastText }),
          el('div', { class: 's', text: q.last ? `${relDays(q.last.date)} · ${q.series.length} esposizioni` : 'mai registrato' })
        ]),
        el('div', { class: 'val' }, [q.trend.direction !== 'unknown' ? trendBadge(q.trend) : el('span', { class: 'tiny flat', text: '· pochi dati' })])
      ]),
      q.exercise ? el('div', { class: 'tiny', text: q.exercise.why }) : null
    ]);
    const sp = sparkline(q.steps);
    if (sp) card.appendChild(sp);
    root.appendChild(card);
  }

  root.appendChild(testCard('Test N=1 · presa', grip.tests || []));

  const c = grip.circumference;
  const card = el('section', { class: 'card' }, [el('div', { class: 'label', text: 'Circonferenza avambraccio' })]);
  if (!c.last) card.appendChild(el('div', { style: 'margin-top:6px' }, [
    el('div', { class: 'hint', text: 'Nessuna misura dell\'avambraccio registrata.' }),
    el('a', { class: 'btn btn-block', href: '#/misure', style: 'margin-top:10px', text: 'Prendi le misure' })
  ]));
  else {
    card.appendChild(el('div', { class: 'status-grid', style: 'margin-top:10px' }, [
      sideStat('Sinistro', c.last.L, A.trend(c.series.map(s => s.L)), c.series.map(s => s.L)),
      sideStat('Destro', c.last.R, A.trend(c.series.map(s => s.R)), c.series.map(s => s.R))
    ]));
    if (c.asymmetryCm != null && Math.abs(c.asymmetryCm) >= 0.5) {
      card.appendChild(el('div', { class: 'note note-warn', style: 'margin-top:12px' },
        `Differenza ${fmt(Math.abs(c.asymmetryCm))} cm. Nel lavoro unilaterale la progressione segue già il lato più debole.`));
    }
    card.appendChild(el('div', { class: 'tiny', style: 'margin-top:8px', text: `Ultima misura: ${formatDate(c.last.date)}` }));
  }
  root.appendChild(card);
  return root;
}

/* --- MISURE E TEST --------------------------------------------------------- */

export function renderMeasures({ measurements, tests, testState, onSaveMeasure, onSaveTests }) {
  const root = el('div');
  const last = measurements.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).pop() || null;

  /* misure */
  const form = el('form', { class: 'card', novalidate: true });
  form.appendChild(el('div', { class: 'label', text: 'Nuova misurazione' }));
  form.appendChild(el('div', { class: 'tiny', style: 'margin:6px 0 12px', text:
    'Al mattino, prima di allenarti. Segna con una penna il punto più largo del polpaccio e dell\'avambraccio la prima volta e usa sempre quello: il protocollo ripetibile conta più della precisione assoluta.' }));

  // NIENTE precompilazione col valore precedente: salvare per abitudine
  // creerebbe una misura di oggi identica a quella di un mese fa, cioe' un
  // dato finto nella sola serie che questa app esiste per seguire.
  const f = {};
  const prevLine = (key) => (last && last[key] != null)
    ? el('div', { class: 'tiny', style: 'margin-top:3px', text: `ultima: ${fmt(last[key])} · ${formatDate(last.date)}` })
    : null;
  const mkField = (key, label, unit) => {
    const inp = el('input', { type: 'text', inputmode: 'decimal', id: 'm_' + key });
    f[key] = inp;
    return el('div', {}, [el('label', { for: 'm_' + key, text: `${label} (${unit})` }), inp, prevLine(key)]);
  };
  form.appendChild(el('div', { class: 'field-group' }, [mkField('weightKg', 'Peso', 'kg')]));
  form.appendChild(el('div', { class: 'field-group' }, [
    el('label', { text: 'Polpaccio (cm)' }),
    el('div', { class: 'pair' }, [
      el('div', {}, [el('div', { class: 'tiny', text: 'sinistro' }), (f.calfL = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Polpaccio sinistro in cm' })), prevLine('calfL')]),
      el('div', {}, [el('div', { class: 'tiny', text: 'destro' }), (f.calfR = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Polpaccio destro in cm' })), prevLine('calfR')])
    ])
  ]));
  form.appendChild(el('div', { class: 'field-group' }, [
    el('label', { text: 'Avambraccio (cm)' }),
    el('div', { class: 'pair' }, [
      el('div', {}, [el('div', { class: 'tiny', text: 'sinistro' }), (f.forearmL = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Avambraccio sinistro in cm' })), prevLine('forearmL')]),
      el('div', {}, [el('div', { class: 'tiny', text: 'destro' }), (f.forearmR = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Avambraccio destro in cm' })), prevLine('forearmR')])
    ])
  ]));
  form.appendChild(el('button', { class: 'btn-primary btn-block', type: 'submit', text: 'Salva misurazione' }));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const num = v => { const s = String(v.value).replace(',', '.').trim(); const n = Number(s); return s === '' || !Number.isFinite(n) ? null : n; };
    const rec = { weightKg: num(f.weightKg), calfL: num(f.calfL), calfR: num(f.calfR), forearmL: num(f.forearmL), forearmR: num(f.forearmR) };
    if (Object.values(rec).every(v => v == null)) { toast('Inserisci almeno un valore.'); return; }
    onSaveMeasure(rec);
  });
  root.appendChild(form);

  /* test */
  const tcard = el('form', { class: 'card', novalidate: true });
  tcard.appendChild(el('div', { class: 'label', text: testState.isBaseline ? 'Baseline N=1' : 'Retest N=1' }));
  tcard.appendChild(el('div', { class: 'tiny', style: 'margin:6px 0 12px', text:
    'Dodici minuti, ogni 18 sessioni. Puoi compilare anche solo una parte: quello che manca resta vuoto, non viene inventato.' }));

  const tf = [];
  const byTest = new Map();
  for (const t of tests) {
    const k = t.testId + '|' + (t.side || '');
    if (!byTest.has(k) || byTest.get(k).date < t.date) byTest.set(k, t);
  }
  for (const t of TEST_BATTERY) {
    if (t.id === 'forearm-circ' || t.id === 'calf-circ' || t.id === 'bodyweight') continue;  // già nel modulo misure
    const block = el('div', { class: 'field-group' });
    block.appendChild(el('label', { text: `${t.name} (${t.unit})` }));
    const sides = t.sided ? ['L', 'R'] : [null];
    const pair = el('div', { class: 'pair' });
    for (const side of sides) {
      const prev = byTest.get(t.id + '|' + (side || ''));
      const inp = el('input', { type: 'text', inputmode: 'decimal',
        'aria-label': `${t.name}${side ? ' lato ' + (side === 'L' ? 'sinistro' : 'destro') : ''}` });
      tf.push({ testId: t.id, testName: t.name, unit: t.unit, side, input: inp, prev });
      const ref = prev ? `ultimo: ${fmt(prev.value)} · ${formatDate(prev.date)}`
        : (t.baselineFromHistory ? `riferimento storico: ${t.baselineFromHistory} ${t.unit}` : null);
      pair.appendChild(el('div', {}, [
        side ? el('div', { class: 'tiny', text: side === 'L' ? 'sinistro' : 'destro' }) : null,
        inp,
        ref ? el('div', { class: 'tiny', style: 'margin-top:3px', text: ref }) : null
      ]));
    }
    block.appendChild(pair);
    block.appendChild(el('details', {}, [
      el('summary', { class: 'tiny', style: 'min-height:40px;display:flex;align-items:center', text: 'Protocollo' }),
      el('div', { class: 'tiny', text: t.protocol })
    ]));
    tcard.appendChild(block);
  }
  tcard.appendChild(el('button', { class: 'btn-primary btn-block', type: 'submit', text: 'Salva test' }));
  tcard.addEventListener('submit', e => {
    e.preventDefault();
    const out = [];
    for (const x of tf) {
      const s = String(x.input.value).replace(',', '.').trim();
      if (s === '') continue;
      const n = Number(s);
      if (!Number.isFinite(n)) continue;
      out.push({ testId: x.testId, testName: x.testName, unit: x.unit, side: x.side, value: n });
    }
    if (!out.length) { toast('Nessun valore da salvare.'); return; }
    onSaveTests(out);
  });
  root.appendChild(tcard);

  /* storico misure — in un contenitore aggiornabile da solo */
  root.appendChild(measureHistory(measurements));

  return root;
}

/** Storico delle misure. Ha un id perche' viene sostituito da solo dopo un
    salvataggio, senza ricostruire il modulo dei test qui accanto. */
export function measureHistory(measurements) {
  const box = el('section', { class: 'card', id: 'misure-storico' },
    [el('div', { class: 'label', text: 'Storico misure' })]);
  if (!measurements.length) {
    box.appendChild(el('div', { class: 'hint', style: 'margin-top:6px',
      text: 'Ancora nessuna misura. La prima diventa il tuo punto di partenza.' }));
    return box;
  }
  const rows = el('div', { class: 'rows', style: 'margin-top:8px' });
  for (const m of measurements.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12)) {
    rows.appendChild(el('div', { class: 'row-item' }, [
      el('div', { class: 'main' }, [
        el('div', { class: 't', text: formatDate(m.date) }),
        el('div', { class: 's', text: [
          m.calfL != null || m.calfR != null ? `polpaccio ${fmt(m.calfL) || '—'}/${fmt(m.calfR) || '—'}` : null,
          m.forearmL != null || m.forearmR != null ? `avambr. ${fmt(m.forearmL) || '—'}/${fmt(m.forearmR) || '—'}` : null
        ].filter(Boolean).join(' · ') || '—' })
      ]),
      el('div', { class: 'val' }, [
        el('div', { class: 'v num', text: m.weightKg != null ? fmt(m.weightKg) : '—' }),
        el('div', { class: 'k', text: 'kg' })
      ])
    ]));
  }
  box.appendChild(rows);
  return box;
}

/* --- DISCOBOLO: capacità --------------------------------------------------- */

export function renderDiscobolo({ caps, cons, profile }) {
  const root = el('div');
  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: 'Discobolo' }),
    el('div', { class: 'hint', style: 'margin-top:6px', text:
      'Nessuna percentuale estetica, nessuna proporzione "greca perfetta": quei numeri non esistono. Qui c\'è quello che sai fare. L\'aspetto è la conseguenza, non la metrica.' })
  ]));

  const card = el('section', { class: 'card' }, [el('div', { class: 'label', text: 'Capacità attuali' })]);
  const rows = el('div', { class: 'rows', style: 'margin-top:8px' });
  for (const c of caps) {
    rows.appendChild(el('div', { class: 'row-item' }, [
      el('div', { class: 'main' }, [
        el('div', { class: 't', text: c.label }),
        el('div', { class: 's', text: c.exercise.name })
      ]),
      el('div', { class: 'val' }, [
        el('div', { class: 'v', text: c.text }),
        c.trend.direction !== 'unknown' ? el('div', { class: 'k ' + c.trend.direction, text: `${A.ARROW[c.trend.direction]} ${c.trend.label}` })
          : el('div', { class: 'k', text: c.points ? 'pochi dati' : '' })
      ])
    ]));
  }
  card.appendChild(rows);
  root.appendChild(card);

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: 'Riferimenti storici (HEVY, ago 2025 – ago 2026)' }),
    el('div', { class: 'rows', style: 'margin-top:8px' },
      Object.entries(profile.benchmarks || {}).map(([k, v]) =>
        el('div', { class: 'row-item' }, [
          el('div', { class: 'main' }, [el('div', { class: 't', text: k })]),
          el('div', { class: 'val' }, [el('div', { class: 'k', text: v })])
        ])))
  ]));

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'label', text: 'Costanza' }),
    el('div', { class: 'v num', style: 'font-size:30px;font-weight:700', text: fmt(cons.perWeek) }),
    el('div', { class: 'u', text: 'sessioni a settimana, ultimi 28 giorni' }),
    el('div', { class: 'tiny', style: 'margin-top:8px', text:
      'Il tuo storico dice che la costanza, non il programma, è la variabile che ha oscillato di più. Due sessioni a settimana per un anno battono quattro per un mese.' })
  ]));

  return root;
}

/* =============================================================================
   MODIFICA ALLENAMENTO
   La scienza guida, non blocca. Qui si vede il programma consigliato, si
   cambia quello che si vuole cambiare, e l'app dice in una riga cosa comporta.
   Dopo l'avvertimento decide chi si allena. Nessun muro, nessuna conferma da
   firmare: ogni azione si annulla con un tocco.
   ========================================================================== */

/** Toast con una via d'uscita: serve a togliere le conferme preventive. */
export function toastUndo(msg, onUndo, ms = 6000) {
  const old = document.querySelector('.toast:not(#upd-banner)'); if (old) old.remove();
  const t = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }, [
    el('span', { text: msg }),
    el('button', {
      type: 'button', class: 'toast-undo', text: 'Annulla',
      onclick: () => { t.remove(); onUndo(); }
    })
  ]);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/** Riga di riepilogo della prescrizione, con i valori davvero in vigore. */
export function prescriptionText(ex) {
  const p = ex.prescription, bits = [];
  if (p.sets != null) bits.push(p.sets + (p.sets === 1 ? ' serie' : ' serie'));
  if (p.repRange) bits.push(`${p.repRange[0]}–${p.repRange[1]} rip`);
  else if (p.reps != null) bits.push(`${p.reps} × ${p.holdSeconds != null ? p.holdSeconds + 's' : 'rip'}`);
  if (p.timeRange) {
    bits.push(p.timeRange[0] === p.timeRange[1]
      ? A.formatSeconds(p.timeRange[0])
      : `${A.formatSeconds(p.timeRange[0])}–${A.formatSeconds(p.timeRange[1])}`);
  }
  if (p.distRange) {
    bits.push(p.distRange[0] === p.distRange[1] ? `${p.distRange[0]} m` : `${p.distRange[0]}–${p.distRange[1]} m`);
  }
  if (p.rest) bits.push('rec ' + A.formatSeconds(p.rest));
  return bits.join(' · ');
}

/** Quali campi ha senso mostrare per QUESTO esercizio, e in che unità. */
function campiDi(ex) {
  const p = ex.prescription, out = [];
  if (p.sets != null) out.push({ key: 'sets', label: 'Serie', kind: 'int', min: 1, max: 12 });
  if (p.repRange) out.push({ key: 'repRange', label: 'Ripetizioni', kind: 'range', min: 1, max: 200 });
  else if (p.reps != null) out.push({ key: 'reps', label: 'Ripetizioni per serie', kind: 'int', min: 1, max: 200 });
  if (p.holdSeconds != null) out.push({ key: 'holdSeconds', label: 'Tenuta (secondi)', kind: 'int', min: 1, max: 120 });
  if (p.timeRange) {
    const inMinuti = p.timeRange[1] >= 300;
    out.push({
      key: 'timeRange', kind: 'range', scale: inMinuti ? 60 : 1,
      label: inMinuti ? 'Durata (minuti)' : 'Durata (secondi)',
      min: 1, max: inMinuti ? 180 : 600,
      chips: inMinuti ? [20, 30, 40, 60] : null
    });
  }
  if (p.distRange) out.push({ key: 'distRange', label: 'Distanza (metri)', kind: 'range', min: 5, max: 3000 });
  out.push({ key: 'rest', label: 'Recupero (secondi)', kind: 'int', min: 0, max: 600 });
  return out;
}

function numInput(value, { min, max }) {
  return el('input', {
    type: 'number', inputmode: 'numeric', class: 'num',
    min: String(min), max: String(max), step: '1', value: String(value)
  });
}

const LIVELLO = {
  mantiene: { label: 'Stessa funzione', cls: 'pill-verde' },
  compatibile: { label: 'Compatibile', cls: 'pill-ocra' },
  diverso: { label: 'Cambia obiettivo', cls: 'pill-sanguigna' }
};

/**
 * ctx = { custom, slotId, save(next) → Promise<custom>, onSelectSlot(id), onBack() }
 * `save` scrive su database e restituisce le personalizzazioni salvate.
 */
export function renderCustomize(ctx) {
  let custom = ctx.custom;
  let slotId = ctx.slotId || ROTATION[0].id;
  let aperto = null;              // { id, tipo: 'params'|'sostituisci' } oppure { tipo: 'aggiungi' }
  const root = el('div');

  async function applica(next, msg) {
    const prima = custom;
    custom = await ctx.save(next);
    aperto = null;
    disegna();
    if (msg) toastUndo(msg, async () => { custom = await ctx.save(prima); disegna(); });
  }

  /* --- pannello: parametri ------------------------------------------------ */
  function pannelloParametri(ex) {
    const campi = campiDi(ex);
    const inputs = {};
    const box = el('div', { class: 'edit-panel' });

    for (const c of campi) {
      const s = c.scale || 1;
      const v = ex.prescription[c.key];
      const riga = el('div', { class: 'edit-field' }, [el('label', { class: 'label', text: c.label })]);
      if (c.kind === 'range') {
        const a = numInput(Math.round((v ? v[0] : c.min) / s), c);
        const b = numInput(Math.round((v ? v[1] : c.min) / s), c);
        inputs[c.key] = { a, b, scale: s, kind: 'range' };
        riga.appendChild(el('div', { class: 'edit-pair' }, [
          el('span', { class: 'tiny', text: 'da' }), a,
          el('span', { class: 'tiny', text: 'a' }), b
        ]));
        if (c.chips) {
          riga.appendChild(el('div', { class: 'chips', style: 'margin-top:8px' }, c.chips.map(n =>
            el('button', {
              class: 'chip', type: 'button', text: n + ' min',
              onclick: () => { a.value = String(n); b.value = String(n); }
            }))));
        }
      } else {
        const a = numInput(v != null ? v : 0, c);
        inputs[c.key] = { a, scale: s, kind: 'int' };
        riga.appendChild(a);
      }
      box.appendChild(riga);
    }

    box.appendChild(el('div', { class: 'tiny', style: 'margin-top:10px',
      text: 'Se metti lo stesso valore in «da» e «a», la durata resta fissa e la progressione automatica si ferma su questo esercizio. È una scelta legittima: da lì in poi decidi tu quando aumentare.' }));

    box.appendChild(el('div', { class: 'btn-row', style: 'margin-top:14px' }, [
      el('button', { type: 'button', text: 'Annulla', onclick: () => { aperto = null; disegna(); } }),
      el('button', { type: 'button', class: 'btn-primary', text: 'Salva', onclick: async () => {
        const params = {};
        for (const [k, i] of Object.entries(inputs)) {
          if (i.kind === 'range') {
            const lo = Number(i.a.value) * i.scale, hi = Number(i.b.value) * i.scale;
            if (Number.isFinite(lo) && Number.isFinite(hi) && lo > 0) params[k] = [lo, Math.max(lo, hi)];
          } else {
            const n = Number(i.a.value) * i.scale;
            if (Number.isFinite(n) && n >= 0) params[k] = n;
          }
        }
        await applica(setParams(custom, ex.id, params), `${ex.short}: parametri aggiornati.`);
      } })
    ]));

    if (custom.params && custom.params[ex.id]) {
      box.appendChild(el('button', {
        type: 'button', class: 'btn-ghost btn-block', style: 'margin-top:8px',
        text: 'Riporta ai valori consigliati',
        onclick: async () => {
          await applica(setParams(custom, ex.id, {}), `${ex.short}: tornato ai valori consigliati.`);
        }
      }));
    }
    return box;
  }

  /* --- pannello: sostituzione --------------------------------------------- */
  function pannelloSostituisci(ex, presenti) {
    let tutti = false;
    const box = el('div', { class: 'edit-panel' });
    const lista = el('div');

    function riempi() {
      clear(lista);
      const cand = candidatesFor(ex.id, { excludeIds: presenti });
      const mostrati = tutti ? cand : cand.filter(c => c.level !== 'diverso').slice(0, 8);
      const finali = mostrati.length ? mostrati : cand.slice(0, 8);
      for (const c of finali) {
        const L = LIVELLO[c.level];
        lista.appendChild(el('button', { class: 'alt-row', type: 'button', onclick: async () => {
          await applica(replaceExercise(custom, slotId, ex.id, c.id),
            c.level === 'mantiene' ? `${c.exercise.short} al posto di ${ex.short}.` : c.note);
        } }, [
          el('div', { class: 'alt-head' }, [
            el('span', { class: 'strong', text: c.exercise.name }),
            el('span', { class: 'pill ' + L.cls, text: L.label })
          ]),
          el('div', { class: 'tiny', text: c.note }),
          el('div', { class: 'tiny', text: prescriptionText(c.exercise) })
        ]));
      }
      if (!tutti) {
        lista.appendChild(el('button', {
          type: 'button', class: 'btn-ghost btn-block', style: 'margin-top:10px',
          text: 'Mostra tutti gli esercizi',
          onclick: () => { tutti = true; riempi(); }
        }));
      }
    }
    riempi();
    box.appendChild(el('div', { class: 'tiny', style: 'margin-bottom:10px',
      text: 'In cima le scelte più vicine a quello che fai ora. Puoi scegliere qualunque esercizio: quello che cambia te lo dico in una riga, poi decidi tu.' }));
    box.appendChild(lista);
    box.appendChild(el('button', { type: 'button', class: 'btn-block', style: 'margin-top:12px',
      text: 'Chiudi', onclick: () => { aperto = null; disegna(); } }));
    return box;
  }

  /* --- pannello: aggiunta -------------------------------------------------- */
  function pannelloAggiungi(presenti) {
    const box = el('div', { class: 'edit-panel' });
    // ordinati per vicinanza a quello che c'è già nello slot
    const punteggio = new Map();
    for (const id of Object.keys(EXERCISES)) {
      if (presenti.includes(id)) continue;
      let best = 0;
      for (const p of presenti) best = Math.max(best, compatibility(p, id).score);
      punteggio.set(id, best);
    }
    const ordinati = [...punteggio.entries()].sort((a, b) => b[1] - a[1]
      || EXERCISES[a[0]].name.localeCompare(EXERCISES[b[0]].name, 'it'));

    box.appendChild(el('div', { class: 'tiny', style: 'margin-bottom:10px',
      text: 'Va in fondo alla sessione. Ricorda che allunga la durata prevista.' }));
    for (const [id] of ordinati.slice(0, 40)) {
      const ex = EXERCISES[id];
      box.appendChild(el('button', { class: 'alt-row', type: 'button', onclick: async () => {
        await applica(addExercise(custom, slotId, id), `${ex.short} aggiunto.`);
      } }, [
        el('div', { class: 'alt-head' }, [el('span', { class: 'strong', text: ex.name })]),
        el('div', { class: 'tiny', text: prescriptionText(ex) })
      ]));
    }
    box.appendChild(el('button', { type: 'button', class: 'btn-block', style: 'margin-top:12px',
      text: 'Chiudi', onclick: () => { aperto = null; disegna(); } }));
    return box;
  }

  /* --- disegno ------------------------------------------------------------- */
  function disegna() {
    clear(root);
    const slot = ROTATION.find(s => s.id === slotId);
    const blocks = effectiveBlocks(slotId, custom);
    const presenti = blocks.map(b => b.exerciseId);

    root.appendChild(el('section', { class: 'card' }, [
      el('div', { class: 'label', text: 'Il tuo allenamento' }),
      el('div', { class: 'tiny', style: 'margin:6px 0 12px',
        text: 'Quello che vedi è il programma consigliato. Da qui puoi cambiare tutto: quello che cambi vale da adesso in avanti, gli allenamenti già fatti restano come li hai fatti.' }),
      el('div', { class: 'chips' }, ROTATION.map(s => el('button', {
        class: 'chip', type: 'button', 'aria-pressed': String(s.id === slotId),
        text: s.id + (isCustomized(custom, s.id) ? ' •' : ''),
        onclick: () => { slotId = s.id; aperto = null; if (ctx.onSelectSlot) ctx.onSelectSlot(s.id); disegna(); }
      })))
    ]));

    const testa = el('section', { class: 'card' }, [
      el('h2', { style: 'margin:0;font-size:22px', text: `${slot.id} · ${slot.title}` }),
      el('div', { class: 'tiny', style: 'margin-top:4px',
        text: `${blocks.length} esercizi${isCustomized(custom, slotId) ? ' · modificato da te' : ' · come consigliato'}` })
    ]);
    root.appendChild(testa);

    for (const b of blocks) {
      const ex = effectiveExercise(b.exerciseId, custom);
      if (!ex) continue;
      const badges = [];
      if (b.replacedFrom) badges.push(['pill-ocra', 'sostituito']);
      if (b.added) badges.push(['pill-verde', 'aggiunto']);
      if (ex.customized) badges.push(['pill-ink', 'parametri tuoi']);

      const card = el('section', { class: 'card ex-edit' }, [
        el('div', { class: 'alt-head' }, [
          el('span', { class: 'strong', text: ex.name }),
          ...badges.map(([cls, t]) => el('span', { class: 'pill ' + cls, text: t }))
        ]),
        el('div', { class: 'tiny', style: 'margin-top:4px', text: prescriptionText(ex) }),
        b.replacedFrom ? el('div', { class: 'tiny', style: 'margin-top:3px',
          text: `al posto di ${EXERCISES[b.replacedFrom] ? EXERCISES[b.replacedFrom].short : b.replacedFrom}` }) : null,
        el('div', { class: 'edit-actions' }, [
          el('button', { type: 'button', text: 'Modifica',
            'aria-expanded': String(!!(aperto && aperto.id === ex.id && aperto.tipo === 'params')),
            onclick: () => { aperto = (aperto && aperto.id === ex.id && aperto.tipo === 'params') ? null : { id: ex.id, tipo: 'params' }; disegna(); } }),
          el('button', { type: 'button', text: 'Sostituisci',
            onclick: () => { aperto = (aperto && aperto.id === ex.id && aperto.tipo === 'sostituisci') ? null : { id: ex.id, tipo: 'sostituisci' }; disegna(); } }),
          el('button', { type: 'button', class: 'btn-ghost', text: 'Rimuovi', onclick: async () => {
            await applica(removeExercise(custom, slotId, ex.id), `${ex.short} tolto da ${slot.id}.`);
          } })
        ])
      ]);
      if (aperto && aperto.id === ex.id && aperto.tipo === 'params') card.appendChild(pannelloParametri(ex));
      if (aperto && aperto.id === ex.id && aperto.tipo === 'sostituisci') card.appendChild(pannelloSostituisci(ex, presenti));
      root.appendChild(card);
    }

    const aggiungi = el('section', { class: 'card' }, [
      el('button', { type: 'button', class: 'btn-block', text: '+ Aggiungi un esercizio',
        onclick: () => { aperto = (aperto && aperto.tipo === 'aggiungi') ? null : { tipo: 'aggiungi' }; disegna(); } })
    ]);
    if (aperto && aperto.tipo === 'aggiungi') aggiungi.appendChild(pannelloAggiungi(presenti));
    root.appendChild(aggiungi);

    /* ripristini */
    const cambi = describeChanges(custom);
    const rip = el('section', { class: 'card' }, [el('div', { class: 'label', text: 'Tornare indietro' })]);
    if (isCustomized(custom, slotId)) {
      rip.appendChild(el('button', {
        type: 'button', class: 'btn-block', style: 'margin-top:10px',
        text: `Ripristina ${slot.id} come consigliato`,
        onclick: async () => {
          await applica(resetSlot(custom, slotId), `${slot.id} tornato al programma consigliato.`);
        }
      }));
    }
    if (cambi.length) {
      rip.appendChild(el('div', { class: 'tiny', style: 'margin-top:12px',
        text: `Modifiche attive in tutto il programma: ${cambi.length}.` }));
      rip.appendChild(el('ul', { class: 'cues' }, cambi.slice(0, 12).map(c =>
        el('li', { text: `${c.slotId ? c.slotId + ' · ' : ''}${c.tipo}: ${c.testo}` }))));
      rip.appendChild(el('button', {
        type: 'button', class: 'btn-danger btn-block', style: 'margin-top:12px',
        text: 'Ripristina TUTTO l\'allenamento originale',
        onclick: async () => {
          const ok = await confirmDialog({
            title: 'Ripristinare tutto?',
            body: [`Perdi ${cambi.length} modifiche e torni al programma consigliato.`,
              'Gli allenamenti già registrati non vengono toccati: restano esattamente come li hai fatti.'],
            confirmText: 'Ripristina', danger: true
          });
          if (!ok) return;
          await applica(resetAll(), 'Tornato al programma consigliato.');
        }
      }));
    } else {
      rip.appendChild(el('div', { class: 'tiny', style: 'margin-top:8px',
        text: 'Non hai ancora cambiato niente: stai seguendo il programma consigliato.' }));
    }
    root.appendChild(rip);

    root.appendChild(el('button', {
      type: 'button', class: 'btn-block', style: 'margin-top:12px',
      text: 'Torna a Oggi', onclick: () => ctx.onBack && ctx.onBack()
    }));
  }

  disegna();
  return root;
}
