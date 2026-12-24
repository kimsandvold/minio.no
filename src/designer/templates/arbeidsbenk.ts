import * as THREE from 'three'
import type { Bom, BuildOptions, Hotspot, KapplisteDel, ProductTemplate } from '../types'
import type { BomLinePlan, HefteInfo, HefteTips, KapplisteDelPlan, Materialkategori, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { PRISER } from '../priser'
import { rundOppKapp } from '../geometri'
import { basis, lagMatFabrikk, plasser, stegTilTekst } from './smaa-felles'
import { niPris } from './fuglekasse'
import { erPlate, lagKappeplan, lagPlateplan, plateMaal, type KappeplanProfil } from '../plan-kapp'

/**
 * Arbeidsbenk – prosjektpakke i tre nivåer med grovt, stødig understell.
 * Viderekommen og profesjonell har benketopp av laminert 2×4 (48 × 98 på høykant):
 *
 *  1. Nybegynner – alt i 48 × 98, liggere skrudd utenpå og topp av dobbel
 *     kryssfiner. Bare rette kapp.
 *  2. Viderekommen (verkstedbenk) – doble 48 × 98-bein, boltet understell
 *     (gjengestang), forskrustikke og benkhakehull.
 *  3. Profesjonell (snekkerbenk) – doble 48 × 98-bein, for- og
 *     bakskrustikke, to rader benkhakehull og planke-støtte.
 *
 * Alt fås hos vanlige byggevare- og jernvarekjeder. Skrustikkene er kjøpte
 * mekanismer med bakker av tre.
 *
 * ÉN KILDE: `geo(c)` gir hver fysiske del som en akserett boks (cm), med
 * eventuelle hull. Den samme lista gir 3D, kappliste og materialliste.
 * Koordinater: x = lengde, y = opp, z = dybde med forkant mot +z.
 */

export interface ArbeidsbenkConfig {
  modell: string // 'enkel' | 'verksted' | 'snekker'
  lengde: number // cm, benketoppen
  dybde: number // cm, ønsket – blir et helt antall staver
  hoyde: number // cm, til overkant benketopp
  bruker: string // kroppshøyde (setter høyden)
  skrustikke: string // 'ingen' | 'for' | 'begge'
  side: string // 'venstre' | 'hoyre' – forskrustikkens ende
  benkhaker: boolean
  hylle: boolean
  stotte: boolean
  /** Tvingestativ på utsiden av beina i den ene enden (snekkerbenk). */
  tvingestativ: boolean
  /** Skuffeseksjon på hylla, halve lengden mellom beina. */
  skuffer: boolean
  treslag: string
  farge: string // understell
  toppfarge: string
  [key: string]: number | string | boolean
}

// ── Konstanter (cm) ──────────────────────────────────────────────────

/** 48 × 98 konstruksjonsvirke. */
const T = 4.8
const B = 9.8
/** 48 × 148. */
const B2 = 14.8
/** Høvlet bord 21 × 145 (hylle). */
const HB = 14.5
const HT = 2.1
/** Toppen: 48 × 98 på høykant. */
const TOPP = B
/** Kryssfiner 18 mm (nybegynnerens topp: to lag). */
const KF = 1.8
/** Benkhakehull Ø20 mm. */
const HULL_R = 1

const NIVA_NAVN: Record<number, string> = { 1: 'Nybegynner', 3: 'Viderekommen', 5: 'Profesjonell' }

const MODELLER: Record<string, { navn: string; nivaa: number; note: string }> = {
  enkel: { navn: 'Arbeidsbenk', nivaa: 1, note: 'Alt i 2×4 med topp av dobbel kryssfiner – bare rette kapp, skruer og lim.' },
  verksted: { navn: 'Verkstedbenk', nivaa: 3, note: 'Laminert topp av 2×4 på et skrudd og limt understell, én rad benkhakehull og hylle.' },
  snekker: { navn: 'Snekkerbenk', nivaa: 5, note: 'Kraftige bein, for- og bakskrustikke, benkhakehull og planke-støtte.' },
}

const UTSEENDE: Record<string, Partial<ArbeidsbenkConfig>> = {
  enkel: { lengde: 150, dybde: 60, skrustikke: 'for', benkhaker: false, hylle: true, stotte: false, tvingestativ: false, skuffer: false, treslag: 'gran', farge: 'ubehandlet', toppfarge: 'klar' },
  verksted: { lengde: 180, dybde: 62, skrustikke: 'ingen', benkhaker: true, hylle: true, stotte: false, tvingestativ: false, skuffer: false, treslag: 'gran', farge: 'morkegra', toppfarge: 'ubehandlet' },
  snekker: { lengde: 210, dybde: 62, skrustikke: 'begge', benkhaker: true, hylle: true, stotte: true, tvingestativ: true, skuffer: true, treslag: 'furu', farge: 'marine', toppfarge: 'ubehandlet' },
}

/** Benkhøyde etter kroppshøyde: omtrent håndleddet når armen henger rett ned. */
const BRUKER: Record<string, number> = { '160': 83, '170': 88, '180': 93, '190': 98, '200': 103 }

// ── Delen: én akserett boks ──────────────────────────────────────────

type Akse = 0 | 1 | 2
type V3 = [number, number, number]
const E: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

type Mat = 'topp' | 'ramme' | 'stoping' | 'stal' | 'lakk'

interface Del {
  navn: string
  part: string
  pid: string
  /** Profil i kapplista, f.eks. «48 × 98 mm». */
  profil: string
  /** [x0, y0, z0, x1, y1, z1] i cm. */
  b: [number, number, number, number, number, number]
  /** Aksen hullene går langs (ekstrusjonsretning). Utelatt = tynneste mål. */
  n?: Akse
  /** Hull: [a, b, r] i verdenskoordinater for de to andre aksene (i stigende akseorden). */
  hull?: Array<[number, number, number]>
  /** Sylinder langs lengste akse (skruer, føringer, rundstav). */
  rund?: boolean
  mat: Mat
  /** Kjøpt ferdig – ikke med i kapplista. */
  kjopt?: boolean
  kategori?: Materialkategori
  kvalitet?: string
  merknad?: string
  ut?: V3
}

const str = (d: Del): V3 => [d.b[3] - d.b[0], d.b[4] - d.b[1], d.b[5] - d.b[2]]
const lengsteAkse = (d: Del): Akse => { const s = str(d); return (s.indexOf(Math.max(...s)) as Akse) }
const lengdeAv = (d: Del) => Math.max(...str(d))
const kappCm = (cm: number) => Math.round(rundOppKapp(cm * 10) / 10)
const erTre = (d: Del) => d.mat === 'topp' || d.mat === 'ramme'

function delGeom(d: Del, tegning = false): THREE.BufferGeometry {
  const s = 0.01
  const [x0, y0, z0, x1, y1, z1] = d.b
  const lo: V3 = [x0, y0, z0]
  const st = str(d)
  if (d.rund) {
    const ax = lengsteAkse(d)
    const r = Math.min(...st.filter((_, i) => i !== ax)) / 2
    const g = new THREE.CylinderGeometry(r * s, r * s, st[ax] * s, 28)
    if (ax === 0) g.rotateZ(Math.PI / 2)
    if (ax === 2) g.rotateX(Math.PI / 2)
    g.translate(((x0 + x1) / 2) * s, ((y0 + y1) / 2) * s, ((z0 + z1) / 2) * s)
    return g
  }
  const n: Akse = d.n ?? (st.indexOf(Math.min(...st)) as Akse)
  const [ui, vi] = ([0, 1, 2] as Akse[]).filter((i) => i !== n)
  const du = st[ui]
  const dv = st[vi]
  const dt = st[n]
  const fas = tegning || !erTre(d) ? 0 : Math.min(0.3, dt / 4, du / 4, dv / 4)
  const shape = new THREE.Shape([
    new THREE.Vector2(0, 0), new THREE.Vector2(du * s, 0), new THREE.Vector2(du * s, dv * s), new THREE.Vector2(0, dv * s),
  ])
  for (const [a, b, r] of d.hull ?? []) {
    const p = new THREE.Path()
    p.absarc((a - lo[ui]) * s, (b - lo[vi]) * s, r * s, 0, Math.PI * 2, true)
    shape.holes.push(p)
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: (dt - 2 * fas) * s,
    bevelEnabled: fas > 0,
    bevelThickness: fas * s,
    bevelSize: fas * s,
    bevelOffset: -fas * s,
    bevelSegments: 1,
    curveSegments: 24,
  })
  if (fas > 0) g.translate(0, 0, fas * s)
  const g1 = g.index ? g.toNonIndexed() : g
  return plasser(g1, basis(E[ui], E[vi], E[n], [lo[0] * s, lo[1] * s, lo[2] * s]))
}

// ── Geometri ─────────────────────────────────────────────────────────

interface Geo {
  deler: Del[]
  /** Faktisk dybde på toppen (helt antall staver). */
  dybde: number
  staver: number
  hullAntall: number
  bolter: number
  /** Lengde per bolt (cm). */
  boltL: number
  meldinger: string[]
  /** Ankerpunkter (cm) for tilvalg-prikkene i 3D – også når tilvalget er av. */
  ankre: Array<{ id: string; p: V3 }>
}

const P98 = '48 × 98 mm'
const P148 = '48 × 148 mm'
const P48 = '48 × 48 mm'
const P145 = '21 × 145 mm'
const KV = 'C24 høvlet'

/** Viderekommen har verken skrustikke eller skuffeseksjon – det er forbeholdt profesjonell. */
function normaliser(c: ArbeidsbenkConfig): ArbeidsbenkConfig {
  return c.modell === 'verksted' && (c.skrustikke !== 'ingen' || c.skuffer) ? { ...c, skrustikke: 'ingen', skuffer: false } : c
}

