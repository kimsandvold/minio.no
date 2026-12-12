/**
 * Presentasjonsvideo for Minio (75 s) – én tidslinje, to formater:
 *   liggende 1920 × 1080 (YouTube) og stående 1080 × 1920 (Shorts/Reels).
 *
 * Talen ligger i ./tale.json og lages med `uv run --with edge-tts python tale.py`
 * (nb-NO-FinnNeural). TIDENE under er satt etter ordtidene i tale/ord.json:
 * lager du talen på nytt, sjekk at stikkordene fortsatt treffer.
 *
 * PÅSTANDER må stå på nettsiden (VeierSection, DesignerLandingPage, produktsidene,
 * gravering.ts). Minio bygger IKKE store prosjekter – de vises bare som 3D-modeller
 * man tegner selv. Ingen priser eller datoer i videoen (eviggrønn).
 *
 * `*ord*` i en overskrift får aksentfarge og kursiv.
 */

/** Når hvert talesegment starter (sekunder i videoen). lyd.mjs bruker de samme. */
export const TALE: Record<string, number> = {
  krok: 2.0,
  tegn: 8.0,
  gratis: 17.6,
  plan: 23.4,
  guider: 33.6,
  ferdig: 40.4,
  gravering: 51.2,
  slutt: 64.2,
}

/** Scenene (start i sekunder). */
export const S = {
  krok: 0,
  tegn: 7.2,
  gratis: 16.9,
  plan: 22.7,
  guider: 32.9,
  ferdig: 39.7,
  gravering: 50.5,
  oppsum: 60.2,
  slutt: 63.0,
}
export const DURATION = 75

/** Stikkord: når ordet sies, så bildet kan bytte på ordet. */
export const ORD = {
  modeller: [
    { t: S.tegn, navn: 'Carport', bilde: '/images/products/carport-3d.webp' }, // står fra scenestart, merket på «carport»
    { t: 11.8, navn: 'Garasje', bilde: '/images/products/garasje-3d.webp' },
    { t: 12.68, navn: 'Terrasse', bilde: '/images/products/terrasse-3d.webp' },
    { t: 13.18, navn: 'Vedskjul', bilde: '/images/products/vedskjul-3d.webp' },
    { t: 13.95, navn: 'Søppelbod', bilde: '/images/products/soppelbod-3d.webp' },
    { t: 14.65, navn: 'Pergola', bilde: '/images/products/pergola-3d.webp' },
    { t: 15.35, navn: 'Utekjøkken', bilde: '/images/products/utekjokken-3d.webp' },
    { t: 16.05, navn: 'Drivhus', bilde: '/images/products/drivhus-3d.webp' },
  ],
  carportMerke: 10.84,
  gratis: 18.1,
  prisen: 19.82,
  plankort: [25.94, 26.9, 27.74],
  klar: 29.52,
  trevirke: 36.22,
  skrue: 37.44,
  ferdigSporsmal: 40.6,
  produkter: [
    { t: 43.66, navn: 'Plantekasser', bilde: '/images/hero/forside_8.webp', fokus: [0.35, 0.7] as [number, number] },
    { t: 44.36, navn: 'Varmepumpehus', bilde: '/images/products/varm_hus_v3.webp', fokus: [0.5, 0.62] as [number, number] },
    { t: 45.32, navn: 'Søppelboder', bilde: '/images/products/garbage_house_1.webp', fokus: [0.45, 0.55] as [number, number] },
  ],
  handlaget: 46.2,
  fjol: 53.22,
  kjevle: 54.18,
  flaske: 55.1,
  motiv: 56.78,
  lage: 64.2,
  url: 66.38,
}

/** Tekst på skjermen – speiler talen, men kortere. */
export const TEKST = {
  krok: { eyebrow: 'Minio', tittel: 'Alt starter med\nen *idé*.' },
  tegn: { eyebrow: 'Gratis 3D-designverktøy', tittel: 'Tegn det selv\ni *3D*.' },
  gratis: { tittel: 'Gratis å *designe*.', chips: ['Gratis å designe', 'Se prisen med en gang'] },
  plan: {
    eyebrow: 'Når du er fornøyd',
    tittel: 'Last ned\n*byggeplanen*.',
    kort: [
      { tittel: 'Tegninger', under: 'Plan, oppriss og snitt' },
      { tittel: 'Kappliste', under: 'Lengde i mm for hver del' },
      { tittel: 'Materialliste', under: 'Med kvalitet og ca-pris' },
    ],
    klar: 'Klar til å bygge.',
  },
  guider: {
    eyebrow: 'Byggeguider',
    tittel: 'Fra trevirke\ntil *skrue*.',
    artikler: ['Trykkimpregnert eller royalimpregnert?', 'Konstruksjonsvirke C24', 'Riktig skrue til jobben'],
  },
  ferdig: { eyebrow: 'Håndlaget på bestilling', sporsmal: 'Vil du heller ha\ndet *ferdig*?', tittel: 'Laget etter\n*dine* mål.' },
  gravering: { eyebrow: 'Lasergravering', tittel: 'Gaven med\n*navnet* på.', under: 'Navn, dato eller eget motiv' },
  slutt: { tittel: 'Hva vil *du*\nlage?', url: 'minio.no', linje: '3D-design · Håndlaget på bestilling · Gravering' },
}

/** Undertekster (brennes inn i den stående versjonen, .srt til YouTube). */
export const UNDERTEKST: [number, number, string][] = [
  [2.0, 5.2, 'Alt som står i hagen din, startet en gang som en idé.'],
  [8.0, 10.7, 'Hos Minio kan du tegne den selv, i 3D.'],
  [10.7, 15.1, 'Carport, garasje, terrasse eller vedskjul – med dine egne mål.'],
  [17.6, 21.0, 'Det er gratis å designe, og du ser prisen med en gang.'],
  [23.4, 28.8, 'Når du er fornøyd, får du byggeplanen: tegninger, kappliste og materialliste.'],
  [29.4, 30.9, 'Klar til å bygge.'],
  [33.6, 38.0, 'Og byggeguidene hjelper deg på veien – fra riktig trevirke til riktig skrue.'],
  [40.4, 42.0, 'Vil du heller ha det ferdig?'],
  [43.5, 48.5, 'Plantekasser, varmepumpehus og søppelboder – håndlaget på bestilling, etter dine mål.'],
  [51.2, 53.0, 'Og når gaven skal bety noe:'],
  [53.0, 59.0, 'skjærefjøl, pregekjevle eller drikkeflaske, gravert med navn, dato eller eget motiv.'],
  [64.2, 65.6, 'Hva vil du lage?'],
  [66.3, 68.3, 'Start på minio.no'],
]
