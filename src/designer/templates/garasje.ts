import * as THREE from 'three'
import type { Bom, BuildOptions, DesignConfig, Form2D, Handtak, Hotspot, Maal2D, ProductTemplate, Riss2D, Tegning2D } from '../types'
import type { Beregningsgrunnlag, BomLinePlan, KapplisteDelPlan, MonteringSteg } from '../plan-typer'
import { TRESLAG, resolveColor, treslagValg, fargeValg } from '../materials'
import { PRISER, prisFor } from '../priser'
import { frostForConfig, grunnForConfig, snolastForConfig } from '../byggested'
import type { SnolastPaMark } from '../snolast-data'
import { DOBLE_C24, LIMTRE_GL30C, STENDERE, dimensjonerDrager, dimensjonerSperre, dimensjonerStender, kontrollerSoyle, linjelaster, taklaster, tverrsnitt, velgBjelke } from '../dimensjonering'
import type { Dimensjonering, Medlemskontroll, Tverrsnitt } from '../dimensjonering'
import { TAKTEKKE, VB0_STANDARD, fmt, mu1, snolastTak, taktekkeFra, vindlast } from '../laster'
import type { Taktekke } from '../laster'
import { fmtGrader, rundOppKapp, sperreGeometri, valmGeometri } from '../geometri'
import type { SperreGeometri, ValmGeometri } from '../geometri'
import { frostdybde, saalebredde } from '../fundament'
import { tilByggeregler, vurderByggesak } from '../byggesak'
import type { ByggesakResultat } from '../byggesak'
import { lagBeregningsrapport, tilPlanVedlegg } from '../beregningsgrunnlag'
import { dimensjonerTakstol } from './felles-fagverk'
import type { TakstolResultat } from './felles-fagverk'
import { AX, boks, byggGruppe, halvplanLinje, iXY, iZY, kappLengde, kappVinkler, klippAlle, lagKappliste, omslutt, polyAreal, rad, rekt, roterY, stavPoly, tilFormer, treInnkjop } from './felles-3d'
import type { Halvplan, KappInfo, P2, Prisme, V3 } from './felles-3d'
import { DOR_BREDDE, DOR_HOYDE, FELT, HJORNE_MARG, PORT_BREDDER, VINDU_BREDDE, VINDU_BRYSTNING, VINDU_HOYDE, antallOverlapp, floyRekt, delTak, gjeldendeFloyer, harDeler, lesApninger, maksDelLengde, skrivListe, standardPorter, takForDeler, veggNavn } from './garasje-modell'
import type { ApningSpec, ApningType, FloySpec, HovedVegg, VeggId } from './garasje-modell'
import { byggFloy } from './garasje-floy'
import type { FloyResultat } from './garasje-floy'

/**
 * Garasje – byggeplan etter norsk praksis (SINTEF Byggforsk 523.xxx/525.xxx,
 * NS-EN 1990/1991/1995 + NA). Uisolert garasje på støpt plate.
 *
 *  - Plate på mark (120 mm «solid» / 100 mm minimum, armert) med kantforsterkning og markisolasjon/
 *    frostsikring. Impregnert bunnsvill på svillmembran, forankret med
 *    betongskruer.
 *  - Stenderverk c/c ≤ 600 (dimensjon beregnet for aksiallast + vind), dobbel
 *    toppsvill i forband, losholter c/c 600 for stående kledning, vindkryss.
 *  - Portåpning(er) med portbjelke dimensjonert for spennet, oppleggsstendere
 *    + hele stendere i hver side og krybbestendere over.
 *  - Tak: saltak = W/Fink-takstoler, pulttak = pulttakstoler (fagverk),
 *    valmtak = takstoler i mønepartiet + bæretakstol, gratsperrer,
 *    kongesperre og skiftesperrer (valmGeometri). Takstoler står rett over
 *    stendere.
 *
 * ÉN modell (`modell(c)`) gir 3D, kappliste, materialliste, tegninger og
 * beregninger. Koordinater: x = bredde, z = dybde (port i front, +z), y opp, mm.
 */

export interface GarasjeConfig {
  bredde: number // cm (x) – utvendig stenderverk
  dybde: number // cm (z)
  hoyde: number // cm – vegghøyde fra plate til overkant toppsvill
  garasjetype: string // 'enkel' | 'dobbel'
  porthoyde: number // cm – lysåpning (bestillingsmål port)
  kledningsbord: string // '19x148' | '19x98' | 'lekt'
  taktype: string // 'pulttak' | 'valmtak' | 'saltak'
  takvinkel: number
  takutstikk: number // cm
  takretning: string // pulttak: fallretning
  moneretning: string // saltak
  taktekke: string // 'takpapp' | 'shingel' | 'stålplater'
  takpapp: boolean // utgått (erstattet av taktekke)
  utforelse: string // 'solid' (standard) | 'minimum' – se SOLID
  /**
   * Åpningene kunden selv har plassert, som JSON (`ApningSpec[]`). Tom tekst =
   * ikke rørt, og modellen avleder standardportene fra `garasjetype` som før.
   */
  apninger: string
  /** Fløyene kunden har lagt til, som JSON (`FloySpec[]`). Tom = rent rektangel. */
  floyer: string
  /** 'ett' = L/T/U er ett bygg. Tomt = design fra før det fantes (fløyer som tilbygg). */
  bygg: string
  /** Grunnform: 'rektangel' | 'l' | 't' | 'u' – snarvei som setter opp fløyene. */
  form: string
  /**
   * Veggen som står inntil boligen ('' = frittstående). Da får veggen ingen
   * kledning, huset tegnes som kontekst, og tiltaket vurderes som tilbygg
   * etter SAK10 i stedet for frittliggende bygning.
   */
  inntilHus: string
  treslag: string
  farge: string
  [key: string]: DesignConfig[string]
}

// ── Konstanter (mm) ────────────────────────────────────────────────
const SLAB = 100 // plateoverkant over terreng
const T = 48
const PLY = 18
const LEKT = 48 // taklekt 48×48 for stål
const VS_T = 22
const VS_H = 148
const STOKK = 5400
/**
 * «Solid» (standard): minimumsdimensjoner etter vanlig norsk byggeskikk for en
 * frittstående, uisolert garasje – samme filosofi som carporten. Eurokode 5-
 * beregningen går opp herfra der snø/vind/spenn krever det. «Beregnet minimum»
 * gir slankeste dimensjoner som holder etter NS-EN 1995.
 *  - Plate 120 mm armert (K131) i stedet for 100 mm – tåler punktlast fra bil/jekk.
 *  - Portbjelke i limtre GL30c, minst 90 × 225, på dobbel oppleggsstender.
 *  - Stendere 48 × 148 når vegghøyden er over 2,7 m.
 *  - Takstolgurter etter spenn: ≤ 4,5 m 48×148, ≤ 5,5 m 48×198, lengre 48×223.
 */
const SOLID = { plateMm: 120, portbjelkeH: 225, hoyVeggMm: 2700 } as const
const gurtMin = (spennMm: number) => (spennMm > 5500 ? 223 : spennMm > 4500 ? 198 : 148)
const erSolid = (c: { utforelse?: unknown }) => c.utforelse !== 'minimum'
const plateMm = (c: { utforelse?: unknown }) => (erSolid(c) ? SOLID.plateMm : 100)
const R = rundOppKapp

/** Kledningsbordet bak et valg – delt av hovedbygget og fløyene. */
function kledningSpec(valg: unknown): { t: number; b: number; profil: string; pris: string } {
  if (valg === '19x98') return { t: 19, b: 98, profil: '19 × 98 mm', pris: 'bord-19x98' }
  if (valg === 'lekt') return { t: 23, b: 48, profil: '23 × 48 mm', pris: 'lekt-23x48' }
  return { t: 19, b: 148, profil: '19 × 148 mm', pris: 'bord-19x148' }
}
const pr = (b: number, h: number) => `${b} × ${h} mm`

type Vegg = VeggId

interface Norm {
  B: number
  D: number
  H: number
  type: 'saltak' | 'pulttak' | 'valmtak'
  vinkel: number
  oh: number
  tekke: Taktekke
  tekkeNavn: string
  porter: number
  portH: number
  /** Flatt funkistak: minimalt fall, ingen utstikk, parapet rundt. */
  flatt: boolean
  /** Vegg som står inntil boligen, eller null når garasjen er frittstående. */
  motHus: Vegg | null
  /** Roter kanonisk tak (spenn langs x) k·90° til verden. */
  rot: number
  /** Spenn (ytterliv–ytterliv bærevegger) og lengde langs takstolene. */
  S: number
  Lr: number
  /** Bygningsdeler (L/T/U) som er del av samme bygg. */
  del: FloySpec[]
}

function normaliser(c: GarasjeConfig): Norm {
  const B = Math.max(2400, Number(c.bredde) * 10)
  const D = Math.max(3000, Number(c.dybde) * 10)
  // Flatt tak bygges som et pulttak med minimumsfall: et «flatt» tak skal
  // likevel ha fall til avrenning (SINTEF Byggforsk 525.207 anbefaler ≥ 1:40,
  // altså ca. 1,5°; vi holder 2–5° så takpappen drenerer sikkert).
  // L-, T- og U-form kan ha flatt tak eller saltak. Mønet på delene går på
  // tvers av hovedmønet, og takene møtes i kilrenner.
  const del = gjeldendeFloyer(c, B, D).filter((f) => f.integrert)
  const flatt = c.taktype === 'flatt' || (del.length > 0 && delTak(c) === 'flatt')
  const type: Norm['type'] = del.length && !flatt ? 'saltak' : flatt || c.taktype === 'pulttak' ? 'pulttak' : c.taktype === 'valmtak' ? 'valmtak' : 'saltak'
  const vinkel = flatt ? (c.taktype === 'flatt' ? Math.max(2, Math.min(5, Number(c.takvinkel) || 3)) : 2) : Math.max(type === 'pulttak' ? 3 : 10, Math.min(45, Number(c.takvinkel) || 27))
  const tk = del.length && flatt ? 'takpapp' : c.taktekke === 'stålplater' ? 'stal' : c.taktekke === 'shingel' ? 'shingel' : 'takpapp'
  const tekke = taktekkeFra(tk)
  let rot = 0
  let S = B
  let Lr = D
  // Delene vokser ut av en raftevegg, så hovedmønet følger veggen de står på.
  if (type === 'saltak' && (del.length ? del[0].side === 'bak' || del[0].side === 'front' : c.moneretning === 'bredde')) {
    rot = 1
    S = D
    Lr = B
  } else if (type === 'pulttak') {
    // Taket faller mot den første bygningsdelen, så takflaten fortsetter ut over den.
    const r = del.length ? del[0].side : c.takretning
    if (r === 'hoyre') rot = 2
    else if (r === 'front') { rot = 1; S = D; Lr = B }
    else if (r === 'bak') { rot = 3; S = D; Lr = B }
  } else if (type === 'valmtak' && B > D) {
    rot = 1
    S = D
    Lr = B
  }
  return {
    B,
    D,
    H: Math.max(2000, Number(c.hoyde) * 10),
    type,
    vinkel,
    oh: flatt ? 0 : Math.max(50, Math.min(500, Number(c.takutstikk) * 10)),
    tekke,
    tekkeNavn: tekke === 'stal' ? 'Stålplater (takstein-/trapesprofil)' : tekke === 'shingel' ? 'Asfaltshingel' : 'Takpapp (2-lags)',
    flatt,
    motHus: c.inntilHus === 'front' || c.inntilHus === 'bak' || c.inntilHus === 'venstre' || c.inntilHus === 'hoyre' ? c.inntilHus : null,
    porter: c.garasjetype === 'dobbel' ? 2 : 1,
    portH: Math.max(1800, Number(c.porthoyde) * 10),
    rot,
    S,
    Lr,
    del,
  }
}

const papp = (t: Taktekke) => t !== 'stal'

/** Kanonisk → verden for et punkt i plan (x_c, z_c). */
function tilVerden(rot: number, x: number, z: number): [number, number] {
  let a = x
  let b = z
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) [a, b] = [b, -a]
  return [a, b]
}
/** Verden → kanonisk. */
function tilKanon(rot: number, x: number, z: number): [number, number] {
  return tilVerden(4 - (((rot % 4) + 4) % 4), x, z)
}

// ── Stender: aksial + vind ─────────────────────────────────────────

function stenderVindKontroll(tv: Tverrsnitt, lMm: number, NGk: number, NSk: number, qp: number): Medlemskontroll {
  // Vind på vegg: c_p,net = 1,0 (utvendig trykk 0,8 + innvendig 0,2/–0,3 med åpen port), c/c 0,6 m.
  const wk = qp * 1.0 * 0.6 // kN/m
  const Mk = (wk * (lMm / 1000) ** 2) / 8
  const k = kontrollerSoyle(tv, {
    lengdeM: lMm / 1000,
    NGk,
    NQk: [{ type: 'sno', Nk: NSk, navn: 'Snø' }],
    MQk: [{ type: 'vind', Mk, navn: `Vind på vegg (q_p = ${fmt(qp, 2)} kN/m², c/c 600)` }],
    tjenesteklasse: 2,
    avstivetSvakAkse: true,
    svakAkseLengdeM: 0.6,
  })
  const navn = 'Trykk + bøying (vind på vegg)'
  return {
    ...k,
    navn: 'Stender – vind + aksial',
    ccMm: 600,
    kontroller: k.kontroller.map((d) => (d.id === 'knekk' ? { ...d, navn } : d)),
    styrende: navn,
    forutsetninger: ['Stender leddet i svill og toppsvill, avstivet om svak akse av losholter c/c 600', 'c_p,net = 1,0 (uisolert garasje, porten kan stå åpen)', ...k.forutsetninger],
  }
}

// ── Modell ─────────────────────────────────────────────────────────

interface Vegglinje {
  id: Vegg
  /** Langs-akse i verden. */
  akse: 'x' | 'z'
  /** Ytterliv-koordinat (z for front/bak, x for sider). */
  ytre: number
  /** Retning innover (+1/−1) langs normal. */
  inn: number
  s0: number
  s1: number
  baerende: boolean
  /** Hvor øvre toppsvill slutter i forhold til s0/s1 (forband i hjørnene). */
  svillExt?: [number, number]
  /** Lastbredde fra taket (m) når veggen bærer noe annet enn hovedtaket. */
  last?: number
}

/** En bygningsdel plassert i plan. t måles utover fra hovedveggens ytterliv. */
interface Del {
  spec: FloySpec
  langsZ: boolean
  /** Utstrekning langs fellesveggen (ytterliv). */
  s0: number
  s1: number
  /** Fellesveggens ytterliv og retningen utover. */
  feste: number
  ut: 1 | -1
  U: number
  /** Ligger delen på hovedtakets lave side? */
  lav: boolean
}

/**
 * En ferdig innplassert åpning: kundens ønske (`spec`) målt opp mot veggen den
 * står i, med dimensjonert bjelke over og antall oppleggsstendere i hver side.
 * Koordinatene a/b/sc er verdenskoordinater langs veggens s-akse.
 */
interface Apning {
  spec: ApningSpec
  vegg: Vegg
  type: ApningType | 'passasje'
  a: number
  b: number
  sc: number
  bredde: number
  /** Underkant og overkant byggåpning (absolutt y, mm). */
  y0: number
  y1: number
  /** Bjelke over åpningen og høyden på den. */
  bjelke: Dimensjonering
  hBj: number
  /** Oppleggsstendere i hver side (bærer bjelken ned til svilla). */
  jack: number
}

interface GarasjeModell {
  n: Norm
  deler: Prisme[]
  /** Fløyene (tilbyggene) kunden har lagt til. */
  floyer: FloyResultat[]
  /** Vegglinjene i omrisset – editoren bruker dem til å begrense plassering. */
  vegger: Vegglinje[]
  sk: SnolastPaMark
  takstol?: TakstolResultat
  bæretakstol?: TakstolResultat
  grat?: Dimensjonering
  skifte?: Dimensjonering
  valm?: ValmGeometri
  /** Takbjelke ved flatt tak (kompakttak) – erstatter takstolen. */
  flattSperre?: Dimensjonering
  /** Takbjelkene over bygningsdelene. */
  delSperre?: Dimensjonering
  stender: Dimensjonering
  stenderVind: Medlemskontroll
  portbjelke: Dimensjonering
  geo: SperreGeometri
  frost: ReturnType<typeof frostdybde>
  saale: number
  byggesak: ByggesakResultat
  cc: number
  dS: number
  hU: number
  hO: number
  yPlate: number
  hoyder: { gesims: number; mone: number }
  apninger: Apning[]
  portHEff: number
  portB: number
  meldinger: string[]
  takPosZ: number[]
  vindQp: number
  takAreal: number
  renner: number
  renneLm: number
  kledningLm: number
  kledningM2: number
  vindskiLm: number
  minVinkel?: number
}

const cache = new Map<string, GarasjeModell>()
function modell(c: GarasjeConfig): GarasjeModell {
  const k = JSON.stringify(c)
  const h = cache.get(k)
  if (h) return h
  const m = lagModell(c)
  cache.set(k, m)
  if (cache.size > 12) cache.delete(cache.keys().next().value as string)
  return m
}

const imp = (c: GarasjeConfig) => (c.treslag === 'impregnert' ? 'NTR AB' : TRESLAG[c.treslag]?.label ?? c.treslag)

/** Faste verdier når en bygningsdels saltak bygges med samme motor som hovedtaket. */
interface DelTvang { n: Norm; hO: number; hU: number; dS: number; cc: number }