function geo(c0: ArbeidsbenkConfig): Geo {
  const c = normaliser(c0)
  const modell = MODELLER[c.modell] ? c.modell : 'verksted'
  const enkel = modell === 'enkel'
  const snekker = modell === 'snekker'
  const meldinger: string[] = []
  const L = c.lengde
  const H = c.hoyde
  // Toppen: laminert 48 × 98 (helt antall staver) – nybegynner: dobbel kryssfiner.
  const nStav = enkel ? 0 : Math.max(8, Math.round(c.dybde / T))
  const Dt = enkel ? Math.round(c.dybde) : nStav * T
  const zF = Dt / 2
  const zB = -Dt / 2
  const yU = H - (enkel ? 2 * KF : TOPP)
  if (enkel && L > 244) meldinger.push('Benken er lengre enn en kryssfinerplate (244 cm) – skjøt skivene forskutt over en ligger.')
  const deler: Del[] = []

  const forVise = c.skrustikke !== 'ingen'
  const endeVise = !enkel && c.skrustikke === 'begge'
  const eF = c.side === 'hoyre' ? 1 : -1 // forskrustikkens ende
  const eE = -eF // bakskrustikkens ende

  // Bein: lag × profil.
  const legX = enkel ? B : 2 * T
  const legZ = enkel ? 2 * T : B
  // Utstikk i endene: skrustikkene trenger plass under toppen.
  const utstikk = (e: number) => (enkel ? 14 : (forVise && e === eF) || (endeVise && e === eE) ? 30 : 18)
  const xl = -L / 2 + utstikk(-1)
  const xr = L / 2 - utstikk(1)
  if (xr - xl < 60) meldinger.push('Benken er kort i forhold til utstikkene – vurder å gjøre den lengre.')

  // Beinene står i flukt med forkanten (enkel: bak liggerne som er skrudd utenpå).
  // Nybegynner: toppen stikker 4 cm ut over liggerne foran og bak.
  const ovZ = enkel ? 4 : 0
  const zLegF = enkel ? zF - ovZ - T : zF
  const zLegB = enkel ? zB + ovZ + T : zB
  const legPos: Array<{ id: string; x0: number; z0: number }> = [
    { id: 'vf', x0: xl, z0: zLegF - legZ },
    { id: 'vb', x0: xl, z0: zLegB },
    { id: 'hf', x0: xr - legX, z0: zLegF - legZ },
    { id: 'hb', x0: xr - legX, z0: zLegB },
  ]
  const legProfil = P98
  for (const p of legPos) {
    const lag = 2
    for (let k = 0; k < lag; k++) {
      const b: Del['b'] = enkel
        ? [p.x0, 0, p.z0 + k * T, p.x0 + legX, yU, p.z0 + (k + 1) * T]
        : [p.x0 + k * T, 0, p.z0, p.x0 + (k + 1) * T, yU, p.z0 + legZ]
      // Snekkerbenk: hull Ø20 i det ytre laget på beina foran – støttepinnen
      // holder enden av lange bord, planke-støtta midten.
      const ytre = p.id[0] === 'v' ? k === 0 : k === lag - 1
      const hull: Array<[number, number, number]> = []
      if (snekker && p.id[1] === 'f' && ytre) for (let y = 12 + B2 + 8; y < yU - B - 4; y += 9) hull.push([b[0] + T / 2, y, HULL_R])
      deler.push({
        navn: 'Bein', part: 'stolpe', pid: `bein-${p.id}-${k}`, profil: legProfil, b, mat: 'ramme', kvalitet: KV,
        n: hull.length ? 2 : undefined,
        hull: hull.length ? hull : undefined,
        merknad: snekker ? `${lag} lag limes og skrus til ett bein · beina foran får hull Ø20 mm for støttepinnen` : `${lag} lag limes og skrus til ett bein`,
        ut: [p.id[0] === 'v' ? -1 : 1, 0, p.id[1] === 'f' ? 1 : -1],
      })
    }
  }

  // Støttepinne i beinet ved forskrustikka (snekkerbenk).
  if (snekker && c.stotte) {
    const ben = deler.find((d) => d.pid === (eF < 0 ? 'bein-vf-0' : 'bein-hf-1'))
    const h = ben?.hull?.[2]
    if (h) deler.push({ navn: 'Støttepinne', part: 'ramme', pid: 'pinne-bein', profil: 'Ø20 mm', b: [h[0] - 1, h[1] - 1, zF - B - 1, h[0] + 1, h[1] + 1, zF + 8], rund: true, mat: 'topp', kjopt: true, ut: [0, 0, 1] })
  }

  let bolter = 0
  // Hylla ligger på / mellom de nedre liggerne.
  let hylleY = 0
  let hylleZ: [number, number] = [zB + ovZ, zF - ovZ]
  const hylleX: [number, number] = [xl + legX + 0.5, xr - legX - 0.5]

  if (enkel) {
    // Liggere skrudd utenpå beina: lange foran/bak, korte i endene.
    const nivaaer: Array<{ id: string; y0: number }> = [{ id: 'o', y0: yU - B }, { id: 'n', y0: 14 }]
    for (const { id, y0 } of nivaaer) {
      for (const [side, z0] of [['f', zF - ovZ - T], ['b', zB + ovZ]] as const) {
        deler.push({
          navn: 'Langligger', part: 'ramme', pid: `lang-${id}-${side}`, profil: P98, kvalitet: KV,
          b: [xl - T, y0, z0, xr + T, y0 + B, z0 + T], mat: 'ramme',
          merknad: 'Skrus utenpå beina med 4 skruer i hvert bein',
          ut: [0, 0, side === 'f' ? 1 : -1],
        })
      }
      for (const [side, x0] of [['v', xl - T], ['h', xr]] as const) {
        deler.push({
          navn: 'Tverrligger', part: 'ramme', pid: `tverr-${id}-${side}`, profil: P98, kvalitet: KV,
          b: [x0, y0, zB + ovZ + T, x0 + T, y0 + B, zF - ovZ - T], mat: 'ramme',
          merknad: 'Skrus utenpå beina, mellom langliggerne',
          ut: [side === 'v' ? -1 : 1, 0, 0],
        })
      }
    }
    hylleY = 14 + B
  } else {
    // Tverrliggere mellom beina i hver ende (oppe og nede), boltet.
    const tverrNede: [number, number] = [8, 8 + (snekker ? B2 : B)]
    for (const [side, xc] of [['v', xl + legX / 2], ['h', xr - legX / 2]] as const) {
      for (const [id, y0, y1, prof] of [['o', yU - B, yU, P98], ['n', tverrNede[0], tverrNede[1], snekker ? P148 : P98]] as const) {
        deler.push({
          navn: 'Tverrligger', part: 'ramme', pid: `tverr-${id}-${side}`, profil: prof, kvalitet: KV,
          b: [xc - T / 2, y0, zB + legZ, xc + T / 2, y1, zF - legZ], mat: 'ramme',
          merknad: snekker ? 'Boltes mellom beina med gjengestang M10' : 'Limes og skrus mellom beina med franske treskruer 10 × 140',
          ut: [side === 'v' ? -1 : 1, 0, 0],
        })
        bolter += 2
      }
    }
    // Lange liggere nede foran og bak – 48 × 148 på høykant, 15 mm inn fra forkant.
    const inn = 1.5
    const yL0 = 12
    for (const [side, z0] of [['f', zF - inn - T], ['b', zB + inn]] as const) {
      deler.push({
        navn: 'Langligger', part: 'ramme', pid: `lang-n-${side}`, profil: P148, kvalitet: KV,
        b: [xl + legX, yL0, z0, xr - legX, yL0 + B2, z0 + T], mat: 'ramme',
        merknad: snekker ? 'Boltes inn i beina med to gjengestenger i hver ende' : 'Limes og skrus inn i beina med to franske treskruer i hver ende',
        ut: [0, 0, side === 'f' ? 1 : -1],
      })
      bolter += 4
    }
    // Sarg bak under toppen – avstiver benken på langs.
    deler.push({
      navn: 'Sarg', part: 'ramme', pid: 'sarg-b', profil: P148, kvalitet: KV,
      b: [xl + legX, yU - B2, zB, xr - legX, yU, zB + T], mat: 'ramme',
      merknad: `${snekker ? 'Boltes mellom de bakre beina med to gjengestenger' : 'Limes og skrus mellom de bakre beina med to franske treskruer'} i hver ende · toppen skrus også fast i sargen`,
      ut: [0, 0, -1],
    })
    bolter += 4
    hylleY = yL0 + B2 - HT
    hylleZ = [zB + inn + T, zF - inn - T]
    if (c.hylle || c.skuffer) {
      for (const [side, z0] of [['f', zF - inn - 2 * T], ['b', zB + inn + T]] as const) {
        deler.push({
          navn: 'Hyllelist', part: 'ramme', pid: `hlist-${side}`, profil: P48, kvalitet: KV,
          b: [xl + legX, hylleY - T, z0, xr - legX, hylleY, z0 + T], mat: 'ramme',
          merknad: 'Kløyv en 48 × 98 på langs · limes og skrus på innsiden av langliggeren',
          ut: [0, -0.3, side === 'f' ? 1 : -1],
        })
      }
    }
  }

  // Hylle: bord på tvers, jevnt fordelt mellom beina (nybegynner: 48 × 98 flatt).
  if (c.hylle) {
    const bB = enkel ? B : HB
    const bT = enkel ? T : HT
    const spenn = hylleX[1] - hylleX[0]
    const n = Math.max(2, Math.floor((spenn + 2) / (bB + 2)))
    const glipe = (spenn - n * bB) / Math.max(1, n - 1)
    for (let i = 0; i < n; i++) {
      const x0 = hylleX[0] + i * (bB + glipe)
      deler.push({
        navn: 'Hyllebord', part: 'bunn', pid: `hylle-${i}`, profil: enkel ? P98 : P145, kvalitet: enkel ? KV : 'Høvlet',
        b: [x0, hylleY, hylleZ[0], x0 + bB, hylleY + bT, hylleZ[1]], mat: 'topp',
        merknad: enkel ? 'Legges flatt og skrus ned i de nedre langliggerne' : 'Ligger løst på hyllelistene',
        ut: [0, 0.4, 0],
      })
    }
  }

  // ── Benketoppen: laminert 48 × 98 på høykant ──
  const zHull = zF - 1.5 * T // midt i nest fremste stav
  const jawL = snekker ? 34 : 30
  // Rutenett av benkhakehull Ø20 mm: en rad i hver tredje stav fra forkanten,
  // hull hver 12. cm. Ingen hull over bein, liggere eller skrustikkefester.
  const sperret = (z: number): Array<[number, number]> => {
    const ut: Array<[number, number]> = []
    for (const [a, b] of enkel ? [[xl - T, xl + legX], [xr - legX, xr + T]] : [[xl, xl + legX], [xr - legX, xr]]) ut.push([a - 2, b + 2])
    if (forVise && enkel && z > zF - 19) ut.push([eF * (L / 2 - 14) - 10, eF * (L / 2 - 14) + 10])
    if (forVise && !enkel && z > zF - 30) ut.push(eF < 0 ? [-L / 2 - 1, -L / 2 + jawL + 2] : [L / 2 - jawL - 2, L / 2 + 1])
    if (endeVise && Math.abs(z - zHull) < 12) ut.push(eE > 0 ? [L / 2 - 30, L / 2 + 1] : [-L / 2 - 1, -L / 2 + 30])
    return ut
  }
  // Nybegynner: midtligger under kryssfineren når spennet er langt.
  const midtligger = enkel && xr - xl > 100
  if (midtligger) {
    deler.push({
      navn: 'Midtligger', part: 'ramme', pid: 'tverr-o-m', profil: P98, kvalitet: KV,
      b: [-T / 2, yU - B, zB + ovZ + T, T / 2, yU, zF - ovZ - T], mat: 'ramme',
      merknad: 'Skrus mellom de øvre langliggerne – bærer midt på toppen',
      ut: [0, -0.5, 0],
    })
  }
  // Hullrader (z) – i hver tredje stav, eller hver 12. cm i kryssfineren.
  const rader: number[] = []
  if (c.benkhaker) {
    if (enkel) {
      for (let z = zF - 3; z > zB + 2; z -= 12) {
        const overLigger = [zF - ovZ - T / 2, zB + ovZ + T / 2].some((zl) => Math.abs(z - zl) < T / 2 + 1.2)
        if (!overLigger) rader.push(z)
      }
    } else if (snekker) for (let k = nStav - 2; k >= 1; k -= 3) rader.push(zB + (k + 0.5) * T)
    else rader.push(zB + (nStav - 2 + 0.5) * T)
  }
  const hullRader = new Map<number, number[]>()
  for (const zc of rader) {
    const sp = sperret(zc)
    if (midtligger) sp.push([-T / 2 - 2, T / 2 + 2])
    const xs: number[] = []
    for (let x = -L / 2 + 8; x <= L / 2 - 6; x += 12) if (!sp.some(([a, b]) => x > a && x < b)) xs.push(x)
    hullRader.set(zc, xs)
  }
  const hullTopp = [...hullRader.values()].reduce((s, xs) => s + xs.length, 0)
  const alleHull: Array<[number, number, number]> = [...hullRader.entries()].flatMap(([zc, xs]) => xs.map((x) => [x, zc, HULL_R] as [number, number, number]))
  if (enkel) {
    for (const [k, y0] of [[0, yU], [1, yU + KF]] as const) {
      deler.push({
        navn: 'Toppskive', part: 'topp', pid: `topp-${k}`, profil: `18 × ${Math.round(Dt * 10)} mm`, kvalitet: 'Kryssfiner',
        b: [-L / 2, y0, zB, L / 2, y0 + KF, zF], n: 1, hull: alleHull.length ? alleHull : undefined, mat: 'topp',
        merknad: k === 0 ? 'Skrus til liggerne ovenfra' : 'Limes og skrus fra undersiden – ingen skruer i overflaten',
        ut: [0, 1 + k, 0],
      })
    }
  }
  for (let k = 0; k < nStav; k++) {
    const z0 = zB + k * T
    const zc = z0 + T / 2
    const hull: Array<[number, number, number]> = alleHull.filter((h) => Math.abs(h[1] - zc) < 0.01)
    deler.push({
      navn: 'Toppstav', part: 'topp', pid: `topp-${k}`, profil: P98, kvalitet: KV,
      b: [-L / 2, yU, z0, L / 2, H, z0 + T], n: 1, hull: hull.length ? hull : undefined, mat: 'topp',
      merknad: hull.length ? `Benkhakehull Ø${HULL_R * 20} mm bores etter liming` : 'Velg de retteste bordene · veksle årringene',
      ut: [0, 1, 0],
    })
  }

  // ── Skrustikker ──
  const stal = (navn: string, pid: string, b: Del['b'], rund = true, mat: Mat = 'stal'): Del =>
    ({ navn, part: 'skrustikke', pid, profil: rund ? `Ø${Math.round(Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 10)} mm` : 'stål', b, rund, mat, kjopt: true, kategori: 'beslag' })

  if (forVise && enkel) {
    // Påboltet benkeskrustikke på toppen i det fremre hjørnet.
    const xc = eF * (L / 2 - 14)
    const p = 'sk-for'
    deler.push(
      stal('Benkeskrustikke – fot', `${p}-fot`, [xc - 7, H, zF - 17, xc + 7, H + 2, zF - 3], false, 'lakk'),
      stal('Benkeskrustikke – kropp', `${p}-kropp`, [xc - 5.5, H + 2, zF - 15, xc + 5.5, H + 8, zF + 1], false, 'lakk'),
      stal('Benkeskrustikke – ambolt', `${p}-ambolt`, [xc - 4.5, H + 8, zF - 13, xc + 4.5, H + 10, zF - 4], false, 'lakk'),
      stal('Benkeskrustikke – fast bakk', `${p}-bakk1`, [xc - 6.5, H + 5, zF + 1, xc + 6.5, H + 11.5, zF + 3.2], false, 'lakk'),
      stal('Benkeskrustikke – sleide', `${p}-sleide`, [xc - 3.5, H + 3.5, zF + 3.2, xc + 3.5, H + 7.5, zF + 9], false, 'lakk'),
      stal('Benkeskrustikke – løs bakk', `${p}-bakk2`, [xc - 6.5, H + 5, zF + 9, xc + 6.5, H + 11.5, zF + 11.2], false, 'lakk'),
      stal('Skrustikkeskrue', `${p}-skrue`, [xc - 1, H + 4.8, zF + 11.2, xc + 1, H + 6.8, zF + 17]),
      stal('Skaft', `${p}-skaft`, [xc - 9, H + 5.2, zF + 16.2, xc + 9, H + 6.4, zF + 17.4]),
    )
  } else if (forVise) {
    const x0 = eF < 0 ? -L / 2 : L / 2 - jawL
    const xm = x0 + jawL / 2
    const z0 = zF + 1.2
    const yS = yU - 2.5
    const p = 'sk-for'
    deler.push(
      {
        navn: 'Skrustikkebakk', part: 'skrustikke', pid: `${p}-bakk`, profil: P148, kvalitet: KV,
        b: [x0, H - B2, z0, x0 + jawL, H, z0 + T], n: 1, mat: 'topp',
        hull: c.benkhaker ? [[xm, z0 + T / 2, HULL_R]] : undefined,
        merknad: 'Bakken skrus til skrustikkas løse bakk innenfra',
        ut: [0, 0, 1],
      },
      stal('Skrustikke – brakett', `${p}-brakett`, [xm - 10, yU - 1.2, zF - 28, xm + 10, yU, zF - 2], false, 'stoping'),
      stal('Skrustikke – føring', `${p}-foring1`, [xm - 8.2, yS - 1.1, zF - 27, xm - 6, yS + 1.1, z0]),
      stal('Skrustikke – føring', `${p}-foring2`, [xm + 6, yS - 1.1, zF - 27, xm + 8.2, yS + 1.1, z0]),
      stal('Skrustikkeskrue', `${p}-skrue`, [xm - 1.2, yS - 1.2, zF - 25, xm + 1.2, yS + 1.2, z0 + T + 3.5]),
      stal('Skrustikke – nav', `${p}-nav`, [xm - 2.4, yS - 2.4, z0 + T, xm + 2.4, yS + 2.4, z0 + T + 3], true, 'stoping'),
      stal('Skaft', `${p}-skaft`, [xm - 0.8, yS - 18, z0 + T + 1.5 - 0.8, xm + 0.8, yS + 4, z0 + T + 1.5 + 0.8]),
      stal('Skaftknott', `${p}-knott`, [xm - 1.6, yS - 21, z0 + T + 1.5 - 1.6, xm + 1.6, yS - 17, z0 + T + 1.5 + 1.6], true, 'lakk'),
    )
  }
  if (endeVise) {
    const zc = zHull
    const zj0 = zF - 36
    const x0 = eE > 0 ? L / 2 + 1.2 : -L / 2 - 1.2 - T
    const xUt = eE > 0 ? x0 + T : x0
    const yS = yU - 2.5
    const p = 'sk-ende'
    const xs = (a: number, b: number): [number, number] => (eE > 0 ? [a, b] : [-b, -a])
    const [fx0, fx1] = xs(L / 2 - 28, L / 2 + 1.2)
    const [sx0, sx1] = xs(L / 2 - 26, L / 2 + 1.2 + T + 3.5)
    const [nx0, nx1] = xs(L / 2 + 1.2 + T, L / 2 + 1.2 + T + 3)
    const [bx0, bx1] = xs(L / 2 - 28, L / 2 - 2)
    const xh = eE > 0 ? xUt + 3 + 1.5 : xUt - 3 - 1.5
    deler.push(
      {
        navn: 'Endebakk', part: 'skrustikke', pid: `${p}-bakk`, profil: P148, kvalitet: KV,
        b: [x0, H - B2, zj0, x0 + T, H, zF], n: 1, mat: 'topp',
        hull: c.benkhaker ? [[x0 + T / 2, zc, HULL_R]] : undefined,
        merknad: 'Benkhakehullet bores på linje med raden i toppen',
        ut: [eE, 0, 0],
      },
      stal('Skrustikke – brakett', `${p}-brakett`, [bx0, yU - 1.2, zc - 10, bx1, yU, zc + 10], false, 'stoping'),
      stal('Skrustikke – føring', `${p}-foring1`, [fx0, yS - 1.1, zc - 8.2, fx1, yS + 1.1, zc - 6]),
      stal('Skrustikke – føring', `${p}-foring2`, [fx0, yS - 1.1, zc + 6, fx1, yS + 1.1, zc + 8.2]),
      stal('Skrustikkeskrue', `${p}-skrue`, [sx0, yS - 1.2, zc - 1.2, sx1, yS + 1.2, zc + 1.2]),
      stal('Skrustikke – nav', `${p}-nav`, [nx0, yS - 2.4, zc - 2.4, nx1, yS + 2.4, zc + 2.4], true, 'stoping'),
      stal('Skaft', `${p}-skaft`, [xh - 0.8, yS - 18, zc - 0.8, xh + 0.8, yS + 4, zc + 0.8]),
      stal('Skaftknott', `${p}-knott`, [xh - 1.6, yS - 21, zc - 1.6, xh + 1.6, yS - 17, zc + 1.6], true, 'lakk'),
    )
  }

  // ── Skuffeseksjon: kryssfinerskap på hylla, halve lengden mellom beina ──
  if (!enkel && c.skuffer) {
    const K = KF
    const K2 = 1.2 // 12 mm kryssfiner i skuffene
    const xi0 = xl + legX
    const xi1 = xr - legX
    const midt = (xi0 + xi1) / 2
    const [cx0, cx1] = eF < 0 ? [xi0 + 0.5, midt] : [midt, xi1 - 0.5]
    const cy0 = c.hylle ? hylleY + HT : hylleY
    const cy1 = yU - 1
    // Trukket 10 cm inn fra forkanten – planker spent loddrett i forskrustikka går fri.
    const czF = zF - 10
    const zC = czF - K
    const cz0 = zB + 1.5 + T + 0.5
    const kf = (navn: string, pid: string, b: Del['b'], t = K, mat: Mat = 'ramme', merknad?: string): Del => {
      const st = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((a, c2) => a - c2)
      return { navn, part: 'skuffer', pid, profil: `${Math.round(t * 10)} × ${Math.round(st[1] * 10)} mm`, kvalitet: 'Kryssfiner', b, mat, merknad, ut: [0, 0, 1] }
    }
    deler.push(
      kf('Skapside', 'skap-side-0', [cx0, cy0, cz0, cx0 + K, cy1, zC]),
      kf('Skapside', 'skap-side-1', [cx1 - K, cy0, cz0, cx1, cy1, zC]),
      kf('Skapbunn', 'skap-bunn', [cx0 + K, cy0, cz0, cx1 - K, cy0 + K, zC]),
      kf('Skaptopp', 'skap-topp', [cx0 + K, cy1 - K, cz0, cx1 - K, cy1, zC]),
      kf('Skapbakside', 'skap-bak', [cx0 + K, cy0 + K, cz0, cx1 - K, cy1 - K, cz0 + K2], K2),
    )
    // Fire skuffer – den øverste grunnest (målebånd, blyanter, tape).
    const vekt = [0.75, 0.95, 1.15, 1.35]
    const hTot = cy1 - cy0
    let y = cy1
    vekt.forEach((w, i) => {
      const h = (hTot * w) / vekt.reduce((a, b) => a + b, 0)
      const y1 = y - 0.15
      const y0 = y - h + 0.15
      y -= h
      const bx0 = cx0 + K + 1.3
      const bx1 = cx1 - K - 1.3
      const by0 = Math.max(cy0 + K + 0.4, y0 + 0.6)
      const by1 = Math.min(cy1 - K - 0.4, y1 - 1.6)
      const bz0 = cz0 + K2 + 1
      deler.push(
        kf(`Skuffefront ${i + 1}`, `skuff-${i}-front`, [cx0 + 0.2, y0, zC, cx1 - 0.2, y1, czF], K, 'topp'),
        kf(`Skuffeside ${i + 1}`, `skuff-${i}-side0`, [bx0, by0, bz0, bx0 + K2, by1, zC], K2),
        kf(`Skuffeside ${i + 1}`, `skuff-${i}-side1`, [bx1 - K2, by0, bz0, bx1, by1, zC], K2),
        kf(`Skuffebak ${i + 1}`, `skuff-${i}-bak`, [bx0 + K2, by0 + K2, bz0, bx1 - K2, by1, bz0 + K2], K2),
        kf(`Skuffebunn ${i + 1}`, `skuff-${i}-bunn`, [bx0 + K2, by0, bz0 + K2, bx1 - K2, by0 + K2, zC], K2),
        { navn: 'Skuffehåndtak', part: 'skuffer', pid: `skuff-${i}-handtak`, profil: 'stål', b: [(cx0 + cx1) / 2 - 6, (y0 + y1) / 2 - 0.6, czF + 0.8, (cx0 + cx1) / 2 + 6, (y0 + y1) / 2 + 0.6, czF + 2], rund: true, mat: 'stoping', kjopt: true, ut: [0, 0, 1] },
      )
    })
  }

  // ── Tvingestativ (snekkerbenk): list på avstandsklosser utenpå beina i enden ──
  if (snekker && c.tvingestativ) {
    const xo = eE > 0 ? xr : xl // beinas ytterside
    const X = (a: number, b: number): [number, number] => (eE > 0 ? [xo + a, xo + b] : [xo - b, xo - a])
    const yT = yU - 12
    for (const [id, z0] of [['b', zB], ['f', zF - B]] as const) {
      const [x0, x1] = X(0, T)
      deler.push({ navn: 'Avstandskloss', part: 'ramme', pid: `tvinge-kloss-${id}`, profil: P98, kvalitet: KV, b: [x0, yT - B, z0, x1, yT, z0 + B], mat: 'ramme', merknad: 'Limes og skrus utenpå beinet – gir 48 mm åpning til tvingene', ut: [eE, 0, 0] })
    }
    const [lx0, lx1] = X(T, 2 * T)
    deler.push({ navn: 'Tvingelist', part: 'ramme', pid: 'tvinge-list', profil: P98, kvalitet: KV, b: [lx0, yT - B, zB, lx1, yT, zF], mat: 'ramme', merknad: 'Skrus til avstandsklossene · fas overkanten', ut: [eE, 0, 0] })
    // Noen tvinger som henger på stativet (vises bare i 3D).
    const n = 4
    for (let i = 0; i < n; i++) {
      const zc = zB + 9 + (i * (Dt - 18)) / (n - 1)
      const [gx0, gx1] = X(T / 2 - 0.25, T / 2 + 0.25)
      const [jx0, jx1] = X(T / 2 - 0.8, 2 * T + 3)
      const lengde = 30 + (i % 2) * 15
      const [hx0, hx1] = X(2 * T + 1.2, 2 * T + 3.2)
      const kont = (navn: string, pid: string, b: Del['b'], mat: Mat, rund = false): Del => ({ navn, part: 'kontekst', pid, profil: 'stål', b, mat, kjopt: true, rund })
      deler.push(
        kont('Tvinge – skinne', `tvinge-${i}-skinne`, [gx0, yT + 2.4 - lengde - 6, zc - 1.1, gx1, yT + 2.4, zc + 1.1], 'stal'),
        kont('Tvinge – fast bakk', `tvinge-${i}-bakk1`, [jx0, yT, zc - 0.9, jx1, yT + 2.4, zc + 0.9], 'lakk'),
        kont('Tvinge – løs bakk', `tvinge-${i}-bakk2`, [jx0, yT - lengde + 6, zc - 0.9, jx1, yT - lengde + 8.6, zc + 0.9], 'lakk'),
        kont('Tvinge – håndtak', `tvinge-${i}-handtak`, [hx0, yT - lengde - 4, zc - 1, hx1, yT - lengde + 6, zc + 1], 'stoping', true),
      )
    }
  }

  // ── Planke-støtte (snekkerbenk) ──
  if (snekker && c.stotte) {
    const xd = -eF * L * 0.12
    const z0 = zF - 1.5 - T
    const y0 = 12 + B2
    const hull: Array<[number, number, number]> = []
    let i = 0
    for (let y = y0 + 8; y < yU - 5; y += 8, i++) hull.push([xd + (i % 2 ? 3.6 : -3.6), y, HULL_R])
    deler.push({
      navn: 'Planke-støtte', part: 'ramme', pid: 'stotte', profil: P148, kvalitet: KV,
      b: [xd - B2 / 2, y0, z0, xd + B2 / 2, yU, z0 + T], n: 2, hull, mat: 'topp',
      merknad: 'Glir langs langliggeren · hull Ø20 mm for støttepinnen',
      ut: [0, 0, 1],
    })
    const h = hull[Math.min(hull.length - 1, 2)]
    if (h) deler.push({ navn: 'Støttepinne', part: 'ramme', pid: 'pinne', profil: 'Ø20 mm', b: [h[0] - 1, h[1] - 1, z0 - 1, h[0] + 1, h[1] + 1, zF + 6], rund: true, mat: 'topp', kjopt: true, ut: [0, 0, 1] })
  }

  // Tilvalg-prikker: der tilvalget sitter (eller ville sittet).
  const xi0 = xl + legX
  const xi1 = xr - legX
  const halv = (side: number) => (side < 0 ? (xi0 + (xi0 + xi1) / 2) / 2 : ((xi0 + xi1) / 2 + xi1) / 2)
  const ankre: Array<{ id: string; p: V3 }> = [
    { id: 'skrustikke', p: enkel ? [eF * (L / 2 - 14), H + 6, zF] : [eF * (L / 2 - 15), H - 7, zF + 6] },
    { id: 'benkhaker', p: [eE * L * 0.22, H + 0.5, zF - 12] },
    { id: 'hylle', p: [enkel ? 0 : halv(eE), hylleY + 3, 0] },
  ]
  if (!enkel) {
    ankre.push({ id: 'bakskrustikke', p: [eE * (L / 2 + 4), H - 7, zF - 18] })
    ankre.push({ id: 'skuffer', p: [halv(eF), (hylleY + yU) / 2, zF - 10] })
  }
  if (snekker) {
    ankre.push({ id: 'stotte', p: [-eF * L * 0.12, (12 + B2 + yU) / 2, zF - 1.5] })
    ankre.push({ id: 'tvingestativ', p: [(eE > 0 ? xr : xl) + eE * 8, yU - 22, 0] })
  }

  return {
    deler,
    ankre,
    dybde: Dt,
    staver: nStav,
    hullAntall: hullTopp + (c.benkhaker && forVise && !enkel ? 1 : 0) + (c.benkhaker && endeVise ? 1 : 0),
    bolter,
    boltL: legX + 12,
    meldinger,
  }
}

