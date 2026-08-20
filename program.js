/* =============================================================================
   DISCOBOLO — program.js
   Definizione dichiarativa del programma: esercizi, qualità, rotazione.
   Questo file è la SINGOLA FONTE DI VERITA' della prescrizione.
   Il motore (training-engine.js) legge questi dati, non contiene testo hardcoded.

   Razionale scientifico completo: docs/SCIENTIFIC_BASIS.md
   Descrizione discorsiva del programma: docs/PROGRAM.md
   ========================================================================== */

import { ALTERNATIVES } from './alternatives.js';

export const PROGRAM_VERSION = '1.2.0';

/* -----------------------------------------------------------------------------
   METRICHE
   weightKg  kg              reps  ripetizioni
   seconds   secondi         meters metri
   rir       ripetizioni di riserva (opzionale, mai obbligatorio)
   -------------------------------------------------------------------------- */

/* -----------------------------------------------------------------------------
   REGIONI PER I GUARDRAIL
   Se l'utente segnala fastidio in una regione, gli esercizi che la caricano
   non progrediscono e, se il flag si ripete, passano alla variante di scarico.
   -------------------------------------------------------------------------- */
export const REGIONS = [
  { id: 'achille',   label: 'Achille / tendine' },
  { id: 'polpaccio', label: 'Polpaccio' },
  { id: 'gomito',    label: 'Gomito' },
  { id: 'polso',     label: 'Polso' },
  { id: 'dita',      label: 'Dita / mano' },
  { id: 'ginocchio', label: 'Ginocchio' },
  { id: 'schiena',   label: 'Schiena bassa' },
  { id: 'spalla',    label: 'Spalla' }
];

/* -----------------------------------------------------------------------------
   ESERCIZI
   progression.type:
     'double'   doppia progressione: reps fino al tetto, poi +loadStep e reset
     'load'     carico lineare al raggiungimento del target reps
     'reps'     solo ripetizioni (corpo libero) con tetto, poi variante più dura
     'time'     durata: +timeStep fino al tetto, poi +loadStep e reset
     'distance' distanza: +distStep fino al tetto, poi +loadStep e reset
     'fixed'    nessuna progressione numerica: qualità di esecuzione
   -------------------------------------------------------------------------- */
