import * as THREE from 'three'
import type { Bom, BuildOptions, KapplisteDel, ProductTemplate } from '../types'
import type { BomLinePlan, HefteInfo, KappEnde, KapplisteDelPlan, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg, TRESLAG } from '../materials'
import { PRISER } from '../priser'
import { rundOppKapp } from '../geometri'
import { basis, ende, kappCm, lagMatFabrikk, plasser, stegTilTekst, type V3 } from './smaa-felles'
import { niPris } from './fuglekasse'
import { lagKappeplan, type KappeplanProfil } from '../plan-kapp'

/**
 * Hagebenk – prosjektpakke i vanlige norske dimensjoner.
 *
 * Formspråk: to slanke, rette gavler i 48 × 98 med spiler imellom. Setet
 * ligger i flukt med gavlene, og alle skruer sitter på innsiden.
 *
 * Konstruksjon: en seteramme i 48 × 98 C24 (bæreplanker, vanger og
 * traverser) tar lasten og holder benken stiv sidelengs. Lekter og
 * terrassebord er ikke styrkesortert og brukes bare som sitteflate, med
 * traverser tett nok til at de ikke svikter. Med rygg er bakbein og
 * ryggstolpe ett stykke, saget ut av 48 × 198, med samme topplanke som sofaene.
 *
 * ÉN KILDE: `geo(c)` gir hver fysiske del som et polygon med tykkelse (cm).
 * Den samme lista gir 3D, kappliste og materialliste.
 * Koordinater: x = lengde, y = opp, z = dybde med forkant mot +z.
 */

export interface HagebenkConfig {
  modell: string // 'apen' | 'rygg' | 'arm'
  lengde: number // cm
  hoyde: number // cm, til overkant sete
  rygghoyde: number // cm over setet
  sete: string // 'spiler' (36 × 73) | 'planker' (48 × 98) | 'terrasse' (28 × 120)
  treslag: string
  farge: string // sete og rygg
  understell: string
  [key: string]: number | string | boolean
}

/** Tverrsnittet på 48 × 98 (cm). */
export const T = 4.8
export const B = 9.8
/** Bredden på planken bakbeinet sages ut av. */
const EMNE = 19.8
/** Ryggen lener seg 12° bakover, og bakbeinet står 6° ut for stabilitet. */
const GRAD = 12
const TAN = Math.tan((GRAD * Math.PI) / 180)
const COS = Math.cos((GRAD * Math.PI) / 180)
const SIN = Math.sin((GRAD * Math.PI) / 180)
const TAN_FOT = Math.tan((6 * Math.PI) / 180)
/** Vangene ligger så langt inn fra seteforkanten. */
export const INNTREKK = 2
/** Overkant armlene over setet. */
const ARM = 22
/** Benk med rygg: ryggspilene skal ikke spenne lenger enn dette. */
const MAKS_RYGG = 200

export const P98 = '48 × 98 mm'
const P198 = '48 × 198 mm'
const P148 = '48 × 148 mm'
/** Topplanken over ryggen, som på hagesofaen. */
const BT = 14.8
export const P48 = '48 × 48 mm'

/** Sitteflaten: tykkelse, bredde, antall, mellomrom og største avstand mellom traversene (cm). */
export const FLATER: Record<string, { navn: string; ental: string; t: number; b: number; n: number; fuge: number; profil: string; maksCc: number }> = {
  spiler: { navn: 'Spiler 36 × 73', ental: 'Spile', t: 3.6, b: 7.3, n: 6, fuge: 0.8, profil: '36 × 73 mm', maksCc: 60 },
  planker: { navn: 'Planker 48 × 98', ental: 'Planke', t: 4.8, b: 9.8, n: 4, fuge: 0.8, profil: P98, maksCc: 90 },
  terrasse: { navn: 'Terrassebord 28 × 120', ental: 'Terrassebord', t: 2.8, b: 12, n: 4, fuge: 0.6, profil: '28 × 120 mm', maksCc: 50 },
}
const flateAv = (c: HagebenkConfig) => FLATER[c.sete] ?? FLATER.spiler
/** Terrassebord er for myke som rygg – da brukes 48 × 98. */
const ryggFlate = (c: HagebenkConfig) => (c.sete === 'terrasse' ? FLATER.planker : flateAv(c))

const MODELLER: Record<string, { navn: string; nivaa: number; nivaaNavn: string; pris: number; note: string; timer: number }> = {
  apen: { navn: 'Benk uten rygg', nivaa: 1, nivaaNavn: 'Nybegynner', pris: 149, note: 'Bare rette kapp.', timer: 5 },
  rygg: { navn: 'Benk med rygg', nivaa: 2, nivaaNavn: 'Litt øvet', pris: 199, note: 'Bakbein og rygg i ett stykke.', timer: 7 },
  arm: { navn: 'Benk med rygg og armlener', nivaa: 3, nivaaNavn: 'Øvet', pris: 249, note: 'Gavlene går opp i et slankt armlene.', timer: 8 },
}
const modellAv = (c: HagebenkConfig) => MODELLER[c.modell] ?? MODELLER.apen
const harRygg = (c: HagebenkConfig) => c.modell === 'rygg' || c.modell === 'arm'
const lengdeAv = (c: HagebenkConfig) => (harRygg(c) ? Math.min(c.lengde, MAKS_RYGG) : c.lengde)

