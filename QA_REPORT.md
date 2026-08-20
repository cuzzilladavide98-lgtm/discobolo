# DISCOBOLO — Rapporto di verifica

Versione **1.2.0** · 20 agosto 2026

Questo documento dice cosa è stato verificato davvero e cosa no.
Se qualcosa non è stato provato, è scritto che non è stato provato.

---

## Categorie

| Sigla | Significato |
|---|---|
| **TESTED** | Eseguito automaticamente, con esito osservato. Riproducibile con `node tests/…` |
| **STATICALLY VERIFIED** | Verificato leggendo il codice o con controlli statici, senza eseguire il caso reale |
| **SIMULATED** | Riprodotto in un ambiente che imita il bersaglio ma non è il bersaglio |
| **REQUIRES PHYSICAL IPHONE** | Verificabile solo su un iPhone SE 2022 reale. **Non provato.** |

**Chromium non è Safari.** Tutti i test di browser girano su Chromium 1194
headless. Condividono con WebKit gli standard, non l'implementazione. Ogni
affermazione su iOS in questo documento è classificata **SIMULATED** o
**REQUIRES PHYSICAL IPHONE**, mai TESTED.

---

## Riepilogo

| | Numero | Esito |
|---|---|---|
| Test del motore, delle analitiche e della personalizzazione (Node) | 120 | tutti passati |
| Test di integrazione nel browser (Chromium) | 130 | tutti passati |
| **Totale** | **250** | **tutti passati** |

Riprodurli:

```bash
node tests/engine.test.mjs      # 120, nessuna dipendenza
npm install playwright
node tests/browser.test.mjs     # 130, serve l'app sotto /discobolo/ a 375×667
```

Esecuzione del 20 agosto 2026, Chromium 1194 headless, viewport 375×667,
app servita sotto `/discobolo/`: **120 passati / 0 falliti** e
**130 passati / 0 falliti**.

---

## 1. Programma e motore — TESTED

`tests/engine.test.mjs` · 79 test · Node puro, nessun browser

**Integrità del programma (9)**
Ogni blocco della rotazione punta a un esercizio esistente · ogni esercizio ha
motivazione, metriche, prescrizione, progressione e valori di partenza · nessun
esercizio orfano · le metriche coprono i valori di partenza · polpacci in 3
slot e presa in 5 · **ogni slot sta fra 20 e 50 minuti** · **la durata stimata
non contraddice quella dichiarata dallo slot** · almeno 5 qualità di presa
distinte, **compreso il lato estensorio**.

**Lettura dello storico (6)**
Raggruppamento per esposizione · esclusione delle serie non eseguite · negli
esercizi unilaterali la progressione segue il **lato più debole** · nei
bilaterali si prende il set migliore · **due sessioni nello stesso giorno:
vince la più recente** · senza timestamp vince l'ultima inserita.

**Progressione (14)**
Prima esposizione dai valori di riferimento · doppia progressione sotto e sopra
il tetto · arrotondamenti a 1 kg per il bilanciere e 0,5 kg altrove · scarico
dopo 3 esposizioni ferme, **non** dopo 2 · progressione a tempo, a distanza, a
ripetizioni · isometrie tendinee che salgono solo con serie complete · tetto
sull'incremento di carico su **tutti** gli esercizi a tutti i carichi ·
un carico fuori scala nello storico non viene rilanciato · on-ramp dei polpacci
(2 serie invece di 3 nelle prime 3 esposizioni) · tre esposizioni consecutive
nello stesso giorno progrediscono davvero.

**Guardrail (10)**
Via libera senza segnalazioni · fastidio → −10 % e nessuna progressione ·
fastidio ripetuto → −20 % e variante · recupero scarso → mantenimento · un
fastidio non correlato non tocca l'esercizio · gomito → variante isometrica per
il braccio di ferro · ogni esercizio su regione fragile ha una variante ·
**le serie svolte sotto guardrail non contano come stallo**.

**Sessione e rotazione (6)**
Una prescrizione per ogni blocco · giornata scarica → cadono gli extra · la
rotazione avanza solo con almeno una serie registrata · indice ciclico che
tollera valori negativi ed enormi · tre giorni di pausa non cambiano la
prossima sessione · stima dei minuti mai zero o NaN.