// ── 3D ──────────────────────────────────────────────────────────────

function buildMesh(c: ArbeidsbenkConfig, opts?: BuildOptions): THREE.Group {
  const g = geo(c)
  const group = new THREE.Group()
  const fabrikk = {
    topp: lagMatFabrikk(c.treslag, c.toppfarge, opts, 0.62),
    ramme: lagMatFabrikk(c.treslag, c.farge, opts, 0.7),
  }
  const metall: Record<string, THREE.Material> = {
    stal: new THREE.MeshStandardMaterial({ color: 0xb4b8bd, metalness: 0.9, roughness: 0.28 }),
    stoping: new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.55, roughness: 0.45 }),
    lakk: new THREE.MeshStandardMaterial({ color: 0x3e4a57, metalness: 0.35, roughness: 0.42 }),
  }
  for (const d of g.deler) {
    const mat = d.mat === 'topp' || d.mat === 'ramme' ? fabrikk[d.mat](d.pid) : metall[d.mat]
    const m = new THREE.Mesh(delGeom(d, opts?.tegning), mat)
    m.castShadow = true
    m.receiveShadow = true
    m.userData.part = d.part
    m.userData.pid = d.pid
    m.userData.info = { navn: d.navn, profil: d.profil, lengdeCm: kappCm(lengdeAv(d)) }
    m.userData.akse = [...E[lengsteAkse(d)]]
    if (d.ut) m.userData.explode = new THREE.Vector3(...d.ut).normalize().multiplyScalar(0.12)
    group.add(m)
    // Mørket nede i hullene, så benkhakehullene synes.
    if (d.hull && !opts?.tegning) {
      const st = str(d)
      const n: Akse = d.n ?? (st.indexOf(Math.min(...st)) as Akse)
      const [ui, vi] = ([0, 1, 2] as Akse[]).filter((i) => i !== n)
      for (const [a, b, r] of d.hull) {
        const p: V3 = [0, 0, 0]
        p[ui] = a
        p[vi] = b
        p[n] = n === 1 ? d.b[4] - 0.45 : (d.b[n] + d.b[n + 3]) / 2
        const skive = new THREE.Mesh(new THREE.CircleGeometry(r * 0.01 * 1.02, 24), new THREE.MeshBasicMaterial({ color: 0x1c1713, side: THREE.DoubleSide }))
        skive.position.set(p[0] * 0.01, p[1] * 0.01, p[2] * 0.01)
        skive.lookAt(skive.position.clone().add(new THREE.Vector3(...E[n])))
        skive.userData.part = 'kontekst'
        skive.userData.kontekst = true
        group.add(skive)
      }
    }
  }
  const bb = new THREE.Box3().setFromObject(group)
  // Ankre for tilvalg-prikkene (tomme objekter – påvirker ikke boksen over).
  if (!opts?.tegning) {
    for (const a of g.ankre) {
      const o = new THREE.Object3D()
      o.position.set(a.p[0] * 0.01, a.p[1] * 0.01, a.p[2] * 0.01)
      o.userData.hotspot = a.id
      group.add(o)
    }
  }
  group.position.y -= bb.min.y
  group.position.z -= (bb.min.z + bb.max.z) / 2
  group.position.x -= (bb.min.x + bb.max.x) / 2
  const ytre = new THREE.Group()
  ytre.add(group)
  return ytre
}