// ── Geometri ─────────────────────────────────────────────────────────

export type P2 = [number, number]

export interface Del {
  navn: string
  part: 'sete' | 'rygg' | 'bein' | 'ramme' | 'arm' | 'vegg' | 'bunn' | 'lokk' | 'stolpe' | 'kasse' | 'gulv'
  pid: string
  profil: string
  lengde: number // cm, spiss–spiss
  /** Omriss i (U, V) og tykkelse langs W – alt i cm. */
  pts: P2[]
  tykk: number
  U: V3
  V: V3
  W: V3
  O: V3
  /** Fiberretning. */
  akse: V3
  endeA?: KappEnde
  endeB?: KappEnde
  merknad?: string
  /** Knekt del: omrisset er ikke konvekst og tegnes med oppmerkingsmål. */
  knekt?: boolean
  ut: V3
}

interface Geo { deler: Del[]; dybde: number; total: number; traverser: number; ryggbord: number }

export const rekt = (u0: number, u1: number, v0: number, v1: number): P2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]

function geo(c: HagebenkConfig): Geo {
  const rygg = harRygg(c)
  const arm = c.modell === 'arm'
  const L = lengdeAv(c)
  const fl = flateAv(c)
  const H = c.hoyde
  const D = fl.n * fl.b + (fl.n - 1) * fl.fuge
  const su = H - fl.t // underkant sitteflate
  const Li = L - 2 * T // mellom gavlene
  const zf = D / 2
  const deler: Del[] = []
  const X: V3 = [1, 0, 0]
  const Y: V3 = [0, 1, 0]
  const Z: V3 = [0, 0, 1]
  /** Del i gavlplanet (z, y) med tykkelse langs x. */
  const iZY = (pts: P2[], x: number) => ({ pts, tykk: T, U: Z, V: Y, W: X, O: [x, 0, 0] as V3 })
  /** Rett del på langs: rektangel (x, y) med tykkelse langs z. */
  const langs = (l: number, y0: number, y1: number, z0: number, dz: number) => ({ pts: rekt(-l / 2, l / 2, y0, y1), tykk: dz, U: X, V: Y, W: Z, O: [0, 0, z0] as V3, akse: X, lengde: l })

  // Bakbeinets forkant: knekk i underkant av toppstykket.
  const yk = H - B
  const zr = -zf - 0.4
  const bakFor = (y: number) => zr - (y >= yk ? (y - yk) * TAN : (yk - y) * TAN_FOT)
  const yTopp = H + c.rygghoyde - T // topplanken ligger oppå stolpene
  const armTopp = H + ARM

  // ── Seteramme: bæreplank i hver ende, to vanger og traverser ──
  const zBak = rygg ? zr - B + 1.5 : -zf + 1.5
  const vz = [zf - INNTREKK - T, -zf + INNTREKK]
  for (const [id, s] of [['v', -1], ['h', 1]] as const) {
    deler.push({
      navn: 'Bæreplank', part: 'ramme', pid: `baere-${id}`, profil: P98, lengde: zf - 1.5 - zBak,
      ...iZY(rekt(zBak, zf - 1.5, su - B, su), s < 0 ? -Li / 2 : Li / 2 - T), akse: Z, ut: [s, 0, 0],
    })
  }
  const Lv = Li - 2 * T
  vz.forEach((z, i) => deler.push({ navn: 'Vange', part: 'ramme', pid: `vange-${i}`, profil: P98, ...langs(Lv, su - B, su, z, T), ut: [0, 0, i ? -1 : 1] }))
  // Traverser på flask mellom vangene, én inntil hver bæreplank og resten jevnt fordelt.
  const felt = Math.max(1, Math.ceil((Lv - B) / fl.maksCc))
  const Lt = vz[0] - (vz[1] + T)
  for (let i = 0; i <= felt; i++) {
    const x = -Lv / 2 + ((Lv - B) * i) / felt
    deler.push({
      navn: 'Travers', part: 'ramme', pid: `travers-${i}`, profil: P98, lengde: Lt,
      pts: rekt(vz[1] + T, vz[0], su - T, su), tykk: B, U: Z, V: Y, W: X, O: [x, 0, 0], akse: Z, ut: [0, 1, 0],
    })
  }

  // ── Gavler ──
  for (const [id, s] of [['v', -1], ['h', 1]] as const) {
    const x0 = s < 0 ? -L / 2 : L / 2 - T
    const forTopp = arm ? armTopp - T : H
    deler.push({ navn: rygg ? 'Forbein' : 'Bein', part: 'bein', pid: `bein-${id}-f`, profil: P98, lengde: forTopp, ...iZY(rekt(zf - B, zf, 0, forTopp), x0), akse: Y, ut: [s, 0, 0.6] })
    if (!rygg) deler.push({ navn: 'Bein', part: 'bein', pid: `bein-${id}-b`, profil: P98, lengde: H, ...iZY(rekt(-zf, -zf + B, 0, H), x0), akse: Y, ut: [s, 0, -0.6] })
    const bk = (y: number) => (rygg ? bakFor(y) : -zf + B)
    deler.push({
      navn: 'Toppstykke', part: 'bein', pid: `topp-${id}`, profil: P98, lengde: zf - B - bk(H),
      ...iZY([[bk(yk), yk], [zf - B, yk], [zf - B, H], [bk(H), H]], x0), akse: Z,
      endeA: rygg ? ende(GRAD, 'gjaering') : undefined, merknad: rygg ? `Bakre ende kappes ${GRAD}° mot bakbeinet` : undefined, ut: [s, 0.5, 0],
    })
    if (rygg) {
      // Bakbein og ryggstolpe i ett: seks hjørner, rette sagsnitt.
      const o = B / COS
      const pts: P2[] = [[bakFor(0) - o, 0], [bakFor(0), 0], [zr, yk], [bakFor(yTopp), yTopp], [bakFor(yTopp) - o, yTopp], [zr - o, yk]]
      const dz = pts[4][0] - pts[0][0]
      const n = Math.hypot(dz, yTopp)
      const l = pts.map(([z, y]) => (z * dz + y * yTopp) / n)
      deler.push({
        navn: 'Bakbein med rygg', part: 'bein', pid: `bakbein-${id}`, profil: P198, lengde: Math.max(...l) - Math.min(...l),
        ...iZY(pts, x0), akse: [0, yTopp / n, dz / n], knekt: true, merknad: 'Sages ut av hel 48 × 198 – se tegningen «Oppmerking»', ut: [s, 0, -0.6],
      })
    }
    if (arm) {
      const pts: P2[] = [[bakFor(armTopp - T), armTopp - T], [zf, armTopp - T], [zf, armTopp], [bakFor(armTopp), armTopp]]
      deler.push({
        navn: 'Armlene', part: 'arm', pid: `arm-${id}`, profil: P98, lengde: zf - bakFor(armTopp),
        pts, tykk: B, U: Z, V: Y, W: X, O: [s < 0 ? -L / 2 : L / 2 - B, 0, 0], akse: Z,
        endeA: ende(GRAD, 'fas'), merknad: `Ligger flatt · bakre ende skråkappes ${GRAD}° over tykkelsen`, ut: [0, 1, 0],
      })
    }
  }

  // ── Sete ──
  const Ls = Li - 0.6
  for (let i = 0; i < fl.n; i++) {
    const z = zf - fl.b - i * (fl.b + fl.fuge)
    deler.push({ navn: `Sete${fl.ental.toLowerCase()}`, part: 'sete', pid: `sete-${i}`, profil: fl.profil, ...langs(Ls, su, H, z, fl.b), ut: [0, 1, 0] })
  }

  // ── Topplanke: i flukt med ryggen foran, stikker ut bak ──
  if (rygg) deler.push({ navn: 'Topplanke', part: 'arm', pid: 'topplanke-0', profil: P148, ...langs(L, yTopp, yTopp + T, bakFor(yTopp) - BT, BT), ut: [0, 1, 0] })

  // ── Rygg: bord mellom ryggstolpene, i flukt med forkanten ──
  let ryggbord = 0
  if (rygg) {
    const rf = ryggFlate(c)
    const opp: V3 = [0, COS, -SIN]
    const n: V3 = [0, SIN, COS]
    const topp = (yTopp - yk) / COS - 1 // langs stolpens forkant, fra knekken
    const pkt = (a: number, d: number): V3 => [0, yk + opp[1] * a + n[1] * d, zr + opp[2] * a + n[2] * d]
    ryggbord = Math.max(2, Math.floor((c.rygghoyde - 8 + rf.fuge) / (rf.b + rf.fuge)))
    for (let i = 0; i < ryggbord; i++) {
      deler.push({
        navn: `Rygg${rf.ental.toLowerCase()}`, part: 'rygg', pid: `rygg-${i}`, profil: rf.profil, lengde: Ls,
        pts: rekt(-Ls / 2, Ls / 2, 0, rf.b), tykk: rf.t, U: X, V: opp, W: n, O: pkt(topp - rf.b - i * (rf.b + rf.fuge), -rf.t), akse: X, ut: [0, 0.2, 1],
      })
    }
    const hl = ryggbord * rf.b + (ryggbord - 1) * rf.fuge
    const xs: Array<[string, string, number]> = [['Rygglekt', 'v', -Li / 2], ['Rygglekt', 'h', Li / 2 - T]]
    if (Li > 120) xs.push(['Rygglekt', 'm', -T / 2])
    for (const [navn, id, x] of xs) {
      deler.push({ navn, part: 'rygg', pid: `lekt-${id}`, profil: P48, lengde: hl, pts: rekt(0, T, 0, hl), tykk: T, U: X, V: opp, W: n, O: pkt(topp - hl, -rf.t - T).map((v, i) => (i ? v : x)) as V3, akse: opp, ut: [0, 0, -1] })
    }
  }

  const zs = deler.filter((d) => d.U === Z).flatMap((d) => d.pts.map((p) => p[0]))
  return { deler, dybde: D, total: Math.max(...zs) - Math.min(...zs), traverser: felt + 1, ryggbord }
}

