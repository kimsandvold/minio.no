import * as THREE from 'three'
import type { Bom, BuildOptions, KapplisteDel, ProductTemplate } from '../types'
import type { BomLinePlan, HefteInfo, HefteTips, KapplisteDelPlan, Kursopplegg, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { PRISER, prisFor } from '../priser'
import { rundOppKapp, rundVinkel } from '../geometri'
import { basis, lagMatFabrikk, plasser, stegTilTekst } from './smaa-felles'

/**
 * Fuglekasse / fuglehus – parametrisk template for små sløyd- og
 * hobbyprosjekter, i nivåer fra nybegynner (pulttak) til avansert (laftet
 * hytte med spontak).
 *
 * Treverket er høvlet bord 21 mm (21×95 / 120 / 145 / 195). Templatet velger
 * den smaleste bordbredden som rommer den bredeste enkeltdelen, og kløyver de
 * andre delene av samme bord – så handlelista blir «ett bord». Tekking (sink,
 * kobber eller spon) og hullbeskytter kommer i tillegg.
 *
 * ÉN KILDE: `geo(c)` gir hver fysiske del som en plate (2D-omriss i platens
 * plan + tykkelse + plassering). Den samme lista gir 3D-meshene, kapplista og
 * materiallista, og kontrollerModell() finner ingen avvik mellom dem.
 *
 * Mål i config er INNVENDIGE mål i cm (bunnflate og høyde fra bunnen til
 * frontens overkant); hullet er i mm. Koordinater: x = bredde, y = opp,
 * z = dybde med front mot +z.
 */

export interface FuglekasseConfig {
  modell: string // se MODELLER
  art: string // 'blameis' | 'kjottmeis' | 'spurv' | 'star'
  bredde: number // cm, innvendig
  dybde: number // cm, innvendig
  hoyde: number // cm, innvendig (bunn → frontens overkant)
  hull: number // mm
  takvinkel: number // grader
  tekking: string // 'tre' | 'sink' | 'kobber' | 'spon'
  hullring: string // 'ingen' | 'tre' | 'kobber' | 'sink'
  opphengslist: boolean
  /** 'hobby' | 'kursleder' – kurslederpakken har kursopplegg, klassesett, HMS og elevark. */
  pakke: string
  deltakere: number
  treslag: string
  farge: string
  takfarge: string
  [key: string]: number | string | boolean
}

// ── Konstanter ───────────────────────────────────────────────────────

/** Bordtykkelse (cm). */
const T = 2.1
/** Standard bordbredder for høvlet 21 mm (cm). */
const BORD = [9.5, 12, 14.5, 19.5] as const
/** Bunnen ligger så mye inn fra underkanten (dryppkant), cm. */
const BUNN_INN = 1
/** Fas på synlige kanter (cm) – gir et ferdig, håndhøvlet uttrykk. */
const FAS = 0.18
/** Metallplate (sink/kobber) – vist litt tykkere enn 0,5 mm så den synes. */
const METALL_T = 0.12
/** Spon: tykkelse, bredde, lengde og synlig del (cm). */
const SPON = { t: 0.35, b: 3.2, l: 5.6, synlig: 2.6 }

const NIVA = ['', 'Nybegynner', 'Litt øvet', 'Middels', 'Øvet', 'Avansert'] as const

const MODELLER: Record<string, { navn: string; nivaa: number; kasse: boolean; note: string }> = {
  pulttak: { navn: 'Pulttak', nivaa: 1, kasse: true, note: 'Rette kapp og ett skråsnitt – det perfekte første prosjektet.' },
  klassisk: { navn: 'Klassisk', nivaa: 2, kasse: true, note: 'Saltak med mønelist og hullbeskytter – den tidløse kassen.' },
  halvapen: { navn: 'Halvåpen', nivaa: 2, kasse: true, note: 'Åpen front for rødstrupe, linerle og gråfluesnapper.' },
  foringshus: { navn: 'Fôringshus', nivaa: 3, kasse: false, note: 'Fuglebrett med saltak og pyntehull i gavlene.' },
  funkis: { navn: 'Funkis', nivaa: 3, kasse: true, note: 'Svevende flatt tak, delt front og metallring rundt hullet.' },
  ahytte: { navn: 'A-hytte', nivaa: 4, kasse: true, note: 'Bratt blikktak helt ned til bakken – falset og beslått.' },
  laft: { navn: 'Laftet hytte', nivaa: 5, kasse: true, note: 'Laftede stokker med laftehoder og spontak i fiskeskjell.' },
}

/**
 * Veiledende mål per art (inngangshull, innvendig bunn og høyde). Tallene er
 * vanlige anbefalinger for fuglekasser og vises som «ca.».
 */
const ARTER: Record<string, { navn: string; hull: number; bredde: number; dybde: number; hoyde: number }> = {
  blameis: { navn: 'Blåmeis', hull: 27, bredde: 11, dybde: 10, hoyde: 20 },
  kjottmeis: { navn: 'Kjøttmeis', hull: 32, bredde: 12, dybde: 10, hoyde: 22 },
  spurv: { navn: 'Spurv', hull: 35, bredde: 13, dybde: 10, hoyde: 22 },
  star: { navn: 'Stær', hull: 48, bredde: 15, dybde: 15, hoyde: 30 },
}

const METALL: Record<string, { navn: string; farge: number; ruhet: number }> = {
  sink: { navn: 'sink', farge: 0x9ea5aa, ruhet: 0.42 },
  kobber: { navn: 'kobber', farge: 0xc07a4f, ruhet: 0.34 },
}

/** Ferdige utseender per modell – brukes både av modellvalget og som oppsett. */
const UTSEENDE: Record<string, Partial<FuglekasseConfig>> = {
  pulttak: { art: 'blameis', bredde: 11, dybde: 10, hoyde: 20, hull: 27, takvinkel: 12, tekking: 'tre', hullring: 'ingen', opphengslist: true, treslag: 'furu', farge: 'ubehandlet', takfarge: 'ubehandlet' },
  klassisk: { art: 'kjottmeis', bredde: 12, dybde: 10, hoyde: 22, hull: 32, takvinkel: 50, tekking: 'tre', hullring: 'tre', opphengslist: true, treslag: 'furu', farge: 'lysgra', takfarge: 'morkegra' },
  halvapen: { bredde: 12, dybde: 10, hoyde: 16, takvinkel: 12, tekking: 'tre', hullring: 'ingen', opphengslist: true, treslag: 'furu', farge: 'ubehandlet', takfarge: 'gronn' },
  foringshus: { bredde: 30, dybde: 20, hoyde: 16, takvinkel: 40, tekking: 'tre', hullring: 'ingen', opphengslist: false, treslag: 'furu', farge: 'klar', takfarge: 'gronn' },
  funkis: { art: 'kjottmeis', bredde: 12, dybde: 10, hoyde: 22, hull: 32, takvinkel: 4, tekking: 'tre', hullring: 'sink', opphengslist: true, treslag: 'furu', farge: 'sort', takfarge: 'klar' },
  ahytte: { art: 'blameis', bredde: 16, dybde: 11, hoyde: 20, hull: 27, takvinkel: 70, tekking: 'sink', hullring: 'sink', opphengslist: true, treslag: 'furu', farge: 'klar', takfarge: 'klar' },
  laft: { art: 'kjottmeis', bredde: 12, dybde: 10, hoyde: 20, hull: 32, takvinkel: 42, tekking: 'spon', hullring: 'tre', opphengslist: true, treslag: 'furu', farge: 'klar', takfarge: 'lysgra' },
}

// ── Små vektorhjelpere (cm) ──────────────────────────────────────────

type V3 = [number, number, number]
type P2 = [number, number]
const v = (x: number, y: number, z: number): V3 => [x, y, z]
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const X: V3 = [1, 0, 0]
const Y: V3 = [0, 1, 0]
const Z: V3 = [0, 0, 1]
const NULL: V3 = [0, 0, 0]
const rad = (g: number) => (g * Math.PI) / 180

// ── Platen: én fysisk del ────────────────────────────────────────────

type Mat = 'vegg' | 'aksent' | 'sink' | 'kobber'

interface Plate {
  navn: string
  /** Lag for synlighet, paint bucket og byggetrinn. */
  part: 'bunn' | 'ramme' | 'kledning' | 'tak' | 'list' | 'beslag'
  pid: string
  /** Omriss i platens plan (cm): u langs U, v langs V. */
  poly: P2[]
  hull?: Array<{ u: number; v: number; r: number }>
  /**
   * Tverrsnitt i (v, tykkelse) – for bord med skrått langsnitt (gjæring i
   * mønet). Satt = geometrien ekstruderes langs u over `poly`s lengde.
   */
  snitt?: P2[]
  /** Snittet uten fas (til tegninger). */
  snittRa?: P2[]
  /** Origo, u-akse, v-akse og tykkelsesretning (enhetsvektorer, cm). */
  O: V3
  U: V3
  V: V3
  N: V3
  t?: number
  /** Fas på kantene (cm). Utelatt = FAS for bord, 0 for tynne deler. */
  fas?: number
  mat?: Mat
  /** Mørkt innvendig bak hullet (inngangshull i en kasse). */
  morkHull?: boolean
  vinkler?: [number, number]
  merknad?: string
  /** Splittvisning: retning delen flyttes ut. */
  ut?: V3
}

const erMetall = (p: Plate) => p.mat === 'sink' || p.mat === 'kobber'

/** Utstrekning langs u og v (cm) – geometri. */
function spenn(p: Plate) {
  const us = p.poly.map((q) => q[0])
  const vs = p.poly.map((q) => q[1])
  return { du: Math.max(...us) - Math.min(...us), dv: Math.max(...vs) - Math.min(...vs) }
}

/** Lengde (langs åren, lengste mål) og bredde (det bordet kløyves til). */
function utstrekning(p: Plate) {
  const { du, dv } = spenn(p)
  return { lengde: Math.max(du, dv), bredde: Math.min(du, dv) }
}

/** Kappelengde i hele cm – delt av 3D-infoen og kapplista. */
const kappCmFor = (lengde: number) => Math.round(rundOppKapp(lengde * 10) / 10)

const rekt = (l: number, b: number): P2[] => [[0, 0], [l, 0], [l, b], [0, b]]

/** Sirkel som polygon (for hullringer). */
const sirkel = (cu: number, cv: number, r: number, n = 40): P2[] =>
  Array.from({ length: n }, (_, i) => [cu + r * Math.cos((i / n) * Math.PI * 2), cv + r * Math.sin((i / n) * Math.PI * 2)] as P2)

/** Fas på hjørnene i et konvekst tverrsnitt. */
function fasHjorner(poly: P2[], f: number): P2[] {
  const ut: P2[] = []
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const p = poly[i]
    const a = poly[(i + n - 1) % n]
    const b = poly[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1])
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const fa = Math.min(f, la / 3)
    const fb = Math.min(f, lb / 3)
    ut.push([p[0] + ((a[0] - p[0]) / la) * fa, p[1] + ((a[1] - p[1]) / la) * fa])
    ut.push([p[0] + ((b[0] - p[0]) / lb) * fb, p[1] + ((b[1] - p[1]) / lb) * fb])
  }
  return ut
}

