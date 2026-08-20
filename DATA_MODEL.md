# DISCOBOLO — Modello dati e architettura

Versione app **1.1.0** · versione programma **1.0.0** · versione schema **1**

---

## 1. Principi

1. **Local-first, senza eccezioni.** Nessun server, nessuna API, nessuna
   dipendenza esterna in esecuzione. Se dopo l'installazione l'app facesse una
   sola richiesta di rete, sarebbe un bug.
2. **Il programma è dati, non codice.** Esercizi e rotazione vivono in
   `js/program.js` come strutture dichiarative. Il motore le interpreta e non
   contiene nessuna prescrizione scritta a mano.
3. **Il motore è puro.** `js/training-engine.js` non tocca il DOM e non fa I/O:
   riceve dati, restituisce prescrizioni. Per questo è testabile in Node senza
   browser, ed è la ragione per cui esistono 79 test unitari.
4. **I dati sono dell'utente.** Tutto esce in JSON e CSV, tutto rientra.

---

## 2. Architettura

### Un file solo, per una ragione precisa

`index.html` contiene **tutta** l'applicazione: CSS e JavaScript sono
incorporati. Manifest, icone e service worker sono file separati ma
**facoltativi**: servono a installare l'app sulla schermata Home e a farla
funzionare offline, non a farla funzionare.

Questa non è una preferenza stilistica, è la correzione di un guasto reale.
La versione 1.0.0 era otto file in tre cartelle. Su GitHub Pages, su un iPhone
vero, `index.html` si è caricato e `css/app.css` e `js/app.js` no: l'app è
comparsa come HTML grezzo in Times New Roman, bloccata sul messaggio di avvio.
I test non potevano vederlo, perché il server di prova serviva sempre tutto.

Adesso la superficie di guasto è un file. C'è un test (`tests/browser.test.mjs`,
sezione «resistenza ai file mancanti») che serve **deliberatamente il solo
`index.html`** e verifica che l'app parta, che il tema si applichi e che una
serie si registri.

### Sorgenti e costruzione

```
src/alternatives.js ─── catalogo delle alternative sostituibili (DATI)
src/program.js ──────── esercizi, rotazione, batteria di test, seed (DATI)
src/db.js ───────────── IndexedDB: apertura, migrazioni, CRUD, dump/restore
src/customization.js ── sovrapposizione: consiglio + modifiche tue (PURO)
src/training-engine.js  progressione, guardrail, retest (PURO)
src/analytics.js ────── volumi, tendenze, passi di progressione (PURO)
src/export-import.js ── JSON, CSV, import HEVY
src/ui.js ───────────── costruzione del DOM
src/app.js ──────────── stato, routing, sessione attiva, onboarding
src/app.css ─────────── tema
src/index.template.html guscio con i segnaposto
        │
        ├── build.mjs ──→ index.html   (nessuna dipendenza, solo Node)
        └── sw.js ─────── cache offline, facoltativa
```

`build.mjs` trasforma ogni modulo ES in una funzione che restituisce le sue
esportazioni, e ogni `import` in un riferimento a quella funzione. È meccanico e
si ferma con un errore se incontra una forma di import/export che non conosce.
Niente bundler, niente dipendenze: **l'utente non deve mai eseguirlo**,
`index.html` è già costruito e versionato nella repository.

Il bundle espone `window.DISCOBOLO` (moduli `program`, `db`, `engine`,
`analytics`, `io`, `ui`, `custom`): serve ai test automatici e al recupero
manuale dei dati dalla console. L'interfaccia non lo usa.

`alternatives.js` e `customization.js` non sono moduli decorativi: sono
compilati dentro `index.html` come tutti gli altri, e la schermata «Modifica
allenamento» non funzionerebbe senza. Il test che serve **solo `index.html`**
apre anche quella schermata e ci rimuove un esercizio, per essere sicuri che
non sia rimasta appesa a un file esterno.