const BASE_EXERCISES = {

  /* ====================== POLPACCI (specializzazione) ===================== */

  'calf-standing-deficit': {
    id: 'calf-standing-deficit',
    name: 'Calf Raise monopodalico su rialzo',
    short: 'Calf su rialzo',
    why: 'Gastrocnemio a lunghezza massima. In piedi (ginocchio esteso) e con pausa in allungamento: è la variante con la crescita più documentata.',
    focus: 'calf', quality: 'gastrocnemio',
    pattern: 'calf-straight', equipment: ['manubri','rialzo'],
    regions: ['achille', 'polpaccio'],
    unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 12], rir: [0, 1], rest: 90,
      tempo: '3s giù · 2s pausa in basso · 1s su · pausa 1s in alto' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 5, reps: 8 },
    cues: [
      'Avampiede sul rialzo, tallone libero di scendere sotto il livello.',
      'Scendi finché senti allungamento, non finché il tallone tocca.',
      'Ginocchio bloccato in estensione: se si flette, stai lavorando il soleo.',
      'Mano al muro solo per equilibrio, non per scaricare peso.'
    ],
    alt: { name: 'Calf Raise bipodalico su rialzo',
      note: 'Se l\'Achille è irritabile: due piedi, senza sovraccarico, stesso tempo.' }
  },

  'calf-seated-barbell': {
    id: 'calf-seated-barbell',
    name: 'Calf Raise seduto con bilanciere',
    short: 'Calf seduto',
    why: 'Ginocchio flesso: il gastrocnemio si accorcia e il soleo diventa il motore. È l\'unico slot che allena davvero il soleo.',
    focus: 'calf', quality: 'soleo',
    pattern: 'calf-bent', equipment: ['bilanciere','panca','dischi'],
    regions: ['achille', 'polpaccio', 'ginocchio'],
    unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [12, 20], rir: [0, 1], rest: 75,
      tempo: '2s giù · 1s pausa in basso · 1s su' },
    progression: { type: 'double', loadStep: 5, unit: 'kg' },
    start: { weightKg: 20, reps: 12 },
    cues: [
      'Seduto sulla panca, bilanciere appoggiato sulle cosce vicino al ginocchio.',
      'Avampiedi su un disco o un libro spesso: i talloni devono poter scendere.',
      'Ginocchio a circa 90 gradi. Serve un asciugamano fra bilanciere e coscia.',
      'Il soleo risponde bene alle ripetizioni alte: non aver paura di 20.'
    ],
    alt: { name: 'Calf seduto con manubri sulle ginocchia',
      note: 'Se il bilanciere è scomodo: un manubrio per coscia.' }
  },

  'calf-metabolic': {
    id: 'calf-metabolic',
    name: 'Calf Raise monopodalico a corpo libero',
    short: 'Calf metabolico',
    why: 'Serie lunghe vicino al cedimento: aggiunge volume al polpaccio senza aggiungere carico al tendine già caricato nello slot 04.',
    focus: 'calf', quality: 'gastrocnemio',
    pattern: 'calf-straight', equipment: ['corpo-libero'],
    regions: ['achille', 'polpaccio'],
    unilateral: true,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [15, 25], rir: [0, 0], rest: 60,
      tempo: 'controllato, ROM completo, nessuna pausa' },
    progression: { type: 'reps', repStep: 2, unit: 'reps' },
    start: { reps: 15 },
    cues: [
      'Serie lunghe, brucia. È previsto.',
      'ROM completo: se accorci il fondo per arrivare a 25, hai perso lo stimolo.',
      'Se superi 25 per due volte, passa al rialzo con 2,5 kg.'
    ],
    alt: { name: 'Calf bipodalico lento',
      note: 'Se il polpaccio è ancora indolenzito dallo slot 04.' }
  },

  'achilles-iso': {
    id: 'achilles-iso',
    name: 'Isometria plantare monopodalica',
    short: 'Isometrie Achille',
    why: 'Il tendine si adatta a tensioni alte mantenute qualche secondo, non al volume. Protocollo brevissimo: circa 1 minuto di tensione utile per lato.',
    focus: 'calf', quality: 'tendine',
    pattern: 'tendon-iso', equipment: ['manubri','corpo-libero'],
    regions: ['achille'],
    unilateral: true,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 3, reps: 4, holdSeconds: 3, rest: 60,
      tempo: '4 tenute da 3s con 3s di scarico fra una e l\'altra' },
    progression: { type: 'load', loadStep: 2.5, unit: 'kg', criterion: 'tenute pulite e stabili' },
    start: { weightKg: 0, seconds: 12 },
    cues: [
      'Sali a metà/tre quarti di alzata e TIENI, non pompare.',
      'Carico giusto = la quarta tenuta è dura ma la caviglia non trema.',
      'Piede fermo, peso sull\'alluce e sul secondo dito.',
      'Registra i secondi TOTALI di tenuta (4 x 3s = 12).'
    ],
    alt: { name: 'Isometria bipodalica',
      note: 'Se c\'è fastidio all\'Achille: due piedi, metà carico, stessa durata.' }
  },

  'tibialis-raise': {
    id: 'tibialis-raise',
    name: 'Tibialis Raise',
    short: 'Tibiali',
    why: 'Bilancia la caviglia rispetto al lavoro di polpaccio e corsa. Evidenza diretta limitata, costo quasi nullo, tolleranza alta.',
    focus: 'calf', quality: 'tibiale',
    pattern: 'ankle-dorsi', equipment: ['muro','corpo-libero'],
    regions: ['ginocchio'],
    unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [15, 30], rir: [1, 2], rest: 45, tempo: 'controllato' },
    progression: { type: 'reps', repStep: 3, unit: 'reps' },
    start: { reps: 18 },
    cues: [
      'Schiena al muro, talloni a circa 20-30 cm dal muro.',
      'Solleva le punte il più in alto possibile, poi scendi lentamente.',
      'Oltre 30 ripetizioni: allontana i piedi dal muro o tieni uno zaino.'
    ],
    alt: null
  },

  /* ========================= PRESA (specializzazione) ===================== */

  'hang-weighted': {
    id: 'hang-weighted',
    name: 'Dead Hang (zavorrato quando possibile)',
    short: 'Dead Hang',
    why: 'Presa di sostegno pura, la qualità che stavi perdendo da dicembre. Isometrica: si allena isometricamente.',
    focus: 'grip', quality: 'sostegno',
    pattern: 'grip-support', equipment: ['sbarra','cintura'],
    regions: ['dita', 'gomito', 'spalla'],
    unilateral: false,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 3, timeRange: [30, 60], rest: 90, tempo: 'presa piena, pollice chiuso' },
    progression: { type: 'time', timeStep: 5, loadStep: 5, unit: 's' },
    start: { weightKg: 0, seconds: 40 },
    cues: [
      'Pollice CHIUSO intorno alla sbarra. La presa senza pollice sposta il carico sulle dita e riduce il margine di sicurezza: qui non la usiamo.',
      'Spalle attive, non del tutto molli: il tronco resta lungo.',
      'A 60s aggiungi 5 kg alla cintura e riparti da 30s.'
    ],
    alt: { name: 'Dead Hang bipodalico assistito',
      note: 'Se il gomito è irritato: piedi che sfiorano terra, metà carico.' }
  },

  'plate-pinch': {
    id: 'plate-pinch',
    name: 'Pinch Hold con dischi lisci',
    short: 'Pinch',
    why: 'La presa a pizzico (dita contro pollice) non viene allenata da nessun altro esercizio del programma. È la qualità più scoperta.',
    focus: 'grip', quality: 'pinch',
    pattern: 'grip-pinch', equipment: ['dischi'],
    regions: ['dita', 'polso'],
    unilateral: true,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 3, timeRange: [20, 30], rest: 60, tempo: 'tenuta ferma, braccio disteso' },
    progression: { type: 'time', timeStep: 5, loadStep: 1.25, unit: 's' },
    start: { weightKg: 10, seconds: 20 },
    cues: [
      'Due dischi lisci accoppiati, facce lisce all\'esterno, per mano.',
      'Solo pollice contro le dita. Se il disco appoggia sul palmo non è pinch.',
      'A 30s aggiungi peso e riparti da 20s.',
      'Registra il peso PER MANO.'
    ],
    alt: { name: 'Pinch a due mani',
      note: 'Se le dita sono indolenzite: stesso peso totale, due mani, metà serie.' }
  },

  'farmer-heavy': {
    id: 'farmer-heavy',
    name: 'Farmer\'s Walk pesante (corto)',
    short: 'Farmer pesante',
    why: 'Recupera l\'estremo pesante della presa di sostegno, che avevi fino a dicembre e che i carry da 20 kg x 400 m non allenano più.',
    focus: 'grip', quality: 'sostegno',
    pattern: 'carry', equipment: ['manubri','kettlebell'],
    regions: ['dita', 'gomito', 'schiena'],
    unilateral: false,
    metrics: ['weightKg', 'meters'],
    prescription: { sets: 3, distRange: [40, 60], rest: 120, tempo: 'passo corto, tronco alto' },
    progression: { type: 'distance', distStep: 10, loadStep: 4, unit: 'm' },
    start: { weightKg: 44, meters: 40 },
    cues: [
      'Il peso è TOTALE (somma dei due attrezzi).',
      'La serie finisce quando la presa cede, non quando finisce il corridoio.',
      'A 60 m aggiungi 4 kg e riparti da 40 m.',
      'Se non hai spazio: tieni fermo per 30-45s e registra 0 m con nota.'
    ],
    alt: { name: 'Tenuta statica al bilanciere',
      note: 'Spazio insufficiente: bilanciere in lockout, doppia presa prona, 3 x 25s.' }
  },

  'farmer-long': {
    id: 'farmer-long',
    name: 'Farmer\'s Walk lungo (resistenza)',
    short: 'Farmer lungo',
    why: 'Resistenza di presa e capacità di lavoro. Qualità diversa dalla forza di presa: entrambe servono, ma non si sostituiscono.',
    focus: 'grip', quality: 'resistenza',
    pattern: 'carry', equipment: ['manubri','kettlebell'],
    regions: ['dita', 'gomito'],
    unilateral: false,
    metrics: ['weightKg', 'meters'],
    prescription: { sets: 1, distRange: [400, 700], rest: 0, tempo: 'camminata continua' },
    progression: { type: 'distance', distStep: 50, loadStep: 5, unit: 'm' },
    start: { weightKg: 20, meters: 500 },
    cues: [
      'Cambio presa consentito: registra quante volte hai dovuto posare.',
      'A 700 m aggiungi 5 kg e riparti da 400 m.'
    ],
    alt: { name: 'Carry a carico ridotto con soste programmate',
      note: 'Gomito o dita sensibili: -30% di carico, posa ogni 100 m, stessa distanza totale.' }
  },

  'wrist-extensor-work': {
    id: 'wrist-extensor-work',
    name: 'Estensioni di polso e supinazione con manubrio',
    short: 'Estensori polso',
    why: 'Contrappeso agli altri quattro esercizi di presa, che caricano tutti il lato flessorio. È il lato del gomito che protesta per primo quando il volume di presa sale.',
    focus: 'grip', quality: 'estensori/supinazione',
    pattern: 'grip-wrist-ext', equipment: ['manubri'],
    regions: ['gomito', 'polso'],
    unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 2, repRange: [12, 20], rir: [2, 3], rest: 45,
      tempo: '2s in discesa, nessuno slancio' },
    progression: { type: 'double', loadStep: 1, unit: 'kg' },
    start: { weightKg: 2, reps: 12 },
    cues: [
      'Avambraccio appoggiato alla coscia, palmo verso il basso: sollevi il dorso della mano.',
      'Poi, stesso manubrio preso da un capo solo: ruoti dal palmo in giù al palmo in su.',
      'Carichi bassissimi. Qui si cerca tolleranza del tendine, non forza.',
      'Se il gomito è già irritato, fai solo la rotazione, senza estensioni.'
    ],
    alt: { name: 'Estensioni isometriche contro il palmo',
      note: 'Senza manubrio: dorso della mano contro il palmo dell\'altra, 3 tenute da 20s per lato.' }
  },

  'armwrestling-work': {
    id: 'armwrestling-work',
    name: 'Lavoro specifico da braccio di ferro',
    short: 'Arm wrestling',
    why: 'Pronazione, flessione di polso e chiusura delle dita sotto tensione: l\'unico esercizio del programma che allena il polso in rotazione. Fermo da febbraio.',
    focus: 'grip', quality: 'polso/pronazione',
    pattern: 'grip-wrist-flex', equipment: ['manubri','panca'],
    regions: ['polso', 'gomito'],
    unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 15], rir: [1, 2], rest: 75,
      tempo: 'controllato in entrambe le direzioni, mai strappato' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 25, reps: 10 },
    cues: [
      'Gomito appoggiato, avambraccio libero. Il movimento è pronazione + tirata.',
      'Nessuno strappo: il gomito dà problemi prima del muscolo.',
      'Registra il lato più debole: è quello che guida la progressione.'
    ],
    alt: { name: 'Pronazione isometrica leggera',
      note: 'Se il gomito dà fastidio: solo tenute pronate, carico dimezzato, 3 x 20s.' }
  },

  /* ============================ FORZA E MOTORE =========================== */

  'dip-weighted': {
    id: 'dip-weighted', name: 'Dip zavorrati', short: 'Dip',
    why: 'La tua spinta più forte. Un\'esposizione pesante per rotazione basta a mantenerla e a farla salire.',
    focus: 'strength', quality: 'spinta',
    pattern: 'push-vert', equipment: ['parallele','cintura'], regions: ['spalla', 'gomito'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [4, 6], rir: [1, 2], rest: 180, tempo: 'discesa controllata, ROM pieno' },
    progression: { type: 'double', loadStep: 2, unit: 'kg' },
    start: { weightKg: 24, reps: 4 },
    cues: ['Scendi finché le spalle sono all\'altezza dei gomiti, non oltre.',
      'Lascia sempre 1-2 ripetizioni: dormi poco, non serve arrivare a zero qui.'],
    alt: { name: 'Piegamenti declinati', note: 'Se la spalla protesta: declinati, 3 x 10-15.' }
  },

  'chinup-weighted': {
    id: 'chinup-weighted', name: 'Trazione supina', short: 'Trazione',
    why: 'Tirata verticale + carico sulla presa a corpo pieno. Ricostruiamo il ROM completo prima di rimettere zavorra.',
    focus: 'strength', quality: 'tirata',
    pattern: 'pull-vert', equipment: ['sbarra','cintura'], regions: ['gomito', 'spalla', 'dita'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [6, 10], rir: [1, 2], rest: 180, tempo: 'braccia distese in basso ogni ripetizione' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 0, reps: 8 },
    cues: ['Pollice chiuso. ROM pieno: braccia distese sotto, mento sopra.',
      'Zavorra solo dopo 3 x 10 puliti a corpo libero.'],
    alt: { name: 'Trazione negativa', note: 'Solo discese da 5s se non escono 6 ripetizioni pulite.' }
  },

  'rdl-barbell': {
    id: 'rdl-barbell', name: 'Stacco Rumeno con bilanciere', short: 'RDL',
    why: 'La tua catena posteriore è l\'area più allenata e più progressiva: un\'esposizione per rotazione la mantiene senza costare recupero.',
    focus: 'strength', quality: 'hinge',
    pattern: 'hinge', equipment: ['bilanciere'], regions: ['schiena', 'ginocchio'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [6, 10], rir: [2, 3], rest: 180, tempo: '3s in discesa' },
    progression: { type: 'double', loadStep: 2, unit: 'kg' },
    start: { weightKg: 96, reps: 8 },
    cues: ['Doppia presa prona senza fasce: è anche lavoro di presa gratuito.',
      'Fermati quando la schiena bassa perde tensione, non quando finiscono le reps.'],
    alt: { name: 'Kickstand RDL con manubrio', note: 'Giornata scarica o schiena sensibile: 3 x 10-12 per lato.' }
  },

  'split-squat': {
    id: 'split-squat', name: 'Split Squat con manubri', short: 'Split Squat',
    why: 'Forza monopodalica e controllo del ginocchio a ROM ampio, senza il costo sistemico dello squat pesante.',
    focus: 'strength', quality: 'monopodalico',
    pattern: 'lunge', equipment: ['manubri'], regions: ['ginocchio'], unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 12], rir: [2, 3], rest: 120, tempo: 'discesa 3s, ROM il più profondo che controlli' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 16, reps: 8 },
    cues: ['Ginocchio anteriore libero di avanzare se la caviglia lo consente.',
      'Tallone anteriore sempre a terra.'],
    alt: { name: 'Affondo inverso', note: 'Se il ginocchio è sensibile: affondo inverso, stesso volume.' }
  },

  'reverse-nordic': {
    id: 'reverse-nordic', name: 'Reverse Nordic', short: 'Reverse Nordic',
    why: 'Quadricipite a lunghezza estrema e tolleranza del ginocchio in flessione caricata. Corpo libero, costo zero.',
    focus: 'strength', quality: 'quadricipite',
    pattern: 'knee-ext', equipment: ['corpo-libero'], regions: ['ginocchio'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [5, 10], rir: [2, 3], rest: 90, tempo: 'discesa 4s, risalita controllata' },
    progression: { type: 'reps', repStep: 1, unit: 'reps' },
    start: { reps: 6 },
    cues: ['Bacino in linea con le ginocchia, niente rottura all\'anca.',
      'Scendi solo fin dove risali senza strappi.'],
    alt: { name: 'Reverse Nordic assistito', note: 'Mani a un supporto per gestire la discesa.' }
  },

  'kb-swing': {
    id: 'kb-swing', name: 'Kettlebell Swing', short: 'KB Swing',
    why: 'Potenza dell\'anca e condizionamento in un solo gesto. Con un solo kettlebell la progressione è per ripetizioni e densita\'.',
    focus: 'strength', quality: 'potenza',
    pattern: 'hip-power', equipment: ['kettlebell'], regions: ['schiena'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [20, 30], rir: [2, 3], rest: 90, tempo: 'esplosivo in salita, respiro alla chiusura' },
    progression: { type: 'reps', repStep: 2, unit: 'reps' },
    start: { weightKg: 20, reps: 20 },
    cues: ['Il kettlebell arriva all\'altezza del petto, non sopra la testa.',
      'La presa si stanca prima dell\'anca: è voluto.'],
    alt: null
  },

  'goblet-squat': {
    id: 'goblet-squat', name: 'Goblet Squat', short: 'Goblet',
    why: 'Accosciata profonda a carico basso: mantiene il pattern di squat e la mobilità di caviglia senza affaticare.',
    focus: 'strength', quality: 'squat',
    pattern: 'squat', equipment: ['kettlebell'], regions: ['ginocchio'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [15, 25], rir: [2, 3], rest: 90, tempo: 'pausa 1s in basso' },
    progression: { type: 'reps', repStep: 2, unit: 'reps' },
    start: { weightKg: 20, reps: 20 },
    cues: ['Più in basso possibile mantenendo la schiena lunga.', 'Talloni a terra.'],
    alt: null
  },

  'sled-drag-push': {
    id: 'sled-drag-push', name: 'Slitta: trascinamento indietro + spinta', short: 'Slitta',
    why: 'Lavoro concentrico quasi puro: carica ginocchia e motore senza generare indolenzimento. Ideale con poco sonno.',
    focus: 'endurance', quality: 'motore',
    pattern: 'sled', equipment: ['slitta'], regions: ['ginocchio'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    // secondsPerRep: una "ripetizione" qui e' un viaggio andata+ritorno, non
    // una ripetizione da 4 secondi. Senza questo, la stima della sessione
    // scenderebbe sotto i 20 minuti dichiarati per lo slot.
    prescription: { sets: 1, repRange: [10, 14], rir: [2, 3], rest: 60, secondsPerRep: 60,
      tempo: 'viaggi continui, respiro alto ma controllato' },
    progression: { type: 'double', loadStep: 5, unit: 'kg' },
    start: { weightKg: 30, reps: 10 },
    cues: ['Registra il numero di viaggi (andata+ritorno = 1).',
      'Indietro per le ginocchia, avanti per il motore.'],
    alt: { name: 'Camminata in salita al tapis roulant', note: 'Senza spazio: 15% pendenza, 15 min.' }
  },

  'zone2-run': {
    id: 'zone2-run', name: 'Corsa facile (Zona 2)', short: 'Corsa Z2',
    why: 'Base aerobica. Deve restare conversazionale: se diventa dura interferisce con il lavoro di forza della rotazione.',
    focus: 'endurance', quality: 'aerobico',
    pattern: 'aerobic', equipment: ['corpo-libero','tapis'], regions: ['achille', 'ginocchio'], unilateral: false,
    metrics: ['seconds', 'meters'],
    prescription: { sets: 1, timeRange: [1200, 1800], rest: 0, tempo: 'devi poter parlare a frasi intere' },
    progression: { type: 'time', timeStep: 120, unit: 's' },
    start: { seconds: 1200, meters: 2620 },
    cues: ['Se non riesci a parlare, stai correndo troppo forte.',
      'Attenzione: la corsa carica l\'Achille. Se l\'Achille è segnalato, cammina.'],
    alt: { name: 'Camminata veloce in pendenza', note: 'Achille sensibile: cammina in pendenza, stessa durata.' }
  },

  'bike-recovery': {
    id: 'bike-recovery', name: 'Cyclette facile', short: 'Cyclette',
    why: 'Circolazione e recupero attivo a impatto zero. Non deve essere un allenamento.',
    focus: 'endurance', quality: 'recupero',
    pattern: 'aerobic', equipment: ['cyclette'], regions: [], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [900, 1500], rest: 0, tempo: 'resistenza bassa, cadenza alta' },
    progression: { type: 'time', timeStep: 120, unit: 's' },
    start: { seconds: 900 },
    cues: ['Se sudi come in un allenamento, hai sbagliato slot.'],
    alt: null
  },

  'walk-warmup': {
    id: 'walk-warmup', name: 'Camminata di riscaldamento', short: 'Camminata',
    why: 'Prepara caviglie e Achille prima della corsa.',
    focus: 'endurance', quality: 'riscaldamento',
    pattern: 'aerobic', equipment: ['corpo-libero','tapis'], regions: [], unilateral: false,
    metrics: ['seconds', 'meters'],
    prescription: { sets: 1, timeRange: [240, 360], rest: 0, tempo: 'progressiva' },
    progression: { type: 'fixed' },
    start: { seconds: 300, meters: 400 },
    cues: ['4-6 minuti bastano.'], alt: null
  },

  'upper-warmup': {
    id: 'upper-warmup', name: 'Riscaldamento parte alta', short: 'Warm-up',
    why: 'Spalle e gomiti pronti prima di dip e trazioni.',
    focus: 'mobility', quality: 'riscaldamento',
    pattern: 'warmup', equipment: ['corpo-libero'], regions: [], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [300, 300], rest: 0, tempo: 'circonduzioni, scapole, band o expander leggero' },
    progression: { type: 'fixed' },
    start: { seconds: 300 },
    cues: ['Circonduzioni braccia, scapole, 10 rotazioni esterne leggere.'], alt: null
  },

  'external-rotation': {
    id: 'external-rotation', name: 'Rotazione esterna spalla', short: 'Rot. esterna',
    why: 'Contrappeso al volume di spinta dei dip. Costo minimo, valore preventivo plausibile.',
    focus: 'mobility', quality: 'spalla',
    pattern: 'shoulder-care', equipment: ['dischi','manubri'], regions: ['spalla'], unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 2, repRange: [10, 15], rir: [3, 4], rest: 45, tempo: 'lento' },
    progression: { type: 'double', loadStep: 1.25, unit: 'kg' },
    start: { weightKg: 5, reps: 10 },
    cues: ['Gomito al fianco, avambraccio che ruota verso l\'esterno.', 'Carico basso, sempre.'],
    alt: null
  },

  'pushup-decline': {
    id: 'pushup-decline', name: 'Piegamenti declinati', short: 'Piegamenti',
    why: 'Volume di spinta a costo articolare basso nella sessione di recupero.',
    focus: 'strength', quality: 'spinta',
    pattern: 'push-horiz', equipment: ['corpo-libero'], regions: ['spalla'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [8, 15], rir: [2, 3], rest: 60, tempo: 'controllato' },
    progression: { type: 'reps', repStep: 1, unit: 'reps' },
    start: { reps: 10 },
    cues: ['Piedi rialzati, corpo in linea.'], alt: null
  },

  'side-plank': {
    id: 'side-plank', name: 'Plank laterale', short: 'Side Plank',
    why: 'Stabilità laterale del tronco, utile ai carry pesanti.',
    focus: 'core', quality: 'tronco',
    pattern: 'core-lat', equipment: ['corpo-libero'], regions: ['spalla'], unilateral: true,
    metrics: ['seconds'],
    prescription: { sets: 2, timeRange: [30, 60], rest: 45, tempo: 'fianco alto, non collassato' },
    progression: { type: 'time', timeStep: 5, unit: 's' },
    start: { seconds: 40 },
    cues: ['Fianco alto. Se cade, la serie è finita.'], alt: null
  },

  /* ============================ RESET / MOBILITA' ========================= */

  'breathing-9090': {
    id: 'breathing-9090', name: '90/90 Breathing', short: '90/90',
    why: 'Riporta la gabbia toracica in posizione e riduce il tono lombare dopo otto ore alla scrivania.',
    focus: 'mobility', quality: 'postura',
    pattern: 'breathing', equipment: ['muro','corpo-libero'], regions: [], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [90, 120], rest: 0, tempo: 'espirazione lunga, 4s dentro / 8s fuori' },
    progression: { type: 'fixed' },
    start: { seconds: 100 },
    cues: ['Piedi al muro, ginocchia e anche a 90 gradi.', 'Espira tutto, poi resta vuoto 2 secondi.'],
    alt: null
  },

  'dead-bug': {
    id: 'dead-bug', name: 'Dead Bug', short: 'Dead Bug',
    why: 'Controllo del tronco contro estensione lombare: sostiene carry e stacchi.',
    focus: 'core', quality: 'tronco',
    pattern: 'core-anti-ext', equipment: ['corpo-libero'], regions: ['schiena'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [20, 40], rir: [2, 3], rest: 45, tempo: 'lento, schiena sempre a terra' },
    progression: { type: 'reps', repStep: 4, unit: 'reps' },
    start: { reps: 30 },
    cues: ['Se la schiena si stacca da terra, la serie è finita.'], alt: null
  },

  'glute-bridge': {
    id: 'glute-bridge', name: 'Ponte glutei', short: 'Ponte',
    why: 'Estensione d\'anca e apertura dei flessori, il contrario della sedia.',
    focus: 'mobility', quality: 'anca',
    pattern: 'hip-ext', equipment: ['corpo-libero'], regions: ['schiena'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [15, 25], rir: [2, 3], rest: 45, tempo: 'pausa 2s in alto' },
    progression: { type: 'reps', repStep: 2, unit: 'reps' },
    start: { reps: 19 },
    cues: ['Chiudi il gluteo, non inarcare la schiena.'], alt: null
  },

  'hipflexor-stretch': {
    id: 'hipflexor-stretch', name: 'Allungamento flessori dell\'anca in ginocchio', short: 'Flessori anca',
    why: 'Contrasto diretto alla postura seduta prolungata.',
    focus: 'mobility', quality: 'anca',
    pattern: 'mobility-hip', equipment: ['corpo-libero'], regions: [], unilateral: true,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [30, 45], rest: 0, tempo: 'per lato, gluteo attivo' },
    progression: { type: 'fixed' },
    start: { seconds: 30 },
    cues: ['Bacino in retroversione PRIMA di spingere avanti.'], alt: null
  },

  'single-leg-balance': {
    id: 'single-leg-balance', name: 'Equilibrio monopodalico', short: 'Equilibrio',
    why: 'Caviglia e piede: la base di tutto il lavoro di polpaccio e corsa.',
    focus: 'mobility', quality: 'caviglia',
    pattern: 'balance', equipment: ['corpo-libero'], regions: [], unilateral: true,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [45, 90], rest: 0, tempo: 'per lato' },
    progression: { type: 'time', timeStep: 10, unit: 's' },
    start: { seconds: 45 },
    cues: ['A 90s pulito, chiudi gli occhi e riparti da 30s.'], alt: null
  }
};