// ── Kappliste og materialliste ───────────────────────────────────────

function kappliste(c: ArbeidsbenkConfig): KapplisteDelPlan[] {
  const g = geo(c)
  const map = new Map<string, KapplisteDelPlan>()
  for (const d of g.deler) {
    if (d.kjopt || d.rund || !erTre(d)) continue
    const cm = kappCm(lengdeAv(d))
    const key = `${d.navn}|${d.profil}|${cm}`
    const ex = map.get(key)
    if (ex) { ex.antall += 1; continue }
    map.set(key, {
      navn: d.navn,
      profil: d.profil,
      lengdeCm: cm,
      lengdeMm: rundOppKapp(lengdeAv(d) * 10),
      antall: 1,
      kvalitet: d.kvalitet,
      merknad: d.merknad,
      kategori: d.part === 'topp' ? 'dekke' : 'konstruksjon',
    })
  }
  return [...map.values()]
}

function beregn(c0: ArbeidsbenkConfig): Bom {
  const c = normaliser(c0)
  const g = geo(c)
  const modell = MODELLER[c.modell] ? c.modell : 'verksted'
  const m = MODELLER[modell]
  const enkel = modell === 'enkel'
  const tre = g.deler.filter((d) => erTre(d) && !d.rund)
  const linjer: BomLinePlan[] = []
  // Samme kappeplan og plateoppdeling som i heftet – mengdene stemmer alltid.
  const kl = kappliste(c)
  const kapp = lagKappeplan(kl.filter((d) => !erPlate(d.kvalitet, d.navn)).map((d) => ({ profil: d.profil, pos: d.navn, lengdeMm: d.lengdeMm ?? d.lengdeCm * 10, antall: d.antall })), LAGER)
  const lengder = (k: KappeplanProfil) => {
    const per = new Map<number, number>()
    for (const gr of k.grupper) per.set(gr.lager, (per.get(gr.lager) ?? 0) + gr.antall)
    return [...per].sort((a, b) => b[0] - a[0]).map(([l, n]) => `${n} à ${(l / 1000).toFixed(1).replace('.', ',')} m`).join(' + ')
  }
  const VIRKE: Record<string, { navn: string; prisId: string; bruk: string }> = {
    '48×98': { navn: 'Konstruksjonsvirke 48 × 98 mm, høvlet', prisId: 'bjelke-48x98', bruk: enkel ? `Bein og liggere${c.hylle ? ', hylle' : ''}` : `Toppen (${g.staver} staver), bein og liggere` },
    '48×148': { navn: 'Konstruksjonsvirke 48 × 148 mm, høvlet', prisId: 'bjelke-48x148', bruk: modell === 'snekker' ? 'Nedre liggere, sarg, skrustikkebakker og planke-støtte' : 'Nedre liggere og sarg' },
    '48×48': { navn: 'Konstruksjonsvirke 48 × 48 mm, høvlet', prisId: 'stolpe-48x48', bruk: 'Hyllelister' },
    '21×145': { navn: 'Høvlet bord 21 × 145 mm', prisId: 'hovlet-21x145', bruk: 'Hylle' },
  }
  const orden = Object.keys(VIRKE)
  kapp.sort((a, b) => (orden.indexOf(a.profil) + 1 || 99) - (orden.indexOf(b.profil) + 1 || 99))
  for (const k of kapp) {
    const v = VIRKE[k.profil] ?? { navn: `Høvlet virke ${k.profil.replace('×', ' × ')} mm`, prisId: '', bruk: '' }
    linjer.push({ navn: v.navn, antall: k.antallPlanker, enhet: 'stk', kategori: 'konstruksjon', kvalitet: KV, prisId: v.prisId || undefined, kommentar: `${lengder(k)}${v.bruk ? ` · ${v.bruk}` : ''} · se kappeplanen` })
  }
  const plater = lagPlateplan(kl.filter((d) => erPlate(d.kvalitet, d.navn)).flatMap((d) => {
    const m = plateMaal(d.profil)
    return m ? [{ tykk: m.tykk, pos: d.navn, b: m.b, l: d.lengdeMm ?? d.lengdeCm * 10, antall: d.antall }] : []
  }))
  for (const p of plater) {
    linjer.push({
      navn: `Kryssfiner ${p.tykk} mm, 122 × 244 cm`, antall: p.plater.length, enhet: 'stk', kategori: 'konstruksjon', kvalitet: 'Bjørk eller furu',
      kommentar: enkel ? `To skiver à ${c.lengde} × ${g.dybde} cm limes til en 36 mm topp · se plateoppdelingen` : `${p.tykk >= 18 ? 'Skapet og skuffefrontene' : 'Skuffekasser, bunner og bakside'} · se plateoppdelingen`,
    })
  }
  if (!enkel && c.skuffer) {
    const nSkuffer = g.deler.filter((d) => d.navn.startsWith('Skuffefront')).length
    linjer.push({ navn: 'Skuffeskinner med kulelager, 450 mm (par)', antall: nSkuffer, enhet: 'par', kategori: 'beslag', kommentar: '12,7 mm byggebredde per side' })
    linjer.push({ navn: 'Skuffehåndtak, ca. 128 mm hullavstand', antall: nSkuffer, enhet: 'stk', kategori: 'beslag' })
    linjer.push({ navn: 'Treskruer 4 × 40 mm', antall: 50, enhet: 'stk', kategori: 'festemidler', kommentar: 'Skuffeseksjon og skuffer' })
  }

  const limL = Math.max(1, Math.ceil(((enkel ? c.lengde * g.dybde : (g.staver - 1) * c.lengde * TOPP) + 4 * 2 * c.hoyde * 15) / 10000 * 0.25))
  linjer.push({ navn: 'Trelim D3 (PVAc), 1 liter', antall: limL, enhet: 'stk', kategori: 'festemidler', kommentar: enkel ? 'Til toppen og beina' : 'Til toppen og beina – laminering tar mye lim' })
  if (enkel) {
    const liggere = g.deler.filter((d) => /ligger/i.test(d.navn)).length
    linjer.push({ navn: 'Treskruer 5 × 90 mm, forsenket', antall: Math.ceil((liggere * 8 + 4 * 6) / 25) * 25, enhet: 'stk', kategori: 'festemidler', kommentar: 'Liggere og bein' })
    linjer.push({ navn: 'Treskruer 4 × 30 mm, forsenket', antall: 50, enhet: 'stk', kategori: 'festemidler', kommentar: 'Skrus fra undersiden når kryssfinerskivene limes' })
  } else {
    linjer.push({ navn: 'Treskruer 5 × 90 mm, forsenket', antall: 50, enhet: 'stk', kategori: 'festemidler', kommentar: 'Beina limes og skrus' })
    if (modell === 'snekker') {
      const meter = Math.ceil((g.bolter * g.boltL) / 100)
      linjer.push({ navn: 'Gjengestang M10, galvanisert, 1 m', antall: meter, enhet: 'stk', kategori: 'festemidler', kommentar: `Kappes til ${g.bolter} bolter à ${Math.round(g.boltL)} cm` })
      linjer.push({ navn: 'Mutter M10 og stor skive, galvanisert', antall: g.bolter * 2, enhet: 'stk', kategori: 'festemidler', kommentar: 'Én mutter i mutterlomma i liggeren, én utvendig' })
    } else {
      linjer.push({ navn: 'Franske treskruer 10 × 140 mm med skive', antall: g.bolter, enhet: 'stk', kategori: 'festemidler', kommentar: 'Liggerne og sargen skrus inn i beina – sammen med lim' })
    }
  }
  if (!enkel) linjer.push({ navn: 'Franske treskruer 8 × 160 mm med skive', antall: 8, enhet: 'stk', kategori: 'festemidler', kommentar: enkel ? 'Toppen festes gjennom de øvre tverrliggerne' : 'Toppen festes gjennom tverrliggerne og sargen' })
  if (enkel) linjer.push({ navn: 'Treskruer 5 × 60 mm, forsenket', antall: 25, enhet: 'stk', kategori: 'festemidler', kommentar: 'Den nederste kryssfinerskiva skrus til liggerne' })
  if (c.hylle && !enkel) linjer.push({ navn: 'Treskruer 4 × 50 mm', antall: 25, enhet: 'stk', kategori: 'festemidler', kommentar: 'Hylle' })
  if (c.skrustikke !== 'ingen') {
    if (enkel) linjer.push({ navn: 'Benkeskrustikke 100–125 mm (for montering på benk)', antall: 1, enhet: 'stk', kategori: 'beslag', kommentar: 'Boltes gjennom toppen med 3–4 bolter M10' })
    else {
      const n = c.skrustikke === 'begge' ? 2 : 1
      linjer.push({ navn: 'Snekkerskrustikke for innfelling (ca. 180 mm bakker)', antall: n, enhet: 'stk', kategori: 'beslag', kommentar: n === 2 ? 'Én foran og én i enden – bakkene lages av tre' : 'Bakken lages av tre' })
      linjer.push({ navn: 'Franske treskruer 10 × 80 mm', antall: 4 * n, enhet: 'stk', kategori: 'festemidler', kommentar: 'Skrustikke under toppen' })
    }
  }
  if (c.benkhaker) linjer.push({ navn: 'Rundstav bøk Ø20 mm, ca. 1 m', antall: 1, enhet: 'stk', kategori: 'utstyr', kommentar: `Benkhaker: kappes i biter à 12 cm · ${g.hullAntall} hull Ø20 mm` })
  if (modell === 'snekker' && c.stotte && !c.benkhaker) linjer.push({ navn: 'Rundstav bøk Ø20 mm, ca. 1 m', antall: 1, enhet: 'stk', kategori: 'utstyr', kommentar: 'Støttepinne til planke-støtta' })
  linjer.push({ navn: 'Hardvoksolje eller hvitolje til benketoppen', antall: 1, enhet: 'stk', kategori: 'overflate' })
  if (c.farge !== 'ubehandlet' && c.farge !== 'klar') linjer.push({ navn: 'Maling til understellet (innendørs, slitesterk)', antall: 1, enhet: 'stk', kategori: 'overflate', kommentar: 'Ca. 0,75 liter' })

  const estimatKr = niPris(
    kapp.reduce((sum, k) => sum + k.kjoptLm * (PRISER[VIRKE[k.profil]?.prisId ?? '']?.pris ?? 40), 0) + plater.reduce((sum, p) => sum + p.plater.length * (p.tykk >= 18 ? 900 : 650), 0) + 250 + (c.skrustikke === 'ingen' ? 0 : enkel ? 400 : c.skrustikke === 'begge' ? 1400 : 700),
  )
  // Vekt: furu/gran ca. 0,47 g/cm³.
  const kg = Math.round(tre.reduce((s, d) => { const [a, b, cc] = str(d); return s + a * b * cc }, 0) * 0.00047)
  return {
    linjer,
    estimatKr,
    sammendrag: `${m.navn} · nivå ${m.nivaa} ${NIVA_NAVN[m.nivaa].toLowerCase()} · ${c.lengde} × ${String(Math.round(g.dybde * 10) / 10).replace('.', ',')} × ${c.hoyde} cm · ca. ${kg} kg`,
    maal: `${c.lengde} × ${String(Math.round(g.dybde * 10) / 10).replace('.', ',')} cm`,
    arbeidstimer: [0, 8, 0, 14, 0, 32][m.nivaa] ?? 14,
  }
}

