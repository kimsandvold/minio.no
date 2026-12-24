import * as THREE from 'three'
import type { Bom, BuildOptions } from '../types'
import type { BomLinePlan, KapplisteDelPlan } from '../plan-typer'
import { TRESLAG } from '../materials'
import { PRISER } from '../priser'
import { lagKappeplan } from '../plan-kapp'
import { ende, kappCm, lagMatFabrikk, type V3 } from './smaa-felles'
import { niPris } from './fuglekasse'
import { B, FLATER, LAGER, P48, P98, T, delGeom, rekt, type Del, type P2 } from './hagebenk'
import { VIRKE, kapplisteAv, ytreMaal, type Utseende } from './hagemobel'

/**
 * Felles for de nyere produktene i hageserien (levegg, utedusj, solseng):
 * 3D, kappliste og materialliste fra én `Del[]`, pluss veggen med nedstøpte
 * stolper som levegg og utedusj deler. Mål i cm.
 */

export const X: V3 = [1, 0, 0]
export const Y: V3 = [0, 1, 0]
export const Z: V3 = [0, 0, 1]
export const P148 = '48 × 148 mm'
export const PSTOLPE = '98 × 98 mm'
const BT = 14.8

/** Rektangel (z, y) med tykkelse langs x. */
export const iZY = (z0: number, z1: number, y0: number, y1: number, x: number, tykk: number) => ({ pts: rekt(z0, z1, y0, y1), tykk, U: Z, V: Y, W: X, O: [x, 0, 0] as V3 })
/** Rektangel (x, y) med tykkelse langs z. */
export const iXY = (x0: number, x1: number, y0: number, y1: number, z: number, tykk: number) => ({ pts: rekt(x0, x1, y0, y1), tykk, U: X, V: Y, W: Z, O: [0, 0, z] as V3 })

// ── 3D ──────────────────────────────────────────────────────────────

/** Mesher for alle delene. `synlig` = delene som får flatefargen, resten får rammefargen. */
export function byggSerie(deler: Del[], c: Utseende, opts: BuildOptions | undefined, synlig: (d: Del) => boolean): THREE.Group {
  const g = new THREE.Group()
  const topp = lagMatFabrikk(c.treslag, c.farge, opts, 0.72)
  const under = lagMatFabrikk(c.treslag, c.understell, opts, 0.76)
  for (const d of deler) {
    // I 3D-visningen stopper stolpene ved bakken. Tegningene viser hele lengden.
    const vis = d.part === 'stolpe' && !opts?.tegning ? { ...d, pts: d.pts.map(([u, v]) => [u, Math.max(0, v)] as P2) } : d
    const m = new THREE.Mesh(delGeom(vis, opts?.tegning), (synlig(d) ? topp : under)(d.pid))
    m.castShadow = true
    m.receiveShadow = true
    Object.assign(m.userData, {
      part: d.part, pid: d.pid, akse: [...d.akse],
      info: { navn: d.navn, profil: d.profil, lengdeCm: kappCm(d.lengde * 10) },
      explode: new THREE.Vector3(...d.ut).normalize().multiplyScalar(0.14),
    })
    g.add(m)
  }
  return g
}

/** Utstyr som vises, men ikke følger med: utenfor kappliste og tegninger. */
export function kontekst(m: THREE.Mesh, opp = 0.2): THREE.Mesh {
  m.castShadow = true
  m.receiveShadow = true
  Object.assign(m.userData, { kontekst: true, tilbehor: true, explode: new THREE.Vector3(0, opp, 0) })
  return m
}

export function prikk(id: string, x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D()
  o.userData.hotspot = id
  o.position.set(x / 100, y / 100, z / 100)
  return o
}