/* -----------------------------------------------------------------------------
   CATALOGO COMPLETO
   La rotazione consigliata usa BASE_EXERCISES. ALTERNATIVES contiene esercizi
   che non fanno parte del programma di partenza ma che puoi scegliere quando
   ne sostituisci uno: il motore li tratta esattamente allo stesso modo.
   -------------------------------------------------------------------------- */
export { ALTERNATIVES };
export const EXERCISES = { ...BASE_EXERCISES, ...ALTERNATIVES };

/* -----------------------------------------------------------------------------
   ROTAZIONE
   Non è una settimana. È una sequenza. Si avanza di uno slot per sessione
   completata, indipendentemente dai giorni trascorsi.
   -------------------------------------------------------------------------- */
export const ROTATION = [
  {
    id: '01', title: 'Reset Posturale', subtitle: 'Postura · Caviglie · Pinch',
    priority: 'RECUPERO', minutes: [20, 28],
    intent: 'Sessione a costo basso. Rimette a posto anca e gabbia toracica dopo la scrivania e infila la presa a pizzico, che non costa nulla di sistemico.',
    blocks: [
      { exerciseId: 'breathing-9090' },
      { exerciseId: 'dead-bug' },
      { exerciseId: 'glute-bridge' },
      { exerciseId: 'hipflexor-stretch' },
      { exerciseId: 'single-leg-balance' },
      { exerciseId: 'plate-pinch', tag: 'PRESA' }
    ]
  },
  {
    id: '02', title: 'Upper Bestia', subtitle: 'Spinta · Tirata · Soleo · Sostegno',
    priority: 'FORZA', minutes: [40, 50],
    intent: 'Le due alzate pesanti della parte alta, più il soleo (che non interferisce con nulla) e la presa di sostegno alla sbarra.',
    blocks: [
      { exerciseId: 'upper-warmup' },
      { exerciseId: 'dip-weighted' },
      { exerciseId: 'chinup-weighted' },
      { exerciseId: 'hang-weighted', tag: 'PRESA' },
      { exerciseId: 'calf-seated-barbell', tag: 'POLPACCI' },
      { exerciseId: 'external-rotation', optional: true }
    ]
  },
  {
    id: '03', title: 'Zona 2', subtitle: 'Corsa facile · Resistenza di presa',
    priority: 'AEROBICO', minutes: [35, 45],
    intent: 'Base aerobica a intensità bassa, chiusa dal carry lungo. Nessun lavoro diretto di polpaccio: la corsa lo carica già.',
    blocks: [
      { exerciseId: 'walk-warmup' },
      { exerciseId: 'zone2-run' },
      { exerciseId: 'farmer-long', tag: 'PRESA' }
    ]
  },
  {
    id: '04', title: 'Lower Forza Articolare', subtitle: 'Hinge · Ginocchio · Polpaccio pesante',
    priority: 'CARICO', minutes: [30, 42],
    intent: 'La sessione più pesante. Qui il polpaccio riceve lo stimolo principale: monopodalico, su rialzo, con pausa in allungamento.',
    blocks: [
      { exerciseId: 'rdl-barbell' },
      { exerciseId: 'split-squat' },
      { exerciseId: 'calf-standing-deficit', tag: 'POLPACCI' },
      { exerciseId: 'reverse-nordic', optional: true }
    ]
  },
  {
    id: '05', title: 'Recupero Attivo', subtitle: 'Cyclette · Tronco · Polso',
    priority: 'RECUPERO', minutes: [30, 40],
    intent: 'Recupero vero. L\'unico carico è il lavoro di polso e pronazione, che costa poco e ti manca da febbraio.',
    blocks: [
      { exerciseId: 'bike-recovery' },
      { exerciseId: 'side-plank' },
      { exerciseId: 'pushup-decline' },
      { exerciseId: 'armwrestling-work', tag: 'PRESA' },
      { exerciseId: 'wrist-extensor-work', tag: 'PRESA' }
    ]
  },
  {
    id: '06', title: 'Sled Motore', subtitle: 'Slitta · Tibiali · Polpaccio metabolico',
    priority: 'MOTORE', minutes: [24, 34],
    intent: 'Slitta per ginocchia e motore senza indolenzimento, poi il secondo stimolo al polpaccio: alte ripetizioni e isometrie per il tendine.',
    blocks: [
      { exerciseId: 'sled-drag-push' },
      { exerciseId: 'tibialis-raise' },
      { exerciseId: 'calf-metabolic', tag: 'POLPACCI' },
      { exerciseId: 'achilles-iso', tag: 'POLPACCI' }
    ]
  },
  {
    id: '07', title: 'Kettlebell Coordinazione', subtitle: 'Potenza · Squat · Presa pesante',
    priority: 'COORDINAZIONE', minutes: [26, 36],
    intent: 'Anca esplosiva e accosciata profonda, chiuse dal carry pesante che rimette la presa di sostegno sotto carico vero.',
    blocks: [
      { exerciseId: 'kb-swing' },
      { exerciseId: 'goblet-squat' },
      { exerciseId: 'farmer-heavy', tag: 'PRESA' }
    ]
  }
];