function lagModell(c: GarasjeConfig, tv?: DelTvang): GarasjeModell {
  const n = tv?.n ?? normaliser(c)
  const { B, D, H, vinkel, oh, S, Lr, rot } = n
  const tan = Math.tan(rad(vinkel))
  const cos = Math.cos(rad(vinkel))
  const meldinger: string[] = []
  const sk = snolastForConfig(c)
  // Der to saltak møtes, samler snøen seg i kilrenna: μ2 = 0,8·(1 + α/30) ≤ 1,6
  // (NS-EN 1991-1-3 5.3.4), pluss egenvekten av kilrammene oppå hovedtaket.
  const kil = Boolean(tv) || (n.del.length > 0 && n.type === 'saltak')
  const takLaster = (v: number) =>
    taklaster({ sk: sk.sk, vinkelGrader: v, tekke: n.tekke, ekstraEgenvekt: kil ? 0.35 : 0 }).map((f) => {
      if (!kil || f.type !== 'sno') return f
      const mu = 0.8 * (1 + Math.min(v, 30) / 30)
      return { ...f, navn: `Snølast i kilrenne μ2·sk = ${fmt(mu, 2)}·${fmt(sk.sk, 1)}`, qk: mu * sk.sk }
    })
  const flater = takLaster(vinkel)
  // Vegger uten kilrenne over seg bærer vanlig snølast.
  const flaterVanlig = kil ? taklaster({ sk: sk.sk, vinkelGrader: vinkel, tekke: n.tekke }) : flater
  const gTak = flater.filter((f) => f.type === 'egen').reduce((s, f) => s + f.qk, 0)
  const sTak = flater.filter((f) => f.type === 'sno').reduce((s, f) => s + f.qk, 0)
  const yPlate = SLAB + H
  const vind = vindlast(VB0_STANDARD, 2, Math.max(4, (yPlate + S * tan * (n.type === 'pulttak' ? 1 : 0.5)) / 1000))
  const portVeggBaerende = rot % 2 === 1 || n.type === 'valmtak'

  // ── Takstoler ──
  let takstol: TakstolResultat | undefined
  let bæretakstol: TakstolResultat | undefined
  let cc = 0.6
  let minVinkel: number | undefined
  const tsType = n.type === 'pulttak' ? 'pult' : 'fink'
  const solid = erSolid(c)
  const gMin = solid ? gurtMin(S) : 0
  const ts = (ccM: number, opp = 98, v = vinkel) =>
    dimensjonerTakstol({ type: tsType, spennMm: S, vinkelGrader: v, utstikkMm: oh, hoyUtstikkMm: n.type === 'pulttak' ? oh : undefined, ccM, flatelaster: v === vinkel ? flater : takLaster(v), opplegglengdeMm: opp, minOvergurtH: gMin, minUndergurtH: gMin })
  for (const ccM of tv ? [tv.cc] : [0.6, 0.45, 0.4]) {
    takstol = ts(ccM)
    cc = ccM
    if (takstol.ok) break
  }
  if (!takstol!.ok && !n.flatt) {
    for (let v = Math.ceil(vinkel) + 1; v <= 35; v++) {
      if (ts(0.6, 98, v).ok) {
        minVinkel = v
        break
      }
    }
    meldinger.push(`Takstolene holder ikke med 48 mm C24 for spenn ${fmt(S / 1000, 2)} m ved ${fmt(vinkel, 1)}°.${minVinkel ? ` Øk takvinkelen til minst ${minVinkel}°,` : ''} bestill prosjekterte takstoler fra takstolfabrikk, eller velg fall/møne langs den korte siden.`)
  }

  // Valm: bæretakstol + grat/skifte.
  let valm: ValmGeometri | undefined
  let grat: Dimensjonering | undefined
  let skifte: Dimensjonering | undefined
  const Rl = Lr - S
  let girderLag = 2
  let minDS = 98
  let bæretakstolLast: { G: number; S: number } | undefined
  let pyramide = false
  if (n.type === 'valmtak') {
    pyramide = Rl < 2 * 48 * 2 + 600
    girderLag = pyramide ? 3 : 2
    skifte = dimensjonerSperre({ spennHorisontalM: S / 2000, vinkelGrader: vinkel, ccM: cc, tekke: n.tekke, sk: sk.sk, tjenesteklasse: 2 })
    const Lh = (S / 2) * Math.SQRT2
    const beta = Math.atan(tan / Math.SQRT2)
    const gratKand = [tverrsnitt(48, 198, 1, 'C24', 'bjelke-48x198'), tverrsnitt(48, 223, 1, 'C24', 'bjelke-48x223'), ...DOBLE_C24.filter((t) => t.antall === 2), ...LIMTRE_GL30C.filter((t) => t.b <= 115)]
    // Trekantlast: w0 = q·Lh/2 i toppen → ekvivalent jevn last for skjær/reaksjon q·Lh/3 (konservativt for moment).
    grat = velgBjelke({ spennM: Lh / 1000, vinkelGrader: (beta * 180) / Math.PI, laster: linjelaster(flater, Lh / 3000), tjenesteklasse: 2, nedboyning: 'tak', sidestottet: true, opplegglengdeMm: 98 }, gratKand)
    grat.kontroll.navn = 'Gratsperre'
    valm = valmGeometri({ vinkelGrader: vinkel, lopMm: S / 2, ccMm: cc * 1000, gratTykkelseMm: grat.valgt.b * grat.valgt.antall, utstikkMm: oh })
    // Topplast på bæretakstolen: 2 grater (q·S²/12 hver) + kongesperre (q·cc·S/4), per valmende.
    const ender = pyramide ? 2 : 1
    const topp = (q: number) => (ender * (2 * ((q * (S / 1000) ** 2) / 12) + (q * cc * S) / 4000))
    // Bæretakstol: 2 eller 3 lag; større oppleggsbredde (stenderverk 48×148) hvis trykk ⊥ styrer.
    bæretakstolLast = { G: topp(gTak), S: topp(sTak) }
    const girder = (lag: number, opp: number) => dimensjonerTakstol({ type: 'fink', spennMm: S, vinkelGrader: vinkel, utstikkMm: oh, ccM: cc, flatelaster: flater, opplegglengdeMm: opp, lag, toppLast: bæretakstolLast })
    let funnet = false
    for (const [lag, opp] of [[girderLag, 98], [3, 98], [girderLag, 148], [3, 148], [3, 198]] as Array<[number, number]>) {
      bæretakstol = girder(lag, opp)
      girderLag = lag
      minDS = opp
      if (bæretakstol.ok) {
        funnet = true
        break
      }
    }
    if (!funnet) meldinger.push('Bæretakstolen ved valmen må prosjekteres av takstolfabrikk (for stor last for 3 lag 48 mm).')
  }
  // Alle takstoler (og valmens sperrer) får samme gurthøyder, så takflatene ligger i ett plan.
  // En del er aldri bredere enn hovedbygget, så hovedtakets gurter holder også der.
  let hU = Math.max(takstol!.undergurt.valgt.h, bæretakstol?.undergurt.valgt.h ?? 0, gMin, tv?.hU ?? 0)
  let hO = Math.max(takstol!.overgurt.valgt.h, bæretakstol?.overgurt.valgt.h ?? 0, skifte?.valgt.h ?? 0, gMin, tv?.hO ?? 0)
  const ensrett = () => {
    const minG = { minOvergurtH: hO, minUndergurtH: hU }
    takstol = dimensjonerTakstol({ type: tsType, spennMm: S, vinkelGrader: vinkel, utstikkMm: oh, hoyUtstikkMm: n.type === 'pulttak' ? oh : undefined, ccM: cc, flatelaster: flater, opplegglengdeMm: 98, ...minG })
    if (bæretakstol) bæretakstol = dimensjonerTakstol({ type: 'fink', spennMm: S, vinkelGrader: vinkel, utstikkMm: oh, ccM: cc, flatelaster: flater, opplegglengdeMm: minDS, lag: girderLag, toppLast: bæretakstolLast, ...minG })
    hU = Math.max(takstol!.undergurt.valgt.h, bæretakstol?.undergurt.valgt.h ?? 0)
    hO = Math.max(takstol!.overgurt.valgt.h, bæretakstol?.overgurt.valgt.h ?? 0, skifte?.valgt.h ?? 0)
  }
  if (takstol!.ok || n.type === 'valmtak') {
    ensrett()
    ensrett()
  }
  // Flatt tak bygges som kompakttak: én sperre per c/c, ikke takstol. Et
  // fagverk ville stablet undergurt + fall + overgurt oppå hverandre og
  // presset gesimsen over 3,0 m – grensen for en søknadsfri garasje
  // (SAK10 § 4-1). Sperra sitter rett på toppsvilla, så byggehøyden blir
  // bare sperrehøyden pluss fallet.
  let flattSperre: Dimensjonering | undefined
  if (n.flatt) {
    // Enkle bjelker først, tettere når spennet krever det, så doble.
    sok: for (const kandidater of [undefined, DOBLE_C24.filter((t) => t.antall === 2)]) {
      for (const ccM of [0.6, 0.45, 0.4]) {
        flattSperre = dimensjonerSperre({ spennHorisontalM: S / 1000, vinkelGrader: vinkel, ccM, tekke: n.tekke, sk: sk.sk, tjenesteklasse: 2, opplegglengdeMm: 98, kandidater })
        cc = ccM
        if (flattSperre.ok) break sok
      }
    }
    hO = flattSperre!.valgt.h
    hU = 0
    if (!flattSperre!.ok) meldinger.push(`Flatt tak over ${fmt(S / 1000, 1)} m er for langt for vanlige takbjelker. Gjør bygget smalere${n.del.length ? '' : ', eller legg fallet på tvers'}.`)
  }
  const lagF = flattSperre?.valgt.antall ?? 1 // bjelker side om side
  let delSperre: Dimensjonering | undefined
  if (n.flatt) for (const f of n.del) {
    // c/c 0,65: delens bjelker legges ved siden av hovedtakets og kan forskyves en bjelkebredde.
    const d = dimensjonerSperre({ spennHorisontalM: f.utstikk / 1000, vinkelGrader: vinkel, ccM: Math.min(0.65, cc + 0.05), tekke: n.tekke, sk: sk.sk, tjenesteklasse: 2, opplegglengdeMm: 98 })
    if (!d.ok) meldinger.push(`En del av bygget stikker ${fmt(f.utstikk / 1000, 1)} m ut. Det er for langt for takbjelkene – dra den litt inn.`)
    if (!delSperre || d.valgt.h > delSperre.valgt.h) delSperre = d
  }
  // Samme høyde på alle takbjelkene, så takflaten ligger i ett plan.
  if (delSperre) hO = Math.max(hO, delSperre.valgt.h)
  const hSt = takstol!.stav.valgt.h

  // ── Åpninger kunden har plassert ──
  // Seksjonsport trenger sideplass (~100–150 mm) til skinner/beslag + innramming:
  // ≥ 450 mm vegg i hver side, 500 mm midtpilar mellom to porter.
  const lysB = (B - 2 * HJORNE_MARG - (n.porter - 1) * 500) / n.porter
  const portB = PORT_BREDDER.find((b) => b <= lysB) ?? Math.max(2000, Math.floor(lysB / 100) * 100)
  // Har kunden komponert åpninger selv, er det de som gjelder. Ellers avledes
  // standardportene av `garasjetype`, slik designet så ut før editoren fantes.
  const egneApninger = lesApninger(c)
  const specs: ApningSpec[] = egneApninger ?? standardPorter(n.porter, portB, n.portH, B)
  if (!egneApninger && portB < 2400) meldinger.push(`Bredden gir bare ${portB} mm portåpning – øk bredden (min. ${n.porter === 2 ? 540 : 300} cm) for standard garasjeport 2400 mm.`)
  // Den bredeste åpningen og den høyeste overkanten styrer stenderdybden:
  // bjelken over må både holde spennet og få plass under toppsvilla.
  const grunnSpecs = specs.filter((a) => a.etasje === 0)
  const storsteSpenn = Math.max(portB, ...grunnSpecs.map((a) => a.bredde))
  const hoysteTopp = Math.max(n.portH, ...grunnSpecs.map((a) => a.brystning + a.hoyde))

  // ── Vegger: stender + bjelke over åpning ──
  const lastbredde = (S / 2 + oh) / 1000
  // Fellesveggen bærer taket fra begge sider.
  // Med saltak bærer den takstolene i hovedbygget, og delens egne langvegger resten.
  const lastFelles = !n.del.length ? lastbredde : n.flatt ? lastbredde + Math.max(...n.del.map((f) => f.utstikk)) / 2000 : Math.max(lastbredde, ...n.del.map((f) => (f.lengde / 2 + oh) / 1000))
  const lStender = H - 3 * T
  let stender!: Dimensjonering
  let stenderVind!: Medlemskontroll
  let portbjelke!: Dimensjonering
  let dS = 98
  let portHEff = n.portH
  let jackAnt = 1
  const minStender = Math.max(minDS, solid && H > SOLID.hoyVeggMm ? 148 : 98)
  for (const tv2 of STENDERE.filter((t) => (tv ? t.h === tv.dS : t.h >= minStender))) {
    const st = dimensjonerStender({ hoydeM: lStender / 1000, ccM: cc, lastbreddeM: lastFelles, flatelaster: flater, tjenesteklasse: 2, losholtM: 0.6, kandidater: [tv2] })
    const NGk = st.kontroll.laster.find((l) => l.type === 'egen')?.verdi ?? 0
    const NSk = st.kontroll.laster.filter((l) => l.type === 'sno').reduce((s, l) => s + l.verdi, 0)
    const sv = stenderVindKontroll(tv2, lStender, NGk, NSk, vind.qp)
    // Portbjelke: plass mellom portåpning og toppsvill.
    const rom = yPlate - 2 * T - SLAB - hoysteTopp
    const gavlLast = n.type === 'saltak' && !portVeggBaerende ? (S / 2) * tan / 1000 / 2 : 0.3
    const dIn = {
      spennM: (storsteSpenn + T) / 1000,
      lastbreddeM: portVeggBaerende ? lastbredde : 0.3,
      flatelaster: flaterVanlig,
      ekstraLinjelaster: [{ navn: 'Vegg/kledning over port', type: 'egen' as const, qk: 0.25 * Math.max(0.3, gavlLast + (rom > 0 ? 0.3 : 0)) }],
      sidestottet: true,
      tjenesteklasse: 2 as const,
    }
    // Solid: limtre GL30c (≥ 90 × 225) over porten – ett stykke, formstabilt, og
    // vanlig norsk praksis for garasjeporter. Minimum: dobbel C24 først.
    const kand = solid
      ? LIMTRE_GL30C.filter((t) => t.b <= tv2.h + 2 && t.h >= SOLID.portbjelkeH)
      : [...DOBLE_C24.filter((t) => t.b * t.antall <= tv2.h + 2), ...LIMTRE_GL30C.filter((t) => t.b <= tv2.h + 2)]
    // Helst en portbjelke som får plass under toppsvilla; ellers den som holder (porthøyden reduseres da).
    let pb: Dimensjonering | undefined
    const passer = kand.filter((t) => t.h <= rom)
    sok: for (const liste of [passer, kand]) {
      if (!liste.length) continue
      for (const opp of solid ? [96] : [48, 96]) {
        pb = dimensjonerDrager({ ...dIn, opplegglengdeMm: opp, kandidater: liste })
        if (pb.ok) {
          jackAnt = opp === 96 ? 2 : 1
          break sok
        }
      }
    }
    stender = st
    stenderVind = sv
    portbjelke = pb!
    dS = tv2.h
    if (st.ok && sv.ok && pb!.ok) break
  }
  if (!stender.ok || !stenderVind.ok) meldinger.push('Stenderne holder ikke med 48 mm C24 c/c 600 – reduser vegghøyden/c/c eller få veggen prosjektert.')
  if (!portbjelke.ok) meldinger.push('Portbjelken holder ikke med standarddimensjon – bruk limtre prosjektert for spennet eller to porter.')
  const hh = portbjelke.valgt.h
  if (SLAB + n.portH + hh > yPlate - 2 * T) {
    portHEff = Math.floor((yPlate - 2 * T - hh - SLAB) / 5) * 5
    meldinger.push(`Portbjelken (${portbjelke.valgt.profil}) får ikke plass over ${Math.round(n.portH / 10)} cm port med vegghøyde ${Math.round(H / 10)} cm – porthøyden er redusert til ${Math.round(portHEff / 10)} cm. Øk vegghøyden for høyere port.`)
  }
  // Takstolen dimensjoneres på nytt med faktisk oppleggsbredde (toppsvill).
  if (dS !== 98) {
    takstol = dimensjonerTakstol({ type: tsType, spennMm: S, vinkelGrader: vinkel, utstikkMm: oh, hoyUtstikkMm: n.type === 'pulttak' ? oh : undefined, ccM: cc, flatelaster: flater, opplegglengdeMm: dS, minOvergurtH: hO, minUndergurtH: hU })
  }
  // Valm: samme setelengde (48 mm oppforing) for takstoler og skiftesperrer, så alle takflater ligger i samme plan.
  const geo = sperreGeometri({ vinkelGrader: vinkel, sperreHoydeMm: hO, svillBreddeMm: n.type === 'valmtak' ? T : dS, utstikkMm: oh, topp: n.type === 'pulttak' ? { type: 'vegg', lopMm: S, svillBreddeMm: dS, utstikkMm: oh } : { type: 'mone', lopMm: S / 2, moneTykkelseMm: 0 } })
  const s = geo.fuglemunn.seteMm

  // ── Bygningsdeler (L/T/U) ──
  // Alle vegger har samme høyde. Fallet bygges opp på toppen med stubbstendere:
  // `loft` er hvor mye hovedtaket heves for at taket skal kunne falle videre
  // ut over delene og lande på toppsvilla ytterst.
  const dels: Del[] = n.del.map((spec) => {
    const q = floyRekt(spec, B, D)
    const langsZ = spec.side === 'venstre' || spec.side === 'hoyre'
    const ut: 1 | -1 = spec.side === 'venstre' || spec.side === 'bak' ? -1 : 1
    return { spec, langsZ, s0: langsZ ? q.z0 : q.x0, s1: langsZ ? q.z1 : q.x1, feste: (ut * (langsZ ? B : D)) / 2, ut, U: spec.utstikk, lav: spec.side === n.del[0].side }
  })
  const loft = !n.flatt ? 0 : Math.max(0, ...dels.map((d) => (d.lav ? d.U + s : d.U + s - S) * tan))
  const delerPaa = (v: string) => dels.filter((d) => d.spec.side === v)
  // Saltak på delene: samme motor bygger takstoler og vindskier for hver del.
  // Taket til en del ligger mellom langveggene dens, med gavl ytterst.
  const delTakene = new Map<string, GarasjeModell>()
  if (dels.length && !n.flatt) {
    for (const d of dels) {
      const W = d.s1 - d.s0
      const sub = lagModell(
        { ...c, apninger: '[]', floyer: '[]', inntilHus: '', garasjetype: 'enkel' },
        { n: { ...n, B: W, D: d.U, S: W, Lr: d.U, rot: 0, del: [], motHus: null, porter: 1 }, hO, hU, dS, cc },
      )
      if (!sub.takstol!.ok) meldinger.push('Takstolene over en del av bygget holder ikke med vanlige dimensjoner. Gjør delen smalere eller taket brattere.')
      delTakene.set(d.spec.id, sub)
    }
    for (const d of dels) for (const e of dels) {
      if (d !== e && d.spec.side === e.spec.side && e.s0 >= d.s1 && e.s0 - d.s1 < 2 * oh + 200) meldinger.push('To deler av bygget står så tett at takutstikkene møtes. Dra dem litt fra hverandre.')
    }
  }

  // ── Prismer ──
  const deler: Prisme[] = []
  let orden = 0
  const ORD: Record<string, number> = {}
  const leggTil = (p: Omit<Prisme, 'kapp'> & { kapp?: Omit<KappInfo, 'orden'> }) => {
    deler.push({ ...p, kapp: p.kapp ? { ...p.kapp, orden: (ORD[p.navn] ??= orden++) } : undefined } as Prisme)
  }
  const kvC24 = `C24 · ${imp(c)}`
  const svillKv = 'C24 · NTR AB (impregnert)'

  // Betongplate.
  leggTil({ pid: 'plate', part: 'plate', navn: 'Betongplate (støpt gulv)', profil: `${plateMm(c)} mm armert`, ...boks([-B / 2 - 50, -300, -D / 2 - 50], [B / 2 + 50, SLAB, D / 2 + 50]), flate: 'betong', explode: [0, -0.5, 0] })
  for (const d of dels) {
    const t0 = d.feste + d.ut * 50
    const t1 = d.feste + d.ut * (d.U + 50)
    const [n0, n1] = [Math.min(t0, t1), Math.max(t0, t1)]
    leggTil({ pid: `plate-${d.spec.id}`, part: 'plate', navn: 'Betongplate (støpt gulv)', profil: `${plateMm(c)} mm armert`, ...(d.langsZ ? boks([n0, -300, d.s0 - 50], [n1, SLAB, d.s1 + 50]) : boks([d.s0 - 50, -300, n0], [d.s1 + 50, SLAB, n1])), flate: 'betong', explode: [0, -0.5, 0] })
  }

  // Vegglinjer (front/bak hele bredden, sider mellom).
  const vegger: Vegglinje[] = [
    { id: 'front', akse: 'x', ytre: D / 2, inn: -1, s0: -B / 2, s1: B / 2, baerende: portVeggBaerende },
    { id: 'bak', akse: 'x', ytre: -D / 2, inn: 1, s0: -B / 2, s1: B / 2, baerende: rot % 2 === 1 || n.type === 'valmtak' },
    { id: 'venstre', akse: 'z', ytre: -B / 2, inn: 1, s0: -D / 2 + dS, s1: D / 2 - dS, baerende: rot % 2 === 0 || n.type === 'valmtak' },
    { id: 'hoyre', akse: 'z', ytre: B / 2, inn: -1, s0: -D / 2 + dS, s1: D / 2 - dS, baerende: rot % 2 === 0 || n.type === 'valmtak' },
  ]
  // Bygningsdelenes yttervegger går gjennom samme motor som resten: hjørner,
  // innramming, avstivning og åpninger blir like. x-vegger går helt ut i
  // hjørnet, z-vegger står mellom dem – som i hovedbygget.
  for (const d of dels) {
    const id = d.spec.id
    const ytterst = d.feste + d.ut * d.U
    // Flatt tak hviler på veggen ytterst; saltak på de to langveggene, med gavl ytterst.
    const last = d.U / 2000
    const lang = n.flatt ? { baerende: false } : { baerende: true, last: ((d.s1 - d.s0) / 2 + oh) / 1000 }
    if (d.langsZ) {
      vegger.push({ id: `${id}-ute`, akse: 'z', ytre: ytterst, inn: -d.ut, s0: d.s0 + dS, s1: d.s1 - dS, baerende: n.flatt, last })
      const [a, b] = [Math.min(d.feste, ytterst), Math.max(d.feste, ytterst)]
      const svillExt: [number, number] = d.ut < 0 ? [dS, 0] : [0, -dS]
      vegger.push({ id: `${id}-v`, akse: 'x', ytre: d.s0, inn: 1, s0: a, s1: b, ...lang, svillExt })
      vegger.push({ id: `${id}-h`, akse: 'x', ytre: d.s1, inn: -1, s0: a, s1: b, ...lang, svillExt })
    } else {
      vegger.push({ id: `${id}-ute`, akse: 'x', ytre: ytterst, inn: -d.ut, s0: d.s0, s1: d.s1, baerende: n.flatt, last })
      const [a, b] = d.ut < 0 ? [ytterst + dS, d.feste] : [d.feste, ytterst - dS]
      const svillExt: [number, number] = d.ut < 0 ? [-dS, 0] : [0, dS]
      vegger.push({ id: `${id}-v`, akse: 'z', ytre: d.s0, inn: 1, s0: a, s1: b, ...lang, svillExt })
      vegger.push({ id: `${id}-h`, akse: 'z', ytre: d.s1, inn: -1, s0: a, s1: b, ...lang, svillExt })
    }
  }
  /** Delene av et intervall på en vegg som vender ut (ikke inn i en bygningsdel). */
  const utvendig = (v: Vegglinje, a: number, b: number, klaring = 0): Array<[number, number]> => {
    let ut: Array<[number, number]> = [[a, b]]
    for (const d of delerPaa(v.id)) {
      ut = ut.flatMap(([p, q]): Array<[number, number]> => {
        const biter: Array<[number, number]> = [[p, Math.min(q, d.s0 - klaring)], [Math.max(p, d.s1 + klaring), q]]
        return biter.filter(([x, y]) => y - x > 60)
      })
    }
    return ut
  }
  // Prisme langs en vegg: s-intervall, y-intervall, dybde fra ytterliv [d0, d1] innover.
  const veggBoks = (v: Vegglinje, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number) => {
    const a = v.ytre + v.inn * d0
    const b = v.ytre + v.inn * d1
    const [n0, n1] = [Math.min(a, b), Math.max(a, b)]
    return v.akse === 'x' ? boks([s0, y0, n0], [s1, y1, n1]) : boks([n0, y0, s0], [n1, y1, s1])
  }

  // ── Åpningene plassert på veggene ──
  // Hver åpning måles opp mot veggen den står i (så den ikke havner i et
  // hjørne), og får sin egen bjelke dimensjonert for nettopp sitt spenn.
  const apninger: Apning[] = []
  {
    /**
     * Bjelke over en åpning. Bærer veggen tak, går lasten fra takstolene ned
     * gjennom bjelken; ellers bærer den bare veggen og kledningen over.
     * Brede åpninger i bærevegg får limtre (vanlig norsk praksis over
     * garasjeport); smalere åpninger rammes inn med dobbel C24 som i SINTEF
     * Byggforsk 523.251.
     */
    const bjelkeFor = (bredde: number, baerende: boolean, topp: number, last?: number): Dimensjonering => {
      const rom = yPlate - 2 * T - SLAB - topp
      const dIn = {
        spennM: (bredde + T) / 1000,
        lastbreddeM: baerende ? (last ?? lastbredde) : 0.3,
        flatelaster: last === undefined ? flaterVanlig : flater,
        ekstraLinjelaster: [{ navn: 'Vegg/kledning over åpning', type: 'egen' as const, qk: 0.25 * Math.max(0.3, rom > 0 ? 0.6 : 0.3) }],
        sidestottet: true,
        tjenesteklasse: 2 as const,
      }
      // Brede åpninger (port) får limtre i «solid», som dokumentert i SOLID –
      // også i gavlvegg, der lasten er liten men bjelken skal være formstabil.
      const bred = bredde >= 2000
      const kand =
        solid && bred
          ? LIMTRE_GL30C.filter((t) => t.b <= dS + 2 && t.h >= SOLID.portbjelkeH)
          : [...DOBLE_C24.filter((t) => t.b * t.antall <= dS + 2), ...LIMTRE_GL30C.filter((t) => t.b <= dS + 2)]
      const liste = kand.length ? kand : DOBLE_C24
      // Helst en bjelke som får plass under toppsvilla; ellers den som holder.
      const passer = liste.filter((t) => t.h <= Math.max(rom, 0))
      for (const kandidater of [passer, liste]) {
        if (!kandidater.length) continue
        const d = dimensjonerDrager({ ...dIn, opplegglengdeMm: jackAnt * T, kandidater })
        if (d.ok) return d
      }
      return dimensjonerDrager({ ...dIn, opplegglengdeMm: jackAnt * T, kandidater: liste })
    }

    const kuttet: string[] = []
    for (const spec of specs) {
      const v = vegger.find((w) => w.id === spec.vegg)
      if (!v) continue
      // Plass til hjørnestender og innramming i begge ender av veggen.
      // Standardportene er allerede lagt ut med riktig kantavstand av
      // `standardPorter`, så de skal ikke flyttes av marginen her.
      const marg = egneApninger ? HJORNE_MARG : 0
      const lov0 = v.s0 + marg
      const lov1 = v.s1 - marg
      const maksB = lov1 - lov0
      if (maksB < 400) {
        kuttet.push(`${veggNavn(spec.vegg, n.del)} er for kort til åpningen «${spec.id}»`)
        continue
      }
      const bredde = Math.min(spec.bredde, maksB)
      const sc = Math.max(lov0 + bredde / 2, Math.min(lov1 - bredde / 2, (v.s0 + v.s1) / 2 + spec.senter))
      if (delerPaa(v.id).some((d) => sc + bredde / 2 > d.s0 - 300 && sc - bredde / 2 < d.s1 + 300)) {
        kuttet.push(`«${spec.id}» er tatt bort fordi veggen er åpen der – dra inn en ny på en yttervegg`)
        continue
      }
      // Høyde: byggåpningen må ha plass til bjelken under toppsvilla.
      const brystning = spec.type === 'vindu' ? spec.brystning : 0
      const bjelke = bjelkeFor(bredde, v.baerende, brystning + spec.hoyde, v.last)
      const hBj = bjelke.valgt.h
      const maksTopp = yPlate - 2 * T - hBj - SLAB
      let hoyde = spec.hoyde
      if (brystning + hoyde > maksTopp) {
        hoyde = Math.floor((maksTopp - brystning) / 5) * 5
        if (hoyde >= 300) kuttet.push(`«${spec.id}» er senket til ${Math.round(hoyde / 10)} cm for å gi plass til bjelken (${bjelke.valgt.profil})`)
      }
      if (hoyde < 300) {
        kuttet.push(`${veggNavn(spec.vegg, n.del)} er for lav til åpningen «${spec.id}»`)
        continue
      }
      const y0 = SLAB + brystning
      apninger.push({ spec, vegg: spec.vegg, type: spec.type, a: sc - bredde / 2, b: sc + bredde / 2, sc, bredde, y0, y1: y0 + hoyde, bjelke, hBj, jack: jackAnt })
    }
    if (kuttet.length) meldinger.push(`Åpninger justert: ${kuttet.join('; ')}.`)

    // Åpent mellom bygningsdelene: drager under toppsvilla så bred som mulig,
    // delt med en pilar når spennet blir for langt.
    for (const d of dels) {
      const v = vegger.find((w) => w.id === d.spec.side)!
      const inn = (jackAnt + 1) * T
      const lo = Math.max(v.s0 + 2 * T, d.s0 + dS) + inn
      const hi = Math.min(v.s1 - 2 * T, d.s1 - dS) - inn
      let ok = false
      for (let ant = 1; ant <= 5 && !ok; ant++) {
        const b = (hi - lo - (ant - 1) * 2 * inn) / ant
        if (b < 600) break
        const bjelke = bjelkeFor(b, true, 2050, lastFelles)
        const topp = yPlate - 2 * T - bjelke.valgt.h
        if (!bjelke.ok || topp - SLAB < Math.min(2000, H - 2 * T - 225)) continue
        ok = true
        for (let i = 0; i < ant; i++) {
          const a = lo + i * (b + 2 * inn)
          const spec: ApningSpec = { id: `${d.spec.id}p${i + 1}`, vegg: v.id, senter: a + b / 2, bredde: b, hoyde: topp - SLAB, brystning: 0, type: 'dor', etasje: 0 }
          apninger.push({ spec, vegg: v.id, type: 'passasje', a, b: a + b, sc: a + b / 2, bredde: b, y0: SLAB, y1: topp, bjelke, hBj: bjelke.valgt.h, jack: jackAnt })
        }
      }
      if (!ok) meldinger.push('Åpningen mellom to deler av bygget får ikke plass. Gjør delen lengre eller veggene høyere.')
    }
  }
  // Porthøyden som brukes i materialliste og tegninger (den første porten).
  {
    const p0 = apninger.find((a) => a.type === 'port')
    if (p0) portHEff = p0.y1 - SLAB
  }
  /** Åpningene i én vegg. */
  const apningerI = (v: Vegg) => apninger.filter((a) => a.vegg === v)

  // Takstol-/sperreposisjoner langs Lr (kanonisk z) og lastpunkter i verden.
  const takPosZ: number[] = []
  {
    const z0 = -Lr / 2 + T / 2
    const z1 = Lr / 2 - T / 2
    if (n.type === 'valmtak') {
      // Midtparti mellom bæretakstolene.
      const gz = pyramide ? 0 : Rl / 2
      if (pyramide) takPosZ.push(0)
      else {
        const k = Math.max(1, Math.ceil((2 * gz) / (cc * 1000) - 1e-9))
        for (let i = 0; i <= k; i++) takPosZ.push(-gz + (i * 2 * gz) / k)
      }
    } else {
      // Flatt tak: ytterste bjelke står innenfor veggen, så parapeten får stå på svilla.
      const inn = n.flatt ? dS + ((lagF - 1) * T) / 2 : 0
      const k = Math.max(1, Math.ceil((z1 - z0 - 2 * inn) / (cc * 1000) - 1e-9))
      for (let i = 0; i <= k; i++) takPosZ.push(z0 + inn + (i * (z1 - z0 - 2 * inn)) / k)
    }
  }
  const girderDybde = girderLag * T

  // Valm: skiftesperrer-posisjoner (kanonisk).
  const kongeT = T
  const valmData = (() => {
    if (n.type !== 'valmtak') return undefined
    const gz = pyramide ? 0 : Rl / 2
    const gFace = gz + girderDybde / 2 // ytterflate bæretakstol mot valmenden
    const endeX: number[] = [] // skiftesperrer på endevegg (x_c), utenom kongesperra i 0
    for (let x = cc * 1000; x < S / 2 - 150; x += cc * 1000) endeX.push(x, -x)
    const langZ: number[] = [] // skiftesperrer på langvegg (|z_c|), utover fra bæretakstolen
    for (let z = gFace + cc * 1000 - T / 2; z < Lr / 2 - 150; z += cc * 1000) langZ.push(z)
    return { gz, gFace, endeX, langZ }
  })()

  // Lastpunkter (verden, langs veggens s-akse) per vegg.
  const lastpunkt: Record<Vegg, number[]> = { front: [], bak: [], venstre: [], hoyre: [] }
  for (const d of dels) for (const w of ['ute', 'v', 'h']) lastpunkt[`${d.spec.id}-${w}`] = []
  // Lastpunkt på kanonisk vegg 'x' (x_c = ±S/2, langs bærevegg) eller 'z' (z_c = ±Lr/2, endevegg).
  const leggLast = (xc: number, zc: number, paa: 'x' | 'z' = 'x') => {
    const [x, z] = tilVerden(rot, xc, zc)
    const sideVegg = (paa === 'x') === (rot % 2 === 0)
    const v: Vegg = sideVegg ? (x < 0 ? 'venstre' : 'hoyre') : z > 0 ? 'front' : 'bak'
    lastpunkt[v].push(sideVegg ? z : x)
  }
  for (const z of takPosZ) {
    if (n.type === 'valmtak' && Math.abs(z) === valmData!.gz && !pyramide) {
      for (let i = 0; i < girderLag; i++) {
        const zz = Math.sign(z) * (valmData!.gz - girderDybde / 2 + T / 2 + i * T)
        leggLast(-S / 2 + 1, zz)
        leggLast(S / 2 - 1, zz)
      }
    } else if (pyramide && n.type === 'valmtak') {
      for (let i = 0; i < girderLag; i++) {
        const zz = -girderDybde / 2 + T / 2 + i * T
        leggLast(-S / 2 + 1, zz)
        leggLast(S / 2 - 1, zz)
      }
    } else {
      leggLast(-S / 2 + 1, z)
      leggLast(S / 2 - 1, z)
    }
  }
  if (valmData) {
    for (const sz of [-1, 1]) {
      leggLast(0, sz * (Lr / 2 - 1), 'z')
      valmData.endeX.forEach((x) => leggLast(x, sz * (Lr / 2 - 1), 'z'))
      valmData.langZ.forEach((z) => {
        leggLast(-S / 2 + 1, sz * z)
        leggLast(S / 2 - 1, sz * z)
      })
    }
  }

  // Takbjelkene over en bygningsdel ligger side om side med hovedtakets over
  // fellesveggen (omlegg), så begge får fullt opplegg.
  const bjelkeAvstand = ((lagF + 1) * T) / 2
  const delBjelker = new Map<string, number[]>()
  for (const [id, sub] of delTakene) {
    const d = dels.find((x) => x.spec.id === id)!
    const xs = sub.takPosZ.map((z) => d.feste + d.ut * (d.U / 2 + z))
    lastpunkt[`${id}-v`].push(...xs)
    lastpunkt[`${id}-h`].push(...xs)
  }
  if (n.flatt) for (const d of dels) {
    const lo = d.s0 + dS + T / 2
    const hi = d.s1 - dS - T / 2
    const hoved = lastpunkt[d.spec.side].slice()
    const kolliderer = (q: number) => hoved.some((h) => Math.abs(h - q) < bjelkeAvstand - 0.5)
    const flytt = (q: number, retn: number) => {
      for (let i = 0; i < 8 && kolliderer(q); i++) q += (retn * T) / 2
      return q
    }
    const forst = flytt(lo, 1)
    const sist = flytt(hi, -1)
    const xs = [forst, ...hoved.map((h) => h + bjelkeAvstand).filter((q) => q > forst + 150 && q < sist - 150), sist].sort((p, q) => p - q)
    delBjelker.set(d.spec.id, xs)
    lastpunkt[`${d.spec.id}-ute`].push(...xs)
  }

  // ── Stenderverk ──
  const yStB = SLAB + T
  const yStT = yPlate - 2 * T
  const stTv = tverrsnitt(48, dS, 1, 'C24', dS === 98 ? 'stolpe-48x98' : `bjelke-48x${dS}`)
  const studProfil = stTv.profil
  const studPris = stTv.pris!
  const losY: number[] = []
  for (let y = yStB + 600; y < yStT - 150; y += 600) losY.push(y)
  let vindkryssAnt = 0
  for (const v of vegger) {
    // Obligatoriske stendere: hjørner + lastpunkter + åpningsinnramming.
    const pos = new Map<number, { navn: string; bunn: number; topp: number; kapp?: string }>()
    const settStender = (sPos: number, navn: string) => {
      const k = Math.round(sPos)
      if (!pos.has(k)) pos.set(k, { navn, bunn: yStB, topp: yStT })
    }
    settStender(v.s0 + T / 2, 'Hjørnestender')
    settStender(v.s1 - T / 2, 'Hjørnestender')
    if (v.akse === 'z') {
      // Spikerslag for innvendig hjørne (andre stender i L-hjørnet).
      settStender(v.s0 + T / 2 + T, 'Hjørnestender')
      settStender(v.s1 - T / 2 - T, 'Hjørnestender')
    }
    const vApn = apningerI(v.id)
    const inniApning = (x: number, marg = 0) => vApn.some((a) => x > a.a - T * (a.jack + 1) - marg && x < a.b + T * (a.jack + 1) + marg)
    // Innramming: oppleggsstender opp til bjelken + hel stender utenfor, i hver
    // side av hver åpning (SINTEF Byggforsk – ingen fritt spennende bjelke).
    for (const a of vApn) {
      for (let j = 0; j < a.jack; j++) {
        pos.set(Math.round(a.a - T / 2 - j * T), { navn: 'Oppleggsstender', bunn: yStB, topp: a.y1 })
        pos.set(Math.round(a.b + T / 2 + j * T), { navn: 'Oppleggsstender', bunn: yStB, topp: a.y1 })
      }
      pos.set(Math.round(a.a - T / 2 - a.jack * T), { navn: 'Stender', bunn: yStB, topp: yStT })
      pos.set(Math.round(a.b + T / 2 + a.jack * T), { navn: 'Stender', bunn: yStB, topp: yStT })
    }
    // Spikerslag der bygningsdelens yttervegg møter fellesveggen.
    for (const d of delerPaa(v.id)) {
      for (const x of [d.s0 + dS / 2, d.s1 - dS / 2]) {
        if (x > v.s0 && x < v.s1 && ![...pos.keys()].some((k) => Math.abs(k - x) < T)) settStender(x, 'Stender')
      }
    }
    const lp = lastpunkt[v.id].filter((x) => x > v.s0 + T && x < v.s1 - T)
    for (const x of lp) {
      if (inniApning(x)) continue
      // Unngå kollisjon med eksisterende stender (< 48 mm).
      const naer = [...pos.keys()].some((k) => Math.abs(k - x) < T)
      if (!naer) settStender(x, 'Stender')
    }
    // Fyll til c/c ≤ 600 (utenfor åpninger).
    const fyll = () => {
      const ks = [...pos.keys()].sort((a, b) => a - b)
      for (let i = 0; i < ks.length - 1; i++) {
        const a = ks[i]
        const b = ks[i + 1]
        if (inniApning((a + b) / 2, -T)) continue
        if (b - a > 600 + 1) {
          const k = Math.ceil((b - a) / 600 - 1e-9)
          for (let j = 1; j < k; j++) settStender(a + (j * (b - a)) / k, 'Stender')
        }
      }
    }
    fyll()
    // Tegn stenderne.
    ;[...pos.entries()].forEach(([sPos, st], i) => {
      leggTil({ pid: `st-${v.id}-${i}`, part: 'konstruksjon', navn: st.navn, profil: studProfil, ...veggBoks(v, sPos - T / 2, sPos + T / 2, st.bunn, st.topp, 0, dS), flate: 'tre', darken: 0.86, kapp: { kvalitet: kvC24, lengdeMm: R(st.topp - st.bunn), prisId: studPris, kategori: 'konstruksjon' } })
    })
    // Innramming over (og under) hver åpning: bjelke, krybbestendere opp mot
    // toppsvilla, og for vindu en brystningssvill med stendere ned til svilla.
    for (const a of vApn) {
      const yb = a.y1 + a.hBj
      const a0 = a.a - a.jack * T
      const b0 = a.b + a.jack * T
      // Krybbestendere (under lastpunkter + c/c ≤ 600).
      const krybbe = yStT - yb >= 150 // kortere mellomrom: bjelken klosses opp mot toppsvilla
      const xs = new Set<number>()
      lastpunkt[v.id].filter((x) => x > a0 + T / 2 && x < b0 - T / 2).forEach((x) => xs.add(Math.round(x)))
      const k = Math.ceil((b0 - a0) / 600 - 1e-9)
      for (let j = 1; j < k; j++) {
        const x = a0 + (j * (b0 - a0)) / k
        if (![...xs].some((q) => Math.abs(q - x) < 200)) xs.add(Math.round(x))
      }
      if (krybbe) [...xs].forEach((x, i) => leggTil({ pid: `krybbe-${v.id}-${a.spec.id}-${i}`, part: 'konstruksjon', navn: 'Krybbestender', profil: studProfil, ...veggBoks(v, x - T / 2, x + T / 2, yb, yStT, 0, dS), flate: 'tre', darken: 0.84, kapp: { kvalitet: kvC24, lengdeMm: R(yStT - yb), prisId: studPris, kategori: 'konstruksjon' } }))
      // Bjelke over åpningen.
      const pbTv = a.bjelke.valgt
      const limtre = pbTv.materiale.startsWith('GL')
      const lagN = limtre ? 1 : pbTv.antall
      const lagB = pbTv.b
      const d0 = (dS - lagB * lagN) / 2
      const navnBj = a.type === 'passasje' ? 'Drager over åpning' : a.type === 'port' ? 'Portbjelke' : a.type === 'dor' ? 'Dørbjelke' : 'Vindusbjelke'
      for (let l = 0; l < lagN; l++) {
        leggTil({ pid: `bjelke-${v.id}-${a.spec.id}-${l}`, part: 'konstruksjon', navn: navnBj, profil: limtre ? pbTv.profil : pbTv.boardProfil, ...veggBoks(v, a0, b0, a.y1, yb, d0 + l * lagB, d0 + (l + 1) * lagB), flate: 'tre', darken: 0.8, kapp: { kvalitet: limtre ? 'GL30c' : kvC24, lengdeMm: R(b0 - a0), prisId: pbTv.pris ?? `limtre-${pbTv.b}x${pbTv.h}`, kategori: 'konstruksjon', merknad: `Opplegg ${a.jack} × 48 mm oppleggsstender i hver side${lagN > 1 ? '; lagene spikres sammen c/c 300' : ''}` } })
      }
      // Vindu: brystningssvill + stendere under, c/c ≤ 600.
      if (a.y0 > yStB + 150) {
        leggTil({ pid: `brystsvill-${v.id}-${a.spec.id}`, part: 'konstruksjon', navn: 'Brystningssvill', profil: studProfil, ...veggBoks(v, a.a - T / 2, a.b + T / 2, a.y0 - T, a.y0, 0, dS), flate: 'tre', darken: 0.82, kapp: { kvalitet: kvC24, lengdeMm: R(a.b - a.a + T), prisId: studPris, kategori: 'konstruksjon', merknad: 'Dobbel ved åpning over 1,2 m' } })
        const ku = Math.ceil((a.b - a.a) / 600 - 1e-9)
        for (let j = 0; j <= ku; j++) {
          const x = a.a + (j * (a.b - a.a)) / ku
          const xx = Math.min(a.b - T / 2, Math.max(a.a + T / 2, x))
          leggTil({ pid: `krybbe-u-${v.id}-${a.spec.id}-${j}`, part: 'konstruksjon', navn: 'Krybbestender (under vindu)', profil: studProfil, ...veggBoks(v, xx - T / 2, xx + T / 2, yStB, a.y0 - T, 0, dS), flate: 'tre', darken: 0.84, kapp: { kvalitet: kvC24, lengdeMm: R(a.y0 - T - yStB), prisId: studPris, kategori: 'konstruksjon' } })
        }
      }
    }
    // Losholter (spikerslag for stående kledning) mellom stenderne.
    const ks = [...pos.entries()].map(([k, st]) => ({ k, st })).sort((a, b) => a.k - b.k)
    for (let i = 0; i < ks.length - 1; i++) {
      const a = ks[i].k + T / 2
      const b = ks[i + 1].k - T / 2
      if (b - a < 150) continue
      losY.forEach((y, j) => {
        const mid = (a + b) / 2
        const ap = vApn.find((o) => mid > o.a - o.jack * T - 1 && mid < o.b + o.jack * T + 1)
        // Ingen losholt tvers gjennom selve åpningen – bare over bjelken eller under brystningen.
        if (ap && y > ap.y0 - T && y < ap.y1 + ap.hBj) return
        if (y + T / 2 > Math.min(ks[i].st.topp, ks[i + 1].st.topp) && !(ap && y > ap.y1 + ap.hBj)) return
        if (ap && y > ap.y1 + ap.hBj && y > yStT - 60) return
        leggTil({ pid: `los-${v.id}-${i}-${j}`, part: 'konstruksjon', navn: 'Losholt', profil: studProfil, ...veggBoks(v, a, b, y - T / 2, y + T / 2, 0, dS), flate: 'tre', darken: 0.82, kapp: { kvalitet: kvC24, lengdeMm: R(b - a), prisId: studPris, kategori: 'konstruksjon', merknad: 'Flukt med stenderens ytterkant (spikring av kledning)' } })
      })
    }
    // Bunnsvill (avbrutt i portåpning), skjøt på stender ved > 5,4 m.
    const svillBiter: Array<[number, number]> = []
    {
      let a = v.s0
      // Bare åpninger som går helt ned til gulvet bryter svilla (port og dør);
      // under et vindu er svilla gjennomgående.
      const kutt = vApn
        .filter((o) => o.y0 <= yStB + 10)
        .sort((p, q) => p.a - q.a)
        .flatMap((ap) => [ap.a, ap.b])
      const grenser = [v.s0, ...kutt, v.s1]
      for (let i = 0; i < grenser.length - 1; i += 2) {
        a = grenser[i]
        const b = grenser[i + 1]
        if (b - a < 20) continue
        let x = a
        while (b - x > STOKK) {
          const kand = ks.map((q) => q.k).filter((k) => k - x <= STOKK && k > x + 500)
          const nx = kand[kand.length - 1] ?? x + STOKK
          svillBiter.push([x, nx])
          x = nx
        }
        svillBiter.push([x, b])
      }
    }
    svillBiter.forEach(([a, b], i) => leggTil({ pid: `svill-${v.id}-${i}`, part: 'konstruksjon', navn: 'Bunnsvill', profil: studProfil, ...veggBoks(v, a, b, SLAB, SLAB + T, 0, dS), flate: 'tre', darken: 0.78, explode: [0, -0.15, 0], kapp: { kvalitet: svillKv, lengdeMm: R(b - a), prisId: studPris, kategori: 'konstruksjon', merknad: 'På svillmembran; betongskrue c/c ≤ 1000 og 200 fra ender' } }))
    // Svillmembran (visuell).
    svillBiter.forEach(([a, b], i) => leggTil({ pid: `membran-${v.id}-${i}`, part: 'plate', navn: 'Svillmembran', profil: 'EPDM 150 mm', ...veggBoks(v, a, b, SLAB - 2, SLAB, -10, dS + 10), flate: 'membran' }))
    // Dobbel toppsvill i forband.
    const nedre: [number, number] = v.akse === 'x' ? [v.s0, v.s1] : [v.s0, v.s1]
    const ovre: [number, number] = v.svillExt ? [v.s0 + v.svillExt[0], v.s1 + v.svillExt[1]] : v.akse === 'x' ? [v.s0 + dS, v.s1 - dS] : [v.s0 - dS, v.s1 + dS]
    ;[nedre, ovre].forEach(([a, b], lag) => {
      const biter: Array<[number, number]> = []
      let x = a
      while (b - x > STOKK) {
        const kand = ks.map((q) => q.k).filter((k) => k - x <= STOKK - (lag ? 1200 : 0) && k > x + 500)
        const nx = kand[kand.length - 1] ?? x + STOKK
        biter.push([x, nx])
        x = nx
      }
      biter.push([x, b])
      biter.forEach(([p, q], i) => leggTil({ pid: `toppsvill-${v.id}-${lag}-${i}`, part: 'konstruksjon', navn: lag ? 'Toppsvill øvre' : 'Toppsvill nedre', profil: studProfil, ...veggBoks(v, p, q, yStT + lag * T, yStT + (lag + 1) * T, 0, dS), flate: 'tre', darken: 0.8, kapp: { kvalitet: kvC24, lengdeMm: R(q - p), prisId: studPris, kategori: 'konstruksjon', merknad: lag ? 'Overlapper hjørnet (forband), skjøter forskjøvet min. 1,2 m fra nedre' : undefined } }))
    })
    // Vindkryss (stålbånd 40×2) i hjørnefeltene, utenpå stenderne.
    const span = Math.min(2400, v.s1 - v.s0 - 200)
    const lukket = (a: number, b: number) => !vApn.some((ap) => b > ap.a - 300 && a < ap.b + 300)
    for (const [a, b] of [[v.s0, v.s0 + span], [v.s1 - span, v.s1]] as Array<[number, number]>) {
      if (!lukket(a, b)) continue
      vindkryssAnt++
      for (const [p0, p1] of [[[a + 40, yStB + 40], [b - 40, yStT - 40]], [[b - 40, yStB + 40], [a + 40, yStT - 40]]] as Array<[P2, P2]>) {
        const poly = stavPoly(p0, p1, 40, 0)
        const ytre = v.ytre
        const base = v.akse === 'x' ? iXY(poly, v.inn < 0 ? ytre : ytre - 2, 2) : { poly, O: [v.inn > 0 ? ytre : ytre + 2, 0, 0] as V3, U: AX.z, V: AX.y, W: AX['-x'], t: 2 }
        leggTil({ pid: `vindkryss-${v.id}-${a}-${p0[0]}`, part: 'beslag', navn: 'Vindkryss (stålbånd)', profil: '40 × 2 mm', ...base, flate: 'metall' })
      }
    }
  }

  // ── Porter, dører og vinduer ──
  for (const a of apninger) {
    const v = vegger.find((w) => w.id === a.vegg)
    if (!v || a.type === 'passasje') continue
    const ut: V3 = v.akse === 'x' ? [0, 0, -v.inn * 0.4] : [-v.inn * 0.4, 0, 0]
    const h = a.y1 - a.y0
    if (a.type === 'port') {
      // Seksjonsport: kjører opp under taket, henger innenfor stenderverket.
      const nP = Math.max(4, Math.round(h / 530))
      const ph = h / nP
      for (let k = 0; k < nP; k++) {
        leggTil({ pid: `port-${a.spec.id}-${k}`, part: 'port', navn: 'Garasjeport (seksjon)', profil: 'sandwich 40 mm', ...veggBoks(v, a.a + 5, a.b - 5, a.y0 + k * ph + 3, a.y0 + (k + 1) * ph - 3, dS + 5, dS + 45), flate: 'port', explode: ut })
      }
    } else if (a.type === 'dor') {
      // Karmen er en ramme – ikke en plate foran dørbladet.
      const karm: Array<[number, number, number, number]> = [[a.a, a.a + 52, a.y0, a.y1], [a.b - 52, a.b, a.y0, a.y1], [a.a + 52, a.b - 52, a.y1 - 52, a.y1]]
      karm.forEach(([p, q, y0, y1], i) => leggTil({ pid: `karm-${a.spec.id}-${i}`, part: 'port', navn: 'Dørkarm', profil: '48 × 98 mm', ...veggBoks(v, p, q, y0, y1, 0, dS), flate: 'tre', darken: 0.75 }))
      leggTil({ pid: `dor-${a.spec.id}`, part: 'port', navn: 'Ytterdør', profil: `${Math.round(a.bredde)} × ${Math.round(h)} mm`, ...veggBoks(v, a.a + 55, a.b - 55, a.y0 + 20, a.y1 - 55, dS - 60, dS - 10), flate: 'port', explode: ut })
    } else {
      // Vindu: karm rundt byggåpningen + glass i midten.
      const kb = 55
      const karm: Array<[number, number, number, number]> = [[a.a, a.a + kb, a.y0, a.y1], [a.b - kb, a.b, a.y0, a.y1], [a.a + kb, a.b - kb, a.y0, a.y0 + kb], [a.a + kb, a.b - kb, a.y1 - kb, a.y1]]
      karm.forEach(([p, q, y0, y1], i) => leggTil({ pid: `karm-${a.spec.id}-${i}`, part: 'port', navn: 'Vinduskarm', profil: 'karm 56 mm', ...veggBoks(v, p, q, y0, y1, 10, dS - 10), flate: 'tre', darken: 0.72 }))
      leggTil({ pid: `glass-${a.spec.id}`, part: 'port', navn: 'Vindusglass', profil: '3-lags', ...veggBoks(v, a.a + kb, a.b - kb, a.y0 + kb, a.y1 - kb, 18, dS - 18), flate: 'akryl', explode: ut })
    }
  }

  // ── Tak (kanonisk, roteres til verden) ──
  const tak: Prisme[] = []
  const tLegg = (p: Omit<Prisme, 'kapp'> & { kapp?: Omit<KappInfo, 'orden'> }) => {
    tak.push({ ...p, kapp: p.kapp ? { ...p.kapp, orden: (ORD[p.navn] ??= orden++) } : undefined } as Prisme)
  }
  const yU = yPlate + hU + loft // overkant undergurt/oppforing = sperregeometriens y = 0
  const xL = -S / 2 // ytterliv lav/venstre bærevegg
  // Overkant takstol-overgurt (tak-referanse) i kanonisk x.
  const yOverkant = (x: number): number => {
    const xl = x - xL
    if (n.type === 'pulttak') return yU + (xl - s) * tan + hO / cos
    const xs = xl <= S / 2 ? xl : S - xl
    return yU + (xs - s) * tan + hO / cos
  }
  const dirO: P2 = [cos, Math.sin(rad(vinkel))]
  const kvT = 'C24 (takstol)'
  const lenO = (poly: P2[], dir: P2) => kappLengde(poly, dir)

  // Omriss overgurt (kanonisk x–y).
  const overV: P2[] =
    n.type === 'pulttak'
      ? (() => {
          // Pulttakstol: sete på undergurten i lav ende, rett overgurt over endestaven og ut i høyt utstikk.
          const b = (x: number) => (x - s) * tan
          const t = (x: number) => b(x) + hO / cos
          const xe = S + oh
          return ([[-oh, t(-oh)], [-oh, b(-oh)], [0, b(0)], [0, 0], [s, 0], [xe, b(xe)], [xe, t(xe)]] as P2[]).map(([x, y]) => [x + xL, y + yU] as P2)
        })()
      : geo.omriss.map(([x, y]) => [x + xL, y + yU] as P2)
  const overH = geo.omriss.map(([x, y]) => [xL + S - x, y + yU] as P2)
  const bunnL = (x: number) => (x - xL - s) * tan + yU
  const bunnR = (x: number) => (xL + S - x - s) * tan + yU
  const midt: P2 = [0, yU + 30]
  const underL = halvplanLinje([xL, bunnL(xL)], [1, tan], [xL + S / 2, yU + 30])
  const underR = halvplanLinje([xL + S, bunnR(xL + S)], [-1, tan], midt)
  const overUG: Halvplan = { a: 0, b: -1, c: -yU }

  interface Stav { navn: string; poly: P2[]; dir: P2 }
  const finkStaver = (hs: number): Stav[] => {
    const Q1: P2 = [xL + S / 4, bunnL(xL + S / 4)]
    const Q2: P2 = [xL + (3 * S) / 4, bunnR(xL + (3 * S) / 4)]
    const T1: P2 = [xL + S / 3, yU]
    const T2: P2 = [xL + (2 * S) / 3, yU]
    const A: P2 = [0, Math.min(bunnL(0), bunnR(0))]
    const mk = (navn: string, p0: P2, p1: P2, ekstra: Halvplan[]): Stav => {
      const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
      return { navn, poly: klippAlle(stavPoly(p0, p1, hs, 400), [underL, underR, overUG, ...ekstra]), dir: [(p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d] }
    }
    return [
      mk('Takstol – stav ytre', Q1, T1, [{ a: 1, b: 0, c: T1[0] }]),
      mk('Takstol – stav indre', T1, A, [{ a: -1, b: 0, c: -T1[0] }, { a: 1, b: 0, c: A[0] }]),
      mk('Takstol – stav indre', T2, A, [{ a: 1, b: 0, c: T2[0] }, { a: -1, b: 0, c: -A[0] }]),
      mk('Takstol – stav ytre', Q2, T2, [{ a: -1, b: 0, c: -T2[0] }]),
    ]
  }
  const pultStaver = (hs: number): Stav[] => {
    const nf = Math.max(2, Math.ceil(S / 1500 - 1e-9))
    const ut: Stav[] = []
    const xs = Array.from({ length: nf + 1 }, (_, i) => xL + (i * S) / nf)
    const vx = (i: number) => (i === nf ? xL + S - hs / 2 : xs[i]) // endestaven i liv med høy vegg
    for (let i = 1; i <= nf; i++) {
      const x = vx(i)
      const p0: P2 = [x, yU]
      const p1: P2 = [x, bunnL(x) + 200]
      ut.push({ navn: i === nf ? 'Takstol – endestav' : 'Takstol – stav loddrett', poly: klippAlle(stavPoly(p0, p1, hs, 300), [underL, overUG, { a: 1, b: 0, c: xL + S }]), dir: [0, 1] })
    }
    for (let i = 1; i < nf; i++) {
      const p0: P2 = [vx(i), bunnL(vx(i))]
      const p1: P2 = [vx(i + 1), yU]
      const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
      ut.push({ navn: 'Takstol – diagonal', poly: klippAlle(stavPoly(p0, p1, hs, 400), [underL, overUG, { a: -1, b: 0, c: -(vx(i) + hs / 2) }, { a: 1, b: 0, c: vx(i + 1) - hs / 2 }]), dir: [(p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d] })
    }
    return ut
  }
  const gavlStaver = (hs: number): Stav[] => {
    // Gavltakstol: loddrette gavlstendere c/c 600 i stedet for W-staver (står på gavlveggen).
    const ut: Stav[] = []
    const xs: number[] = []
    if (n.type === 'pulttak') for (let x = xL + 600; x < xL + S - 300; x += 600) xs.push(x)
    else for (let x = 0; x < S / 2 - 300; x += 600) { xs.push(x); if (x > 0) xs.push(-x) }
    for (const x of xs) {
      const p0: P2 = [x, yU]
      const p1: P2 = [x, yU + S]
      const halv: Halvplan[] = n.type === 'pulttak' ? [underL, overUG] : x === 0 ? [overUG, underL, underR] : [overUG, x < 0 ? underL : underR]
      const poly = klippAlle(stavPoly(p0, p1, hs, 0), halv)
      if (poly.length >= 3 && Math.max(...poly.map((p) => p[1])) - yU > 200) ut.push({ navn: 'Gavlstender (takstol)', poly, dir: [0, 1] })
    }
    if (n.type === 'pulttak') ut.push(...pultStaver(hs).filter((st) => st.navn === 'Takstol – endestav'))
    return ut
  }
  // Delene i takets eget koordinatsystem: raftesiden de står på og bredden de dekker.
  const kilDeler = dels.filter(() => !n.flatt).map((d) => {
    const midt = (d.s0 + d.s1) / 2
    const [xc, zc] = d.langsZ ? tilKanon(rot, d.feste, midt) : tilKanon(rot, midt, d.feste)
    return { d, sx: (xc < 0 ? -1 : 1) as 1 | -1, zc, W: d.s1 - d.s0, za: zc - (d.s1 - d.s0) / 2, zb: zc + (d.s1 - d.s0) / 2 }
  })
  /** Takutstikket stopper der en del møter hovedtaket. Avstand utenfor vegglivet ved z. */
  const utstikkVed = (z: number, sx: 1 | -1) =>
    Math.min(oh, ...kilDeler.filter((k) => k.sx === sx).map((k) => Math.max(0, k.za - z - T, z - k.zb - T)))
  const kortHale = (poly: P2[], z: number, sx: 1 | -1): P2[] => {
    const u = utstikkVed(z, sx)
    return u >= oh ? poly : klippAlle(poly, [{ a: sx, b: 0, c: S / 2 + u }])
  }
  const leggTakstol = (z: number, i: string, lag: number, gavl: boolean, ts0: TakstolResultat) => {
    const vHale = n.type === 'saltak' ? kortHale(overV, z, -1) : overV
    const hHale = n.type === 'saltak' ? kortHale(overH, z, 1) : overH
    // Kompakttak: bare sperra, ingen undergurt, staver eller spikerplater.
    if (n.flatt) {
      for (let l = 0; l < lagF; l++) tLegg({ pid: lagF > 1 ? `sperre-${i}-${l}` : `sperre-${i}`, part: 'spaer', navn: 'Takbjelke (flatt tak)', profil: pr(48, hO), ...iXY(overV, z - (lagF * T) / 2 + l * T, T), flate: 'tre', explode: [0, 0.5, 0], kapp: { kvalitet: kvT, lengdeMm: lenO(overV, dirO), prisId: `bjelke-48x${hO}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, merknad: `Fuglemunn sete ${Math.round(s)} mm på toppsvilla; fall ${fmt(vinkel, 1)}° til avrenning${lagF > 1 ? '; to bjelker spikres sammen c/c 300' : ''}` } })
      // Stubbstendere fra toppsvill til bjelke i begge ender – de lager fallet.
      for (const [xa, xb] of [[xL, xL + dS], [xL + S - dS, xL + S]]) {
        const [ya, yb] = [Math.max(yPlate, xa === xL ? yU : bunnL(xa)), Math.max(yPlate, xa === xL ? yU : bunnL(xb))]
        if (yb - yPlate < 12) continue
        for (let l = 0; l < lagF; l++) tLegg({ pid: `stubb-${i}-${xa === xL ? 'l' : 'h'}-${l}`, part: 'konstruksjon', navn: 'Stubbstender under takbjelke', profil: studProfil, ...iXY([[xa, yPlate], [xb, yPlate], [xb, yb], [xa, ya]], z - (lagF * T) / 2 + l * T, T), flate: 'tre', darken: 0.84, kapp: { kvalitet: kvC24, lengdeMm: R(yb - yPlate), prisId: studPris, kategori: 'konstruksjon', merknad: 'Bærer takbjelken og lager fallet; festes med vinkelbeslag' } })
      }
      return
    }
    const hu = hU
    const hs = ts0.stav.valgt.h
    const ex: V3 = [0, 0.5, 0]
    const staver = gavl ? gavlStaver(hs) : n.type === 'pulttak' ? pultStaver(hs) : finkStaver(hs)
    for (let l = 0; l < lag; l++) {
      const z0 = z - (lag * T) / 2 + l * T
      const kv = lag > 1 ? `${kvT} – bæretakstol ${lag} lag` : kvT
      if (n.type === 'pulttak') tLegg({ pid: `ts-${i}-${l}-ov`, part: 'spaer', navn: 'Takstol – overgurt', profil: pr(48, hO), ...iXY(overV, z0, T), flate: 'tre', explode: ex, kapp: { kvalitet: kv, lengdeMm: lenO(overV, dirO), prisId: `bjelke-48x${hO}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt' }, merknad: `Sete ${Math.round(s)} mm på undergurt i begge ender` } })
      else {
        tLegg({ pid: `ts-${i}-${l}-ov`, part: 'spaer', navn: 'Takstol – overgurt', profil: pr(48, hO), ...iXY(vHale, z0, T), flate: 'tre', explode: ex, kapp: { kvalitet: kv, lengdeMm: lenO(vHale, dirO), prisId: `bjelke-48x${hO}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt raft' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt møne' }, merknad: `Sete ${Math.round(s)} mm på undergurt, hæl ${Math.round(geo.fuglemunn.haelMm)} mm` } })
        tLegg({ pid: `ts-${i}-${l}-oh`, part: 'spaer', navn: 'Takstol – overgurt', profil: pr(48, hO), ...iXY(hHale, z0, T), flate: 'tre', explode: ex, kapp: { kvalitet: kv, lengdeMm: lenO(hHale, [-dirO[0], dirO[1]]), prisId: `bjelke-48x${hO}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt raft' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt møne' }, merknad: `Sete ${Math.round(s)} mm på undergurt, hæl ${Math.round(geo.fuglemunn.haelMm)} mm` } })
      }
      tLegg({ pid: `ts-${i}-${l}-ug`, part: 'spaer', navn: 'Takstol – undergurt', profil: pr(48, hu), ...iXY(rekt(xL, yPlate, xL + S, yPlate + hu), z0, T), flate: 'tre', darken: 0.95, explode: ex, kapp: { kvalitet: kv, lengdeMm: R(S), prisId: `bjelke-48x${hu}`, kategori: 'konstruksjon' } })
      staver.forEach((st, k) => {
        if (st.poly.length < 3) return
        const [va, vb] = kappVinkler(st.poly, st.dir)
        tLegg({ pid: `ts-${i}-${l}-s${k}`, part: 'spaer', navn: st.navn, profil: pr(48, hs), ...iXY(st.poly, z0, T), flate: 'tre', darken: 0.92, explode: ex, kapp: { kvalitet: kv, lengdeMm: lenO(st.poly, st.dir), prisId: `bjelke-48x${hs}`, kategori: 'konstruksjon', endeA: { vinkel: va, type: 'gjaering' }, endeB: { vinkel: vb, type: 'gjaering' } } })
      })
    }
    // Spikerplater i knutepunktene (ytre lag, begge sider).
    const pkt: P2[] = n.type === 'pulttak' ? [[xL + 80, yU - hu / 2], [xL + S - 80, yU - hu / 2 + 60]] : [[xL + 80, yU - hu / 2], [xL + S - 80, yU - hu / 2], [0, Math.min(bunnL(0), bunnR(0)) + 30]]
    if (!gavl && n.type !== 'pulttak') pkt.push([xL + S / 4, bunnL(xL + S / 4)], [xL + (3 * S) / 4, bunnR(xL + (3 * S) / 4)], [xL + S / 3, yU], [xL + (2 * S) / 3, yU])
    pkt.forEach(([px, py], k) => {
      for (const side of [-1, 1]) {
        const zz = side < 0 ? z - (lag * T) / 2 - 1 : z + (lag * T) / 2
        tLegg({ pid: `pl-${i}-${k}-${side}`, part: 'beslag', navn: 'Spikerplate', profil: '100 × 200 mm', ...iXY(rekt(px - 60, py - 60, px + 60, py + 60), zz, 1), flate: 'metall', explode: ex })
      }
    })
  }

  if (n.type !== 'valmtak') {
    takPosZ.forEach((z, i) => leggTakstol(z, `${i}`, 1, (i === 0 && !tv) || i === takPosZ.length - 1, takstol!)) // i en del er innerste takstol åpen inn mot resten
  } else {
    const vd = valmData!
    takPosZ.forEach((z, i) => {
      const erGirder = pyramide || Math.abs(Math.abs(z) - vd.gz) < 1
      leggTakstol(z, `${i}`, erGirder ? girderLag : 1, false, erGirder ? bæretakstol! : takstol!)
    })
  }

  // ── Valm: oppforing, grat, kongesperre, skiftesperrer ──
  let skifteGeo: SperreGeometri | undefined
  if (n.type === 'valmtak') {
    const vd = valmData!
    const gTv = grat!.valgt
    const tG = gTv.b * gTv.antall
    // Oppforing (48 × hU) på toppsvilla der valmen bærer – samme høyde som takstolenes undergurt.
    const oppf = (x0: number, z0: number, x1: number, z1: number, id: string) => {
      const L = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0))
      tLegg({ pid: `oppforing-${id}`, part: 'spaer', navn: 'Oppforing (raftebjelke)', profil: pr(48, hU), ...boks([Math.min(x0, x1), yPlate, Math.min(z0, z1)], [Math.max(x0, x1), yU, Math.max(z0, z1)]), flate: 'tre', darken: 0.9, kapp: { kvalitet: kvC24, lengdeMm: R(L), prisId: `bjelke-48x${hU}`, kategori: 'konstruksjon', merknad: 'Høykant på toppsvilla, i liv med ytterveggen; skjøt over stender' } })
    }
    for (const sz of [-1, 1]) {
      // Endevegg (hele bredden) og langvegger fra hjørnet inn til bæretakstolen.
      oppf(-S / 2, sz * (Lr / 2) - (sz > 0 ? T : 0), S / 2, sz * (Lr / 2) + (sz < 0 ? T : 0), `ende${sz}`)
      for (const sx of [-1, 1]) {
        const zA = sz * (vd.gFace + 1)
        const zB = sz * (Lr / 2 - T)
        oppf(sx * (S / 2) - (sx > 0 ? T : 0), Math.min(zA, zB), sx * (S / 2) + (sx < 0 ? T : 0), Math.max(zA, zB), `lang${sz}${sx}`)
      }
    }
    // Skiftesperre/kongesperre: sperre på oppforing (sete s på 48 mm), utstikk oh.
    skifteGeo = sperreGeometri({ vinkelGrader: vinkel, sperreHoydeMm: hO, svillBreddeMm: T, utstikkMm: oh, topp: { type: 'mone', lopMm: S / 2, moneTykkelseMm: 0 } })
    const s2 = skifteGeo.fuglemunn.seteMm
    const hR = hO
    // Polygon for en sperre fra vegg (d = 0) til d = dEnd (plumb), i (d, y).
    const sperrePoly = (dEnd: number): P2[] => {
      const bunn = (d: number) => (d - s2) * tan + yU
      const topp = (d: number) => bunn(d) + hR / cos
      return [[-oh, topp(-oh)], [-oh, bunn(-oh)], [0, bunn(0)], [0, yU], [s2, yU], [dEnd, bunn(dEnd)], [dEnd, topp(dEnd)]]
    }
    // Sperre i vertikalplan: origo på vegglinja, retning dir (x,z) innover, sentrert på linja.
    const sperre = (navn: string, ox: number, oz: number, dx: number, dz: number, dEnd: number, pid: string, tykk = T, _slices = 1, endeFor?: (w: number) => number) => {
      void _slices
      const U: V3 = [dx, 0, dz]
      const Wv: V3 = [-dz, 0, dx]
      const uC = endeFor ? endeFor(0) : dEnd
      const k = endeFor ? (endeFor(1) - endeFor(-1)) / 2 : 0
      const poly = sperrePoly(uC)
      const O: V3 = [ox - Wv[0] * (tykk / 2), 0, oz - Wv[2] * (tykk / 2)]
      // Kappelengde = lengste punkt (kinnkuttets lange side).
      const kappL = kappLengde(sperrePoly(uC + (Math.abs(k) * tykk) / 2), dirO)
      tLegg({ pid, part: 'spaer', navn, profil: pr(48, hR), poly, O, U, V: AX.y, W: Wv, t: tykk, flate: 'tre', explode: [0, 0.45, 0], skjevEnde: k ? { uFra: uC - 0.5, k } : undefined, kapp: { kvalitet: kvC24, lengdeMm: kappL, prisId: `bjelke-48x${hR}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: 'loddkutt' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: endeFor ? `kinnkutt 45° mot grata (${fmtGrader(valm!.skiftesperreKinnkutt.overkantGrader)} på overkant)` : 'loddkutt mot bæretakstol' }, merknad: `Fuglemunn sete ${Math.round(s2)} mm på oppforing${endeFor ? '; lengde målt til lengste spiss' : ''}` } })
    }
    // Hjelp: avstand d (fra vegg) der en sperre i posisjon e (langs veggen) treffer gratens sideflate.
    // Grat fra hjørnet (e = ±E, d = 0) inn 45°: punkter med |e| = E − d. Sideflaten ligger tG/2·√2 (målt langs veggen) innenfor.
    const dGrat = (eAbs: number, E: number) => E - eAbs - (tG / 2) * Math.SQRT2
    for (const sz of [-1, 1]) {
      const zW = sz * (Lr / 2) // endevegg ytterliv
      // Kongesperre: x = 0, fra endeveggen til bæretakstolens flate.
      const dKonge = Lr / 2 - vd.gFace
      sperre('Kongesperre', 0, zW, 0, -sz, dKonge, `konge${sz}`, kongeT)
      // Skiftesperrer på endeveggen: treffer graten. E = S/2.
      // Skiftesperrene kappes med kinnkutt mot gratens sideflate – modellert som to skiver (½ tykkelse) med hver sin lengde.
      vd.endeX.forEach((x, k) => {
        if (dGrat(Math.abs(x), S / 2) < s2 + 80) return
        sperre('Skiftesperre', x, zW, 0, -sz, 0, `skifte-e${sz}-${k}`, T, 2, (w) => dGrat(Math.abs(x + (sz > 0 ? w : -w)), S / 2))
      })
      // Skiftesperrer på langveggene i valmsonen.
      for (const sx of [-1, 1]) {
        vd.langZ.forEach((zz, k) => {
          const z = sz * zz
          if (dGrat(Math.abs(z), Lr / 2) < s2 + 80) return
          // Langs langveggen er E = Lr/2 (målt fra senter), e = |z|.
          sperre('Skiftesperre', sx * (S / 2), z, -sx, 0, 0, `skifte-l${sz}${sx}-${k}`, T, 2, (w) => dGrat(Math.abs(z + (sx > 0 ? -w : w)), Lr / 2))
        })
      }
      // Gratsperrer fra hjørnene.
      for (const sx of [-1, 1]) {
        const cx = sx * (S / 2)
        const cz = zW
        const ux = -sx / Math.SQRT2
        const uz = -sz / Math.SQRT2
        const beta = Math.atan(tan / Math.SQRT2)
        const tb = Math.tan(beta)
        const cb = Math.cos(beta)
        const drop = valm!.senkingMm
        const hGr = gTv.h
        // Arris (gratlinje) over oppforingens ytterhjørne: y = yTopp0 + u·tanβ, der yTopp0 = takflatens overkant i vegglivet.
        const yTopp0 = yU + (0 - s2) * tan + hR / cos
        const topp = (u: number) => yTopp0 + u * tb - drop
        const bunn = (u: number) => topp(u) - hGr / cb
        // Sete: der bunnlinja krysser oppforingens overkant.
        const uSete = Math.max(0, (yU - bunn(0)) / tb)
        const uTail = -oh * Math.SQRT2
        // Øvre ende mot bæretakstolens flate (eller kongesperras side) – kinnkutt 45°.
        const Wv: V3 = [-uz, 0, ux]
        const xEnd = sx * (kongeT / 2)
        const zEnd = sz * vd.gFace
        const uFor = (w: number) => Math.min((xEnd - cx - w * Wv[0]) / ux, (zEnd - cz - w * Wv[2]) / uz)
        const uC = uFor(0)
        const k = (uFor(1) - uFor(-1)) / 2
        const sete: P2[] = uSete > 1 ? [[0, bunn(0)], [0, yU], [uSete, yU]] : [[0, bunn(0)]]
        // Halen planes ned til samme underkant som sperreendene (raftekassen ligger da plant rundt hjørnet).
        const yHale = yTopp0 - oh * tan - hR / cos
        const polyFor = (ue: number): P2[] => klippAlle([[uTail, topp(uTail)], [uTail, bunn(uTail)], ...sete, [ue, bunn(ue)], [ue, topp(ue)]], [{ a: 0, b: -1, c: -yHale }])
        const kappL = kappLengde(polyFor(uC + (Math.abs(k) * tG) / 2), [cb, Math.sin(beta)])
        const O: V3 = [cx - Wv[0] * (tG / 2), 0, cz - Wv[2] * (tG / 2)]
        tLegg({ pid: `grat-${sz}${sx}`, part: 'spaer', navn: 'Gratsperre', profil: gTv.materiale.startsWith('GL') ? gTv.profil : pr(gTv.b, gTv.h), poly: polyFor(uC), O, U: [ux, 0, uz], V: AX.y, W: Wv, t: tG, flate: 'tre', darken: 0.9, explode: [0, 0.55, 0], skjevEnde: { uFra: uC - 0.5, k }, kapp: { kvalitet: gTv.materiale.startsWith('GL') ? 'GL30c' : kvC24, lengdeMm: kappL, prisId: gTv.pris ?? `limtre-${gTv.b}x${gTv.h}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(((beta * 180) / Math.PI) * 10) / 10, type: 'gjaering', merknad: 'loddkutt hale' }, endeB: { vinkel: Math.round(((beta * 180) / Math.PI) * 10) / 10, type: 'gjaering', merknad: `kinnkutt 45° mot bæretakstol (${fmtGrader(valm!.gratKinnkutt.overkantGrader)} på overkant)` }, merknad: `${gTv.antall > 1 ? `${gTv.antall} lag spikret sammen. ` : ''}Senkes ${Math.round(drop)} mm så overkanten ligger i takflatene; halen planes vannrett i flukt med sperreendene; lengde målt til lengste spiss` } })
      }
    }
  }

  // ── Takflater: tekking/lekter, raftebord, vindski, renner (kanonisk) ──
  // Takflate i et skråplan: origo på vegglinja (ytterliv) i takflatens overkant, U langs raftet, V opp langs fallet, W normal ut.
  interface Flate { baer?: number[]; navn: string; O: V3; U: V3; Vs: V3; Wn: V3; poly: P2[]; e0: number; e1: number; dMin: number; dMaks: number; renne: boolean; egen: string }
  const flater2: Flate[] = []
  const yTopp0 = yOverkant(xL) - (n.type === 'pulttak' ? 0 : 0) + (0 - 0)
  void yTopp0
  const yRef = yU - s * tan + hO / cos // overkant sperre i vegglivet
  const ohG = Math.min(oh, 400) // gavlutstikk
  const lagFlate = (navn: string, ox: number, oz: number, ex: number, ez: number, dx: number, dz: number, e0: number, e1: number, dMaks: number, valmKant: boolean, renne: boolean, egen: string, hoyKant = false) => {
    const U: V3 = [ex, 0, ez]
    const Vs: V3 = [dx * cos, Math.sin(rad(vinkel)), dz * cos]
    const Wn: V3 = [-dx * Math.sin(rad(vinkel)), cos, -dz * Math.sin(rad(vinkel))]
    const v = (d: number) => d / cos
    const dMin = -oh
    let poly: P2[]
    if (valmKant) {
      // Trapes/trekant begrenset av gratene: |e| ≤ E − d, E = halv lengde ved vegglivet.
      const E = (e1 - e0) / 2
      const em = (e0 + e1) / 2
      const pts: P2[] = [[em - E - oh, v(dMin)], [em + E + oh, v(dMin)]]
      if (E - dMaks > 1) pts.push([em + E - dMaks, v(dMaks)], [em - E + dMaks, v(dMaks)])
      else pts.push([em, v(E)])
      poly = pts
    } else {
      poly = rekt(e0 - ohG, v(dMin), e1 + ohG, v(dMaks + (hoyKant ? oh : 0)))
    }
    flater2.push({ navn, O: [ox, yRef, oz], U, Vs, Wn, poly, e0, e1, dMin, dMaks, renne, egen })
  }
  if (n.type === 'saltak') {
    lagFlate('v', xL, 0, 0, 1, 1, 0, -Lr / 2, Lr / 2, S / 2, false, true, 'v')
    lagFlate('h', -xL, 0, 0, -1, -1, 0, -Lr / 2, Lr / 2, S / 2, false, true, 'h')
  } else if (n.type === 'pulttak') {
    lagFlate('p', xL, 0, 0, 1, 1, 0, -Lr / 2, Lr / 2, S, false, true, 'p', true)
  } else {
    lagFlate('lv', xL, 0, 0, 1, 1, 0, -Lr / 2, Lr / 2, S / 2, true, true, 'lv')
    lagFlate('lh', -xL, 0, 0, -1, -1, 0, -Lr / 2, Lr / 2, S / 2, true, true, 'lh')
    lagFlate('ef', 0, Lr / 2, -1, 0, 0, -1, -S / 2, S / 2, S / 2, true, true, 'ef')
    lagFlate('eb', 0, -Lr / 2, 1, 0, 0, 1, -S / 2, S / 2, S / 2, true, true, 'eb')
  }
  // Delenes takflater går inn over hovedtaket til kilrenna. e måles langs raftet, t = utover.
  const raft: Array<{ f: Flate; e0: number; e1: number; ext0: number; ext1: number; sf0: number; sf1: number; id: string }> = []
  for (const f of flater2) {
    const sx = f.egen === 'v' ? -1 : 1
    const her = n.type === 'saltak' ? kilDeler.filter((k) => k.sx === sx).map((k) => {
      const [a, b] = [k.za * f.U[2], k.zb * f.U[2]]
      return [Math.min(a, b), Math.max(a, b)] as [number, number]
    }).sort((p, q) => p[0] - q[0]) : []
    if (!her.length) { raft.push({ f, e0: f.e0, e1: f.e1, ext0: ohG, ext1: ohG, sf0: f.e0, sf1: f.e1, id: f.egen }); continue }
    // Raften går bare der det ikke står en del.
    let a = f.e0
    let ext0 = ohG
    her.forEach(([p, q], i) => {
      if (p - a > oh + 100) raft.push({ f, e0: a, e1: p - oh, ext0, ext1: 0, sf0: a - (ext0 ? 0 : oh), sf1: p, id: `${f.egen}${i || ''}` })
      a = q + oh
      ext0 = 0
    })
    if (f.e1 - a > 100) raft.push({ f, e0: a, e1: f.e1, ext0: 0, ext1: ohG, sf0: a - oh, sf1: f.e1, id: `${f.egen}s` })
    // Innhakk i takflaten der delens tak tar over utstikket.
    const v = (d2: number) => d2 / cos
    const eMin = f.e0 - ohG
    const eMaks = f.e1 + ohG
    const kant: P2[] = [[eMin, v(-oh)]]
    for (const [p, q] of her) {
      if (p - oh <= eMin) kant.splice(0, kant.length, [eMin, v(eMin - p)])
      else kant.push([p - oh, v(-oh)])
      kant.push([p, 0], [q, 0])
      if (q + oh >= eMaks) kant.push([eMaks, v(q - eMaks)])
      else kant.push([q + oh, v(-oh)])
    }
    if (her[her.length - 1][1] + oh < eMaks) kant.push([eMaks, v(-oh)])
    f.poly = [...kant, [eMaks, v(f.dMaks)], [eMin, v(f.dMaks)]]
  }
  for (const k of kilDeler) {
    const id = k.d.spec.id
    const baer = delTakene.get(id)!.takPosZ.map((z) => z + k.d.U / 2)
    for (const [side, oz, dz] of [['a', k.za, 1], ['b', k.zb, -1]] as Array<['a' | 'b', number, 1 | -1]>) {
      lagFlate(`${id}${side}`, k.sx * (S / 2), oz, dz, 0, 0, dz, 0, k.d.U, k.W / 2, false, true, `${id}${side}`)
      const f = flater2[flater2.length - 1]
      const g = k.sx * dz // e = g·t
      const v = (d2: number) => d2 / cos
      const pts: P2[] = [[oh, v(-oh)], [k.d.U + ohG, v(-oh)], [k.d.U + ohG, v(k.W / 2)], [-k.W / 2, v(k.W / 2)]]
      f.poly = pts.map(([t, y]) => [g * t, y] as P2)
      if (g < 0) f.poly.reverse()
      f.baer = [...baer, ...Array.from({ length: Math.floor(k.W / 2 / (cc * 1000)) }, (_, i) => -(i + 1) * cc * 1000)].map((t) => g * t).sort((p, q) => p - q)
      const [e0, e1] = g > 0 ? [oh, k.d.U] : [-k.d.U, -oh]
      f.e0 = Math.min(g * 0, g * k.d.U)
      f.e1 = Math.max(g * 0, g * k.d.U)
      raft.push({ f, e0, e1, ext0: g > 0 ? 0 : ohG, ext1: g > 0 ? ohG : 0, sf0: f.e0, sf1: f.e1, id: f.egen })
    }
  }
  // Posisjoner (e langs raftet) der lekter kan skjøtes: takstoler/sperrer under flaten.
  const bæreE = (f: Flate): number[] => {
    if (f.baer) return f.baer
    const langsZ = Math.abs(f.U[2]) > 0.5
    const pos = langsZ ? [...takPosZ, ...(valmData ? [...valmData.langZ, ...valmData.langZ.map((z) => -z)] : [])] : valmData ? [0, ...valmData.endeX] : []
    return pos.map((q) => q * (langsZ ? f.U[2] : f.U[0])).sort((a2, b2) => a2 - b2)
  }
  const tekkeFarge = n.tekke === 'stal' ? 0x3d4146 : n.tekke === 'takpapp' ? 0x2e2e30 : 0x3f3a36
  let lektLm = 0
  for (const f of flater2) {
    const base = { O: f.O, U: f.U, V: f.Vs, W: f.Wn }
    if (papp(n.tekke)) {
      tLegg({ pid: `kryssfiner-${f.egen}`, part: 'tak', navn: 'Takplate 18 mm kryssfiner', profil: '18 mm', poly: f.poly, ...base, t: PLY, flate: 'plate', explode: [0, 1.0, 0] })
      tLegg({ pid: `tekke-${f.egen}`, part: 'tak', navn: n.tekkeNavn, profil: 'tekking', poly: f.poly, O: [f.O[0] + f.Wn[0] * PLY, f.O[1] + f.Wn[1] * PLY, f.O[2] + f.Wn[2] * PLY], U: f.U, V: f.Vs, W: f.Wn, t: 6, flate: 'tekke', farge: tekkeFarge, explode: [0, 1.2, 0] })
    } else {
      // Lekter 48×48 c/c ≤ 600 parallelt med raftet, klippet mot gratene.
      const vs = f.poly.map((p) => p[1])
      const v0 = Math.min(...vs)
      const v1 = Math.max(...vs)
      const nL = Math.max(2, Math.ceil((v1 - v0 - LEKT) / 600 - 1e-9) + 1)
      for (let j = 0; j < nL; j++) {
        const va = v0 + 10 + (j * (v1 - v0 - LEKT - 20)) / (nL - 1)
        const es = f.poly.map((p) => p[0])
        // Hovedflaten med innhakk er ikke konveks: rekkene under vegglivet deles rundt delene.
        const hakk = f.poly.length > 4 && !f.baer
        const rader = !hakk
          ? [klippAlle(rekt(Math.min(...es) - 10, va, Math.max(...es) + 10, va + LEKT), polyHalvplan(f.poly))]
          : va + LEKT > 0
            ? [rekt(Math.min(...es), va, Math.max(...es), va + LEKT)]
            : raft.filter((r) => r.f === f).map((r) => rekt(r.e0 - r.ext0, va, r.e1 + r.ext1, va + LEKT))
        for (const [rad2, lekt] of rader.entries()) {
        if (lekt.length < 3) continue
        // Skjøt midt på takstol/sperre når lekta blir lengre enn lagerlengden.
        const eLo = Math.min(...lekt.map((p) => p[0]))
        const eHi = Math.max(...lekt.map((p) => p[0]))
        const kutt: number[] = []
        let e = eLo
        while (eHi - e > STOKK) {
          const kand = bæreE(f).filter((q) => q - e <= STOKK && q > e + 600)
          const nx = kand[kand.length - 1 - (j % 2)] ?? kand[kand.length - 1] ?? e + STOKK
          kutt.push(nx)
          e = nx
        }
        const grenser = [eLo - 1, ...kutt, eHi + 1]
        for (let q = 0; q < grenser.length - 1; q++) {
          const bit = klippAlle(lekt, [{ a: -1, b: 0, c: -grenser[q] }, { a: 1, b: 0, c: grenser[q + 1] }])
          if (bit.length < 3) continue
          const [va2, vb2] = kappVinkler(bit, [1, 0])
          const L = kappLengde(bit, [1, 0])
          lektLm += L
          tLegg({ pid: rad2 ? `lekt-${f.egen}-${j}-${q}-${rad2}` : `lekt-${f.egen}-${j}-${q}`, part: 'tak', navn: 'Taklekt', profil: pr(48, 48), poly: bit, ...base, t: LEKT, flate: 'tre', darken: 0.85, explode: [0, 0.8, 0], kapp: { kvalitet: kvC24, lengdeMm: L, prisId: 'taklekt-48x48', kategori: 'tak', endeA: { vinkel: va2 }, endeB: { vinkel: vb2 }, merknad: kutt.length ? 'Skjøt midt på takstol' : undefined } })
        }
        }
      }
      tLegg({ pid: `tekke-${f.egen}`, part: 'tak', navn: n.tekkeNavn, profil: 'tekking', poly: f.poly, O: [f.O[0] + f.Wn[0] * LEKT, f.O[1] + f.Wn[1] * LEKT, f.O[2] + f.Wn[2] * LEKT], U: f.U, V: f.Vs, W: f.Wn, t: 8, flate: 'tekke', farge: tekkeFarge, explode: [0, 1.2, 0] })
    }
  }
  const dekke = papp(n.tekke) ? PLY + 6 : LEKT + 8
  // Raftekasse (soffitt) under de laveste sperreendene, raftebord høyt nok til å dekke den.
  const hipDyp = 0 // gratens hale planes til sperrenes underkant
  const fasciaH = (topp: number, bunn: number) => [VS_H, 198, 223].find((h) => topp - h <= bunn + 1) ?? 223
  const fToppLav = yRef - oh * tan + (papp(n.tekke) ? PLY : 0)
  const ySoff = Math.min(fToppLav - VS_H + 10, yRef - oh * tan - Math.max(hO / cos, hipDyp) - 14)
  const fHLav = fasciaH(fToppLav, ySoff - 0)
  const fToppHoy = yRef + (S + oh) * tan + dekke + 10
  const ySoffH = Math.min(fToppHoy - VS_H + 10, yRef + S * tan - hO / cos - 14)
  const fHHoy = fasciaH(fToppHoy, ySoffH)
  const enBygning = dels.length > 0 && n.flatt // parapet hele veien rundt – ingen raft, vindski eller utvendig renne
  // Raftebord på sperreendene langs raftet (alle flater med renne), og vindski på gavler.
  let renner = 0
  let renneLm = 0
  for (const { f, e0: re0, e1: re1, ext0, ext1, id: raftId } of enBygning ? [] : n.type === 'valmtak' || n.type === 'pulttak' ? flater2.map((f) => ({ f, e0: f.e0, e1: f.e1, ext0: 0, ext1: 0, id: f.egen })) : raft) {
    const lang = n.type !== 'valmtak' || f.egen === 'lv' || f.egen === 'lh'
    // Raftebord: loddrett bord i plan d = −oh, fra overkant sperre ned VS_H.
    const yTail = yRef + -oh * tan
    const ext = n.type === 'valmtak' ? (lang ? VS_T : -0) : ohG
    const e0 = re0 - (n.type === 'valmtak' ? oh : 0) - (n.type === 'saltak' ? ext0 : ext)
    const e1 = re1 + (n.type === 'valmtak' ? oh : 0) + (n.type === 'saltak' ? ext1 : ext)
    const ox = f.O[0] + -f.Wn[0] * 0 + (f.Vs[0] / cos) * -oh
    const oz = f.O[2] + (f.Vs[2] / cos) * -oh
    const nx = f.Vs[0] / cos
    const nz = f.Vs[2] / cos
    const rb: Prisme = { pid: `raftebord-${raftId}`, part: 'tak', navn: 'Raftebord', profil: pr(VS_T, fHLav), poly: rekt(e0, fToppLav - fHLav, e1, fToppLav), O: [ox, 0, oz], U: f.U, V: AX.y, W: [-nx, 0, -nz], t: VS_T, flate: 'tre', darken: 0.78, explode: [0, 0.9, 0] }
    tLegg({ ...rb, kapp: { kvalitet: 'Grunnet gran', lengdeMm: R(e1 - e0), prisId: fHLav > VS_H ? 'vindskibord-22x198' : 'vindskibord-22x148', kategori: 'tak', merknad: e1 - e0 > STOKK ? 'Skjøtes med 45° skrå skjøt over sperre' : n.type === 'valmtak' ? 'Gjæres 45° i hjørnene' : undefined } })
    if (n.type === 'pulttak') {
      // Høy raft: raftebord på høy ende.
      const dH = S + oh
      const ox2 = f.O[0] + nx * dH
      const oz2 = f.O[2] + nz * dH
      tLegg({ pid: `raftebord-hoy`, part: 'tak', navn: 'Raftebord', profil: pr(VS_T, fHHoy), poly: rekt(e0, fToppHoy - fHHoy, e1, fToppHoy), O: [ox2, 0, oz2], U: f.U, V: AX.y, W: [nx, 0, nz], t: VS_T, flate: 'tre', darken: 0.78, explode: [0, 0.9, 0], kapp: { kvalitet: 'Grunnet gran', lengdeMm: R(e1 - e0), prisId: fHHoy > VS_H ? 'vindskibord-22x198' : 'vindskibord-22x148', kategori: 'tak' } })
    }
    if (f.renne) {
      // Takrenne 125 mm i plan utenfor raftebordet.
      const gl = n.type === 'valmtak' && !lang ? e1 - e0 - 2 * 140 : e1 - e0 + 2 * VS_T
      const ge0 = n.type === 'valmtak' && !lang ? e0 + 140 : e0 - VS_T
      const halv: P2[] = []
      const dc = -VS_T - 66
      const yr = yTail - 30
      for (let k = 0; k <= 8; k++) {
        const a = Math.PI + (k * Math.PI) / 8
        halv.push([dc + 62 * Math.cos(a), yr + 62 * Math.sin(a)])
      }
      for (let k = 8; k >= 0; k--) {
        const a = Math.PI + (k * Math.PI) / 8
        halv.push([dc + 58 * Math.cos(a), yr + 58 * Math.sin(a)])
      }
      // Profil i (d, y) – ekstrudert langs raftet (U).
      const Wd: V3 = [nx, 0, nz]
      const Or: V3 = [ox + f.U[0] * ge0, 0, oz + f.U[2] * ge0]
      tLegg({ pid: `renne-${raftId}`, part: 'tak', navn: 'Takrenne 125 mm', profil: 'stål', poly: halv, O: Or, U: Wd, V: AX.y, W: f.U, t: gl, flate: 'metall', farge: 0x3c4046, explode: [0, 0.7, 0] })
      renner++
      renneLm += gl
      if (lang) {
        // Nedløp ved ene enden.
        // Nedløpet står ved den ytre enden, ikke inne i innerhjørnet.
        const pe = kilDeler.length && n.type === 'saltak' && !ext0 && ext1 ? ge0 + gl - 130 : ge0 + 130
        const px = ox + f.U[0] * pe + nx * dc
        const pz = oz + f.U[2] * pe + nz * dc
        tLegg({ pid: `nedlop-${raftId}`, part: 'tak', navn: 'Nedløp', profil: 'Ø87 stål', ...boks([px - 40, SLAB + 50, pz - 40], [px + 40, yr - 40, pz + 40]), flate: 'metall', farge: 0x3c4046, explode: [0, 0, 0] })
      }
    }
  }
  // Vindski på gavlene (saltak/pult), og vindskisperre under gavlutstikket.
  let vindskiLm = 0
  if (n.type !== 'valmtak' && !enBygning) {
    for (const sz of [-1, 1]) {
      const zs = sz > 0 ? Lr / 2 + ohG : -Lr / 2 - ohG - VS_T
      // Står en del i flukt med gavlen, stopper vindskia der takene møtes.
      const uv = (sx: 1 | -1) => (n.type === 'saltak' ? utstikkVed(sz * (Lr / 2 + ohG), sx) : oh)
      const seg: Array<[number, number]> = n.type === 'saltak' ? [[xL - uv(-1), 0], [0, -xL + uv(1)]] : [[xL - oh, -xL + oh]]
      for (const [x0, x1] of seg) {
        const topp = (x: number) => yOverkant(x) + dekke + 10
        const poly: P2[] = [[x0, topp(x0)], [x1, topp(x1)], [x1, topp(x1) - VS_H / cos], [x0, topp(x0) - VS_H / cos]]
        const stiger = topp(x1) > topp(x0)
        const L = kappLengde(poly, [cos, (stiger ? 1 : -1) * Math.sin(rad(vinkel))])
        vindskiLm += L
        tLegg({ pid: `vindski-${sz}-${x0}`, part: 'tak', navn: 'Vindski', profil: pr(VS_T, VS_H), ...iXY(poly, zs, VS_T), flate: 'tre', darken: 0.8, explode: [0, 0.85, sz * 0.2], kapp: { kvalitet: 'Grunnet gran', lengdeMm: L, prisId: 'vindskibord-22x148', kategori: 'tak', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering', merknad: n.type === 'saltak' ? 'gjæres i mønet' : undefined } } })
        // Vindskisperre (bærer vindskia og takplatene i gavlutstikket).
        const zv = sz > 0 ? Lr / 2 + ohG - T : -Lr / 2 - ohG
        const bunnV = (x: number) => yOverkant(x) - 98 / cos
        const pv: P2[] = [[x0, yOverkant(x0)], [x1, yOverkant(x1)], [x1, bunnV(x1)], [x0, bunnV(x0)]]
        tLegg({ pid: `vindskisperre-${sz}-${x0}`, part: 'tak', navn: 'Vindskisperre', profil: pr(48, 98), ...iXY(pv, zv, T), flate: 'tre', darken: 0.86, explode: [0, 0.6, sz * 0.15], kapp: { kvalitet: kvC24, lengdeMm: kappLengde(pv, [cos, (stiger ? 1 : -1) * Math.sin(rad(vinkel))]), prisId: 'bjelke-48x98', kategori: 'tak', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, merknad: `Henges i lekter/takplater; stikkere 48×98 flatt over gavltakstolen c/c 1200 ved utstikk > 300 mm` } })
      }
    }
    if (n.type === 'saltak' && n.tekke === 'stal') {
      const ym = yOverkant(0) + dekke
      tLegg({ pid: 'monebeslag', part: 'tak', navn: 'Mønebeslag', profil: 'stål', poly: [[-160, ym - 160 * tan + 2], [0, ym + 8], [160, ym - 160 * tan + 2], [160, ym - 160 * tan + 8], [0, ym + 14], [-160, ym - 160 * tan + 8]], O: [0, 0, -Lr / 2 - ohG - 30], U: AX.x, V: AX.y, W: AX.z, t: Lr + 2 * ohG + 60, flate: 'metall', farge: 0x3d4146, explode: [0, 1.25, 0] })
    }
  }
  // Raftekasse (soffitt) under utstikket langs raftene.
  for (const { f, sf0, sf1, id: raftId } of n.type === 'saltak' ? raft : flater2.map((f) => ({ f, sf0: f.e0, sf1: f.e1, id: f.egen }))) {
    if (enBygning || (n.type === 'pulttak' && f.egen !== 'p')) continue
    const lang = n.type !== 'valmtak' || f.egen === 'lv' || f.egen === 'lh'
    const nx = f.Vs[0] / cos
    const nz = f.Vs[2] / cos
    const e0 = sf0 - (n.type === 'valmtak' && lang ? oh : 0)
    const e1 = sf1 + (n.type === 'valmtak' && lang ? oh : 0)
    const poly: P2[] = n.type === 'valmtak' ? (lang ? [[e0, -oh], [e1, -oh], [e1 - oh, 0], [e0 + oh, 0]] : [[e0 - oh, -oh], [e1 + oh, -oh], [e1, 0], [e0, 0]]) : rekt(e0, -oh, e1, 0)
    // poly i (e, d) – horisontalt plan.
    const O: V3 = [f.O[0], ySoff, f.O[2]]
    tLegg({ pid: `soffitt-${raftId}`, part: 'tak', navn: 'Raftekasse (undertak)', profil: 'panel 12 mm', poly: poly.map(([e, d]) => [e, d] as P2), O, U: f.U, V: [nx, 0, nz], W: AX.y, t: 12, flate: 'tre', darken: 0.92, explode: [0, 0.6, 0] })
    if (n.type === 'pulttak') {
      const dH = S
      const ySH = ySoffH
      tLegg({ pid: `soffitt-hoy`, part: 'tak', navn: 'Raftekasse (undertak)', profil: 'panel 12 mm', poly: rekt(e0, dH, e1, dH + oh), O: [f.O[0], ySH, f.O[2]], U: f.U, V: [nx, 0, nz], W: AX.y, t: 12, flate: 'tre', darken: 0.92, explode: [0, 0.6, 0] })
    }
  }

  // ── Saltak på bygningsdelene: takstoler, vindski og kilrammer ──
  for (const k of kilDeler) {
    const id = k.d.spec.id
    const sub = delTakene.get(id)!
    const dx = k.sx * (S / 2 + k.d.U / 2)
    for (const p of sub.deler) {
      const takstolDel = p.pid.startsWith('ts-') || p.pid.startsWith('pl-')
      if (!takstolDel && !p.pid.startsWith('vindski-1-') && !p.pid.startsWith('vindskisperre-1-')) continue
      let q = p
      if (p.navn === 'Takstol – overgurt') {
        // Halen på de innerste takstolene stopper i kilrenna.
        const t = p.O[2] + p.t / 2 + k.d.U / 2
        if (t < oh) {
          const poly = klippAlle(p.poly, [{ a: 1, b: 0, c: k.W / 2 + t }, { a: -1, b: 0, c: k.W / 2 + t }])
          q = { ...p, poly, kapp: p.kapp ? { ...p.kapp, lengdeMm: Math.min(p.kapp.lengdeMm, Math.max(lenO(poly, dirO), lenO(poly, [-dirO[0], dirO[1]]))) } : undefined }
        }
      }
      const r = roterY(q, k.sx > 0 ? 1 : 3)
      const kappInfo = q.kapp ? { ...q.kapp } : undefined
      if (kappInfo) delete (kappInfo as Partial<KappInfo>).orden
      tLegg({ ...r, pid: p.pid.replace(/^([a-z]+)-/, `$1-${id}-`), O: [r.O[0] + dx, r.O[1], r.O[2] + k.zc], kapp: kappInfo })
    }
    // Kilrammer: små takstoler som står på hovedtakets undertak og former
    // delens tak inn til kilrenna. Hovedtakstolene under går ubrutt.
    const oppaa = (papp(n.tekke) ? PLY + 6 : LEKT) / cos
    const ty = (q: number) => yRef + q * tan
    for (let i = 1; ; i++) {
      const m0 = i * cc * 1000 - T
      const base = yRef + (m0 + T) * tan + oppaa
      const qBase = (base - yRef) / tan
      const halv = k.W / 2 - qBase
      if (halv < 120) break
      const x0 = k.sx < 0 ? xL + m0 : -xL - m0 - T
      const midt: P2 = [k.zc, base + 1]
      const uA = halvplanLinje([k.za, ty(0)], [1, tan], midt)
      const uB = halvplanLinje([k.zb, ty(0)], [-1, tan], midt)
      const kapp = (navn: string, poly: P2[], dir: P2, del: string, h = 98) => {
        if (poly.length < 3) return
        const [va, vb] = kappVinkler(poly, dir)
        tLegg({ pid: `kil-${id}-${i}-${del}`, part: 'spaer', navn, profil: pr(48, h), ...iZY(poly, x0, T), flate: 'tre', darken: 0.94, explode: [0, 0.6, 0], kapp: { kvalitet: kvC24, lengdeMm: kappLengde(poly, dir), prisId: 'bjelke-48x98', kategori: 'konstruksjon', endeA: { vinkel: va, type: 'gjaering' }, endeB: { vinkel: vb, type: 'gjaering' }, merknad: 'Står på hovedtakets undertak og skrus ned i takstolene' } })
      }
      const lagt = Math.min(48, halv * tan * 0.4)
      kapp('Kilramme – bunnplanke', klippAlle(rekt(k.za, base, k.zb, base + lagt), [uA, uB]), [1, 0], 'b')
      const over: Halvplan = { a: 0, b: -1, c: -(base + lagt) }
      const hS = 98 / cos
      const nA = halvplanLinje([k.za, ty(0) - hS], [1, tan], [k.za, ty(0)])
      const nB = halvplanLinje([k.zb, ty(0) - hS], [-1, tan], [k.zb, ty(0)])
      const boksA = rekt(k.za, base, k.zc, base + S)
      const boksB = rekt(k.zc, base, k.zb, base + S)
      kapp('Kilramme – sperre', klippAlle(boksA, [uA, nA, over]), dirO, 'a')
      kapp('Kilramme – sperre', klippAlle(boksB, [uB, nB, over]), [-dirO[0], dirO[1]], 'c')
      // Støtte under mønet og c/c ≤ 1200 ned til bunnplanken.
      const topp = ty(k.W / 2) - hS
      if (topp - base - lagt > 150) kapp('Kilramme – stolpe', rekt(k.zc - 24, base + lagt, k.zc + 24, topp - 24 * tan), [0, 1], 's')
    }
    // Kilrennebeslag langs begge kilrennene, i hovedtakets plan.
    const hf = flater2.find((f) => f.egen === (k.sx < 0 ? 'v' : 'h'))!
    const lengde = Math.hypot(k.W / 2 + oh, (k.W / 2 + oh) / cos)
    for (const [kant, retn] of [[k.za, 1], [k.zb, -1]] as Array<[number, 1 | -1]>) {
      const u = hf.U[2]
      const poly = stavPoly([(kant - retn * oh) * u, -oh / cos], [(kant + (retn * k.W) / 2) * u, k.W / 2 / cos], 300)
      const w = dekke + 2
      tLegg({ pid: `kilrenne-${id}-${retn > 0 ? 'a' : 'b'}`, part: 'tak', navn: 'Kilrennebeslag', profil: 'stål', poly, O: [hf.O[0] + hf.Wn[0] * w, hf.O[1] + hf.Wn[1] * w, hf.O[2] + hf.Wn[2] * w], U: hf.U, V: hf.Vs, W: hf.Wn, t: 1, flate: 'metall', farge: 0x3d4146, lengdeCm: lengde / 10, explode: [0, 1.1, 0] })
    }
    if (n.tekke === 'stal') {
      const ym = yRef + (k.W / 2) * tan + dekke
      const L = k.W / 2 + k.d.U + ohG
      tLegg({ pid: `monebeslag-${id}`, part: 'tak', navn: 'Mønebeslag', profil: 'stål', ...iZY([[k.zc - 160, ym - 160 * tan + 2], [k.zc, ym + 8], [k.zc + 160, ym - 160 * tan + 2], [k.zc + 160, ym - 160 * tan + 8], [k.zc, ym + 14], [k.zc - 160, ym - 160 * tan + 8]], k.sx > 0 ? S / 2 - k.W / 2 : -S / 2 - k.d.U - ohG, L), flate: 'metall', farge: 0x3d4146, explode: [0, 1.25, 0] })
    }
  }

  // Roter taket til verden.
  for (const p of tak) deler.push(roterY(p, rot))

  // ── Flatt tak over bygningsdelene ──
  // Samme plan som hovedtaket på den lave siden; på den høye siden faller det
  // utover fra fellesveggen.
  if (n.flatt) for (const d of dels) {
    const u0 = d.lav ? yU - s * tan : yU + (S - s) * tan
    const under = (t: number) => u0 - Math.max(t, d.lav ? t : 0) * tan
    const over = (t: number) => under(t) + hO / cos
    const omriss = (pts: P2[]): P2[] => {
      const q = pts.map(([t, y]) => [d.feste + d.ut * t, y] as P2)
      return d.ut < 0 ? q.reverse() : q
    }
    const paa = (pts: P2[], q0: number, tykk: number) => (d.langsZ ? iXY(omriss(pts), q0, tykk) : iZY(omriss(pts), q0, tykk))
    delBjelker.get(d.spec.id)!.forEach((q, i) => {
      leggTil({ pid: `sperre-${d.spec.id}-${i}`, part: 'spaer', navn: 'Takbjelke (flatt tak)', profil: pr(48, hO), ...paa([[-dS, under(-dS)], [d.U, under(d.U)], [d.U, over(d.U)], [-dS, over(-dS)]], q - T / 2, T), flate: 'tre', explode: [0, 0.5, 0], kapp: { kvalitet: 'C24 (takstol)', lengdeMm: R((d.U + dS) / cos), prisId: `bjelke-48x${hO}`, kategori: 'konstruksjon', endeA: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, endeB: { vinkel: Math.round(vinkel * 10) / 10, type: 'gjaering' }, merknad: 'Legges ved siden av hovedtakets bjelke over fellesveggen og spikres sammen' } })
      for (const [ta, tb, e] of [[-dS, 0, 'i'], [d.U - dS, d.U, 'u']] as Array<[number, number, string]>) {
        const h = Math.max(under(ta), under(tb)) - yPlate
        if (h < 12) continue
        leggTil({ pid: `stubb-${d.spec.id}-${i}-${e}`, part: 'konstruksjon', navn: 'Stubbstender under takbjelke', profil: studProfil, ...paa([[ta, yPlate], [tb, yPlate], [tb, under(tb)], [ta, under(ta)]], q - T / 2, T), flate: 'tre', darken: 0.84, kapp: { kvalitet: kvC24, lengdeMm: R(h), prisId: studPris, kategori: 'konstruksjon', merknad: 'Bærer takbjelken og lager fallet; festes med vinkelbeslag' } })
      }
    })
    const flateT = (y0: number, y1: number): P2[] => [[0, over(0) + y0], [d.U, over(d.U) + y0], [d.U, over(d.U) + y1], [0, over(0) + y1]]
    leggTil({ pid: `kryssfiner-${d.spec.id}`, part: 'tak', navn: 'Takplate 18 mm kryssfiner', profil: '18 mm', ...paa(flateT(0, PLY), d.s0, d.s1 - d.s0), flate: 'plate', explode: [0, 1.0, 0] })
    leggTil({ pid: `tekke-${d.spec.id}`, part: 'tak', navn: n.tekkeNavn, profil: 'tekking', ...paa(flateT(PLY, PLY + 6), d.s0, d.s1 - d.s0), flate: 'tekke', farge: tekkeFarge, explode: [0, 1.2, 0] })
  }

  // ── Parapet (funkis) ──
  // Flatt tak får oppkant hele veien rundt, så takflaten ikke synes fra bakken
  // og bygget leser som en ren kube. Oppkanten står i liv med ytterveggen,
  // utenfor sperreopplegget, og avsluttes med et gesimsbeslag med fall innover.
  let parapetY = 0
  if (n.flatt) {
    const hoyPunkt = Math.max(yOverkant(xL), yOverkant(xL + S)) + dekke
    parapetY = hoyPunkt + 150
    for (const v0 of vegger) for (const [bit, [p0, p1]] of utvendig(v0, v0.s0, v0.s1).entries()) {
      const v = { ...v0, s0: p0, s1: p1 }
      const merke = bit ? `${v.id}-${bit}` : v.id
      const yBunn = yPlate
      // Ramme i oppkanten: stendere c/c 600 + toppsvill.
      const lengde = v.s1 - v.s0
      const nSt = Math.max(2, Math.ceil(lengde / 600 - 1e-9))
      for (let i = 0; i <= nSt; i++) {
        let sPos = Math.min(v.s1 - T / 2, Math.max(v.s0 + T / 2, v.s0 + (i * lengde) / nSt))
        // Parapetstenderen står ved siden av takbjelken, ikke i den.
        const treff = lastpunkt[v.id].find((x) => Math.abs(x - sPos) < bjelkeAvstand)
        if (treff !== undefined) sPos = treff + bjelkeAvstand < v.s1 - T / 2 ? treff + bjelkeAvstand : treff - bjelkeAvstand
        leggTil({ pid: `parapet-st-${merke}-${i}`, part: 'konstruksjon', navn: 'Parapetstender', profil: pr(48, 98), ...veggBoks(v, sPos - T / 2, sPos + T / 2, yBunn, parapetY - T, 0, 98), flate: 'tre', darken: 0.86, kapp: { kvalitet: kvC24, lengdeMm: R(parapetY - T - yBunn), prisId: 'stolpe-48x98', kategori: 'konstruksjon' } })
      }
      leggTil({ pid: `parapet-topp-${merke}`, part: 'konstruksjon', navn: 'Parapet toppsvill', profil: pr(48, 98), ...veggBoks(v, v.s0, v.s1, parapetY - T, parapetY, 0, 98), flate: 'tre', darken: 0.8, kapp: { kvalitet: kvC24, lengdeMm: R(lengde), prisId: 'stolpe-48x98', kategori: 'konstruksjon' } })
      // Takpappen føres opp innsiden av oppkanten og inn under beslaget –
      // det er denne oppbretten som gjør parapeten tett (SINTEF 544.204).
      leggTil({ pid: `parapet-opp-${merke}`, part: 'tak', navn: 'Oppbrett takpapp (parapet)', profil: '2-lags', ...veggBoks(v, v.s0, v.s1, yPlate, parapetY, 98, 106), flate: 'tekke' })
      // Gesimsbeslag over oppkanten, med fall inn mot taket.
      leggTil({ pid: `parapet-beslag-${merke}`, part: 'tak', navn: 'Gesimsbeslag (parapet)', profil: 'lakkert stål', ...veggBoks(v, v.s0 - 20, v.s1 + 20, parapetY, parapetY + 8, -30, 130), flate: 'metall', farge: 0x3d4146 })
    }
  }
  // Avløp gjennom parapeten på hver lave yttervegg.
  if (enBygning) {
    const lave: Array<{ v: Vegglinje; s: number; y: number }> = []
    const hv = vegger.find((w) => w.id === n.del[0].side)!
    utvendig(hv, hv.s0, hv.s1).forEach(([p, q]) => lave.push({ v: hv, s: (p + q) / 2, y: yOverkant(xL) }))
    for (const d of dels) {
      const v = vegger.find((w) => w.id === `${d.spec.id}-ute`)!
      lave.push({ v, s: v.s0 + 150, y: (d.lav ? yU - s * tan : yU + (S - s) * tan) - d.U * tan + hO / cos })
    }
    lave.forEach(({ v, s: q, y }, i) => {
      leggTil({ pid: `spygatt-${i}`, part: 'tak', navn: 'Taksluk gjennom parapet', profil: 'stål', ...veggBoks(v, q - 50, q + 50, y + 10, y + 90, -110, 110), flate: 'metall', farge: 0x3c4046 })
      leggTil({ pid: `nedlop-${i}`, part: 'tak', navn: 'Nedløp', profil: 'Ø87 stål', ...veggBoks(v, q - 40, q + 40, SLAB + 50, y + 10, -110, -30), flate: 'metall', farge: 0x3c4046 })
    })
  }

  // ── Kledning (stående bord) ──
  const kl = kledningSpec(c.kledningsbord)
  const glipe = c.kledningsbord === 'lekt' ? 20 : 3
  // Kledningstopp (y) i et verdenspunkt på ytterlivet: under raftekasse/takplater.
  const kledTopp = (wx: number, wz: number, v: Vegglinje): number => {
    // Funkis: kledningen føres helt opp til parapetens overkant, så veggen
    // leser som én flate og takflaten blir usynlig fra bakken.
    if (n.flatt) return parapetY - 4
    const del = dels.find((d) => v.id.startsWith(`${d.spec.id}-`))
    if (del) {
      // Gavl ytterst på delen, raft langs sidene.
      if (!v.id.endsWith('-ute')) return ySoff - 2
      const q = del.langsZ ? wz : wx
      return yRef + Math.max(0, Math.min(q - del.s0, del.s1 - q)) * tan - 8
    }
    const [xc, zc] = tilKanon(rot, wx, wz)
    const erGavl = n.type !== 'valmtak' && Math.abs(Math.abs(zc) - Lr / 2) < 5 && Math.abs(Math.abs(xc) - S / 2) > 5
    void v
    if (erGavl) return yOverkant(Math.max(xL, Math.min(-xL, xc))) - 8
    if (n.type === 'pulttak' && xc > S / 2 - 5) return ySoffHoy() - 2
    return ySoff - 2
  }
  const ySoffHoy = () => ySoffH
  let kledningLm = 0
  let kledningM2 = 0
  let kIdx = 0
  for (const v of vegger) {
    // Veggen som står inntil boligen kles ikke – der er det hus på utsiden.
    if (n.motHus === v.id) continue
    const halvV = (v.akse === 'x' ? B : D) / 2
    const eier = dels.find((d) => v.id.startsWith(`${d.spec.id}-`))
    let ende: [number, number] = [-halvV - kl.t, halvV + kl.t]
    if (eier && v.id.endsWith('-ute')) ende = [eier.s0 - kl.t, eier.s1 + kl.t]
    else if (eier) {
      // Returvegg: i flukt med hovedbyggets hjørne, ellers stopper den mot kledningen i innerhjørnet.
      const flukt = Math.abs(Math.abs(v.ytre) - (eier.langsZ ? D : B) / 2) < 1
      const inne = eier.feste + eier.ut * (flukt ? 0 : kl.t + 2)
      const ute = eier.feste + eier.ut * (eier.U + kl.t)
      ende = [Math.min(inne, ute), Math.max(inne, ute)]
    } else {
      // Hovedvegg som fortsetter rett ut i en bygningsdel skal ikke ha hjørnebord der.
      for (const d of dels) {
        if ((v.akse === 'x') !== d.langsZ) continue
        if (Math.abs((v.ytre < 0 ? d.s0 : d.s1) - v.ytre) < 1) ende[d.ut < 0 ? 0 : 1] = d.feste
      }
    }
    for (const [L0, L1] of utvendig(v, ende[0], ende[1], kl.t + 2)) {
    const nB = Math.round((L1 - L0) / (kl.b + glipe))
    const step = (L1 - L0) / nB
    for (let i = 0; i < nB; i++) {
      const sc = L0 + (i + 0.5) * step
      const bb = step - glipe
      const wx = v.akse === 'x' ? (eier ? sc : Math.max(-B / 2, Math.min(B / 2, sc))) : v.ytre
      const wz = v.akse === 'x' ? v.ytre : eier ? sc : Math.max(-D / 2, Math.min(D / 2, sc))
      const sKl = (q: number) => eier ? q : (v.akse === 'x' ? Math.max(-B / 2, Math.min(B / 2, q)) : Math.max(-D / 2, Math.min(D / 2, q)))
      const toppVed = (q: number) => (v.akse === 'x' ? kledTopp(sKl(q), wz, v) : kledTopp(wx, sKl(q), v))
      const s0 = sc - bb / 2
      const s1 = sc + bb / 2
      const tL = toppVed(s0)
      const tM = toppVed(sc)
      const tR = toppVed(s1)
      const yMaks = Math.max(tL, tM, tR)
      const yBunn = SLAB - 30
      // Bordet brytes av åpninger det krysser: over porten/døra, og både over
      // og under et vindu.
      const over = apningerI(v.id).find((a) => s1 > a.a && s0 < a.b)
      const segmenter: Array<[number, number]> = []
      if (!over) segmenter.push([yBunn, yMaks])
      else {
        // Kledningen dekker bjelken over åpningen – den ligger inne i veggen.
        if (over.y0 - yBunn > 40) segmenter.push([yBunn, over.y0])
        if (yMaks - over.y1 > 40) segmenter.push([over.y1, yMaks])
      }
      for (const [y0, y1] of segmenter) {
        if (y1 - y0 < 40) continue
        // Bare det øverste bordet følger takfallet; et bord under et vindu
        // kappes rett av mot brystningen.
        const tilTak = y1 >= yMaks - 1
        const pTR = tilTak ? tR : y1
        const pTL = tilTak ? tL : y1
        const pTM = tilTak ? tM : y1
        const spiss = tilTak && tM > Math.max(tL, tR) + 1
        // Omriss i veggplanet (s, y) – skråkappet topp under takflaten (gavl), ev. spiss over mønet.
        const poly: P2[] = [[s0, y0], [s1, y0], [s1, pTR], ...(spiss ? ([[sc, pTM]] as P2[]) : []), [s0, pTL]]
        const base =
          v.akse === 'x'
            ? iXY(poly, v.inn < 0 ? v.ytre + 2 : v.ytre - 2 - kl.t, kl.t)
            : { poly, O: [(v.inn > 0 ? v.ytre - 2 - kl.t : v.ytre + 2) + kl.t, 0, 0] as V3, U: AX.z, V: AX.y, W: AX['-x'], t: kl.t }
        const skraa = Math.round(((Math.atan(Math.abs(pTR - pTL) / bb) * 180) / Math.PI) * 10) / 10
        const lengde = Math.max(pTL, pTM, pTR) - y0
        deler.push({
          pid: `kled-${kIdx++}`,
          part: 'kledning',
          navn: 'Kledning',
          profil: kl.profil,
          ...base,
          flate: 'tre',
          darken: 0.93,
          explode: [v.akse === 'z' ? -v.inn * 0.5 : 0, 0, v.akse === 'x' ? -v.inn * 0.5 : 0],
          kapp: { kvalitet: c.treslag === 'impregnert' ? 'Impregnert, høvlet' : 'Gran, grunnet', lengdeMm: R(lengde), prisId: kl.pris, kategori: 'kledning', orden: 999, endeA: { vinkel: 0 }, endeB: { vinkel: spiss ? Math.round(((Math.atan(tan) * 180) / Math.PI) * 10) / 10 : skraa, type: 'gjaering', merknad: spiss ? 'spiss i mønet (to skråkutt)' : skraa > 0.5 ? 'skråkapp etter takfallet' : undefined } },
        })
        kledningLm += lengde / 1000
        kledningM2 += (lengde * (bb + glipe)) / 1e6
      }
    }
    }
  }
  // Omramming: vannbrett over hver åpning, og beslått sålbenk under vinduene.
  for (const a of apninger) {
    const v = vegger.find((w) => w.id === a.vegg)
    if (!v || a.type === 'passasje') continue
    deler.push({ pid: `vannbrett-${a.spec.id}`, part: 'kledning', navn: 'Vannbrett over åpning', profil: 'beslag', ...veggBoks(v, a.a - 30, a.b + 30, a.y1, a.y1 + 6, -kl.t - 40, 0), flate: 'metall', farge: 0x3d4146 })
    if (a.type === 'vindu') deler.push({ pid: `salbenk-${a.spec.id}`, part: 'kledning', navn: 'Sålbenkbeslag', profil: 'beslag', ...veggBoks(v, a.a - 25, a.b + 25, a.y0 - 8, a.y0, -kl.t - 35, 10), flate: 'metall', farge: 0x3d4146 })
  }

  // ── Fløyer (tilbygg) ──
  // Hovedvolumet er alltid et rektangel; L-, T- og U-formen oppstår ved at
  // kunden henger fløyer på sidene. Hver fløy bygges for seg og legger både
  // deler og vegglinjer (så åpninger kan plasseres på dem) inn i modellen.
  const floySpecs: FloySpec[] = gjeldendeFloyer(c, B, D)
  const floyer: FloyResultat[] = []
  for (const spec of floySpecs) {
    if (spec.integrert) {
      // Delen er allerede bygget sammen med resten; her trengs bare målene.
      const q = floyRekt(spec, B, D)
      const d = dels.find((x) => x.spec.id === spec.id)!
      floyer.push({
        geo: { spec, ...q, yInne: yPlate, yUte: yPlate, fall: vinkel, utheng: { for: 0, bak: 0 }, spennAkse: d.langsZ ? 'x' : 'z', vegger: [], arealM2: ((q.x1 - q.x0) * (q.z1 - q.z0)) / 1e6 },
        deler: [], sperre: delSperre ?? delTakene.get(spec.id)!.takstol!.overgurt, kledningLm: 0, kledningM2: 0, takArealM2: n.flatt ? ((d.U / cos) * (d.s1 - d.s0)) / 1e6 : 0 /* er med i takflatene */, meldinger: [], raad: [],
      })
      continue
    }
    // Fløyen arver hovedbyggets materialer, men kan overstyre hver for seg –
    // det er dette som lar L-en få funkistak og annen kledning enn garasjen.
    const floyTekke = spec.taktekke ? taktekkeFra(spec.taktekke === 'stålplater' ? 'stal' : spec.taktekke === 'shingel' ? 'shingel' : 'takpapp') : n.tekke
    const floyKl = kledningSpec(spec.kledningsbord ?? c.kledningsbord)
    const r = byggFloy({
      spec,
      B,
      D,
      H,
      slab: SLAB,
      dS,
      taktekke: floyTekke,
      flatelaster: flater,
      kledning: floyKl,
      kvalitet: kvC24,
      svillKvalitet: svillKv,
      // Takpapp tåler slakere fall enn shingel og stål.
      minFall: floyTekke === 'shingel' ? 15 : floyTekke === 'stal' ? 6 : 3,
    })
    floyer.push(r)
    deler.push(...r.deler)
    meldinger.push(...r.meldinger)
  }
  // Editoren hindrer dette, men eldre design kan ha det lagret.
  if (antallOverlapp(floySpecs, B, D) > 0) meldinger.push('To tilbygg står oppå hverandre og kan ikke bygges slik. Dra det ene unna.')

  // ── Beregninger, høyder, byggesak ──
  const moneTopp = (n.type === 'pulttak' ? yOverkant(-xL) : yOverkant(0)) + dekke
  const gesims = enBygning ? parapetY : n.type === 'pulttak' ? moneTopp : yRef + -oh * tan + dekke
  // Fløyenes takflater og kledning teller med i materiallista på linje med hovedbyggets.
  const takAreal = flater2.reduce((sum, f) => sum + polyAreal(f.poly), 0) / 1e6 + floyer.reduce((s2, f) => s2 + f.takArealM2, 0)
  const frost = frostForConfig(c, { snofri: true }) // innvendig/under tak: snøfri
  // Linjelast på kantforsterkning (dimensjonerende) → sålebredde.
  const Nkant = 1.2 * (gTak * lastbredde + 0.5 * (H / 1000)) + 1.5 * sTak * lastbredde
  const saale = saalebredde(Nkant, grunnForConfig(c))
  // Boligen tegnes som gjennomsiktig kontekst, så man ser hvordan garasjen
  // møter huset. Den er bare visuell og teller ikke i materiallista.
  if (n.motHus) {
    const v = vegger.find((w) => w.id === n.motHus)
    if (v) {
      const dybde = 5000
      const husH = Math.max(5000, yPlate + 1500)
      const a = v.ytre
      const b2 = v.ytre - v.inn * dybde
      const [n0, n1] = [Math.min(a, b2), Math.max(a, b2)]
      const s0 = v.s0 - 1500
      const s1 = v.s1 + 1500
      deler.push({
        pid: 'hus-kontekst',
        part: 'kontekst',
        navn: 'Bolig (kontekst)',
        profil: 'eksisterende bygning',
        ...(v.akse === 'x' ? boks([s0, -200, n0], [s1, husH, n1]) : boks([n0, -200, s0], [n1, husH, s1])),
        flate: 'kontekst',
      })
    }
  }
  const byggesak = vurderByggesak({ tiltak: n.motHus ? 'tilbygg' : 'frittliggende', byaM2: ((B + 2 * Math.max(0, oh - 1000)) * (D + 2 * Math.max(0, oh - 1000))) / 1e6 + floyer.reduce((sum, f) => sum + f.geo.arealM2, 0), moneHoydeM: Math.round(moneTopp) / 1000, gesimsHoydeM: Math.round(gesims) / 1000 })

  void lektLm
  void hSt
  void skifteGeo
  void vindkryssAnt
  return {
    n,
    deler,
    floyer,
    vegger,
    sk,
    takstol,
    bæretakstol,
    grat,
    skifte,
    valm,
    flattSperre,
    delSperre,
    stender,
    stenderVind,
    portbjelke,
    geo,
    frost,
    saale,
    byggesak,
    cc,
    dS,
    hU,
    hO,
    yPlate,
    hoyder: { gesims, mone: moneTopp },
    apninger,
    portHEff,
    portB,
    meldinger,
    takPosZ,
    vindQp: vind.qp,
    takAreal,
    renner,
    renneLm,
    kledningLm: kledningLm + floyer.reduce((s2, f) => s2 + f.kledningLm, 0),
    kledningM2: kledningM2 + floyer.reduce((s2, f) => s2 + f.kledningM2, 0),
    vindskiLm,
    minVinkel,
  }
}

/** Konvekst polygon → halvplan (innsiden). */
function polyHalvplan(poly: P2[]): Halvplan[] {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]
    return halvplanLinje(p, [q[0] - p[0], q[1] - p[1]], [cx, cy])
  })
}

