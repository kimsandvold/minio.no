import type { DesignConfig } from '../designer/types'

/**
 * Slangeadapter til støvavsug: valgene, grensene, prisen og teksten.
 *
 * Ren data uten three.js og uten geometrimotor, så admin og e-postvarselet kan
 * bruke fila uten å laste 3D. Selve formen bygges i `slangeadapterGeometri.ts`.
 * Alle mål er i millimeter.
 */

/**
 * Lanseringsbryter. Så lenge den er av, er siden noindex og ikke lenket fra noe
 * sted – men den virker på adressen sin, så den kan testes.
 *
 * Bryteren styrer alt: salget, sitemap.xml, llms.txt, bunnmenyen og vilkårene.
 * FØR DEN SKRUS PÅ: skriv ut og mål en prøve (se PASSFORM), og publiser Workeren.
 */
export const DELER_LANSERT = true

export const SLANGEADAPTER_ID = 'slangeadapter'
export const SLANGEADAPTER_STI = '/deler/slangeadapter'

/** `flens` = ett rør på en plate som skrus fast, f.eks. i et fresebord eller en sponkasse. */
export type AdapterType = 'rett' | 'bend' | 'fordeler' | 'flens'
/**
 * `utenpaa` = adapteren går utenpå delen (kunden måler utvendig). `inni` = inn i den (innvendig mål).
 * `gjenger` = en riflet slange skrus inn i adapteren, som i muffene slangene leveres med.
 */
export type Side = 'utenpaa' | 'inni' | 'gjenger'
/** Hvilken vei rillene stiger når slangen holdes loddrett. Mot venstre er venstregjenger, som er det vanlige. */
export type Retning = 'venstre' | 'hoyre'

/**
 * Gjengene er ikke prøvd mot en ekte slange ennå. Til det er gjort, ser bare admin valget.
 * Sett til true etter en vellykket prøve, og nevn det i teksten på siden og i llms.txt.
 */
export const GJENGER_LANSERT = false
export type Passform = 'tett' | 'normal' | 'los'
/**
 * `a` og `b` er de to endene. På en fordeler er `a` innløpet, `b` utløpet på toppen og
 * `c` til `f` de fire plassene rundt siden.
 */
export type EndeId = 'a' | 'b' | 'c' | 'd' | 'e' | 'f'
export const ALLE: EndeId[] = ['a', 'b', 'c', 'd', 'e', 'f']
export const SIDEUTLOP: EndeId[] = ['c', 'd', 'e', 'f']
/** Plassene på en fordeler, med klokka sett ovenfra. `kode` står i varenummeret. `grader` er hvor på røret, mot klokka fra høyre. */
export const PLASS: Record<Exclude<EndeId, 'a'>, { navn: string; kode: string; grader: number }> = {
  b: { navn: 'Topp', kode: 'T', grader: 0 },
  c: { navn: 'Side A', kode: 'A', grader: 0 },
  d: { navn: 'Side B', kode: 'B', grader: -90 },
  e: { navn: 'Side C', kode: 'C', grader: 180 },
  f: { navn: 'Side D', kode: 'D', grader: 90 },
}
/** Hvor et sideutløp peker: 0 er rett fremover, langs innløpet som på et eksosrør. 90 er rett ut til siden. */
export const RETNING = { standard: 45, min: 0, maks: 90 }
export const MIN_UTLOP = 2

export interface Ende {
  /** Diameteren kunden målte, i mm. */
  d: number
  side: Side
  /** Hva som skal kobles til, f.eks. «Makita LS1019L». Tom = bare et mål. */
  navn: string
  /** Blindlokk til denne åpningen (bare utløpene på en fordeler). */
  lokk: boolean
  /** Bare for `gjenger`: avstanden mellom rillene på slangen, i mm. */
  stigning?: number
  retning?: Retning
  /** Bare på en fordeler: er utløpet med? */
  paa?: boolean
  /** Bare på sideutløpene: hvor de peker, se RETNING. */
  vinkel?: number
}

/** Det finnes ingen standard, så dette er bare et sted å begynne. */
export const STIGNING = { standard: 5.5, min: 2, maks: 15 }
export const vinkelFor = (e: Ende) => e.vinkel ?? RETNING.standard
export const stigningFor = (e: Ende) => e.stigning ?? STIGNING.standard
export const retningFor = (e: Ende): Retning => e.retning ?? 'venstre'