export function delGeom(d: Del, tegning = false): THREE.BufferGeometry {
  const s = 0.01
  const fas = tegning ? 0 : 0.25
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(d.pts.map(([u, v]) => new THREE.Vector2(u * s, v * s))), {
    depth: (d.tykk - 2 * fas) * s, bevelEnabled: fas > 0, bevelThickness: fas * s, bevelSize: fas * s, bevelOffset: -fas * s, bevelSegments: 2,
  })
  if (fas > 0) g.translate(0, 0, fas * s)
  return plasser(g.index ? g.toNonIndexed() : g, basis(d.U, d.V, d.W, [d.O[0] * s, d.O[1] * s, d.O[2] * s]))
}

// ── 3D ──────────────────────────────────────────────────────────────

function buildMesh(c: HagebenkConfig, opts?: BuildOptions): THREE.Group {
  const group = new THREE.Group()
  const topp = lagMatFabrikk(c.treslag, c.farge, opts, 0.72)
  const under = lagMatFabrikk(c.treslag, c.understell, opts, 0.76)
  for (const d of geo(c).deler) {
    const synlig = d.part === 'sete' || d.part === 'arm' || d.pid.startsWith('rygg-')
    const m = new THREE.Mesh(delGeom(d, opts?.tegning), (synlig ? topp : under)(d.pid))
    m.castShadow = true
    m.receiveShadow = true
    m.userData.part = d.part
    m.userData.pid = d.pid
    m.userData.info = { navn: d.navn, profil: d.profil, lengdeCm: kappCm(d.lengde * 10) }
    m.userData.akse = [...d.akse]
    if (d.knekt) {
      m.userData.omriss = d.pts.map(([u, v]) => [0, 1, 2].map((i) => (d.O[i] + d.U[i] * u + d.V[i] * v) * 0.01))
      m.userData.emne = EMNE * 10
    }
    m.userData.explode = new THREE.Vector3(...d.ut).normalize().multiplyScalar(0.14)
    group.add(m)
  }
  const bb = new THREE.Box3().setFromObject(group)
  group.position.z -= (bb.min.z + bb.max.z) / 2
  const ytre = new THREE.Group()
  ytre.add(group)
  return ytre
}