// ── Geometri ─────────────────────────────────────────────────────────

/** En takflate (oversiden) som tekking kan legges på. */
interface Takflate {
  /** Øverste hjørne (ved mønet / bakkant), på takbordenes overside. */
  O: V3
  /** Langs takfoten. */
  A: V3
  /** Ned langs fallet. */
  D: V3
  /** Ut av takflaten. */
  N: V3
  lenA: number
  lenD: number
  /** Saltak: flaten møter en annen i mønet (da får den mønebeslag/-list). */
  mone: boolean
}

interface Geo {
  plater: Plate[]
  /** Valgt bordbredde (cm) – alle tredeler kløyves av denne. */
  bord: number
  /** Hullets senterhøyde over bunnen (cm), om det er hull. */
  hullHoyde?: number
  meldinger: string[]
}

/** Del en flate på `bredde` cm i like bord som får plass i `bord`. */
function delIBord(bredde: number, bord: number): number[] {
  const n = Math.max(1, Math.ceil(bredde / bord - 1e-6))
  return Array.from({ length: n }, () => bredde / n)
}

/**
 * Saltak (to takflater) over et tverrsnitt. `tverr` er den horisontale aksen
 * i snittet (takfallet), `langs` aksen mønet går langs. Undersiden av taket går
 * gjennom (±s0, yE) og stiger mot mønet i `a` grader. Øverste bord på hver side
 * har et loddrett langsnitt (gjæring), så sidene møtes tett i mønet.
 */
function saltak(opts: { tverr: V3; langs: V3; l0: number; l1: number; s0: number; yE: number; a: number; utstikk: number; bord: number; navn: string; pid: string }): { plater: Plate[]; flater: Takflate[] } {
  const { tverr, langs, l0, l1, s0, yE, a, utstikk, bord, navn, pid } = opts
  const ca = Math.cos(rad(a))
  const sa = Math.sin(rad(a))
  const ta = Math.tan(rad(a))
  const yA = yE + s0 * ta
  const L = l1 - l0
  const pkt = (s: number, y: number, l: number): V3 => add(add(add(NULL, tverr, s), Y, y), langs, l)
  const plater: Plate[] = []
  const flater: Takflate[] = []
  const bTot = (s0 + utstikk) / ca
  const gjaer = T * ta

  for (const retning of [1, -1] as const) {
    const navnSide = retning > 0 ? 'høyre' : 'venstre'
    const Vd: V3 = add(mul(tverr, retning * ca), Y, -sa)
    const N: V3 = add(mul(tverr, retning * sa), Y, ca)
    const O0 = pkt(0, yA, l0)
    const deler = delIBord(bTot + gjaer, bord)
    let off = 0
    deler.forEach((b, i) => {
      const under = i === 0 ? b - gjaer : b
      const sist = i === deler.length - 1
      // Takfoten får en skråfas på undersiden – kanten ser tynnere og lettere ut.
      const fot = sist ? Math.min(1.1, under * 0.25) : 0
      const snitt0: P2[] = i === 0 ? [[0, 0], [under, 0], [under, T], [-gjaer, T]] : [[0, 0], [b, 0], [b, T], [0, T]]
      const snitt: P2[] = fot > 0
        ? snitt0.flatMap((q, k) => (k === 1 ? [[q[0] - fot, 0], [q[0], T * 0.45]] as P2[] : [q]))
        : snitt0
      plater.push({
        navn: `${navn} ${navnSide}`,
        part: 'tak',
        pid: `${pid}-${retning > 0 ? 'h' : 'v'}-${i}`,
        poly: rekt(L, b),
        snitt: fasHjorner(snitt, 0.12),
        snittRa: snitt,
        O: add(O0, Vd, off),
        U: langs,
        V: Vd,
        N,
        mat: 'aksent',
        vinkler: [0, 0],
        merknad: i === 0 ? `Mønekanten sages på langs med ${Math.round(a)}° skråsnitt (gjæring mot den andre siden)` : sist ? 'Undersiden av takfoten fases' : undefined,
        ut: add(N, Y, 0.3),
      })
      off += under
    })
    flater.push({ O: add(add(O0, N, T), Vd, -gjaer), A: langs, D: Vd, N, lenA: L, lenD: bTot + gjaer, mone: true })
  }
  return { plater, flater }
}

/** Pulttak / flatt tak: fall fra bak (høy) mot front. */
function pulttak(opts: { xSpenn: number; z0: number; z1: number; yFront: number; a: number; utF: number; utB: number; utS: number; bord: number; navn: string; pid: string }): { plater: Plate[]; flater: Takflate[] } {
  const { xSpenn, z0, z1, yFront, a, utF, utB, utS, bord, navn, pid } = opts
  const ta = Math.tan(rad(a))
  const ca = Math.cos(rad(a))
  const sa = Math.sin(rad(a))
  const zB = z0 - utB
  const zF = z1 + utF
  const lengde = (zF - zB) / ca
  const yB = yFront + (z1 - zB) * ta
  const bredde = xSpenn + 2 * utS
  const deler = delIBord(bredde, bord)
  const plater: Plate[] = []
  let x = -bredde / 2
  const Ud: V3 = [0, -sa, ca]
  const N: V3 = [0, ca, sa]
  deler.forEach((b, i) => {
    plater.push({
      navn,
      part: 'tak',
      pid: `${pid}-${i}`,
      poly: rekt(lengde, b),
      O: v(x, yB, zB),
      U: Ud,
      V: X,
      N,
      mat: 'aksent',
      fas: 0.06,
      vinkler: [Math.abs(rundVinkel(a)), Math.abs(rundVinkel(a))],
      merknad: Math.abs(a) > 0.5 ? `Endene kappes loddrett (${Math.round(Math.abs(a))}°)` : undefined,
      ut: [0, 1, 0],
    })
    x += b
  })
  const flate: Takflate = { O: add(v(-bredde / 2, yB, zB), N, T), A: X, D: Ud, N, lenA: bredde, lenD: lengde, mone: false }
  return { plater, flater: [flate] }
}

/** Tekking av sink/kobber: plate med falsede skjøter og brettede kanter. */
function metallTak(f: Takflate, mat: 'sink' | 'kobber', pid: string): Plate[] {
  const ut: Plate[] = []
  const navn = `Takplate ${METALL[mat].navn}`
  const kant = 0.3
  const brett = 1.1
  const O = add(f.O, f.A, -kant)
  const lenA = f.lenA + 2 * kant
  const lenD = f.lenD + kant
  const felles = { part: 'tak' as const, mat, t: METALL_T, fas: 0 }
  ut.push({ ...felles, navn, pid: `${pid}-plate`, poly: rekt(lenA, lenD), O, U: f.A, V: f.D, N: f.N, ut: f.N })
  // Brettet kant ned over takfoten og gavlene.
  ut.push({ ...felles, navn: `${navn} – kant`, pid: `${pid}-fot`, poly: rekt(lenA, brett), O: add(O, f.D, lenD), U: f.A, V: mul(f.N, -1), N: f.D, ut: f.D })
  ut.push({ ...felles, navn: `${navn} – kant`, pid: `${pid}-g0`, poly: rekt(lenD, brett), O, U: f.D, V: mul(f.N, -1), N: mul(f.A, -1), ut: mul(f.A, -1) })
  ut.push({ ...felles, navn: `${navn} – kant`, pid: `${pid}-g1`, poly: rekt(lenD, brett), O: add(O, f.A, lenA - METALL_T), U: f.D, V: mul(f.N, -1), N: f.A, ut: f.A })
  // Stående falser langs fallet, ca. hver 4. cm.
  const n = Math.max(1, Math.round(lenA / 4))
  const fra = f.mone ? 2.4 : 0
  for (let i = 1; i < n; i++) {
    const a = (lenA * i) / n
    ut.push({ ...felles, navn: `${navn} – fals`, pid: `${pid}-fals-${i}`, poly: rekt(lenD - fra, 0.45), O: add(add(add(O, f.A, a), f.N, METALL_T), f.D, fra), U: f.D, V: f.N, N: f.A, ut: f.N })
  }
  if (f.mone) {
    ut.push({ ...felles, navn: `Mønebeslag ${METALL[mat].navn}`, pid: `${pid}-mone`, poly: rekt(lenA, 2.2), O: add(O, f.N, METALL_T), U: f.A, V: f.D, N: f.N, ut: f.N })
  }
  return ut
}

/** Spontak: fiskeskjell-spon lagt i rader fra takfoten, forskjøvet en halv spon. */
function sponTak(f: Takflate, pid: string): Plate[] {
  const ut: Plate[] = []
  const { t, b, l, synlig } = SPON
  const fot = 0.5 // utstikk over takfoten
  let rad = 0
  for (let bunn = f.lenD + fot; bunn > 0.5; bunn -= synlig, rad++) {
    const topp = Math.max(0, bunn - l)
    const lengde = bunn - topp
    const forskyv = (rad % 2) * (b / 2)
    // Retning fra toppen ned til den løftede nedre enden (hviler på raden under).
    const D2 = norm(add(mul(f.D, lengde), f.N, t))
    const N2 = norm(add(mul(f.N, lengde), f.D, -t))
    for (let x0 = -forskyv - 0.3; x0 < f.lenA + 0.3; x0 += b) {
      const a0 = Math.max(x0, -0.3)
      const a1 = Math.min(x0 + b, f.lenA + 0.3)
      const w = a1 - a0
      if (w < 0.9) continue
      const r = w / 2
      const re = Math.min(r * 0.8, lengde * 0.5)
      const rett = lengde - re
      const poly: P2[] = [[0, 0], [rett, 0]]
      for (let k = 1; k < 12; k++) {
        const th = -Math.PI / 2 + (k / 12) * Math.PI
        poly.push([rett + re * Math.cos(th), r + r * Math.sin(th)])
      }
      poly.push([rett, w], [0, w])
      ut.push({
        navn: 'Spon',
        part: 'tak',
        pid: `${pid}-spon-${rad}-${Math.round(a0 * 10)}`,
        poly,
        O: add(add(add(f.O, f.A, a0), f.D, topp), f.N, 0.02),
        U: D2,
        V: f.A,
        N: N2,
        t,
        fas: 0,
        mat: 'aksent',
        merknad: 'Rund av nedre ende (fiskeskjell) med rasp og sandpapir',
        ut: f.N,
      })
    }
  }
  return ut
}

/**
 * Mønelist i tre: to smale lister over mønet. Den ene er bredere og går over
 * kanten på den andre (butt-skjøt), så mønet blir tett uten V-spalte.
 */
function moneList(flater: Takflate[], loft: number, pid: string): Plate[] {
  const t = 1.2
  return flater.filter((f) => f.mone).map((f, i) => {
    const sa = Math.min(1, Math.abs(f.D[1]))
    const ca = Math.sqrt(1 - sa * sa)
    const e = i === 0 ? t * 2 * sa * ca : 0
    return {
      navn: 'Mønelist',
      part: 'tak' as const,
      pid: `${pid}-${i}`,
      poly: rekt(f.lenA + 0.6, 3 + e),
      O: add(add(add(f.O, f.N, loft), f.A, -0.3), f.D, -e),
      U: f.A,
      V: f.D,
      N: f.N,
      t,
      fas: 0.1,
      mat: 'aksent' as const,
      merknad: i === 0 ? 'Den bredeste lista legges over kanten på den andre' : 'Kløyves 12 mm tykk av bordkanten · lim og stift i mønet',
      ut: add(f.N, Y, 1),
    }
  })
}