// ── Kappliste og materialliste ─────────────────────────────────────

function kappliste(c: GarasjeConfig): KapplisteDelPlan[] {
  return lagKappliste(modell(c).deler)
}

/** «1 port 270×210, 1 dør, 2 vinduer» – åpningene i klartekst. */
function apningTekst(m: GarasjeModell): string {
  const del: string[] = []
  const p = m.apninger.filter((a) => a.type === 'port')
  const d = m.apninger.filter((a) => a.type === 'dor')
  const v = m.apninger.filter((a) => a.type === 'vindu')
  if (p.length) del.push(`${p.length} port${p.length > 1 ? 'er' : ''} ${p.map((a) => `${Math.round(a.bredde / 10)}×${Math.round((a.y1 - a.y0) / 10)}`).join(', ')}`)
  if (d.length) del.push(`${d.length} dør${d.length > 1 ? 'er' : ''}`)
  if (v.length) del.push(`${v.length} vindu${v.length > 1 ? 'er' : ''}`)
  return del.length ? del.join(' · ') : 'ingen åpninger'
}

function beregn(c: GarasjeConfig): Bom {
  const m = modell(c)
  const { n } = m
  const faktor = TRESLAG[c.treslag]?.prisFaktor ?? 1
  const linjer: BomLinePlan[] = []
  let kr = 0
  const legg = (l: BomLinePlan, enhetPris: number) => {
    const p = Math.round(l.antall * enhetPris)
    kr += p
    linjer.push({ ...l, prisKr: p })
  }
  // Fundament: plate med kantforsterkning.
  // Bygningsdeler og tilbygg står på støpt plate de også.
  const delA = m.floyer.reduce((sum, f) => sum + f.geo.arealM2, 0)
  const A = ((n.B + 100) * (n.D + 100)) / 1e6 + delA
  const omkrets = (2 * (n.B + n.D) + m.floyer.reduce((sum, f) => sum + 2 * f.geo.spec.utstikk + (f.geo.spec.integrert ? 0 : f.geo.spec.lengde), 0)) / 1000
  const kantB = Math.max(0.3, m.saale)
  const tP = plateMm(c) / 1000
  const betong = A * tP + omkrets * kantB * (0.3 - tP)
  legg({ navn: 'Ferdigbetong B30 (plate + kantforsterkning)', spesifikasjon: `${plateMm(c)} mm plate + kant ${Math.round(kantB * 1000)}×300 mm`, antall: Math.round(betong * 1.08 * 10) / 10, enhet: 'm³', kategori: 'fundament', prisId: 'betong-m3', kommentar: 'inkl. 8 % svinn' }, prisFor('betong-m3'))
  legg({ navn: PRISER['armeringsnett'].navn, spesifikasjon: 'K131, 2 lag i kantforsterkningen', antall: Math.ceil((A * 1.15) / 10) + Math.ceil(omkrets / 5), enhet: 'stk', kategori: 'fundament', prisId: 'armeringsnett' }, prisFor('armeringsnett'))
  legg({ navn: PRISER['markisolasjon-xps'].navn, spesifikasjon: 'Under plata + 1,2 m vinger ut fra kanten (frostsikring uoppvarmet bygg, Byggforsk 521.111)', antall: Math.round((A + omkrets * 1.2) * 10) / 10, enhet: 'm²', kategori: 'fundament', prisId: 'markisolasjon-xps' }, prisFor('markisolasjon-xps'))
  legg({ navn: PRISER['radonsperre'].navn, antall: Math.round(A * 1.15 * 10) / 10, enhet: 'm²', kategori: 'fundament', prisId: 'radonsperre' }, prisFor('radonsperre'))
  legg({ navn: PRISER['grus-pukk'].navn, spesifikasjon: '200 mm komprimert under plata', antall: Math.round((((n.B + 1000) * (n.D + 1000)) / 1e6 + delA) * 0.2 * 10) / 10, enhet: 'm³', kategori: 'fundament', prisId: 'grus-pukk' }, prisFor('grus-pukk'))
  // Trelast fra kapplista.
  for (const t of treInnkjop(kappliste(c), m.deler)) {
    const tre = !t.prisId.startsWith('limtre') && t.prisId !== 'vindskibord-22x148'
    const p = t.lm * prisFor(t.prisId) * (tre ? faktor : 1)
    kr += p
    linjer.push({ navn: PRISER[t.prisId]?.navn ?? t.profil, spesifikasjon: t.spesifikasjon, antall: Math.round(t.lm * 10) / 10, enhet: 'lm', kategori: t.kategori, kvalitet: t.kvalitet, prisId: t.prisId, prisKr: Math.round(p) })
  }
  legg({ navn: PRISER['vindsperre'].navn, spesifikasjon: c.kledningsbord === 'lekt' ? 'UV-bestandig sort duk (synlig mellom lektene)' : 'Anbefalt – gir tett vegg mot slagregn/fokksnø', antall: Math.round(m.kledningM2 * 1.1), enhet: 'm²', kategori: 'kledning', prisId: 'vindsperre' }, prisFor('vindsperre'))
  // Tak.
  const takA = m.takAreal * 1.1
  if (papp(n.tekke)) {
    legg({ navn: PRISER['kryssfiner-18-plate'].navn, antall: Math.ceil((m.takAreal * 1.06) / 2.88), enhet: 'stk', kategori: 'tak', kommentar: 'Skjøter på takstol, not/fjær på tvers', prisId: 'kryssfiner-18-plate' }, prisFor('kryssfiner-18-plate'))
    if (n.tekke === 'shingel') legg({ navn: PRISER['undertaksbelegg'].navn, antall: Math.ceil(takA / 15), enhet: 'rull', kategori: 'tak', prisId: 'undertaksbelegg' }, prisFor('undertaksbelegg'))
  }
  const tekkeId = n.tekke === 'stal' ? 'taktekke-stalplater' : n.tekke === 'shingel' ? 'taktekke-shingel' : 'taktekke-takpapp'
  legg({ navn: n.tekkeNavn, antall: Math.round(takA * 10) / 10, enhet: 'm²', kategori: 'tak', kommentar: 'inkl. 10 % svinn/omlegg', prisId: tekkeId }, prisFor(tekkeId))
  if (n.tekke === 'stal') {
    if (n.type === 'saltak') legg({ navn: PRISER['monebeslag'].navn, antall: Math.round((n.Lr / 1000 + 0.8 + n.del.reduce((sum, f) => sum + (f.utstikk + f.lengde / 2) / 1000 + 0.4, 0)) * 10) / 10, enhet: 'lm', kategori: 'tak', prisId: 'monebeslag' }, prisFor('monebeslag'))
    if (m.vindskiLm > 0) legg({ navn: PRISER['vindskibeslag'].navn, antall: Math.round((m.vindskiLm / 1000) * 10) / 10, enhet: 'lm', kategori: 'tak', prisId: 'vindskibeslag' }, prisFor('vindskibeslag'))
  }
  const kilLm = m.deler.filter((d) => d.navn === 'Kilrennebeslag').reduce((sum, d) => sum + (d.lengdeCm ?? 0), 0) / 100
  if (kilLm) legg({ navn: 'Kilrennebeslag (stål, bredde 600 mm)', antall: Math.ceil(kilLm * 1.1), enhet: 'lm', kategori: 'tak', kommentar: 'Der takene møtes, inkl. omlegg', prisId: 'monebeslag' }, prisFor('monebeslag'))
  const soffM2 = m.deler.filter((d) => d.navn === 'Raftekasse (undertak)').reduce((sum, d) => sum + polyAreal(d.poly), 0) / 1e6
  legg({ navn: 'Raftekasse – kledning/panel 12×120 mm', antall: Math.round(soffM2 * 1.15 * 10) / 10, enhet: 'm²', kategori: 'tak', prisId: 'veggpanel' }, prisFor('veggpanel') * 0.6)
  if (m.renneLm > 0) {
    const nedlop = m.deler.filter((d) => d.navn === 'Nedløp').length
    legg({ navn: PRISER['takrenne'].navn, antall: Math.round((m.renneLm / 1000 + 0.2 * m.renner) * 10) / 10, enhet: 'lm', kategori: 'tak', kommentar: 'Fall min. 1:200 mot nedløp', prisId: 'takrenne' }, prisFor('takrenne'))
    legg({ navn: PRISER['rennekrok'].navn, antall: Math.ceil(m.renneLm / 600) + m.renner, enhet: 'stk', kategori: 'tak', prisId: 'rennekrok' }, prisFor('rennekrok'))
    legg({ navn: PRISER['nedlop'].navn, antall: Math.round(nedlop * ((m.yPlate - SLAB) / 1000 + 0.8) * 10) / 10, enhet: 'lm', kategori: 'tak', prisId: 'nedlop' }, prisFor('nedlop'))
    legg({ navn: PRISER['renne-ende'].navn, antall: m.renner, enhet: 'stk', kategori: 'tak', prisId: 'renne-ende' }, prisFor('renne-ende'))
  }
  if (n.del.length && n.flatt) {
    const ror = m.deler.filter((d) => d.navn === 'Nedløp')
    legg({ navn: PRISER['nedlop'].navn, spesifikasjon: `${ror.length} taksluk gjennom parapeten`, antall: Math.round((ror.length * (m.yPlate + 300)) / 100) / 10, enhet: 'lm', kategori: 'tak', prisId: 'nedlop' }, prisFor('nedlop'))
  }
  // Beslag og festemidler.
  const svillLm = m.deler.filter((d) => d.navn === 'Bunnsvill').reduce((sum, d) => sum + (d.kapp?.lengdeMm ?? 0), 0) / 1000
  legg({ navn: PRISER['svillmembran'].navn, antall: Math.ceil(svillLm * 1.05), enhet: 'lm', kategori: 'fundament', prisId: 'svillmembran' }, prisFor('svillmembran'))
  const nSvill = m.deler.filter((d) => d.navn === 'Bunnsvill').length
  legg({ navn: PRISER['betongskrue'].navn, spesifikasjon: 'c/c ≤ 1000 og 200 mm fra hver ende', antall: Math.ceil(svillLm) + nSvill * 2, enhet: 'stk', kategori: 'festemidler', prisId: 'betongskrue' }, prisFor('betongskrue'))
  const nPl = m.deler.filter((d) => d.navn === 'Spikerplate').length
  legg({ navn: PRISER['spikerplate'].navn, antall: nPl, enhet: 'stk', kategori: 'beslag', kommentar: 'Takstolknutepunkter, begge sider', prisId: 'spikerplate' }, prisFor('spikerplate'))
  const nTs = m.deler.filter((d) => d.navn === 'Takstol – undergurt').length
  const nSperrer = m.deler.filter((d) => (d.navn === 'Skiftesperre' || d.navn === 'Kongesperre') && d.kapp).length
  legg({ navn: PRISER['vinkelbeslag'].navn, antall: (nTs + nSperrer) * 2, enhet: 'stk', kategori: 'beslag', kommentar: 'Takstol/sperre → toppsvill, begge sider (vindsug)', prisId: 'vinkelbeslag' }, prisFor('vinkelbeslag'))
  const kryss = m.deler.filter((d) => d.navn === 'Vindkryss (stålbånd)')
  if (kryss.length) {
    legg({ navn: PRISER['hulband'].navn, antall: Math.ceil((kryss.length * 3.6) / 10), enhet: 'rull', kategori: 'beslag', kommentar: 'Vindkryss i hjørnefeltene', prisId: 'hulband' }, prisFor('hulband'))
    legg({ navn: PRISER['bandstrammer'].navn, antall: kryss.length, enhet: 'stk', kategori: 'beslag', prisId: 'bandstrammer' }, prisFor('bandstrammer'))
  }
  legg({ navn: PRISER['kamspiker'].navn, antall: Math.ceil(((nTs + nSperrer) * 20 + kryss.length * 30) / 250), enhet: 'pk', kategori: 'festemidler', prisId: 'kamspiker' }, prisFor('kamspiker'))
  legg({ navn: 'Spiker/skruer for stenderverk og kledning', spesifikasjon: 'Varmforsinket 75/90 mm (reisverk), 2,8×65 mm kledningsspiker', antall: Math.round(m.kledningLm * 4 + 400), enhet: 'stk', kategori: 'festemidler', prisId: 'skrue' }, prisFor('skrue') * 0.5)
  // Åpningene kunden har plassert: porter grupperes på bestillingsbredde,
  // dører telles per stk og vinduer prises etter karmareal.
  const porter = m.apninger.filter((a) => a.type === 'port')
  const dorer = m.apninger.filter((a) => a.type === 'dor')
  const vinduer = m.apninger.filter((a) => a.type === 'vindu')
  const portGrupper = new Map<string, { b: number; h: number; ant: number }>()
  for (const a of porter) {
    const b = PORT_BREDDER.find((x) => x <= a.bredde) ?? Math.max(2000, Math.floor(a.bredde / 100) * 100)
    const h = a.y1 - a.y0
    const nk = `${b}x${h}`
    const g = portGrupper.get(nk) ?? { b, h, ant: 0 }
    g.ant++
    portGrupper.set(nk, g)
  }
  for (const g of portGrupper.values()) {
    const portId = g.b >= 3000 ? 'garasjeport-3000' : g.b >= 2700 ? 'garasjeport-2700' : g.b >= 2500 ? 'garasjeport-2500' : 'garasjeport-2400'
    legg({ navn: PRISER[portId].navn, spesifikasjon: `Byggåpning ${g.b} × ${g.h} mm; krever ca. 250 mm overhøyde og ${g.b + 200} mm innvendig bredde`, antall: g.ant, enhet: 'stk', kategori: 'utstyr', prisId: portId }, prisFor(portId))
  }
  if (porter.length) legg({ navn: PRISER['beslag-port'].navn, antall: porter.length, enhet: 'stk', kategori: 'kledning', prisId: 'beslag-port' }, prisFor('beslag-port'))
  if (dorer.length) {
    legg({ navn: PRISER['ytterdor-isolert'].navn, spesifikasjon: dorer.map((a) => `${Math.round(a.bredde)} × ${Math.round(a.y1 - a.y0)} mm`).join(', '), antall: dorer.length, enhet: 'stk', kategori: 'utstyr', prisId: 'ytterdor-isolert' }, prisFor('ytterdor-isolert'))
  }
  if (vinduer.length) {
    const m2 = vinduer.reduce((sum, a) => sum + (a.bredde * (a.y1 - a.y0)) / 1e6, 0)
    legg({ navn: PRISER['vindu-3lags'].navn, spesifikasjon: vinduer.map((a) => `${Math.round(a.bredde)} × ${Math.round(a.y1 - a.y0)} mm`).join(', '), antall: Math.round(m2 * 10) / 10, enhet: 'm²', kategori: 'utstyr', prisId: 'vindu-3lags' }, prisFor('vindu-3lags') * m2)
  }
  if (dorer.length + vinduer.length) {
    legg({ navn: PRISER['beslag-vindu'].navn, antall: dorer.length + vinduer.length, enhet: 'stk', kategori: 'kledning', kommentar: 'Vannbrett over åpningen; vindu får i tillegg sålbenkbeslag', prisId: 'beslag-vindu' }, prisFor('beslag-vindu') * (dorer.length + vinduer.length))
  }

  const areal = (n.B * n.D) / 1e6 + delA
  let timer = 45 + areal * 2.2
  timer += Math.max(0, porter.length - 1) * 10 + dorer.length * 2 + vinduer.length * 1.5
  if (n.type === 'valmtak') timer += 18
  else if (n.type === 'saltak') timer += 6
  const sammendrag = `${c.bredde} × ${c.dybde} cm · vegghøyde ${c.hoyde} cm · ${n.flatt ? 'flatt tak' : n.type} ${fmt(n.vinkel, 0)}° · ${apningTekst(m)} · stendere ${pr(48, m.dS)} c/c ${Math.round(m.cc * 1000)}`
  return { linjer, estimatKr: Math.round(kr / 10) * 10, sammendrag, arealM2: Math.round(areal * 100) / 100, maal: `${c.bredde} × ${c.dybde} cm`, arbeidstimer: Math.round(timer) }
}