// ── Kappliste og materialliste ───────────────────────────────────────

function kappliste(c: HagebenkConfig): KapplisteDelPlan[] {
  const map = new Map<string, KapplisteDelPlan>()
  for (const d of geo(c).deler) {
    const cm = kappCm(d.lengde * 10)
    const key = `${d.navn}|${d.profil}|${cm}`
    const ex = map.get(key)
    if (ex) { ex.antall += 1; continue }
    map.set(key, {
      navn: d.navn, profil: d.profil, lengdeCm: cm, lengdeMm: rundOppKapp(d.lengde * 10), antall: 1,
      kvalitet: c.treslag === 'impregnert' ? 'NTR A/AB' : undefined, endeA: d.endeA, endeB: d.endeB, merknad: d.merknad,
      kategori: d.part === 'sete' ? 'dekke' : 'konstruksjon',
    })
  }
  return [...map.values()]
}

/** Lagerlengder: maks 4,8 m, så virket kan hentes med tilhenger. */
export const LAGER = [2400, 2700, 3000, 3300, 3600, 3900, 4200, 4500, 4800]

/** Antall skruer per bruk. */
function skruer(c: HagebenkConfig) {
  const g = geo(c)
  const rygg = harRygg(c)
  const fl = flateAv(c)
  const lekter = g.deler.filter((d) => d.navn === 'Rygglekt').length
  return {
    // Ø6 × 90 fra innsiden: gavl → bæreplank (4 per bein, 3 i toppstykket), rygglekt → stolpe.
    gavl: 2 * (4 + 4 + 3),
    lekt: rygg ? 2 * 3 : 0,
    // Ø6 × 140: bæreplank → vangeende (3 per ende), vange → travers (2 per ende), armlene (2 foran, 2 bak).
    ramme: 4 * 3 + g.traverser * 4,
    arm: c.modell === 'arm' ? 2 * 4 : 0,
    topp: rygg ? 2 * 2 : 0,
    // Ø5 nedenfra: ytterbordene gjennom vangene, resten gjennom traversene (2 per bord).
    sete: 2 * Math.max(3, g.traverser) + (fl.n - 2) * g.traverser * 2,
    rygg: g.ryggbord * lekter * 2,
    seteLengde: fl.t < 3 ? 70 : 80,
  }
}