/* -----------------------------------------------------------------------------
   BATTERIA DI TEST N=1  (Minimum Viable Test Battery, circa 12 minuti)
   Cadenza: ogni 18 sessioni completate oppure ogni 45 giorni, il primo dei due.
   -------------------------------------------------------------------------- */
export const TEST_BATTERY = [
  { id: 'calf-max-reps', name: 'Calf monopodalico a +5 kg, massime ripetizioni',
    focus: 'calf', unit: 'reps', sided: true,
    protocol: 'Su rialzo, 5 kg in mano, ROM completo, cadenza 2s su / 2s giù. Conta finché il ROM resta pieno. Fermati alla prima ripetizione accorciata.',
    baselineFromHistory: 20 },
  { id: 'calf-circ', name: 'Circonferenza polpaccio', focus: 'calf', unit: 'cm', sided: true,
    protocol: 'In piedi, peso sui due piedi, punto più largo del polpaccio. Segna il punto con una penna la prima volta e usa sempre quello. Metro aderente ma non stretto. Sempre al mattino, prima di allenarti.' },
  { id: 'hang-max', name: 'Dead Hang a corpo libero, massima durata',
    focus: 'grip', unit: 's', sided: false,
    protocol: 'Presa piena, pollice chiuso, braccia distese. Fermati quando le dita si aprono, non prima.', baselineFromHistory: 56 },
  { id: 'pinch-max', name: 'Pinch Hold, massima durata al peso di test',
    focus: 'grip', unit: 's', sided: true,
    protocol: 'Due dischi lisci accoppiati per mano, stesso peso a ogni test. Braccio disteso lungo il fianco.' },
  { id: 'forearm-circ', name: 'Circonferenza avambraccio', focus: 'grip', unit: 'cm', sided: true,
    protocol: 'Braccio disteso e rilassato lungo il fianco, punto più largo a circa 5 cm sotto la piega del gomito. Segna il punto. Sempre al mattino.' },
  { id: 'bodyweight', name: 'Peso corporeo', focus: 'body', unit: 'kg', sided: false,
    protocol: 'Al mattino, dopo il bagno, prima di mangiare.' }
];