**RIR (6)**
Senza RIR la progressione resta quella dei numeri · RIR a zero con bersaglio
mancato → si consolida · RIR alto con bersaglio centrato → una ripetizione in
più · il RIR non può spingere oltre il tetto della forbice · **il RIR non
scavalca un guardrail attivo** · gli esercizi senza forbice RIR ignorano il
valore registrato.

**Analitiche (16)**
I passi di progressione crescono quando cresce la prestazione · **regressione:
una progressione a carico costante non viene più letta come "stabile"** (su
quattro esercizi diversi) · un calo viene letto come calo · una prestazione
identica è stabile · sotto tre punti non si dichiarano tendenze · per ogni
esercizio a metrica numerica migliorare la metrica aumenta i passi · il volume
conta solo le serie dirette, non l'esposizione indiretta · riscaldamenti e serie
non eseguite escluse · una serie per lato conta una volta · la finestra
temporale esclude il vecchio · la storia di un test dà baseline, ultimo e
differenza · con un valore solo è baseline, non tendenza · i test si dividono
per focus e lato · i riepiloghi non producono NaN con database vuoto · le
capacità non contengono valori non formattati · sparkline e formattazioni
reggono i casi limite.

**Retest (5)** · **Scenari N=1 (2)**
12 sessioni simulate: la rotazione cicla, il polpaccio progredisce, la presa
compare · 6 esposizioni con Achille sempre segnalato: **il carico non sale mai**.

---

## 2. Interfaccia e integrazione — TESTED su Chromium / SIMULATED per iOS

`tests/browser.test.mjs` · 101 test · viewport 375 × 667, `isMobile`, `hasTouch`,
app servita sotto il sottopercorso `/discobolo/`.

**Percorsi e pubblicazione — TESTED**
L'app si carica sotto un sottopercorso · nessun percorso assoluto in
`index.html` né in `sw.js` · manifest con `start_url` e `scope` relativi ·
**tutte le icone dichiarate esistono e sono file veri** · nessuna richiesta
verso host esterni · nessun errore in console · il service worker si registra
con lo scope corretto.

**Onboarding e home — TESTED**
Onboarding già personalizzato (nome, priorità, il buco sui polpacci) ·
**nessun segnaposto**: nessun "Lorem", "TODO", "Coming soon", "undefined",
"NaN", "[object Object]" in tutta l'interfaccia · si può saltare la baseline ·
la home mostra priorità, durata, posizione nella rotazione, stato dei due focus
e stato del retest · pulsante INIZIA ≥ 64 px di altezza e a tutta larghezza ·
nessun overflow orizzontale · **ogni bersaglio tattile ≥ 44 px**.

**Sessione — TESTED**
Un esercizio alla volta · prescrizione, motivazione e prestazione precedente
presenti · **campi precompilati col target** · una serie si registra con un solo
tocco · parte il timer di recupero · si può annullare · si attraversano tutti
gli esercizi senza errori · chiudendo, la rotazione avanza · i dati sono davvero
in IndexedDB · **sopravvivono al ricaricamento della pagina**.

**Rotazione e progressione su più giri — TESTED**
Un giro completo cicla 02→03→04→05→06→07→01 · tre esposizioni consecutive dello
slot 04 danno 8 → 9 → 10 ripetizioni · l'on-ramp finisce alla quarta esposizione
(2 serie → 3) · al tetto delle 12 ripetizioni il carico sale da 5 a 7,5 kg.

**Schermate — TESTED**
Polpacci, Presa, Misure, Atleta, Dati aprono con contenuti reali, senza
`undefined`/`NaN` e senza overflow · la schermata polpacci mostra la finestra di
volume 6–12 e tutte e cinque le qualità · **la schermata presa non contiene
punteggi compositi né radar chart** · la privacy è dichiarata a schermo.

**Misure e test — TESTED**
Una misurazione si salva e compare nello storico · l'asimmetria è calcolata e
accompagnata dall'indicazione giusta · i test di baseline riprogrammano il
retest · **i moduli non sono precompilati col valore vecchio** (che creerebbe
un dato finto) e mostrano il precedente come riferimento · salvare le misure
non azzera il modulo dei test compilato accanto.

**Export e import — TESTED**
Backup JSON valido e completo, con tutte e cinque le sezioni e le tre versioni ·
**quattro CSV** con intestazioni corrette, compreso quello delle sessioni con
recupero dichiarato e zone segnalate · ogni CSV si scarica con un gesto separato
· virgole e virgolette protette nei campi di testo · un backup non valido viene rifiutato con un messaggio comprensibile ·
un backup con schema futuro viene rifiutato · **export → import restituisce
esattamente gli stessi dati** · l'import produce sempre il backup di sicurezza
del prima.

