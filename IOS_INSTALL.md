# DISCOBOLO su iPhone — istruzioni complete

Tempo necessario: **circa 10 minuti**, una volta sola.
Non serve installare niente, non serve un account, non serve pagare nulla.

Se qualcosa non torna, ogni passo ha sotto la voce **"Se non funziona"**.

---

## Parte 1 — Mettere l'app online (dal computer)

GitHub Pages pubblica gratuitamente una cartella di file come sito web. È lì
che vive DISCOBOLO.

### 1. Crea un account GitHub (salta se ce l'hai)

Vai su **github.com**, clicca **Sign up**, segui la procedura.
Serve solo un indirizzo email. È gratuito.

### 2. Crea la repository

1. In alto a destra clicca il **+** → **New repository**.
2. **Repository name**: scrivi `discobolo` (tutto minuscolo, senza spazi).
3. Lascia selezionato **Public**.
   *(Serve: GitHub Pages gratuito pubblica solo repository pubbliche. Attenzione:
   il codice sarà visibile a chiunque — i tuoi allenamenti no, quelli restano
   sul telefono e non vengono mai caricati.)*
4. **Non** spuntare "Add a README file".
5. Clicca **Create repository**.

### 3. Carica i file

1. Scompatta `DISCOBOLO-PWA.zip` sul computer. Ottieni una cartella `DISCOBOLO`.
2. **Aprila.** Dentro devi vedere `index.html`, `manifest.webmanifest`, `sw.js` e
   le cartelle `icons`, `src`, `docs`, `tests`.
   *(`index.html` contiene tutta l'app: se caricassi solo quello, funzionerebbe
   comunque. Le altre cose servono per l'icona sulla Home e per l'uso offline.)*
3. Nella pagina GitHub appena creata, clicca **uploading an existing file**.
4. Trascina nel riquadro **il contenuto** della cartella `DISCOBOLO`:
   tutti i file **e** tutte le cartelle.
   ⚠️ **Non trascinare la cartella `DISCOBOLO` intera.** Devi trascinare quello
   che c'è dentro. Se sbagli, `index.html` finisce in `discobolo/DISCOBOLO/` e
   il sito non si apre.
5. Aspetta che finisca il caricamento (la barra sotto deve arrivare in fondo).
6. In basso clicca **Commit changes**.

**Verifica:** dopo il commit devi vedere `index.html` nell'elenco **principale**
della repository, non dentro un'altra cartella. Se non è così, ricomincia dal
punto 3.

### 4. Accendi GitHub Pages

1. Nella repository, clicca **Settings** (in alto, icona ingranaggio).
2. Nel menu a sinistra, clicca **Pages**.
3. Sotto **Source** scegli **Deploy from a branch**.
4. Sotto **Branch** scegli **main** e cartella **/ (root)**.
5. Clicca **Save**.
6. **Aspetta 2–3 minuti.** Ricarica la pagina: comparirà in alto un riquadro
   verde con l'indirizzo del sito.

Il tuo indirizzo sarà:

```
https://TUONOME.github.io/discobolo/
```

dove `TUONOME` è il tuo nome utente GitHub.

**⚠️ La barra finale conta.** `…/discobolo/` funziona, `…/discobolo` può non
funzionare.

### 5. Provalo dal computer

Apri quell'indirizzo nel browser. Devi vedere una schermata color carta con
scritto **DISCOBOLO** e **"Ciao Davide."**

**Se non funziona:**

| Cosa vedi | Cosa è successo | Come si risolve |
|---|---|---|
| Pagina 404 | Pages non è ancora pronto | Aspetta 5 minuti e ricarica |
| 404 anche dopo 10 minuti | `index.html` non è nella radice | Torna al passo 3 e ricarica i file |
| Elenco di file invece della app | Manca `index.html` | Ricarica `index.html` nella radice |
| **Testo nero su bianco, carattere tipo giornale, link blu sottolineati** | Stai vedendo una **versione vecchia** rimasta in memoria | Vedi il riquadro qui sotto |

