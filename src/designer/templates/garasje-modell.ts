/**
 * Brukerkomponert garasjemodell – elementene kunden selv legger til.
 *
 * Designverktøyet skal ikke bare tilby noen ferdige varianter: kunden skal
 * kunne sette sammen sin egen garasje (åpninger der de vil, loft over,
 * tilbygg på siden, terrasse). Slike lister passer ikke i en flat
 * `DesignConfig`, som bare holder tall/tekst/boolsk.
 *
 * Løsningen er å lagre listene som JSON-tekst i ett config-felt hver, og
 * pakke dem ut gjennom typede lesere her. Da virker angre/gjenta, lagring i
 * Firestore, delings-URL og ferdige design (presets) nøyaktig som før – en
 * preset er fortsatt bare et config-objekt – uten å endre `DesignConfig` for
 * de andre 20 produktene.
 *
 * Enheter: mm (som resten av garasjemodellen). Posisjoner langs en vegg måles
 * fra veggens midtpunkt, så en åpning blir stående midt på veggen når garasjen
 * endrer bredde.
 */

import type { DesignConfig } from '../types'

// ── Vegger ─────────────────────────────────────────────────────────

/**
 * Vegg-id. Hovedvolumet har de fire faste veggene; hver fløy legger til sine
 * egne med prefiks (`t1-ute`, `t1-v`, `t1-h`), så en åpning kan plasseres på
 * en fløyvegg på nøyaktig samme måte som på hovedbygget.
 */
export type VeggId = string

export type HovedVegg = 'front' | 'bak' | 'venstre' | 'hoyre'

export const VEGG_NAVN: Record<string, string> = {
  front: 'Framvegg (port)',
  bak: 'Bakvegg',
  venstre: 'Venstre vegg',
  hoyre: 'Høyre vegg',
}

/** Lesbart navn på en vegg – også fløyveggene, som ikke står i tabellen. */
export function veggNavn(id: VeggId, floyer: FloySpec[] = []): string {
  const fast = VEGG_NAVN[id]
  if (fast) return fast
  const [fid, del] = id.split('-')
  const f = floyer.find((x) => x.id === fid)
  const nr = f ? floyer.indexOf(f) + 1 : 1
  const hva = del === 'ute' ? 'ytre vegg' : del === 'v' ? 'venstre vegg' : 'høyre vegg'
  return `${f?.integrert ? 'Del' : 'Tilbygg'} ${nr} – ${hva}`
}

/** Veggene en fløy bidrar med. */
export const floyVegger = (f: FloySpec): VeggId[] => [`${f.id}-ute`, `${f.id}-v`, `${f.id}-h`]

// ── Åpninger ───────────────────────────────────────────────────────

/**
 * Åpningstype. Styrer innramming (brystning og underliggende krybbestendere),
 * hva som tegnes i åpningen og hvilken vare som havner i materiallista.
 */
export type ApningType = 'port' | 'dor' | 'vindu'

export interface ApningSpec {
  /** Stabil id – brukes til å velge/flytte åpningen i editoren. */
  id: string
  vegg: VeggId
  /**
   * Senter langs veggen, mm fra veggens midtpunkt. Positiv retning følger
   * veggens s-akse (x for front/bak, z for sidene), slik at åpningen holder
   * seg relativt plassert når garasjen endrer størrelse.
   */
  senter: number
  /** Byggåpning (lysåpning) i mm. */
  bredde: number
  hoyde: number
  /** Underkant over ferdig gulv i mm. 0 for port og dør. */
  brystning: number
  type: ApningType
  /** Etasje åpningen hører til: 0 = garasjeplan, 1 = loft/2. etasje. */
  etasje: number
}

/** Standard byggåpninger (mm) – vanlige norske bestillingsmål. */
export const PORT_BREDDER = [3000, 2700, 2500, 2400] as const
export const DOR_BREDDE = 900
export const DOR_HOYDE = 2000
export const VINDU_BREDDE = 1200
export const VINDU_HOYDE = 1200
/** Vanlig brystningshøyde for vindu i oppholdsrom. */
export const VINDU_BRYSTNING = 900