**Direzione delle dipendenze:** `app.js` è l'unico che conosce tutti gli altri.
`training-engine.js` e `analytics.js` conoscono solo `program.js`. `db.js` non
conosce nessuno.

È quello che rende il motore sostituibile e testabile.

---

## 3. Database

**Nome:** `discobolo` · **versione IndexedDB:** 1 · **versione schema:** 1

### Store `meta` — chiave/valore

| Chiave | Tipo | Contenuto |
|---|---|---|
| `profile` | oggetto | Seed personale + `onboarded`, `onboardedAt`, `skippedBaseline` |
| `rotationIndex` | numero 0–6 | Posizione nella rotazione. **Unico stato che governa "cosa faccio adesso"** |
| `lastFlags` | array di stringhe | Zone dolenti dell'ultima sessione: serve a rilevare i fastidi ripetuti |
| `lastBackupAt` | ISO 8601 | Ultimo export JSON, per il promemoria di backup |
| `customizations` | oggetto | Le modifiche al programma. Assente = programma consigliato |

### Store `sessions`

```js
{
  id: 'sess_...',              // uid
  slotId: '04',                // null se importata da HEVY
  slotTitle: 'Lower Forza Articolare',
  date: '2026-08-19',          // ISO locale, YYYY-MM-DD
  startedAt: '2026-08-19T18:30:00.000Z',
  endedAt:   '2026-08-19T19:12:00.000Z',
  status: 'active' | 'completed',
  partial: boolean,            // chiusa con "interrompi"
  readiness: 'pronto' | 'medio' | 'scarico' | null,
  flags: ['achille', ...],     // zone segnalate al check-in
  source: 'discobolo' | 'hevy',
  note: ''
}
```

Indici: `by_date`, `by_slot`, `by_status`.

### Store `sets`

```js
{
  id: 'set_...',
  sessionId: 'sess_...',
  exerciseId: 'calf-standing-deficit',   // oppure 'hevy:<nome>' se non mappato
  exerciseName: '',            // solo per le righe HEVY non mappate
  date: '2026-08-19',
  createdAt: '2026-08-19T18:34:12.000Z',
  setIndex: 0,
  side: 'L' | 'R' | null,
  weightKg: 5, reps: 9, seconds: null, meters: null,
  rir: 2 | null,               // ripetizioni di riserva dichiarate, per esercizio
  target: { weightKg: 5, reps: 9 } | null,   // bersaglio proposto quel giorno
  done: true,
  held: false,                 // svolta sotto guardrail: non conta come stallo
  warmup: false,               // solo per righe HEVY marcate "warmup"
  source: 'discobolo' | 'hevy',
  note: ''
}
```

Indici: `by_session`, `by_exercise`, `by_date`.

**Due campi meritano una spiegazione, perché nascono da bug veri trovati dai test.**

`createdAt` — la sola `date` non basta a ordinare. Due sessioni possono cadere
nello stesso giorno (mattina e sera, o una sessione rifatta). Senza un timestamp,
il motore leggeva come "ultima esposizione" quella sbagliata e la progressione
si bloccava. Le righe importate da HEVY ricevono `createdAt` dall'orario di
inizio sessione.

`held` — marca le serie svolte sotto guardrail (fastidio segnalato, giornata
scarica). Senza questo campo, tre sessioni di fila in cui il carico non è salito
*perché glielo abbiamo impedito noi* venivano lette come uno stallo, e l'app
scaricava del 10 % chi si era semplicemente riguardato.

`target` — il bersaglio proposto dal motore quel giorno, salvato insieme al
risultato. Serve a rispondere a una domanda che i soli numeri non permettono:
*il bersaglio era stato centrato o mancato?* Senza, il RIR dichiarato non
sarebbe interpretabile, e confrontare il risultato di ieri col bersaglio di oggi
sarebbe circolare.