export interface AdapterConfig {
  type: AdapterType
  /** Hvor mye et bend svinger, i hele grader. */
  vinkel: number
  passform: Passform
  antall: number
  a: Ende
  b: Ende
  c: Ende
  d: Ende
  e: Ende
  f: Ende
}

// --- Produksjon: Bambu Lab P1S, 0,4 mm dyse ------------------------------------

/** Største ytre mål vi skriver ut. Byggeplata er 256 mm; resten er margin. */
export const MAKS_MM = 250
/** Seks strenger med 0,4 mm dyse – tett og stivt. */
export const VEGG = 2.4
/** Hvor langt delene går inn i hverandre. */
export const STUSS = 30
export const D_MIN = 15
export const D_MAKS = 125
/** Bend, i grader. Over 90 ville utløpet pekt ned mot byggeplata. */
export const VINKEL = { min: 5, maks: 90 }

/**
 * `klaring` er på diameteren, i mm, innerst i stussen. Under null klemmer den. Stussene
 * er svakt koniske: `KONUS` mer klaring ytterst, så de går lett på og strammer underveis.
 * Normal tar tak etter ca. 18 mm og Stram etter 6. (Revisjon 1 hadde 0,25 og 0, og tok aldri tak.)
 * `gjenger` er klaringen der en slange skrus inn: rillene er myke og sjelden helt runde.
 * Justeres etter passprøvene (`byggPassprover`). Øk REVISJON når tallene endres etter salg.
 */
export const PASSFORM: Record<Passform, { navn: string; klaring: number; gjenger: number; tekst: string }> = {
  tett: { navn: 'Stram', klaring: -0.4, gjenger: 0.4, tekst: 'Skal sitte fast' },
  normal: { navn: 'Normal', klaring: -0.2, gjenger: 0.65, tekst: 'Passer de fleste' },
  los: { navn: 'Løs', klaring: 0.1, gjenger: 1, tekst: 'Lett å ta av og på' },
}
export const KONUS = 0.5

/** Fast: adapteren er alltid svart, og blindlokk og annet tilbehør alltid grønt. Kunden velger ikke. */
export const FARGE = {
  adapter: { navn: 'svart', kode: 'SV', hex: 0x2b2e33 },
  tilbehor: { navn: 'grønn', kode: 'GN', hex: 0x2f9e4f },
} as const

// --- Pris ------------------------------------------------------------------------

/**
 * Fast prisliste etter type og største diameter. Da ser kunden hvorfor det koster
 * det det koster, og serveren kan regne ut prisen uten 3D-motoren.
 *
 * Regnestykket bak (januar 2027), for en rett adapter opptil 50 mm: ca. 11 kr PETG,
 * 10 kr strøm og slitasje, 10 kr emballasje og 6 kr kortgebyr. Resten er arbeidet
 * med å klargjøre, kontrollmåle og pakke. `gram` er målt på modellen med alle ender
 * på det største målet i klassen, så de fleste deler veier mindre.
 */
export const STORRELSER = [50, 75, 100, 125] as const
export const PRISLISTE = [
  { id: 'rett', navn: 'Rett adapter', priser: [179, 199, 229, 259], gram: [36, 54, 71, 89] },
  { id: 'bend', navn: 'Bend', priser: [199, 239, 279, 329], gram: [57, 99, 151, 211] },
  { id: 'flens', navn: 'Flens med skruplate', priser: [199, 219, 249, 289], gram: [53, 79, 106, 135] },
  { id: 'fordeler2', navn: 'Fordeler med 2 utløp', priser: [249, 299, 349, 429], gram: [129, 233, 370, 539] },
  { id: 'fordeler3', navn: 'Fordeler med 3 utløp', priser: [279, 349, 429, 489], gram: [192, 345, 540, 773] },
  { id: 'fordeler4', navn: 'Fordeler med 4 utløp', priser: [329, 449, 549, 649], gram: [239, 428, 664, 952] },
  { id: 'fordeler5', navn: 'Fordeler med 5 utløp', priser: [379, 529, 649, 769], gram: [308, 554, 866, 1241] },
] as const
export const PRIS = {
  lokk: 29,
  /** Fra og med nummer to av samme del: oppsettet er alt gjort. */
  flereRabatt: 0.4,
  /** Norgespakke liten (87 kr fra 1. januar 2027) og stor (140 kr). */
  fraktLiten: 89,
  fraktStor: 149,
}
/** PETG med svinn. */
export const MATERIAL_KR_PER_GRAM = 0.3
/** PETG, g/cm³. */
export const TETTHET = 1.27
/** Omtrentlig utskriftsfart for tette vegger på P1S. */
export const GRAM_PER_TIME = 20