// ── Tegninger ──────────────────────────────────────────────────────

const SKJULT = /Spikerplate|Svillmembran|Vindkryss|Taklekt|Takplate|Garasjeport|Losholt|Raftekasse/

function fasade(c: GarasjeConfig, vis: 'front' | 'bak' | 'venstre' | 'hoyre', id: string, navn: string): Riss2D {
  const m = modell(c)
  const { n } = m
  // Kun det som synes utvendig: kledning, tak, port, plate, renner.
  const sett = m.deler.filter((d) => ['kledning', 'tak', 'port', 'plate'].includes(d.part) && !SKJULT.test(d.navn))
  const topp = m.hoyder.mone + 10
  const ext = omslutt(sett)
  const u0 = vis === 'front' ? ext.min[0] : vis === 'bak' ? -ext.max[0] : vis === 'venstre' ? ext.min[2] : -ext.max[2]
  const u1 = vis === 'front' ? ext.max[0] : vis === 'bak' ? -ext.min[0] : vis === 'venstre' ? ext.max[2] : -ext.min[2]
  // Kledningsbord som enkelt-linjer blir for tett – tegn veggflaten som omriss + porter.
  const vegg = sett.filter((d) => d.part !== 'kledning')
  const former: Form2D[] = tilFormer(vegg, vis, [u0, 0], topp) as Form2D[]
  const kled = sett.filter((d) => d.part === 'kledning' && d.navn === 'Kledning')
  const kTynn = tilFormer(kled, vis, [u0, 0], topp, { tynn: () => true }) as Form2D[]
  former.push(...kTynn)
  const H = topp / 10
  const B = (u1 - u0) / 10
  const cmX = (u: number) => Math.round(u - u0) / 10
  const cmY = (y: number) => Math.round(topp - y) / 10
  const bredde = vis === 'front' || vis === 'bak' ? n.B : n.D
  const maal: Maal2D[] = [
    { x1: cmX(-bredde / 2), y1: H, x2: cmX(bredde / 2), y2: H, label: `${Math.round(bredde / 10)} cm`, offset: 26 },
    { x1: 0, y1: cmY(m.yPlate), x2: 0, y2: H, label: `${Math.round(m.yPlate / 10)} cm`, offset: -26 },
    { x1: B, y1: cmY(m.hoyder.mone), x2: B, y2: H, label: `${n.type === 'pulttak' ? 'Topp' : 'Møne'} ${Math.round(m.hoyder.mone / 10)} cm`, offset: 30 },
  ]
  // Åpningene i veggen som vises. Fasadene «bak» og «høyre» ses speilvendt, så
  // veggens s-akse snus før den måles opp.
  const speil = vis === 'bak' || vis === 'hoyre'
  for (const a of m.apninger.filter((x) => x.vegg === vis)) {
    const ua = cmX(speil ? -a.b : a.a)
    const ub = cmX(speil ? -a.a : a.b)
    const navnA = a.type === 'port' ? 'Port' : a.type === 'dor' ? 'Dør' : 'Vindu'
    maal.push({ x1: ua, y1: cmY(a.y1), x2: ub, y2: cmY(a.y1), label: `${navnA} ${Math.round(a.bredde / 10)} × ${Math.round((a.y1 - a.y0) / 10)}`, offset: -12 })
  }
  return { id, navn, type: 'fasade', bredde: B, hoyde: H, former, maal, tekster: [{ x: B / 2, y: cmY(m.hoyder.mone) - 4, tekst: `${fmt(n.vinkel, 0)}°` }] }
}