`rir` — le ripetizioni di riserva dichiarate. Viene chiesto **per esercizio**,
non per serie, con tre pulsanti (0–1 / 2–3 / 4+), ed è facoltativo: chiederlo a
ogni conferma sarebbe attrito su ogni singolo tocco, e a fine giornata verrebbe
compilato a caso. È applicato a tutte le serie di quell'esercizio nella
sessione, comprese quelle già salvate.

### Store `measurements`

```js
{ id, date, weightKg, calfL, calfR, forearmL, forearmR, note }
```

Indice: `by_date`. Ogni campo può essere `null`: si registra quello che si ha.

### Store `tests`

```js
{ id, date, testId, testName, side: 'L'|'R'|null, value, unit, note }
```

Indici: `by_date`, `by_test`. Un record per valore, non per batteria: si può
compilare metà batteria oggi e metà domani.

I risultati vengono riletti dalle schermate Polpacci e Presa (`testHistory()` in
`analytics.js`), che mostrano baseline, ultimo valore e differenza. Senza quella
rilettura il ciclo N=1 non si chiuderebbe: i test verrebbero registrati e mai
confrontati.

---

## 4. Migrazioni

Dichiarative, per versione, in `js/db.js`:

```js
const MIGRATIONS = {
  1(db) { /* creazione degli store e degli indici */ }
};
```

**Per aggiungere una versione futura:**

1. Alza `DB_VERSION`.
2. Aggiungi `MIGRATIONS[2](db, tx)` che trasforma i dati esistenti.
3. Alza `SCHEMA_VERSION` **solo se cambia la forma dei record**, non se cambiano
   solo gli indici.
4. Aggiungi il passo corrispondente in `migrateBackup()` in `export-import.js`,
   così anche i backup vecchi restano importabili.

`open()` esegue in sequenza tutte le migrazioni da `oldVersion + 1` fino a
`DB_VERSION`: un database fermo alla versione 1 arriva alla 3 passando dalla 2.

**Un backup con `schemaVersion` superiore a quello dell'app viene rifiutato**
con un messaggio esplicito, invece di essere importato a metà.

---

## 5. Persistenza e rischio di perdita dati

WebKit può rimuovere i dati di un'origine per pressione di storage o per
inattività prolungata. Le quote sono per origine e non sono un tetto fisso di
pochi MB (WebKit, *Updates to Storage Policy*), ma la rimozione resta possibile.

**Tre contromisure, in ordine di affidabilità crescente:**

1. `navigator.storage.persist()` viene richiesto a ogni avvio. WebKit lo concede
   in base a euristiche, e l'essere una web app aggiunta alla schermata Home è
   una di quelle. Se non viene concesso, l'app lo dice in home.
2. Promemoria automatico di backup: dopo 40 serie senza alcun backup, o dopo 30
   giorni dall'ultimo.
3. **L'export JSON.** È l'unica garanzia vera, e l'app non fa finta del
   contrario.

---

## 6. Service worker

**Strategie, e perché:**

| Richiesta | Strategia | Motivo |
|---|---|---|
| Navigazione (apertura app) | *network first*, cache come riserva | Un aggiornamento arriva appena c'è rete; senza rete si parte comunque |
| Icone, manifest | cache-first | Facoltativi: se mancano, l'app funziona lo stesso |
| Cross-origin | **non intercettata** | L'app non deve mai poter parlare con terzi |

**Aggiornamenti.** Nessun `skipWaiting()` automatico: una ricarica a sorpresa a
metà serie perderebbe i valori digitati. Il nuovo service worker resta in attesa
e l'app mostra un avviso da toccare. `controllerchange` ricarica una volta sola,
con un flag che impedisce il ciclo di ricariche.

**Precache.** I file vengono scaricati **uno a uno**, non con `addAll()`.
Con `addAll()` un solo asset mancante fa fallire l'intera installazione e l'app
resta senza cache; così, un'icona che manca non compromette il funzionamento
offline.