export interface Pris {
  perStk: number
  varer: number
  frakt: number
  total: number
}

const klasse = (c: AdapterConfig) => STORRELSER.findIndex((s) => Math.max(...ender(c).map((id) => c[id].d)) <= s)
const rad = (c: AdapterConfig) => PRISLISTE.find((r) => r.id === (c.type === 'fordeler' ? `fordeler${ender(c).length - 1}` : c.type))!
const antallLokk = (c: AdapterConfig) => (c.type === 'fordeler' ? ender(c).filter((id) => id !== 'a' && c[id].lokk).length : 0)

/** Omtrentlig vekt på hele bestillingen. */
export const gramFor = (c: AdapterConfig) => (rad(c).gram[klasse(c)] + antallLokk(c) * 15) * c.antall

/** Hvor stor del av en liten pakke (35 × 25 × 12 cm) én adapter fyller. Over 1 = må sendes som stor pakke. */
function pakkeplass(c: AdapterConfig): number {
  const k = klasse(c)
  if (c.type === 'fordeler') {
    // Utløp både langs og på tvers stikker for langt ut til å få plass i høyden.
    const paaTvers = (c.c.paa || c.e.paa) && (c.d.paa || c.f.paa)
    return k <= 1 && !paaTvers ? 1 : 2
  }
  return k === 0 ? 0.25 : k <= 2 ? 0.5 : 2
}

/** Én frakt for hele bestillingen. */
export const fraktFor = (deler: AdapterConfig[]): number =>
  deler.reduce((sum, c) => sum + pakkeplass(c) * c.antall, 0) <= 1 ? PRIS.fraktLiten : PRIS.fraktStor

export function prisFor(c: AdapterConfig): Pris {
  const perStk = rad(c).priser[klasse(c)] + antallLokk(c) * PRIS.lokk
  const varer = perStk + Math.round(perStk * (1 - PRIS.flereRabatt)) * (c.antall - 1)
  const frakt = fraktFor([c])
  return { perStk, varer, frakt, total: varer + frakt }
}

// --- Config ------------------------------------------------------------------------

/** Går utenpå i alle ender: slangen inn i adapteren, og adapteren utenpå stussen på maskinen. */
export const STANDARD: AdapterConfig = {
  type: 'rett',
  vinkel: 90,
  passform: 'normal',
  antall: 1,
  a: { d: 50, side: 'utenpaa', navn: '', lokk: false },
  b: { d: 35, side: 'utenpaa', navn: '', lokk: false, paa: true },
  c: { d: 35, side: 'utenpaa', navn: '', lokk: true, paa: true },
  d: { d: 35, side: 'utenpaa', navn: '', lokk: true },
  e: { d: 35, side: 'utenpaa', navn: '', lokk: true, paa: true },
  f: { d: 35, side: 'utenpaa', navn: '', lokk: true },
}

/** Endene som er i bruk for den valgte typen. `a` står ned på byggeplata. */
export function ender(c: AdapterConfig): EndeId[] {
  if (c.type === 'flens') return ['a']
  if (c.type !== 'fordeler') return ['a', 'b']
  return ALLE.filter((id) => id === 'a' || c[id].paa)
}

export function endeNavn(c: AdapterConfig, id: EndeId): string {
  if (c.type === 'flens') return 'Røret'
  if (c.type !== 'fordeler') return id === 'a' ? 'Ende 1' : 'Ende 2'
  return id === 'a' ? 'Innløp' : PLASS[id].navn
}

export const MAKS_NAVN = 50
/** Av samme del. */
export const MAKS_ANTALL = 20

