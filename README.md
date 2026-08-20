# DISCOBOLO

**Human Performance System** — v1.2.0

Un sistema di allenamento personale e il software che lo rende usabile davvero.
Rotazione a sette slot con specializzazione su **polpacci** e **presa**.
Progressive Web App: funziona offline, i dati restano sul telefono, non c'è
nessun server.

---

## Metterla online in 10 minuti

1. Scarica `DISCOBOLO-PWA.zip` e **scompattalo**.
2. Su [github.com](https://github.com) crea una repository **pubblica** chiamata
   `discobolo`.
3. Clicca **uploading an existing file** e trascina **il contenuto** della
   cartella scompattata — tutti i file e tutte le cartelle.
   ⚠️ Non la cartella intera: quello che c'è dentro. **`index.html` deve finire
   nella radice della repository**, non dentro un'altra cartella.
   Se carichi solo `index.html`, l'app funziona lo stesso: perdi l'icona sulla
   Home e l'uso offline, niente di più.
4. **Commit changes**.
5. **Settings → Pages → Source: Deploy from a branch → Branch: main → / (root) → Save**.
6. Aspetta 2–3 minuti. Il tuo indirizzo è:
   `https://TUONOME.github.io/discobolo/`
7. Aprilo con **Safari** su iPhone.
8. **Condividi** (il quadrato con la freccia) → **Aggiungi a Home**.
9. Apri l'app dall'icona sulla schermata Home.

Istruzioni dettagliate, con la soluzione di ogni intoppo comune:
[`docs/IOS_INSTALL.md`](docs/IOS_INSTALL.md).

**Nessuna compilazione, nessun npm, nessuna chiave API, nessun abbonamento.**
Sono file statici: si aprono anche facendo doppio clic su `index.html`, ma
GitHub Pages serve HTTPS, e senza HTTPS non funziona la modalità offline.

---

## Cosa fa

**La home risponde a una domanda sola: cosa faccio adesso.**
Prossima sessione, durata prevista, priorità, un pulsante enorme.

- **Rotazione, non calendario.** Se salti tre giorni non sei indietro di niente:
  la prossima sessione è semplicemente la successiva della sequenza.
- **Un esercizio alla volta.** Perché è lì, quanto fare oggi, cosa avevi fatto
  l'ultima volta. Campi già compilati con il target: una serie si registra con
  un tocco solo.
- **Progressione automatica.** Il motore legge lo storico e propone il carico.
  Se segnali un fastidio o una giornata scarica, non progredisce e te lo dice.
- **Due schermate di controllo**, Polpacci e Presa, con numeri veri: dose
  settimanale, tendenze, circonferenze, differenza destra/sinistra.
  Nessun punteggio inventato, nessun radar chart.
- **Offline davvero.** Dopo l'installazione non fa nessuna richiesta di rete.
- **Export completo.** JSON per il backup, CSV per analizzarli altrove.
  Import di un vecchio export HEVY compreso.
- **L'allenamento lo decidi tu.** Ogni esercizio si modifica, si sostituisce o
  si toglie dall'app: serie, ripetizioni, durata, recupero, distanza.
  Il programma consigliato resta lì sotto e si può ripristinare in due tocchi.
  Quello che hai già fatto non viene mai riscritto.

---

## Privacy

I tuoi dati restano nel database locale di questo telefono.

Nessun account. Nessun server. Nessuna telemetria. Nessun analytics.
Nessun font esterno, nessuna CDN, nessuna API.
Dopo il primo caricamento, l'app **non parla con nessuno**.

Il rovescio della medaglia: i backup li devi fare tu.
**Scheda Dati → Backup completo (JSON)**, una volta al mese. L'app te lo ricorda.

---

## La documentazione

| File | Cosa contiene |
|---|---|
| [`docs/PROGRAM.md`](docs/PROGRAM.md) | Il programma completo, slot per slot, con il ragionamento |
| [`docs/SCIENTIFIC_BASIS.md`](docs/SCIENTIFIC_BASIS.md) | Le prove dietro ogni scelta, con gradi di fiducia e bibliografia verificabile |
| [`docs/TESTING_PROTOCOL.md`](docs/TESTING_PROTOCOL.md) | Come misurarsi in modo ripetibile |
| [`docs/IOS_INSTALL.md`](docs/IOS_INSTALL.md) | Installazione passo per passo, con i rimedi |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | Architettura, schema dati, migrazioni |
| [`docs/QA_REPORT.md`](docs/QA_REPORT.md) | Cosa è stato davvero verificato, e cosa no |

---

## Struttura

```
DISCOBOLO/
├── index.html              ← TUTTA L'APP: CSS e JavaScript sono qui dentro
├── manifest.webmanifest    facoltativo: icona sulla schermata Home
├── sw.js                   facoltativo: funzionamento offline
├── icons/                  facoltativo: 64, 192, 512, maskable, apple-touch
├── src/                    i sorgenti leggibili, da cui si costruisce index.html
│   ├── program.js          esercizi e rotazione — DATI, non codice
│   ├── alternatives.js     le alternative sostituibili — DATI
│   ├── customization.js    le tue modifiche sopra il consiglio — puro
│   ├── training-engine.js  progressione e guardrail — puro, testabile
│   ├── analytics.js        volumi e tendenze — puro
│   ├── db.js               IndexedDB, migrazioni, backup
│   ├── export-import.js    JSON, CSV, import HEVY
│   ├── ui.js               costruzione del DOM
│   ├── app.js              stato, routing, sessione
│   ├── app.css             tema carta, ottimizzato per iPhone SE
│   └── index.template.html il guscio in cui vengono incorporati
├── build.mjs               unisce src/ in index.html (solo se modifichi il codice)
├── docs/                   la documentazione qui sopra
├── tests/                  180 test, eseguibili con Node
└── DISCOBOLO-MANUALE.pdf   manuale tascabile, leggibile su iPhone SE
```

### Perché un file solo

La prima versione era otto file in tre cartelle. Su GitHub Pages, su un iPhone
vero, `index.html` si è caricato e `css/app.css` e `js/app.js` no: l'app è
comparsa come HTML grezzo in Times New Roman, bloccata su «Apertura del database
locale…». I test non l'avevano visto perché il server di prova serviva sempre
tutto.

Adesso **se `index.html` si carica, l'app funziona**. Manifest, icone e service
worker restano file separati, ma sono tutti facoltativi: senza, perdi l'icona
sulla Home e il funzionamento offline, non l'allenamento. C'è un test che serve
di proposito il solo `index.html` e verifica che si possa registrare una serie.

**HTML, CSS e JavaScript puro.** Nessun framework, nessuna dipendenza a runtime,
nessuna build da eseguire per usarlo: `index.html` è già costruito e versionato.
`build.mjs` serve solo se modifichi i sorgenti in `src/`.

---

## Test

```bash
node tests/engine.test.mjs     # 120 test di motore, analitiche e personalizzazione
```

```bash
npm install playwright          # solo per i test nel browser
node tests/browser.test.mjs     # 130 test di integrazione
```

Fra questi, quattro riproducono di proposito il guasto visto su iPhone: servono
**solo `index.html`** e verificano che l'app parta, che il tema si applichi e
che una serie si registri comunque.

I test del browser servono l'app sotto un **sottopercorso** (`/discobolo/`) per
riprodurre le condizioni di GitHub Pages, e girano a **375 × 667** come su un
iPhone SE 2022.

Chromium non è Safari: cosa è stato verificato davvero e cosa richiede
necessariamente un iPhone fisico è scritto in
[`docs/QA_REPORT.md`](docs/QA_REPORT.md), senza abbellimenti.

Se modifichi i sorgenti in `src/`, ricostruisci il file unico:

```bash
node build.mjs                  # src/ → index.html, nessuna dipendenza
```

Due strumenti facoltativi:

```bash
node tests/screenshots.mjs      # schermate a 375×667 in ./screenshots
node tests/build-manual.mjs     # rigenera DISCOBOLO-MANUALE.pdf
```

Se Chromium è già installato sulla macchina, indicalo con la variabile
`PW_CHROMIUM=/percorso/del/binario` invece di farlo scaricare a Playwright.

---

## Modificare il programma

**Dall'app, senza toccare niente:** in home, sotto «Inizia», c'è **Modifica
allenamento**. Da lì, per ogni esercizio: *Modifica* (serie, ripetizioni,
durata, recupero, distanza), *Sostituisci* (con un elenco ordinato dal più
simile, e una riga che dice cosa cambia), *Rimuovi*. Si aggiungono esercizi, si
ripristina un singolo slot o tutto il programma. Ogni azione si annulla con un
tocco, e **gli allenamenti già registrati non vengono mai riscritti**.

La regola è una sola: la scienza guida, non blocca. L'app dice in una riga cosa
comporta la scelta, poi la scelta è tua.

**Dal codice**, se vuoi cambiare il punto di partenza per tutti: il programma
consigliato è in `src/program.js` e il catalogo delle alternative in
`src/alternatives.js`, entrambi in forma dichiarativa. Modificarli richiede di
rilanciare `node build.mjs`.

I test di integrità controllano da soli che ogni slot punti a esercizi
esistenti, che nessun esercizio resti orfano, che ogni esercizio su una regione
fragile abbia una variante di scarico e che ogni slot resti fra 20 e 50 minuti.
Se rompi qualcosa, `node tests/engine.test.mjs` te lo dice.

---

## Licenza

MIT — vedi [`LICENSE`](LICENSE).

---

*Non avere l'aspetto di un atleta. Diventare un atleta, e lasciare che
l'aspetto ne sia la conseguenza.*