**Import HEVY — TESTED**
Il CSV reale di Davide viene importato · le righe restano marcate `hevy` e
distinguibili · **reimportare lo stesso file non duplica nulla** · un CSV che
non è un export HEVY viene rifiutato · le date italiane (`15 ago 2026, 12:36`)
sono interpretate correttamente · il parser gestisce virgolette, virgole e a
capo interni · **lo stesso esercizio ripetuto in una sessione non si
sovrascrive** · **i riscaldamenti non contano nella dose settimanale**.

**RIR, test N=1 e lato estensorio — TESTED**
Il RIR si registra con un tocco e finisce nel database · il bersaglio proposto
viene salvato insieme alla serie · gli esercizi senza forbice RIR non mostrano
il selettore · lo slot 05 contiene il lavoro per gli estensori del polso · la
schermata polpacci mostra il confronto baseline/retest con la differenza · senza
test la schermata invita a registrare la baseline · **la formula della tendenza
è dichiarata nell'interfaccia**.

**Guardrail nell'interfaccia — TESTED**
Segnalando l'Achille il polpaccio non progredisce e lo dice · uscire da una
sessione vuota non fa avanzare la rotazione · una giornata scarica toglie gli
esercizi extra e ripete l'ultima prestazione.

**Robustezza — TESTED**
Una sessione lasciata aperta viene recuperata alla riapertura e la rotazione
avanza · una sessione aperta e vuota viene scartata · con una sessione aperta la
home dice RIPRENDI e non ne crea una seconda · il tasto di conferma non cancella
al secondo tocco immediato · un valore registrato resta leggibile · annullare
una serie ferma anche il timer · **un backup malformato non svuota il
database** · la corsa si registra in minuti e viene convertita in secondi ·
la scheda attiva è evidenziata correttamente.

**Viewport — TESTED**
375 × 667 (SE 2022), 320 × 568 (SE prima generazione), 667 × 375 (orizzontale),
768 × 1024: nessun overflow, colonna di testo mai oltre 560 px.

**Accessibilità — TESTED**
Lingua, titolo, `<main>`, `<nav>` etichettata, link di salto · ogni campo ha
un'etichetta accessibile · **nessun campo sotto i 16 px** · le tendenze non sono
comunicate dal solo colore (freccia + parola) · nessun font o risorsa esterna
nel CSS · `prefers-reduced-motion` e tema scuro definiti · il tema scuro produce
davvero testo chiaro su fondo scuro.

**Offline — TESTED su Chromium / SIMULATED per iOS**
Con la rete spenta l'app parte dalla cache · **offline si registra una serie e
il dato resta**.

---

## 2-bis. Personalizzazione dell'allenamento (1.2.0) — TESTED

**39 test nuovi in tutto** (25 nel motore, 14 nel browser). Tutti passati.

### Nel motore — `tests/engine.test.mjs`, Node puro

| Cosa | Esito |
|---|---|
| Senza personalizzazioni il programma effettivo è identico a quello consigliato, slot per slot | passato |
| Senza personalizzazioni `buildSession` dà gli stessi esercizi e la stessa durata di prima | passato |
| `program.js` non viene mai mutato da una modifica (confronto byte a byte prima/dopo) | passato |
| Cyclette a 20, 30, 40, 60 minuti | passato |
| Cyclette a 60 minuti: la durata stimata della sessione sale davvero | passato |
| Il bersaglio proposto è quello personalizzato, non il punto di partenza del programma | passato |
| Un valore rimesso uguale all'originale smette di essere una modifica | passato |
| RDL bilaterale → RDL a una gamba, nella stessa posizione dell'ordine | passato |
| Sostituire due volte non crea una catena: la chiave resta l'esercizio originale | passato |
| Rimettere l'originale cancella la personalizzazione | passato |
| Il motore allena il sostituto e non il vecchio esercizio | passato |
| L'avvertimento c'è, è una riga sola, e **non blocca** la scelta | passato |
| Nessun filtro: tutte le 58 alternative restano scegliibili, solo ordinate | passato |
| Braccio di ferro rimosso: sparisce dallo slot e la sessione si accorcia | passato |
| Braccio di ferro sostituito con curl inverso | passato |
| Uno slot svuotato del tutto non rompe la costruzione della sessione | passato |
| Esercizio aggiunto: va in coda e viene allenato | passato |
| Un esercizio tolto e rimesso torna al suo posto, non in fondo | passato |
| Serie, forbice di ripetizioni e recupero cambiati insieme | passato |
| Tenute e ripetizioni per le isometrie; metri per i trasporti | passato |
| Valori assurdi (serie negative, forbice invertita, testo) rifiutati senza rompere niente | passato |
| Ripristino di un solo slot; ripristino totale; gli altri slot non vengono toccati | passato |
| **Rimuovere un esercizio non cancella le serie già registrate** | passato |
| **Sostituire non rinomina il movimento nello storico** | passato |
| Il nuovo esercizio parte dalla sua base, non eredita il carico del vecchio | passato |
| Le schermate Polpacci e Presa seguono la sostituzione invece di dire «mai registrato» | passato |
| Personalizzazioni assenti, manomesse o di una versione futura: si riparte dal consiglio | passato |
| Le personalizzazioni sopravvivono a un giro completo di export e import | passato |