> **⚠️ Se avevi già installato una versione precedente**
>
> La prima versione di DISCOBOLO era divisa in otto file, e su iPhone poteva
> comparire come testo grezzo in Times New Roman bloccato su «Apertura del
> database locale…». Adesso l'app è **un file solo** e quel guasto non è più
> possibile — ma il telefono potrebbe avere ancora in memoria la copia vecchia.
>
> Per ripulire: **elimina l'icona vecchia dalla schermata Home**, poi in Safari
> apri **Impostazioni → Safari → Cancella dati siti web** (oppure semplicemente
> apri l'indirizzo con la modalità aereo disattivata e ricarica due volte), e
> reinstalla dal passo 1 della Parte 2.
>
> Se avevi già registrato degli allenamenti nella versione rotta, **prima**
> esportali dalla scheda Dati.

---

## Parte 2 — Installarla sull'iPhone

**Deve essere Safari.** Chrome e Firefox su iPhone non possono installare web
app: il pulsante che serve non esiste. Se ci provi da lì, non troverai la voce
del menu.

1. Apri **Safari** sull'iPhone.
2. Vai all'indirizzo `https://TUONOME.github.io/discobolo/`
   *(comodo: mandatelo via mail o WhatsApp e apri il link)*
3. Aspetta che la pagina si carichi **completamente**.
4. Tocca il pulsante **Condividi** — il quadrato con la freccia verso l'alto,
   in fondo allo schermo al centro.
5. Scorri l'elenco verso il basso.
6. Tocca **"Aggiungi a Home"** (in inglese: *Add to Home Screen*).
7. Il nome proposto è **DISCOBOLO**. Va bene così.
8. Tocca **Aggiungi** in alto a destra.

Sulla schermata Home compare l'icona: una spirale rossa con un disco scuro.

9. **Chiudi Safari.**
10. **Apri l'app dall'icona sulla Home.**

Se si apre a schermo intero, senza la barra degli indirizzi di Safari,
l'installazione è riuscita.

### 11. Primo avvio

Ti chiede quattro numeri: peso, circonferenza dei due polpacci, circonferenza
dei due avambracci. Sono due minuti con un metro da sarto.

Puoi anche toccare **"Salta, mi alleno"** e metterli dopo dalla scheda **Misure**.
Non c'è nessuna penalità: l'app funziona lo stesso.

### 12. Prova che sia offline

1. Attiva la **modalità aereo**.
2. Apri DISCOBOLO dall'icona sulla Home.
3. Deve aprirsi normalmente e permetterti di registrare una serie.
4. Disattiva la modalità aereo.

Se funziona, hai finito.

---

## Regole importanti

### ⚠️ Apri sempre dall'icona sulla Home, non da Safari

Sono **due copie separate** dei dati. Gli allenamenti registrati aprendo il sito
in Safari **non** compaiono nell'app installata, e viceversa. Usa sempre
l'icona.

### ⚠️ Non cancellare l'icona dalla Home

Rimuovere l'icona può cancellare i dati salvati. Se devi farlo, **esporta prima
il backup JSON** dalla scheda Dati.

### ⚠️ Esporta il backup ogni tanto

Safari può liberare lo spazio di una web app rimasta inutilizzata a lungo. È
raro per un'app aperta tre volte a settimana, ma succede.

**Ogni mese circa:** scheda **Dati** → **Backup completo (JSON)** → salvalo su
File, iCloud Drive o mandatelo via mail.

Quel file rimette tutto a posto da zero, su qualunque telefono.

L'app te lo ricorda da sola se passano 30 giorni.

---

## Problemi frequenti

**"Aggiungi a Home" non c'è nel menu Condividi**
Non sei in Safari. Chiudi e riapri il link con Safari.

**L'app si apre ma dentro c'è ancora la barra di Safari**
Hai aperto il segnalibro invece dell'icona della Home. Cerca l'icona con la
spirale rossa nella schermata Home.

**"Il database locale non si apre"**
Hai la **Navigazione privata** attiva, oppure DISCOBOLO è aperto in più schede
di Safari. Chiudi tutte le schede e riapri dall'icona.

**Ho perso i dati**
Scheda **Dati** → **Ripristina da backup JSON** → scegli l'ultimo backup salvato.

**Voglio aggiornare l'app dopo aver cambiato i file su GitHub**
Apri l'app: se c'è una versione nuova compare in basso un avviso da toccare.
Oppure vai in **Dati** → **Cerca aggiornamenti dell'app**.
**I tuoi allenamenti non vengono toccati da un aggiornamento.**

**Voglio usarla anche su un altro telefono**
Esporta il JSON dal primo, installa l'app sul secondo, importa il JSON.
Non c'è sincronizzazione automatica: non c'è nessun server, per scelta.

**Ho un vecchio export HEVY che vorrei importare**
Scheda **Dati** → **Importa storico HEVY (CSV)**. Aggiunge lo storico senza
cancellare niente, e lo tiene marcato come dato importato, distinto da quello
registrato in DISCOBOLO.

---

## Cosa succede ai tuoi dati

Restano su questo iPhone. Nel database locale del browser.

- Non esiste nessun server di DISCOBOLO.
- Nessuna richiesta di rete viene fatta dopo l'installazione.
- Nessun account, nessuna registrazione, nessuna telemetria.
- GitHub vede solo che qualcuno ha scaricato dei file, come per qualsiasi
  pagina web. Non vede cosa ci fai dentro.

Sei l'unico ad avere questi dati. È anche il motivo per cui i backup li devi
fare tu.