/** Hullbeskytter rundt inngangshullet på frontens utside. */
function hullring(front: Plate, type: string, pid: string): Plate | null {
  const h = front.hull?.[0]
  if (!h || type === 'ingen') return null
  const metall = type === 'kobber' || type === 'sink'
  const rUt = h.r + (metall ? 1.3 : 1.6)
  return {
    navn: metall ? `Hullbeskytter ${METALL[type].navn}` : 'Hullring',
    part: metall ? 'beslag' : 'kledning',
    pid,
    poly: sirkel(h.u, h.v, rUt),
    hull: [{ u: h.u, v: h.v, r: h.r }],
    O: add(front.O, front.N, front.t ?? T),
    U: front.U,
    V: front.V,
    N: front.N,
    t: metall ? METALL_T : 0.6,
    fas: metall ? 0 : 0.12,
    mat: metall ? (type as 'sink' | 'kobber') : 'aksent',
    morkHull: false,
    merknad: metall ? undefined : 'Sages av 6 mm kryssfiner eller hardtre · beskytter hullkanten mot hakkespett',
    ut: front.N,
  }
}

function geo(c: FuglekasseConfig): Geo {
  const meldinger: string[] = []
  const modell = MODELLER[c.modell] ? c.modell : 'klassisk'
  const W = c.bredde
  const D = c.dybde
  const H = c.hoyde
  const r = c.hull / 20 // radius i cm
  const plater: Plate[] = []
  const yF = BUNN_INN + T // bunnens overside
  const a = modell === 'funkis' ? 4 : c.takvinkel
  const ta = Math.tan(rad(a))

  // Bordbredden styres av den bredeste delen i ett stykke.
  let behov: number
  if (modell === 'foringshus') behov = Math.max(D, 9.5)
  else if (modell === 'ahytte') behov = Math.max(Math.min(W, D), 2 * (W / 2 + yF / ta))
  else if (modell === 'laft') behov = Math.min(W, D)
  else behov = Math.max(W, D + 2 * T)
  if (modell === 'funkis') behov = Math.max(W / 2, D + 2 * T)
  const bord = BORD.find((b) => b >= behov - 1e-6) ?? BORD[BORD.length - 1]
  if (behov > BORD[BORD.length - 1]) meldinger.push(`Den bredeste delen er ${behov.toFixed(1).replace('.', ',')} cm – bredere enn 21×195. Lim to bord sammen (kantliming) eller gjør kassen smalere.`)

  // Hull: senter ca. 3,5 cm + radius under frontens overkant.
  const hullHoyde = Math.max(r + 3, H - 3.5 - r)

  const tekking = (flater: Takflate[], pid: string) => {
    if (c.tekking === 'sink' || c.tekking === 'kobber') flater.forEach((f, i) => plater.push(...metallTak(f, c.tekking as 'sink' | 'kobber', `${pid}-${i}`)))
    else if (c.tekking === 'spon') flater.forEach((f, i) => plater.push(...sponTak(f, `${pid}-${i}`)))
    if (c.tekking !== 'sink' && c.tekking !== 'kobber') plater.push(...moneList(flater, c.tekking === 'spon' ? SPON.t * 2 : 0, `${pid}-mone`))
  }

  // Opphengslist på baksiden: fra 8 cm under kassen og opp til under taket.
  const opphengslist = (yTopp: number, zBak: number) => {
    if (!c.opphengslist) return
    const b = 4.5
    plater.push({
      navn: 'Opphengslist',
      part: 'list',
      pid: 'list',
      poly: rekt(yTopp - 1.5 + 8, b),
      O: v(-b / 2, -8, zBak),
      U: Y,
      V: X,
      N: [0, 0, -1],
      mat: 'aksent',
      merknad: 'To skruehull i det frie stykket under kassen',
      ut: [0, 0, -1],
    })
  }

  const leggTilRing = (front: Plate) => {
    const ring = hullring(front, c.hullring, 'hullring')
    if (ring) plater.push(ring)
  }

  const bunn = (y: number, inn = 1) => plater.push({
    navn: 'Bunn', part: 'bunn', pid: 'bunn',
    poly: [[inn, 0], [D - inn, 0], [D, inn], [D, W - inn], [D - inn, W], [inn, W], [0, W - inn], [0, inn]],
    O: v(-W / 2, y, -D / 2), U: Z, V: X, N: Y,
    merknad: 'Klipp av hjørnene ca. 1 cm – dreneringsåpninger', ut: [0, -1, 0],
  })

  // ── Foringshus ──
  if (modell === 'foringshus') {
    const Wb = W + 2 * T + 4
    const Db = D + 2 * T
    let z = -Db / 2
    delIBord(Db, bord).forEach((b, i) => {
      plater.push({ navn: 'Brett', part: 'bunn', pid: `brett-${i}`, poly: rekt(Wb, b), O: v(-Wb / 2, 0, z), U: X, V: Z, N: Y, ut: [0, -1, 0] })
      z += b
    })
    const lH = 2.1
    const lB = 1.5
    plater.push({ navn: 'List', part: 'list', pid: 'list-f', poly: rekt(Wb, lH), O: v(-Wb / 2, T, Db / 2), U: X, V: Y, N: [0, 0, -1], t: lB, mat: 'aksent', merknad: 'Kløyves av bordkanten', ut: [0, 0, 1] })
    plater.push({ navn: 'List', part: 'list', pid: 'list-b', poly: rekt(Wb, lH), O: v(-Wb / 2, T, -Db / 2), U: X, V: Y, N: Z, t: lB, mat: 'aksent', merknad: 'Kløyves av bordkanten', ut: [0, 0, -1] })
    const yG = T
    const yE = yG + H
    const yTopp = yE + (D / 2 + T) * ta
    const rPynt = Math.min(3, D / 4)
    for (const sgn of [-1, 1] as const) {
      const poly: P2[] = [[0, 0], [D, 0], [D, H + T * ta], [D / 2, yTopp - yG], [0, H + T * ta]]
      plater.push({
        navn: 'Gavl', part: 'ramme', pid: `gavl-${sgn > 0 ? 'h' : 'v'}`,
        poly: poly.map(([zz, yy]) => [yy, zz]),
        hull: [{ u: (H + T * ta) * 0.6, v: D / 2, r: rPynt }],
        O: v(sgn > 0 ? W / 2 : -W / 2 - T, yG, -D / 2), U: Y, V: Z, N: X,
        vinkler: [0, rundVinkel(90 - a)],
        merknad: `Gavlspiss kappes ${Math.round(a)}° til hver side · pyntehull Ø${Math.round(rPynt * 20)} mm`,
        ut: [sgn, 0, 0],
      })
    }
    const tak = saltak({ tverr: Z, langs: X, l0: -W / 2 - T - 3, l1: W / 2 + T + 3, s0: D / 2 + T, yE, a, utstikk: 3, bord, navn: 'Takbord', pid: 'tak' })
    plater.push(...tak.plater)
    tekking(tak.flater, 'tekking')
    return { plater, bord, meldinger }
  }

  // ── A-hytte ──
  if (modell === 'ahytte') {
    const sBunn = W / 2 + yF / ta
    const yA = yF + (W / 2) * ta
    const trekant: P2[] = [[-sBunn, 0], [sBunn, 0], [0, yA]]
    // Hullet (med ring) må ha plass mellom de skrå sidene.
    const rRing = r + (c.hullring === 'ingen' ? 0 : 1.5)
    const hwMin = (rRing + 0.8) / Math.sin(rad(a))
    const hc = Math.max(r + 2, Math.min(hullHoyde, yA * (1 - hwMin / sBunn) - yF))
    let front: Plate | undefined
    for (const erFront of [true, false]) {
      const p: Plate = {
        navn: erFront ? 'Front' : 'Bakvegg',
        part: erFront ? 'kledning' : 'ramme',
        pid: erFront ? 'front' : 'bak',
        poly: trekant.map(([x, y]) => [y, x + sBunn]),
        hull: erFront ? [{ u: yF + hc, v: sBunn, r }] : undefined,
        morkHull: erFront,
        O: v(-sBunn, 0, erFront ? D / 2 : -D / 2 - T),
        U: Y, V: X, N: erFront ? Z : [0, 0, -1],
        vinkler: [rundVinkel(90 - a), rundVinkel(90 - a)],
        merknad: `Sidene kappes ${Math.round(90 - a)}° fra loddrett`,
        ut: erFront ? [0, 0, 1] : [0, 0, -1],
      }
      plater.push(p)
      if (erFront) front = p
    }
    if (front) leggTilRing(front)
    bunn(BUNN_INN)
    const tak = saltak({ tverr: X, langs: Z, l0: -D / 2 - T - 1.5, l1: D / 2 + T + 3, s0: sBunn, yE: 0, a, utstikk: 0, bord, navn: 'Takflate', pid: 'tak' })
    plater.push(...tak.plater)
    tekking(tak.flater, 'tekking')
    opphengslist(yA, -D / 2 - T)
    if (hc < 10) meldinger.push('Hullet sitter lavt i A-hytta – øk høyden eller takvinkelen om du vil ha mer plass under hullet.')
    return { plater, bord, hullHoyde: hc, meldinger }
  }

  // ── Laftet hytte ──
  if (modell === 'laft') {
    const hL = Math.max(4.5, c.hull / 10 + 1.4) // stokkhøyde – hullet får plass i én stokk
    const o = 1.6 // laftehoder
    const E = Math.ceil((yF + H) / hL) * hL
    const n = Math.round(E / hL)
    const Lfb = W + 2 * T + 2 * o
    const Ls = D + 2 * T + 2 * o
    const kHull = Math.max(1, Math.min(n - 1, Math.round((yF + hullHoyde - hL / 2) / hL)))
    const hc = kHull * hL + hL / 2 - yF
    for (let k = 0; k < n; k++) {
      for (const erFront of [true, false]) {
        const medHull = erFront && k === kHull
        const p: Plate = {
          navn: 'Stokk langs', part: medHull ? 'kledning' : 'ramme', pid: `stokk-${erFront ? 'f' : 'b'}-${k}`,
          poly: rekt(Lfb, hL),
          hull: medHull ? [{ u: Lfb / 2, v: hL / 2, r }] : undefined,
          morkHull: medHull,
          O: v(-Lfb / 2, k * hL, erFront ? D / 2 : -D / 2), U: X, V: Y, N: erFront ? Z : [0, 0, -1],
          merknad: 'Laftehakk ved hvert kryss · kløyves av bordet',
          ut: erFront ? [0, 0.15, 1] : [0, 0.15, -1],
        }
        plater.push(p)
        if (medHull) leggTilRing(p)
      }
    }
    for (let k = 0; k <= n; k++) {
      const y0 = Math.max(0, k * hL - hL / 2)
      const y1 = Math.min(E, k * hL + hL / 2)
      if (y1 - y0 < 0.5) continue
      for (const sgn of [-1, 1] as const) {
        plater.push({
          navn: y1 - y0 < hL - 0.1 ? 'Halvstokk side' : 'Stokk side', part: 'ramme', pid: `stokk-s${sgn > 0 ? 'h' : 'v'}-${k}`,
          poly: rekt(Ls, y1 - y0),
          O: v(sgn > 0 ? W / 2 : -W / 2 - T, y0, -Ls / 2), U: Z, V: Y, N: X,
          merknad: 'Laftehakk ved hvert kryss · kløyves av bordet',
          ut: [sgn, 0.15, 0],
        })
      }
    }
    // Laftet gavl: stokker som kortes inn etter takvinkelen.
    const s0 = W / 2 + T
    for (const erFront of [true, false]) {
      for (let y0 = E, k = 0; ; y0 += hL, k++) {
        const hw0 = s0 - (y0 - E) / ta
        const y1 = y0 + hL
        const hw1 = s0 - (y1 - E) / ta
        if (hw0 < 1) break
        const poly: P2[] = hw1 > 0.3
          ? [[s0 - hw0, 0], [s0 + hw0, 0], [s0 + hw1, hL], [s0 - hw1, hL]]
          : [[s0 - hw0, 0], [s0 + hw0, 0], [s0, hw0 * ta]]
        plater.push({
          navn: 'Gavlstokk', part: 'ramme', pid: `gavl-${erFront ? 'f' : 'b'}-${k}`,
          poly, O: v(-s0, y0, erFront ? D / 2 : -D / 2), U: X, V: Y, N: erFront ? Z : [0, 0, -1],
          vinkler: [rundVinkel(90 - a), rundVinkel(90 - a)],
          merknad: `Endene kappes ${Math.round(90 - a)}° etter takvinkelen`,
          ut: erFront ? [0, 0.3, 1] : [0, 0.3, -1],
        })
        if (hw1 <= 0.3) break
      }
    }
    bunn(BUNN_INN)
    const ut = o + 1.5
    const tak = saltak({ tverr: X, langs: Z, l0: -D / 2 - T - o - 1.5, l1: D / 2 + T + o + 2.5, s0, yE: E, a, utstikk: ut, bord, navn: 'Takbord', pid: 'tak' })
    plater.push(...tak.plater)
    tekking(tak.flater, 'tekking')
    opphengslist(E, -D / 2 - T)
    return { plater, bord, hullHoyde: hc, meldinger }
  }

  // ── Kasser: pulttak, klassisk, halvåpen, funkis ──
  const funkis = modell === 'funkis'
  const halvapen = modell === 'halvapen'
  const zF = D / 2
  const zB = -D / 2
  const veggBunn = funkis ? T : 0
  const yFl = funkis ? T : yF
  const E = yFl + H

  if (funkis) {
    const Ws = W + 2 * T + 2
    const Ds = D + 2 * T + 2
    let z = -Ds / 2
    delIBord(Ds, bord).forEach((b, i) => {
      plater.push({ navn: 'Sokkel', part: 'bunn', pid: `sokkel-${i}`, poly: rekt(Ws, b), O: v(-Ws / 2, 0, z), U: X, V: Z, N: Y, mat: 'aksent', merknad: 'Bor 4 dreneringshull Ø6 innenfor veggene', ut: [0, -1, 0] })
      z += b
    })
  } else {
    bunn(BUNN_INN)
  }

  if (modell === 'klassisk') {
    const s0 = W / 2 + T
    const yTak = E + s0 * ta
    const kant = E + T * ta
    const femkant: P2[] = [[0, veggBunn], [W, veggBunn], [W, kant], [W / 2, yTak], [0, kant]]
    for (const erFront of [true, false]) {
      const p: Plate = {
        navn: erFront ? 'Front' : 'Bakvegg',
        part: erFront ? 'kledning' : 'ramme',
        pid: erFront ? 'front' : 'bak',
        poly: femkant.map(([x, y]) => [y - veggBunn, x]),
        hull: erFront ? [{ u: yFl + hullHoyde - veggBunn, v: W / 2, r }] : undefined,
        morkHull: erFront,
        O: v(-W / 2, veggBunn, erFront ? zF : zB),
        U: Y, V: X, N: erFront ? Z : [0, 0, -1],
        vinkler: [0, rundVinkel(90 - a)],
        merknad: `Gavlspiss kappes ${Math.round(90 - a)}° til hver side`,
        ut: erFront ? [0, 0, 1] : [0, 0, -1],
      }
      plater.push(p)
      if (erFront) leggTilRing(p)
    }
    for (const sgn of [-1, 1] as const) {
      // Overkanten skråkappes i takvinkelen: høyest innvendig, lavest utvendig.
      const hInn = kant - veggBunn
      const hUt = E - veggBunn
      plater.push({
        navn: 'Side', part: 'ramme', pid: `side-${sgn > 0 ? 'h' : 'v'}`,
        poly: rekt(D + 2 * T, hInn),
        snitt: [[0, 0], [hInn, 0], [hUt, T], [0, T]],
        O: v(sgn * W / 2, veggBunn, zB - T), U: Z, V: Y, N: [sgn, 0, 0],
        vinkler: [0, rundVinkel(a)],
        merknad: sgn > 0 ? `Overkant skråkappes ${Math.round(a)}° · festes med to spiker som hengsel (rengjøringsluke)` : `Overkant skråkappes ${Math.round(a)}°`,
        ut: [sgn, 0, 0],
      })
    }
    const maxUt = (bord - T * ta) * Math.cos(rad(a)) - s0
    const utstikk = Math.max(1, Math.min(3, maxUt))
    const tak = saltak({ tverr: X, langs: Z, l0: zB - T - 1.5, l1: zF + T + 4, s0, yE: E, a, utstikk, bord, navn: 'Takbord', pid: 'tak' })
    plater.push(...tak.plater)
    tekking(tak.flater, 'tekking')
    opphengslist(E + 1, zB - T)
    return { plater, bord, hullHoyde, meldinger }
  }

  // Pulttak-familien: front lav, bak høy (funkis: nesten flatt og svevende).
  const zFy = zF + T
  const toppZ = (z: number) => E + (zFy - z) * ta
  const frontTopp = halvapen ? yFl + Math.max(6, H * 0.45) : toppZ(zF)
  const bakTopp = toppZ(zB - T)
  const hullX = funkis ? -W / 4 + r / 2 : 0
  if (funkis) {
    // Delt front: to stående bord med en smal skyggefuge mellom.
    const fuge = 0.2
    const bH = (W - fuge) / 2
    for (const [i, x0] of [[0, -W / 2], [1, fuge / 2]] as const) {
      const harHull = hullX - r > x0 - 0.01 && hullX + r < x0 + bH + 0.01
      const p: Plate = {
        navn: 'Frontbord', part: 'kledning', pid: `front-${i}`,
        poly: rekt(frontTopp - veggBunn, bH),
        hull: harHull ? [{ u: yFl + hullHoyde - veggBunn, v: hullX - x0, r }] : undefined,
        morkHull: harHull,
        O: v(x0, veggBunn, zF), U: Y, V: X, N: Z,
        mat: 'aksent',
        vinkler: [0, rundVinkel(a)],
        merknad: `Overkant skråkappes ${Math.round(a)}° · kantene fases mot hverandre`,
        ut: [0, 0, 1],
      }
      plater.push(p)
      if (harHull) leggTilRing(p)
    }
  } else {
    const p: Plate = {
      navn: 'Front', part: 'kledning', pid: 'front',
      poly: rekt(frontTopp - veggBunn, W),
      hull: halvapen ? undefined : [{ u: yFl + hullHoyde - veggBunn, v: W / 2 + hullX, r }],
      morkHull: !halvapen,
      O: v(-W / 2, veggBunn, zF), U: Y, V: X, N: Z,
      vinkler: [0, halvapen ? 0 : rundVinkel(a)],
      merknad: halvapen ? 'Åpen over fronten – overkanten pusses rund' : `Overkant skråkappes ${Math.round(a)}°`,
      ut: [0, 0, 1],
    }
    plater.push(p)
    if (!halvapen) leggTilRing(p)
  }
  plater.push({
    navn: 'Bakvegg', part: 'ramme', pid: 'bak',
    poly: rekt(bakTopp - veggBunn, W),
    O: v(-W / 2, veggBunn, zB), U: Y, V: X, N: [0, 0, -1],
    vinkler: [0, rundVinkel(a)],
    merknad: `Overkant skråkappes ${Math.round(a)}°`,
    ut: [0, 0, -1],
  })
  for (const sgn of [-1, 1] as const) {
    const z0 = zB - T
    const z1 = zFy
    const poly: P2[] = [[0, 0], [0, z1 - z0], [toppZ(z1) - veggBunn, z1 - z0], [toppZ(z0) - veggBunn, 0]]
    plater.push({
      navn: 'Side', part: 'ramme', pid: `side-${sgn > 0 ? 'h' : 'v'}`,
      poly,
      O: v(sgn > 0 ? W / 2 : -W / 2 - T, veggBunn, z0), U: Y, V: Z, N: X,
      vinkler: [0, rundVinkel(a)],
      merknad: sgn > 0 ? `Overkant kappes på skrå (${Math.round(a)}°) · festes med to spiker som hengsel (rengjøringsluke)` : `Overkant kappes på skrå (${Math.round(a)}°)`,
      ut: [sgn, 0, 0],
    })
  }
  // Funkis: taket svever på to skjulte avstandslister (skyggefuge rundt kassen).
  const svev = funkis ? 1.2 : 0
  if (funkis) {
    for (const sgn of [-1, 1] as const) {
      const x0 = sgn > 0 ? W / 2 : -W / 2 - T
      const z0 = zB + 1.5
      const L = D - 1.5
      plater.push({
        navn: 'Avstandslist', part: 'list', pid: `avstand-${sgn > 0 ? 'h' : 'v'}`,
        poly: [[0, toppZ(z0) - 0.3], [L, toppZ(z0 + L) - 0.3], [L, toppZ(z0 + L) + svev], [0, toppZ(z0) + svev]],
        O: v(x0, 0, z0), U: Z, V: Y, N: X,
        fas: 0.05,
        merknad: 'Skjult under taket – limes oppå sidene',
        ut: [0, 0.5, 0],
      })
    }
  }
  const tak = pulttak({
    xSpenn: W + 2 * T,
    z0: zB - T,
    z1: zFy,
    yFront: E + svev,
    a,
    utF: funkis ? 5 : 5,
    utB: funkis ? 1.5 : 1.5,
    utS: funkis ? 2.5 : 2,
    bord,
    navn: 'Takbord',
    pid: 'tak',
  })
  plater.push(...tak.plater)
  tekking(tak.flater, 'tekking')
  opphengslist(bakTopp, zB - T)
  return { plater, bord, hullHoyde: halvapen ? undefined : hullHoyde, meldinger }
}