function plan(c: GarasjeConfig): Riss2D {
  const m = modell(c)
  const { n } = m
  const sett = m.deler.filter((d) => ['Bunnsvill', 'Stender', 'Hjørnestender', 'Oppleggsstender'].includes(d.navn))
  const takKant = omslutt(m.deler.filter((d) => (n.del.length && n.flatt ? d.navn.startsWith('Gesimsbeslag') : d.navn === 'Raftebord' || d.navn === 'Vindski')))
  const alt = omslutt(m.deler.filter((d) => d.part !== 'plate'))
  const x0 = alt.min[0]
  const z0 = alt.min[2]
  const kant = m.deler.filter((d) => d.navn === 'Takrenne 125 mm' || d.navn === 'Raftebord' || d.navn === 'Vindski')
  const former: Form2D[] = [...(tilFormer(sett, 'plan', [x0, z0], 0) as Form2D[]), ...(tilFormer(kant, 'plan', [x0, z0], 0, { tynn: () => true }) as Form2D[]), { type: 'rect', x: (takKant.min[0] - x0) / 10, y: (takKant.min[2] - z0) / 10, w: (takKant.max[0] - takKant.min[0]) / 10, h: (takKant.max[2] - takKant.min[2]) / 10, dashed: true }]
  if (n.type === 'saltak') {
    const [ax, az] = tilVerden(n.rot, 0, -n.Lr / 2)
    const [bx, bz] = tilVerden(n.rot, 0, n.Lr / 2)
    former.push({ type: 'line', points: [[(ax - x0) / 10, (az - z0) / 10], [(bx - x0) / 10, (bz - z0) / 10]], dashed: true })
  }
  const cx = (x: number) => Math.round(x - x0) / 10
  const cz = (z: number) => Math.round(z - z0) / 10
  const B = (alt.max[0] - x0) / 10
  const H = (alt.max[2] - z0) / 10
  const maal: Maal2D[] = [
    { x1: cx(-n.B / 2), y1: H, x2: cx(n.B / 2), y2: H, label: `${c.bredde} cm`, offset: 26 },
    { x1: 0, y1: cz(-n.D / 2), x2: 0, y2: cz(n.D / 2), label: `${c.dybde} cm`, offset: -26 },
  ]
  for (const a of m.apninger) {
    // Front/bak måles langs x, sideveggene langs z.
    const v = m.vegger.find((w) => w.id === a.vegg)
    if (!v) continue
    const langsX = v.akse === 'x'
    const ytre = langsX ? cz(v.ytre) : cx(v.ytre)
    const utover = v.inn < 0 ? 50 : -50
    maal.push(
      langsX
        ? { x1: cx(a.a), y1: ytre, x2: cx(a.b), y2: ytre, label: `${Math.round(a.bredde / 10)}`, offset: utover }
        : { x1: ytre, y1: cz(a.a), x2: ytre, y2: cz(a.b), label: `${Math.round(a.bredde / 10)}`, offset: utover },
    )
  }
  return { id: 'plan', navn: 'Plan (stenderverk)', type: 'plan', bredde: B, hoyde: H, former, maal, tekster: [{ x: B / 2, y: H / 2, tekst: `${m.apninger.filter((a) => a.type === 'port').length >= 2 ? 'Dobbel' : 'Enkel'} garasje ${fmt((n.B * n.D) / 1e6 + m.floyer.reduce((sum, f) => sum + f.geo.arealM2, 0), 1)} m²` }] }
}