/** Minste avstand fra åpningskant til veggens hjørne (plass til hjørnestender + innramming). */
export const HJORNE_MARG = 450

// ── Loft / overetasje ──────────────────────────────────────────────

/**
 * Hva rommet over garasjen brukes til. Styrer etasjeskillets nyttelast,
 * isolasjon og dampsperre, takkonstruksjon og byggesaksvurdering.
 *
 *  - `ingen`      – åpent opp i takstolene, som en vanlig garasje.
 *  - `hems`       – uisolert lagerloft; bærende etasjeskille, ingen bokrav.
 *  - `rom`        – isolert og oppvarmet rom (hobby/kontor), ikke egen boenhet.
 *  - `leilighet`  – selvstendig boenhet; utløser full søknad med ansvarlig søker.
 */
export type LoftBruk = 'ingen' | 'hems' | 'rom' | 'leilighet'

export const LOFT_NAVN: Record<LoftBruk, string> = {
  ingen: 'Ingen – åpent til taket',
  hems: 'Hems – uisolert lager',
  rom: 'Rom – isolert og oppvarmet',
  leilighet: 'Leilighet – egen boenhet',
}

/** Nyttelast på etasjeskillet (kN/m²) etter bruk – NS-EN 1991-1-1 NA tabell 6.2. */
export const LOFT_NYTTELAST: Record<Exclude<LoftBruk, 'ingen'>, number> = {
  hems: 2.0, // kategori B/lager, lett lagring
  rom: 2.0, // kategori A, boligrom
  leilighet: 2.0, // kategori A, boligrom
}

/** Er loftet isolert og oppvarmet? */
export const erVarmt = (bruk: LoftBruk) => bruk === 'rom' || bruk === 'leilighet'

/** TEK17 minste innvendige takhøyde i oppholdsrom (mm). */
export const TAKHOYDE_MIN = 2200

export type TrappType = 'ingen' | 'inne' | 'ute'

// ── Grunnform ──────────────────────────────────────────────────────

/**
 * Grunnformen kunden starter fra. Knappene er snarveier som setter opp
 * fløylista – etterpå står kunden fritt til å endre, legge til eller fjerne
 * fløyer, så «annet» er ikke et eget valg, men det du får når du redigerer.
 */
export type Form = 'rektangel' | 'l' | 't' | 'u'

export const FORM_NAVN: Record<Form, string> = {
  rektangel: 'Rektangel',
  l: 'L-form',
  t: 'T-form',
  u: 'U-form',
}

// ── Fløy (tilbygg på siden) ────────────────────────────────────────

/**
 * Hva fløyen brukes til. `carport` står åpen (stolper i stedet for vegger);
 * resten er lukket, og `rom`/`skibod` er isolert.
 */
export type FloyBruk = 'bod' | 'carport' | 'rom' | 'skibod'

export const FLOY_BRUK_NAVN: Record<FloyBruk, string> = {
  bod: 'Bod',
  carport: 'Carport',
  rom: 'Rom',
  skibod: 'Skibod',
}

/** Standardnavn på en fløy, brukt i panel, materialliste og tegninger. */
export const FLOY_BRUK_LANG: Record<FloyBruk, string> = {
  bod: 'Bod – lukket, uisolert',
  carport: 'Carport – åpen, stolper i stedet for vegger',
  rom: 'Rom – lukket og isolert',
  skibod: 'Skibod – lukket og isolert, egen dør',
}

export const erIsolert = (b: FloyBruk) => b === 'rom' || b === 'skibod'

/**
 * Taket på fløyen. Saltak er bevisst utelatt: en gavl som dør inn i
 * hovedtaket krever kilrenne, og et verktøy som tegner den feil er verre enn
 * ett som ikke tilbyr den.
 */
export type FloyTak = 'pult' | 'flatt'

export const FLOY_TAK_NAVN: Record<FloyTak, string> = {
  pult: 'Pulttak',
  flatt: 'Flatt (funkis)',
}

