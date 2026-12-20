/**
 * Promo for monteringsheftet til snekkerbenken (arbeidsbenk, profesjonell).
 * Bare tekst og musikk – ingen tale. To klipp av samme scener:
 *   bred  1920 × 1080, ca. 81 s (YouTube)
 *   reel  1080 × 1920, ca. 42 s (Shorts / Reels)
 *
 * Musikk: «Inspired» – Kevin MacLeod (incompetech.com), CC BY 4.0, ca. 117,5 BPM.
 * Scenebyttene ligger på takten: TAKT(n) = starten på takt n (4 slag).
 *
 * PÅSTANDER må stå på nettsiden (arbeidsbenk.ts, ArbeidsbenkPage, GavekortPage):
 * pris 449 kr, tre nivåer fra 249 kr, gavekort gyldig i 3 år, klart på sekundet.
 */
export const BPM = 117.45
export const FORSTE_SLAG = 0.325
export const TAKT = (n: number) => FORSTE_SLAG + (n * 4 * 60) / BPM

export type SceneId = 'logo' | 'krok' | 'bygg' | 'mulig' | 'maal' | 'hefte' | 'gave' | 'cta'
export type Tidslinje = Record<SceneId, number> & { slutt: number }

export const TIDER: Record<'bred' | 'reel' | 'gave', Tidslinje> = {
  bred: {
    logo: 0,
    krok: TAKT(2),
    bygg: TAKT(5),
    mulig: TAKT(10),
    maal: TAKT(17),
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
    maal: 1e6, // ikke med i det korte klippet
    hefte: TAKT(10),
    gave: TAKT(14),
    cta: TAKT(17),
    slutt: TAKT(20) + 0.6,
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
  logoUnder: 'Monteringshefte · Snekkerbenk',
  krok: { eyebrow: 'Snekkerbenken', tittel: 'Hvert verksted\nfortjener en\n*ordentlig benk*.' },
  bygg: { eyebrow: 'Bygg den selv', tittel: 'Av vanlig *2×4*.\nSteg for steg.' },
  mulig: { eyebrow: 'Profesjonell', tittel: 'Alt en snekker\n*trenger*.' },
  maal: { eyebrow: 'Dine mål', tittel: 'Tilpasset *deg*\nog verkstedet.' },
  hefte: { eyebrow: 'Monteringsheftet', tittel: 'Alt du trenger –\n*i ett hefte*.' },
  gave: { eyebrow: 'Gaveidé', tittel: 'Gi bort\n*en snekkerbenk*.' },
  cta: { eyebrow: 'Monteringshefte · PDF', tittel: 'Snekkerbenken' },
}

/** Tilvalgene som legges på én etter én (rekkefølge = rekkefølge i videoen). */
export const TILVALG: Array<{ id: string; tittel: string; tekst: string; config: Record<string, unknown> }> = [
  { id: 'skrustikke', tittel: 'Forskrustikke', tekst: 'Spenn fast bord på høykant', config: { skrustikke: 'for' } },
  { id: 'bakskrustikke', tittel: 'Bakskrustikke', tekst: 'Med benkhakehull i bakken', config: { skrustikke: 'begge' } },
  { id: 'benkhaker', tittel: 'Benkhakehull Ø20 mm', tekst: 'Spenn fast uten tvinger', config: { benkhaker: true } },
  { id: 'stotte', tittel: 'Planke-støtte', tekst: 'Holder lange bord vannrett', config: { stotte: true } },
  { id: 'skuffer', tittel: 'Skuffeseksjon', tekst: 'Fire skuffer i kryssfiner', config: { skuffer: true } },
  { id: 'tvingestativ', tittel: 'Tvingestativ', tekst: 'Tvingene klare under benken', config: { tvingestativ: true } },
]

export const HEFTE_INNHOLD = [
  'Materialliste med lengder å kjøpe',
  'Kappliste og kappeplan',
  'Plateoppdeling for kryssfineren',
  'Målsatte tegninger',
  'Illustrerte monteringssteg',
]

export const GAVE_PUNKTER = ['Klart på sekundet', 'Send på SMS, e-post – eller skriv ut', 'Gyldig i 3 år']

/** Tekster som byttes ut i gave-reelen. */
export const TEKST_GAVE: Partial<typeof TEKST> = {
  krok: { eyebrow: 'Gaveidé', tittel: 'Hva gir du\nen som *har alt*?' },
  bygg: { eyebrow: 'Gi bort et prosjekt', tittel: 'En *snekkerbenk*\nde bygger selv.' },
  gave: { eyebrow: 'Gavekort', tittel: 'Klart\n*på sekundet*.' },
  cta: { eyebrow: 'Gavekort · byggeplaner', tittel: 'Gi en snekkerbenk' },
}

export type CtaTekst = { pris: string; prisUnder: string; linje: string; url: string }
export const CTA_TEKST: Record<'plan' | 'gave', CtaTekst> = {
  plan: { pris: '449 kr', prisUnder: 'profesjonell', linje: 'Tre nivåer fra 249 kr · gratis å tegne i 3D', url: 'minio.no/designverktoy/arbeidsbenk' },
  gave: { pris: '499 kr', prisUnder: 'dekker snekkerbenken', linje: 'Gavekort fra 100 kr · gyldig i 3 år', url: 'minio.no/gavekort' },
}

/**
 * Stillbilder til gavekort-kampanjen (?short=plakat-<id>). Feed = 1080 × 1350,
 * story = 1080 × 1920 med tomt felt til lenke-klistremerket.
 */
export const PLAKATER: Record<string, { story: boolean; eyebrow: string; tittel: string; under: string; url?: string; hilsen: string; utenKort?: boolean }> = {
  'feed-jul': {
    story: false,
    eyebrow: 'Julegave til hobbysnekkeren',
    tittel: 'Gi en\n*snekkerbenk*.',
    under: 'Gavekort på byggeplaner – klart på sekundet. 499 kr dekker monteringsheftet til snekkerbenken.',
    url: 'minio.no/gavekort',
    hilsen: 'God jul! Nå blir det endelig bygget en ordentlig benk.',
  },
  'story-jul': {
    story: true,
    eyebrow: 'Siste-liten-gave',
    tittel: 'Gi en\n*snekkerbenk*.',
    under: 'Gavekort – klart på sekundet.\nSkriv ut, eller send på SMS.',
    hilsen: 'God jul! Nå blir det endelig bygget en ordentlig benk.',
  },
  'story-fatt': {
    story: true,
    eyebrow: 'Fått gavekort?',
    tittel: 'Tegn\n*snekkerbenken* din.',
    under: 'Løs inn koden og last ned\nmonteringsheftet – med dine mål.',
    hilsen: 'God jul! Nå blir det endelig bygget en ordentlig benk.',
  },
  'feed-fatt': {
    story: false,
    eyebrow: 'Fått gavekort?',
    tittel: 'Tegn\n*snekkerbenken* din.',
    under: 'Løs inn koden og last ned monteringsheftet – med kappliste, tegninger og steg for steg, tilpasset dine mål.',
    url: 'minio.no/designverktoy/arbeidsbenk',
    hilsen: 'God jul! Nå blir det endelig bygget en ordentlig benk.',
    utenKort: true,
  },
  'feed-bursdag': {
    story: false,
    eyebrow: 'Gaveidé',
    tittel: 'Bursdag?\nGi en *snekkerbenk*.',
    under: 'Gavekort fra Minio – mottakeren tegner benken med egne mål og laster ned monteringsheftet.',
    url: 'minio.no/gavekort',
    hilsen: 'Gratulerer! Nå blir det endelig bygget en ordentlig benk.',
  },
}