function snitt(c: GarasjeConfig): Riss2D {
  const m = modell(c)
  const { n } = m
  // Snitt i takstolplanet nær midten (viser takstolen i profil).
  const zMid = m.takPosZ[Math.floor(m.takPosZ.length / 2)]
  const [px, pz] = tilVerden(n.rot, 0, zMid)
  const langsX = n.rot % 2 === 0 // takstolplanet er x–y når rot er partall
  const vis: 'front' | 'venstre' = langsX ? 'front' : 'venstre'
  const plan0 = langsX ? pz : px
  const kutt = m.deler.filter((d) => {
    if (/Spikerplate|Garasjeport|Vindkryss|Svillmembran/.test(d.navn)) return false
    const e = omslutt([d])
    const k = langsX ? 2 : 0
    return e.min[k] <= plan0 + 25 && e.max[k] >= plan0 - 25
  })
  const topp = m.hoyder.mone + 10
  const ext = omslutt(kutt)
  const u0 = langsX ? ext.min[0] : ext.min[2]
  const former = tilFormer(kutt, vis, [u0, 0], topp, { tynn: (d) => d.part === 'kledning' || d.part === 'tak' }) as Form2D[]
  const B = ((langsX ? ext.max[0] : ext.max[2]) - u0) / 10
  const H = topp / 10
  const cmX = (u: number) => Math.round(u - u0) / 10
  const cmY = (y: number) => Math.round(topp - y) / 10
  const bredde = langsX ? n.B : n.D
  return {
    id: 'snitt',
    navn: 'Snitt A–A (gjennom takstol)',
    type: 'snitt',
    bredde: B,
    hoyde: H,
    former,
    maal: [
      { x1: cmX(-bredde / 2), y1: H, x2: cmX(bredde / 2), y2: H, label: `${Math.round(bredde / 10)} cm`, offset: 26 },
      { x1: 0, y1: cmY(m.yPlate), x2: 0, y2: cmY(SLAB), label: `Vegg ${Math.round((m.yPlate - SLAB) / 10)}`, offset: -26 },
      { x1: B, y1: cmY(m.hoyder.mone), x2: B, y2: H, label: `${Math.round(m.hoyder.mone / 10)}`, offset: 26 },
    ],
    tekster: [{ x: B / 2, y: cmY(m.hoyder.mone) + 10, tekst: `${fmt(n.vinkel, 0)}°` }],
  }
}