/** Sentrerer over origo i x og z. */
export function sentrer(g: THREE.Group): THREE.Group {
  const bb = new THREE.Box3().setFromObject(g)
  g.position.set(-(bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2)
  const ytre = new THREE.Group()
  ytre.add(g)
  return ytre
}

// ── Kappliste og materialliste ───────────────────────────────────────

export function kapplisteSerie(deler: Del[], treslag: string): KapplisteDelPlan[] {
  return kapplisteAv(deler, treslag).map((d) => ({
    ...d,
    ...(d.profil === PSTOLPE ? { kvalitet: 'NTR A' } : {}),
    ...(/^(Vegg|Kasse|Gulv)(spile|planke|terrassebord)$/.test(d.navn) ? { kategori: 'kledning' as const } : {}),
  }))
}

export interface Post { navn: string; antall: number; enhet?: string; kategori?: BomLinePlan['kategori']; kommentar: string; kr: number }

export function beregnSerie(inn: { deler: Del[]; c: Utseende; poster: Post[]; navn: string; timer: number; hoyde?: number; ekstra?: string }): Bom {
  const { deler, c } = inn
  const kapp = lagKappeplan(kapplisteSerie(deler, c.treslag).map((d) => ({ profil: d.profil, pos: d.navn, lengdeMm: d.lengdeMm ?? d.lengdeCm * 10, antall: d.antall })), LAGER)
  const REKKE = Object.keys(VIRKE)
  const linjer: BomLinePlan[] = [...kapp].sort((a, b) => REKKE.indexOf(a.profil) - REKKE.indexOf(b.profil)).map((k) => {
    const per = new Map<number, number>()
    for (const gr of k.grupper) per.set(gr.lager, (per.get(gr.lager) ?? 0) + gr.antall)
    return {
      navn: VIRKE[k.profil].navn, antall: k.antallPlanker, enhet: 'stk', kategori: 'konstruksjon', kvalitet: k.profil === '98×98' ? 'NTR A' : TRESLAG[c.treslag]?.label,
      kommentar: `${[...per].sort((a, b) => b[0] - a[0]).map(([l, n]) => `${n} à ${(l / 1000).toFixed(1).replace('.', ',')} m`).join(' + ')} · se kappeplanen`,
    }
  })
  for (const p of inn.poster) if (p.antall) linjer.push({ navn: p.navn, antall: p.antall, enhet: p.enhet ?? 'stk', kategori: p.kategori ?? 'festemidler', kommentar: p.kommentar })
  const faktor = TRESLAG[c.treslag]?.prisFaktor ?? 1
  const tre = kapp.reduce((s, k) => s + k.kjoptLm * (PRISER[VIRKE[k.profil].prisId]?.pris ?? 40) * (k.profil === '98×98' ? 1 : faktor), 0)
  const y = ytreMaal(deler)
  const r = Math.round
  return {
    linjer,
    estimatKr: niPris(tre + inn.poster.reduce((s, p) => s + p.antall * p.kr, 0)),
    sammendrag: `${inn.navn} · ${r(y.x)} × ${r(y.z)} cm · høyde ${r(inn.hoyde ?? y.y)} cm${inn.ekstra ? ` · ${inn.ekstra}` : ''}`,
    maal: `${r(y.x)} × ${r(y.z)} cm`,
    arbeidstimer: inn.timer,
  }
}

/** Beis eller olje, felles tekst. */
export const overflate = (c: Utseende, antall: number): Post => ({
  navn: c.farge === 'ubehandlet' && c.understell === 'ubehandlet' ? 'Endevedsforsegling eller olje til kappflatene' : 'Terrassebeis eller olje, ca. 1 liter',
  antall, kategori: 'overflate', kommentar: 'Kappflatene behandles først', kr: 200,
})

// ── Vegg med nedstøpte stolper ───────────────────────────────────────

/**
 * Stolpen støpes 90 cm ned, på 10 cm pukk i et rør på Ø30 cm. Da står veggen av
 * seg selv, uten skråstøtter. En stolpesko tar ikke vindmomentet.
 */
export const NED = 90
export const HULL = 100
/** Luft mellom bakken og nederste bord. */
export const LUFT = 5
/** Veggbordene kler baksiden av stolpene. */
export const S = 9.8

/**
 * Største avstand mellom stolpene (cm). 98 × 98 C24, NS-EN 1995: M_Rd = 2,95 kNm
 * (kmod 0,9, γM 1,25, kh 1,09). Vind: qp 0,78 kN/m² · cf 1,3 · 1,35 (pålitelighetsklasse 1).
 */
export const maksCc = (H: number) => Math.min(150, Math.floor((2 * 2.95) / (1.35 * 1.3 * 0.78 * ((H + 5) / 100) ** 2) * 100))

export interface VeggInn {
  L: number
  H: number
  sete: string
  /** Ønsket mellomrom mellom bordene. Justeres litt så raden går opp. */
  fuge: number
  /** Lengde på sidevegg til venstre/høyre, målt fra forsiden av stolpene. 0 = ingen. */
  v: number
  h: number
}

export interface VeggGeo { deler: Del[]; stolper: number; rader: number; fuge: number; kryss: number; toppFester: number; cc: number; overheng: number }

export const veggFlate = (sete: string) => (sete === 'terrasse' ? FLATER.terrasse : FLATER.spiler)

export function veggDeler(m: VeggInn): VeggGeo {
  const { L, H } = m
  const { t, b, profil, ental } = veggFlate(m.sete)
  const cc = maksCc(H)
  const yT = H - T
  const deler: Del[] = []
  const stolpe = (id: string, x: number, z: number, ut: V3) => deler.push({ navn: 'Stolpe', part: 'stolpe', pid: `stolpe-${id}`, profil: PSTOLPE, lengde: yT + NED, ...iXY(x, x + S, -NED, yT, z, S), akse: Y, ut })
  const fordel = (l: number) => Math.max(1, Math.ceil((l - S) / cc))
  const nM = fordel(L)
  for (let i = 0; i <= nM; i++) stolpe(`m${i}`, -L / 2 + ((L - S) * i) / nM, -S, [0, 0, 1])

  const plass = yT - LUFT
  const rader = Math.max(3, Math.floor((plass + m.fuge) / (b + m.fuge)))
  const fuge = (plass - rader * b) / (rader - 1)
  for (let i = 0; i < rader; i++) deler.push({ navn: `Vegg${ental.toLowerCase()}`, part: 'vegg', pid: `vegg-m-${i}`, profil, lengde: L, ...iXY(-L / 2, L / 2, LUFT + i * (b + fuge), LUFT + i * (b + fuge) + b, -S - t, t), akse: X, ut: [0, 0, -1] })

  // Topplanken dekker stolper og bord, med likt overheng. Gjæres i hjørnene.
  const o = (BT - S - t) / 2
  const zb = -S - t - o
  const zf = o
  const xv = -L / 2 - (m.v ? t + o : 0)
  const xh = L / 2 + (m.h ? t + o : 0)
  const G = ende(45, 'gjaering')
  const gjaer = 'Gjæres 45° i hjørnet'
  deler.push({
    navn: 'Topplanke', part: 'arm', pid: 'topplanke-m', profil: P148, lengde: xh - xv,
    pts: [[xv, zb], [xh, zb], [xh - (m.h ? BT : 0), zf], [xv + (m.v ? BT : 0), zf]], tykk: T, U: X, V: Z, W: Y, O: [0, yT, 0], akse: X, ut: [0, 1, 0],
    endeA: m.v ? G : undefined, endeB: m.h ? G : undefined, merknad: m.v || m.h ? gjaer : undefined,
  })
  let stolper = nM + 1
  let kryss = rader * (nM + 1)
  let toppFester = nM + 1
  for (const [e, s, V] of [['v', -1, m.v], ['h', 1, m.h]] as const) {
    if (!V) continue
    // Hjørnestolpen er felles. Avstanden regnes fra midten av den.
    const nV = fordel(V + S)
    for (let i = 1; i <= nV; i++) stolpe(`${e}${i}`, s < 0 ? -L / 2 : L / 2 - S, -S + (V * i) / nV, [s, 0, 0.4])
    for (let i = 0; i < rader; i++) {
      const y = LUFT + i * (b + fuge)
      deler.push({ navn: `Vegg${ental.toLowerCase()}`, part: 'vegg', pid: `vegg-${e}-${i}`, profil, lengde: V + S + t, ...iZY(-S - t, V, y, y + b, s < 0 ? -L / 2 - t : L / 2, t), akse: Z, ut: [s, 0, 0] })
    }
    const xy = s < 0 ? xv : xh // ytterkant
    const xi = xy - s * BT
    deler.push({
      navn: 'Topplanke', part: 'arm', pid: `topplanke-${e}`, profil: P148, lengde: V - zb,
      pts: [[xy, zb], [xi, zf], [xi, V], [xy, V]], tykk: T, U: X, V: Z, W: Y, O: [0, yT, 0], akse: Z, ut: [0, 1, 0], endeA: G, merknad: gjaer,
    })
    stolper += nV
    kryss += rader * (nV + 1)
    toppFester += nV + 1
  }
  return { deler, stolper, rader, fuge, kryss, toppFester, cc: (L - S) / nM, overheng: o }
}

/** Festemidler, betong og pukk til veggen. */
export function veggPoster(g: VeggGeo, sete: string, andreFem = 0, andreSeks = 0): Post[] {
  const lengde = veggFlate(sete).t < 3 ? 70 : 80
  return [
    { navn: `Terrasseskruer 5 × ${lengde} mm, utendørs`, antall: g.kryss * 2 + andreFem, kommentar: 'To skruer i hvert kryss', kr: 1.5 },
    { navn: 'Konstruksjonsskruer 6 × 140 mm, utendørs', antall: g.toppFester * 2 + andreSeks, kommentar: `Topplanken${andreSeks ? ' og rammene' : ''}`, kr: 4 },
    { navn: 'Treplugger Ø15 mm og utendørs trelim', antall: g.toppFester * 2, kommentar: 'Skjuler skruene oppå topplanken', kr: 2 },
    { navn: 'Støperør Ø30 cm, lengde 1,2 m', antall: g.stolper, kategori: 'fundament', kommentar: 'Kappes til 1,05 m, så toppen stikker 5 cm opp', kr: 249 },
    { navn: 'Ferdigbetong, sekk 25 kg', antall: g.stolper * 6, kategori: 'fundament', kommentar: 'Seks sekker per stolpe', kr: 95 },
    { navn: 'Pukk 16–32 mm, sekk 40 kg', antall: g.stolper, kategori: 'fundament', kommentar: '10 cm i bunnen av hvert hull, så vannet renner unna stolpen', kr: 89 },
  ]
}

export const FUNDAMENT_RAAD = [
  `Stolpene støpes ${NED} cm ned. På leire eller silt bør hullene gå til frostfri dybde. Fyll da pukk under.`,
  'Kjøp stolper merket NTR A. De tåler å stå i bakken. Klasse AB gjør det ikke.',
  'Sjekk hvor kabler og rør ligger før du graver.',
]

export { B, P48, P98, T }
