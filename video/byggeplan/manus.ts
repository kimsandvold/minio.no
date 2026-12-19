/**
 * Manus for byggeplan-videoene (minio.no/ferdige-design). Alt som står i
 * videoen ligger her, bortsett fra produktene: de hentes fra butikken
 * (publiserte ferdigdesign i Firestore) hver gang videoen rendres, med ekte
 * bilder, navn og priser. Nye planer kommer med i neste rendring.
 *
 * Rendres med `node lag-byggeplan.mjs [variant] [reel|bred]`.
 *
 * Påstandene skal stå på nettsiden: PLANINNHOLD speiler INNHOLD i
 * src/components/pages/Designer/DesignerLandingPage.tsx, og steg/gave-teksten
 * speiler src/components/pages/FerdigeDesign/FerdigeDesignPage.tsx.
 * Aldri «vi bygger det» – kunden (eller snekkeren deres) bygger selv.
 *
 * `*ord*` i en overskrift får aksentfarge og kursiv.
 */

export interface ByggeplanManus {
  /** Liten tekst over kroken. */
  eyebrow: string
  krok: string
  /** Under kroken. */
  krokUnder: string
  /** Scenen før avslutningen: gave eller «gjør det selv». */
  steg: { eyebrow: string; tittel: string; punkter: [string, string, string]; under: string }
  avslutning: { tittel: string; under: string }
  /**
   * Hvilke modeller som vises, i rekkefølge: de tre første i produktscenen,
   * den fjerde i kroken. Mangler en modell i butikken, fylles det på med andre.
   */
  modeller: string[]
  /** Musikk fra lyd/ (Kevin MacLeod, CC BY 4.0) og hvor i låten vi starter. */
  musikk: { sang: string; start: number }
}

export const PLANINNHOLD = [
  { tittel: 'Tegningssett i målestokk', under: 'Plan, oppriss og snitt' },
  { tittel: 'Kappliste med vinkler', under: 'Lengde i mm for hver del' },
  { tittel: 'Materialliste', under: 'Med kvalitet og ca-pris' },
  { tittel: 'Montering trinn for trinn', under: 'Fra fundament til tak' },
]

const GAVE_PUNKTER: [string, string, string] = ['Betal med kort', 'Last ned PDF-en', 'Skriv ut og pakk inn']

export const VARIANTER: Record<string, ByggeplanManus> = {
  // Julegave – fram til julaften. Ingen frakt, så den rekker alltid fram.
  jul: {
    eyebrow: 'Julegavetips · Minio',
    krok: 'Kjenner du noen\nsom skal *bygge*\ntil våren?',
    krokUnder: 'Gi dem planen i jul.',
    steg: {
      eyebrow: 'Siste liten? Ikke noe problem',
      tittel: 'Betal. Last ned.\n*Gi bort.*',
      punkter: GAVE_PUNKTER,
      under: 'Ingen frakt – rekker fram til julaften',
    },
    avslutning: { tittel: 'Julegaven til\n*hobbysnekkeren*.', under: 'Ferdige byggeplaner som PDF' },
    modeller: ['drivhus', 'vedskjul', 'pergola', 'carport'],
    musikk: { sang: 'Jingle Bells Calm', start: 0 },
  },
  // Siste liten – 20.–23. desember. Kroken er problemet («mangler en gave»),
  // ikke produktet, så den stopper scrollen hos dem som faktisk leter nå.
  siste: {
    eyebrow: 'Siste liten · Minio',
    krok: 'Mangler du\nfortsatt en\n*julegave*?',
    krokUnder: 'Denne trenger ikke posten.',
    steg: {
      eyebrow: 'Klar på sekundet',
      tittel: 'Betal. Last ned.\n*Gi bort.*',
      punkter: GAVE_PUNKTER,
      under: 'Ingen frakt – rekker fram til julaften',
    },
    avslutning: { tittel: 'Julegaven som\n*ikke* trenger posten.', under: 'Ferdige byggeplaner som PDF' },
    modeller: ['vedskjul', 'drivhus', 'pergola', 'carport'],
    musikk: { sang: 'Jingle Bells Calm', start: 40 },
  },
  // Gave hele året: bursdag, farsdag, innflytting.
  gave: {
    eyebrow: 'Gavetips · Minio',
    krok: 'Kjenner du noen\nsom skal *bygge*\nsnart?',
    krokUnder: 'Gi dem en ferdig byggeplan.',
    steg: {
      eyebrow: 'Klar på sekundet',
      tittel: 'Betal. Last ned.\n*Gi bort.*',
      punkter: GAVE_PUNKTER,
      under: 'Til bursdag, farsdag eller innflytting',
    },
    avslutning: { tittel: 'Gaven til den\nsom skal *bygge*.', under: 'Ferdige byggeplaner som PDF' },
    modeller: ['vedskjul', 'drivhus', 'pergola', 'carport'],
    musikk: { sang: 'Come Along', start: 30 },
  },
  // Til eget bruk.
  selv: {
    eyebrow: 'Ferdige byggeplaner · Minio',
    krok: 'Skal du bygge\n*selv* i år?',
    krokUnder: 'Start med en plan som er ferdig tegnet.',
    steg: {
      eyebrow: 'Slik fungerer det',
      tittel: 'Kjøp som den er –\neller *tilpass* i 3D.',
      punkter: ['Velg en plan', 'Betal med kort', 'Last ned med én gang'],
      under: 'Du – eller snekkeren din – bygger etter planen',
    },
    avslutning: { tittel: 'Planen er klar.\n*Du* bygger.', under: 'Ferdige byggeplaner som PDF' },
    modeller: ['carport', 'garasje', 'drivhus', 'vedskjul'],
    musikk: { sang: 'Delta', start: 100 },
  },
}

// --- Tidslinje (sekunder) – lyddesign.mjs --tidslinje byggeplan speiler denne
export const KROK = 3.8
export const PRODUKT = 2.4 // per produkt
export const ANTALL_PRODUKTER = 3
export const INNHOLD = KROK + PRODUKT * ANTALL_PRODUKTER // 11.0
export const STEG = INNHOLD + 4.8 // 15.8
export const CTA = STEG + 4.6 // 20.4
export const DURATION = CTA + 5.8 // 26.2