// ── 3D ──────────────────────────────────────────────────────────────

function plateGeom(p: Plate, tegning = false): THREE.BufferGeometry {
  const s = 0.01
  const t = p.t ?? T
  const O: V3 = [p.O[0] * s, p.O[1] * s, p.O[2] * s]
  if (p.snitt) {
    const lengde = spenn(p).du
    const shape = new THREE.Shape((tegning && p.snittRa ? p.snittRa : p.snitt).map(([a, b]) => new THREE.Vector2(a * s, b * s)))
    const g0 = new THREE.ExtrudeGeometry(shape, { depth: lengde * s, bevelEnabled: false })
    const g1 = g0.index ? g0.toNonIndexed() : g0
    return plasser(g1, basis(p.V, p.N, p.U, O))
  }
  const fas = tegning ? 0 : Math.min(p.fas ?? (t >= 1 ? FAS : 0), t / 3)
  const shape = new THREE.Shape(p.poly.map(([u, w]) => new THREE.Vector2(u * s, w * s)))
  for (const h of p.hull ?? []) {
    const path = new THREE.Path()
    path.absarc(h.u * s, h.v * s, h.r * s, 0, Math.PI * 2, true)
    shape.holes.push(path)
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: (t - 2 * fas) * s,
    bevelEnabled: fas > 0,
    bevelThickness: fas * s,
    bevelSize: fas * s,
    bevelOffset: -fas * s,
    bevelSegments: 1,
    curveSegments: 28,
  })
  if (fas > 0) g.translate(0, 0, fas * s)
  const g1 = g.index ? g.toNonIndexed() : g
  return plasser(g1, basis(p.U, p.V, p.N, O))
}

