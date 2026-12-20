/**
 * Promo for byggeplanen til badstuen (tre modeller: Glød, Ly, Lysning).
 * Bare tekst og musikk – ingen tale. Samme opplegg som snekkerbenken:
 *   bred  1920 × 1080, ca. 80 s (YouTube)
 *   reel  1080 × 1920, ca. 43 s (Shorts / Reels)
 *   gave  1080 × 1920, ca. 21 s (gavekort-kampanjen)
 *
 * Musikk: «Inspired» – Kevin MacLeod (incompetech.com), CC BY 4.0, ca. 117,5 BPM.
 * Scenebyttene ligger på takten: TAKT(n) = starten på takt n (4 slag).
 *
 * PÅSTANDER må stå på nettsiden (templates/badstue.ts, BadstuePage, GavekortPage):
 * priser 599/799/999 kr, gratis å tegne i 3D, isolert med aluminiumsfolie,
 * vedovn eller el-ovn, panel i osp/termo-osp/or, gavekort gyldig i 3 år.
 * Minio bygger IKKE badstuen – «du bygger selv» / «med en snekker».
 */
export const BPM = 117.45
export const FORSTE_SLAG = 0.325
export const TAKT = (n: number) => FORSTE_SLAG + (n * 4 * 60) / BPM

/** Scenene: «mulig» = de tre modellene, «maal» = snitt inn i badstuen. */
export type SceneId = 'logo' | 'krok' | 'bygg' | 'mulig' | 'maal' | 'hefte' | 'gave' | 'cta'
export type Tidslinje = Record<SceneId, number> & { slutt: number }

export const TIDER: Record<'bred' | 'reel' | 'gave', Tidslinje> = {
  bred: {
    logo: 0,
    krok: TAKT(2),
    bygg: TAKT(5),
    mulig: TAKT(10),
    maal: TAKT(16),
    hefte: TAKT(21),
    gave: TAKT(29),
    cta: TAKT(34),
    slutt: TAKT(39) + 0.6,
  },
  reel: {
    logo: 0,
    krok: TAKT(1),
    bygg: TAKT(3),
    mulig: TAKT(6),
    maal: TAKT(9),
    hefte: TAKT(12),
    gave: TAKT(15),
    cta: TAKT(18),
    slutt: TAKT(21) + 0.6,
  },
  // Gave-reel (9:16, ca. 21 s): åpner rett på spørsmålet – ingen logo først.
  gave: {
    logo: -2,
    krok: -1,
    bygg: TAKT(2),
    mulig: 1e6,
    maal: 1e6,
    hefte: 1e6,
    gave: TAKT(5),
    cta: TAKT(8),
    slutt: TAKT(10) + 0.6,
  },
}

export const TEKST = {
  logoUnder: 'Byggeplan · Badstue',
  krok: { eyebrow: 'Badstue', tittel: 'Varme kvelder\ni *din egen*\nbadstue.' },
  bygg: { eyebrow: 'Bygg den selv', tittel: 'Fra fundament\ntil *ferdig tak*.' },
  mulig: { eyebrow: 'Tre modeller', tittel: 'Terrasse, hage –\neller *med veranda*.' },
  maal: { eyebrow: 'Innvendig', tittel: 'Tett, varm og\n*riktig* bygget.' },
  hefte: { eyebrow: 'Byggeplanen', tittel: 'Alt du trenger –\n*i én plan*.' },
  gave: { eyebrow: 'Gaveidé', tittel: 'Gi bort\n*en badstue*.' },
  cta: { eyebrow: 'Byggeplan · PDF', tittel: 'Badstuen' },
}

/** De tre modellene (id = preset i templates/badstue.ts), i rekkefølgen de vises. */
export const MODELLER: Array<{ id: 'terrasse' | 'hage' | 'veranda'; navn: string; type: string; pris: string; tekst: string }> = [
  { id: 'terrasse', navn: 'Glød', type: 'Terrassebadstue', pris: '599 kr', tekst: '2–3 personer · el-ovn · på terrassen' },
  { id: 'hage', navn: 'Ly', type: 'Hagebadstue', pris: '799 kr', tekst: '4 personer · vedovn med pipe' },
  { id: 'veranda', navn: 'Lysning', type: 'Med overbygd veranda', pris: '999 kr', tekst: '4 personer · veranda med benk' },
]