### Nel browser — `tests/browser.test.mjs`, Chromium a 375×667

| Cosa | Esito |
|---|---|
| Dalla home si arriva alla modifica in un tocco; tutti e sette gli slot sono raggiungibili | passato |
| La cyclette si porta a 30 minuti **dall'interfaccia**, non dalla console | passato |
| Il valore finisce davvero su IndexedDB, non solo a schermo | passato |
| Chiudendo e riaprendo l'app resta 30 minuti | passato |
| Aprendo l'app da zero in un'altra scheda resta 30 minuti | passato |
| La sessione successiva propone davvero 30 minuti | passato |
| RDL → RDL a una gamba dall'interfaccia; l'etichetta «sostituito» compare | passato |
| La sostituzione sopravvive al riavvio e la home mostra il nuovo esercizio | passato |
| Braccio di ferro rimosso dall'interfaccia; la rimozione sopravvive al riavvio | passato |
| Nessuna conferma da firmare: compare «Annulla» | passato |
| **Lo storico non è stato riscritto**: la serie del 1 luglio è ancora lì, con lo stesso id, carico e ripetizioni | passato |
| Ripristino di un solo slot e ripristino totale; **il ripristino non tocca lo storico** | passato |
| A 375×667 la schermata non straborda, nemmeno con i pannelli aperti; i tre pulsanti restano ≥ 44 px | passato |
| Le personalizzazioni finiscono nel backup JSON | passato |
| **Con il solo `index.html` raggiungibile (tutto il resto 404) la modifica funziona e viene salvata** | passato |

L'ultima riga è la più importante: `alternatives.js` e `customization.js` sono
compilati dentro `index.html`, non caricati a parte. Il test lo dimostra
servendo di proposito 404 su qualunque altro file.

### Difetto trovato scrivendo questi test, e corretto

Portando la cyclette a 40 minuti, la **prima** seduta continuava a proporre 15
minuti: senza storico, il motore partiva dal valore di riferimento scritto nel
programma consigliato e ignorava la forbice appena impostata. Corretto in
`computeTarget` limitando il bersaglio alla forbice prescritta — sempre al
tetto, e al pavimento solo alla prima esposizione, per non rialzare un
bersaglio che un guardrail aveva abbassato di proposito. Tre test coprono il
caso.

---

## 3. Il guasto trovato sul telefono vero

Questa sezione esiste perché la versione 1.0.0 **non funzionava sul telefono di
Davide**, e nessuno dei 171 test lo aveva visto.

**Cosa si vedeva:** l'app in HTML grezzo — Times New Roman, link blu
sottolineati, nessuno stile — bloccata sul messaggio «Apertura del database
locale…». Cioè: `index.html` caricato, `css/app.css` e `js/app.js` **no**.

**Perché i test non l'avevano visto:** servivano la repository da un server che
rispondeva correttamente a ogni richiesta. Verificavano che i percorsi fossero
relativi e che gli asset esistessero *sul disco*, mai che l'app sopravvivesse
se non arrivavano. Era il collaudo della strada felice della mia stessa
architettura.

**Correzione strutturale.** L'app è diventata **un file solo**: `index.html`
contiene CSS e JavaScript. Manifest, icone e service worker restano separati ma
sono facoltativi. La superficie di guasto è passata da otto file obbligatori a
uno.