function profilFor(p: Plate, bord: number): string {
  const { bredde } = utstrekning(p)
  const b = Math.round(bredde * 10)
  if (erMetall(p)) return `0,5 mm ${METALL[p.mat!].navn}`
  if (p.navn === 'Spon') return `${Math.round(SPON.t * 10)} × ${Math.round(SPON.b * 10)} mm`
  if (p.t !== undefined && p.t !== T) return `${Math.round(p.t * 10)} × ${b} mm`
  return `21 × ${Math.min(b, Math.round(bord * 10))} mm`
}

function buildMesh(c: FuglekasseConfig, opts?: BuildOptions): THREE.Group {
  const g = geo(c)
  const group = new THREE.Group()
  const fabrikk = {
    vegg: lagMatFabrikk(c.treslag, c.farge, opts, 0.74),
    aksent: lagMatFabrikk(c.treslag, c.takfarge, opts, 0.74),
  }
  const metallMat = (m: 'sink' | 'kobber') => new THREE.MeshStandardMaterial({ color: METALL[m].farge, metalness: 0.85, roughness: METALL[m].ruhet })
  for (const p of g.plater) {
    const mat = erMetall(p) ? metallMat(p.mat as 'sink' | 'kobber') : fabrikk[p.mat === 'aksent' ? 'aksent' : 'vegg'](p.pid)
    const m = new THREE.Mesh(plateGeom(p, opts?.tegning), mat)
    m.castShadow = true
    m.receiveShadow = true
    m.userData.part = p.part
    m.userData.pid = p.pid
    const { lengde } = utstrekning(p)
    m.userData.info = { navn: p.navn, profil: profilFor(p, g.bord), lengdeCm: kappCmFor(lengde) }
    // Lengdeaksen (åren) – så hull ikke forvirrer målingen i plan-modell og treUv.
    const { du, dv } = spenn(p)
    m.userData.akse = du >= dv ? [...p.U] : [...p.V]
    if (p.ut) m.userData.explode = new THREE.Vector3(...p.ut).normalize().multiplyScalar(0.06)
    group.add(m)
    // Mørket inne i kassen bak inngangshullet.
    if (p.morkHull) {
      for (const h of p.hull ?? []) {
        const s = 0.01
        const bak = add(add(add(p.O, p.U, h.u), p.V, h.v), p.N, -0.4)
        const skive = new THREE.Mesh(new THREE.CircleGeometry(h.r * 1.7 * s, 32), new THREE.MeshBasicMaterial({ color: 0x17120d }))
        skive.position.set(bak[0] * s, bak[1] * s, bak[2] * s)
        skive.lookAt(skive.position.clone().add(new THREE.Vector3(...p.N)))
        skive.userData.part = 'kontekst'
        skive.userData.kontekst = true
        group.add(skive)
      }
    }
  }
  const bb = new THREE.Box3().setFromObject(group)
  group.position.y -= bb.min.y
  group.position.z -= (bb.min.z + bb.max.z) / 2
  const ytre = new THREE.Group()
  ytre.add(group)
  return ytre
}

// ── Kappliste og materialliste ───────────────────────────────────────

function kappliste(c: FuglekasseConfig): KapplisteDelPlan[] {
  const g = geo(c)
  const map = new Map<string, KapplisteDelPlan>()
  for (const p of g.plater) {
    if (erMetall(p)) continue
    const { lengde, bredde } = utstrekning(p)
    const profil = profilFor(p, g.bord)
    const cm = kappCmFor(lengde)
    const key = `${p.navn}|${profil}|${cm}`
    const ex = map.get(key)
    if (ex) {
      ex.antall += 1
      continue
    }
    const b = Math.round(bredde * 10)
    const kloyves = (p.t === undefined || p.t === T) && b < Math.round(g.bord * 10) - 1
    const merk = [kloyves ? `kløyv til ${b} mm` : '', p.merknad ?? ''].filter(Boolean).join(' · ')
    map.set(key, {
      navn: p.navn,
      profil,
      lengdeCm: cm,
      lengdeMm: rundOppKapp(lengde * 10),
      antall: 1,
      kvalitet: 'Høvlet',
      endeA: p.vinkler?.[0] ? { vinkel: p.vinkler[0] } : undefined,
      endeB: p.vinkler?.[1] ? { vinkel: p.vinkler[1] } : undefined,
      merknad: merk || undefined,
      kategori: p.part === 'tak' ? 'tak' : 'konstruksjon',
    })
  }
  return [...map.values()]
}

const bordPrisId = (bord: number) => `hovlet-21x${Math.round(bord * 10)}`

function beregn(c: FuglekasseConfig): Bom {
  const g = geo(c)
  const tre = g.plater.filter((p) => !erMetall(p) && (p.t === undefined || p.t === T || p.t === 1.2 || p.navn === 'List' || p.navn === 'Avstandslist'))
  // Løpemeter bord: hver del tar sin bredde (+ sagsnitt) av bordets bredde.
  const lm = tre.reduce((s, p) => {
    const { lengde, bredde } = utstrekning(p)
    return s + (rundOppKapp(lengde * 10) / 1000) * Math.min(1, (bredde + 0.3) / g.bord)
  }, 0)
  const svinn = 1.3
  const lmKjop = Math.max(0.6, Math.ceil(lm * svinn * 10) / 10)
  const prisId = bordPrisId(g.bord)
  const skruer = Math.ceil((tre.length * 2 + 4) / 10) * 10
  const linjer: BomLinePlan[] = [
    {
      navn: `Høvlet bord 21 × ${Math.round(g.bord * 10)} mm`,
      antall: lmKjop,
      enhet: 'lm',
      kategori: 'konstruksjon',
      kvalitet: c.treslag === 'lerk' ? 'Lerk' : 'Furu/gran, ubehandlet',
      prisId,
      kommentar: `Alle tredeler kappes og kløyves av samme bord · inkl. ${Math.round((svinn - 1) * 100)} % kapp`,
    },
    { navn: 'Rustfrie treskruer 4 × 40 mm (eller galvanisert spiker 50 mm)', antall: skruer, enhet: 'stk', kategori: 'festemidler', prisId: 'skrue-4x40-rustfri' },
    { navn: 'Utendørs trelim D3 (PVAc, vannfast)', antall: 1, enhet: 'stk', kategori: 'festemidler', prisId: 'lim-d3', kommentar: 'En liten flaske holder til mange kasser' },
  ]
  let ekstraKr = 0
  const spon = g.plater.filter((p) => p.navn === 'Spon')
  if (spon.length) {
    const sponLm = Math.ceil(spon.reduce((s, p) => s + utstrekning(p).lengde, 0) * 1.15) / 100
    linjer.push({ navn: 'Spon: trestrimler 4 × 35 mm', antall: Math.round(sponLm * 10) / 10, enhet: 'lm', kategori: 'tak', kommentar: `Kløyv en list 12 × 34 mm, eller kapp strimler av 4 mm kryssfiner · ${spon.length} spon à ${SPON.l * 10} mm, limes i rader` })
    ekstraKr += sponLm * 20
  }
  const metall = g.plater.filter((p) => erMetall(p) && p.part === 'tak' && /^Takplate [a-z]+$/.test(p.navn))
  if (metall.length) {
    const m2 = metall.reduce((s, p) => { const { du, dv } = spenn(p); return s + (du + 2.5) * (dv + 2.5) }, 0) / 10000
    linjer.push(c.tekking === 'kobber'
      ? { navn: 'Kobberplate 0,5 mm', antall: Math.ceil(m2 * 100) / 100, enhet: 'm²', kategori: 'tak', kommentar: 'Klippes med blikksaks · finner du ikke kobber, gir galvanisert stål- eller aluminiumsplate samme form' }
      : { navn: 'Tynn metallplate 0,5 mm – galvanisert stål eller aluminium', antall: Math.ceil(m2 * 100) / 100, enhet: 'm²', kategori: 'tak', kommentar: 'Flatt beslag eller plate · klippes med blikksaks' })
    linjer.push({ navn: 'Pappspiker 20 mm, galvanisert', antall: 20, enhet: 'stk', kategori: 'festemidler' })
    ekstraKr += m2 * (c.tekking === 'kobber' ? 1400 : 800) + 30
  }
  if (c.hullring === 'kobber' || c.hullring === 'sink') {
    linjer.push({ navn: `Hullbeskytter i ${c.hullring} (Ø${c.hull + 26} mm, 0,5 mm plate)`, antall: 1, enhet: 'stk', kategori: 'beslag', kommentar: 'Klippes av en platerest og festes med 4 pappspiker' })
  } else if (c.hullring === 'tre' && g.plater.some((p) => p.navn === 'Hullring')) {
    linjer.push({ navn: 'Kryssfiner 6 mm til hullring (liten plate eller rest)', antall: 1, enhet: 'stk', kategori: 'konstruksjon', kvalitet: 'Utendørs' })
  }
  if (g.plater.some((p) => p.navn === 'Mønelist')) linjer.push({ navn: 'Dykkert 25 mm, galvanisert', antall: 4, enhet: 'stk', kategori: 'festemidler', kommentar: 'Til mønelistene' })
  if (MODELLER[c.modell]?.kasse && c.modell !== 'funkis' && c.modell !== 'laft' && c.modell !== 'ahytte') {
    linjer.push({ navn: 'Spiker 50 mm til hengsel på svingbar side', antall: 2, enhet: 'stk', kategori: 'festemidler', kommentar: 'Gjør det lett å rengjøre kassen hver høst' })
  }
  if (c.opphengslist && c.modell !== 'foringshus') linjer.push({ navn: 'Skruer 5 × 60 mm rustfrie til oppheng', antall: 2, enhet: 'stk', kategori: 'festemidler' })
  if (c.modell === 'foringshus') linjer.push({ navn: 'Øyeskruer og ståltråd/tau til oppheng (eller stolpe)', antall: 2, enhet: 'stk', kategori: 'beslag' })
  if (c.farge !== 'ubehandlet' || c.takfarge !== 'ubehandlet') linjer.push({ navn: 'Vannbasert utendørs maling, beis eller olje – kun utvendig', antall: 1, enhet: 'stk', kategori: 'overflate', kommentar: 'Ikke behandle innsiden eller hullkanten' })

  const prisBord = PRISER[prisId]?.pris ?? 35
  // Rundes til en «..9»-pris (104 → 99, 148 → 149), slik priser vises i Norge.
  const estimatKr = niPris(lmKjop * prisBord + skruer * prisFor('skrue-4x40-rustfri') + 30 + ekstraKr)
  const m = MODELLER[c.modell] ?? MODELLER.klassisk
  const art = m.kasse && c.modell !== 'halvapen' ? ` · ${ARTER[c.art]?.navn ?? ''} (hull Ø${c.hull} mm)` : ''
  return {
    linjer,
    estimatKr,
    sammendrag: `${m.navn} · nivå ${m.nivaa} ${NIVA[m.nivaa].toLowerCase()} · ${c.bredde} × ${c.dybde} × ${c.hoyde} cm innvendig${art}`,
    maal: `${c.bredde} × ${c.dybde} × ${c.hoyde} cm`,
    arbeidstimer: [0, 1.5, 2, 3, 4, 7][m.nivaa] ?? 2,
  }
}

