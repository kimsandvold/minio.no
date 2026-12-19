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
  /**
   * Gavekort-varianten: kortet vises i kroken og avslutningen i stedet for
   * produktbilder. Eksempelkortet er oppdiktet (navn og kode), beløpet er et
   * ekte valg på minio.no/gavekort.
   */
  gavekort?: { belop: number; til: string; fra: string; hilsen: string; kode: string }
  /** Lenken i avslutningen (standard minio.no/ferdige-design). */
  url?: string
  /** Liten tekst under lenken i stående format. */
  ctaLinje?: string
  /** Liten tekst over planens navn i produktscenen. */
  produktEyebrow?: string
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
  // Gavekort på byggeplaner (minio.no/gavekort) – 20.–24. des., og hele året
  // med annen musikk. Påstandene speiler src/components/pages/Gavekort/GavekortPage.tsx:
  // 100–5 000 kr, kort/Apple Pay/Google Pay, klart med én gang, gyldig i 3 år.
  gavekort: {
    eyebrow: 'Julegavetips · Minio',
    krok: 'Gave til en\nsom skal *bygge*?',
    krokUnder: 'Gi et gavekort – de velger planen selv.',
    produktEyebrow: 'De velger selv',
    steg: {
      eyebrow: 'Klart på sekundet',
      tittel: 'Velg beløp.\nBetal. *Gi bort.*',
      punkter: ['Skriv en hilsen', 'Betal med kort', 'Skriv ut eller send på SMS'],
      under: 'Rekker fram – også på julaften',
    },
    avslutning: { tittel: 'Gi et *byggeprosjekt*\ni julegave.', under: 'Gavekort på byggeplaner – fra 100 kr' },
    gavekort: { belop: 499, til: 'Pappa', fra: 'Kari og ungene', hilsen: 'Nå blir det vedskjul til våren!', kode: 'K7Q2M9XA' },
    url: 'minio.no/gavekort',
    ctaLinje: 'Gyldig i 3 år · Kort, Apple Pay, Google Pay',
    modeller: ['vedskjul', 'drivhus', 'pergola', 'carport'],
    musikk: { sang: 'Jingle Bells Calm', start: 20 },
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