export interface FloySpec {
  id: string
  /**
   * Del av selve bygget (L-, T- og U-form): felles plate, gjennomgående
   * yttervegger, samme flate tak og åpent inn til resten. Uten flagget er
   * fløyen et tilbygg – et eget volum som står inntil et ferdig bygg.
   */
  integrert?: boolean
  /** Hvilken hovedvegg fløyen står inntil. */
  side: HovedVegg
  /** Utstikk fra hovedveggens ytterliv (mm). */
  utstikk: number
  /** Lengde langs hovedveggen (mm). */
  lengde: number
  /** Forskyvning av senter langs hovedveggen (mm fra midten). */
  forskyvning: number
  /** Vegghøyde ved ytterkant (mm) – pulttaket faller ut fra hovedveggen. */
  hoyde: number
  /**
   * Der fløyens tak møter hovedveggen, mm over platen. 0 = helt opp under
   * hovedbyggets toppsvill (standard). Lavere verdi løsner fløyen fra
   * hovedtaket, så den leser som et eget volum i stedet for å henge i raftet.
   */
  festehoyde: number
  bruk: FloyBruk
  tak: FloyTak
  /**
   * Fløyens egne egenskaper. Alle er valgfrie: utelatt betyr «som
   * hovedbygget». Det er dette som gjør at L-en kan ha funkistak og annen
   * kledning enn garasjen, uten at man må sette alt på nytt for hver fløy.
   */
  takvinkel?: number
  taktekke?: string
  kledningsbord?: string
  treslag?: string
  farge?: string
  /** Eget navn, f.eks. «Skibod». Utelatt = navn etter bruken. */
  navn?: string
  /** Takterrasse med rekkverk på fløyens tak. */
  terrasse: boolean
}

/**
 * Minste anlegg en fløy må ha mot veggen den henger i (mm). En fløy kan godt
 * stikke forbi hovedbygget – det er vanlig – men den må fortsatt møte veggen
 * over nok lengde til at opplegsbjelken har noe å boltes i.
 */
export const MIN_ANLEGG = 600

/**
 * Hvor langt fløyens senter kan flyttes langs veggen (mm fra midten), gitt at
 * den beholder `MIN_ANLEGG` mot bygget. Delt av planeditoren og byggeren, så
 * de ikke kan komme i utakt.
 */
export const maksForskyvning = (lengde: number, vegglengde: number) =>
  Math.max(0, (vegglengde + lengde) / 2 - MIN_ANLEGG)

/** Hvor mye fløyen stikker forbi hver ende av veggen (mm). */
export function floyUtheng(lengde: number, forskyvning: number, vegglengde: number) {
  const senter = Math.max(-maksForskyvning(lengde, vegglengde), Math.min(maksForskyvning(lengde, vegglengde), forskyvning))
  return {
    senter,
    for: Math.max(0, senter + lengde / 2 - vegglengde / 2),
    bak: Math.max(0, -vegglengde / 2 - (senter - lengde / 2)),
  }
}

/** Fløyens navn slik det vises – eget navn, ellers bruken. */
export const floyNavn = (f: FloySpec, nr: number) => f.navn?.trim() || (f.integrert ? `Del ${nr}` : `${FLOY_BRUK_NAVN[f.bruk]} ${nr}`)

/** Rektangel i plan (mm), ytterliv. */
export interface PlanRekt { x0: number; x1: number; z0: number; z1: number }

const langsZ = (side: HovedVegg) => side === 'venstre' || side === 'hoyre'

/** Lengden på veggen fløyen henger på. */
export const festeLengde = (side: HovedVegg, B: number, D: number) => (langsZ(side) ? D : B)

/**
 * Hvor langt senteret kan flyttes. En bygningsdel holder seg innenfor veggen
 * den vokser ut av; et tilbygg kan stikke forbi hjørnet.
 */
export const floyGrense = (f: Pick<FloySpec, 'integrert' | 'lengde'>, vegglengde: number) =>
  f.integrert ? Math.max(0, (vegglengde - f.lengde) / 2) : maksForskyvning(f.lengde, vegglengde)

