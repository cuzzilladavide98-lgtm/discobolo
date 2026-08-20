/* =============================================================================
   DISCOBOLO — alternatives.js
   CATALOGO DELLE ALTERNATIVE

   Questi esercizi non fanno parte della rotazione consigliata, ma sono
   disponibili quando vuoi sostituire qualcosa.

   Fino alla versione 1.1.0 esistevano solo come NOTE di testo ("se il gomito
   dà fastidio, fai..."). Erano consigli che non si potevano mettere in pratica
   dall'app: adesso sono esercizi veri, con la loro prescrizione e la loro
   progressione, e il motore li tratta esattamente come gli altri.

   catalogOnly: true   li tiene fuori dalla rotazione di partenza
   altOf: '<id>'       dice di quale esercizio erano la variante, così vengono
                       proposti per primi quando si sostituisce proprio quello
   ========================================================================== */

export const ALTERNATIVES = {

  /* ======================= POLPACCI ====================================== */

  'calf-standing-bilateral': {
    id: 'calf-standing-bilateral', catalogOnly: true, altOf: 'calf-standing-deficit',
    name: 'Calf Raise bipodalico su rialzo', short: 'Calf bipodalico',
    why: 'Stesso stimolo in allungamento del monopodalico, ma il carico si divide fra due gambe: utile quando l\'Achille non tollera il lavoro su una gamba sola.',
    focus: 'calf', quality: 'gastrocnemio', pattern: 'calf-straight',
    equipment: ['rialzo', 'manubri'], regions: ['achille', 'polpaccio'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [10, 15], rir: [0, 1], rest: 75,
      tempo: '3s giù · 2s pausa in basso · 1s su' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 0, reps: 10 },
    cues: ['Entrambi gli avampiedi sul rialzo, talloni liberi di scendere sotto il livello.',
      'Ginocchia bloccate in estensione.',
      'Con due gambe serve più carico o più ripetizioni per pareggiare lo stimolo.'],
    alt: null
  },

  'calf-seated-dumbbell': {
    id: 'calf-seated-dumbbell', catalogOnly: true, altOf: 'calf-seated-barbell',
    name: 'Calf seduto con manubri sulle ginocchia', short: 'Calf seduto DB',
    why: 'Stesso lavoro sul soleo del bilanciere, ma più comodo da montare e da togliere.',
    focus: 'calf', quality: 'soleo', pattern: 'calf-bent',
    equipment: ['manubri', 'panca', 'dischi'], regions: ['achille', 'polpaccio', 'ginocchio'],
    unilateral: false, metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [12, 20], rir: [0, 1], rest: 75,
      tempo: '2s giù · 1s pausa in basso · 1s su' },
    progression: { type: 'double', loadStep: 4, unit: 'kg' },
    start: { weightKg: 20, reps: 12 },
    cues: ['Un manubrio per coscia, vicino al ginocchio.',
      'Avampiedi su un disco: i talloni devono poter scendere.',
      'Il peso da registrare è quello TOTALE dei due manubri.'],
    alt: null
  },

  'calf-bilateral-slow': {
    id: 'calf-bilateral-slow', catalogOnly: true, altOf: 'calf-metabolic',
    name: 'Calf Raise bipodalico lento', short: 'Calf lento',
    why: 'Versione più gentile del lavoro metabolico: due gambe, tempo lento, nessun sovraccarico.',
    focus: 'calf', quality: 'gastrocnemio', pattern: 'calf-straight',
    equipment: ['corpo-libero'], regions: ['achille', 'polpaccio'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [20, 35], rir: [0, 1], rest: 60, tempo: '3s su, 3s giù' },
    progression: { type: 'reps', repStep: 3, unit: 'reps' },
    start: { reps: 20 },
    cues: ['ROM completo, cadenza lenta.',
      'Da usare quando il polpaccio è ancora indolenzito dalla sessione pesante.'],
    alt: null
  },

  'achilles-iso-bilateral': {
    id: 'achilles-iso-bilateral', catalogOnly: true, altOf: 'achilles-iso',
    name: 'Isometria plantare bipodalica', short: 'Isometrie 2 piedi',
    why: 'Stesso protocollo tendineo su due piedi: metà tensione per caviglia, quando l\'Achille è sensibile.',
    focus: 'calf', quality: 'tendine', pattern: 'tendon-iso',
    equipment: ['corpo-libero', 'manubri'], regions: ['achille'], unilateral: false,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 3, reps: 4, holdSeconds: 3, rest: 60,
      tempo: '4 tenute da 3s con 3s di scarico fra una e l\'altra' },
    progression: { type: 'load', loadStep: 5, unit: 'kg', criterion: 'tenute pulite e stabili' },
    start: { weightKg: 0, seconds: 12 },
    cues: ['Sali a metà/tre quarti di alzata e TIENI, non pompare.',
      'Registra i secondi TOTALI di tenuta (4 × 3s = 12).'],
    alt: null
  },

  'calf-raise-sled': {
    id: 'calf-raise-sled', catalogOnly: true, altOf: 'calf-metabolic',
    name: 'Spinta slitta sugli avampiedi', short: 'Slitta avampiedi',
    why: 'Polpaccio sotto carico continuo senza fase eccentrica: quasi nessun indolenzimento, utile quando il volume diretto è già alto.',
    focus: 'calf', quality: 'gastrocnemio', pattern: 'calf-straight',
    equipment: ['slitta'], regions: ['achille', 'polpaccio'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 1, repRange: [6, 10], rir: [2, 3], rest: 60, secondsPerRep: 45,
      tempo: 'viaggi spingendo solo con gli avampiedi, talloni sempre alti' },
    progression: { type: 'double', loadStep: 5, unit: 'kg' },
    start: { weightKg: 20, reps: 6 },
    cues: ['Talloni mai a terra per tutto il viaggio.',
      'Registra il numero di viaggi (andata+ritorno = 1).',
      'Nessuna fase negativa: è il suo pregio, non un difetto.'],
    alt: null
  },

  /* ========================= PRESA ======================================= */

  'hang-assisted': {
    id: 'hang-assisted', catalogOnly: true, altOf: 'hang-weighted',
    name: 'Dead Hang assistito', short: 'Hang assistito',
    why: 'Sospensione con i piedi che sfiorano terra: metà carico sulle dita, utile con il gomito irritato.',
    focus: 'grip', quality: 'sostegno', pattern: 'grip-support',
    equipment: ['sbarra'], regions: ['dita', 'gomito', 'spalla'], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 3, timeRange: [40, 90], rest: 75, tempo: 'presa piena, pollice chiuso' },
    progression: { type: 'time', timeStep: 5, unit: 's' },
    start: { seconds: 45 },
    cues: ['Piedi che sfiorano terra, giusto per togliere una parte del carico.',
      'Pollice chiuso comunque.'],
    alt: null
  },

  'barbell-hold': {
    id: 'barbell-hold', catalogOnly: true, altOf: 'farmer-heavy',
    name: 'Tenuta statica al bilanciere', short: 'Tenuta bilanciere',
    why: 'Presa di sostegno pesante senza bisogno di spazio per camminare: il carico può salire molto più dei manubri.',
    focus: 'grip', quality: 'sostegno', pattern: 'grip-support',
    equipment: ['bilanciere'], regions: ['dita', 'gomito', 'schiena'], unilateral: false,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 3, timeRange: [20, 40], rest: 120, tempo: 'in piedi, braccia distese' },
    progression: { type: 'time', timeStep: 5, loadStep: 5, unit: 's' },
    start: { weightKg: 80, seconds: 20 },
    cues: ['Doppia presa prona, niente fasce, niente magnesite.',
      'La serie finisce quando le dita si aprono.',
      'A 40s aggiungi 5 kg e riparti da 20s.'],
    alt: null
  },

  'pinch-two-hands': {
    id: 'pinch-two-hands', catalogOnly: true, altOf: 'plate-pinch',
    name: 'Pinch Hold a due mani', short: 'Pinch 2 mani',
    why: 'Stesso pizzico con il carico diviso: quando le dita sono indolenzite dal lavoro precedente.',
    focus: 'grip', quality: 'pinch', pattern: 'grip-pinch',
    equipment: ['dischi'], regions: ['dita', 'polso'], unilateral: false,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 2, timeRange: [20, 35], rest: 60, tempo: 'tenuta ferma, braccia distese' },
    progression: { type: 'time', timeStep: 5, loadStep: 2.5, unit: 's' },
    start: { weightKg: 15, seconds: 20 },
    cues: ['Dischi lisci, facce lisce all\'esterno.',
      'Solo pollice contro le dita: se appoggia sul palmo non è pinch.'],
    alt: null
  },

  'carry-light-stops': {
    id: 'carry-light-stops', catalogOnly: true, altOf: 'farmer-long',
    name: 'Carry leggero con soste programmate', short: 'Carry con soste',
    why: 'Stessa distanza totale, carico ridotto e pause: mantiene la resistenza di presa quando gomito o dita sono sensibili.',
    focus: 'grip', quality: 'resistenza', pattern: 'carry',
    equipment: ['manubri', 'kettlebell'], regions: ['dita', 'gomito'], unilateral: false,
    metrics: ['weightKg', 'meters'],
    prescription: { sets: 1, distRange: [400, 700], rest: 0, tempo: 'posa ogni 100 m' },
    progression: { type: 'distance', distStep: 50, loadStep: 2.5, unit: 'm' },
    start: { weightKg: 14, meters: 400 },
    cues: ['Il peso è TOTALE.', 'Le soste sono previste: non sono un fallimento.'],
    alt: null
  },

  'wrist-extensor-iso': {
    id: 'wrist-extensor-iso', catalogOnly: true, altOf: 'wrist-extensor-work',
    name: 'Estensioni isometriche di polso', short: 'Estensori iso',
    why: 'Lavoro sugli estensori senza attrezzi e senza carico: la versione da usare con il gomito già irritato.',
    focus: 'grip', quality: 'estensori/supinazione', pattern: 'grip-wrist-ext',
    equipment: ['corpo-libero'], regions: ['gomito', 'polso'], unilateral: true,
    metrics: ['seconds'],
    prescription: { sets: 3, timeRange: [20, 40], rest: 45, tempo: 'spinta costante, senza scatti' },
    progression: { type: 'time', timeStep: 5, unit: 's' },
    start: { seconds: 20 },
    cues: ['Dorso della mano contro il palmo dell\'altra, spingi verso l\'alto.',
      'Solo tensione, mai dolore acuto.'],
    alt: null
  },

  'pronation-iso': {
    id: 'pronation-iso', catalogOnly: true, altOf: 'armwrestling-work',
    name: 'Pronazione isometrica leggera', short: 'Pronazione iso',
    why: 'Mantiene la funzione di pronazione senza il carico dinamico che il gomito paga per primo.',
    focus: 'grip', quality: 'polso/pronazione', pattern: 'grip-wrist-flex',
    equipment: ['manubri'], regions: ['polso', 'gomito'], unilateral: true,
    metrics: ['weightKg', 'seconds'],
    prescription: { sets: 3, timeRange: [20, 35], rest: 60, tempo: 'tenuta ferma in pronazione' },
    progression: { type: 'time', timeStep: 5, loadStep: 1, unit: 's' },
    start: { weightKg: 4, seconds: 20 },
    cues: ['Gomito appoggiato, manubrio preso da un capo solo.',
      'Palmo verso il basso: si tiene la posizione contro la gravità.'],
    alt: null
  },

  'towel-hang': {
    id: 'towel-hang', catalogOnly: true, altOf: 'hang-weighted',
    name: 'Dead Hang con asciugamano', short: 'Hang asciugamano',
    why: 'Presa spessa e instabile: chiude la mano molto più della sbarra e aggiunge una qualità che il resto del programma non allena.',
    focus: 'grip', quality: 'sostegno', pattern: 'grip-support',
    equipment: ['sbarra'], regions: ['dita', 'gomito', 'spalla'], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 3, timeRange: [15, 35], rest: 90, tempo: 'presa piena sull\'asciugamano' },
    progression: { type: 'time', timeStep: 5, unit: 's' },
    start: { seconds: 15 },
    cues: ['Un asciugamano per mano, passato sopra la sbarra.',
      'Durerà molto meno del dead hang normale: è normale.'],
    alt: null
  },

  'reverse-curl': {
    id: 'reverse-curl', catalogOnly: true, altOf: 'armwrestling-work',
    name: 'Curl inverso con bilanciere', short: 'Curl inverso',
    why: 'Presa prona sotto carico: lavora insieme brachioradiale, estensori del polso e chiusura della mano. Buon sostituto del braccio di ferro se quel gesto non ti interessa più.',
    focus: 'grip', quality: 'estensori/supinazione', pattern: 'grip-wrist-ext',
    equipment: ['bilanciere', 'manubri'], regions: ['gomito', 'polso'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [10, 15], rir: [1, 2], rest: 60, tempo: '2s in discesa' },
    progression: { type: 'double', loadStep: 2, unit: 'kg' },
    start: { weightKg: 15, reps: 10 },
    cues: ['Presa prona, polsi dritti, gomiti fermi al fianco.',
      'Carico basso: qui vince il controllo, non il peso.'],
    alt: null
  },

  /* ====================== FORZA E MOTORE ================================= */

  'rdl-single-leg': {
    id: 'rdl-single-leg', catalogOnly: true, altOf: 'rdl-barbell',
    name: 'Stacco Rumeno a una gamba', short: 'RDL una gamba',
    why: 'Hinge monopodalico puro: catena posteriore, equilibrio e controllo dell\'anca insieme. Il carico sulla schiena è minimo rispetto al bilanciere.',
    focus: 'strength', quality: 'hinge', pattern: 'hinge',
    equipment: ['manubri', 'kettlebell'], regions: ['schiena', 'ginocchio'], unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 12], rir: [2, 3], rest: 120,
      tempo: '3s in discesa, nessuna fretta nel risalire' },
    progression: { type: 'double', loadStep: 2, unit: 'kg' },
    start: { weightKg: 16, reps: 8 },
    cues: ['Gamba libera che va indietro in linea col busto: il corpo è un\'asse sola.',
      'Anca che ruota indietro, bacino parallelo al pavimento.',
      'Se perdi l\'equilibrio prima di sentire il femorale, il carico è già troppo.',
      'Una mano al muro è lecita: serve all\'equilibrio, non a scaricare peso.'],
    alt: null
  },

  'rdl-kickstand': {
    id: 'rdl-kickstand', catalogOnly: true, altOf: 'rdl-barbell',
    name: 'Kickstand RDL con manubrio', short: 'Kickstand RDL',
    why: 'Stacco rumeno con quasi tutto il carico su una gamba, ma con la punta dell\'altro piede a terra: più stabile del monopodalico puro, stesso pattern d\'anca.',
    focus: 'strength', quality: 'hinge', pattern: 'hinge',
    equipment: ['manubri', 'kettlebell'], regions: ['schiena', 'ginocchio'], unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 12], rir: [2, 3], rest: 120, tempo: '3s in discesa' },
    progression: { type: 'double', loadStep: 2, unit: 'kg' },
    start: { weightKg: 30, reps: 10 },
    cues: ['La punta del piede arretrato appoggia, ma non ci carichi sopra: serve solo all\'equilibrio.',
      'Anca che va indietro, non busto che scende.',
      'Registra il lato più debole: è quello che guida la progressione.'],
    alt: null
  },

  'good-morning': {
    id: 'good-morning', catalogOnly: true, altOf: 'rdl-barbell',
    name: 'Good Morning con bilanciere', short: 'Good Morning',
    why: 'Stesso pattern d\'anca dell\'RDL con carichi molto più bassi: utile quando la presa o la schiena bassa limitano lo stacco rumeno.',
    focus: 'strength', quality: 'hinge', pattern: 'hinge',
    equipment: ['bilanciere'], regions: ['schiena'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 12], rir: [2, 3], rest: 150, tempo: '3s in discesa' },
    progression: { type: 'double', loadStep: 2, unit: 'kg' },
    start: { weightKg: 40, reps: 8 },
    cues: ['Bilanciere in alto sulla schiena, ginocchia morbide.',
      'Si scende finché la schiena resta lunga, non un centimetro oltre.'],
    alt: null
  },

  'reverse-lunge': {
    id: 'reverse-lunge', catalogOnly: true, altOf: 'split-squat',
    name: 'Affondo inverso con manubri', short: 'Affondo inverso',
    why: 'Stesso lavoro monopodalico dello split squat ma con meno stress sul ginocchio anteriore.',
    focus: 'strength', quality: 'monopodalico', pattern: 'lunge',
    equipment: ['manubri'], regions: ['ginocchio'], unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 12], rir: [2, 3], rest: 120, tempo: 'discesa controllata' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 14, reps: 8 },
    cues: ['Il piede va indietro, il busto resta alto.', 'Tallone anteriore sempre a terra.'],
    alt: null
  },

  'atg-split-squat': {
    id: 'atg-split-squat', catalogOnly: true, altOf: 'split-squat',
    name: 'ATG Split Squat', short: 'ATG Split',
    why: 'Affondo a ROM massimo con il ginocchio anteriore libero di avanzare: mobilità e forza nella posizione più profonda.',
    focus: 'strength', quality: 'monopodalico', pattern: 'lunge',
    equipment: ['corpo-libero', 'manubri'], regions: ['ginocchio'], unilateral: true,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [6, 12], rir: [2, 3], rest: 120,
      tempo: 'discesa lenta fino al femorale sul polpaccio' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 0, reps: 6 },
    cues: ['Tallone anteriore a terra, ginocchio libero di superare la punta.',
      'Si scende finché il femorale tocca il polpaccio, o fin dove arrivi oggi.',
      'Senza carico all\'inizio: qui il ROM viene prima del peso.'],
    alt: null
  },

  'reverse-nordic-assisted': {
    id: 'reverse-nordic-assisted', catalogOnly: true, altOf: 'reverse-nordic',
    name: 'Reverse Nordic assistito', short: 'Rev. Nordic ass.',
    why: 'Stessa posizione del quadricipite a lunghezza estrema, con le mani a un supporto che dosano la discesa.',
    focus: 'strength', quality: 'quadricipite', pattern: 'knee-ext',
    equipment: ['corpo-libero'], regions: ['ginocchio'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 2, repRange: [6, 12], rir: [2, 3], rest: 90, tempo: 'discesa 4s' },
    progression: { type: 'reps', repStep: 1, unit: 'reps' },
    start: { reps: 6 },
    cues: ['Mani a una sedia o al muro per dosare la discesa.',
      'Bacino in linea con le ginocchia, niente rottura all\'anca.'],
    alt: null
  },

  'chinup-negative': {
    id: 'chinup-negative', catalogOnly: true, altOf: 'chinup-weighted',
    name: 'Trazione negativa', short: 'Trazione negativa',
    why: 'Solo la fase di discesa, lenta: costruisce la trazione quando non escono ripetizioni pulite.',
    focus: 'strength', quality: 'tirata', pattern: 'pull-vert',
    equipment: ['sbarra'], regions: ['gomito', 'spalla', 'dita'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 3, repRange: [3, 6], rir: [1, 2], rest: 150, tempo: 'discesa da 5 secondi' },
    progression: { type: 'reps', repStep: 1, unit: 'reps' },
    start: { reps: 3 },
    cues: ['Si sale con un salto o da uno sgabello, si scende in 5 secondi.',
      'Braccia completamente distese alla fine di ogni discesa.'],
    alt: null
  },

  'inverted-row': {
    id: 'inverted-row', catalogOnly: true, altOf: 'chinup-weighted',
    name: 'Rematore a corpo libero', short: 'Rematore c.l.',
    why: 'Tirata orizzontale invece che verticale: alternativa quando la spalla non gradisce la sospensione.',
    focus: 'strength', quality: 'tirata', pattern: 'pull-horiz',
    equipment: ['sbarra', 'bilanciere'], regions: ['gomito', 'spalla'], unilateral: false,
    metrics: ['reps'],
    prescription: { sets: 3, repRange: [8, 15], rir: [1, 2], rest: 120, tempo: 'pausa 1s al petto' },
    progression: { type: 'reps', repStep: 1, unit: 'reps' },
    start: { reps: 10 },
    cues: ['Corpo in linea, talloni a terra.', 'Più orizzontale sei, più è difficile.'],
    alt: null
  },

  'pushup-decline-weighted': {
    id: 'pushup-decline-weighted', catalogOnly: true, altOf: 'dip-weighted',
    name: 'Piegamenti declinati zavorrati', short: 'Piegamenti zav.',
    why: 'Spinta senza il ROM estremo dei dip: la scelta quando la spalla protesta in fondo.',
    focus: 'strength', quality: 'spinta', pattern: 'push-horiz',
    equipment: ['corpo-libero', 'dischi'], regions: ['spalla'], unilateral: false,
    metrics: ['weightKg', 'reps'],
    prescription: { sets: 3, repRange: [8, 15], rir: [1, 2], rest: 120, tempo: 'controllato' },
    progression: { type: 'double', loadStep: 2.5, unit: 'kg' },
    start: { weightKg: 0, reps: 10 },
    cues: ['Piedi rialzati, corpo in linea.', 'La zavorra si mette in uno zaino sulla schiena.'],
    alt: null
  },

  /* ====================== MOTORE E AEROBICO ============================== */

  'treadmill-incline': {
    id: 'treadmill-incline', catalogOnly: true, altOf: 'sled-drag-push',
    name: 'Camminata in salita al tapis roulant', short: 'Salita tapis',
    why: 'Lavoro concentrico continuo come la slitta, senza bisogno di spazio: stesso motore, zero indolenzimento.',
    focus: 'endurance', quality: 'motore', pattern: 'aerobic',
    equipment: ['tapis'], regions: ['achille', 'ginocchio'], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [900, 1800], rest: 0, tempo: 'pendenza alta, senza reggersi' },
    progression: { type: 'time', timeStep: 120, unit: 's' },
    start: { seconds: 900 },
    cues: ['Pendenza 12-15%, passo lungo.',
      'Non aggrapparti ai corrimano: annulla il lavoro.'],
    alt: null
  },

  'walk-incline': {
    id: 'walk-incline', catalogOnly: true, altOf: 'zone2-run',
    name: 'Camminata veloce in pendenza', short: 'Camminata pendenza',
    why: 'Stessa base aerobica della corsa senza impatto sull\'Achille: da usare quando il tendine è già caricato dal lavoro di polpaccio.',
    focus: 'endurance', quality: 'aerobico', pattern: 'aerobic',
    equipment: ['tapis', 'corpo-libero'], regions: [], unilateral: false,
    metrics: ['seconds', 'meters'],
    prescription: { sets: 1, timeRange: [1200, 2400], rest: 0, tempo: 'devi poter parlare a frasi intere' },
    progression: { type: 'time', timeStep: 120, unit: 's' },
    start: { seconds: 1500 },
    cues: ['Pendenza 8-12%, passo deciso.', 'Se non riesci a parlare, rallenta.'],
    alt: null
  },

  'bike-intervals': {
    id: 'bike-intervals', catalogOnly: true, altOf: 'bike-recovery',
    name: 'Cyclette a intervalli', short: 'Cyclette intervalli',
    why: 'Stessa macchina, stimolo aerobico più alto. Attenzione: non è più una sessione di recupero, e pesa sul recupero complessivo.',
    focus: 'endurance', quality: 'aerobico', pattern: 'aerobic',
    equipment: ['cyclette'], regions: ['ginocchio'], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [900, 2700], rest: 0,
      tempo: '1 minuto forte / 2 minuti facili, ripetuti' },
    progression: { type: 'time', timeStep: 180, unit: 's' },
    start: { seconds: 1200 },
    cues: ['Registra la durata totale, riscaldamento compreso.',
      'Non metterla nello stesso giorno di una sessione pesante.'],
    alt: null
  },

  'long-walk': {
    id: 'long-walk', catalogOnly: true, altOf: 'zone2-run',
    name: 'Camminata lunga all\'aperto', short: 'Camminata lunga',
    why: 'La cosa più sottovalutata per chi lavora seduto: volume aerobico a costo di recupero praticamente nullo.',
    focus: 'endurance', quality: 'aerobico', pattern: 'aerobic',
    equipment: ['corpo-libero'], regions: [], unilateral: false,
    metrics: ['seconds', 'meters'],
    prescription: { sets: 1, timeRange: [1800, 4800], rest: 0, tempo: 'passo naturale' },
    progression: { type: 'time', timeStep: 300, unit: 's' },
    start: { seconds: 1800, meters: 2500 },
    cues: ['Non è un allenamento: è il contrario di otto ore sulla sedia.'],
    alt: null
  },

  /* ====================== CORE E MOBILITÀ ================================ */

  'plank-front': {
    id: 'plank-front', catalogOnly: true, altOf: 'side-plank',
    name: 'Plank frontale', short: 'Plank',
    why: 'Anti-estensione invece di anti-flessione laterale: alternativa quando la spalla non tollera l\'appoggio di fianco.',
    focus: 'core', quality: 'tronco', pattern: 'core-anti-ext',
    equipment: ['corpo-libero'], regions: ['spalla', 'schiena'], unilateral: false,
    metrics: ['seconds'],
    prescription: { sets: 2, timeRange: [30, 75], rest: 45, tempo: 'bacino in linea' },
    progression: { type: 'time', timeStep: 5, unit: 's' },
    start: { seconds: 40 },
    cues: ['Gluteo contratto, costole in basso.',
      'Se la schiena si inarca, la serie è finita.'],
    alt: null
  },

  'couch-stretch': {
    id: 'couch-stretch', catalogOnly: true, altOf: 'hipflexor-stretch',
    name: 'Couch Stretch', short: 'Couch Stretch',
    why: 'Versione più intensa dell\'allungamento dei flessori: piede sul divano o al muro.',
    focus: 'mobility', quality: 'anca', pattern: 'mobility-hip',
    equipment: ['corpo-libero', 'muro'], regions: ['ginocchio'], unilateral: true,
    metrics: ['seconds'],
    prescription: { sets: 1, timeRange: [45, 90], rest: 0, tempo: 'per lato, respirando' },
    progression: { type: 'time', timeStep: 10, unit: 's' },
    start: { seconds: 45 },
    cues: ['Bacino in retroversione PRIMA di avvicinarti al muro.',
      'Se il ginocchio protesta, metti un cuscino sotto.'],
    alt: null
  }
};