function beregn(c: HagebenkConfig): Bom {
  const g = geo(c)
  const m = modellAv(c)
  const kapp = lagKappeplan(kappliste(c).map((d) => ({ profil: d.profil, pos: d.navn, lengdeMm: d.lengdeMm ?? d.lengdeCm * 10, antall: d.antall })), LAGER)
  const lengder = (k: KappeplanProfil) => {
    const per = new Map<number, number>()
    for (const gr of k.grupper) per.set(gr.lager, (per.get(gr.lager) ?? 0) + gr.antall)
    return [...per].sort((a, b) => b[0] - a[0]).map(([l, n]) => `${n} à ${(l / 1000).toFixed(1).replace('.', ',')} m`).join(' + ')
  }
  const rygg = harRygg(c)
  const VIRKE: Record<string, { navn: string; prisId: string; bruk: string }> = {
    '48×98': { navn: 'Konstruksjonsvirke 48 × 98 mm C24', prisId: 'bjelke-48x98', bruk: `Gavler og seteramme${c.sete === 'planker' ? ', sete' : ''}${rygg && ryggFlate(c) === FLATER.planker ? ', rygg' : ''}${c.modell === 'arm' ? ', armlener' : ''}` },
    '48×148': { navn: 'Konstruksjonsvirke 48 × 148 mm C24', prisId: 'bjelke-48x148', bruk: 'Topplanke' },
    '48×198': { navn: 'Konstruksjonsvirke 48 × 198 mm C24', prisId: 'bjelke-48x198', bruk: 'Bakbein med rygg' },
    '48×48': { navn: 'Lekt 48 × 48 mm', prisId: 'stolpe-48x48', bruk: 'Rygglekter' },
    '36×73': { navn: 'Lekt 36 × 73 mm, justert', prisId: 'lekt-36x73', bruk: rygg ? 'Sete og rygg' : 'Sete' },
    '28×120': { navn: 'Terrassebord 28 × 120 mm', prisId: 'terrassebord-28x120', bruk: 'Sete' },
  }
  const sk = skruer(c)
  const REKKE = Object.keys(VIRKE)
  const linjer: BomLinePlan[] = [...kapp].sort((a, b) => REKKE.indexOf(a.profil) - REKKE.indexOf(b.profil)).map((k) => {
    const v = VIRKE[k.profil]
    return { navn: v.navn, antall: k.antallPlanker, enhet: 'stk', kategori: 'konstruksjon', kvalitet: TRESLAG[c.treslag]?.label, kommentar: `${lengder(k)} · ${v.bruk} · se kappeplanen` }
  })
  const feste = (navn: string, antall: number, kommentar: string) => linjer.push({ navn, antall, enhet: 'stk', kategori: 'festemidler', kommentar })
  feste('Konstruksjonsskruer 6 × 140 mm, utendørs', sk.ramme + sk.arm + sk.topp, `Seterammen${sk.arm ? ', armlenene og topplanken' : sk.topp ? ' og topplanken' : ''}`)
  feste('Konstruksjonsskruer 6 × 90 mm, utendørs', sk.gavl + sk.lekt, `Gavlene${rygg ? ' og rygglektene' : ''}, skrudd fra innsiden`)
  if (sk.seteLengde === 80) feste('Terrasseskruer 5 × 80 mm, utendørs', sk.sete + sk.rygg, `Setet nedenfra${rygg ? ' og ryggen bakfra' : ''}`)
  else {
    feste('Terrasseskruer 5 × 70 mm, utendørs', sk.sete, 'Setet nedenfra')
    if (rygg) feste('Terrasseskruer 5 × 80 mm, utendørs', sk.rygg, 'Ryggen bakfra')
  }
  if (sk.topp) feste('Treplugger Ø15 mm og utendørs trelim', (sk.arm ? 4 : 0) + sk.topp, `Skjuler skruene oppå ${sk.arm ? 'armlenene og topplanken' : 'topplanken'}`)
  linjer.push({ navn: 'Knotter eller klosser av gummi/plast til beina', antall: 4, enhet: 'stk', kategori: 'utstyr', kommentar: 'Løfter endeveden fra bakken, så beina holder seg tørre' })
  linjer.push({ navn: c.farge === 'ubehandlet' && c.understell === 'ubehandlet' ? 'Endevedsforsegling eller olje til kappflatene' : 'Terrassebeis eller olje, ca. 1 liter', antall: 1, enhet: 'stk', kategori: 'overflate', kommentar: 'Kappflatene behandles først' })

  const faktor = TRESLAG[c.treslag]?.prisFaktor ?? 1
  const tre = kapp.reduce((s, k) => s + k.kjoptLm * (PRISER[VIRKE[k.profil].prisId]?.pris ?? 100), 0) * faktor
  const estimatKr = niPris(tre + (sk.ramme + sk.arm + sk.topp + sk.gavl + sk.lekt) * 4 + (sk.sete + sk.rygg) * 1.5 + 200)
  const flate = (p: P2[]) => Math.abs(p.reduce((a, [x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length]; return a + x0 * y1 - x1 * y0 }, 0)) / 2
  const volum = g.deler.reduce((s, d) => s + flate(d.pts) * d.tykk, 0)
  const kg = Math.round((volum * 0.0005) / 5) * 5
  const cm = (v: number) => Math.round(v)
  return {
    linjer,
    estimatKr,
    sammendrag: `${m.navn} · ${lengdeAv(c)} × ${cm(g.dybde)} cm sete · høyde ${c.hoyde} cm · ca. ${kg} kg`,
    maal: `${lengdeAv(c)} × ${cm(g.total)} cm`,
    arbeidstimer: m.timer,
  }
}