/** Fløyens fotavtrykk. Én kilde for planeditoren, håndtakene og byggeren. */
export function floyRekt(f: FloySpec, B: number, D: number): PlanRekt {
  const grense = floyGrense(f, festeLengde(f.side, B, D))
  const senter = Math.max(-grense, Math.min(grense, f.forskyvning))
  const a = senter - f.lengde / 2
  const b = senter + f.lengde / 2
  if (f.side === 'venstre') return { x0: -B / 2 - f.utstikk, x1: -B / 2, z0: a, z1: b }
  if (f.side === 'hoyre') return { x0: B / 2, x1: B / 2 + f.utstikk, z0: a, z1: b }
  if (f.side === 'bak') return { x0: a, x1: b, z0: -D / 2 - f.utstikk, z1: -D / 2 }
  return { x0: a, x1: b, z0: D / 2, z1: D / 2 + f.utstikk }
}

/** Deler to rektangler gulvflate? Kant mot kant er lov. */
export const rektOverlapper = (a: PlanRekt, b: PlanRekt) => a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.z0 < b.z1 - 1 && b.z0 < a.z1 - 1

/** Antall par i lista som står oppå hverandre. */
export function antallOverlapp(liste: FloySpec[], B: number, D: number): number {
  const r = liste.map((f) => floyRekt(f, B, D))
  let n = 0
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (rektOverlapper(r[i], r[j])) n++
  return n
}

/**
 * Er endringen lov? To rom kan ikke dele gulvflate. Et design som allerede
 * overlapper (lagret før regelen fantes) kan endres så lenge det ikke blir verre.
 */
export const floyEndringOk = (fra: FloySpec[], til: FloySpec[], B: number, D: number) =>
  antallOverlapp(til, B, D) <= antallOverlapp(fra, B, D)

/**
 * Kan en fløy på denne siden være del av bygget? Det flate taket faller én
 * vei, så bygningsdelene må ligge på samme akse.
 */
export const kanIntegreres = (side: HovedVegg, andre: FloySpec[]) =>
  andre.every((f) => !f.integrert || langsZ(f.side) === langsZ(side))

/**
 * Fløyens verdi for en egenskap, med hovedbygget som standard.
 * Én linje i stedet for `f.x ?? c.x` spredt ut over byggeren.
 */
export function floyVerdi<T>(egen: T | undefined, fraBygget: T): T {
  return egen === undefined || egen === null || (egen as unknown) === '' ? fraBygget : egen
}

// ── Arkitektur ─────────────────────────────────────────────────────

/**
 * Arkitektonisk uttrykk. Mer enn pynt: funkis gir flatt tak med parapet og
 * uten takutstikk, som endrer både takkonstruksjon og beslag.
 */
export type Stil = 'tradisjonell' | 'funkis' | 'moderne'

export const STIL_NAVN: Record<Stil, string> = {
  tradisjonell: 'Tradisjonell',
  funkis: 'Funkis',
  moderne: 'Moderne',
}

/** Kledningsretning – funkis bruker typisk liggende kledning. */
export type KledningRetning = 'staaende' | 'liggende'

// ── Config-felter ──────────────────────────────────────────────────

/** Config-nøklene de brukerkomponerte listene lagres under. */
export const FELT = {
  apninger: 'apninger',
  floyer: 'floyer',
} as const

/**
 * Les en JSON-liste fra et config-felt. Ugyldig/manglende verdi gir `null`, så
 * kalleren kan falle tilbake på en avledet standard (viktig for design som ble
 * lagret før feltet fantes).
 */
function lesListe<T>(c: DesignConfig, felt: string): T[] | null {
  const rå = c[felt]
  if (typeof rå !== 'string' || !rå.trim()) return null
  try {
    const v: unknown = JSON.parse(rå)
    return Array.isArray(v) ? (v as T[]) : null
  } catch {
    return null
  }
}

/** Skriv en liste tilbake til config-feltet. */
export function skrivListe(felt: string, liste: unknown[]): Record<string, string> {
  return { [felt]: JSON.stringify(liste) }
}