function tegning2D(c: GarasjeConfig): Tegning2D {
  return { riss: [plan(c), fasade(c, 'front', 'forfra', 'Forfra (port)'), fasade(c, 'hoyre', 'siden', 'Fra siden'), snitt(c)] }
}
function soknadTegning(c: GarasjeConfig): Tegning2D {
  return { riss: [plan(c), fasade(c, 'front', 'fasade-front', 'Fasade front (port)'), fasade(c, 'bak', 'fasade-bak', 'Fasade bak'), fasade(c, 'venstre', 'fasade-venstre', 'Fasade venstre'), fasade(c, 'hoyre', 'fasade-hoyre', 'Fasade høyre'), snitt(c)] }
}

// ── Beregningsgrunnlag / byggeregler / montering ───────────────────

function beregningsgrunnlag(c: GarasjeConfig): Beregningsgrunnlag {
  const m = modell(c)
  const { n } = m
  const kl = kappliste(c)
  const p = (navn: string) => kl.find((r) => r.navn === navn)?.pos
  const deler: Record<string, Dimensjonering | Medlemskontroll> = {}
  const pos: Record<string, string> = {}
  const sett = (navn: string, d: Dimensjonering | Medlemskontroll | undefined, kappNavn: string) => {
    if (!d) return
    deler[navn] = d
    const q = p(kappNavn)
    if (q) pos[navn] = q
  }
  if (n.flatt) {
    // Flatt tak bæres av enkeltsperrer, ikke takstol. Takstolen regnes fortsatt
    // internt, men den gjelder ikke dette taket og skal ikke stå i vedlegget.
    sett('Takbjelke (flatt tak)', m.flattSperre, 'Takbjelke (flatt tak)')
  } else {
    sett('Takstol – overgurt', m.takstol!.overgurt, 'Takstol – overgurt')
    sett('Takstol – undergurt', m.takstol!.undergurt, 'Takstol – undergurt')
    sett('Takstol – staver', m.takstol!.stav, n.type === 'pulttak' ? 'Takstol – stav loddrett' : 'Takstol – stav indre')
  }
  if (m.bæretakstol) {
    sett('Bæretakstol – overgurt', m.bæretakstol.overgurt, 'Takstol – overgurt')
    sett('Bæretakstol – undergurt', m.bæretakstol.undergurt, 'Takstol – undergurt')
    sett('Bæretakstol – staver', m.bæretakstol.stav, 'Takstol – stav indre')
  }
  sett('Gratsperre', m.grat, 'Gratsperre')
  sett('Skiftesperre/kongesperre', m.skifte, 'Kongesperre')
  sett('Stender – aksial', m.stender, 'Stender')
  sett('Stender – vind + aksial', m.stenderVind, 'Stender')
  sett('Portbjelke', m.portbjelke, 'Portbjelke')
  sett('Drager over åpning mellom bygningsdelene', m.apninger.filter((a) => a.type === 'passasje').sort((a, b) => b.bredde - a.bredde)[0]?.bjelke, 'Drager over åpning')
  const t = TAKTEKKE[n.tekke]
  const rapport = lagBeregningsrapport({
    produkt: 'garasje',
    tittel: `Garasje ${c.bredde} × ${c.dybde} cm – ${n.type}`,
    forutsetninger: [
      { navn: 'Taktype', verdi: n.flatt ? `Flatt kompakttak, fall ${fmt(n.vinkel, 1)}°, takbjelker c/c ${Math.round(m.cc * 1000)} mm` : `${n.type} ${fmt(n.vinkel, 1)}°, takstoler c/c ${Math.round(m.cc * 1000)} mm` },
      ...(n.del.length && !n.flatt ? [{ navn: 'Snø i kilrenner', verdi: `μ2 = ${fmt(0.8 * (1 + Math.min(n.vinkel, 30) / 30), 2)} på alle takstoler, pluss 0,35 kN/m² for kilrammene`, kilde: 'NS-EN 1991-1-3 5.3.4' }] : []),
      { navn: 'Taktekking', verdi: t.navn, kilde: `g_k = ${fmt(t.gk, 2)} kN/m² takflate (${t.oppbygging})` },
      { navn: 'Pålitelighetsklasse', verdi: 'CC1/RC1 (K_FI = 1,0)', kilde: 'NS-EN 1990 NA' },
      { navn: 'Tjenesteklasse', verdi: 'TK 2 (uisolert, ventilert bygg)', kilde: 'NS-EN 1995-1-1 2.3.1.3' },
      { navn: 'Stenderverk', verdi: `${pr(48, m.dS)} C24 c/c ≤ ${Math.round(m.cc * 1000)}, høyde ${Math.round((m.yPlate - SLAB - 144))} mm`, kilde: 'Byggforsk 523.255' },
      { navn: 'Åpninger', verdi: apningTekst(m) },
      { navn: 'Vind', verdi: `v_b,0 = ${VB0_STANDARD} m/s, terrengkategori II, q_p = ${fmt(m.vindQp, 2)} kN/m²`, kilde: 'NS-EN 1991-1-4 NA (standardverdi)', usikker: true },
      { navn: 'Grunn/frost', verdi: 'Morene (telefarlig), innlandsklima', kilde: 'Byggforsk 521.111 (forenklet sone)', usikker: true },
    ],
    snolast: { mark: m.sk, tak: snolastTak(m.sk.sk, n.vinkel) },
    vind: vindlast(VB0_STANDARD, 2, Math.max(4, m.hoyder.mone / 1000)),
    deler,
    pos,
    frost: m.frost,
    byggesak: m.byggesak,
    merknader: [
      `Takstoler: ${m.takstol!.melding}. Oppleggsreaksjon per takstol G = ${fmt(m.takstol!.reaksjon.G[0], 2)} kN, snø = ${fmt(m.takstol!.reaksjon.S[0], 2)} kN.`,
      ...(m.bæretakstol ? [`Bæretakstol ved valmen: ${m.bæretakstol.melding}.`] : []),
      `Kantforsterkning: dimensjonerende linjelast fra vegg ≈ ${fmt(1.2 * 0.6 + 1.5 * 1, 1)}–${fmt(m.saale * 75, 1)} kN/m → minste sålebredde ${Math.round(m.saale * 1000)} mm på morene (σ_Rd 200 kPa forutsatt).`,
      'Uoppvarmet garasje: frostsikres med markisolasjon under hele plata og vinger ut fra kanten (Byggforsk 521.111, tabell for uoppvarmede bygg) – eller ringmur til frostfri dybde.',
      `Snø μ1 = ${fmt(mu1(n.vinkel), 2)}. Takstolene står over stendere; svill forankres med betongskrue c/c ≤ 1000 mot vindsug.`,
    ],
    ekstraAdvarsler: m.meldinger,
  })
  return tilPlanVedlegg(rapport)
}

function byggeregler(c: GarasjeConfig) {
  const m = modell(c)
  const b = tilByggeregler(m.byggesak)
  b.punkter.splice(1, 0, `BYA ${fmt((m.n.B * m.n.D) / 1e6 + m.floyer.reduce((sum, f) => sum + f.geo.arealM2, 0), 1)} m² (utvendig vegg; takutstikk ≤ 1,0 m teller ikke). Mønehøyde ${fmt(m.hoyder.mone / 1000, 2)} m og gesimshøyde ${fmt(m.hoyder.gesims / 1000, 2)} m målt fra terreng (plate 10 cm over terreng).`)
  return b
}

function monteringPlan(c: GarasjeConfig): MonteringSteg[] {
  const m = modell(c)
  const { n } = m
  const kl = kappliste(c)
  const p = (navn: string) => kl.find((r) => r.navn === navn)?.pos ?? ''
  const diag = Math.round(Math.hypot(n.B, n.D) / 10)
  const steg: MonteringSteg[] = [
    { trinn: 'fundament', tittel: 'Grunnarbeid og plate', tekst: `Grav ut matjord, legg fiberduk og 200 mm komprimert pukk. Legg markisolasjon (XPS) under hele plata og 1,2 m vinger ut fra kanten. Forskal ${c.bredde + 10} × ${c.dybde + 10} cm, kantforsterkning min. ${Math.round(Math.max(0.3, m.saale) * 1000)} mm bred × 300 mm, armering K131 (overdekning 30 mm, på avstandsholdere). Støp ${plateMm(c)} mm plate med fall 1:100 mot porten. Diagonal ≈ ${diag} cm.`, verktoy: ['Minigraver', 'Laser', 'Vibratorplate', 'Betongpusser'], tidTimer: 16, advarsel: 'Plata må herde min. 7 døgn før veggene reises. Sjekk grunnforhold og frost (Byggforsk 521.111).' },
    { trinn: 'reisverk', tittel: `Bunnsvill (pos. ${p('Bunnsvill')})`, tekst: `Legg svillmembran og impregnert bunnsvill ${pr(48, m.dS)} langs ytterkanten (avbrutt i port- og døråpningene; gjennomgående under vinduene). Forankre med betongskruer c/c ≤ 1000 mm og 200 mm fra hver ende. Kontroller rett vinkel med diagonalmål.`, verktoy: ['Slagdrill', 'Krittsnor'], tidTimer: 3 },
    { trinn: 'reisverk', tittel: `Stenderverk (pos. ${p('Stender')}/${p('Hjørnestender')})`, tekst: `Bygg veggene liggende på plata og reis dem: stendere ${pr(48, m.dS)} c/c ≤ ${Math.round(m.cc * 1000)} – én rett under hver takstol – doble hjørnestendere, losholter c/c 600 i flukt med utsiden for stående kledning. Lodd og avstiv midlertidig.`, verktoy: ['Spikerpistol', 'Kappsag', 'Vater 2 m'], tidTimer: 10 },
    {
      trinn: 'reisverk',
      tittel: 'Åpninger med bjelke og innramming',
      tekst: `${m.apninger
        .map((a) => `${a.type === 'passasje' ? 'Åpent mellom rommene' : a.type === 'port' ? 'Port' : a.type === 'dor' ? 'Dør' : 'Vindu'} i ${veggNavn(a.vegg, m.floyer.map((f) => f.geo.spec)).toLowerCase()}: byggåpning ${Math.round(a.bredde)} × ${Math.round(a.y1 - a.y0)} mm${a.y0 > SLAB + 10 ? ` med underkant ${Math.round(a.y0 - SLAB)} mm over gulv` : ''}, ${a.bjelke.valgt.profil} ${a.bjelke.valgt.materiale}${a.bjelke.valgt.materiale.startsWith('GL') ? '' : ' (lagene spikret sammen c/c 300)'} på ${a.jack} × 48 mm oppleggsstender i hver side`)
        .join('. ')}. Hver åpning har hel stender utenfor oppleggsstenderne, krybbestendere c/c ≤ 600 opp til toppsvillen, og vinduene får brystningssvill med stendere ned til bunnsvilla.`,
      tidTimer: 3,
      advarsel: 'Sjekk portleverandørens krav til overhøyde (typisk 250 mm) og sidemål før du låser høyden.',
    },
    { trinn: 'reisverk', tittel: 'Dobbel toppsvill og vindkryss', tekst: 'Legg nedre toppsvill i flukt med veggene og øvre toppsvill i forband over hjørnene (skjøter forskjøvet min. 1,2 m). Monter vindkryss av stålbånd 40×2 diagonalt i hjørnefeltene, stramt med båndstrammer, spikret i hver stender.', tidTimer: 3 },
  ]
  if (n.type === 'valmtak') {
    steg.push({ trinn: 'tak', tittel: 'Takstoler og bæretakstol', tekst: `Reis takstolene i mønepartiet c/c ${Math.round(m.cc * 1000)}. Bæretakstolen${m.takPosZ.length === 1 ? '' : 'e'} i hver ende av mønet er ${m.bæretakstol?.overgurt.valgt.antall ?? 2} takstoler spikret sammen (c/c 150 i to rader). Fest alle med sperrebeslag i begge sider.`, tidTimer: 6 })
    steg.push({ trinn: 'tak', tittel: `Oppforing, grat og skiftesperrer (pos. ${p('Gratsperre')}/${p('Skiftesperre')})`, tekst: `Legg oppforing 48×${m.hU} høykant på toppsvilla i valmendene. Gratsperrene (${m.grat?.valgt.profil}) går fra hjørnet til bæretakstolen, helning ${fmtGrader(m.valm!.gratVinkelGrader)}, senket ${Math.round(m.valm!.senkingMm)} mm. Kongesperra står midt på endeveggen. Skiftesperrene c/c ${Math.round(m.cc * 1000)} kappes med loddkutt ${fmtGrader(n.vinkel)} og kinnkutt (kappsag: gjæring ${fmtGrader(n.vinkel)}, skråsnitt 45°) mot grata – lengdene står i kapplista.`, tidTimer: 10, advarsel: 'Mål og kontroller hver skiftesperre mot grata før kapping – små avvik i veggene forplanter seg.' })
  } else if (n.flatt) {
    steg.push({ trinn: 'tak', tittel: `Takbjelker (pos. ${p('Takbjelke (flatt tak)')})`, tekst: `Sett stubbstenderne på toppsvilla – de lager fallet på ${fmtGrader(n.vinkel)} – og legg takbjelkene${m.flattSperre?.valgt.antall === 2 ? ' (doble, spikret sammen c/c 300)' : ''} ${pr(48, m.hO)} c/c ${Math.round(m.cc * 1000)} oppå.${n.del.length ? ' Der bygningsdelene møtes, legges bjelkene side om side over drageren og spikres sammen.' : ''} Fest hver ende med vinkelbeslag, og reis parapeten til slutt.`, tidTimer: 6 + m.takPosZ.length * 0.3 })
  } else {
    steg.push({ trinn: 'tak', tittel: `Takstoler (pos. ${p('Takstol – overgurt')}/${p('Takstol – undergurt')})`, tekst: `${n.type === 'pulttak' ? 'Pulttakstoler' : 'W-takstoler'} med spenn ${Math.round(n.S / 10)} cm, c/c ${Math.round(m.cc * 1000)}, rett over stenderne. Lag én mal og kontroller mål/vinkler (${fmtGrader(n.vinkel)}) før resten. Gavltakstolene har loddrette gavlstendere c/c 600 for kledningen. Fest hver takstol med sperrebeslag i begge sider og stiv av med lekt diagonalt i takflaten.${n.del.length ? ' Hovedbyggets takstoler går ubrutt forbi åpningene. Legg undertaket på hovedtaket først, og sett så kilrammene oppå det der delenes tak går inn over. Skru hver kilramme ned i takstolene under, og legg kilrennebeslag i begge kilrennene før tekkingen.' : ''}`, tidTimer: 6 + m.takPosZ.length * 0.3, advarsel: 'Takstoler kan bestilles ferdig fra takstolfabrikk med denne geometrien – de prosjekterer spikerplatene.' })
  }
  steg.push({ trinn: 'tak', tittel: 'Takflater', tekst: papp(n.tekke) ? `18 mm kryssfiner (not/fjær) med skjøter på takstol, deretter ${n.tekke === 'shingel' ? 'underlagsbelegg og shingel' : 'underlags- og overlagspapp'} etter leverandørens anvisning.` : 'Lekter 48×48 c/c ≤ 600 (og sløyfer/undertak om ønsket), deretter stålplater med omlegg og tetningsskruer. Mønebeslag og vindskibeslag til slutt.', tidTimer: 8 })
  steg.push({ trinn: 'tak', tittel: 'Raftebord, vindski, raftekasse og renner', tekst: `Raftebord 22×148 på sperreendene, ${n.type === 'valmtak' ? 'gjæret i hjørnene' : 'vindski 22×148 på vindskisperrene i gavlene'}. Raftekasse (undertak) under utstikket. Takrenner med fall 1:200 mot nedløp.`, tidTimer: 6 })
  steg.push({ trinn: 'kledning', tittel: 'Kledning', tekst: `${c.kledningsbord === 'lekt' ? 'Sort, UV-bestandig vindsperre og lektekledning 23×48 med 20 mm glipe' : 'Vindsperre (anbefalt) og stående kledning en-over-en'}, spikret i losholtene. Hold kledningen 30 mm ned over plata og min. 15 mm luft mot raftekassen.`, tidTimer: 14 })
  steg.push({ trinn: 'ferdig', tittel: 'Port, dører, vinduer og beslag', tekst: `Monter ${apningTekst(m)} etter leverandørens anvisning, med vannbrett over hver åpning, sålbenkbeslag under vinduene og foring rundt.`, tidTimer: 6 })
  return steg
}

function montering(c: GarasjeConfig): string[] {
  return monteringPlan(c).map((s) => `${s.tittel}: ${s.tekst}`)
}

function raad(c: GarasjeConfig): string[] {
  const m = modell(c)
  const { n } = m
  const r = [
    ...m.floyer.flatMap((f) => f.raad),
    `Planen er dimensjonert for snølast på mark sk = ${fmt(m.sk.sk, 1)} kN/m²${m.sk.status === 'manuell' ? ' (oppgitt)' : ''}. Velg kommune og høyde over havet i «Byggested» – takstoler, stendere og portbjelke dimensjoneres på nytt.`,
    'Svillen skal være impregnert og ligge på svillmembran – aldri rett på betong.',
    'Takstolene skal stå rett over stenderne. Bruk sperrebeslag i begge sider av hver takstol (vindsug).',
    'En uoppvarmet garasje må frostsikres annerledes enn en bolig – følg Byggforsk 521.111 for markisolasjon, eller støp ringmur til frostfri dybde.',
    'Kontroller portleverandørens krav (overhøyde, sidemål, innvendig dybde for skinner) før du bygger portåpningen.',
    'Behandle kledningen innen ett år; endeved og kuttflater skal grunnes.',
  ]
  if (m.minVinkel) r.push(`Takstolene holder ikke ved ${fmt(n.vinkel, 0)}° for dette spennet – øk takvinkelen til minst ${m.minVinkel}°.`)
  if (n.tekke === 'shingel' && n.vinkel < 15) r.push('Asfaltshingel krever minst 15° takvinkel – velg takpapp eller øk vinkelen.')
  if (n.tekke === 'stal' && n.vinkel < 6) r.push('Stålplater krever normalt minst 6° takvinkel.')
  return r
}