/** Flat form – til adressen og til Firestore. */
export function tilFlat(c: AdapterConfig): DesignConfig {
  const ut: DesignConfig = {
    type: c.type,
    passform: c.passform,
    antall: c.antall,
  }
  if (c.type === 'bend') ut.vinkel = c.vinkel
  for (const id of ender(c)) {
    ut[id] = c[id].d
    ut[`${id}_side`] = c[id].side
    if (c[id].side === 'gjenger') {
      ut[`${id}_stigning`] = stigningFor(c[id])
      ut[`${id}_retning`] = retningFor(c[id])
    }
    if (c[id].navn) ut[`${id}_navn`] = c[id].navn
    if (c.type === 'fordeler' && id !== 'a') ut[`${id}_lokk`] = c[id].lokk
    if (c.type === 'fordeler' && SIDEUTLOP.includes(id)) ut[`${id}_vinkel`] = vinkelFor(c[id])
  }
  return ut
}

const valgt = <T extends string | number>(v: unknown, lov: readonly T[], reserve: T): T =>
  lov.find((l) => String(l) === String(v)) ?? reserve

export const begrens = (n: number, min: number, maks: number) => Math.min(maks, Math.max(min, n))

/**
 * Før kunden kunne plassere utløpene selv, hadde en fordeler `utlop` 2 eller 3 i vifte:
 * ett på hver side, og eventuelt ett på toppen i midten.
 */
function fraVifte(f: Record<string, unknown>): Record<string, unknown> {
  const plass: Record<string, EndeId> = String(f.utlop) === '2' ? { a: 'a', b: 'e', c: 'c' } : { a: 'a', b: 'e', c: 'b', d: 'c' }
  const ut: Record<string, unknown> = {}
  // Mangler målene, brukes standardmålene på de samme plassene.
  for (const [fra, til] of Object.entries(plass)) ut[til] = f[fra] ?? STANDARD[til].d
  for (const [k, v] of Object.entries(f)) {
    const m = /^([a-d])_(.+)$/.exec(k)
    if (!m) { if (!/^(utlop|[a-d])$/.test(k)) ut[k] = v } else if (plass[m[1]]) ut[`${plass[m[1]]}_${m[2]}`] = v
  }
  if (String(f.utlop) === '2') ut.c_vinkel = ut.e_vinkel = 36
  return ut
}

/** Leser en flat config. Alt utenfor grensene faller tilbake – adressen er åpen for alle. */
export function fraFlat(raa: Record<string, unknown>): AdapterConfig {
  const s = STANDARD
  const f = raa.type === 'fordeler' && raa.utlop !== undefined ? fraVifte(raa) : raa
  // På en fordeler er utløpene som er nevnt, de som er med.
  const nevnt = ALLE.filter((id) => id !== 'a' && Number(f[id]) > 0)
  const egne = f.type === 'fordeler' && nevnt.length >= MIN_UTLOP
  const c: AdapterConfig = {
    type: valgt(f.type, ['rett', 'bend', 'fordeler', 'flens'] as const, s.type),
    vinkel: Number(f.vinkel) > 0 ? begrens(Math.round(Number(f.vinkel)), VINKEL.min, VINKEL.maks) : s.vinkel,
    passform: valgt(f.passform, ['tett', 'normal', 'los'] as const, s.passform),
    antall: begrens(Math.round(Number(f.antall)) || 1, 1, MAKS_ANTALL),
    a: s.a, b: s.b, c: s.c, d: s.d, e: s.e, f: s.f,
  }
  for (const id of ALLE) {
    const d = Number(f[id])
    const side = valgt(f[`${id}_side`], ['utenpaa', 'inni', 'gjenger'] as const, s[id].side)
    const stigning = Number(f[`${id}_stigning`])
    const vinkel = Number(f[`${id}_vinkel`] ?? RETNING.standard)
    c[id] = {
      d: Number.isFinite(d) && d > 0 ? Math.round(begrens(d, D_MIN, D_MAKS) * 10) / 10 : s[id].d,
      side,
      navn: String(f[`${id}_navn`] ?? '').replace(/\s+/g, ' ').trim().slice(0, MAKS_NAVN),
      // Et blindlokk har ikke gjenger, så det ville ikke sittet.
      lokk: side !== 'gjenger' && (f[`${id}_lokk`] === undefined ? s[id].lokk : String(f[`${id}_lokk`]) === 'true'),
      ...(id !== 'a' && { paa: egne ? nevnt.includes(id) : Boolean(s[id].paa) }),
      ...(SIDEUTLOP.includes(id) && { vinkel: Number.isFinite(vinkel) ? begrens(Math.round(vinkel), RETNING.min, RETNING.maks) : RETNING.standard }),
      ...(side === 'gjenger' && {
        stigning: stigning > 0 ? Math.round(begrens(stigning, STIGNING.min, STIGNING.maks) * 10) / 10 : STIGNING.standard,
        retning: valgt(f[`${id}_retning`], ['venstre', 'hoyre'] as const, 'venstre'),
      }),
    }
  }
  return c
}