/** Ny, unik id for et element kunden legger til. */
export function nyId(prefiks: string, finnes: Array<{ id: string }>): string {
  let i = finnes.length + 1
  const brukt = new Set(finnes.map((e) => e.id))
  let id = `${prefiks}${i}`
  while (brukt.has(id)) id = `${prefiks}${++i}`
  return id
}

// ── Åpninger: lesing med bakoverkompatibel standard ─────────────────

const tall = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const erVegg = (v: unknown): v is VeggId => typeof v === 'string' && /^(front|bak|venstre|hoyre|f\d+-(ute|v|h))$/.test(v)
const erType = (v: unknown): v is ApningType => v === 'port' || v === 'dor' || v === 'vindu'

/** Rydd én rå åpning fra JSON til en gyldig spec. */
function reparerApning(rå: unknown, i: number): ApningSpec | null {
  if (!rå || typeof rå !== 'object') return null
  const o = rå as Record<string, unknown>
  const type = erType(o.type) ? o.type : 'vindu'
  return {
    id: typeof o.id === 'string' && o.id ? o.id : `a${i + 1}`,
    vegg: erVegg(o.vegg) ? o.vegg : 'front',
    senter: Math.round(tall(o.senter, 0)),
    bredde: Math.max(300, Math.round(tall(o.bredde, type === 'port' ? 2400 : type === 'dor' ? DOR_BREDDE : VINDU_BREDDE))),
    hoyde: Math.max(300, Math.round(tall(o.hoyde, type === 'port' ? 2100 : type === 'dor' ? DOR_HOYDE : VINDU_HOYDE))),
    brystning: type === 'vindu' ? Math.max(0, Math.round(tall(o.brystning, VINDU_BRYSTNING))) : 0,
    type,
    etasje: tall(o.etasje, 0) >= 1 ? 1 : 0,
  }
}

/**
 * Portene en garasje får som standard når kunden ikke har komponert noe selv.
 * Speiler den gamle oppførselen (`garasjetype` enkel/dobbel), slik at design
 * lagret før åpningseditoren fantes ser helt like ut.
 *
 * `bredde`/`portHoyde` i mm; portbredden velges av kalleren, som kjenner
 * veggens faktiske plass.
 */
export function standardPorter(antall: number, portBredde: number, portHoyde: number, B: number): ApningSpec[] {
  const ut: ApningSpec[] = []
  const bay = B / antall
  for (let j = 0; j < antall; j++) {
    ut.push({
      id: `port${j + 1}`,
      vegg: 'front',
      senter: Math.round(-B / 2 + (j + 0.5) * bay),
      bredde: portBredde,
      hoyde: portHoyde,
      brystning: 0,
      type: 'port',
      etasje: 0,
    })
  }
  return ut
}

/**
 * Åpningene kunden har komponert, eller `null` hvis hen ikke har rørt dem –
 * da avleder modellen standardportene fra `garasjetype` som før.
 */
export function lesApninger(c: DesignConfig): ApningSpec[] | null {
  const rå = lesListe<unknown>(c, FELT.apninger)
  if (!rå) return null
  const ut = rå.map(reparerApning).filter((a): a is ApningSpec => a !== null)
  return ut
}

const erHovedVegg = (v: unknown): v is HovedVegg => v === 'front' || v === 'bak' || v === 'venstre' || v === 'hoyre'

/**
 * Fløyene kunden har lagt til, eller `null` hvis hen ikke har rørt dem – da
 * avleder modellen fløyene av grunnformen (`form`). En tom liste betyr at
 * kunden bevisst har fjernet alle, og skal ikke gi formens fløyer tilbake.
 */
