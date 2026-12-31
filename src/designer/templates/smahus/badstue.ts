/**
 * Badstue – det varme rommet inne i småhus-modellen.
 *
 * Kalles fra `lagModell` når `inn.badstue` er satt, etter at stenderverk, tak
 * og kledning er laget. Alt her er verdenskoordinater (mm): x = bredde,
 * z = dybde (front = +D/2), y = opp.
 *
 * Oppbygging (innenfra og ut), etter SINTEF Byggforsk 553.151 «Badstuer»:
 *   badstuepanel 15 mm → lekter 23 × 48 (luftespalte) → aluminiumsfolie
 *   (damp- og varmerefleks) → 100 mm mineralull mellom stenderne → vindsperre
 *   → krysslekting (luftet) → kledning.
 * Himling: 48 × 98 bjelker c/c ≤ 600 under toppsvillen, 100 mm mineralull,
 * folie, lekter og panel. Taket over er kaldt og luftet.
 *
 * Gulvet er uisolert, med sprekk mellom bordene: vann renner rett ut, og
 * varmen holdes oppe der benkene er.
 */
import type { Geo, P2, V3 } from './geo'
import { prisme } from './geo'
import type { Materialkategori } from '../../plan-typer'
import type { ApningR, Del, SmahusInput, Vegg } from './modell'

export type OvnType = 'ved' | 'el'
export type PanelType = 'osp' | 'termo' | 'or'

export interface BadstueInn {
  ovn: OvnType
  panel: PanelType
  /** Verdens-x for skilleveggen mot verandaen (rommet er til venstre for den). */
  skilleX?: number
  /** Overbygd veranda til høyre for skilleveggen (benk + panel). */
  veranda?: boolean
}

export interface BadstueResultat {
  ovn: OvnType
  panel: PanelType
  /** Innvendige mål i rommet (panel til panel), mm. */
  innB: number
  innD: number
  innH: number
  volumM3: number
  gulvM2: number
  glassM2: number
  /** Regnevolum for ovnsvalg: volum + 1,2 m³ per m² glass (uisolert flate), m³. */
  regneVolumM3: number
  benk: { over: number; under: number; lengde: number; plasser: number }
  /** Avstander fra ovnen, mm (til nærmeste brennbare flate). */
  avstand: { benk: number; vegg: number; himling: number; front: number }
  pipe?: { x: number; z: number; overTak: number }
  himlingY: number
  veranda?: { bredde: number; dybde: number }
  /** Listverk i rommet (taklist, hjørnelister, foring rundt dør og vinduer), m. */
  listverkM: number
  /** Antall åpninger med glass (dør + vinduer) – beslag over hver. */
  glassApninger: number
}

interface Meta {
  navn: string
  p?: string
  profil: string
  mat: string
  part: string
  kategori: Materialkategori
  gruppe: string
  merknad?: string
  tre?: boolean
  farge?: number
  treFarge?: number
  darken?: number
  opasitet?: number
  m2?: number
  stk?: boolean
  kvalitet?: string
}

export interface BadstueKtx {
  inn: SmahusInput
  B: number
  D: number
  SB: number
  T: number
  yD: number
  yP: number
  vegger: Vegg[]
  apninger: ApningR[]
  legg: (m: Meta, geo: Geo, akse: V3, iRamme?: boolean) => Del
  W: (p: V3) => V3
  iFot: (x: number, z: number, r: number) => boolean
  takOverkantVerden: (x: number, z: number) => number
  advarsler: string[]
  merknader: string[]
}

export const PANEL: Record<PanelType, { navn: string; mat: string; farge: number; benkFarge: number }> = {
  osp: { navn: 'Badstuepanel osp 15 × 90', mat: 'badstuepanel-osp', farge: 0xead9b8, benkFarge: 0xe4cfa8 },
  termo: { navn: 'Badstuepanel termo-osp 15 × 90', mat: 'badstuepanel-termo', farge: 0x8a603c, benkFarge: 0xe4cfa8 },
  or: { navn: 'Badstuepanel or (older) 15 × 90', mat: 'badstuepanel-or', farge: 0xd8a476, benkFarge: 0xd9ae84 },
}

const INN = 1 + 23 + 15 // folie + lekt + panel
const OVN = {
  ved: { b: 420, d: 450, h: 760, navn: 'Vedfyrt badstuovn med steinmagasin (8–16 m³)', mat: 'badstueovn-ved' },
  el: { b: 360, d: 260, h: 560, navn: 'Elektrisk badstuovn med steiner', mat: 'badstueovn-el' },
}

type Hull = [number, number, number, number] // a0, a1, y0, y1

const SB0 = 98
const T0 = 48

/**
 * Rommet, benkene og ovnens plass – regnet ut fra inndataene alene, så
 * taket kan legge sperrene utenom pipa før resten av badstuen bygges.
 */
export function badstueRom(inn: SmahusInput) {
  const bs = inn.badstue!
  const { B, D } = inn
  const rx0 = -B / 2 + SB0
  const rx1 = bs.skilleX !== undefined ? bs.skilleX - SB0 / 2 : B / 2 - SB0
  const rz0 = -D / 2 + SB0
  const rz1 = D / 2 - SB0
  const xi0 = rx0 + INN
  const xi1 = rx1 - INN
  const zi0 = rz0 + INN
  const zi1 = rz1 - INN
  // Himling: bjelker 98 mm under dobbel toppsvill, så folie, lekt og panel.
  const innH = inn.H - 2 * T0 - 98 - INN
  const overH = Math.round(Math.max(850, Math.min(1000, innH - 1100)) / 10) * 10
  const underH = overH - 440
  const zOverF = zi0 + 600
  const zUnderF = zOverF + 450
  const frontSone = zi1 - zUnderF
  const ov = OVN[bs.ovn] ?? OVN.ved
  // Ovnen står i høyre fremre hjørne, foran benkene.
  let ox = xi1 - 120 - ov.b / 2
  let oz = Math.min(zi1 - 80 - ov.d / 2, zUnderF + Math.max(100, (frontSone - ov.d) / 2) + ov.d / 2)
  if (bs.ovn === 'el') {
    ox = xi1 - 60 - ov.d / 2 // veggmontert på høyre vegg (smalsiden inn)
    oz = Math.min(zi1 - 120 - ov.b / 2, zUnderF + Math.max(100, (frontSone - ov.b) / 2) + ov.b / 2)
  }
  return { rx0, rx1, rz0, rz1, xi0, xi1, zi0, zi1, innH, overH, underH, zOverF, zUnderF, frontSone, ox, oz, ov }
}