/** Adressen som åpner nøyaktig denne adapteren. */
export function adapterLenke(f: DesignConfig): string {
  return `${SLANGEADAPTER_STI}?${new URLSearchParams(Object.entries(f).map(([k, v]) => [k, String(v)]))}`
}

// --- Varenummer ---------------------------------------------------------------------

/**
 * Varenummeret er regnet ut av selve delen, så samme type og mål alltid får
 * samme nummer – på tvers av bestillinger, og på det som ligger på lager.
 *
 *   SA-B90-U50-I35-N-SV
 *   │  │   │   │   │ └ farge: SV svart (adapter), GN grønn (lokk)
 *   │  │   │   │   └ passform: S stram, N normal, L løs
 *   │  │   └───┴ endene: U går utenpå, I går inni + målt diameter i mm
 *   │  │         V42P5.5: slangen skrus inn. Venstregjenger (H = høyre), Ø 42, 5,5 mm mellom rillene
 *   │  └ R rett · B + grader bend · P flens (plate)
 *   │    FTAC fordeler: T toppen, A–D plassene rundt siden. Tall etter A–D er retningen når den ikke er 45°
 *   └ SA slangeadapter · BL blindlokk (eget nummer, lagres for seg)
 *
 * ENDRES FORMEN etter lansering (klaring, stusslengde, vegg), øk REVISJON. Da
 * får nye deler «-V2» og kan ikke forveksles med gamle på hylla.
 */
const REVISJON = 2 as number
const REV_HALE = REVISJON > 1 ? `-V${REVISJON}` : ''
/** Revisjonen i et varenummer. Uten endelse er det den første. */
export const revisjonAv = (nr: string) => Number(/-(?:SV|GR|GN)-V(\d+)$/.exec(nr)?.[1] ?? 1)
/** Samme vare i dagens revisjon, f.eks. når en eldre ordre skal skrives ut nå. */
export function iDag(nr: string): string {
  const c = fraVarenummer(nr)
  return c ? varenummer(c) : nr.replace(/-(SV|GR|GN)(?:-V\d+)?$/, `-$1${REV_HALE}`)
}
/** Eldre passform, eller en fordeler fra før utløpene kunne plasseres (F2 og F3). */
export const erGammel = (nr: string) => revisjonAv(nr) < REVISJON || /^SA-F\d-/.test(nr)

const TYPEKODE: Record<Exclude<AdapterType, 'fordeler'>, (c: AdapterConfig) => string> = {
  rett: () => 'R',
  bend: (c) => `B${c.vinkel}`,
  flens: () => 'P',
}
const PASSKODE: Record<Passform, string> = { tett: 'S', normal: 'N', los: 'L' }

export const endekode = (e: Ende) =>
  e.side === 'gjenger' ? `${retningFor(e) === 'venstre' ? 'V' : 'H'}${e.d}P${stigningFor(e)}` : `${e.side === 'utenpaa' ? 'U' : 'I'}${e.d}`
const hale = (c: AdapterConfig, farge: string) => `${PASSKODE[c.passform]}-${farge}${REV_HALE}`
const snu = (a: string, b: string) => (parseFloat(a.slice(1)) - parseFloat(b.slice(1)) || a.localeCompare(b)) < 0