/** Det som hukes av i snittet inn i badstuen. */
export const INNE = ['Isolert vegg og himling', 'Aluminiumsfolie som dampsperre', 'Overbenk og underbenk', 'Vedovn eller el-ovn', 'Ventiler for god trekk']

export const HEFTE_INNHOLD = [
  'Materialliste med veiledende pris',
  'Kappliste og målsatte tegninger',
  'Isolasjon, folie og panel',
  'Benker, ovn og pipe',
  'Monteringssteg i riktig rekkefølge',
]

export const GAVE_PUNKTER = ['Klart på sekundet', 'Send på SMS, e-post – eller skriv ut', 'Gyldig i 3 år']

/** Tekster som byttes ut i gave-reelen. */
export const TEKST_GAVE: Partial<typeof TEKST> = {
  krok: { eyebrow: 'Gaveidé', tittel: 'Gi bort\n*varme kvelder*.' },
  bygg: { eyebrow: 'Gi bort et prosjekt', tittel: 'En *badstue*\nde bygger selv.' },
  gave: { eyebrow: 'Gavekort', tittel: 'Klart\n*på sekundet*.' },
  cta: { eyebrow: 'Gavekort · byggeplaner', tittel: 'Gi en badstue' },
}

export type CtaTekst = { pris: string; prisUnder: string; linje: string; url: string }
export const CTA_TEKST: Record<'plan' | 'gave', CtaTekst> = {
  plan: { pris: 'fra 599 kr', prisUnder: 'byggeplan', linje: 'Tre modeller · 599 / 799 / 999 kr · gratis å tegne i 3D', url: 'minio.no/designverktoy/badstue' },
  gave: { pris: '999 kr', prisUnder: 'dekker alle tre', linje: 'Gavekort fra 100 kr · gyldig i 3 år', url: 'minio.no/gavekort' },
}

export const HILSEN = 'Til varme kvelder i egen badstue.'

/**
 * Stillbilder til kampanjen (?short=plakat-<id>). Feed = 1080 × 1350,
 * story = 1080 × 1920 med tomt felt til lenke-klistremerket.
 */
export const PLAKATER: Record<string, { story: boolean; eyebrow: string; tittel: string; under: string; url?: string; hilsen: string; utenKort?: boolean }> = {
  'feed-ny': {
    story: false,
    eyebrow: 'Nytt i designverktøyet',
    tittel: 'Bygg din egen\n*badstue*.',
    under: 'Tre modeller – på terrassen, i hagen eller med overbygd veranda. Gratis å tegne i 3D, byggeplan fra 599 kr.',
    url: 'minio.no/designverktoy/badstue',
    hilsen: HILSEN,
    utenKort: true,
  },
  'feed-jul': {
    story: false,
    eyebrow: 'Julegave til hele familien',
    tittel: 'Gi en\n*badstue*.',
    under: 'Gavekort på byggeplaner – klart på sekundet. 999 kr dekker byggeplanen til alle tre badstuene.',
    url: 'minio.no/gavekort',
    hilsen: HILSEN,
  },
  'story-jul': {
    story: true,
    eyebrow: 'Siste-liten-gave',
    tittel: 'Gi en\n*badstue*.',
    under: 'Gavekort – klart på sekundet.\nSkriv ut, eller send på SMS.',
    hilsen: HILSEN,
  },
  'story-fatt': {
    story: true,
    eyebrow: 'Fått gavekort?',
    tittel: 'Tegn\n*badstuen* din.',
    under: 'Løs inn koden og last ned\nbyggeplanen – med dine mål.',
    hilsen: HILSEN,
    utenKort: true,
  },
  'feed-fatt': {
    story: false,
    eyebrow: 'Fått gavekort?',
    tittel: 'Tegn\n*badstuen* din.',
    under: 'Løs inn koden og last ned byggeplanen – med materialliste, kappliste, tegninger og steg for steg, tilpasset dine mål.',
    url: 'minio.no/designverktoy/badstue',
    hilsen: HILSEN,
    utenKort: true,
  },
}
