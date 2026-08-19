/* =============================================================================
   DISCOBOLO — db.js
   Persistenza locale su IndexedDB. Nessun dato lascia il dispositivo.

   Perché IndexedDB e non localStorage:
   - localStorage è sincrono (blocca la UI) e limitato a pochi MB di stringhe;
   - IndexedDB è asincrono, transazionale, indicizzabile e con quota molto più
     alta anche su iOS (WebKit assegna la quota per origine, non 5 MB fissi).

   Sicurezza dei dati: WebKit può rimuovere i dati di un'origine per inattivita'
   prolungata o pressione di storage. Due contromisure attive:
   1. navigator.storage.persist() richiesto all'avvio (WebKit lo concede più
      volentieri alle web app aggiunte alla schermata Home);
   2. backup automatico ad ogni sessione conclusa + promemoria di export.
   ========================================================================== */

export const DB_NAME = 'discobolo';
export const DB_VERSION = 1;
export const SCHEMA_VERSION = 1;

export const STORES = {
  meta: 'meta',                  // key-value: profile, rotationIndex, flags...
  sessions: 'sessions',
  sets: 'sets',
  measurements: 'measurements',
  tests: 'tests'
};

let _db = null;
let _openPromise = null;

/* --- utilita' -------------------------------------------------------------- */