export function lesFloyer(c: DesignConfig): FloySpec[] | null {
  const rå = lesListe<unknown>(c, FELT.floyer)
  if (!rå) return null
  const ut: FloySpec[] = []
  rå.forEach((r, i) => {
    if (!r || typeof r !== 'object') return
    const o = r as Record<string, unknown>
    ut.push({
      id: typeof o.id === 'string' && o.id ? o.id : `f${i + 1}`,
      integrert: o.integrert === true || undefined,
      side: erHovedVegg(o.side) ? o.side : 'venstre',
      utstikk: Math.max(1200, Math.round(tall(o.utstikk, 2400))),
      lengde: Math.max(1200, Math.round(tall(o.lengde, 3000))),
      forskyvning: Math.round(tall(o.forskyvning, 0)),
      hoyde: Math.max(1900, Math.round(tall(o.hoyde, 2200))),
      festehoyde: Math.max(0, Math.round(tall(o.festehoyde, 0))),
      bruk: o.bruk === 'carport' || o.bruk === 'rom' || o.bruk === 'skibod' ? o.bruk : 'bod',
      tak: o.tak === 'flatt' ? 'flatt' : 'pult',
      takvinkel: typeof o.takvinkel === 'number' ? o.takvinkel : undefined,
      taktekke: typeof o.taktekke === 'string' && o.taktekke ? o.taktekke : undefined,
      kledningsbord: typeof o.kledningsbord === 'string' && o.kledningsbord ? o.kledningsbord : undefined,
      treslag: typeof o.treslag === 'string' && o.treslag ? o.treslag : undefined,
      farge: typeof o.farge === 'string' && o.farge ? o.farge : undefined,
      navn: typeof o.navn === 'string' && o.navn ? o.navn : undefined,
      terrasse: o.terrasse === true,
    })
  })
  return ut
}

/**
 * Fløylista en grunnform setter opp. Brukes av formknappene som et
 * utgangspunkt kunden kan endre fritt etterpå.
 *
 * `B`/`D` er hovedbyggets mål i mm, så fløyene får fornuftige proporsjoner
 * uansett hvor stor garasjen er.
 */
export function formFloyer(form: Form, B: number, D: number): FloySpec[] {
  const base = (id: string, side: HovedVegg, lengde: number): FloySpec => ({
    id,
    side,
    utstikk: Math.round(Math.min(3000, Math.max(1800, B * 0.6))),
    lengde: Math.round(lengde),
    forskyvning: 0,
    hoyde: 2200,
    festehoyde: 0,
    bruk: 'bod',
    tak: 'pult',
    terrasse: false,
  })
  if (form === 'l') return [base('f1', 'venstre', D * 0.55)]
  if (form === 't') return [base('f1', 'venstre', D * 0.45), base('f2', 'hoyre', D * 0.45)]
  if (form === 'u') return [
    { ...base('f1', 'venstre', D * 0.75), forskyvning: Math.round(-D * 0.1) },
    { ...base('f2', 'hoyre', D * 0.75), forskyvning: Math.round(-D * 0.1) },
  ]
  return []
}

/** Ny bygningsdel med fornuftige standardverdier. */
export const nyDel = (id: string, side: HovedVegg, utstikk: number, lengde: number, forskyvning: number): FloySpec => ({
  id, integrert: true, side, utstikk: Math.round(utstikk), lengde: Math.round(lengde), forskyvning: Math.round(forskyvning),
  hoyde: 2200, festehoyde: 0, bruk: 'rom', tak: 'flatt', terrasse: false,
})

/**
 * L, T og U som ÉTT bygg. L har delen i flukt med bakveggen, T har den midt på
 * siden, og U har to bein med et åpent tun mellom.
 */
export function formDeler(form: Form, B: number, D: number): FloySpec[] {
  // Takbjelkene spenner den korte veien, så delene vokser ut fra langsiden.
  const side: HovedVegg = B > D ? 'bak' : 'venstre'
  const L = Math.max(B, D)
  const ut = Math.min(3000, Math.max(2400, Math.min(B, D) * 0.7))
  if (form === 'l') { const l = L * 0.5; return [nyDel('f1', side, ut, l, -(L - l) / 2)] }
  if (form === 't') return [nyDel('f1', side, ut, L * 0.45, 0)]
  if (form === 'u') {
    const l = Math.max(1800, L * 0.3)
    return [nyDel('f1', side, ut, l, -(L - l) / 2), nyDel('f2', side, ut, l, (L - l) / 2)]
  }
  return []
}