**Test aggiunti** (`browser.test.mjs`, sezione «resistenza ai file mancanti»),
che riproducono il guasto invece di descriverlo — il server risponde 404 a tutto
tranne `index.html`:

- con solo `index.html` raggiungibile, l'app parte;
- il font è quello di sistema e il fondo è a tema (senza CSS sarebbero Times New
  Roman e bianco: è esattamente il sintomo osservato);
- con solo `index.html` si registra una serie e il dato resta in IndexedDB;
- se il codice va in errore, l'utente **legge** cosa è successo e cosa può fare,
  invece di restare davanti a una schermata muta;
- il service worker precarica solo file che esistono davvero.

**Difetti trovati guardando la prima schermata del file unico**, non da un test:
la respirazione 90/90 da 100 secondi mostrava «1.7 min» nel campo mentre il
bersaglio sopra diceva «1′40″»; partiva un timer di recupero da un minuto su un
esercizio che ha recupero zero (`rest || 60` trasformava lo zero in sessanta);
la barra del recupero sbordava a destra e il pulsante «Salta» finiva fuori
schermo. Tutti e tre corretti, tutti e tre con un test che li copre.

**Lezione, scritta per non ripeterla:** un test che verifica la propria
architettura nelle proprie condizioni ideali non è una verifica, è una
tautologia. I test che contano sono quelli che rompono qualcosa di proposito.

---

## 4. Difetti trovati e corretti durante il QA

Non è un elenco di cose andate bene: sono bug veri, trovati dai test o
dall'audit avversariale, e corretti.

| Difetto | Come si sarebbe manifestato | Trovato da |
|---|---|---|
| **Due sessioni nello stesso giorno ordinate al contrario** | Il motore leggeva come "ultima" l'esposizione sbagliata: la progressione si bloccava e scattava uno scarico immotivato | test del motore |
| **Ricostruzione dell'intera pagina a ogni serie registrata** | Perdita dello scorrimento e dei valori digitati nelle altre righe | test di integrazione |
| **Ripristino non atomico** | Un backup con una riga malformata svuotava il database e il backup di sicurezza non veniva mai consegnato: **perdita totale dello storico** | audit software |
| **Sessione persa se iOS scarta la PWA** | Sessione bloccata su `active` per sempre, rotazione ferma, serie contate due volte rifacendo lo slot | audit software |
| **Ricarica automatica al primo avvio** | `clients.claim()` faceva ricaricare la pagina cancellando l'onboarding a metà | audit software |
| **Connessione IndexedDB morta mai riaperta** | Dopo una sospensione, ogni serie registrata falliva per il resto dell'allenamento | audit software |
| **Doppio tocco su "Chiudi sessione"** | La rotazione saltava uno slot intero | audit software |
| **Portale captive di Wi-Fi pubblico** | La pagina di login veniva salvata al posto dell'app, anche offline | audit software |
| **Moduli ES aggiornati uno alla volta** | `app.js` nuovo + `ui.js` vecchio = schermo bianco permanente | audit software |
| **Identificativi HEVY che collidono** | Lo stesso esercizio ripetuto in una sessione perdeva metà delle serie, in silenzio | audit software |
| **Riscaldamenti HEVY contati come dose** | La dose settimanale di polpaccio risultava ~1,6× la reale | audit software |
| **Le serie sotto guardrail contate come stallo** | Chi si riguardava per un fastidio veniva punito con uno scarico del 10 % | audit software |
| **Modulo misure precompilato col valore vecchio** | Salvare per abitudine creava una misura di oggi identica a quella di un mese fa: un dato finto nella serie che l'app esiste per seguire | audit UX |
| **`Avanti →` non riportava in cima** | Ogni cambio esercizio lasciava l'utente in fondo alla pagina nuova, 4–6 volte per sessione | audit UX |
| **Tasto di conferma che diventa "cancella" nello stesso punto** | Un doppio tocco su schermo bagnato registrava e poi cancellava, senza avviso | audit UX |
| **Input disabilitati sbiaditi da iOS** | Il valore appena registrato diventava la cosa meno leggibile dello schermo | audit UX |
| **Pulsante "Vai" del check-in sotto la barra delle schede** | Per iniziare bisognava scorrere oltre otto domande sul dolore | audit UX |
| **Corsa da registrare in "1500 s"** | Conto a mente col fiato corto | audit UX |
| **Contrasto `--ink-3` a 4,47:1** | Testo piccolo illeggibile in piena luce | audit UX |
| **`S1 SX` che andava a capo** | Righe di altezza diversa proprio negli esercizi unilaterali | audit UX |
| **Il link di salto rompeva il router** | Un utente con VoiceOver veniva rispedito alla home | audit UX |
| **`toast()` cancellava l'avviso di aggiornamento** | Spariva l'unica via per aggiornare l'app | audit UX |
| **Il pulsante "Cerca aggiornamenti" poteva non fare nulla** | Un aggiornamento già scaricato restava inattivo per sempre | audit software |
| **"Cancella tutti i dati" cancellava anche se il download falliva** | La rete di sicurezza promessa non esisteva | audit software |
| **Tre CSV scaricati in un solo gesto** | Su iOS ne arrivava uno solo, in silenzio, mentre l'app diceva "CSV generati" | audit software |
| **`e'`, `piu'`, `qualita'` a schermo** | ~46 stringhe visibili con l'apostrofo al posto dell'accento | audit UX |