// ── Montering ────────────────────────────────────────────────────────

export const PPE = 'Bruk vernebriller og hørselvern ved saging, og støvmaske når du sager og pusser impregnert virke.'

function monteringPlan(c: HagebenkConfig): MonteringSteg[] {
  const rygg = harRygg(c)
  const arm = c.modell === 'arm'
  const s = skruer(c)
  const fl = flateAv(c)
  const mmFuge = Math.round(fl.fuge * 10)
  const steg: MonteringSteg[] = [
    {
      tittel: 'Kapp delene',
      tekst: `Følg kappeplanen og merk delene med bokstav. ${rygg ? `Alle kapp er rette, bortsett fra bakenden av toppstykkene${arm ? ' og armlenene' : ''}, som kappes ${GRAD}°.` : 'Alle kapp er rette.'} Sett en stoppkloss på sagen når flere deler skal være like lange.`,
      verktoy: ['Kappsag eller sirkelsag med føring', 'Vinkelhake', 'Tommestokk', 'Blyant'], tidTimer: 1, advarsel: PPE,
    },
  ]
  if (rygg) steg.push({
    tittel: 'Merk opp og sag bakbeina',
    tekst: 'Bakbein og rygg er ett stykke, saget ut av 48 × 198. Merk av de seks punktene fra tegningen «Oppmerking» og trekk linjene mellom dem. Sag med sirkelsag langs strekene, stopp før det innvendige hjørnet, og ta resten med håndsag. Bruk det første beinet som mal for det andre, og puss dem like.',
    fokus: ['bakbein-*'], verktoy: ['Sirkelsag med føring', 'Håndsag', 'Vinkelhake', 'Tommestokk', 'Slipekloss'], tidTimer: 1.2,
    advarsel: 'Spenn emnet fast. Velg en planke uten store kvister ved knekken – der er beinet mest belastet.',
  })
  steg.push(
    {
      tittel: 'Behandle endene',
      tekst: 'Bryt alle kanter lett med slipekloss. Smør kappflatene med endevedsforsegling eller olje, to strøk nederst og øverst på beina.',
      verktoy: ['Slipekloss', 'Pensel'], tidTimer: 0.5,
    },
    {
      tittel: 'Bygg seterammen',
      tekst: `Legg delene på et flatt underlag med overkantene i flukt. Skru gjennom bæreplankene og inn i vangene, tre skruer i hver ende. Traversene ligger på flask mellom vangene, i flukt med toppen – to skruer i hver ende. Forbor Ø4 mm. Mål diagonalene: er de like, er rammen i vinkel.`,
      deler: ['baere-*', 'vange-*', 'travers-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake', 'Tommestokk'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.ramme }], tidTimer: 1,
    },
    {
      tittel: 'Fest gavlene',
      tekst: `Legg gavldelene flatt og tett sammen. Sett seterammen på høykant oppå, med overkanten ${Math.round(fl.t * 10)} mm under toppen av toppstykket og forkanten 15 mm bak beinet. Skru fra innsiden: fire skruer i hvert bein og tre i toppstykket. Snu benken og gjør det samme på den andre siden.`,
      deler: ['bein-*', 'bakbein-*', 'topp-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.gavl }], tidTimer: 0.8,
      advarsel: 'Vær to når rammen reises. Gavlen er først stiv når alle skruene sitter.',
    },
  )
  if (arm) steg.push({
    tittel: 'Fest armlenene',
    tekst: 'Legg armlenet flatt på forbeinet, i flukt med utsiden av gavlen og tett mot bakbeinet. Foran: bor Ø15 mm, 10 mm dypt, og skru to skruer ned i beinet. Bak: bor Ø15 mm, 30 mm dypt fra baksiden av bakbeinet, og skru to skruer inn i armlenet. Lim treplugger i hullene oppå og puss dem i flukt.',
    deler: ['arm-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.arm }, { navn: 'Treplugg Ø15', antall: 4 }], tidTimer: 0.8,
  })
  steg.push({
    tittel: 'Legg setet',
    tekst: `Legg bordene med ${mmFuge} mm klosser imellom. Skru nedenfra: de midterste gjennom traversene, to skruer i hvert kryss. Det fremste og bakerste skrus gjennom vangen – bor først Ø15 mm, 50 mm dypt opp i vangen, så skruen rekker fram.`,
    deler: ['sete-*'], verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', `Avstandsklosser ${mmFuge} mm`], festemidler: [{ navn: `Skrue 5 × ${s.seteLengde}`, antall: s.sete }], tidTimer: 1,
    advarsel: 'Sett tape på boret som dybdemerke, så du ikke borer gjennom setet.',
  })
  if (rygg) steg.push(
    {
      tittel: 'Sett sammen ryggen',
      tekst: `Legg ryggbordene med forsiden ned og ${Math.round(ryggFlate(c).fuge * 10)} mm mellomrom. Skru rygglektene på tvers bakfra, i flukt med endene${geo(c).deler.some((d) => d.pid === 'lekt-m') ? ' og én på midten' : ''}. To skruer i hvert kryss. Skru ikke dypere enn at spissen stopper inne i bordet.`,
      deler: ['rygg-*', 'lekt-*'], verktoy: ['Drill', 'Bor Ø4 mm', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 5 × 80', antall: s.rygg }], tidTimer: 0.7,
    },
    {
      tittel: 'Fest ryggen',
      tekst: 'Løft ryggen inn mellom stolpene, i flukt med forkanten og 10 mm under toppen. Spenn den fast og skru gjennom rygglektene ut i stolpene, tre skruer på hver side.',
      fokus: ['bakbein-*', 'rygg-*', 'lekt-*'], verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.lekt }], tidTimer: 0.4,
    },
    {
      tittel: 'Legg topplanken',
      tekst: `Topplanken ligger flatt oppå stolpene, i flukt med endene og med forkanten av stolpene. Den stikker ca. ${Math.round((BT - B / COS) * 10)} mm ut bak. Bor Ø15 mm, 10 mm dypt, og forbor videre med Ø4 mm. Skru to skruer ned i hver stolpe. Lim treplugger i hullene og puss dem i flukt.`,
      deler: ['topplanke-*'], verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.topp }, { navn: 'Treplugg Ø15', antall: s.topp }], tidTimer: 0.4,
    },
  )
  steg.push(
    { tittel: 'Overflate', tekst: 'Puss lett og fjern støv. Beis eller olje benken når treet er tørt. Nytt trykkimpregnert virke er ofte fuktig og bør tørke noen uker først. Vil du ha den grå, lar du den stå ubehandlet.', verktoy: ['Sandpapir korn 80', 'Pensel', 'Klut'], tidTimer: 1 },
    { tittel: 'Ferdig', tekst: 'Skru knottene under beina og sett benken på et jevnt, drenert underlag. Etterstram skruene etter noen uker, når treet har tørket.', ferdig: true, tidTimer: 0.3 },
  )
  return steg
}