// ── Montering ────────────────────────────────────────────────────────

const PPE = 'Bruk vernebriller ved saging og boring, hørselvern ved maskinsaging og støvmaske ved sliping.'

const skruer = (n: number) => ({ navn: 'Skrue 4 × 40', antall: n })

function monteringPlan(c: FuglekasseConfig): MonteringSteg[] {
  const g = geo(c)
  const bord = `21 × ${Math.round(g.bord * 10)}`
  const metall = c.tekking === 'sink' || c.tekking === 'kobber'
  const har = (pid: string) => g.plater.some((p) => p.pid === pid || (pid.endsWith('*') && p.pid.startsWith(pid.slice(0, -1))))
  const hullPid = g.plater.find((p) => p.morkHull)?.pid
  const steg: MonteringSteg[] = [
    {
      tittel: 'Merk opp og kapp',
      tekst: `Legg bordet (${bord}) på arbeidsbenken og merk alle delene etter kapplista og malene. Kapp rette kapp først, så skråkappene. Delene som er smalere enn bordet, kløyves på langs. Skriv bokstaven på hver del med blyant.${c.modell === 'laft' ? ' Kløyv alle stokkene først, så de blir like høye.' : ''}`,
      verktoy: ['Tommestokk', 'Vinkelhake', 'Blyant', 'Fintannet sag eller kappsag', 'Tvinger'],
      tidTimer: c.modell === 'laft' ? 1.5 : 0.5,
      advarsel: PPE,
    },
    {
      tittel: 'Fas kantene',
      tekst: 'Høvle eller puss en liten fas (ca. 2 mm) på alle synlige kanter før montering. Det er detaljen som får kassen til å se håndlaget og ferdig ut.',
      verktoy: ['Blokkhøvel eller slipekloss', 'Sandpapir korn 120 og 180'],
      tidTimer: 0.3,
    },
  ]
  if (hullPid) {
    steg.push({
      tittel: 'Bor inngangshullet',
      tekst: `Merk senter med malen og bor hullet (Ø${c.hull} mm) før montering – ca. ${g.hullHoyde ? Math.round(g.hullHoyde) : 15} cm over bunnen. Legg et restbord under, så det ikke fliser seg ut, og puss kanten glatt.`,
      fokus: [hullPid],
      verktoy: ['Drill', `Hullsag eller kunstbor Ø${c.hull} mm`, 'Tvinger', 'Sandpapir'],
      tidTimer: 0.2,
      advarsel: 'Fest emnet med tvinger – hold aldri emnet med hånden når du borer med hullsag.',
    })
  }
  const tak = (tekst: string): MonteringSteg => ({ tittel: 'Tak', tekst, deler: ['avstand-*', 'tak-*'], trinn: 'tak', verktoy: ['Drill', 'Bits', 'Lim'], festemidler: [skruer(4)], tidTimer: 0.4 })

  if (c.modell === 'laft') {
    const n = g.plater.filter((p) => p.pid.startsWith('stokk-f-')).length
    const lag = (k: number) => [`stokk-f-${k}`, `stokk-b-${k}`, `stokk-sv-${k}`, `stokk-sh-${k}`]
    const midt = Math.ceil(n / 2)
    const nedre = Array.from({ length: midt - 1 }, (_, i) => lag(i + 1)).flat()
    const ovre = Array.from({ length: n - midt + 1 }, (_, i) => lag(midt + i)).flat()
    steg.push(
      { tittel: 'Sag laftehakk', tekst: 'Legg stokkene opp tørt og merk hvor de krysser hverandre i hjørnene. Sag to snitt og stem ut et hakk på halv stokkhøyde i hver stokk, så de griper i hverandre. Laftehodene stikker 16 mm ut forbi hjørnene.', verktoy: ['Japansag', 'Stemjern 20 mm', 'Klubbe', 'Vinkelhake'], tidTimer: 2, advarsel: 'Stem alltid bort fra kroppen, og hold hendene bak eggen.' },
      { tittel: 'Første omfar og bunn', tekst: 'Start med halvstokkene på sidene og den første stokken foran og bak. Legg bunnen inn mellom de nederste stokkene. Lim i hvert hakk og kontroller at hjørnene er i vinkel.', deler: ['bunn', ...lag(0)], trinn: 'reisverk', verktoy: ['Lim', 'Vinkelhake', 'Gummiklubbe'], tidTimer: 0.5 },
      { tittel: 'Laft opp veggene', tekst: 'Bygg lag for lag med lim i hakkene. Bank stokkene ned med en klubbe og et restbord, så fugene blir tette.', deler: nedre, trinn: 'reisverk', verktoy: ['Lim', 'Tvinger', 'Gummiklubbe'], tidTimer: 0.5 },
      { tittel: 'Laft ferdig veggene', tekst: 'Fortsett til full vegghøyde. Stokken med inngangshullet skal sitte foran.', deler: ovre, trinn: 'reisverk', verktoy: ['Lim', 'Tvinger', 'Gummiklubbe'], tidTimer: 0.5 },
      { tittel: 'Gavler', tekst: 'Gavlstokkene kortes inn etter takvinkelen. Lim dem oppå veggene foran og bak, og kontroller med vinkelhake at skråkantene ligger i flukt.', deler: ['gavl-*'], trinn: 'tak', verktoy: ['Lim', 'Vinkelhake'], tidTimer: 0.4 },
      tak('Skru takbordene på høyre side først, så venstre. Gjæringen i mønet skal gå tett i tett – lim i mønet gir et tett og stivt tak.'),
    )
  } else if (c.modell === 'foringshus') {
    steg.push(
      { tittel: 'Brett med lister', tekst: 'Legg brettbordene kant i kant, lim og skru listene langs for- og bakkant. Listene holder fôret på plass og stiver av brettet.', deler: ['brett-*', 'list-f', 'list-b'], trinn: 'bjelkelag', verktoy: ['Drill', 'Bits', 'Lim'], festemidler: [skruer(6)], tidTimer: 0.4 },
      { tittel: 'Gavler', tekst: 'Sag pyntehullene med hullsag, og skru gavlene fast fra undersiden av brettet med to skruer i hver. Sjekk at de står i vinkel.', deler: ['gavl-*'], trinn: 'reisverk', verktoy: ['Drill', 'Hullsag', 'Vinkelhake'], festemidler: [skruer(4)], tidTimer: 0.4 },
      tak('Skru takbordene til gavlene – høyre side først, så venstre. Gjæringen i mønet skal gå tett i tett.'),
    )
  } else if (c.modell === 'ahytte') {
    steg.push(
      { tittel: 'Bunn og bakvegg', tekst: 'Lim og skru bakveggen til bunnen. Bunnen ligger 1 cm inn fra underkanten, så vannet drypper av.', deler: ['bunn', 'bak'], trinn: 'reisverk', verktoy: ['Drill', 'Bits', 'Lim'], festemidler: [skruer(2)], tidTimer: 0.3 },
      { tittel: 'Front', tekst: 'Sett fronten på bunnen og skru den fast nedenfra.', deler: ['front'], trinn: 'kledning', verktoy: ['Drill', 'Bits', 'Lim'], festemidler: [skruer(2)], tidTimer: 0.2 },
      { tittel: 'Høyre takflate', tekst: 'Lim langs skråkantene på front og bakvegg, og skru takflaten fast. Gjæringen skal peke mot mønet.', deler: ['tak-h-*'], trinn: 'tak', verktoy: ['Drill', 'Lim', 'Tvinger'], festemidler: [skruer(4)], tidTimer: 0.3 },
      { tittel: 'Venstre takflate', tekst: 'Legg den andre takflaten mot den første, så gjæringen i mønet går tett i tett. Lim i mønet og skru fast.', deler: ['tak-v-*'], trinn: 'tak', verktoy: ['Drill', 'Lim', 'Tvinger'], festemidler: [skruer(4)], tidTimer: 0.3 },
    )
  } else {
    const funkis = c.modell === 'funkis'
    steg.push(
      { tittel: funkis ? 'Sokkel og bakvegg' : 'Bunn og bakvegg', tekst: funkis ? 'Lim og skru bakveggen til sokkelen fra undersiden. Bor fire dreneringshull Ø6 mm i sokkelen innenfor veggene.' : 'Lim og skru bakveggen til bunnen. Bunnen ligger 1 cm inn fra underkanten, så vannet drypper av.', deler: ['bunn', 'sokkel-*', 'bak'], trinn: 'reisverk', verktoy: ['Drill', 'Bits', 'Lim'], festemidler: [skruer(2)], tidTimer: 0.3 },
      { tittel: 'Den faste siden', tekst: 'Lim og skru venstre side til bunnen og bakveggen. Kontroller med vinkelhake.', deler: ['side-v'], trinn: 'reisverk', verktoy: ['Drill', 'Vinkelhake', 'Lim'], festemidler: [skruer(4)], tidTimer: 0.2 },
      { tittel: 'Front', tekst: funkis ? 'Skru frontbordene til siden og sokkelen med en jevn skyggefuge på ca. 2 mm mellom dem.' : 'Lim og skru fronten til den faste siden og bunnen.', deler: ['front', 'front-*'], trinn: 'kledning', verktoy: ['Drill', 'Lim'], festemidler: [skruer(funkis ? 4 : 3)], tidTimer: 0.2 },
      funkis
        ? { tittel: 'Den andre siden', tekst: 'Lim og skru høyre side fast. Luken for rengjøring er taket, som skrus av.', deler: ['side-h'], trinn: 'reisverk', verktoy: ['Drill', 'Lim'], festemidler: [skruer(4)], tidTimer: 0.2 }
        : { tittel: 'Svingbar side', tekst: 'Høyre side skal kunne svinge ut, så du kan rengjøre kassen hver høst. Sett den på plass uten lim, og slå én spiker gjennom front og bakvegg øverst – de blir hengselet. Lås nederst med en skrue.', deler: ['side-h'], trinn: 'reisverk', verktoy: ['Hammer', 'Drill'], festemidler: [{ navn: 'Spiker 50 mm', antall: 2 }, skruer(1)], tidTimer: 0.2 },
      tak(funkis
        ? 'Lim avstandslistene oppå sidene. Legg taket med 5 cm utstikk foran og skru det fast nedenfra – da ser taket ut til å sveve over kassen.'
        : c.modell === 'klassisk'
          ? 'Skru takbordene på høyre side først, så venstre. Gjæringen i mønet skal gå tett i tett – lim i mønet gir et tett og stivt tak.'
          : 'Legg takbordet med utstikket foran og skru det til sidene og bakveggen. Taket heller framover, så regnet drypper klar av fronten.'),
    )
  }
  if (metall) {
    steg.push({
      tittel: `Kle taket med ${c.tekking}`,
      tekst: 'Klipp platen 3 mm større enn takflaten pluss 11 mm til brett. Brett kantene ned over takfoten og gavlene rundt en rett trekloss, og fest med pappspiker på undersiden. Falsene brettes opp og klemmes sammen. Mønebeslaget brettes over mønet til slutt.',
      deler: ['tekking-*'],
      trinn: 'tak',
      verktoy: ['Blikksaks', 'Trekloss', 'Hammer', 'Fil'],
      festemidler: [{ navn: 'Stifter 20 mm', antall: 20 }],
      tidTimer: c.modell === 'ahytte' ? 1.5 : 1,
      advarsel: 'Klippede platekanter er skarpe – bruk hansker og fil kantene.',
    })
  } else if (c.tekking === 'spon') {
    steg.push({
      tittel: 'Legg spontaket',
      tekst: `Rund av nedre ende på sponene (fiskeskjell) med rasp og sandpapir. Lim første rad med 5 mm utstikk over takfoten, og hver ny rad ${SPON.synlig * 10} mm høyere, forskjøvet en halv spon. Mønelistene limes over den øverste raden.`,
      deler: ['tekking-*'],
      trinn: 'tak',
      verktoy: ['Fintannet sag', 'Rasp', 'Sandpapir', 'Lim', 'Tvinger'],
      tidTimer: 2,
    })
  } else if (har('tekking-mone-*')) {
    steg.push({ tittel: 'Mønelist', tekst: 'Lim og stift mønelistene over mønet – den bredeste over kanten på den andre. De dekker gjæringen og gir taket en ferdig avslutning.', deler: ['tekking-*'], trinn: 'tak', verktoy: ['Lim', 'Hammer'], festemidler: [{ navn: 'Dykkert 25 mm', antall: 4 }], tidTimer: 0.2 })
  }
  if (har('hullring')) {
    steg.push({
      tittel: 'Hullbeskytter',
      tekst: c.hullring === 'tre'
        ? 'Sag ut hullringen av 6 mm kryssfiner (bruk malen), bor hullet og lim ringen på fronten med hullene i flukt.'
        : `Klipp en rund plate i ${c.hullring} (Ø${c.hull + 26} mm), bor hullet og fil kanten glatt. Fest med fire pappspiker – ringen hindrer hakkespett og ekorn i å gnage hullet større.`,
      deler: ['hullring'],
      trinn: 'kledning',
      verktoy: c.hullring === 'tre' ? ['Løvsag eller hullsag', 'Lim'] : ['Blikksaks', 'Fil', 'Hammer'],
      festemidler: c.hullring === 'tre' ? undefined : [{ navn: 'Stifter 20 mm', antall: 4 }],
      tidTimer: 0.3,
    })
  }
  if (har('list')) {
    steg.push({ tittel: 'Opphengslist', tekst: 'Skru opphengslista midt på bakveggen fra innsiden, eller fra baksiden før taket legges. Bor to hull i den frie enden under kassen.', deler: ['list'], verktoy: ['Drill', 'Bits'], festemidler: [skruer(2)], tidTimer: 0.2 })
  }
  steg.push({
    tittel: 'Overflate',
    tekst: c.farge !== 'ubehandlet' || c.takfarge !== 'ubehandlet'
      ? 'Mal, beis eller olje bare utvendig med vannbasert utendørsprodukt, og la det lufte noen dager før kassen henges opp. Innsiden og hullkanten skal være ubehandlet.'
      : 'Ubehandlet tre fungerer fint – kassen gråner pent. Puss over skarpe kanter én gang til.',
    verktoy: c.farge !== 'ubehandlet' || c.takfarge !== 'ubehandlet' ? ['Pensel', 'Sandpapir'] : ['Sandpapir'],
    tidTimer: 0.3,
    advarsel: 'Ikke bruk impregnert virke, olje eller maling på innsiden – det kan skade fuglene.',
  })
  steg.push(c.modell === 'foringshus'
    ? { tittel: 'Heng opp eller sett på stolpe', tekst: 'Plasser fôringshuset 1,5–2 m over bakken, gjerne nær busker der fuglene kan søke ly – men minst 2 m fra steder katter kan gjemme seg. Hold brettet rent og tørt.', ferdig: true, verktoy: ['Drill'], tidTimer: 0.2 }
    : {
        tittel: 'Heng opp',
        tekst: 'Heng kassen 2–5 m over bakken på et tre eller en vegg, loddrett eller litt framoverlent. Unngå at hullet vender mot sterk middagssol og den vanligste vindretningen. Heng den opp før mars.',
        ferdig: true,
        verktoy: ['Drill', 'Stige'],
        tidTimer: 0.2,
        advarsel: 'Bruk stige på stødig underlag og ha en til å holde.',
      })
  return steg
}