export function uid(prefix = 'id') {
  const rnd = (crypto && crypto.getRandomValues)
    ? Array.from(crypto.getRandomValues(new Uint8Array(6))).map(b => b.toString(16).padStart(2, '0')).join('')
    : Math.random().toString(16).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rnd}`;
}

export function todayISO(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function req(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

/* --- apertura e migrazioni ------------------------------------------------- */

/**
 * Le migrazioni sono dichiarate per versione. Aggiungere una versione futura
 * significa: alzare DB_VERSION, aggiungere una voce a MIGRATIONS, e alzare
 * SCHEMA_VERSION se cambia la forma dei record (non solo gli indici).
 */
const MIGRATIONS = {
  1(db) {
    db.createObjectStore(STORES.meta, { keyPath: 'key' });

    const sessions = db.createObjectStore(STORES.sessions, { keyPath: 'id' });
    sessions.createIndex('by_date', 'date');
    sessions.createIndex('by_slot', 'slotId');
    sessions.createIndex('by_status', 'status');

    const sets = db.createObjectStore(STORES.sets, { keyPath: 'id' });
    sets.createIndex('by_session', 'sessionId');
    sets.createIndex('by_exercise', 'exerciseId');
    sets.createIndex('by_date', 'date');

    const measurements = db.createObjectStore(STORES.measurements, { keyPath: 'id' });
    measurements.createIndex('by_date', 'date');

    const tests = db.createObjectStore(STORES.tests, { keyPath: 'id' });
    tests.createIndex('by_date', 'date');
    tests.createIndex('by_test', 'testId');
  }
};

export function open() {
  if (_db) return Promise.resolve(_db);
  if (_openPromise) return _openPromise;

  _openPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis) || !globalThis.indexedDB) {
      reject(new Error('IndexedDB non disponibile in questo browser.'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) { reject(err); return; }

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const from = event.oldVersion || 0;
      for (let v = from + 1; v <= DB_VERSION; v++) {
        if (MIGRATIONS[v]) MIGRATIONS[v](db, request.transaction);
      }
    };
    request.onsuccess = () => {
      _db = request.result;
      // WebKit può chiudere la connessione senza preavviso (background,
      // pressione di storage). Se non azzerassimo la cache, ogni scrittura
      // successiva fallirebbe con InvalidStateError per tutta la sessione.
      const drop = () => { _db = null; _openPromise = null; };
      _db.onversionchange = () => { try { _db.close(); } catch (e) {} drop(); };
      _db.onclose = drop;
      resolve(_db);
    };
    request.onerror = () => reject(request.error || new Error('Apertura database fallita'));
    request.onblocked = () => reject(new Error('Database bloccato da un\'altra scheda aperta. Chiudi le altre schede di DISCOBOLO.'));
  });

  _openPromise.catch(() => { _openPromise = null; });
  return _openPromise;
}

/* --- operazioni generiche -------------------------------------------------- */

/**
 * Esegue una transazione con UNA riprova se la connessione risultava morta.
 * Ogni transazione gestisce oncomplete, onerror E onabort: senza onabort una
 * transazione annullata lascerebbe la promise sospesa per sempre, e il pulsante
 * che l'ha avviata bloccato.
 */
async function tx(storeNames, mode, work, retry = true) {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      let result;
      const t = database.transaction(storeNames, mode);
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error || new Error('Operazione sul database fallita'));
      t.onabort = () => reject(t.error || new Error('Transazione annullata dal browser'));
      try { result = work(t); } catch (err) { try { t.abort(); } catch (e) {} reject(err); }
    });
  } catch (err) {
    const dead = err && (err.name === 'InvalidStateError' || /clos/i.test(String(err.message || '')));
    if (retry && dead) { _db = null; _openPromise = null; return tx(storeNames, mode, work, false); }
    throw err;
  }
}

export async function put(storeName, value) {
  await tx(storeName, 'readwrite', t => { t.objectStore(storeName).put(value); });
  return value;
}

export async function putMany(storeName, values) {
  if (!values || !values.length) return 0;
  await tx(storeName, 'readwrite', t => {
    const store = t.objectStore(storeName);
    for (const v of values) store.put(v);
  });
  return values.length;
}

/** Lettura con una riprova se la connessione era stata chiusa dal browser. */
async function read(storeName, run, retry = true) {
  const database = await open();
  try {
    return await req(run(database.transaction(storeName, 'readonly').objectStore(storeName)));
  } catch (err) {
    const dead = err && (err.name === 'InvalidStateError' || /clos/i.test(String(err.message || '')));
    if (retry && dead) { _db = null; _openPromise = null; return read(storeName, run, false); }
    throw err;
  }
}

export async function get(storeName, key) {
  return read(storeName, store => store.get(key));
}

export async function getAll(storeName) {
  return read(storeName, store => store.getAll());
}

export async function getAllBy(storeName, indexName, value) {
  return read(storeName, store => store.index(indexName).getAll(value));
}

export async function del(storeName, key) {
  await tx(storeName, 'readwrite', t => { t.objectStore(storeName).delete(key); });
  return true;
}

export async function clearStores(names) {
  await tx(names, 'readwrite', t => { for (const n of names) t.objectStore(n).clear(); });
  return true;
}

/* --- meta (key-value) ------------------------------------------------------ */

export async function getMeta(key, fallback = null) {
  const row = await get(STORES.meta, key);
  return row ? row.value : fallback;
}

export async function setMeta(key, value) {
  return put(STORES.meta, { key, value, updatedAt: new Date().toISOString() });
}

/* --- storage persistente --------------------------------------------------- */

export async function requestPersistence() {
  try {
    if (!navigator.storage) return { supported: false, persisted: false };
    let persisted = false;
    if (navigator.storage.persisted) persisted = await navigator.storage.persisted();
    if (!persisted && navigator.storage.persist) persisted = await navigator.storage.persist();
    return { supported: true, persisted };
  } catch (e) {
    return { supported: false, persisted: false, error: String(e && e.message || e) };
  }
}

export async function storageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate();
  } catch (e) { /* ignorato di proposito: è solo informativo */ }
  return null;
}

/* --- dump / restore completi (usati da export-import.js) ------------------- */

export async function dumpAll() {
  const [meta, sessions, sets, measurements, tests] = await Promise.all([
    getAll(STORES.meta), getAll(STORES.sessions), getAll(STORES.sets),
    getAll(STORES.measurements), getAll(STORES.tests)
  ]);
  return { meta, sessions, sets, measurements, tests };
}

/**
 * Ripristino ATOMICO. Svuotare e riscrivere in transazioni separate significa
 * che un errore a metà strada (record malformato, quota esaurita, app sospesa
 * da iOS) lascerebbe il database VUOTO e i dati perduti per sempre.
 * Qui o passa tutto, o non cambia niente: IndexedDB annulla l'intera
 * transazione da solo.
 */
export async function restoreAll(data) {
  const all = [STORES.meta, STORES.sessions, STORES.sets, STORES.measurements, STORES.tests];
  await tx(all, 'readwrite', t => {
    for (const name of all) t.objectStore(name).clear();
    const write = (name, rows) => {
      const store = t.objectStore(name);
      for (const r of (rows || [])) store.put(r);
    };
    write(STORES.meta, data.meta);
    write(STORES.sessions, data.sessions);
    write(STORES.sets, data.sets);
    write(STORES.measurements, data.measurements);
    write(STORES.tests, data.tests);
  });
  return true;
}

/* Chiude e cancella completamente il database (usato dal reset di fabbrica). */
export async function destroy() {
  if (_db) { try { _db.close(); } catch (e) {} }
  _db = null; _openPromise = null;
  return new Promise((resolve, reject) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => resolve(true);
    r.onerror = () => reject(r.error);
    r.onblocked = () => resolve(false);
  });
}