/**
 * En fordeler kan snus rundt sin egen akse og er fortsatt samme del. Av de fire måtene å
 * snu den på brukes den som fyller plassene først i alfabetet.
 */
function fordelerKoder(c: AdapterConfig): { type: string; ut: string[] } {
  const topp = c.b.paa ? [{ kode: 'T', ende: endekode(c.b) }] : []
  const snudd = [0, 1, 2, 3].map((k) => SIDEUTLOP.flatMap((_, i) => {
    const e = c[SIDEUTLOP[(i + k) % 4]]
    return e.paa ? [{ kode: `${'ABCD'[i]}${vinkelFor(e) === RETNING.standard ? '' : vinkelFor(e)}`, ende: endekode(e) }] : []
  }))
  const rang = (u: (typeof snudd)[number]) => `${u.map((x) => x.kode[0]).join('')} ${u.map((x) => x.kode + x.ende).join(' ')}`
  const ut = [...topp, ...snudd.reduce((best, u) => (rang(u) < rang(best) ? u : best))]
  return { type: `F${ut.map((u) => u.kode).join('')}`, ut: ut.map((u) => u.ende) }
}

/** Adapterens varenummer. Blindlokk, antall og kunde er ikke med. */
export function varenummer(c: AdapterConfig): string {
  if (c.type === 'fordeler') {
    const { type, ut } = fordelerKoder(c)
    return ['SA', type, endekode(c.a), ...ut, hale(c, FARGE.adapter.kode)].join('-')
  }
  const k = ender(c).map((id) => endekode(c[id]))
  // En del som er snudd eller speilvendt er samme del, og skal ha samme nummer:
  // rett og bend kan snus.
  if (k.length > 1 && snu(k[0], k[1])) k.reverse()
  return ['SA', TYPEKODE[c.type](c), ...k, hale(c, FARGE.adapter.kode)].join('-')
}

export const lokkVarenummer = (c: AdapterConfig, id: EndeId) => `BL-${endekode(c[id])}-${hale(c, FARGE.tilbehor.kode)}`

/** Lokkene i bestillingen, samlet per varenummer. */
export function lokkListe(c: AdapterConfig): Array<{ nr: string; antall: number }> {
  if (c.type !== 'fordeler') return []
  const ut = new Map<string, number>()
  for (const id of ender(c)) {
    if (id === 'a' || !c[id].lokk) continue
    const nr = lokkVarenummer(c, id)
    ut.set(nr, (ut.get(nr) ?? 0) + c.antall)
  }
  return [...ut].map(([nr, antall]) => ({ nr, antall }))
}

const finnKode = <T extends string>(koder: Record<T, string>, kode: string) =>
  (Object.keys(koder) as T[]).find((k) => koder[k] === kode)

