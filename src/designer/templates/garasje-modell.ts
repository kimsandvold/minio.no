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
  return `Fløy ${nr} – ${hva}`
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
export const floyNavn = (f: FloySpec, nr: number) => f.navn?.trim() || `${FLOY_BRUK_NAVN[f.bruk]} ${nr}`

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
const erVegg = (v: unknown): v is VeggId => v === 'front' || v === 'bak' || v === 'venstre' || v === 'hoyre'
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

/**
 * Grunnformen en fløyliste tilsvarer. Brukes til å holde formknappene ærlige
 * når kunden har endret fløyene selv.
 */
export function formFraFloyer(liste: FloySpec[]): Form {
  const sider = new Set(liste.map((f) => f.side))
  if (!liste.length) return 'rektangel'
  if (liste.length === 1) return 'l'
  if (liste.length === 2 && sider.has('venstre') && sider.has('hoyre')) {
    // To like lange fløyer rett overfor hverandre leser som U; ellers T.
    return liste[0].lengde === liste[1].lengde && liste[0].lengde > 0 && liste.every((f) => f.forskyvning === liste[0].forskyvning) && liste[0].lengde >= 3000 ? 'u' : 't'
  }
  return 't'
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