// ── Monteringshefte og kursopplegg ──────────────────────────────────────

const rund5 = (x: number) => Math.round(x / 5) * 5

function hefte(c: FuglekasseConfig): HefteInfo {
  const m = MODELLER[c.modell] ?? MODELLER.klassisk
  const metall = c.tekking === 'sink' || c.tekking === 'kobber'
  const kurs = c.pakke === 'kursleder'
  const n = Math.max(2, Math.round(Number(c.deltakere) || 10))
  const tips: HefteTips[] = [
    { ok: true, tittel: 'Ubehandlet tre', tekst: 'Bruk furu, gran eller lerk. Impregnert trevirke skal aldri brukes i fuglekasser.' },
    { ok: false, tittel: 'Ingen sittepinne', tekst: 'En pinne under hullet hjelper skjære, ekorn og katt mer enn fuglene.' },
    { ok: true, tittel: 'Forbor nær kanter', tekst: 'Forbor med 3 mm bor når du skrur nærmere enn 2 cm fra en kant, så bordet ikke sprekker.' },
    { ok: false, tittel: 'Ikke behandle innsiden', tekst: 'Maling, beis og olje bare utvendig. Innsiden og hullkanten skal være rå.' },
    { ok: true, tittel: 'Lim og skru', tekst: 'Utendørs trelim (D3) i alle faste fuger gjør kassen stiv og tett i mange år.' },
    { ok: true, tittel: 'Mål to ganger', tekst: 'Kontroller målet mot kapplista før du sager – og kapp skråkappene sist.' },
  ]
  const stell = c.modell === 'foringshus'
    ? ['Fjern gammelt og muggent fôr, og børst brettet rent jevnlig.', 'Fôr jevnlig hele vinteren når du først har begynt.', 'Behandle utsiden på nytt hvert 2.–3. år.']
    : ['Rengjør kassen hver høst (september–oktober): åpne luken, fjern gammelt reir og børst ut. Da overvintrer ikke parasitter.', 'Heng kassen opp igjen før mars – da leter fuglene etter reirplass.', 'Kontroller skruer og opphengsliste hvert år.', 'Behandle utsiden på nytt hvert 2.–3. år ved behov.']
  if (c.tekking === 'kobber') stell.push('Kobbertaket blir brunt og etter hvert grønt (patina). Det er helt normalt.')
  let kursOpplegg: Kursopplegg | undefined
  if (kurs) {
    const T = [0, 120, 150, 180, 240, 360][m.nivaa] ?? 180
    const plan = [
      { f: 0, tittel: 'Velkommen og HMS', tekst: 'Presenter kurset og vis en ferdig kasse. Gå gjennom sikkerhetsreglene og verneutstyret, og del ut elevark og delepose.' },
      { f: 0.08, tittel: 'Delene og verktøyet', tekst: 'Gå gjennom delene (A, B, C …) og vis hvordan drill, tvinge og vinkelhake brukes. Vis forboring og liming.' },
      { f: 0.18, tittel: 'Merk og bor', tekst: 'Deltakerne merker hullet med malen og borer ved borestasjonen – én om gangen, med emnet fastspent.' },
      { f: 0.3, tittel: 'Montering', tekst: 'Følg monteringstrinnene i heftet. Gå rundt og hjelp med vinkel, lim og forboring.' },
      { f: 0.62, tittel: 'Tak og detaljer', tekst: c.modell === 'laft' || c.modell === 'ahytte' || c.modell === 'funkis' || c.modell === 'foringshus' ? 'Tak, tekking og detaljer etter monteringstrinnene. Hjelp med gjæringen i mønet.' : 'Tak, mønelist og hullbeskytter. Påminn om at den svingbare siden ikke skal limes.' },
      { f: 0.82, tittel: 'Puss og finish', tekst: 'Puss kantene. Eventuell maling bare utvendig – kassene tørker til neste gang eller tas med hjem.' },
      { f: 0.93, tittel: 'Opprydding og kursbevis', tekst: 'Felles opprydding, gjennomgang av hvor kassen skal henge, og utdeling av kursbevis.' },
    ]
    kursOpplegg = {
      deltakere: n,
      minutter: T,
      malgruppe: m.nivaa <= 2 ? 'Fra 8 år (med voksen) / 5.–7. trinn' : m.nivaa === 3 ? 'Fra 12 år / ungdomsskole' : 'Ungdom og voksne',
      plan: plan.map((p) => ({ min: rund5(p.f * T), tittel: p.tittel, tekst: p.tekst })),
      forberedelser: [
        `Kapp og merk deler til ${n} kasser (+ 1 ekstra sett) etter klassesett-lista – eller la eldre deltakere kappe selv.`,
        'Bygg én kasse selv på forhånd – den brukes som demo og avslører feil i oppsettet.',
        'Pakk ett sett deler i en pose eller kasse per deltaker, merket med bokstavene.',
        'Lad drillbatterier og sjekk at hullsagen er skarp.',
        'Hell lim på små beger eller flasker, én per arbeidsbord.',
        'Kopier elevark og kursbevis, og legg fram førstehjelpsskrin.',
      ],
      hms: [
        { aktivitet: 'Saging', fare: 'Kutt, splinter', tiltak: 'Kun ved sagstasjon med tvinge. Voksen sager ved maskinsag. Vernebriller.' },
        { aktivitet: 'Boring med hullsag', fare: 'Rykk i drillen, klemskader på hånd', tiltak: 'Emnet fastspent med tvinge og restbord under. Lav hastighet, to hender på drillen.' },
        { aktivitet: 'Skruing', fare: 'Bits sklir, stikk i hånd', tiltak: 'Riktig bits, forbor nær kanter, hold hånden unna skrulinjen.' },
        { aktivitet: 'Liming', fare: 'Lim på hud og i øyne', tiltak: 'Vannbasert lim, tørk av med fuktig klut, vernebriller.' },
        { aktivitet: 'Pussing', fare: 'Støv, splinter', tiltak: 'Puss ute eller med god lufting, støvmaske ved maskinsliping.' },
        ...(metall ? [{ aktivitet: 'Plateklipping', fare: 'Skarpe kanter', tiltak: 'Hansker. Kurslederen klipper platene på forhånd for yngre deltakere.' }] : []),
        ...(c.modell === 'laft' ? [{ aktivitet: 'Stemjern', fare: 'Kutt', tiltak: 'Stem bort fra kroppen, emnet fastspent, hendene bak eggen.' }] : []),
      ],
      stasjoner: [
        { navn: 'Borestasjon', utstyr: `Drill med hullsag Ø${c.hull} mm, to tvinger, restbord og vernebriller.` },
        { navn: 'Monteringsbord (per 2)', utstyr: 'Drill/skrutrekker med bits, 3 mm bor, lim, to tvinger, vinkelhake, blyant.' },
        { navn: 'Pussestasjon', utstyr: 'Slipeklosser med sandpapir korn 120/180, støvmasker.' },
        ...(c.farge !== 'ubehandlet' || c.takfarge !== 'ubehandlet' ? [{ navn: 'Malestasjon', utstyr: 'Avispapir, pensler, vannbasert utendørsmaling og klut.' }] : []),
      ],
    }
  }
  return {
    nivaa: m.nivaa,
    nivaaNavn: NIVA[m.nivaa],
    undertittel: m.kasse && c.modell !== 'halvapen' ? `${m.navn} · for ${(ARTER[c.art]?.navn ?? '').toLowerCase()}` : m.navn,
    ingress: m.note,
    pakke: kurs ? `Kursleder · ${n} deltakere` : 'Hobby',
    tips,
    stell,
    kurs: kursOpplegg,
  }
}