/** Senteravstand fra pipas senter til nærmeste sperre: pipe Ø200 + 60 mm klaring + halv sperre. */
export const PIPE_KLARING = 100 + 60 + T0 / 2 + 6

interface Flate {
  navn: string
  akse: 'x' | 'z'
  /** Stenderverkets innside (x eller z). */
  c: number
  /** Retning inn i rommet (+1/-1). */
  n: 1 | -1
  a0: number
  a1: number
  hull: Hull[]
  /** Panelet går helt ut i hjørnene (front/bak) eller stopper mot dem (sider). */
  helt: boolean
}

export function byggBadstue(k: BadstueKtx): BadstueResultat {
  const { inn, B, D, SB, T, yD, yP, legg, advarsler } = k
  const bs = inn.badstue!
  const pan = PANEL[bs.panel] ?? PANEL.osp
  const ey: V3 = [0, 1, 0]
  const G = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    prisme([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1)
  const put = (m: Meta, g: Geo, akse: V3) => legg(m, g, akse, false)

  // ── Rommet (stenderverkets innside) ──
  const rx0 = -B / 2 + SB
  const rx1 = bs.skilleX !== undefined ? bs.skilleX - SB / 2 : B / 2 - SB
  const rz0 = -D / 2 + SB
  const rz1 = D / 2 - SB
  // Himling: bjelketopp under dobbel toppsvill.
  const yBjTopp = yP - 2 * T
  const yBjBunn = yBjTopp - 98
  const yHim = yBjBunn - INN
  const innB = rx1 - rx0 - 2 * INN
  const innD = rz1 - rz0 - 2 * INN
  const innH = yHim - yD
  const volumM3 = (innB * innD * innH) / 1e9

  // ── Åpninger i verdenskoordinater ──
  const wp = (v: Vegg, s: number) => k.W([v.start[0] + v.dir[0] * s, 0, v.start[1] + v.dir[1] * s])
  const apVerden = (side: string) =>
    k.apninger
      .filter((o) => o.side === side)
      .map((o) => {
        const v = k.vegger.find((w) => w.ytter && w.side === side)!
        const p = wp(v, o.x0)
        const q = wp(v, o.x1)
        const ax = side === 'front' || side === 'bak' ? 0 : 2
        return { o, a0: Math.min(p[ax], q[ax]), a1: Math.max(p[ax], q[ax]) }
      })
  const hullFor = (side: string, a0: number, a1: number): Hull[] =>
    apVerden(side)
      .filter((h) => h.a1 > a0 + 50 && h.a0 < a1 - 50)
      .map((h) => [Math.max(a0, h.a0), Math.min(a1, h.a1), Math.max(yD, h.o.bunnAbs), h.o.toppAbs] as Hull)
  let glassM2 = 0
  const glassSider = bs.skilleX !== undefined ? ['front', 'bak', 'venstre'] : ['front', 'bak', 'venstre', 'hoyre']
  for (const sd of glassSider) {
    const langs = sd === 'front' || sd === 'bak'
    for (const h of apVerden(sd)) {
      if (h.o.blad !== 'vindu') continue
      const a0 = Math.max(h.a0, langs ? rx0 : rz0)
      const a1 = Math.min(h.a1, langs ? rx1 : rz1)
      if (a1 - a0 > 50) glassM2 += ((a1 - a0) * (Math.min(h.o.toppAbs, yHim) - Math.max(yD, h.o.bunnAbs))) / 1e6
    }
  }

  const flater: Flate[] = [
    { navn: 'Bakvegg', akse: 'x', c: rz0, n: 1, a0: rx0, a1: rx1, hull: hullFor('bak', rx0, rx1), helt: true },
    { navn: 'Frontvegg', akse: 'x', c: rz1, n: -1, a0: rx0, a1: rx1, hull: hullFor('front', rx0, rx1), helt: true },
    { navn: 'Venstre vegg', akse: 'z', c: rx0, n: 1, a0: rz0, a1: rz1, hull: hullFor('venstre', rz0, rz1), helt: false },
    bs.skilleX !== undefined
      ? { navn: 'Skillevegg', akse: 'z', c: rx1, n: -1, a0: rz0, a1: rz1, hull: [], helt: false }
      : { navn: 'Høyre vegg', akse: 'z', c: rx1, n: -1, a0: rz0, a1: rz1, hull: hullFor('hoyre', rz0, rz1), helt: false },
  ]

  /** Prisme i en veggflate: profil (a, y), tykkelse t0..t1 målt inn i rommet fra stenderne. */
  const flatePrisme = (f: Flate, prof: P2[], t0: number, t1: number, hull: P2[][] = []) => {
    if (f.akse === 'x') return prisme([0, 0, f.c], [1, 0, 0], ey, [0, 0, f.n], prof, t0, t1, hull)
    return prisme([f.c, 0, 0], [0, 0, 1], ey, [f.n, 0, 0], prof, t0, t1, hull)
  }
  const aksVec = (f: Flate): V3 => (f.akse === 'x' ? [1, 0, 0] : [0, 0, 1])
  const rekt = (a0: number, a1: number, y0: number, y1: number): P2[] => [[a0, y0], [a1, y0], [a1, y1], [a0, y1]]
  const hullPoly = (f: Flate, y0: number, y1: number, a0: number, a1: number) =>
    f.hull
      .map(([h0, h1, hy0, hy1]) => [Math.max(a0 + 2, h0), Math.min(a1 - 2, h1), Math.max(y0 + 2, hy0), Math.min(y1 - 2, hy1)] as Hull)
      .filter(([h0, h1, hy0, hy1]) => h1 - h0 > 20 && hy1 - hy0 > 20)
  const arealMinusHull = (a0: number, a1: number, y0: number, y1: number, hs: Hull[]) => ((a1 - a0) * (y1 - y0) - hs.reduce((s, [h0, h1, hy0, hy1]) => s + (h1 - h0) * (hy1 - hy0), 0)) / 1e6

  /** Bord/lister fordelt langs en strekning, kuttet rundt hull. Gir [a0, a1, y0, y1]-stykker. */
  const kutt = (a0: number, a1: number, y0: number, y1: number, hs: Hull[]) => {
    const kanter = new Set<number>([a0, a1])
    for (const [h0, h1] of hs) {
      if (h0 > a0 && h0 < a1) kanter.add(h0)
      if (h1 > a0 && h1 < a1) kanter.add(h1)
    }
    const xs = [...kanter].sort((p, q) => p - q)
    const res: Hull[] = []
    for (let i = 0; i < xs.length - 1; i++) {
      const p = xs[i]
      const q = xs[i + 1]
      if (q - p < 8) continue
      let seg: Array<[number, number]> = [[y0, y1]]
      for (const [h0, h1, hy0, hy1] of hs) {
        if (q <= h0 + 0.5 || p >= h1 - 0.5) continue
        seg = seg.flatMap(([s0, s1]) => (s1 <= hy0 || s0 >= hy1 ? [[s0, s1]] : ([[s0, hy0], [hy1, s1]] as Array<[number, number]>).filter(([u, w]) => w - u > 25)))
      }
      for (const [s0, s1] of seg) res.push([p, q, s0, s1])
    }
    return res
  }

  // ── Isolasjon, folie, lekter og panel i veggene ──
  let isoM2 = 0
  let folieM2 = 0
  const yIsoTopp = yBjTopp
  for (const f of flater) {
    // Mineralull i stenderfeltene (stenderne dekker den der de står).
    const hi = hullPoly(f, yD + T, yIsoTopp, f.a0, f.a1)
    const ai = arealMinusHull(f.a0, f.a1, yD + T, yIsoTopp, hi)
    isoM2 += ai
    put({ navn: 'Mineralull 100 mm', profil: '', mat: 'mineralull-100', part: 'isolasjon', kategori: 'innvendig', gruppe: 'isolasjon', tre: false, farge: 0xd9c27e, m2: ai, merknad: `${f.navn}: klem plater 100 mm (λ ≤ 0,037) mellom stenderne. Kutt 10 mm bredere enn feltet så de står av seg selv.` }, flatePrisme(f, rekt(f.a0, f.a1, yD + T, yIsoTopp), -SB + 5, -5, hi.map(([h0, h1, y0, y1]) => rekt(h0, h1, y0, y1))), aksVec(f))
    // Aluminiumsfolie (dampsperre) – over hele flaten, opp til himlingsbjelkene.
    const hf = hullPoly(f, yD, yBjBunn, f.a0, f.a1)
    const af = arealMinusHull(f.a0, f.a1, yD, yBjBunn, hf)
    folieM2 += af
    put({ navn: 'Aluminiumsfolie (dampsperre)', profil: '', mat: 'dampsperre-alu', part: 'isolasjon', kategori: 'innvendig', gruppe: 'isolasjon', tre: false, farge: 0xc4c8cc, darken: 1, m2: af, merknad: `${f.navn}: blank side inn mot rommet. 100 mm omlegg, alle skjøter og hjørner tapes med alutape. Trekkes 100 mm inn på himlingen.` }, flatePrisme(f, rekt(f.a0, f.a1, yD, yBjBunn), 0, 1, hf.map(([h0, h1, y0, y1]) => rekt(h0, h1, y0, y1))), aksVec(f))
    // Liggende lekter c/c 600 (luftespalte bak panelet), kuttet ved åpningene.
    const la0 = f.helt ? f.a0 : f.a0 + INN
    const la1 = f.helt ? f.a1 : f.a1 - INN
    for (let y = yD + 40; y + 48 <= yHim; y += 600) {
      for (const [p, q, y0, y1] of kutt(la0, la1, y, y + 48, f.hull)) {
        if (y1 - y0 < 47 || q - p < 80) continue
        put({ navn: 'Lekt (bak panel)', profil: '23 × 48 mm', mat: 'lekt-23x48', part: 'innvendig', kategori: 'innvendig', gruppe: 'innvendig', merknad: 'Liggende c/c 600, skrudd gjennom folien i stenderne. Gir luftespalte bak panelet.' }, flatePrisme(f, rekt(p, q, y0, y1), 1, 24), aksVec(f))
      }
    }
    // Øverste lekt helt oppe ved himlingen (panelet festes der).
    for (const [p, q, y0, y1] of kutt(la0, la1, yHim - 48, yHim, f.hull)) if (y1 - y0 > 47 && q - p > 80) put({ navn: 'Lekt (bak panel)', profil: '23 × 48 mm', mat: 'lekt-23x48', part: 'innvendig', kategori: 'innvendig', gruppe: 'innvendig' }, flatePrisme(f, rekt(p, q, y0, y1), 1, 24), aksVec(f))
    // Stående badstuepanel 15 × 90.
    const pa0 = f.helt ? f.a0 : f.a0 + INN
    const pa1 = f.helt ? f.a1 : f.a1 - INN
    const n = Math.max(1, Math.ceil((pa1 - pa0) / 90))
    const bw = (pa1 - pa0) / n
    for (let i = 0; i < n; i++) {
      const p = pa0 + i * bw
      // Bordet rippes langs åpningens kant: står midten av bordet utenfor åpningen,
      // går det i full høyde (smalere); står midten i åpningen, kappes det over og under.
      const mid = p + bw / 2
      let b0 = p
      let b1 = p + bw - 1
      const hs: Hull[] = []
      for (const h of f.hull) {
        if (b1 <= h[0] || b0 >= h[1]) continue
        if (mid > h[0] && mid < h[1]) {
          b0 = Math.max(b0, h[0])
          b1 = Math.min(b1, h[1])
          hs.push([b0 - 1, b1 + 1, h[2], h[3]])
        } else if (mid <= h[0]) b1 = Math.min(b1, h[0])
        else b0 = Math.max(b0, h[1])
      }
      if (b1 - b0 < 15) continue
      for (const [s0, s1, y0, y1] of kutt(b0, b1, yD + 10, yHim, hs)) {
        put({ navn: 'Badstuepanel', profil: '15 × 90 mm', mat: pan.mat, part: 'innvendig', kategori: 'innvendig', gruppe: 'innvendig', treFarge: pan.farge, darken: i % 5 === 0 ? 0.97 : 1, kvalitet: pan.navn.replace(' 15 × 90', ''), merknad: `${f.navn}: stående, 10 mm over gulvet (lufting). Skjult spikring i fjæra med rustfri dykkert.` }, flatePrisme(f, rekt(s0, s1, y0, y1), 24, 39), ey)
      }
    }
  }

  // ── Himling ──
  const spennZ = rz1 - rz0 <= rx1 - rx0
  // Bjelkene spenner over den korteste retningen; c/c ≤ 600 langs den andre.
  const jA0 = spennZ ? rz0 : rx0
  const jA1 = spennZ ? rz1 : rx1
  const kA0 = spennZ ? rx0 : rz0
  const kA1 = spennZ ? rx1 : rz1
  const J = (j0: number, j1: number, k0: number, k1: number, y0: number, y1: number) => (spennZ ? G(k0, y0, j0, k1, y1, j1) : G(j0, y0, k0, j1, y1, k1))
  const jAkse: V3 = spennZ ? [0, 0, 1] : [1, 0, 0]
  const kAkse: V3 = spennZ ? [1, 0, 0] : [0, 0, 1]

  // ── Ovn og pipe (plasseres før himlingsbjelkene, som legges utenom pipa) ──
  const rom = badstueRom(inn)
  const { xi0, xi1, zi0, zi1, overH, underH, zOverF, zUnderF, frontSone, ov } = rom
  if (frontSone < ov.d + 160) advarsler.push(`Det er bare ${Math.round(frontSone)} mm fra underbenken til frontveggen – for trangt for ovnen (${ov.d} mm + avstand). Øk dybden.`)
  let ox = rom.ox
  const oz = rom.oz
  let pipe: BadstueResultat['pipe']
  if (bs.ovn === 'ved') {
    // Finn en plass for pipa mellom sperrene, nær ovnen (isolert pipe Ø200 + 60 mm klaring).
    let best: [number, number] | undefined
    for (let dx = 0; dx <= 260 && !best; dx += 10)
      for (const sx of [-1, 1]) {
        const x = ox + sx * dx
        if (x + ov.b / 2 > xi1 - 60 || x - ov.b / 2 < xi0 + 300) continue
        if (!k.iFot(x, oz, PIPE_KLARING - T0 / 2)) {
          best = [x, oz]
          break
        }
      }
    if (best) ox = best[0]
    else advarsler.push('Fant ikke plass til pipa mellom sperrene over ovnen – flytt ovnen litt eller legg inn en veksling i sperrene.')
    pipe = { x: ox, z: oz, overTak: 800 }
  }

  // Himlingsbjelker 48 × 98 – unngår pipa (±170 mm).
  const kPos: number[] = []
  {
    const n = Math.max(1, Math.ceil((kA1 - kA0 - T) / 600))
    for (let i = 0; i <= n; i++) kPos.push(kA0 + T / 2 + (i * (kA1 - kA0 - T)) / n)
    if (pipe) {
      const pk = spennZ ? pipe.x : pipe.z
      for (let i = 0; i < kPos.length; i++) if (Math.abs(kPos[i] - pk) < 170) kPos[i] = kPos[i] < pk ? pk - 170 : pk + 170
    }
  }
  const bjM = (navn: string, merknad: string): Meta => ({ navn, profil: '48 × 98 mm', mat: 'bjelke-48x98', part: 'innvendig', kategori: 'innvendig', gruppe: 'himling', kvalitet: 'C24', treFarge: 0xd8c19a, darken: 0.85, merknad })
  // Himlingsrem langs de to veggene bjelkene henger i.
  put(bjM('Himlingsrem', 'Skrus flatt mot stenderne (2 skruer 5 × 90 per stender), overkant 96 mm under toppsvillen. Folien trekkes opp bak.'), J(jA0, jA0 + T, kA0, kA1, yBjBunn, yBjTopp), kAkse)
  put(bjM('Himlingsrem', 'Skrus flatt mot stenderne (2 skruer 5 × 90 per stender), overkant 96 mm under toppsvillen. Folien trekkes opp bak.'), J(jA1 - T, jA1, kA0, kA1, yBjBunn, yBjTopp), kAkse)
  for (const kp of kPos) put(bjM('Himlingsbjelke', 'I bjelkesko mot himlingsremmene.'), J(jA0 + T, jA1 - T, kp - T / 2, kp + T / 2, yBjBunn, yBjTopp), jAkse)
  const himM2 = ((rx1 - rx0) * (rz1 - rz0)) / 1e6
  isoM2 += himM2
  folieM2 += himM2
  put({ navn: 'Mineralull 100 mm', profil: '', mat: 'mineralull-100', part: 'isolasjon', kategori: 'innvendig', gruppe: 'isolasjon', tre: false, farge: 0xd9c27e, m2: himM2, merknad: 'Legges mellom himlingsbjelkene. Hold åpen luftespalte over mot taket.' }, G(rx0, yBjBunn + 2, rz0, rx1, yBjTopp - 2, rz1), [1, 0, 0])
  put({ navn: 'Aluminiumsfolie (dampsperre)', profil: '', mat: 'dampsperre-alu', part: 'isolasjon', kategori: 'innvendig', gruppe: 'isolasjon', tre: false, farge: 0xc4c8cc, darken: 1, m2: himM2, merknad: 'Himling: blank side ned, lapper over veggfolien med 100 mm og tapes.' }, G(rx0, yBjBunn - 1, rz0, rx1, yBjBunn, rz1), [1, 0, 0])
  // Lekter på tvers av bjelkene, panel på tvers av lektene.
  for (let j = jA0 + 30; j + 48 <= jA1 - 10; j += 550) put({ navn: 'Lekt (bak panel)', profil: '23 × 48 mm', mat: 'lekt-23x48', part: 'innvendig', kategori: 'innvendig', gruppe: 'innvendig', merknad: 'Himling: på tvers av bjelkene c/c 550.' }, J(j, j + 48, kA0, kA1, yBjBunn - 24, yBjBunn - 1), kAkse)
  {
    const n = Math.max(1, Math.ceil((kA1 - kA0) / 90))
    const bw = (kA1 - kA0) / n
    for (let i = 0; i < n; i++) put({ navn: 'Badstuepanel (himling)', profil: '15 × 90 mm', mat: pan.mat, part: 'innvendig', kategori: 'innvendig', gruppe: 'innvendig', treFarge: pan.farge, darken: i % 5 === 0 ? 0.96 : 0.99, kvalitet: pan.navn.replace(' 15 × 90', ''), merknad: 'Himlingen panelpes før veggene, så veggpanelet støtter kanten.' }, J(jA0, jA1, kA0 + i * bw, kA0 + (i + 1) * bw - 1, yHim, yHim + 15), jAkse)
  }

  // ── Benker (osp 28 × 90 med 10 mm luft) ──
  const bxa = xi0
  const bxb = xi1
  const benkLengde = bxb - bxa
  const ben = (navn: string, merknad: string): Meta => ({ navn, profil: '48 × 98 mm', mat: 'bjelke-48x98-ubeh', part: 'benk', kategori: 'utstyr', gruppe: 'benk', treFarge: 0xd8c19a, darken: 0.9, kvalitet: 'Gran, ubehandlet', merknad })
  const liste = (navn: string, merknad: string): Meta => ({ navn, profil: '28 × 90 mm', mat: 'benkeliste-osp', part: 'benk', kategori: 'utstyr', gruppe: 'benk', treFarge: pan.benkFarge, merknad, kvalitet: 'Osp, kvistfri' })
  const benk = (yTopp: number, z0: number, z1: number, tilVegg: boolean, navn: string) => {
    const yR = yTopp - 28
    // Bærelist mot bakveggen (bare overbenken), fremkantrem og tverrligger c/c ≤ 600.
    if (tilVegg) put(ben(`${navn}: bærelist`, 'Skrus gjennom panelet inn i stenderne. Rustfrie skruer.'), G(bxa, yR - 98, z0, bxb, yR, z0 + T), [1, 0, 0])
    put(ben(`${navn}: fremkantrem`, 'Bærer listene i fremkant. Hviler på bena.'), G(bxa, yR - 98, z1 - T - 20, bxb, yR, z1 - 20), [1, 0, 0])
    const nT = Math.max(2, Math.ceil(benkLengde / 600) + 1)
    for (let i = 0; i < nT; i++) {
      const x = bxa + T / 2 + (i * (benkLengde - T)) / (nT - 1)
      put(ben(`${navn}: tverrligger`, 'På tvers under listene, mellom bærelist og fremkantrem.'), G(x - T / 2, yR - 98, tilVegg ? z0 + T : z0, x + T / 2, yR, z1 - T - 20), [0, 0, 1])
      if (i === 0 || i === nT - 1 || benkLengde > 1400) put(ben(`${navn}: ben`, 'Står på gulvet. Skru en tettingsklosse under så endeveden ikke suger vann.'), G(x - T / 2, yD, z1 - T - 20 - 98, x + T / 2, yR - 98, z1 - T - 20), [0, 1, 0])
    }
    // Lister langs benken.
    const nL = Math.max(1, Math.floor((z1 - z0 + 10) / 100))
    const pitch = (z1 - z0 + 10) / nL
    for (let i = 0; i < nL; i++) {
      const za = z0 + i * pitch
      put(liste(`${navn}: liste`, 'Skrus nedenfra gjennom tverrliggerne (skruene skal ikke synes på sittesiden). Avrund kantene.'), G(bxa, yR, za, bxb, yTopp, za + pitch - 10), [1, 0, 0])
    }
  }
  benk(yD + overH, zi0, zOverF, true, 'Overbenk')
  benk(yD + underH, zOverF, zUnderF, false, 'Underbenk')
  // Ryggstø: to lister på kneklosser foran bakveggen.
  for (const [h, dz] of [[380, 55], [560, 40]] as Array<[number, number]>) put(liste('Ryggstø', 'Avstand 40–55 mm fra panelet så lufta sirkulerer bak ryggen.'), G(bxa + 60, yD + overH + h, zi0 + dz, bxb - 60, yD + overH + h + 90, zi0 + dz + 28), [1, 0, 0])
  const plasser = Math.max(2, Math.floor(benkLengde / 600))

  // ── Ovnen ──
  const ovnFarge = 0x2b2d30
  const stein = 0x8c8a84
  if (bs.ovn === 'ved') {
    // Ildfast gulvplate og strålingsvern på veggen bak/ved ovnen.
    put({ navn: 'Gulvplate under ovn (stål/stein)', profil: '', mat: 'gulvplate-ovn', part: 'ovn', kategori: 'utstyr', gruppe: 'ovn', tre: false, farge: 0x55585c, stk: true, merknad: 'Ikke-brennbart underlag minst 300 mm foran ildstedets åpning og 150 mm til sidene (TEK17 § 11-9 / ovnens anvisning).' }, G(ox - ov.b / 2 - 150, yD, oz - ov.d / 2 - 60, ox + ov.b / 2 + 150, yD + 6, Math.min(zi1, oz + ov.d / 2 + 300)), [1, 0, 0])
    const vx = xi1 - 25
    put({ navn: 'Strålingsvern (vegg)', profil: '', mat: 'stralevern', part: 'ovn', kategori: 'utstyr', gruppe: 'ovn', tre: false, farge: 0x6c7075, m2: ((ov.d + 500) * 1500) / 1e6, merknad: 'Ikke-brennbar plate (f.eks. 2 × 12 mm kalsiumsilikat eller rustfri stålplate) med 25–30 mm luftspalte mot panelet, åpent i topp og bunn.' }, G(vx - 8, yD + 100, oz - ov.d / 2 - 250, vx, yD + 1600, oz + ov.d / 2 + 250), [0, 0, 1])
    // Ovnskropp, steinmagasin, dør og stein.
    // Glass teller 1,2 m³ per m² – store glassflater krever den større ovnen.
    const storOvn = !!inn.stramt && volumM3 + glassM2 * 1.2 > 16
    put({ navn: storOvn ? 'Vedfyrt badstuovn med steinmagasin (14–24 m³)' : OVN.ved.navn, profil: '', mat: storOvn ? 'badstueovn-ved-stor' : OVN.ved.mat, part: 'ovn', kategori: 'utstyr', gruppe: 'ovn', tre: false, farge: ovnFarge, stk: true, merknad: 'Velg en CE-merket ovn som passer rommets volum. Følg ovnens sikkerhetsavstander nøyaktig.' }, G(ox - ov.b / 2, yD + 6, oz - ov.d / 2, ox + ov.b / 2, yD + 6 + ov.h - 220, oz + ov.d / 2), [0, 1, 0])
    put({ navn: 'Steinmagasin (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0x3a3c40 }, G(ox - ov.b / 2 + 10, yD + 6 + ov.h - 220, oz - ov.d / 2 + 10, ox + ov.b / 2 - 10, yD + 6 + ov.h, oz + ov.d / 2 - 10), [0, 1, 0])
    for (let i = 0; i < 9; i++) {
      const sx = ox - ov.b / 2 + 60 + (i % 3) * ((ov.b - 120) / 2)
      const sz = oz - ov.d / 2 + 70 + Math.floor(i / 3) * ((ov.d - 140) / 2)
      put({ navn: 'Badstustein (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: stein - (i % 3) * 0x050505 }, { type: 'sylinder', c: [sx, yD + 6 + ov.h - 40, sz], h: 70, r: 55 + (i % 2) * 8, segs: 7 }, [0, 1, 0])
    }
    put({ navn: 'Ovnsdør med glass (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0x15171a }, G(ox - ov.b / 2 - 4, yD + 160, oz - 130, ox - ov.b / 2, yD + 380, oz + 130), [0, 0, 1])
    // Røykrør til himlingen, isolert pipe derfra og ut over taket.
    const r = 60
    const yOvnTopp = yD + 6 + ov.h - 220
    put({ navn: 'Røykrør Ø115 (stål)', profil: 'Ø115 mm', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0x2e3135, merknad: 'Følger ovnen / pipesettet.' }, { type: 'sylinder', c: [ox, yOvnTopp, oz], h: yHim - 150 - yOvnTopp, r, segs: 24 }, [0, 1, 0])
    const topp = k.takOverkantVerden(ox, oz) + 800
    put({ navn: 'Isolert stålpipe Ø115/200 med takgjennomføring', profil: 'Ø115/200 mm', mat: 'pipe-isolert', part: 'ovn', kategori: 'utstyr', gruppe: 'ovn', tre: false, farge: inn.stramt ? 0x2a2c2f : 0xb8bcc0, stk: true, merknad: `Ferdig pipesett (himlingsgjennomføring, takgjennomføring med beslag, gnistfanger). Minst 800 mm over takflaten. Avstand til brennbart etter pipeprodusentens anvisning.` }, { type: 'sylinder', c: [ox, yHim - 150, oz], h: topp - yHim + 150, r: 100, segs: 28 }, [0, 1, 0])
    put({ navn: 'Gnistfanger (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0x2e3135 }, { type: 'sylinder', c: [ox, topp, oz], h: 140, r: 115, segs: 28 }, [0, 1, 0])
    put({ navn: 'Himlingskrage (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0xb8bcc0 }, { type: 'sylinder', c: [ox, yHim - 6, oz], h: 6, r: 190, segs: 28 }, [0, 1, 0])
    pipe = { x: ox, z: oz, overTak: 800 }
  } else {
    const ex = xi1 - 40 // veggfeste
    put({ navn: OVN.el.navn, profil: '', mat: OVN.el.mat, part: 'ovn', kategori: 'utstyr', gruppe: 'ovn', tre: false, farge: ovnFarge, stk: true, merknad: 'Effekten velges etter rommets volum (se råd). Kobles til av elektriker på egen kurs.' }, G(ex - ov.d, yD + 120, oz - ov.b / 2, ex, yD + 120 + ov.h - 160, oz + ov.b / 2), [0, 1, 0])
    put({ navn: 'Steinmagasin (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0x3a3c40 }, G(ex - ov.d + 6, yD + 120 + ov.h - 160, oz - ov.b / 2 + 6, ex - 6, yD + 120 + ov.h, oz + ov.b / 2 - 6), [0, 1, 0])
    for (let i = 0; i < 6; i++) {
      const sz = oz - ov.b / 2 + 60 + (i % 3) * ((ov.b - 120) / 2)
      const sx = ex - ov.d / 2 + (Math.floor(i / 3) - 0.5) * 90
      put({ navn: 'Badstustein (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: stein }, { type: 'sylinder', c: [sx, yD + 120 + ov.h - 30, sz], h: 55, r: 45, segs: 7 }, [0, 1, 0])
    }
    put({ navn: 'Veggfeste (illustrasjon)', profil: '', mat: '', part: 'ovn', kategori: 'annet', gruppe: 'ovn', tre: false, farge: 0x55585c }, G(ex, yD + 200, oz - 120, xi1, yD + 560, oz + 120), [1, 0, 0])
  }
  for (let i = 0; i < (bs.ovn === 'ved' ? 3 : 2); i++) put({ navn: 'Badstustein, sekk 20 kg', profil: '', mat: 'badstustein', part: 'ovn', kategori: 'utstyr', gruppe: 'ovn', tre: false, farge: stein, stk: true, merknad: 'Peridotitt/olivindiabas. Mengde etter ovnens anvisning.' }, G(ox - 1, yD, oz - 1, ox + 1, yD + 1, oz + 1), [0, 1, 0])
  // Ovnsrekkverk mot benkene og døra (osp-lister).
  {
    const g = 90
    const zr = bs.ovn === 'el' ? oz - ov.b / 2 - g : oz - ov.d / 2 - g
    const xa = bs.ovn === 'el' ? xi1 - 40 - ov.d - g : ox - ov.b / 2 - g
    const yTop = yD + Math.min(900, bs.ovn === 'el' ? 120 + ov.h + 40 : ov.h + 60)
    put(liste('Ovnsrekkverk', 'Beskytter mot berøring. Minst 80 mm fra ovnen – eller det ovnen krever.'), G(xa, yTop - 90, zr - 28, xi1, yTop, zr), [1, 0, 0])
    put(liste('Ovnsrekkverk', 'Beskytter mot berøring. Minst 80 mm fra ovnen – eller det ovnen krever.'), G(xa, yTop - 400, zr - 28, xi1, yTop - 310, zr), [1, 0, 0])
    put(liste('Ovnsrekkverk', 'Side mot døra.'), G(xa - 28, yTop - 90, zr, xa, yTop, Math.min(zi1, zr + (bs.ovn === 'el' ? ov.b : ov.d) + 2 * g)), [0, 0, 1])
    put(liste('Ovnsrekkverk', 'Side mot døra.'), G(xa - 28, yTop - 400, zr, xa, yTop - 310, Math.min(zi1, zr + (bs.ovn === 'el' ? ov.b : ov.d) + 2 * g)), [0, 0, 1])
    put(ben('Ovnsrekkverk: stolpe', 'Skrus i gulvet og til panelet.'), G(xa - 28, yD, zr - 28, xa + 20, yTop, zr + 20), [0, 1, 0])
  }

  // ── Ventiler (Byggforsk 553.151: tilluft lavt ved ovnen, avtrekk høyt motsatt) ──
  const vent = (navn: string, c: V3, akse: V3, merknad: string) => {
    put({ navn: 'Ventil Ø100 (tilluft/avtrekk)', p: navn.includes('tilluft') ? 'ventil-tilluft' : 'ventil-avtrekk', profil: 'Ø100 mm', mat: 'ventil-100', part: 'innvendig', kategori: 'utstyr', gruppe: 'innvendig', tre: false, farge: 0xdedcd6, stk: true, merknad }, { type: 'sylinder', c, h: 14, r: 62, akse, segs: 24 }, akse)
  }
  vent('Ventil Ø100 (tilluft)', [xi1, yD + 300, Math.min(zi1 - 120, oz + (bs.ovn === 'el' ? ov.b : ov.d) / 2 + 160)], [-1, 0, 0], 'Lavt på veggen ved ovnen (under/bak ovnen for elektrisk ovn), gjennom veggen til det fri. Regulerbar.')
  vent('Ventil Ø100 (avtrekk)', [xi0, yD + overH + 600, zi0 + 260], [1, 0, 0], 'Høyt på veggen motsatt ovnen, over overbenken. Kan stenges mens badstuen varmes.')

  // ── Veranda ──
  let veranda: BadstueResultat['veranda']
  if (bs.veranda && bs.skilleX !== undefined) {
    const vx0 = bs.skilleX + SB / 2
    const vx1 = B / 2 - SB
    veranda = { bredde: Math.round(vx1 - vx0), dybde: Math.round(D) }
    // Benk langs bakveggen på verandaen.
    const vb = (navn: string, merknad: string): Meta => ({ navn, profil: '48 × 98 mm', mat: 'bjelke-48x98', part: 'veranda', kategori: 'utstyr', gruppe: 'benk', merknad })
    const yS = yD + 450
    const z0 = rz0 + 20
    const z1 = z0 + 450
    put(vb('Verandabenk: bærelist', 'Skrus til stenderne i bakveggen.'), G(vx0 + 20, yS - 28 - 98, z0, vx1 - 20, yS - 28, z0 + T), [1, 0, 0])
    put(vb('Verandabenk: fremkantrem', 'Bærer listene i fremkant.'), G(vx0 + 20, yS - 28 - 98, z1 - T, vx1 - 20, yS - 28, z1), [1, 0, 0])
    for (const x of [vx0 + 20, (vx0 + vx1) / 2 - T / 2, vx1 - 20 - T]) {
      put(vb('Verandabenk: ben', 'Står på gulvet.'), G(x, yD, z1 - T - 98, x + T, yS - 28 - 98, z1 - T), [0, 1, 0])
      put(vb('Verandabenk: tverrligger', 'Under listene.'), G(x, yS - 28 - 98, z0 + T, x + T, yS - 28, z1 - T), [0, 0, 1])
    }
    for (let i = 0; i < 5; i++) put({ ...liste('Verandabenk: liste', 'Skrus nedenfra.'), part: 'veranda' }, G(vx0 + 20, yS - 28, z0 + i * 92, vx1 - 20, yS, z0 + i * 92 + 82), [1, 0, 0])
    // Panel på verandaens innvegger (skilleveggen og bakveggen) – samme panel som inne.
    const vf: Flate[] = [
      { navn: 'Veranda bakvegg', akse: 'x', c: rz0, n: 1, a0: vx0, a1: vx1, hull: hullFor('bak', vx0, vx1), helt: true },
      { navn: 'Veranda skillevegg', akse: 'z', c: vx0, n: 1, a0: rz0, a1: rz1, hull: [], helt: false },
      { navn: 'Veranda høyre vegg', akse: 'z', c: vx1, n: -1, a0: rz0, a1: rz1, hull: hullFor('hoyre', rz0, rz1), helt: false },
    ]
    const yVTopp = yP - 2 * T
    for (const f of vf) {
      const pa0 = f.helt ? f.a0 : f.a0 + 24 + 19
      const pa1 = f.helt ? f.a1 : f.a1 - 24 - 19
      if (pa1 - pa0 < 100) continue
      for (let y = yD + 60; y + 48 <= yVTopp; y += 600) for (const [p, q, y0, y1] of kutt(pa0, pa1, y, y + 48, f.hull)) if (y1 - y0 > 47 && q - p > 80) put({ navn: 'Lekt (veranda)', profil: '23 × 48 mm', mat: 'lekt-23x48', part: 'veranda', kategori: 'innvendig', gruppe: 'innvendig' }, flatePrisme(f, rekt(p, q, y0, y1), 1, 24), aksVec(f))
      const n = Math.max(1, Math.ceil((pa1 - pa0) / 95))
      const bw = (pa1 - pa0) / n
      for (let i = 0; i < n; i++) for (const [s0, s1, y0, y1] of kutt(pa0 + i * bw, pa0 + (i + 1) * bw - 2, yD + 10, yVTopp, f.hull)) put({ navn: 'Verandapanel', profil: '19 × 98 mm', mat: 'bord-19x98', part: 'veranda', kategori: 'kledning', gruppe: 'innvendig', merknad: `${f.navn}: stående, beiset som kledningen.` }, flatePrisme(f, rekt(s0, s1, y0, y1), 24, 43), ey)
    }
  }

  // ── Kontrollmål ──
  const ovnX1 = bs.ovn === 'el' ? xi1 - 40 : ox + ov.b / 2
  const ovnZ0 = bs.ovn === 'el' ? oz - ov.b / 2 : oz - ov.d / 2
  const ovnZ1 = bs.ovn === 'el' ? oz + ov.b / 2 : oz + ov.d / 2
  const ovnTopp = bs.ovn === 'el' ? yD + 120 + ov.h : yD + 6 + ov.h
  const avstand = {
    benk: Math.round(ovnZ0 - zUnderF),
    vegg: Math.round(xi1 - ovnX1),
    himling: Math.round(yHim - ovnTopp),
    front: Math.round(zi1 - ovnZ1),
  }
  if (bs.ovn === 'ved' && avstand.benk < 200) advarsler.push(`Vedovnen står ${avstand.benk} mm fra underbenken. Kontroller ovnens sikkerhetsavstand – bruk strålingsskjerm eller øk dybden.`)
  if (innH < 1950) advarsler.push(`Innvendig takhøyde er bare ${innH} mm. Øk vegghøyden – 2 000–2 200 mm gir best varme over overbenken.`)
  if (volumM3 > 16 && bs.ovn === 'ved') k.merknader.push('Rommet er over 16 m³ – velg en større vedovn.')
  const regneVolumM3 = Math.round((volumM3 + glassM2 * 1.2) * 10) / 10
  // Listverk: taklist rundt himlingen, hjørnelister og foring/list rundt dør og vinduer i rommet.
  let rundtApninger = 0
  let glassApninger = 0
  for (const sd of ['front', 'bak', 'venstre', 'hoyre'])
    for (const h of apVerden(sd)) {
      if (h.o.blad !== 'vindu') continue
      glassApninger++
      const w = h.a1 - h.a0
      const ht = Math.min(h.o.toppAbs, yHim) - Math.max(yD, h.o.bunnAbs)
      const iRom = sd === 'front' || sd === 'bak' ? h.a0 < rx1 && h.a1 > rx0 : !(sd === 'hoyre' && bs.skilleX !== undefined)
      if (iRom) rundtApninger += h.o.vindu?.dor ? 2 * ht + w : 2 * (w + ht)
    }
  const listverkM = Math.round((2 * (innB + innD) + 4 * innH + rundtApninger) / 100) / 10
  void isoM2
  void folieM2
  return {
    ovn: bs.ovn,
    panel: bs.panel,
    innB: Math.round(innB),
    innD: Math.round(innD),
    innH: Math.round(innH),
    volumM3: Math.round(volumM3 * 10) / 10,
    gulvM2: Math.round((innB * innD) / 1e5) / 10,
    glassM2: Math.round(glassM2 * 10) / 10,
    regneVolumM3,
    benk: { over: overH, under: underH, lengde: Math.round(benkLengde), plasser },
    avstand,
    pipe,
    himlingY: Math.round(yHim),
    veranda,
    listverkM,
    glassApninger,
  }
}