/** Takene et bygg med flere deler (L/T/U) kan ha. */
export const delTak = (c: DesignConfig): 'saltak' | 'flatt' => (c.taktype === 'flatt' || c.taktype === 'pulttak' ? 'flatt' : 'saltak')

/** Bytt til et tak som finnes for L/T/U hvis det valgte ikke gjør det. */
export const takForDeler = (c: DesignConfig): Partial<DesignConfig> =>
  c.taktype === 'saltak' || c.taktype === 'flatt'
    ? {}
    : delTak(c) === 'flatt'
      ? { taktype: 'flatt', takvinkel: 2, takutstikk: 0, taktekke: 'takpapp' }
      : { taktype: 'saltak' }

/**
 * Hvor lang en del kan være langs veggen den vokser ut av. Med saltak må mønet
 * på delen møte hovedtaket under mønet der, så den kan ikke være bredere enn
 * hovedbygget.
 */
export const maksDelLengde = (c: DesignConfig, side: HovedVegg, B: number, D: number) =>
  Math.min(festeLengde(side, B, D), delTak(c) === 'saltak' ? (langsZ(side) ? B : D) : Infinity)

/** Har designet bygningsdeler (L/T/U)? */
export const harDeler = (c: DesignConfig) =>
  gjeldendeFloyer(c, Math.max(2400, Number(c.bredde ?? 360) * 10), Math.max(3000, Number(c.dybde ?? 600) * 10)).some((f) => f.integrert)

/**
 * Fløyene som faktisk gjelder for et design – det eneste stedet som avgjør det.
 * `bygg: 'ett'` settes av formknappene; design lagret før det fantes beholder
 * de gamle fløyene sine uendret.
 */
export function gjeldendeFloyer(c: DesignConfig, B: number, D: number): FloySpec[] {
  const liste = lesFloyer(c) ?? (c.bygg === 'ett' ? formDeler(lesForm(c), B, D) : formFloyer(lesForm(c), B, D))
  const forste = liste.find((f) => f.integrert)
  return liste.map((f) => {
    if (!f.integrert || !forste) return f
    if (langsZ(f.side) !== langsZ(forste.side)) return { ...f, integrert: undefined }
    const L = festeLengde(f.side, B, D)
    const lengde = Math.min(f.lengde, maksDelLengde(c, f.side, B, D))
    const g = (L - lengde) / 2
    // Kortes delen inn, blir den stående i flukt med hjørnet den sto i.
    const g0 = Math.max(0, (L - f.lengde) / 2)
    const iFlukt = g0 > 0 && Math.abs(f.forskyvning) >= g0 - 1
    return { ...f, lengde, forskyvning: iFlukt ? Math.sign(f.forskyvning) * g : Math.max(-g, Math.min(g, f.forskyvning)) }
  })
}

/** Grunnformen bygget har. Tilbygg endrer ikke formen – bare bygningsdeler gjør det. */
export function formFraFloyer(liste: FloySpec[], B: number, D: number): Form {
  const deler = liste.filter((f) => f.integrert)
  if (!deler.length) return 'rektangel'
  if (deler.length === 1) {
    const f = deler[0]
    return Math.abs(Math.abs(f.forskyvning) - (festeLengde(f.side, B, D) - f.lengde) / 2) < 60 ? 'l' : 't'
  }
  return deler.length === 2 && deler[0].side === deler[1].side ? 'u' : 't'
}

/** Grunnformen som er valgt. */
export function lesForm(c: DesignConfig): Form {
  const v = c.form
  return v === 'l' || v === 't' || v === 'u' ? v : 'rektangel'
}

/** Les loftbruk fra config. */
export function lesLoft(c: DesignConfig): LoftBruk {
  const v = c.loft
  return v === 'hems' || v === 'rom' || v === 'leilighet' ? v : 'ingen'
}

/** Les arkitekturstil fra config. */
export function lesStil(c: DesignConfig): Stil {
  const v = c.stil
  return v === 'funkis' || v === 'moderne' ? v : 'tradisjonell'
}