function hefte(c: HagebenkConfig): HefteInfo {
  const m = modellAv(c)
  const rygg = harRygg(c)
  return {
    nivaa: m.nivaa,
    nivaaNavn: m.nivaaNavn,
    undertittel: `${m.navn} · ${lengdeAv(c)} cm`,
    ingress: `To slanke gavler med ${flateAv(c).navn.toLowerCase()} imellom${rygg ? ', og bakbein og rygg i ett stykke' : ''}. Vanlige dimensjoner fra byggevarehuset og ingen synlige skruer på setet.`,
    pakkeEtikett: 'Modell',
    pakke: KORTNAVN[c.modell] ?? KORTNAVN.apen,
    tips: [
      { ok: true, tittel: 'Velg de retteste bordene', tekst: 'Setet er det du ser. Sikt langs bordene i butikken, og legg den peneste siden opp.' },
      { ok: true, tittel: 'Bruk C24 der det bærer', tekst: 'Gavler og seteramme skal være styrkesortert C24. Lekter og terrassebord er bare sitteflate.' },
      { ok: true, tittel: 'Hold fugene like', tekst: 'Bruk klosser mellom bordene. Fugen slipper vannet gjennom og gir plass til å svelle.' },
      { ok: false, tittel: 'Ikke skru ovenfra', tekst: 'Skruer i setet samler vann og blir varme i sola. Alt festes nedenfra og bakfra.' },
      { ok: false, tittel: 'Ikke hopp over forboring', tekst: 'Skruer nær enden sprekker virket når hullet ikke er forboret.' },
      { ok: true, tittel: 'Bruk utendørs skruer', tekst: 'Velg varmforsinket eller rustfritt. Vanlige elforsinkede skruer ruster i trykkimpregnert tre.' },
    ],
    stell: [
      'Etterstram skruene etter noen uker, og deretter hver vår.',
      'Vask benken med mildt såpevann og en myk kost om våren.',
      'Olje eller beis på nytt når vannet ikke lenger perler på setet.',
      'Små tørkesprekker på langs i treet er normalt.',
    ],
  }
}

/** Korte modellnavn i skjema og hefte. */
const KORTNAVN: Record<string, string> = { apen: 'Uten rygg', rygg: 'Med rygg', arm: 'Rygg og armlener' }

const planPris = (c: HagebenkConfig) => modellAv(c).pris

// ── Template ─────────────────────────────────────────────────────────

const UTSEENDE: Record<string, Partial<HagebenkConfig>> = {
  apen: { lengde: 160 },
  rygg: { lengde: 180, rygghoyde: 40 },
  arm: { lengde: 180, rygghoyde: 40 },
}