export const TEST_INTERVAL_SESSIONS = 18;
export const TEST_INTERVAL_DAYS = 45;

/* -----------------------------------------------------------------------------
   SEED PERSONALE
   L'app conosce già Davide. L'onboarding chiede solo cio' che non è deducibile.
   -------------------------------------------------------------------------- */
export const SEED_PROFILE = {
  name: 'Davide',
  goal: 'Discobolo — atletismo, armonia, capacità',
  ageAtSeed: 28,
  heightCm: 170,
  lastKnownWeightKg: 75,
  priorities: ['polpacci', 'presa'],
  equipment: ['bilanciere', '124 kg di ghisa', 'manubri', 'parallele', 'sbarra per trazioni',
    'kettlebell 20 kg', 'cintura da zavorra', 'panca', 'chest expander 5 molle',
    'slitta', 'tapis roulant', 'cyclette'],
  benchmarks: {
    'Stacco': '124 kg x 4 (dic 2025)', 'RDL': '108 kg x 7 (feb 2026) · 96 kg x 8 (lug 2026)',
    'Squat': '92 kg x 12 (dic 2025)', 'Dip zavorrati': '+24 kg x 4 (ago 2026)',
    'Dead Hang': '56 s (dic 2025)', "Farmer's Walk": '74 kg (dic 2025) · 20 kg x 500 m (ago 2026)',
    'Calf monopodalico': '+5 kg x 20 (lug 2026)', 'Corsa': '13,3 km in 1h15\''
  },
  notes: 'Sonno tipico 5h30-6h30. Sedute compatte. Rotazione, non calendario.'
};