### Seconda tornata: revisione finale contro il brief originale

| Difetto | Come si sarebbe manifestato | Gravità |
|---|---|---|
| **Punteggio composito `kg × 100 + metrica` per tendenze e sparkline** | Il caso peggiore possibile: il motore fa progredire il polpaccio da 8 a 12 ripetizioni e l'app scrive **"stabile"** (+0,4 %). Colpiva tutte e cinque le qualità di presa, tutte e cinque quelle di polpaccio, le schede in home e la vista Atleta. E contraddiceva la promessa dichiarata a schermo di non usare indici inventati | **critica** |
| **`js/analytics.js` senza un solo test** | È il motivo per cui il difetto qui sopra era arrivato fino alla release: il modulo che produce ogni numero di quattro schermate su sei non aveva copertura | **critica** |
| **Risultati dei test mai riletti** | La batteria N=1 veniva registrata e non confrontata con niente: il ciclo baseline → retest non si chiudeva, e i dodici minuti di misurazioni non servivano a nulla | alta |
| **RIR prescritto ma non registrabile** | «lascia 1–2 nel serbatoio» era testo decorativo: il campo `rir` restava vuoto per sempre, esportato come colonna CSV sempre nulla | media |
| **Estensori del polso e supinazione assenti** | Quattro esercizi di presa su cinque caricano il lato flessorio, e la regione `gomito` è il rischio più concreto del blocco. Il contrappeso mancava, senza che fosse una decisione dichiarata | media |
| **Durate dichiarate contraddette dalla stima** | Lo slot 06 veniva annunciato come 17 minuti (sotto il minimo promesso di 20) perché i viaggi di slitta venivano contati come ripetizioni da 4 secondi | media |
| **CSV senza le sessioni** | Recupero dichiarato e zone segnalate — gli ingressi di ogni decisione dei guardrail — non erano esportabili nel formato pensato per l'analisi esterna | bassa |
| **Riferimento 12 con titolo e rivista sbagliati** | Citazione verificabile ma trascritta male, e descritta come revisione sistematica quando è una rassegna narrativa | bassa |
| **`icons/icon-64.png` non referenziata** | Asset morto nella repository | bassa |
| **Percorso del binario Chromium scritto nei test** | Riferimento all'ambiente di sviluppo dentro la release | bassa |

---

## 5. Verificato staticamente — STATICALLY VERIFIED

- **Zero dipendenze a runtime.** Nessun `import` da URL, nessun tag `<script>`
  esterno, nessun `@import` nel CSS, nessun font remoto. Verificato anche a
  runtime: nessuna risorsa fuori origine.
- **Nessun `innerHTML` con dati dell'utente.** Il costruttore `el()` espone una
  proprietà `html`, mai usata in tutto il progetto; tutto il testo passa da
  `textContent`. Le note scritte dall'utente non possono diventare codice.
- **Nessun segreto, nessuna chiave API, nessun endpoint.**
- **Nessun percorso dell'ambiente di sviluppo** nei file pubblicati.
- **Nessun TODO bloccante, nessun segnaposto, nessun pulsante finto.**
- **Migrazioni dello schema** dichiarative e sequenziali; un backup con schema
  più recente dell'app viene rifiutato invece di essere importato a metà.
- **Cache-first sugli asset dell'app**, così tutti i moduli provengono sempre
  dalla stessa generazione di cache.
- **Nessun percorso dell'ambiente di sviluppo nei test**: il binario di Chromium
  si indica con la variabile `PW_CHROMIUM`, altrimenti si usa quello di
  Playwright.