export const hagebenk: ProductTemplate<HagebenkConfig> & { monteringPlan: (c: HagebenkConfig) => MonteringSteg[]; hefte: (c: HagebenkConfig) => HefteInfo; lagerlengder: (c: HagebenkConfig) => number[] } = {
  id: 'hagebenk',
  navn: 'Hagebenk',
  ikon: 'faChair',
  beskrivelse: 'Tegn en moderne hagebenk i 3D – slanke gavler med spiler, planker eller terrassebord imellom. Uten rygg, med rygg eller med armlener. Vanlige dimensjoner og ingen synlige skruer på setet.',
  seoBeskrivelse: 'Tegn moderne hagebenk i 3D – uten rygg, med rygg eller med armlener. Velg lengde, høyde og farge. Monteringshefte med kappliste fra 149 kr.',
  bilde: '/images/products/hagebenk-3d.webp',
  tilgjengelig: true,
  fraPris: 149,
  seoNokkelord: 'hagebenk tegning, bygge hagebenk, moderne hagebenk, spilebenk, benk av terrassebord, utebenk, hagebenk med rygg, benk 48x98, byggeplan hagebenk, hagebenk mål',
  seoProdukt: {
    navn: 'Monteringshefte for hagebenk (PDF)',
    beskrivelse: 'Monteringshefte for hagebenken du har tegnet: materialliste med lengder å kjøpe, kappliste med vinkler, målsatte tegninger og illustrerte monteringssteg. Bygges av vanlig 48 × 98 mm med sete av spiler, planker eller terrassebord – uten rygg, med rygg eller med rygg og armlener.',
    tilbud: [{ navn: 'Uten rygg', pris: MODELLER.apen.pris }, { navn: 'Med rygg', pris: MODELLER.rygg.pris }, { navn: 'Med rygg og armlener', pris: MODELLER.arm.pris }],
  },
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: {
    modell: 'apen', lengde: 160, hoyde: 45, rygghoyde: 40, sete: 'spiler',
    treslag: 'impregnert', farge: 'klar', understell: 'sort',
  },
  presets: [
    { id: 'klassisk', navn: 'Spilebenk', beskrivelse: 'Uten rygg, spiler i oljet tre mellom sorte gavler.', config: { modell: 'apen', ...UTSEENDE.apen, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'rygg', navn: 'Benk med rygg', beskrivelse: 'Spiler i sete og rygg.', config: { modell: 'rygg', ...UTSEENDE.rygg, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'arm', navn: 'Benk med armlener', beskrivelse: 'Gavlene går opp i slanke armlener.', config: { modell: 'arm', ...UTSEENDE.arm, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'langbenk', navn: 'Langbenk', beskrivelse: '240 cm med planker i én grå tone.', config: { modell: 'apen', sete: 'planker', lengde: 240, farge: 'morkegra', understell: 'morkegra' } },
  ],
  former: {
    key: 'modell',
    label: 'Modell',
    choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: KORTNAVN[id], note: `${m.pris} kr – ${m.note}`, ikon: `hb-${id}`, patch: { lengde: UTSEENDE[id].lengde } })),
  },
  dimensjoner: [
    { key: 'lengde', label: 'Lengde', min: 100, max: 260, step: 5, axis: 'x', markers: [120, 160, 180, 240], visibleWhen: (c) => !harRygg(c as HagebenkConfig) },
    { key: 'lengde', label: 'Lengde', min: 100, max: MAKS_RYGG, step: 5, axis: 'x', markers: [120, 150, 180], visibleWhen: (c) => harRygg(c as HagebenkConfig) },
    { key: 'hoyde', label: 'Setehøyde', min: 40, max: 50, step: 1, axis: 'y', handle: false, markers: [42, 45, 48] },
    { key: 'rygghoyde', label: 'Rygghøyde over setet', min: 34, max: 46, step: 1, axis: 'y', handle: false, visibleWhen: (c) => harRygg(c as HagebenkConfig) },
  ],
  alternativer: [
    {
      key: 'sete', label: 'Sete',
      choices: [
        { id: 'spiler', label: 'Spiler', note: '36 × 73 mm – seks smale spiler, lettest uttrykk.' },
        { id: 'planker', label: 'Planker', note: '48 × 98 mm – samme dimensjon i hele benken.' },
        { id: 'terrasse', label: 'Terrassebord', note: '28 × 120 mm – fint når du har bord til overs. Ryggen bygges i 48 × 98.' },
      ],
    },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Sete, rygg og armlener', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Understell', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [
    { key: 'sete', label: 'Sete' },
    { key: 'rygg', label: 'Rygg' },
    { key: 'bein', label: 'Gavler' },
    { key: 'arm', label: 'Armlener og topplanke' },
    { key: 'ramme', label: 'Seteramme' },
  ],
  beregn,
  kappliste: (c) => kappliste(c) as KapplisteDel[],
  monteringPlan,
  hefte,
  planPris,
  lagerlengder: () => LAGER,
  montering: (c) => stegTilTekst(monteringPlan(c)),
  raad: (c) => [
    'Kjøp styrkesortert C24 til gavler og seteramme. Lekter og terrassebord er ikke styrkesortert og brukes bare som sitteflate.',
    'Bruk varmforsinkede eller rustfrie skruer i trykkimpregnert virke.',
    ...(c.treslag === 'furu' ? ['Ubehandlet furu må beises eller oljes og bør stå under tak om vinteren.'] : []),
  ],
  buildMesh,
  bounds: (c) => {
    const s = new THREE.Box3().setFromObject(buildMesh(c)).getSize(new THREE.Vector3())
    return { x: s.x, y: s.y, z: s.z }
  },
}
