/**
 * Strektegninger i aksonometri fra 3D-modellen – monteringsheftets
 * illustrasjoner (IKEA-stil): hvite flater med svarte konturer, delene som
 * monteres i steget uthevet og trukket ut med piler, resten dempet.
 *
 * Hver del (Del3D, trekanter i verdens-mm) deles i plane flater (trekanter med
 * samme plan). Flatens kontur er randkantene i gruppen – innvendige kanter
 * mellom trekanter i samme plan forsvinner, så bare ekte kanter tegnes.
 * Synlighet: baksideflater fjernes, og delene tegnes bakfra og fram
 * (malerens algoritme) med dekkende fyll.
 *
 * Gir også delens største flate i sitt eget plan (mm) – til maler i full
 * størrelse.
 */
import type { Flate } from './plan-flate'
import type { Del3D } from './plan-modell'

export type V3 = [number, number, number]
type P = [number, number]

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// ── Flater ──────────────────────────────────────────────────────────────

export interface Flate3D {
  n: V3
  /** Konturer i verdens-mm; første er ytterkonturen, resten er hull. */
  loops: V3[][]
  areal: number
  c: V3
}

const flateCache = new WeakMap<Del3D, Flate3D[]>()

/** Plane flater i en del, største først. */
export function flaterFor(d: Del3D): Flate3D[] {
  const hit = flateCache.get(d)
  if (hit) return hit
  const t = d.tri
  const grupper = new Map<string, { n: V3; tris: number[]; areal: number }>()
  for (let k = 0; k < t.length; k += 9) {
    const a: V3 = [t[k], t[k + 1], t[k + 2]]
    const b: V3 = [t[k + 3], t[k + 4], t[k + 5]]
    const c: V3 = [t[k + 6], t[k + 7], t[k + 8]]
    const cr = cross(sub(b, a), sub(c, a))
    const l = len(cr)
    if (l < 1e-6) continue
    const n: V3 = [cr[0] / l, cr[1] / l, cr[2] / l]
    const off = dot(n, a)
    const key = `${Math.round(n[0] * 300)}|${Math.round(n[1] * 300)}|${Math.round(n[2] * 300)}|${Math.round(off * 2)}`
    const g = grupper.get(key) ?? { n, tris: [], areal: 0 }
    g.tris.push(k)
    g.areal += l / 2
    grupper.set(key, g)
  }
  const q = (x: number, y: number, z: number) => `${Math.round(x * 20)},${Math.round(y * 20)},${Math.round(z * 20)}`
  const ut: Flate3D[] = []
  for (const g of grupper.values()) {
    // Randkanter: kanter som bare én trekant i gruppen har.
    const teller = new Map<string, number>()
    const rettet: Array<{ a: string; b: string; pa: V3; pb: V3 }> = []
    for (const k of g.tris) {
      const v: V3[] = [[t[k], t[k + 1], t[k + 2]], [t[k + 3], t[k + 4], t[k + 5]], [t[k + 6], t[k + 7], t[k + 8]]]
      for (let i = 0; i < 3; i++) {
        const pa = v[i]
        const pb = v[(i + 1) % 3]
        const ka = q(...pa)
        const kb = q(...pb)
        if (ka === kb) continue
        const nk = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
        teller.set(nk, (teller.get(nk) ?? 0) + 1)
        rettet.push({ a: ka, b: kb, pa, pb })
      }
    }
    const fra = new Map<string, Array<{ b: string; pb: V3; brukt: boolean }>>()
    for (const e of rettet) {
      const nk = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`
      if (teller.get(nk) !== 1) continue
      const l = fra.get(e.a) ?? []
      l.push({ b: e.b, pb: e.pb, brukt: false })
      fra.set(e.a, l)
    }
    const loops: V3[][] = []
    for (const [start, liste] of fra) {
      for (const e0 of liste) {
        if (e0.brukt) continue
        e0.brukt = true
        const loop: V3[] = [e0.pb]
        let cur = e0.b
        let vakt = 0
        while (cur !== start && vakt++ < 5000) {
          const neste = (fra.get(cur) ?? []).find((e) => !e.brukt)
          if (!neste) break
          neste.brukt = true
          loop.push(neste.pb)
          cur = neste.b
        }
        if (loop.length >= 3) loops.push(forenkle(loop))
      }
    }
    if (!loops.length) continue
    // Ytterkonturen er den med størst areal i planet.
    const ar = (l: V3[]) => {
      let s: V3 = [0, 0, 0]
      for (let i = 0; i < l.length; i++) s = add(s, cross(l[i], l[(i + 1) % l.length]))
      return Math.abs(dot(s, g.n)) / 2
    }
    loops.sort((a, b) => ar(b) - ar(a))
    const c = loops[0].reduce((s, p) => add(s, p, 1 / loops[0].length), [0, 0, 0] as V3)
    ut.push({ n: g.n, loops, areal: g.areal, c })
  }
  ut.sort((a, b) => b.areal - a.areal)
  flateCache.set(d, ut)
  return ut
}

/** Fjerner punkter som ligger på en rett linje mellom naboene. */
function forenkle(l: V3[]): V3[] {
  if (l.length <= 3) return l
  const ut: V3[] = []
  for (let i = 0; i < l.length; i++) {
    const a = l[(i + l.length - 1) % l.length]
    const b = l[i]
    const c = l[(i + 1) % l.length]
    const u = sub(b, a)
    const v = sub(c, b)
    const s = len(cross(u, v)) / ((len(u) * len(v)) || 1)
    if (s > 0.004) ut.push(b)
  }
  return ut.length >= 3 ? ut : l
}

// ── Mal i full størrelse ───────────────────────────────────────────────

export interface MalOmriss {
  /** Ytterkontur i mm, u langs delens lengdeakse, v på tvers (origo nede til venstre). */
  ytre: P[]
  hull: Array<{ pts: P[]; c: P; r: number }>
  bredde: number
  hoyde: number
  /** Ikke et rektangel, eller har hull – dvs. en mal er til hjelp. */
  formet: boolean
}

/** Delens største flate, foldet ut i sitt eget plan (mm). */
export function malFor(d: Del3D): MalOmriss | null {
  const fl = flaterFor(d)[0]
  if (!fl) return null
  const n = fl.n
  let u: V3 = d.akse ? norm(sub(d.akse, [n[0] * dot(d.akse, n), n[1] * dot(d.akse, n), n[2] * dot(d.akse, n)])) : [0, 0, 0]
  if (len(u) < 0.5 || !Number.isFinite(u[0])) {
    const ref: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    u = norm(cross(ref, n))
  }
  const v = cross(n, u)
  const p2 = (p: V3): P => [dot(p, u), dot(p, v)]
  const ytre0 = fl.loops[0].map(p2)
  const xs = ytre0.map((p) => p[0])
  const ys = ytre0.map((p) => p[1])
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const flytt = (p: P): P => [p[0] - x0, p[1] - y0]
  const ytre = ytre0.map(flytt)
  const hull = fl.loops.slice(1).map((l) => {
    const pts = l.map(p2).map(flytt)
    const c: P = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
    const r = pts.reduce((s, p) => s + Math.hypot(p[0] - c[0], p[1] - c[1]), 0) / pts.length
    return { pts, c, r }
  })
  const bredde = Math.max(...xs) - x0
  const hoyde = Math.max(...ys) - y0
  // Rektangel: 4 hjørner som alle ligger på rammen.
  // Formet = hull, buer (mange punkter) eller skrå kanter lengre enn små avfasinger.
  const skraa = ytre.some((p, i) => {
    const q = ytre[(i + 1) % ytre.length]
    const dx = Math.abs(q[0] - p[0])
    const dy = Math.abs(q[1] - p[1])
    return dx > 0.5 && dy > 0.5 && Math.hypot(dx, dy) > 15
  })
  return { ytre, hull, bredde, hoyde, formet: hull.length > 0 || ytre.length > 8 || skraa }
}

/**
 * Beskjærer en for lang mal langs lengdeaksen (u) til området med skrå kanter
 * og hull, pluss en margin. Resten av delen er rett og måles opp fra
 * kapplista. Gir null om formene i seg selv er lengre enn `maksU`.
 */
export function beskjaerMal(m: MalOmriss, maksU: number, margin = 18): (MalOmriss & { fra: number; til: number; lengde: number }) | null {
  const n = m.ytre.length
  const fu: number[] = []
  for (let i = 0; i < n; i++) {
    const a = m.ytre[(i + n - 1) % n]
    const b = m.ytre[i]
    const c = m.ytre[(i + 1) % n]
    const v1: P = [a[0] - b[0], a[1] - b[1]]
    const v2: P = [c[0] - b[0], c[1] - b[1]]
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) * Math.hypot(...v2)) || 1)
    if (Math.abs(cos) > 0.03) fu.push(b[0]) // ikke rett hjørne
  }
  for (const h of m.hull) fu.push(h.c[0] - h.r, h.c[0] + h.r)
  if (!fu.length) return null
  let fra = Math.max(0, Math.min(...fu) - margin)
  let til = Math.min(m.bredde, Math.max(...fu) + margin)
  if (til - fra > maksU) return null
  // Fyll ut til maks lengde mot den enden som allerede er tatt med.
  if (fra < 1) til = Math.min(m.bredde, Math.max(til, maksU * 0.6))
  else if (til > m.bredde - 1) fra = Math.max(0, Math.min(fra, m.bredde - maksU * 0.6))
  const klipp = (pts: P[], grense: number, behold: (x: number) => boolean): P[] => {
    const ut: P[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const ia = behold(a[0])
      const ib = behold(b[0])
      if (ia) ut.push(a)
      if (ia !== ib) {
        const t = (grense - a[0]) / (b[0] - a[0])
        ut.push([grense, a[1] + (b[1] - a[1]) * t])
      }
    }
    return ut
  }
  let ytre = klipp(m.ytre, fra, (x) => x >= fra - 1e-6)
  ytre = klipp(ytre, til, (x) => x <= til + 1e-6)
  const flytt = (p: P): P => [p[0] - fra, p[1]]
  return {
    ytre: ytre.map(flytt),
    hull: m.hull.filter((h) => h.c[0] - h.r >= fra && h.c[0] + h.r <= til).map((h) => ({ pts: h.pts.map(flytt), c: flytt(h.c), r: h.r })),
    bredde: til - fra,
    hoyde: m.hoyde,
    formet: true,
    fra,
    til,
    lengde: m.bredde,
  }
}

// ── Projeksjon og tegning ───────────────────────────────────────────────

export interface Kamera { R: V3; U: V3; V: V3 }

/** Kamera fra høyre foran og litt ovenfra (gir tre synlige sider av en kasse). */
export function kamera(yaw = 32, pitch = 24): Kamera {
  const a = (yaw * Math.PI) / 180
  const p = (pitch * Math.PI) / 180
  const V: V3 = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]
  const R = norm(cross([0, 1, 0], V))
  const U = cross(V, R)
  return { R, U, V }
}

export type IsoStil = 'normal' | 'dempet' | 'ny'

export interface IsoDel {
  d: Del3D
  stil: IsoStil
  /** Forskyvning i verdens-mm (sprengskisse). */
  flytt?: V3
}

export interface Utsnitt { skala: number; cx: number; cy: number }

const STIL: Record<IsoStil, { fyll: string; strek: string; bredde: number }> = {
  normal: { fyll: '#ffffff', strek: '#1b1d21', bredde: 0.22 },
  dempet: { fyll: '#f3f2ef', strek: '#a3a8ae', bredde: 0.16 },
  ny: { fyll: '#fdf4ee', strek: '#1b1d21', bredde: 0.3 },
}

export function projiser(k: Kamera, p: V3): [number, number, number] {
  return [dot(p, k.R), -dot(p, k.U), dot(p, k.V)]
}

function senter(d: Del3D): V3 {
  return [(d.min[0] + d.max[0]) / 2, (d.min[1] + d.max[1]) / 2, (d.min[2] + d.max[2]) / 2]
}

/** 2D-utstrekning (kamera-mm) for delene, med forskyvning. */
export function isoGrenser(deler: IsoDel[], k: Kamera): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const { d, flytt } of deler) {
    for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) for (let iz = 0; iz < 2; iz++) {
      const p: V3 = [ix ? d.max[0] : d.min[0], iy ? d.max[1] : d.min[1], iz ? d.max[2] : d.min[2]]
      const [x, y] = projiser(k, flytt ? add(p, flytt) : p)
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    }
  }
  return [x0, y0, x1, y1]
}

/** Utsnitt som får delene inn i rammen (sentrert). */
export function tilpass(deler: IsoDel[], k: Kamera, w: number, h: number, maksSkala = Infinity): Utsnitt {
  const [x0, y0, x1, y1] = isoGrenser(deler, k)
  const skala = Math.min(maksSkala, (w * 0.94) / Math.max(1, x1 - x0), (h * 0.94) / Math.max(1, y1 - y0))
  return { skala, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
}

export interface IsoOpts {
  kamera?: Kamera
  utsnitt?: Utsnitt
  /** Bokstavbobler (posisjonsmerker) – én per merke. */
  merkeFor?: (d: Del3D) => string | undefined
  /** Bobler bare for disse delene (standard: de uthevede). */
  bobleFor?: (d: IsoDel) => boolean
  piler?: boolean
}

/**
 * Tegner delene i rammen. Returnerer projeksjonen (til egne påskrifter).
 */
/**
 * Retter rekkefølgen der midtpunktet lurer oss (en høy stolpe bak en lav kasse):
 * er to deler skilt av et plan langs en akse, tegnes den på betrakterens side sist.
 */
function dybderekke(deler: IsoDel[], V: V3): IsoDel[] {
  if (deler.length > 400) return deler
  const boks = deler.map(({ d, flytt: f = [0, 0, 0] }) => ({ lo: add(d.min, f), hi: add(d.max, f) }))
  const foran = (a: number, b: number) => [0, 1, 2].some((i) => Math.abs(V[i]) > 0.02 && (V[i] > 0 ? boks[a].lo[i] >= boks[b].hi[i] - 1 : boks[a].hi[i] <= boks[b].lo[i] + 1))
  const ut: IsoDel[] = []
  const sett = new Set<number>()
  const tegn = (i: number) => {
    if (sett.has(i)) return
    sett.add(i)
    for (let j = 0; j < deler.length; j++) if (!sett.has(j) && foran(i, j) && !foran(j, i)) tegn(j)
    ut.push(deler[i])
  }
  deler.forEach((_, i) => tegn(i))
  return ut
}

export function tegnIso(f: Flate, deler: IsoDel[], ramme: { x: number; y: number; w: number; h: number }, opts: IsoOpts = {}): (p: V3) => [number, number] {
  const k = opts.kamera ?? kamera()
  const u = opts.utsnitt ?? tilpass(deler, k, ramme.w, ramme.h)
  const mx = ramme.x + ramme.w / 2
  const my = ramme.y + ramme.h / 2
  const til = (p: V3): [number, number] => {
    const [x, y] = projiser(k, p)
    return [mx + (x - u.cx) * u.skala, my + (y - u.cy) * u.skala]
  }
  // Bakfra og fram: delens midtpunkt langs synsretningen.
  const sortert = [...deler].sort((a, b) => dot(add(senter(a.d), a.flytt ?? [0, 0, 0]), k.V) - dot(add(senter(b.d), b.flytt ?? [0, 0, 0]), k.V))
  for (const del of dybderekke(sortert, k.V)) {
    const st = STIL[del.stil]
    const metall = !del.d.tre && /plate|beslag|sink|kobber/i.test(`${del.d.navn} ${del.d.profil}`)
    const fyll = metall && del.stil !== 'dempet' ? '#eef0f2' : st.fyll
    const fl = flaterFor(del.d)
      .filter((x) => dot(x.n, k.V) > 0.02)
      .sort((a, b) => dot(a.c, k.V) - dot(b.c, k.V))
    const fx = del.flytt
    const pt = (p: V3) => til(fx ? add(p, fx) : p)
    const storst = flaterFor(del.d)[0]?.areal ?? 0
    const mange = flaterFor(del.d).length > 14
    for (const x of fl) {
      // Små fasetter på krumme flater (hullkant, avrundinger): bare fyll, ingen kontur.
      const fasett = mange && x.areal < storst * 0.03
      f.poly(x.loops[0].map(pt), true, { fyll, strek: fasett ? fyll : st.strek, bredde: fasett ? 0.08 : st.bredde, ende: 'round' })
      for (const h of x.loops.slice(1)) f.poly(h.map(pt), true, { fyll: del.stil === 'dempet' ? '#8d9299' : '#2b2d31', strek: st.strek, bredde: st.bredde })
    }
  }
  // Piler: én per retning, fra de uttrukne delene mot plassen de skal på.
  if (opts.piler !== false) {
    const grupper = new Map<string, { flytt: V3; c: V3; n: number }>()
    for (const del of deler) {
      if (!del.flytt || len(del.flytt) < 1) continue
      const key = del.flytt.map((x) => Math.round(x)).join(',')
      const g = grupper.get(key) ?? { flytt: del.flytt, c: [0, 0, 0] as V3, n: 0 }
      g.c = add(g.c, senter(del.d))
      g.n++
      grupper.set(key, g)
    }
    for (const g of grupper.values()) {
      const c: V3 = [g.c[0] / g.n, g.c[1] / g.n, g.c[2] / g.n]
      pil(f, til(add(c, g.flytt, 0.72)), til(add(c, g.flytt, 0.18)))
    }
  }
  // Bokstavbobler.
  if (opts.merkeFor) {
    const vis = opts.bobleFor ?? ((d: IsoDel) => d.stil === 'ny')
    const sett = new Set<string>()
    const plassert: Array<[number, number]> = []
    const midt: [number, number] = [mx, my]
    for (const del of [...deler].reverse()) {
      if (!vis(del)) continue
      const m = opts.merkeFor(del.d)
      if (!m || sett.has(m)) continue
      sett.add(m)
      // Anker på den største synlige flaten.
      const fl = flaterFor(del.d).find((x) => dot(x.n, k.V) > 0.15) ?? flaterFor(del.d)[0]
      if (!fl) continue
      const anker = til(del.flytt ? add(fl.c, del.flytt) : fl.c)
      let dx = anker[0] - midt[0]
      let dy = anker[1] - midt[1]
      const l = Math.hypot(dx, dy) || 1
      dx /= l; dy /= l
      if (l < 2) { dx = -0.7; dy = -0.7 }
      // Prøv plasser langs retningen ut fra midten, så til sidene, til boblen er fri.
      const inne = (q: [number, number]): [number, number] => [Math.min(ramme.x + ramme.w - 4, Math.max(ramme.x + 4, q[0])), Math.min(ramme.y + ramme.h - 4, Math.max(ramme.y + 4, q[1]))]
      let b: [number, number] = inne([anker[0] + dx * 11, anker[1] + dy * 11])
      const fri = (q: [number, number]) => !plassert.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 8.5)
      if (!fri(b)) {
        for (const ut of [11, 18]) {
          const kand = [0, 9, -9, 18, -18].map((sd) => inne([anker[0] + dx * ut - dy * sd, anker[1] + dy * ut + dx * sd]))
          const ok = kand.find(fri)
          if (ok) { b = ok; break }
        }
      }
      plassert.push(b)
      f.strek(anker[0], anker[1], b[0], b[1], { bredde: 0.18, strek: '#1b1d21' })
      f.sirkel(anker[0], anker[1], 0.55, { strek: null, fyll: '#1b1d21' })
      boble(f, b[0], b[1], m)
    }
  }
  return til
}

export function boble(f: Flate, x: number, y: number, merke: string, r = 3.4) {
  f.sirkel(x, y, r, { bredde: 0.3, strek: '#1b1d21', fyll: '#ffffff' })
  f.tekst(merke, x, y + 0.1, { str: r * 2.5, vekt: 'bold', juster: 'center', grunnlinje: 'middle' })
}

export function pil(f: Flate, a: [number, number], b: [number, number], farge = '#b5481c') {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = Math.hypot(dx, dy)
  if (l < 3) return
  const ux = dx / l
  const uy = dy / l
  const spiss = 2.6
  const bx = b[0] - ux * spiss
  const by = b[1] - uy * spiss
  f.strek(a[0], a[1], bx, by, { bredde: 0.45, strek: farge, ende: 'round' })
  f.poly([b, [bx - uy * 1.3, by + ux * 1.3], [bx + uy * 1.3, by - ux * 1.3]], true, { strek: null, fyll: farge })
}

/**
 * Forslag til uttrekk for en del som monteres: bort fra modellens midte langs
 * den dominerende aksen (tak og deler høyt oppe løftes rett opp).
 */
export function uttrekk(d: Del3D, alle: Del3D[], mengde = 0.45): V3 {
  const x0 = Math.min(...alle.map((a) => a.min[0])), x1 = Math.max(...alle.map((a) => a.max[0]))
  const y0 = Math.min(...alle.map((a) => a.min[1])), y1 = Math.max(...alle.map((a) => a.max[1]))
  const z0 = Math.min(...alle.map((a) => a.min[2])), z1 = Math.max(...alle.map((a) => a.max[2]))
  const c = senter(d)
  const m: V3 = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]
  const size = Math.max(x1 - x0, y1 - y0, z1 - z0)
  const L = Math.max(30, size * mengde)
  const rel = sub(c, m)
  const hx = (x1 - x0) / 2 || 1, hy = (y1 - y0) / 2 || 1, hz = (z1 - z0) / 2 || 1
  const r: V3 = [rel[0] / hx, rel[1] / hy, rel[2] / hz]
  if (r[1] > 0.45 || /tak|spon|møne|mone|plate/i.test(d.part + d.navn)) return [0, L, 0]
  const ax = Math.abs(r[0]), ay = Math.abs(r[1]), az = Math.abs(r[2])
  if (ax >= ay && ax >= az && ax > 0.2) return [Math.sign(r[0]) * L, 0, 0]
  if (az >= ay && az > 0.2) return [0, 0, Math.sign(r[2]) * L]
  return [0, r[1] < 0 ? -L * 0.8 : L * 0.8, 0]
}