// ── 3D / bounds ────────────────────────────────────────────────────

/**
 * Hvor knappen for dør og vindu hører hjemme: på åpningen når den finnes,
 * ellers på en bar yttervegg med plass. Null når det ikke er noe ledig sted.
 */
function tilvalgSted(m: GarasjeModell, type: 'dor' | 'vindu'): { vegg: VeggId; s: number } | null {
  const har = m.apninger.find((a) => a.type === type)
  if (har) return { vegg: har.vegg, s: har.sc }
  const { B, D } = m.n
  const b = type === 'dor' ? DOR_BREDDE : VINDU_BREDDE
  const kand: Array<[HovedVegg, number]> = type === 'dor'
    ? [['venstre', -D / 4], ['venstre', D / 4], ['hoyre', -D / 4], ['hoyre', D / 4], ['bak', 0]]
    : [['bak', 0], ['hoyre', 0], ['venstre', 0], ['hoyre', D / 4], ['venstre', D / 4], ['bak', B / 4]]
  for (const [vegg, s] of kand) {
    if (vegg === m.n.motHus) continue
    const fri = (p: number, q: number) => s + b / 2 + 300 <= p || s - b / 2 - 300 >= q
    const langsZ = vegg === 'venstre' || vegg === 'hoyre'
    if (!m.apninger.filter((a) => a.vegg === vegg).every((a) => fri(a.a, a.b))) continue
    if (!m.floyer.filter((f) => f.geo.spec.side === vegg).every((f) => (langsZ ? fri(f.geo.z0, f.geo.z1) : fri(f.geo.x0, f.geo.x1)))) continue
    return { vegg, s }
  }
  return null
}

function buildMesh(c: GarasjeConfig, opts?: BuildOptions): THREE.Group {
  const m = modell(c)
  const tex = opts?.woodTexture ?? null
  // Fløyer kan ha eget treslag og egen beis. Del-id-en starter med fløyens id
  // («f1-…»), så materialet slås opp der før hovedbyggets brukes.
  const floyFarge = new Map<string, { treslag?: string; farge?: string }>()
  for (const f of m.floyer) {
    const sp = f.geo.spec
    if (sp.treslag || sp.farge) floyFarge.set(sp.id, { treslag: sp.treslag, farge: sp.farge })
  }
  const tre = (pid: string, darken = 1) => {
    const ov = opts?.overrides?.[pid]
    const eier = floyFarge.size ? floyFarge.get(pid.split('-')[0]) : undefined
    const base = new THREE.Color(resolveColor(ov?.treslag ?? eier?.treslag ?? c.treslag, ov?.farge ?? eier?.farge ?? c.farge)).multiplyScalar(darken)
    const mat = new THREE.MeshStandardMaterial({ color: base, roughness: 0.8, metalness: 0.04 })
    if (tex) mat.map = tex
    return mat
  }
  const g = byggGruppe(m.deler, { tre })
  // Ankre for rundknappene (tomme objekter – de påvirker ikke boksen).
  // Står der tilvalget hører hjemme: utenfor veggen tilvalget gjelder, og
  // utenpå fløyen når det allerede står en der.
  if (!opts?.tegning) {
    const { B, D } = m.n
    const yMid = (SLAB + m.n.H / 2) / 1000
    const floyPa = (side: HovedVegg) => m.floyer.find((f) => f.geo.spec.side === side)
    const ankerFloy = (side: HovedVegg): [number, number, number] => {
      const f = floyPa(side)
      if (side === 'venstre') return [((f ? f.geo.x0 : -B / 2) - 400) / 1000, yMid, 0]
      if (side === 'hoyre') return [((f ? f.geo.x1 : B / 2) + 400) / 1000, yMid, 0]
      return [0, yMid, ((f ? f.geo.z0 : -D / 2) - 400) / 1000]
    }
    const UTOVER: Record<HovedVegg, [number, number, number]> = { venstre: [-1, 0, 0], hoyre: [1, 0, 0], bak: [0, 0, -1], front: [0, 0, 1] }
    const ankre: Array<{ id: string; p: [number, number, number]; utover: [number, number, number] }> = [
      { id: 'floy-venstre', p: ankerFloy('venstre'), utover: UTOVER.venstre },
      { id: 'floy-hoyre', p: ankerFloy('hoyre'), utover: UTOVER.hoyre },
      { id: 'floy-bak', p: ankerFloy('bak'), utover: UTOVER.bak },
    ]
    /** Like utenfor en vegg, i høyden y over gulvet. */
    const paaVegg = (id: string, vegg: VeggId, sted: number, y: number) => {
      const v = m.vegger.find((w) => w.id === vegg)
      if (!v) return
      const u = (v.ytre - v.inn * 120) / 1000
      const h = (SLAB + y) / 1000
      ankre.push(v.akse === 'x' ? { id, p: [sted / 1000, h, u], utover: [0, 0, -v.inn] } : { id, p: [u, h, sted / 1000], utover: [-v.inn, 0, 0] })
    }
    const dor = tilvalgSted(m, 'dor')
    if (dor) paaVegg('sidedor', dor.vegg, dor.s, 1000)
    const vindu = tilvalgSted(m, 'vindu')
    if (vindu) paaVegg('vindu', vindu.vegg, vindu.s, 1600)
    if (m.n.motHus) paaVegg('husdor', m.n.motHus, 0, 1000)
    for (const a of ankre) {
      const o = new THREE.Object3D()
      o.position.set(a.p[0], a.p[1], a.p[2])
      o.userData.hotspot = a.id
      o.userData.utover = a.utover
      g.add(o)
    }
  }
  return g
}

/**
 * Dra-håndtak for fløyene: ett for utstikket, ett i hver ende for lengden, og
 * ett for vegghøyden. Å dra i en ende flytter bare den enden – motsatt ende
 * står stille – som når man drar i kanten av en boks.
 */
function handtak(c: GarasjeConfig): Handtak[] {
  const m = modell(c)
  const ut: Handtak[] = []
  const specs = m.floyer.map((f) => f.geo.spec)
  const skrivFloyer = (liste: FloySpec[]) => skrivListe(FELT.floyer, liste) as Partial<DesignConfig>
  const bytt = (id: string, endring: Partial<FloySpec>) => {
    const ny = specs.map((s2) => (s2.id === id ? { ...s2, ...endring } : s2))
    // To rom kan ikke stå oppå hverandre: draget stopper der de møtes.
    return antallOverlapp(ny, m.n.B, m.n.D) > antallOverlapp(specs, m.n.B, m.n.D) ? {} : skrivFloyer(ny)
  }

  for (const f of m.floyer) {
    const { geo } = f
    const spec = geo.spec
    const langsZ = geo.spennAkse === 'x'
    const mm = (v: number) => v / 1000
    const midtLangs = langsZ ? (geo.z0 + geo.z1) / 2 : (geo.x0 + geo.x1) / 2
    const yMid = mm((SLAB + geo.yUte) / 2)

    // Utstikk: håndtak midt på den ytre veggen, drar vinkelrett ut fra bygget.
    const utover = spec.side === 'venstre' || spec.side === 'bak' ? -1 : 1
    const ytre = langsZ ? (spec.side === 'venstre' ? geo.x0 : geo.x1) : spec.side === 'bak' ? geo.z0 : geo.z1
    ut.push({
      id: `${spec.id}-utstikk`,
      label: 'Fløyens utstikk',
      pos: langsZ ? [mm(ytre + utover * 150), yMid, mm(midtLangs)] : [mm(midtLangs), yMid, mm(ytre + utover * 150)],
      akse: langsZ ? 'x' : 'z',
      verdi: Math.round(spec.utstikk / 10),
      min: 120,
      maks: 600,
      steg: 5,
      retning: utover,
      skriv: (v) => bytt(spec.id, { utstikk: Math.round(v * 10) }),
    })

    // Lengde: ett håndtak i hver ende. Motsatt ende holdes i ro ved at
    // forskyvningen flyttes halve endringen.
    for (const ende of [-1, 1] as const) {
      const sEnde = langsZ ? (ende < 0 ? geo.z0 : geo.z1) : ende < 0 ? geo.x0 : geo.x1
      const midtUt = langsZ ? (geo.x0 + geo.x1) / 2 : (geo.z0 + geo.z1) / 2
      ut.push({
        id: `${spec.id}-lengde-${ende}`,
        label: 'Fløyens lengde',
        pos: langsZ ? [mm(midtUt), yMid, mm(sEnde + ende * 150)] : [mm(sEnde + ende * 150), yMid, mm(midtUt)],
        akse: langsZ ? 'z' : 'x',
        verdi: Math.round(spec.lengde / 10),
        min: 120,
        maks: Math.round((spec.integrert ? Math.min(maksDelLengde(c, spec.side, m.n.B, m.n.D), (langsZ ? m.n.D : m.n.B) / 2 - ende * (langsZ ? (ende < 0 ? geo.z1 : geo.z0) : ende < 0 ? geo.x1 : geo.x0)) : langsZ ? n(c).D : n(c).B) / 10),
        steg: 5,
        retning: ende,
        skriv: (v) => {
          const nyLengde = Math.round(v * 10)
          const flytt = ((nyLengde - spec.lengde) / 2) * ende
          return bytt(spec.id, { lengde: nyLengde, forskyvning: Math.round(spec.forskyvning + flytt) })
        },
      })
    }

    if (spec.integrert) continue // samme vegghøyde som resten av bygget
    // Vegghøyde ytterst.
    ut.push({
      id: `${spec.id}-hoyde`,
      label: 'Fløyens vegghøyde',
      pos: langsZ ? [mm(ytre + utover * 150), mm(SLAB + spec.hoyde + 200), mm(midtLangs)] : [mm(midtLangs), mm(SLAB + spec.hoyde + 200), mm(ytre + utover * 150)],
      akse: 'y',
      verdi: Math.round(spec.hoyde / 10),
      min: 190,
      maks: 280,
      steg: 5,
      skriv: (v) => bytt(spec.id, { hoyde: Math.round(v * 10) }),
    })
  }
  return ut
}

/** Hovedmålene (mm) uten å bygge hele modellen. */
const n = (c: GarasjeConfig) => normaliser(c)

/**
 * Rundknappene på modellen: legg til eller fjern en fløy på hver side, og de
 * vanligste åpningene. Poenget er at kunden skal kunne realisere en tanke med
 * ett klikk der tingen hører hjemme, i stedet for å lete i panelet.
 */
function hotspots(c: GarasjeConfig): Hotspot[] {
  const m = modell(c)
  const specs = m.floyer.map((f) => f.geo.spec)
  const apninger = m.apninger.filter((a) => a.type !== 'passasje').map((a) => a.spec)
  const ut: Hotspot[] = []

  const nyFloy = (side: HovedVegg): FloySpec => ({
    id: `f${specs.length + 1}`,
    side,
    utstikk: Math.round(Math.min(3000, Math.max(1800, m.n.B * 0.6))),
    lengde: Math.round((side === 'venstre' || side === 'hoyre' ? m.n.D : m.n.B) * 0.5),
    forskyvning: 0,
    hoyde: 2200,
    festehoyde: 0,
    bruk: 'bod',
    tak: 'pult',
    terrasse: false,
  })
  for (const side of ['venstre', 'hoyre', 'bak'] as HovedVegg[]) {
    const finnes = specs.find((f) => f.side === side)
    if (finnes?.integrert) continue // formen endres i planen, ikke med en tilbyggknapp
    if (!finnes && antallOverlapp([...specs, nyFloy(side)], m.n.B, m.n.D) > antallOverlapp(specs, m.n.B, m.n.D)) continue
    ut.push({
      id: `floy-${side}`,
      tittel: side === 'bak' ? 'Tilbygg bak' : `Tilbygg på ${side === 'venstre' ? 'venstre' : 'høyre'} side`,
      tekst: 'Bod, carport eller isolert rom med eget pulttak som faller ut fra garasjen. Du kan dra i den etterpå for å endre størrelsen.',
      aktiv: Boolean(finnes),
      paa: skrivListe(FELT.floyer, [...specs, nyFloy(side)]) as Partial<DesignConfig>,
      av: skrivListe(FELT.floyer, specs.filter((f) => f.side !== side)) as Partial<DesignConfig>,
    })
  }

  // Sidedør og vindu – de to tilvalgene folk oftest vil ha.
  const harDor = apninger.find((a) => a.type === 'dor')
  const dorSted = tilvalgSted(m, 'dor')
  if (dorSted) ut.push({
    id: 'sidedor',
    tittel: 'Sidedør',
    tekst: 'Vanlig ytterdør i sideveggen, så du slipper å åpne porten for å komme inn.',
    aktiv: Boolean(harDor),
    paa: skrivListe(FELT.apninger, [...apninger, { id: `dor${apninger.length + 1}`, vegg: dorSted.vegg, senter: Math.round(dorSted.s), bredde: DOR_BREDDE, hoyde: DOR_HOYDE, brystning: 0, type: 'dor', etasje: 0 }]) as Partial<DesignConfig>,
    av: skrivListe(FELT.apninger, apninger.filter((a) => a.type !== 'dor')) as Partial<DesignConfig>,
  })
  if (m.n.motHus) {
    const husDor = apninger.find((a) => a.vegg === m.n.motHus && a.type === 'dor')
    ut.push({
      id: 'husdor',
      tittel: 'Dør inn til boligen',
      tekst: 'Innvendig forbindelse mellom garasjen og huset. Husk brannkrav mellom garasje og bolig (TEK17 § 11-9: EI30 og selvlukkende dør).',
      aktiv: Boolean(husDor),
      paa: skrivListe(FELT.apninger, [...apninger, { id: `dor${apninger.length + 1}`, vegg: m.n.motHus, senter: 0, bredde: DOR_BREDDE, hoyde: DOR_HOYDE, brystning: 0, type: 'dor', etasje: 0 }]) as Partial<DesignConfig>,
      av: skrivListe(FELT.apninger, apninger.filter((a) => a !== husDor)) as Partial<DesignConfig>,
    })
  }
  const harVindu = apninger.find((a) => a.type === 'vindu')
  const vinduSted = tilvalgSted(m, 'vindu')
  if (vinduSted) ut.push({
    id: 'vindu',
    tittel: 'Vindu',
    tekst: 'Dagslys inn i garasjen. Legg til flere og plasser dem fritt under «Åpninger».',
    aktiv: Boolean(harVindu),
    paa: skrivListe(FELT.apninger, [...apninger, { id: `vindu${apninger.length + 1}`, vegg: vinduSted.vegg, senter: Math.round(vinduSted.s), bredde: VINDU_BREDDE, hoyde: VINDU_HOYDE, brystning: VINDU_BRYSTNING, type: 'vindu', etasje: 0 }]) as Partial<DesignConfig>,
    av: skrivListe(FELT.apninger, apninger.filter((a) => a.type !== 'vindu')) as Partial<DesignConfig>,
  })
  return ut
}

function bounds(c: GarasjeConfig) {
  const m = modell(c)
  const e = omslutt(m.deler, (d) => d.part !== 'plate')
  return { x: (2 * Math.max(Math.abs(e.min[0]), Math.abs(e.max[0]))) / 1000, y: e.max[1] / 1000, z: (2 * Math.max(Math.abs(e.min[2]), Math.abs(e.max[2]))) / 1000 }
}

export const garasje: ProductTemplate<GarasjeConfig> & {
  beregningsgrunnlag: (c: GarasjeConfig) => Beregningsgrunnlag
  monteringPlan: (c: GarasjeConfig) => MonteringSteg[]
} = {
  id: 'garasje',
  navn: 'Garasje',
  ikon: 'faWarehouse',
  bilde: '/images/products/garasje-3d.webp',
  beskrivelse: 'Tegn garasjen i 3D – enkel eller dobbel, på støpt plate, med takstoler, beregnet portbjelke og stående kledning. Dimensjonert etter Eurokode for snølasten der du bor.',
  seoBeskrivelse: 'Tegn garasjen i 3D – enkel eller dobbel, med takstoler og portbjelke. Få materialliste, prisestimat og byggeplan etter snølasten der du bor.',
  tilgjengelig: true,
  // Står alltid øverst i panelet: det kunden må ta stilling til her og nå,
  // ikke byggeråd som hører hjemme i planen.
  merknad: (c) => {
    const ms = modell(c).meldinger
    return ms.length ? (ms.length > 1 ? `${ms[0]} (+ ${ms.length - 1} til i Statikk)` : ms[0]) : ''
  },
  fraPris: 990,
  leveranser: ['plan'],
  defaultConfig: {
    bredde: 360,
    dybde: 600,
    hoyde: 250,
    garasjetype: 'enkel',
    porthoyde: 210,
    kledningsbord: '19x148',
    taktype: 'saltak',
    takvinkel: 27,
    takutstikk: 30,
    takretning: 'bak',
    moneretning: 'dybde',
    apninger: '',
    floyer: '',
    form: 'rektangel',
    bygg: '',
    inntilHus: '',
    taktekke: 'takpapp',
    takpapp: true,
    treslag: 'impregnert',
    farge: 'morkegra',
    utforelse: 'solid',
  },
  former: {
    key: 'form',
    label: 'Grunnform',
    choices: [
      { id: 'rektangel', label: 'Rektangel', ikon: 'plan-rektangel', note: 'Ett volum', patch: { floyer: '', bygg: 'ett' } },
      { id: 'l', label: 'L-form', ikon: 'plan-l', note: 'Ett bygg med vinkel', patch: { floyer: '', bygg: 'ett' }, patchFor: takForDeler },
      { id: 't', label: 'T-form', ikon: 'plan-t', note: 'Ett bygg med del midt på siden', patch: { floyer: '', bygg: 'ett' }, patchFor: takForDeler },
      { id: 'u', label: 'U-form', ikon: 'plan-u', note: 'Ett bygg rundt et åpent tun', patch: { floyer: '', bygg: 'ett' }, patchFor: takForDeler },
    ],
  },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 300, max: 800, step: 10, axis: 'x' },
    { key: 'dybde', label: 'Dybde', min: 500, max: 900, step: 10, axis: 'z' },
    { key: 'hoyde', label: 'Vegghøyde', min: 220, max: 300, step: 5, axis: 'y' },
    { key: 'porthoyde', label: 'Porthøyde (lysåpning)', min: 200, max: 250, step: 5, axis: 'y', handle: false, markers: [200, 210, 213, 225, 250] },
    { key: 'takvinkel', label: 'Takvinkel', min: 5, max: 45, step: 0.5, unit: '°', axis: 'y', handle: false, markers: [10, 15, 22.5, 27, 30, 38], visibleWhen: (c) => c.taktype !== 'flatt' },
    // Flatt tak skal ha fall til avrenning (SINTEF Byggforsk 525.207: ≥ 1:40).
    { key: 'takvinkel', label: 'Fall til avrenning', min: 2, max: 5, step: 0.5, unit: '°', axis: 'y', handle: false, markers: [2, 3, 4], visibleWhen: (c) => c.taktype === 'flatt' },
    { key: 'takutstikk', label: 'Takutstikk', min: 10, max: 50, step: 5, axis: 'y', handle: false, visibleWhen: (c) => c.taktype !== 'flatt' },
  ],
  alternativer: [
    { key: 'garasjetype', label: 'Type', choices: [{ id: 'enkel', label: 'Enkel (1 port)' }, { id: 'dobbel', label: 'Dobbel (2 porter)', patch: { bredde: 650 } }] },
    {
      key: 'taktype',
      label: 'Taktype',
      choices: [
        { id: 'saltak', label: 'Saltak', note: 'W-takstoler', patch: { takvinkel: 27, takutstikk: 30 } },
        { id: 'pulttak', label: 'Pulttak', note: 'Pulttakstoler', visibleWhen: (c) => !harDeler(c), patch: { takvinkel: 10, taktekke: 'stålplater' } },
        { id: 'valmtak', label: 'Valmtak', note: 'Grat og skiftesperrer', visibleWhen: (c) => !harDeler(c), patch: { takvinkel: 25 } },
        { id: 'flatt', label: 'Flatt (funkis)', note: 'Kompakttak med minimumsfall, parapet rundt og uten takutstikk.', patch: { takvinkel: 2, takretning: 'venstre', takutstikk: 0, taktekke: 'takpapp' } },
      ],
    },
    { key: 'takretning', label: 'Fallretning', visibleWhen: (c) => (c.taktype === 'pulttak' || c.taktype === 'flatt') && !harDeler(c), choices: [{ id: 'venstre', label: 'Mot venstre' }, { id: 'hoyre', label: 'Mot høyre' }, { id: 'bak', label: 'Bakover' }, { id: 'front', label: 'Framover', note: 'Lav side over porten.' }] },
    { key: 'moneretning', label: 'Møneretning', visibleWhen: (c) => c.taktype === 'saltak' && !harDeler(c), choices: [{ id: 'dybde', label: 'Gavl mot port' }, { id: 'bredde', label: 'Møne langs port' }] },
    { key: 'taktekke', label: 'Taktekke', choices: [{ id: 'takpapp', label: 'Takpapp', note: 'På 18 mm kryssfiner' }, { id: 'shingel', label: 'Shingel', note: 'Min. 15°' }, { id: 'stålplater', label: 'Stålplater', note: 'På lekter, min. 6°' }] },
    {
      key: 'utforelse',
      label: 'Dimensjonering',
      choices: [
        { id: 'solid', label: 'Solid (anbefalt)', note: 'Plate 120 mm, limtre portbjelke ≥ 90 × 225, takstolgurter 48 × 148/198/223 etter spenn – større der lasten krever (NS-EN 1995).' },
        { id: 'minimum', label: 'Beregnet minimum', note: 'Slankeste dimensjoner som holder etter Eurokode 5.' },
      ],
    },
    {
      key: 'inntilHus',
      label: 'Plassering',
      choices: [
        { id: '', label: 'Frittstående' },
        { id: 'bak', label: 'Inntil hus – bakvegg', note: 'Garasjen settes inntil boligen. Veggen mot huset kles ikke, og tiltaket vurderes som tilbygg.' },
        { id: 'venstre', label: 'Inntil hus – venstre' },
        { id: 'hoyre', label: 'Inntil hus – høyre' },
      ],
    },
    { key: 'kledningsbord', label: 'Kledning', choices: [{ id: '19x148', label: 'Stående 19×148' }, { id: '19x98', label: 'Stående 19×98' }, { id: 'lekt', label: 'Lekt 23×48', note: 'Lektekledning på sort duk' }] },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'gran', 'royal', 'lerk', 'kebony']) },
    { key: 'farge', label: 'Farge / beis', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn']) },
  ],
  parts: [
    { key: 'plate', label: 'Betongplate' },
    { key: 'konstruksjon', label: 'Stenderverk' },
    { key: 'spaer', label: 'Takstoler / sperrer' },
    { key: 'kledning', label: 'Kledning' },
    { key: 'tak', label: 'Tak' },
    { key: 'port', label: 'Garasjeport' },
    { key: 'kontekst', label: 'Boligen (kontekst)' },
  ],
  beregn,
  kappliste,
  tegning2D,
  soknadTegning,
  byggeregler,
  beregningsgrunnlag,
  monteringPlan,
  montering,
  raad,
  handtak,
  hotspots,
  buildMesh,
  bounds,
}

/** Til tester/QA. */
export const garasjeModell = (c: Partial<GarasjeConfig>) => modell({ ...garasje.defaultConfig, ...c } as GarasjeConfig)

/**
 * Åpningene i gjeldende design: kundens egne hvis hen har komponert noe, ellers
 * standardportene modellen avleder. Editoren bruker dette som utgangspunkt, så
 * portene ikke forsvinner idet kunden legger til sitt første vindu.
 */
export const garasjeApninger = (c: Partial<GarasjeConfig>): ApningSpec[] =>
  garasjeModell(c).apninger.filter((a) => a.type !== 'passasje').map((a) => a.spec)

/** En strekning yttervegg der en dør, port eller et vindu kan stå. */
export interface PlanVegg { id: VeggId; akse: 'x' | 'z'; ytre: number; inn: number; s0: number; s1: number; midt: number }

/** Ytterveggene og åpningene slik de faktisk står – til planeditoren. */
export function garasjePlan(c: Partial<GarasjeConfig>): { vegger: PlanVegg[]; apninger: Array<{ spec: ApningSpec; vegg: PlanVegg; a: number; b: number }>; meldinger: string[] } {
  const m = garasjeModell(c)
  const hel = (v: Vegglinje): PlanVegg => ({ id: v.id, akse: v.akse, ytre: v.ytre, inn: v.inn, s0: v.s0, s1: v.s1, midt: (v.s0 + v.s1) / 2 })
  const vegger = m.vegger.flatMap((v) => {
    let biter: Array<[number, number]> = [[v.s0 + HJORNE_MARG, v.s1 - HJORNE_MARG]]
    for (const f of m.floyer.filter((x) => x.geo.spec.side === v.id && (x.geo.spec.integrert || x.geo.spec.bruk !== 'carport'))) {
      const [a, b] = v.akse === 'z' ? [f.geo.z0, f.geo.z1] : [f.geo.x0, f.geo.x1]
      biter = biter.flatMap(([p, q]): Array<[number, number]> => [[p, Math.min(q, a - 310)], [Math.max(p, b + 310), q]])
    }
    return biter.filter(([p, q]) => q - p >= 400).map(([p, q]) => ({ ...hel(v), s0: p, s1: q }))
  })
  const apninger = m.apninger.filter((a) => a.type !== 'passasje').map((a) => ({ spec: a.spec, vegg: hel(m.vegger.find((v) => v.id === a.vegg)!), a: a.a, b: a.b }))
  return { vegger, apninger, meldinger: m.meldinger }
}

/** Plassen en åpning kan flyttes innenfor på hver vegg (mm fra veggmidten). */
export function garasjeVeggrom(c: Partial<GarasjeConfig>): Record<VeggId, { halv: number; maksBredde: number }> {
  const m = garasjeModell(c)
  const ut = {} as Record<VeggId, { halv: number; maksBredde: number }>
  for (const v of m.vegger) {
    const lov0 = v.s0 + HJORNE_MARG
    const lov1 = v.s1 - HJORNE_MARG
    ut[v.id] = { halv: Math.max(0, (lov1 - lov0) / 2), maksBredde: Math.max(0, lov1 - lov0) }
  }
  return ut
}

/** Innvendig høyde fra gulv til underkant toppsvill (mm) – taket på en åpning. */
export const garasjeVegghoyde = (c: Partial<GarasjeConfig>): number => {
  const m = garasjeModell(c)
  return m.yPlate - 2 * 48 - 100
}