/** Nærmeste pris som slutter på 9 (minst 49 kr). */
export const niPris = (kr: number) => Math.max(49, Math.round(kr / 10) * 10 - 1)

/** Byggeplan: hobby 149 kr, kurslederpakke 249 kr (speiles i api/_lib/pricing.ts). */
const planPris = (c: FuglekasseConfig) => (c.pakke === 'kursleder' ? 249 : 149)

// ── Template ─────────────────────────────────────────────────────────

const REKKEFOLGE = ['pulttak', 'klassisk', 'halvapen', 'foringshus', 'funkis', 'ahytte', 'laft']

export const fuglekasse: ProductTemplate<FuglekasseConfig> & { monteringPlan: (c: FuglekasseConfig) => MonteringSteg[]; hefte: (c: FuglekasseConfig) => HefteInfo } = {
  id: 'fuglekasse',
  navn: 'Fuglekasse',
  ikon: 'faDove',
  beskrivelse: 'Tegn fuglekassen eller fôringshuset i 3D – fra enkel pulttak-kasse for nybegynnere til laftet hytte med spontak. Hullet tilpasses fuglearten, og treverket kommer fra ett høvlet bord.',
  seoBeskrivelse: 'Tegn fuglekasse i 3D – sju modeller fra enkel pulttak-kasse til laftet hytte. Riktig hull for blåmeis og kjøttmeis. Monteringshefte fra 149 kr.',
  tilgjengelig: true,
  fraPris: 149,
  bilde: '/images/products/fuglekasse-3d.webp',
  seoNokkelord: 'fuglekasse tegning, bygge fuglekasse, fuglekasse mål, fuglekasse blåmeis, fuglekasse kjøttmeis, fuglehus byggeplan, fôringshus, fuglekasse kurs, sløyd fuglekasse, monteringsanvisning fuglekasse',
  seoProdukt: {
    navn: 'Monteringshefte for fuglekasse (PDF)',
    beskrivelse: 'Monteringshefte for fuglekassen du har tegnet: deleoversikt, materialliste, kappliste, maler i full størrelse, målsatte tegninger og illustrerte monteringssteg. Kurslederpakken har i tillegg kursopplegg, klassesett, HMS-risikovurdering, elevark og kursbevis.',
    tilbud: [
      { navn: 'Hobby', pris: 149 },
      { navn: 'Kursleder', pris: 249 },
    ],
  },
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: {
    modell: 'klassisk',
    art: 'kjottmeis',
    bredde: 12,
    dybde: 10,
    hoyde: 22,
    hull: 32,
    takvinkel: 50,
    tekking: 'tre',
    hullring: 'tre',
    opphengslist: true,
    pakke: 'hobby',
    deltakere: 10,
    treslag: 'furu',
    farge: 'lysgra',
    takfarge: 'morkegra',
  },
  presets: REKKEFOLGE.map((id) => ({
    id,
    navn: `${MODELLER[id].navn} – nivå ${MODELLER[id].nivaa}`,
    beskrivelse: NIVA[MODELLER[id].nivaa],
    config: { modell: id, ...UTSEENDE[id] },
  })),
  former: {
    key: 'modell',
    label: 'Modell',
    choices: REKKEFOLGE.map((id) => ({
      id,
      label: MODELLER[id].navn,
      note: `Nivå ${MODELLER[id].nivaa} · ${NIVA[MODELLER[id].nivaa]} – ${MODELLER[id].note}`,
      ikon: `fk-${id === 'foringshus' ? 'foring' : id}`,
      patch: UTSEENDE[id],
    })),
  },
  dimensjoner: [
    { key: 'bredde', label: 'Innvendig bredde', min: 9, max: 40, step: 0.5, axis: 'x', handle: false },
    { key: 'dybde', label: 'Innvendig dybde', min: 8, max: 25, step: 0.5, axis: 'z', handle: false },
    { key: 'hoyde', label: 'Innvendig høyde', min: 10, max: 40, step: 0.5, axis: 'y', handle: false },
    { key: 'hull', label: 'Inngangshull', min: 25, max: 50, step: 1, unit: 'mm', axis: 'y', handle: false, markers: [27, 32, 35, 48], visibleWhen: (c) => !['foringshus', 'halvapen'].includes(String(c.modell)) },
    { key: 'deltakere', label: 'Deltakere på kurset', min: 2, max: 30, step: 1, unit: 'stk', axis: 'x', handle: false, visibleWhen: (c) => c.pakke === 'kursleder' },
    { key: 'takvinkel', label: 'Takvinkel', min: 5, max: 72, step: 1, unit: '°', axis: 'y', handle: false, markers: [12, 30, 45, 60, 70], visibleWhen: (c) => c.modell !== 'funkis' },
  ],
  alternativer: [
    {
      key: 'pakke',
      label: 'Pakke',
      choices: [
        { id: 'hobby', label: 'Hobby – 149 kr', note: 'Monteringshefte med deloversikt, kappliste, maler i full størrelse og illustrerte monteringssteg.' },
        { id: 'kursleder', label: 'Kursleder – 249 kr', note: 'Alt i hobbypakken + kursopplegg med tidsplan, klassesett og forhåndskapp, HMS-risikovurdering, elevark og kursbevis.' },
      ],
    },
    {
      key: 'art',
      label: 'Fugleart',
      visibleWhen: (c) => !['foringshus', 'halvapen'].includes(String(c.modell)),
      choices: Object.entries(ARTER).map(([id, a]) => ({
        id,
        label: a.navn,
        note: `Hull ca. Ø${a.hull} mm · bunn ca. ${a.bredde} × ${a.dybde} cm`,
        patch: { hull: a.hull, bredde: a.bredde, dybde: a.dybde, hoyde: a.hoyde },
      })),
    },
    {
      key: 'tekking',
      label: 'Tak',
      choices: [
        { id: 'tre', label: 'Tre', note: 'Takbord med fas og mønelist.' },
        { id: 'spon', label: 'Spon', note: 'Fiskeskjell-spon i rader – tradisjonelt og vakkert.' },
        { id: 'kobber', label: 'Kobber', note: 'Falset kobberplate som får patina med årene.' },
        { id: 'sink', label: 'Blikk', note: 'Falset metallplate (galvanisert stål eller aluminium) – lys grå og moderne.' },
      ],
    },
    {
      key: 'hullring',
      label: 'Hullbeskytter',
      visibleWhen: (c) => !['foringshus', 'halvapen'].includes(String(c.modell)),
      choices: [
        { id: 'ingen', label: 'Ingen' },
        { id: 'tre', label: 'Tre', note: 'Ring av 6 mm kryssfiner rundt hullet.' },
        { id: 'kobber', label: 'Kobber', note: 'Hindrer hakkespett i å gnage hullet større.' },
        { id: 'sink', label: 'Blikk' },
      ],
    },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['furu', 'gran', 'lerk']) },
    { key: 'farge', label: 'Farge – kasse', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn']) },
    { key: 'takfarge', label: 'Farge – tak og detaljer', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn']) },
  ],
  valg: [{ key: 'opphengslist', label: 'Opphengslist bak', note: 'Gjør det enkelt å skru kassen fast på et tre eller en vegg.' }],
  parts: [
    { key: 'bunn', label: 'Bunn / brett / sokkel' },
    { key: 'ramme', label: 'Vegger' },
    { key: 'kledning', label: 'Front' },
    { key: 'tak', label: 'Tak og tekking' },
    { key: 'list', label: 'Lister' },
    { key: 'beslag', label: 'Beslag' },
  ],
  beregn,
  kappliste: (c) => kappliste(c) as KapplisteDel[],
  monteringPlan,
  hefte,
  planPris,
  montering: (c) => stegTilTekst(monteringPlan(c)),
  raad: (c) => {
    const g = geo(c)
    const r = [
      ...g.meldinger,
      'Bruk ubehandlet furu, gran eller lerk. Impregnert virke skal ikke brukes i fuglekasser.',
      'Ikke sett sittepinne under hullet – den hjelper rovdyr og skjærer mer enn fuglene.',
      'Mål og hullstørrelser er veiledende (ca.) etter vanlige anbefalinger for fuglekasser.',
    ]
    if (c.tekking === 'kobber') r.push('Kobber blir mørkebrunt og etter hvert grønnt (patina). Vil du beholde glansen, kan taket lakkeres med klar utelakk.')
    if (c.modell === 'foringshus') r.push('Fôr jevnlig hele vinteren når du først har begynt, og fjern muggent fôr.')
    else r.push('Rengjør kassen hver høst (september–oktober) – fjern gammelt reir, så parasitter ikke overvintrer.')
    return r
  },
  buildMesh,
  bounds: (c) => {
    const grp = buildMesh(c)
    const s = new THREE.Box3().setFromObject(grp).getSize(new THREE.Vector3())
    return { x: s.x, y: s.y, z: s.z }
  },
}