- **La formula dei passi di progressione è documentata** in `DATA_MODEL.md` §7 e
  dichiarata nell'interfaccia della schermata Presa.

---

## 6. Simulato, non provato sul bersaglio — SIMULATED

| Cosa | Come è stato simulato | Cosa resta incerto |
|---|---|---|
| Viewport iPhone SE 2022 | Chromium a 375 × 667, `isMobile`, `hasTouch`, DPR 2 | Rendering reale del testo, safe area, barra di Safari che compare e scompare |
| Funzionamento offline | `context.setOffline(true)` con service worker attivo | La gestione della cache di WebKit differisce da quella di Chromium |
| Pubblicazione su GitHub Pages | Server locale che serve la repo sotto `/discobolo/` | Intestazioni, cache e comportamento reali di GitHub Pages |
| Tema scuro | `emulateMedia({ colorScheme: 'dark' })` | Resa su LCD in luce ambiente forte |

---

## 7. Non provato — REQUIRES PHYSICAL IPHONE

Nulla di quanto segue è stato verificato. Sono i punti da controllare al primo
utilizzo reale.

1. **"Aggiungi a Home" e modalità standalone.** Che l'icona compaia con l'aspetto
   giusto e che l'app si apra senza la barra di Safari.
2. **Safe area e `100dvh`.** Che nulla finisca sotto la barra di sistema e che il
   layout non salti quando la barra di Safari compare e scompare.
3. **Persistenza dello storage.** Se WebKit conceda `navigator.storage.persist()`
   a questa web app. In caso contrario, l'app lo dice in home; il backup JSON
   resta l'unica garanzia.
4. **Rimozione dei dati per inattività.** Non verificabile in giorni.
5. **Screen Wake Lock.** Supportato nelle web app della schermata Home da
   iOS 18.4 in poi. Il codice lo richiede con rilevamento di funzionalità e, se
   non c'è, semplicemente non lo usa. **Non provato su dispositivo.**
6. **Comportamento con la tastiera aperta** durante l'inserimento di una serie.
7. **Scaricamento dei file di export** da una web app in standalone: iOS gestisce
   i download diversamente da Safari normale. Ogni esportazione è stata separata
   in un gesto proprio proprio per questo, ma la verifica manca.
8. **Il ciclo di aggiornamento** con un service worker già installato, su WebKit.
9. **Vibrazione a fine recupero.** `navigator.vibrate` non esiste su iOS: il
   timer arriva a "pronto" visivamente e basta. Comportamento previsto, non un
   difetto.
10. **Leggibilità reale** su LCD 4,7" alla luce del sole.

---

## 8. Limiti noti, per scelta

- **Nessuna sincronizzazione fra dispositivi.** Non c'è un server. Per passare a
  un altro telefono: export JSON → import.
- **Nessuna notifica push.** Richiederebbe un server e un servizio di push.
- **Nessun promemoria programmato.** iOS non lo consente in modo affidabile a una
  web app senza notifiche.
- **Nessun backup automatico su cloud.** Sarebbe in contraddizione con il
  principio dei dati locali. Il promemoria di export è il compromesso scelto.
- **Un solo kettlebell da 20 kg**: la progressione di swing e goblet squat è per
  ripetizioni, non per carico. Limite dell'attrezzatura, non del software.
- **Le isometrie per l'Achille non replicano il protocollo originale.** Il
  criterio "90 % MVC" non è misurabile in casa; si usa un proxy dichiarato in
  `SCIENTIFIC_BASIS.md` §2.5.

---

## 9. Cosa controllare il primo giorno

0. **L'app appare col fondo color carta e il carattere di sistema?** Se vedi
   Times New Roman e link blu, stai guardando una copia vecchia rimasta in
   memoria: vedi il riquadro in `IOS_INSTALL.md` §5.
1. Aprire dall'icona sulla Home: si apre a schermo intero, senza barra di Safari?
2. Registrare una serie: il campo è precompilato, un tocco basta?
3. Chiudere l'app, riaprirla: i dati ci sono ancora?
4. Modalità aereo: l'app parte e permette di registrare?
5. Scheda Dati → Backup completo: il file JSON arriva davvero?
6. Se un pulsante non fa quello che dice, è un bug: va tolto o corretto.

---

*Se qualcosa in questo documento risulta più ottimistico della realtà,
il documento è sbagliato e va corretto.*