// ── Montering ────────────────────────────────────────────────────────

const PPE = 'Bruk vernebriller og hørselvern ved saging, og støvmaske ved sliping.'

function monteringPlan(c0: ArbeidsbenkConfig): MonteringSteg[] {
  const c = normaliser(c0)
  const g = geo(c)
  const modell = MODELLER[c.modell] ? c.modell : 'verksted'
  const enkel = modell === 'enkel'
  const snekker = modell === 'snekker'
  const lag = 2
  const steg: MonteringSteg[] = [
    {
      tittel: 'Kapp alle delene',
      tekst: `${enkel ? 'Plukk ut de retteste bordene til beina.' : `Plukk ut de ${g.staver} retteste bordene til toppen.`} Kapp alle delene etter kapplista og merk dem med bokstav. Delene som er like lange, kappes med et stoppkloss på sagbordet, så de blir helt like.${snekker ? ' Rett opp kantene på toppstavene med høvel eller på bordsag, så limfugene blir tette.' : ''}`,
      verktoy: ['Kappsag eller sirkelsag med føring', 'Tommestokk', 'Vinkelhake', 'Blyant', 'Tvinger'],
      tidTimer: enkel ? 1.5 : 2.5,
      advarsel: PPE,
    },
    {
      tittel: 'Lim sammen beina',
      tekst: `Hvert bein er ${lag} lag 48 × 98. Smør lim på den ene flaten, legg lagene kant i kant og skru dem sammen fra innsiden. La limet herde før du går videre.`,
      deler: ['bein-*'],
      trinn: 'reisverk',
      verktoy: ['Lim', 'Tvinger', 'Drill', 'Bits'],
      festemidler: [{ navn: 'Skrue 5 × 90', antall: 4 * lag * 3 }],
      tidTimer: 1,
    },
  ]
  if (enkel) {
    steg.push(
      { tittel: 'Endene', tekst: 'Skru tverrliggerne utenpå beina i hver ende, en oppe og en nede. Kontroller med vinkelhake at beina står i vinkel.', deler: ['tverr-*'], trinn: 'reisverk', verktoy: ['Drill', 'Vinkelhake', 'Lim'], festemidler: [{ navn: 'Skrue 5 × 90', antall: 16 }], tidTimer: 0.8 },
      { tittel: 'Reis understellet', tekst: 'Skru langliggerne utenpå beina foran og bak, med fire skruer i hvert bein. Mål diagonalene – er de like lange, står understellet i vinkel.', deler: ['lang-*'], trinn: 'reisverk', verktoy: ['Drill', 'Tommestokk', 'Tvinger'], festemidler: [{ navn: 'Skrue 5 × 90', antall: 32 }], tidTimer: 1, advarsel: 'Få hjelp til å holde – understellet er tungt og ustabilt før liggerne sitter.' },
    )
  } else if (!snekker) {
    steg.push(
      { tittel: 'Gavlene', tekst: 'Sett tverrliggerne mellom beina i hver ende. Bor Ø11 mm gjennom beinet og forbor Ø7 mm inn i enden av liggeren. Smør lim på endeveden og skru liggeren fast med fransk treskrue og skive. Kontroller med vinkelhake.', deler: ['tverr-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø11 mm', 'Bor Ø7 mm', 'Fastnøkkel 17 mm', 'Vinkelhake', 'Lim'], festemidler: [{ navn: 'Fransk treskrue 10 × 140', antall: 8 }], tidTimer: 1.2 },
      { tittel: 'Reis understellet', tekst: 'Lim og skru langliggerne nede og sargen bak under toppen mellom gavlene på samme måte, med to skruer i hver ende. Sargen gjør benken stiv på langs. Mål diagonalene – er de like lange, står understellet i vinkel.', deler: ['lang-*', 'sarg-*'], trinn: 'reisverk', verktoy: ['Drill', 'Fastnøkkel 17 mm', 'Tommestokk', 'Lim'], festemidler: [{ navn: 'Fransk treskrue 10 × 140', antall: 12 }], tidTimer: 1.2, advarsel: 'Få hjelp til å holde – understellet er tungt før liggerne sitter.' },
    )
  } else {
    steg.push(
      { tittel: 'Gavlene', tekst: 'Bor Ø11 mm gjennom beina og inn i enden på tverrliggerne. Bor en mutterlomme (Ø25 mm) fra innsiden av liggeren der stanga kommer ut. Kapp gjengestanga, skru på mutrene og stram. Leddet kan tas fra hverandre igjen.', deler: ['tverr-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø11 mm', 'Forstnerbor Ø25 mm', 'Fastnøkkel 17 mm', 'Vinkelhake'], festemidler: [{ navn: 'Gjengestang M10', antall: 8 }], tidTimer: 2 },
      { tittel: 'Reis understellet', tekst: 'Bolt langliggerne nede og sargen bak under toppen mellom gavlene på samme måte, med to stenger i hver ende. Sargen gjør benken stiv på langs. Mål diagonalene – er de like lange, står understellet i vinkel.', deler: ['lang-*', 'sarg-*'], trinn: 'reisverk', verktoy: ['Drill', 'Fastnøkkel 17 mm', 'Tommestokk'], festemidler: [{ navn: 'Gjengestang M10', antall: 12 }], tidTimer: 2, advarsel: 'Få hjelp til å holde – understellet er tungt før liggerne sitter.' },
    )
  }
  if (enkel) {
    steg.push(
      { tittel: 'Midtligger', tekst: 'Skru midtliggeren mellom de øvre langliggerne, midt på benken. Den bærer toppen der det er lengst mellom beina.', deler: ['tverr-o-m'], trinn: 'reisverk', verktoy: ['Drill', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 5 × 90', antall: 4 }], tidTimer: 0.3 },
      { tittel: 'Nederste skive', tekst: 'Kapp de to kryssfinerskivene. Legg den ene på understellet med 4 cm utstikk foran og bak, og skru den fast til liggerne ovenfra med forsenkede skruer.', deler: ['topp-0'], verktoy: ['Sirkelsag med føring', 'Drill', 'Forsenkerbor'], festemidler: [{ navn: 'Skrue 5 × 60', antall: 16 }], tidTimer: 1 },
      { tittel: 'Øverste skive', tekst: 'Smør lim over hele den nederste skiva med en tannspatel. Legg den øverste skiva oppå med kantene i flukt og skru den fast fra undersiden – da får toppen ingen skruer i overflaten. Puss kantene og rund hjørnene litt.', deler: ['topp-1'], verktoy: ['Lim', 'Tannspatel', 'Drill', 'Tvinger', 'Slipekloss'], festemidler: [{ navn: 'Skrue 4 × 30', antall: 40 }], tidTimer: 1, advarsel: PPE },
    )
  } else {
    steg.push(
      {
        tittel: 'Lim benketoppen',
        tekst: `Lim stavene sammen på høykant i omganger på 3–4 stykker, med tvinger hver 25. cm og annenhver tvinge fra undersiden. Snu annenhver stav så årringene veksler. Når delene har herdet, limes de sammen til én topp på ${String(Math.round(g.dybde * 10) / 10).replace('.', ',')} cm.`,
        deler: ['topp-*'],
        verktoy: ['Lim', 'Limrull eller pensel', 'Minst 6 skrutvinger', 'Klut'],
        tidTimer: snekker ? 6 : 4,
        advarsel: 'Ikke skru i toppen der du skal høvle eller bore benkhakehull.',
      },
      {
        tittel: 'Plan toppen',
        tekst: 'Skrap av limrester før de herder helt. Høvle eller slip toppen plan på tvers og på skrå, og kontroller med en rettholt. Kapp endene rette med sirkelsag fra begge sider.',
        verktoy: snekker ? ['Skrubbhøvel', 'Langhøvel', 'Rettholt'] : ['Båndsliper eller eksentersliper', 'Rettholt', 'Sirkelsag'],
        tidTimer: snekker ? 5 : 2.5,
        advarsel: PPE,
      },
      {
        tittel: 'Fest toppen',
        tekst: 'Legg toppen på understellet med forkanten i flukt med beina. Skru den fast med franske treskruer gjennom de øvre tverrliggerne og sargen – bor avlange hull i liggerne, så toppen kan arbeide med fukten.',
        verktoy: ['Drill', 'Bor Ø10 mm', 'Fastnøkkel 13 mm'],
        festemidler: [{ navn: 'Fransk treskrue 8 × 160', antall: 8 }],
        tidTimer: 0.5,
      },
    )
  }
  if (c.benkhaker) {
    steg.push({
      tittel: 'Bor benkhakehull',
      tekst: `Merk opp raden med ${g.hullAntall} hull og bor Ø20 mm helt loddrett – bruk en boreføring eller en kloss med et loddrett hull. Kapp benkhaker av rundstaven og fas toppen.`,
      fokus: ['topp-*', 'sk-*-bakk'],
      verktoy: ['Drill', 'Forstnerbor eller kunstbor Ø20 mm', 'Boreføring', 'Vinkelhake'],
      tidTimer: 1,
    })
  }
  if (c.skrustikke !== 'ingen') {
    if (enkel) {
      steg.push({ tittel: 'Skrustikka', tekst: 'Sett benkeskrustikka i hjørnet foran, med den faste bakken litt utenfor forkanten. Bor gjennom toppen og bolt den fast med skiver under.', deler: ['sk-for-*'], verktoy: ['Drill', 'Bor Ø11 mm', 'Fastnøkkel 17 mm'], tidTimer: 0.5 })
    } else {
      steg.push({ tittel: 'Forskrustikka', tekst: 'Fell inn den bakre bakken i forkanten av toppen, så bakkene står ca. 10 mm under benkeflaten. Skru skrustikka under toppen og skru trebakken til den løse bakken innenfra.', deler: ['sk-for-*'], verktoy: ['Drill', 'Stemjern', 'Fastnøkkel 17 mm'], festemidler: [{ navn: 'Fransk treskrue 10 × 80', antall: 4 }], tidTimer: 1.5 })
      if (c.skrustikke === 'begge') steg.push({ tittel: 'Bakskrustikka', tekst: 'Monter den andre skrustikka i enden på samme måte. Endebakken får et benkhakehull på linje med raden i toppen, så du kan spenne fast lange bord mellom to benkhaker.', deler: ['sk-ende-*'], verktoy: ['Drill', 'Stemjern', 'Fastnøkkel 17 mm'], festemidler: [{ navn: 'Fransk treskrue 10 × 80', antall: 4 }], tidTimer: 1.5 })
    }
  }
  if (c.hylle) {
    steg.push({ tittel: 'Hylle', tekst: enkel ? 'Legg hyllebordene på tvers over de nedre langliggerne med lik avstand, og skru dem fast.' : 'Lim og skru hyllelistene på innsiden av de nedre langliggerne. Legg hyllebordene på tvers med lik avstand.', deler: ['hlist-*', 'hylle-*'], verktoy: ['Drill', 'Bits'], festemidler: [{ navn: enkel ? 'Skrue 5 × 90' : 'Skrue 4 × 50', antall: 20 }], tidTimer: 0.8 })
  }
  if (!enkel && c.skuffer) {
    steg.push(
      { tittel: 'Skuffeseksjonen', tekst: 'Lim og skru sidene, bunnen og toppen sammen, og skru baksiden på – den holder skapet i vinkel. Sett skapet på hylla mellom beina og skru det fast nedenfra.', deler: ['skap-*'], verktoy: ['Drill', 'Bits', 'Lim', 'Vinkelhake', 'Tvinger'], festemidler: [{ navn: 'Skrue 4 × 40', antall: 24 }], tidTimer: 1.5 },
      ...[0, 1, 2, 3].map((i): MonteringSteg => ({
        tittel: i === 0 ? 'Skuffe 1 – den grunne øverst' : `Skuffe ${i + 1}`,
        tekst: i === 0
          ? 'Lim og skru kassa sammen: sidene utenpå bakstykket, bunnen innenfor sidene. Skru skuffeskinnene i skapet og på kassa, og sett skuffa inn. Skru fronten fast innenfra med 3 mm luft til toppen av skapet. Den grunne skuffa er til målebånd, blyanter og tape.'
          : `Bygg skuffe ${i + 1} på samme måte og sett den inn under skuffe ${i}. Hold 3 mm luft mellom frontene – legg avstandsklosser mellom dem mens du skrur.`,
        deler: [`skuff-${i}-*`],
        verktoy: i === 0 ? ['Drill', 'Bits', 'Lim', 'Vinkelhake', 'Avstandsklosser 3 mm'] : ['Drill', 'Bits', 'Lim', 'Avstandsklosser 3 mm'],
        festemidler: [{ navn: 'Skrue 4 × 40', antall: 6 }],
        tidTimer: 0.75,
      })),
    )
  }
  if (snekker && c.tvingestativ) {
    steg.push({ tittel: 'Tvingestativ', tekst: 'Lim og skru avstandsklossene utenpå beina i enden, og skru tvingelista på klossene. Fas overkanten av lista. Tvingene henges med skinna ned i åpningen og den faste bakken over lista.', deler: ['tvinge-kloss-*', 'tvinge-list'], verktoy: ['Drill', 'Bits', 'Lim', 'Høvel eller slipekloss'], festemidler: [{ navn: 'Skrue 5 × 90', antall: 8 }], tidTimer: 0.6 })
  }
  if (snekker && c.stotte) {
    steg.push({ tittel: 'Planke-støtte', tekst: 'Bor hullene i planke-støtta og i beina foran (Ø20 mm, gjennom det ytre laget). Planke-støtta står på den fremre langliggeren og glir langs benken. Med støttepinnen i beinet og i planke-støtta holder du lange bord og dører vannrett når de er spent fast i forskrustikka.', deler: ['stotte', 'pinne*'], verktoy: ['Drill', 'Forstnerbor Ø20 mm'], tidTimer: 1 })
  }
  steg.push(
    {
      tittel: 'Overflate',
      tekst: c.farge !== 'ubehandlet' && c.farge !== 'klar'
        ? 'Mal understellet. Toppen og bakkene oljes med hardvoksolje i to strøk – da er de lette å holde rene, og lim og maling tørkes lett av.'
        : 'Olje toppen og bakkene med hardvoksolje i to strøk – da er de lette å holde rene, og lim og maling tørkes lett av.',
      verktoy: ['Pensel', 'Klut', 'Sandpapir korn 120'],
      tidTimer: 1,
    },
    { tittel: 'Ferdig', tekst: 'Still benken på plass og etterstram alle bolter og skruer. Står den ustøtt, legger du en kile under det korte beinet.', ferdig: true, tidTimer: 0.2 },
  )
  return steg
}

/** Kort, konkret omslagstekst ut fra valgene. */
function ingress(c0: ArbeidsbenkConfig): string {
  const c = normaliser(c0)
  const enkel = c.modell === 'enkel'
  const d: string[] = [enkel ? 'Understell i 2×4 med topp av dobbel kryssfiner' : 'Laminert topp av 2×4 på boltet understell']
  if (c.skrustikke === 'begge' && !enkel) d.push('for- og bakskrustikke')
  else if (c.skrustikke !== 'ingen') d.push(enkel ? 'benkeskrustikke' : 'forskrustikke')
  if (c.benkhaker) d.push('benkhakehull Ø20')
  if (c.stotte && c.modell === 'snekker') d.push('planke-støtte')
  if (c.skuffer && !enkel) d.push('skuffeseksjon')
  if (c.tvingestativ && c.modell === 'snekker') d.push('tvingestativ')
  if (c.hylle && !(c.skuffer && !enkel)) d.push('hylle')
  const siste = d.pop()
  return `${d.join(', ')}${d.length ? ' og ' : ''}${siste}.`
}

function hefte(c0: ArbeidsbenkConfig): HefteInfo {
  const c = normaliser(c0)
  const modell = MODELLER[c.modell] ? c.modell : 'verksted'
  const m = MODELLER[modell]
  const tips: HefteTips[] = [
    { ok: true, tittel: 'Velg rette bord', tekst: `Plukk de retteste bordene uten vridning og store kvister${modell === 'enkel' ? '' : ' til toppen'}. Sikt langs kanten før du kjøper.` },
    modell === 'enkel'
      ? { ok: true, tittel: 'Dobbel kryssfiner', tekst: 'To lag 18 mm limt sammen gir en stiv og plan topp. Er den øverste skiva slitt en dag, skrur du den av og bytter den.' }
      : { ok: true, tittel: 'Veksle årringene', tekst: 'Snu annenhver stav i toppen, så den holder seg plan når fukten endrer seg.' },
    { ok: false, tittel: 'Ingen skruer i overflaten', tekst: modell === 'enkel' ? 'Skru den øverste skiva fast fra undersiden, så sag og høvel aldri treffer en skrue.' : 'Skruer der du skal høvle eller bore, ødelegger stålet. Lim holder toppen sammen.' },
    { ok: true, tittel: 'Mål diagonalene', tekst: 'Like lange diagonaler betyr at understellet står i vinkel.' },
    modell === 'enkel'
      ? { ok: true, tittel: 'Forbor nær enden', tekst: 'Forbor med 4 mm bor når du skrur nær enden av et bord, så det ikke sprekker.' }
      : modell === 'verksted'
        ? { ok: true, tittel: 'Forbor de franske skruene', tekst: 'Bor Ø7 mm i liggeren og Ø11 mm gjennom beinet. Uten forboring sprekker enden av liggeren.' }
        : { ok: false, tittel: 'Ikke lim understellet', tekst: 'Boltene gjør at benken kan tas fra hverandre og flyttes. Stram dem igjen etter en måned.' },
    { ok: true, tittel: 'Rett høyde', tekst: 'Benken bør nå omtrent til håndleddet når armen henger rett ned.' },
  ]
  return {
    nivaa: m.nivaa,
    nivaaNavn: NIVA_NAVN[m.nivaa],
    undertittel: `${m.navn} · ${c.lengde} × ${Math.round(geo(c).dybde)} cm`,
    ingress: ingress(c),
    pakkeEtikett: 'Nivå',
    pakke: NIVA_NAVN[m.nivaa],
    tips,
    stell: [
      'Olje toppen igjen når den blir tørr og grå.',
      'Stram bolter og skruer etter den første måneden, og deretter en gang i året.',
      'Høvle eller slip toppen plan igjen etter noen år med bruk.',
      'Smør skrustikkeskruen med litt voks eller fett.',
    ],
  }
}

/** Lagerlengder: 2,4–4,8 m – det lengste som fås med hjem på taket av en bil. */
const LAGER = [2400, 2700, 3000, 3300, 3600, 3900, 4200, 4500, 4800]

/** Byggeplan per nivå (speiles i api/_lib/pricing.ts). */
const PLANPRIS: Record<string, number> = { enkel: 249, verksted: 349, snekker: 449 }
const planPris = (c: ArbeidsbenkConfig) => PLANPRIS[c.modell] ?? 349

// ── Template ─────────────────────────────────────────────────────────

const REKKEFOLGE = ['enkel', 'verksted', 'snekker']

export const arbeidsbenk: ProductTemplate<ArbeidsbenkConfig> & { monteringPlan: (c: ArbeidsbenkConfig) => MonteringSteg[]; hefte: (c: ArbeidsbenkConfig) => HefteInfo; lagerlengder: (c: ArbeidsbenkConfig) => number[] } = {
  id: 'arbeidsbenk',
  navn: 'Arbeidsbenk',
  ikon: 'faHammer',
  beskrivelse: 'Tegn arbeidsbenken i 3D – fra en enkel benk i 2×4 og kryssfiner for nybegynnere til en tung snekkerbenk med to skrustikker og topp av laminert 2×4. Alt fås hos vanlige byggevarehus.',
  seoBeskrivelse: 'Tegn arbeidsbenk i 3D – tre nivåer fra enkel benk i 2×4 til snekkerbenk med skrustikker og skuffer. Monteringshefte fra 249 kr.',
  bilde: '/images/products/arbeidsbenk-3d.webp',
  tilgjengelig: true,
  fraPris: 249,
  seoNokkelord: 'arbeidsbenk tegning, bygge arbeidsbenk, snekkerbenk, høvelbenk, arbeidsbenk 2x4, arbeidsbenk mål, arbeidsbenk med skrustikke, benkhaker, verkstedbenk, byggeplan arbeidsbenk',
  seoProdukt: {
    navn: 'Monteringshefte for arbeidsbenk (PDF)',
    beskrivelse: 'Monteringshefte for arbeidsbenken du har tegnet: materialliste med antall lengder å kjøpe, kappliste, målsatte tegninger og illustrerte monteringssteg. Tre nivåer – fra enkel benk i 2×4 og kryssfiner til snekkerbenk med laminert topp, to skrustikker, benkhakehull og skuffer.',
    tilbud: [
      { navn: 'Nybegynner', pris: 249 },
      { navn: 'Viderekommen', pris: 349 },
      { navn: 'Profesjonell', pris: 449 },
    ],
  },
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: {
    modell: 'verksted',
    lengde: 180,
    dybde: 62,
    hoyde: 93,
    bruker: '180',
    skrustikke: 'for',
    side: 'venstre',
    benkhaker: true,
    hylle: true,
    stotte: false,
    tvingestativ: false,
    skuffer: false,
    treslag: 'gran',
    farge: 'morkegra',
    toppfarge: 'ubehandlet',
  },
  presets: REKKEFOLGE.map((id) => ({
    id,
    navn: `${MODELLER[id].navn} – ${NIVA_NAVN[MODELLER[id].nivaa].toLowerCase()}`,
    beskrivelse: MODELLER[id].note,
    config: { modell: id, ...UTSEENDE[id] },
  })),
  former: {
    key: 'modell',
    label: 'Nivå',
    choices: REKKEFOLGE.map((id) => ({
      id,
      label: `${NIVA_NAVN[MODELLER[id].nivaa]}`,
      note: `${MODELLER[id].navn} · ${PLANPRIS[id]} kr – ${MODELLER[id].note}`,
      ikon: `ab-${id}`,
      patch: UTSEENDE[id],
    })),
  },
  dimensjoner: [
    { key: 'lengde', label: 'Lengde', min: 120, max: 250, step: 5, axis: 'x', handle: false, markers: [150, 180, 210] },
    { key: 'dybde', label: 'Dybde', min: 48, max: 82, step: 4.8, axis: 'z', handle: false },
    { key: 'hoyde', label: 'Høyde', min: 78, max: 105, step: 1, axis: 'y', handle: false, markers: [88, 93, 98] },
  ],
  alternativer: [
    {
      key: 'bruker',
      label: 'Hvem er benken til? (kroppshøyde)',
      choices: Object.entries(BRUKER).map(([id, h]) => ({ id, label: `${id} cm`, note: `Benkhøyde ${h} cm – omtrent til håndleddet`, patch: { hoyde: h } })),
    },
    {
      key: 'skrustikke',
      label: 'Skrustikke',
      visibleWhen: (c) => c.modell === 'enkel',
      choices: [
        { id: 'ingen', label: 'Ingen' },
        { id: 'for', label: 'Benkeskrustikke', note: 'Kjøpt skrustikke som boltes på toppen i hjørnet.' },
      ],
    },
    {
      key: 'skrustikke',
      label: 'Skrustikke',
      visibleWhen: (c) => c.modell === 'snekker',
      choices: [
        { id: 'ingen', label: 'Ingen' },
        { id: 'for', label: 'Forskrustikke', note: 'Snekkerskrustikke under toppen med bakk av tre.' },
        { id: 'begge', label: 'For og bak', note: 'I tillegg en skrustikke i enden – spenn bord mellom benkhaker.' },
      ],
    },
    {
      key: 'side',
      label: 'Forskrustikka sitter',
      visibleWhen: (c) => c.skrustikke !== 'ingen' && c.modell !== 'verksted',
      choices: [
        { id: 'venstre', label: 'Til venstre', note: 'For høyrehendte.' },
        { id: 'hoyre', label: 'Til høyre', note: 'For venstrehendte.' },
      ],
    },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['gran', 'furu']) },
    { key: 'toppfarge', label: 'Benketopp', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar']) },
    { key: 'farge', label: 'Understell', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'marine', 'sort', 'morkegra', 'gronn', 'hvit']) },
  ],
  valg: [
    { key: 'benkhaker', label: 'Benkhakehull', note: 'Rad med hull Ø20 mm for benkhaker – spenn fast emner uten tvinger.' },
    { key: 'hylle', label: 'Hylle', note: 'Hylle nede mellom beina.' },
    { key: 'stotte', label: 'Planke-støtte', note: 'Glidende støtte foran for lange bord og dører.', visibleWhen: (c) => c.modell === 'snekker' },
    { key: 'skuffer', label: 'Skuffeseksjon', note: 'Fire skuffer i kryssfiner på hylla – halve lengden mellom beina.', visibleWhen: (c) => c.modell === 'snekker' },
    { key: 'tvingestativ', label: 'Tvingestativ', note: 'List utenpå beina i enden – tvingene henger klare under benken.', visibleWhen: (c) => c.modell === 'snekker' },
  ],
  parts: [
    { key: 'topp', label: 'Benketopp' },
    { key: 'stolpe', label: 'Bein' },
    { key: 'ramme', label: 'Liggere' },
    { key: 'bunn', label: 'Hylle' },
    { key: 'skrustikke', label: 'Skrustikker' },
    { key: 'skuffer', label: 'Skuffeseksjon' },
  ],
  beregn,
  kappliste: (c) => kappliste(c) as KapplisteDel[],
  monteringPlan,
  hefte,
  planPris,
  lagerlengder: () => LAGER,
  hotspots: (c) => {
    const modell = MODELLER[c.modell] ? c.modell : 'verksted'
    const enkel = modell === 'enkel'
    const av = (k: string) => ({ id: k, aktiv: Boolean(c[k]), paa: { [k]: true }, av: { [k]: false } })
    const verksted = modell === 'verksted'
    const ut: Hotspot[] = verksted ? [] : [
      {
        id: 'skrustikke', tittel: enkel ? 'Benkeskrustikke' : 'Forskrustikke',
        tekst: enkel ? 'Kjøpt skrustikke som boltes på toppen i hjørnet – til metall og små emner.' : 'Snekkerskrustikke under toppen med bakk av tre. Spenn fast bord på høykant eller loddrett.',
        aktiv: c.skrustikke !== 'ingen', paa: { skrustikke: 'for' }, av: { skrustikke: 'ingen' },
      },
    ]
    ut.push(
      { ...av('benkhaker'), tittel: 'Benkhakehull', tekst: verksted ? 'En rad hull Ø20 mm langs forkanten. Med benkhaker og en høvelstopp spenner du fast emner uten tvinger.' : 'Rutenett av hull Ø20 mm i toppen. Med benkhaker spenner du fast emner uten tvinger.' },
      { ...av('hylle'), tittel: 'Hylle', tekst: 'Hylle nede mellom beina – plass til elektroverktøy og materialer.' },
    )
    if (modell === 'snekker') {
      ut.push(
        { id: 'bakskrustikke', tittel: 'Bakskrustikke', tekst: 'Skrustikke i enden med benkhakehull i bakken. Spenn lange bord flatt mellom to benkhaker – perfekt til høvling.', aktiv: c.skrustikke === 'begge', paa: { skrustikke: 'begge' }, av: { skrustikke: 'for' } },
        { ...av('skuffer'), tittel: 'Skuffeseksjon', tekst: 'Fire skuffer i kryssfiner på halve hylla – den øverste grunn til målebånd, blyanter og tape. Trukket inn fra forkanten.' },
      )
    }
    if (modell === 'snekker') {
      ut.push(
        { ...av('stotte'), tittel: 'Planke-støtte', tekst: 'Glir langs benken og holder lange bord og dører vannrett når de står i forskrustikka.' },
        { ...av('tvingestativ'), tittel: 'Tvingestativ', tekst: 'List utenpå beina i enden – tvingene henger klare under benken.' },
      )
    }
    return ut
  },
  montering: (c) => stegTilTekst(monteringPlan(c)),
  raad: (c) => [
    ...geo(c).meldinger,
    'Toppen limes av konstruksjonsvirke 48 × 98 på høykant – velg de retteste bordene og la dem akklimatisere innendørs noen dager før liming.',
    'Skrustikker, gjengestang og rundstav fås hos vanlige jernvare- og byggevarekjeder.',
  ],
  buildMesh,
  bounds: (c) => {
    const grp = buildMesh(c)
    const s = new THREE.Box3().setFromObject(grp).getSize(new THREE.Vector3())
    return { x: s.x, y: s.y, z: s.z }
  },
}