/** Motsatt vei: bygger delen fra varenummeret, så den kan lages på nytt. Et eldre nummer gir samme mål med dagens passform. Null = ugyldig. */
export function fraVarenummer(nr: string): AdapterConfig | null {
  const m = nr.trim().toUpperCase().replace(/,/g, '.').match(/^SA-(R|P|B\d{1,2}|F[23]|F(?:[TABCD]\d{0,2})+)((?:-(?:[UI]\d+(?:\.\d)?|[VH]\d+(?:\.\d)?P\d+(?:\.\d)?)){1,6})-([SNL])-(?:SV|GR)(?:-V(\d+))?$/)
  // GR (grå) fantes bare de første dagene. Formen er den samme, så den blir nå svart.
  if (!m || Number(m[4] ?? 1) > REVISJON) return null
  const koder = m[2].slice(1).split('-')
  const type: AdapterType = m[1] === 'R' ? 'rett' : m[1] === 'P' ? 'flens' : m[1][0] === 'B' ? 'bend' : 'fordeler'
  const vifte = /^F\d/.test(m[1])
  const plasser = type === 'fordeler' && !vifte ? [...m[1].slice(1).matchAll(/([TABCD])(\d*)/g)].map((p) => ({ id: ALLE.find((id) => id !== 'a' && PLASS[id].kode === p[1])!, vinkel: p[2] })) : []
  if (new Set(plasser.map((p) => p.id)).size !== plasser.length || plasser.some((p) => Number(p.vinkel) > RETNING.maks || (p.id === 'b' && p.vinkel))) return null
  if (type === 'fordeler' && !vifte && plasser.length < MIN_UTLOP) return null
  const utlop = vifte ? Number(m[1][1]) : type === 'fordeler' ? plasser.length : type === 'flens' ? 0 : 1
  const passform = finnKode(PASSKODE, m[3])
  if (koder.length !== utlop + 1 || !passform) return null
  const flat: DesignConfig = { type, passform, antall: 1 }
  if (type === 'bend') flat.vinkel = Number(m[1].slice(1))
  if (vifte) flat.utlop = utlop
  for (const p of plasser) if (p.vinkel) flat[`${p.id}_vinkel`] = Number(p.vinkel)
  koder.forEach((k, i) => {
    const id = i && plasser.length ? plasser[i - 1].id : ALLE[i]
    flat[id] = parseFloat(k.slice(1))
    flat[`${id}_side`] = k[0] === 'U' ? 'utenpaa' : k[0] === 'I' ? 'inni' : 'gjenger'
    if (k.includes('P')) {
      flat[`${id}_stigning`] = Number(k.split('P')[1])
      flat[`${id}_retning`] = k[0] === 'V' ? 'venstre' : 'hoyre'
    }
    flat[`${id}_lokk`] = false
  })
  const c = fraFlat(flat)
  // Mål utenfor grensene ville blitt rettet i stillhet og gitt feil del.
  if (type === 'fordeler') return ender(c).map((id) => endekode(c[id])).sort().join() === [...koder].sort().join() ? c : null
  return TYPEKODE[type](c) === m[1] && ender(c).every((id, i) => endekode(c[id]) === koder[i]) ? c : null
}

// --- Tekst ---------------------------------------------------------------------------

export const mm = (n: number) => `${n.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mm`

/** To like ender: en skjøt mellom to slanger eller rør, med en kant de stopper mot. */
export const erSkjot = (c: AdapterConfig) => c.type === 'rett' && c.a.d === c.b.d && c.a.side === c.b.side && (c.a.side !== 'gjenger' || endekode(c.a) === endekode(c.b))

export function typeNavn(c: AdapterConfig): string {
  if (erSkjot(c)) return 'Skjøtestykke'
  if (c.type === 'flens') return 'Flens med skruplate'
  if (c.type === 'rett') return 'Rett adapter'
  if (c.type === 'bend') return `Bend ${c.vinkel}°`
  return `Fordeler med ${ender(c).length - 1} utløp`
}

export const endeTekst = (e: Ende) =>
  e.side === 'gjenger' ? `slangen skrus inn, Ø ${mm(e.d)} utenpå rillene, ${mm(stigningFor(e))} mellom rillene, stiger mot ${retningFor(e) === 'venstre' ? 'venstre' : 'høyre'}`
  : e.side === 'utenpaa' ? `går utenpå Ø ${mm(e.d)} (utvendig mål)` : `går inni Ø ${mm(e.d)} (innvendig mål)`

export const retningTekst = (v: number) => (v === 0 ? 'rettet fremover' : v === 90 ? 'rett ut til siden' : `skrått ut, ${v}°`)

/** Alle valgene, én per linje – følger med forespørselen. */
export function spesifikasjon(c: AdapterConfig): string {
  return [
    `Varenr.: ${varenummer(c)}`,
    ...lokkListe(c).map((l) => `Blindlokk: ${l.nr} × ${l.antall}`),
    `Type: ${typeNavn(c)}`,
    ...ender(c).map((id) => `${endeNavn(c, id)}: ${c[id].navn ? `${c[id].navn}, ` : ''}${endeTekst(c[id])}${c.type === 'fordeler' && SIDEUTLOP.includes(id) ? `, ${retningTekst(vinkelFor(c[id]))}` : ''}${c.type === 'fordeler' && id !== 'a' && c[id].lokk ? ' + blindlokk' : ''}`),
    `Passform: ${PASSFORM[c.passform].navn}`,
    `Materiale: PETG, ${FARGE.adapter.navn}${lokkListe(c).length ? ` (blindlokk i ${FARGE.tilbehor.navn.replace('grønn', 'grønt')})` : ''}`,
    `Antall: ${c.antall}`,
  ].join('\n')
}