**Percorsi.** Tutti relativi allo scope. Un percorso assoluto (`/css/app.css`)
funzionerebbe su un dominio proprio e si romperebbe su
`utente.github.io/discobolo/`. Un test verifica che non ce ne siano.

---

## 7. Il motore

### Passi di progressione: come si confrontano due prestazioni

Tendenze e sparkline hanno bisogno di **un numero solo** per punto. La scorciatoia
ovvia — sommare carico e ripetizioni con un peso arbitrario, tipo `kg × 100 + reps`
— è falsa precisione, e in pratica non funziona: con quella formula una
progressione da 5 kg × 8 a 5 kg × 12 varia dello 0,4 % e viene letta come
«stabile», cioè il motore fa progredire il polpaccio e l'app dice che è fermo.
(Era esattamente il difetto trovato dall'ultima revisione, vedi `QA_REPORT.md`.)

`progressSteps()` usa invece una quantità che il programma definisce già da sé:
**quanti incrementi il motore avrebbe proposto** per arrivare a quella
prestazione partendo dai valori iniziali dell'esercizio.

```
passi = passiDiCarico × ampiezzaForbice + (metrica − minimoForbice)
passiDiCarico = (carico − caricoIniziale) / incrementoDiCarico
```

Un passo = una ripetizione, o cinque secondi, o dieci metri, o un incremento di
carico — a seconda dell'esercizio. La soglia di `trend()` è **assoluta**, mezzo
passo: su una scala che parte da zero una soglia percentuale dividerebbe per
zero al primo confronto.

Non è un indice inventato: è la stessa scala su cui il motore prende le sue
decisioni, e la formula è questa, scritta qui.

### Progressione

| `progression.type` | Regola |
|---|---|
| `double` | +1 ripetizione fino al tetto della forbice; al tetto, `+loadStep` e ritorno al minimo |
| `reps` | `+repStep` fino al tetto; al tetto si segnala la variante più dura |
| `time` | `+timeStep` fino al tetto; al tetto, `+loadStep` e ritorno al minimo |
| `distance` | `+distStep` fino al tetto; al tetto, `+loadStep` e ritorno al minimo |
| `load` | Durata fissa, sale solo il carico, e solo se le serie precedenti erano complete |
| `fixed` | Nessuna progressione numerica |

**Correzione in base al RIR** (solo per gli esercizi che dichiarano una forbice
di ripetizioni di riserva, e solo se il valore è stato registrato):

| Condizione | Effetto |
|---|---|
| RIR ≤ minimo−1 **e** bersaglio mancato | si consolida invece di aggiungere |
| RIR ≥ massimo+1 **e** bersaglio centrato | una ripetizione in più del previsto |

Non scavalca mai un guardrail: la correzione si applica solo quando la modalità
è già `progress`.

Arrotondamenti: 1 kg per gli esercizi con bilanciere, 0,5 kg per gli altri.
I tetti si arrotondano **per difetto** (`roundLoadDown`), così un arrotondamento
non può far superare un limite di sicurezza.

### Guardrail

Valutati in `guardrailFor()`, in ordine di precedenza:

1. **Stessa zona segnalata due volte di seguito** → `loadFactor` 0,8, variante,
   una serie in meno.
2. **Zona segnalata oggi** → `loadFactor` 0,9, nessuna progressione.
3. **Recupero "scarico"** → si ripete l'ultima prestazione, cadono gli extra.
4. Altrimenti via libera.

Più: on-ramp sui polpacci (una serie in meno nelle prime 3 esposizioni), lato
più debole come guida negli unilaterali, tetto sull'incremento di carico.

### Rotazione

`nextRotationIndex(i, setsRecorded)` avanza **solo se è stata registrata almeno
una serie**. Una sessione aperta e chiusa a vuoto viene cancellata e la
rotazione resta ferma. Nessun concetto di giorno saltato: la sequenza non
conosce il calendario.

### Retest

Dovuto quando: nessun test registrato, **oppure** ≥18 sessioni completate dopo
l'ultimo test, **oppure** ≥45 giorni.

---

## 8. Import HEVY

**Non distruttivo.** Aggiunge righe marcate `source: 'hevy'`, che restano
distinguibili da quelle prodotte da DISCOBOLO in ogni export.

**Identificatori deterministici.** L'id di ogni riga deriva dal contenuto
(timestamp + titolo + esercizio + indice della serie), quindi reimportare lo
stesso file **non duplica niente**. C'è un test che lo verifica.

**Mappatura prudente.** 27 nomi HEVY sono mappati sugli esercizi DISCOBOLO.
Quello che non è riconosciuto entra comunque con `exerciseId: 'hevy:<nome>'`:
resta consultabile nello storico ma **non alimenta il motore di progressione**.
Nessun dato viene inventato per riempire i buchi.

**Date italiane.** `"15 ago 2026, 12:36"` viene interpretato correttamente;
formati non riconosciuti fanno saltare la riga e vengono contati in `skipped`.

**RPE.** HEVY registra RPE, DISCOBOLO ragiona in RIR. Non li convertiamo: sono
scale diverse e la conversione sarebbe una finta precisione. Il campo resta
vuoto.

---

## 9. Formato di export

### JSON (backup completo)

```json
{
  "format": "discobolo-backup",
  "appVersion": "1.0.0",
  "programVersion": "1.0.0",
  "schemaVersion": 1,
  "exportedAt": "2026-08-19T20:14:00.000Z",
  "counts": { "sessions": 42, "sets": 318, "measurements": 6, "tests": 24 },
  "data": { "meta": [...], "sessions": [...], "sets": [...],
            "measurements": [...], "tests": [...] }
}
```

`validateBackup()` verifica formato, presenza delle cinque sezioni, integrità
degli identificativi e compatibilità di schema **prima** di toccare il database.
L'import produce sempre, e comunque, il backup di sicurezza dello stato
precedente.

### CSV

Tre file. Virgolette e virgole nei campi di testo sono correttamente protette
(test dedicato).

- `discobolo-set-AAAA-MM-GG.csv` — `date, created_at, slot, slot_title,
  exercise_id, exercise, focus, set_index, side, weight_kg, reps, seconds,
  meters, rir, held, warmup, source, note`
- `discobolo-misure-AAAA-MM-GG.csv`
- `discobolo-test-AAAA-MM-GG.csv`
- `discobolo-sessioni-AAAA-MM-GG.csv` — `date, slot, slot_title, status,
  partial, readiness, flags, started_at, ended_at, source, note`

Il quarto file esiste perché recupero dichiarato e zone segnalate sono gli
**ingressi di ogni decisione dei guardrail**: senza, i CSV mostrerebbero cosa è
stato fatto ma non perché il carico è sceso quel giorno.

Ogni file si scarica con **un gesto separato**: iOS Safari concede un solo
download programmatico per interazione dell'utente, quindi quattro `click()` di
fila ne salverebbero uno solo, in silenzio.

---

## 10. Scelte di interfaccia con una ragione tecnica

**Nessun `innerHTML` con dati dell'utente.** Tutto passa da `textContent`.
Le note che scrivi non possono diventare codice.

**Nessun render globale durante la sessione.** Registrare una serie sostituisce
**solo quella riga** del DOM. Ricostruire la pagina intera farebbe perdere lo
scorrimento e i valori già digitati nelle altre righe: con le mani sudate, è un
modo sicuro di perdere dati. Il pulsante di conferma si disabilita durante il
salvataggio, così un doppio tocco non registra due volte.

**Campi mai sotto i 16px.** Sotto quella soglia iOS zooma automaticamente al
focus e l'utente si ritrova la pagina ingrandita a metà serie. C'è un test.

**Niente `user-scalable=no`.** Bloccare lo zoom su un'app che si usa stanchi è
un danno di accessibilità, non una raffinatezza.

**Bersagli tattili ≥ 48px** (verificato a 44 nei test, progettato a 48).

**Colore mai da solo.** Ogni tendenza porta una freccia e una parola.

**`100dvh` oltre a `100vh`**, per la barra di Safari che compare e scompare.

---

## 10-bis. Personalizzazione: due strati, mai uno solo

`program.js` è il programma **consigliato**, costruito sulle prove citate in
`SCIENTIFIC_BASIS.md`. Non viene mai riscritto dall'app: né a runtime, né al
salvataggio, né al ripristino. È una costante.

Le modifiche dell'utente vivono in un secondo oggetto, salvato in `meta` sotto
la chiave `customizations`:

```js
{
  version: 1,
  updatedAt: '2026-08-20T10:12:00.000Z',
  params: {                              // parametri cambiati, per esercizio
    'bike-recovery': { timeRange: [1800, 1800] }
  },
  slots: {                               // composizione cambiata, per slot
    '04': {
      replace: { 'rdl-barbell': 'rdl-single-leg' },   // chiave = esercizio ORIGINALE
      removed: ['reverse-nordic'],
      added:   [{ exerciseId: 'calf-seated-dumbbell', tag: 'POLPACCI', optional: false }]
    }
  }
}
```

Il motore non legge mai `ROTATION` direttamente quando c'è un `custom`: legge
`effectiveBlocks(slotId, custom)` ed `effectiveExercise(id, custom)`. Senza
personalizzazioni le due strade danno esattamente lo stesso risultato, e c'è un
test che lo verifica slot per slot.

**Perché due strati e non uno.**

1. `replace` ha come chiave l'esercizio **originale** dello slot, non quello
   attualmente visibile. Sostituire due volte non produce una catena
   `A→B→C`: produce sempre `A→C`. Rimettere l'originale cancella la voce.
2. Il ripristino è la cancellazione di un oggetto, non una ricostruzione. Non
   c'è modo di ripristinare «male».
3. **Lo storico non viene mai toccato.** Le serie in `sets` conservano il loro
   `exerciseId`: togliere un esercizio dal programma non cancella un solo
   allenamento già fatto, e sostituirlo non rinomina niente all'indietro. Le
   personalizzazioni valgono dalla sessione successiva in poi.

**Compatibilità.** Un backup precedente alla 1.2.0 semplicemente non ha la
chiave `customizations`: `normalizeCustom(null)` restituisce l'oggetto vuoto,
cioè il programma consigliato. Per questo lo schema resta alla versione 1 e non
serve una migrazione. `normalizeCustom` scarta anche gli id di esercizi o di
slot che non esistono, così un backup manomesso o costruito da una versione
futura non manda in errore l'avvio.

**Bersaglio dentro la forbice.** `computeTarget` limita sempre il bersaglio al
tetto prescritto, e al pavimento solo alla prima esposizione. Serve proprio qui:
se porti la cyclette a 40 minuti, la prima seduta deve proporre 40 minuti, non i
15 del punto di partenza scritto nel programma consigliato. Il pavimento non si
applica dopo, altrimenti rialzerebbe un bersaglio che un guardrail aveva
abbassato di proposito.

---

## 11. Estendere il programma

Aggiungere un esercizio: una voce in `EXERCISES` in `js/program.js`, con
`why`, `regions`, `metrics`, `prescription`, `progression`, `start`, `cues`,
e una `alt` se carica una regione fragile. Poi un riferimento in `ROTATION`.

I test di integrità del programma controllano da soli che ogni blocco punti a un
esercizio esistente, che nessun esercizio sia orfano, che le metriche coprano i
valori di partenza e che ogni esercizio su regione fragile abbia una variante.
Se sbagli qualcosa, `node tests/engine.test.mjs` lo dice.
