import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d'
import { lagMerke, riller, type Flate, type Merke } from './merking'
import { endekode, ender, erSkjot, KONUS, retningFor, stigningFor, lokkVarenummer, MAKS_MM, PASSFORM, PLASS, STUSS, vinkelFor, varenummer, VEGG, type AdapterConfig, type Ende, type EndeId, type Passform } from './slangeadapter'

/**
 * Formen på slangeadapteren, som tette legemer klare for utskrift (mm, z opp).
 *
 * Alt er rør langs en bane: hver stasjon har et punkt, en retning i xz-planet og
 * en radius. Ytterformen og hulrommet bygges hver for seg og trekkes fra
 * hverandre med manifold-3d, som garanterer vanntett resultat også der flere rør
 * møtes. Snittvisningen kutter ved y = 0, midt gjennom innløpet.
 */

interface Stasjon {
  x: number
  z: number
  /** Retningen, i radianer fra +z mot +x. */
  v: number
  r: number
}

/** Ett punkt på et endestykke: avstand fra munningen, ytre og indre radius. */
interface Profil { s: number; ytre: number; indre: number }

export interface Munning {
  id: EndeId
  pos: Vec3
  /** Ut av åpningen. */
  retning: Vec3
  radius: number
}

/** Ferdig legeme som rene tall – lever videre etter at motorens minne er frigjort. */
export interface Legeme {
  /** x, y, z per hjørne. */
  punkter: Float32Array
  trekanter: Uint32Array
  bunn: number
}

export interface AdapterModell {
  kropp: Legeme
  lokk: Array<{ id: EndeId; legeme: Legeme; lengde: number }>
  munninger: Munning[]
  /** Ytre mål for kroppen, i mm. */
  maal: Vec3
  /** Samlet volum med lokk, mm³. */
  volum: number
  /** Får kroppen plass i skriveren? */
  passer: boolean
  /** Usann når varenummeret ikke fikk plass på alle delene. */
  merket: boolean
  /** Sann når logoen og minio.no også fikk plass på alle delene. */
  medLogo: boolean
}

const GRADER = Math.PI / 180

/** Kanter rundt et rør. Settes per bygg: 96 på skjermen, flere i utskriftsfila. */
let SEG = 96

/**
 * Legemene ligger i WebAssembly-minnet og ryddes ikke av nettleseren. Uten
 * eksplisitt frigjøring går det fullt etter noen hundre endringer, så alt som
 * lages underveis registreres her og slettes når modellen er lest ut.
 */
let iBruk: Manifold[] = []
const hold = (m: Manifold): Manifold => {
  iBruk.push(m)
  return m
}
const trekkFra = (a: Manifold, b: Manifold) => hold(a.subtract(b))
const kuppel = (w: ManifoldToplevel, r: number, z: number) =>
  hold(hold(hold(w.Manifold.sphere(r, { segments: SEG })).trimByPlane([0, 0, 1], 0)).translate([0, 0, z]))
const samle = (w: ManifoldToplevel, m: Manifold[]) => hold(w.Manifold.union(m))

function lesUt(m: Manifold): Legeme {
  const { vertProperties, triVerts, numProp } = m.getMesh()
  const antall = vertProperties.length / numProp
  const punkter = new Float32Array(antall * 3)
  for (let i = 0; i < antall; i++) for (let k = 0; k < 3; k++) punkter[i * 3 + k] = vertProperties[i * numProp + k]
  return { punkter, trekanter: new Uint32Array(triVerts), bunn: m.boundingBox().min[2] }
}
/** Overgangen fra stussen til det frie løpet. */
const KRAGE = 4
/** Kanten slangen stopper mot når den tres utenpå. 45° på begge sider, så den kan skrives ut begge veier. */
const KANT = 1.6

/**
 * Skrå innføring ytterst, 0,4 mm inn og 0,8 mm opp: delen er lett å få på, og første
 * lag kan flyte litt ut uten å stjele av målet.
 */
const FAS = { inn: 0.4, opp: 0.8 }

/** Radiene i en ende. `lop` er det frie løpet innenfor stussen. */
function radier(e: Ende, passform: Passform) {
  const { klaring, gjenger } = PASSFORM[passform]
  if (e.side === 'gjenger') {
    const inn = (e.d + gjenger) / 2
    return { munnYtre: inn + VEGG, rotYtre: inn + VEGG, munnIndre: inn, rotIndre: inn, lop: e.d / 2 - 1.5, kant: false, fas: false }
  }
  if (e.side === 'utenpaa') {
    const inn = (e.d + klaring) / 2
    return { munnYtre: inn + VEGG, rotYtre: inn + VEGG, munnIndre: inn + KONUS / 2, rotIndre: inn, lop: e.d / 2 - 1.5, kant: false, fas: true }
  }
  const ut = (e.d - klaring) / 2
  return { munnYtre: ut - KONUS / 2, rotYtre: ut, munnIndre: ut - VEGG, rotIndre: ut - VEGG, lop: ut - VEGG, kant: true, fas: true }
}
type Radier = ReturnType<typeof radier>

/** Diametrene på den ferdige delen, i mm: ytterst i munningen, innerst i stussen, og det trangeste løpet. */
export function ferdigeMaal(c: AdapterConfig, id: EndeId): { munn: number; rot: number; lop: number } {
  const r = radier(c[id], c.passform)
  const ute = c[id].side === 'inni'
  return { munn: 2 * (ute ? r.munnYtre : r.munnIndre), rot: 2 * (ute ? r.rotYtre : r.rotIndre), lop: 2 * r.lop }
}

function profil(r: Radier, vegg = VEGG): Profil[] {
  if (r.kant) {
    return [
      { s: 0, ytre: r.munnYtre - FAS.inn, indre: r.munnIndre },
      { s: FAS.opp, ytre: r.munnYtre, indre: r.munnIndre },
      { s: STUSS, ytre: r.rotYtre, indre: r.rotIndre },
      { s: STUSS + KANT, ytre: r.rotYtre + KANT, indre: r.lop },
      { s: STUSS + KRAGE - KANT, ytre: r.rotYtre + KANT, indre: r.lop },
      { s: STUSS + KRAGE, ytre: r.lop + vegg, indre: r.lop },
    ]
  }
  return [
    // Hulrommet begynner UTSTIKK foran munningen, så skråningen forlenges dit.
    { s: 0, ytre: r.munnYtre, indre: r.munnIndre + (r.fas ? (FAS.inn * (FAS.opp + UTSTIKK)) / FAS.opp : 0) },
    { s: FAS.opp, ytre: r.munnYtre, indre: r.munnIndre },
    { s: STUSS, ytre: r.rotYtre, indre: r.rotIndre },
    // 45° anslag som slangen stopper mot, og som kan skrives ut uten støtte.
    { s: STUSS + 1.5, ytre: r.rotYtre, indre: r.lop },
    { s: STUSS + KRAGE, ytre: r.lop + vegg, indre: r.lop },
  ]
}

/** Lukket rør gjennom stasjonene. */
function ror(w: ManifoldToplevel, st: Stasjon[]): Manifold {
  const punkter = new Float32Array((st.length * SEG + 2) * 3)
  const tri: number[] = []
  st.forEach((p, i) => {
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2
      const u = Math.cos(a) * p.r
      punkter.set([p.x + u * Math.cos(p.v), Math.sin(a) * p.r, p.z - u * Math.sin(p.v)], (i * SEG + j) * 3)
    }
  })
  const bunn = st.length * SEG
  const topp = bunn + 1
  const siste = st[st.length - 1]
  punkter.set([st[0].x, 0, st[0].z], bunn * 3)
  punkter.set([siste.x, 0, siste.z], topp * 3)
  for (let j = 0; j < SEG; j++) {
    const k = (j + 1) % SEG
    for (let i = 0; i < st.length - 1; i++) {
      const a = i * SEG + j, b = i * SEG + k, c = a + SEG, d = b + SEG
      tri.push(a, b, d, a, d, c)
    }
    const o = (st.length - 1) * SEG
    tri.push(bunn, k, j, topp, o + j, o + k)
  }
  return hold(new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: punkter, triVerts: new Uint32Array(tri) })))
}

/**
 * Gjengene en riflet slange skrus inn i: en rygg som følger dalen mellom rillene.
 * Flankene er 45°, så de kan skrives ut uten støtte begge veier. Ryggen vokser fram
 * fra munningen, så slangen er lett å få på plass.
 */
function gjenger(w: ManifoldToplevel, e: Ende, r: Radier, { x, z, v }: Omit<Stuss, 'r'>): Manifold {
  const p = stigningFor(e)
  const hoyde = Math.min(1.5, Math.max(0.6, p * 0.22))
  const topp = p * 0.15
  const vei = retningFor(e) === 'hoyre' ? -1 : 1
  const fra = 0.5, til = STUSS + 0.5
  const n = Math.ceil((til - fra) / Math.min(0.5, p / 14))
  const punkter = new Float32Array((n + 1) * SEG * 2 * 3)
  const tri: number[] = []
  for (let i = 0; i <= n; i++) {
    const s = fra + ((til - fra) * i) / n
    for (let j = 0; j < SEG; j++) {
      const runde = j / SEG
      // Avstanden til midten av nærmeste rygg, målt langs røret.
      const fase = s / p + vei * runde
      const d = Math.abs(fase - Math.round(fase)) * p
      const rygg = Math.min(hoyde, Math.max(0, hoyde + topp / 2 - d)) * Math.min(1, (s - fra) / (p * 0.6))
      const cos = Math.cos(runde * Math.PI * 2), sin = Math.sin(runde * Math.PI * 2)
      // Yttersiden ligger inne i veggen, så ryggen blir ett med den.
      for (const [lag, rad] of [[0, r.rotIndre + 1], [1, r.rotIndre + 0.02 - rygg]]) punkter.set([cos * rad, sin * rad, s - STUSS / 2], (lag * (n + 1) * SEG + i * SEG + j) * 3)
    }
  }
  const o = (n + 1) * SEG
  for (let j = 0; j < SEG; j++) {
    const k = (j + 1) % SEG
    for (let i = 0; i < n; i++) {
      const a = i * SEG + j, b = i * SEG + k, c = a + SEG, d = b + SEG
      tri.push(a, b, d, a, d, c, o + a, o + d, o + b, o + a, o + c, o + d)
    }
    const t = n * SEG
    tri.push(j, o + j, o + k, j, o + k, k, t + j, t + k, o + t + k, t + j, o + t + k, o + t + j)
  }
  const hylse = hold(new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: punkter, triVerts: new Uint32Array(tri) })))
  return hold(hold(hylse.rotate([0, v / GRADER, 0])).translate([x, 0, z]))
}

/** Flytter et punkt langs en retning. */
const langs = (x: number, z: number, v: number, s: number) => ({ x: x + Math.sin(v) * s, z: z + Math.cos(v) * s })

/** Hulrommet stikker litt ut av munningen, så snittet blir rent. */
const UTSTIKK = 1

/** Rett adapter og bend: én bane fra A til B. */
function enkel(w: ManifoldToplevel, a: Radier, b: Radier, vinkel: number, skjot: boolean) {
  const lengde = STUSS + KRAGE
  const storst = Math.max(a.lop, b.lop)
  // Maks ~40° overheng når løpet endrer diameter. I et bend gjelder det innersiden,
  // der veien er kortest – ellers blir veggen tynn og overhenget bratt akkurat der.
  const trengs = Math.max(6, Math.abs(a.lop - b.lop) * 1.3)
  const krum = vinkel ? storst + VEGG + Math.max(6, trengs / vinkel) : 0
  const midt = vinkel ? krum * vinkel : trengs
  const delinger = vinkel ? Math.max(6, Math.round((vinkel * 180) / Math.PI / 4)) : 1

  const paaBue = (t: number) => {
    const v = vinkel * t
    return vinkel
      ? { x: krum * (1 - Math.cos(v)), z: lengde + krum * Math.sin(v), v }
      : { x: 0, z: lengde + midt * t, v: 0 }
  }
  const slutt = paaBue(1)
  // På skrå må veggen måle mer på tvers av røret for å være like tykk rett gjennom.
  // Et skjøtestykke får én bred kant i stedet for to smale tett i tett.
  const skraa = (skjot && a.kant ? VEGG + KANT : VEGG) * Math.hypot(1, (a.lop - b.lop) / (vinkel ? (krum - storst) * vinkel : midt))
  const ytre: Stasjon[] = []
  const indre: Stasjon[] = []
  for (const p of profil(a, skraa)) {
    ytre.push({ x: 0, z: p.s, v: 0, r: p.ytre })
    indre.push({ x: 0, z: p.s === 0 ? -UTSTIKK : p.s, v: 0, r: p.indre })
  }
  for (let i = 1; i < delinger; i++) {
    const t = i / delinger
    const r = a.lop + (b.lop - a.lop) * t
    ytre.push({ ...paaBue(t), r: r + skraa })
    indre.push({ ...paaBue(t), r })
  }
  for (const p of profil(b, skraa).reverse()) {
    const s = lengde - p.s
    ytre.push({ ...langs(slutt.x, slutt.z, slutt.v, s), v: slutt.v, r: p.ytre })
    indre.push({ ...langs(slutt.x, slutt.z, slutt.v, p.s === 0 ? s + UTSTIKK : s), v: slutt.v, r: p.indre })
  }
  const munn = langs(slutt.x, slutt.z, slutt.v, lengde)
  return {
    kropp: trekkFra(ror(w, ytre), ror(w, indre)),
    ut: [{ ...munn, v: slutt.v, r: b.munnYtre, dreid: 0 }],
  }
}

/** Flens: platetykkelse, avrunding og skruehull (4,5 mm, forsenket). */
export const PLATE = { tykk: 5, hjorne: 8, fot: 3, skrue: 2.25, hode: 4.5 }

/** Rør på en kvadratisk plate. Plata ligger ned på byggeplata, så alt skrives ut uten støtte. */
function flens(w: ManifoldToplevel, a: Radier) {
  const { tykk, hjorne, fot, skrue, hode } = PLATE
  const topp = tykk + fot + 3 + KRAGE + STUSS
  const ro = Math.max(a.lop + VEGG + fot, a.munnYtre, a.rotYtre)
  const hull = ro + 5
  const hjorner = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => [x * hull, y * hull] as const)
  const sylinder = (h: number, r0: number, r1: number, x: number, y: number, z: number) =>
    hold(hold(w.Manifold.cylinder(h, r0, r1, SEG)).translate([x, y, z]))
  const paa = (z: number, r: number): Stasjon => ({ x: 0, z, v: 0, r })
  const ned = profil(a).reverse()
  const ytre = ror(w, [paa(0, a.lop + VEGG + fot), paa(tykk, a.lop + VEGG + fot), paa(tykk + fot, a.lop + VEGG), ...ned.map((p) => paa(topp - p.s, p.ytre))])
  const indre = ror(w, [paa(-UTSTIKK, a.lop), ...ned.map((p) => paa(p.s === 0 ? topp + UTSTIKK : topp - p.s, p.indre))])
  const plate = hold(w.Manifold.hull(hjorner.map(([x, y]) => sylinder(tykk, hjorne, hjorne, x, y, 0))))
  const skruer = hjorner.flatMap(([x, y]) => [
    sylinder(tykk + 2, skrue, skrue, x, y, -1),
    sylinder(hode - skrue + 0.01, skrue, hode, x, y, tykk - (hode - skrue)),
  ])
  return { kropp: trekkFra(samle(w, [plate, ytre]), samle(w, [indre, ...skruer])), topp }
}

/** En åpning: punktet og retningen i sitt eget plan, og hvor mye planet er dreid om innløpet (grader). */
interface Aapning extends Stasjon { dreid: number }

/** Sideutløpene forlater innløpet i 45°. Det gir luften en myk vei, og skrives ut uten støtte. */
const UTGANG = Math.PI / 4
/** Plass mellom naboer, til slangene og lokkene. */
const LUFT = 10

/** Korteste avstand mellom to linjestykker i rommet. */
function avstand(p: Vec3, q: Vec3, r: Vec3, s: Vec3): number {
  const min = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const prikk = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const klem = (n: number) => Math.min(1, Math.max(0, n))
  const u = min(q, p), v = min(s, r), w = min(p, r)
  const a = prikk(u, u), b = prikk(u, v), e = prikk(v, v), c = prikk(u, w), f = prikk(v, w)
  const n = a * e - b * b
  let t1 = n > 1e-9 ? klem((b * f - c * e) / n) : 0
  let t2 = (b * t1 + f) / e
  if (t2 < 0 || t2 > 1) { t2 = klem(t2); t1 = klem((b * t2 - c) / a) }
  return Math.hypot(...w.map((x, i) => x + u[i] * t1 - v[i] * t2))
}

interface Utlop { r: Radier; /** Uten verdi: på toppen. */ side?: { retning: number; dreid: number } }

/**
 * Fordeler: ett innløp, og utløp på toppen og rundt siden. Et sideutløp går ut i 45° og
 * svinger så i en myk bue dit kunden vil ha det: fremover som på en eksosmanifold, på
 * skrå eller rett ut. Alle løp har full åpning hele veien.
 */
function fordeler(w: ManifoldToplevel, a: Radier, utlop: Utlop[]) {
  const zj = STUSS + KRAGE + 4
  const ytterst = (r: Radier) => Math.max(r.munnYtre, r.rotYtre)
  const LENGDE = KRAGE + STUSS

  /** Veien til utløpet: rett ut `l` mm, og så buen. Gir også der stussen begynner. */
  const vei = ({ r, side }: Utlop, l: number) => {
    const fra = side ? UTGANG : 0
    const til = side ? side.retning * GRADER : 0
    const krum = r.lop * 1.5 + VEGG + 2
    const ut: Array<Omit<Stasjon, 'r'>> = []
    const start = { ...langs(0, zj, fra, l), v: fra }
    const n = Math.ceil(Math.abs(til - fra) / (4 * GRADER))
    const fortegn = Math.sign(til - fra)
    for (let i = 1; i <= n; i++) {
      const v = fra + ((til - fra) * i) / n
      ut.push({ x: start.x + fortegn * krum * (Math.cos(fra) - Math.cos(v)), z: start.z + fortegn * krum * (Math.sin(v) - Math.sin(fra)), v })
    }
    return { start, bue: ut, rot: ut[ut.length - 1] ?? start }
  }
  const iRom = (x: number, z: number, dreid: number): Vec3 => [x * Math.cos(dreid * GRADER), x * Math.sin(dreid * GRADER), z]

  // Hvor langt ut må utløpene før stussene, slangene og lokkene går klar av hverandre og av slangen på innløpet?
  const SLANGE = 60
  const gaarKlar = (l: number) => {
    const linjer = utlop.map((u) => {
      const { rot } = vei(u, l)
      const ende = langs(rot.x, rot.z, rot.v, LENGDE + SLANGE)
      const d = u.side?.dreid ?? 0
      return { fra: iRom(rot.x, rot.z, d), til: iRom(ende.x, ende.z, d), r: ytterst(u.r) }
    })
    linjer.push({ fra: [0, 0, zj - KRAGE], til: [0, 0, -SLANGE], r: ytterst(a) })
    return linjer.every((p, i) => linjer.slice(i + 1).every((q) => avstand(p.fra, p.til, q.fra, q.til) >= p.r + q.r + LUFT))
  }
  /** Munningen mot innløpet er litt videre enn løpet, så luften ikke møter en skarp kant. */
  const trakt = (r: Radier) => ({ r0: Math.min(a.lop, r.lop * 1.2), slutt: Math.max(a.lop * 0.7 + r.lop * 0.6, (r.lop - a.lop) * 1.3 + 1) })
  let l = Math.max(a.lop + VEGG + 4, ...utlop.map((u) => trakt(u.r).slutt + 1))
  while (!gaarKlar(l) && l < 400) l += 1

  const stamme = profil(a)
  const ytre: Manifold[] = [
    ror(w, [...stamme.map((p) => ({ x: 0, z: p.s, v: 0, r: p.ytre })), { x: 0, z: zj, v: 0, r: a.lop + VEGG }]),
    kuppel(w, a.lop + VEGG, zj),
  ]
  const indre: Manifold[] = [
    ror(w, [
      ...stamme.map((p) => ({ x: 0, z: p.s === 0 ? -UTSTIKK : p.s, v: 0, r: p.indre })),
      { x: 0, z: zj + 0.1, v: 0, r: a.lop },
    ]),
    kuppel(w, a.lop, zj),
  ]
  const ut = utlop.map((u): Aapning => {
    const { start, bue, rot } = vei(u, l)
    const dreid = u.side?.dreid ?? 0
    const { r0, slutt } = trakt(u.r)
    const fra = start.v
    const inn: Stasjon[] = [
      { x: 0, z: zj, v: fra, r: r0 },
      { ...langs(0, zj, fra, slutt * 0.4), v: fra, r: r0 + (u.r.lop - r0) * 0.15 },
      { ...langs(0, zj, fra, slutt), v: fra, r: u.r.lop },
      ...(l > slutt + 0.5 && bue.length ? [{ ...start, r: u.r.lop }] : []),
      ...bue.slice(0, -1).map((b) => ({ ...b, r: u.r.lop })),
    ]
    const y = inn.map((s) => ({ ...s, r: s.r + VEGG }))
    const n = [...inn]
    for (const p of profil(u.r).reverse()) {
      const s = LENGDE - p.s
      y.push({ ...langs(rot.x, rot.z, rot.v, s), v: rot.v, r: p.ytre })
      n.push({ ...langs(rot.x, rot.z, rot.v, p.s === 0 ? s + UTSTIKK : s), v: rot.v, r: p.indre })
    }
    const drei = (m: Manifold) => (dreid ? hold(m.rotate([0, 0, dreid])) : m)
    ytre.push(drei(ror(w, y)))
    indre.push(drei(ror(w, n)))
    return { ...langs(rot.x, rot.z, rot.v, LENGDE), v: rot.v, r: u.r.munnYtre, dreid }
  })
  return { kropp: trekkFra(samle(w, ytre), samle(w, indre)), ut }
}

/** Hvor langt blindlokket går inn i eller utenpå stussen. */
const LOKK_DYBDE = 14
const LOKK_TOPP = 3

/** Blindlokk. Ligger med den flate toppen på byggeplata (z = 0). */
function blindlokk(w: ManifoldToplevel, e: Ende, r: Radier) {
  const lengde = LOKK_TOPP + LOKK_DYBDE
  const rett = (stasjoner: Array<[number, number]>) => ror(w, stasjoner.map(([z, rad]) => ({ x: 0, z, v: 0, r: rad })))
  const andel = (KONUS / 2) * (LOKK_DYBDE / STUSS)
  let ytre: Manifold
  let hul: Manifold
  let rand: number
  if (e.side === 'utenpaa') {
    // Åpningen er en hylse – lokket er en propp inni den.
    rand = r.munnYtre
    const ved = r.munnIndre - 0.1
    ytre = samle(w, [rett([[0, rand], [LOKK_TOPP, rand]]), rett([[LOKK_TOPP - 0.5, ved], [lengde, ved - andel]])])
    hul = rett([[LOKK_TOPP, ved - 2], [lengde + 1, ved - andel - 2]])
  } else {
    // Åpningen er en tapp – lokket er en hette utenpå den.
    const ved = r.munnYtre + 0.1
    rand = ved + andel + VEGG
    ytre = rett([[0, rand], [lengde, rand]])
    hul = rett([[LOKK_TOPP, ved], [lengde + 1, ved + andel]])
  }
  // Liten flik å dra i.
  const flik = hold(hold(w.Manifold.cube([14, 14, LOKK_TOPP], true)).translate([rand + 4, 0, LOKK_TOPP / 2]))
  return { legeme: trekkFra(samle(w, [ytre, flik]), hul), lengde, rand }
}


type Merket = Merke & { legeme: Manifold }
const graver = (w: ManifoldToplevel, m: Manifold, merke: Merke, f: Flate): Merket => ({
  ...merke,
  legeme: trekkFra(m, samle(w, riller(merke.blokker, f).map((p) => hold(w.Manifold.hull(p))))),
})

/** Midten av en stuss, og vinkelen den peker i. */
interface Stuss { x: number; z: number; v: number; r: Radier; dreid?: number }

/** Er det luft rett utenfor stussen hele veien rundt, eller går et annet rør inn i den? */
function erFri(w: ManifoldToplevel, m: Manifold, { x, z, v, r }: Stuss): boolean {
  const ytre = Math.max(r.munnYtre, r.rotYtre)
  const h = STUSS - 3
  const ring = trekkFra(
    hold(w.Manifold.cylinder(h, ytre + 1.2, ytre + 1.2, SEG, true)),
    hold(w.Manifold.cylinder(h + 2, ytre + 0.05, ytre + 0.05, SEG, true)),
  )
  const plassert = hold(hold(ring.rotate([0, v / GRADER, 0])).translate([x, 0, z]))
  return hold(m.intersect(plassert)).volume() < 0.01
}

/** Merket rundt en stuss. Helst på forsiden; på smale rør får det gå lenger rundt. */
function merkStuss(w: ManifoldToplevel, m: Manifold, nr: string, f: Flate): Merket | null {
  let best: Merke | null = null
  const poeng = (x: Merke | null) => (x ? 1 + Number(x.adresse) + Number(x.logo) : 0)
  for (const bue of [150, 250, 330]) {
    const merke = lagMerke(nr, (blokker) =>
      blokker[0].y + blokker[0].h / 2 <= (STUSS - 3) / 2 && blokker.every((b) => b.b <= f.radius * bue * GRADER))
    if (poeng(merke) > poeng(best)) best = merke
  }
  return best && graver(w, m, best, f)
}

/** Merket på den flate toppen av et lokk. */
function merkTopp(w: ManifoldToplevel, m: Manifold, nr: string, radius: number): Merket | null {
  const merke = lagMerke(nr, (blokker) => blokker.every((b) => Math.hypot(b.b / 2, Math.abs(b.y) + b.h / 2) <= radius - 0.8))
  return merke && graver(w, m, merke, { midt: [0, 0, 0], opp: [0, 1, 0], ut: [0, 0, -1], radius: 0 })
}

/** Bare stussen, i alle tre passformene, med målet og passformen gravert: «U50-N». Munningen ligger ned, som på en ferdig adapter. */
export function byggPassprover(w: ManifoldToplevel, e: Ende, segmenter = 96): Array<{ nr: string; legeme: Legeme }> {
  SEG = segmenter
  try {
    return (['tett', 'normal', 'los'] as const).map((p) => {
      const r = radier(e, p)
      const nr = `${endekode(e)}-${{ tett: 'S', normal: 'N', los: 'L' }[p]}`
      const st = profil(r).filter((x) => x.s <= STUSS)
      const glatt = trekkFra(
        ror(w, st.map((x) => ({ x: 0, z: x.s, v: 0, r: x.ytre }))),
        ror(w, st.map((x) => ({ x: 0, z: x.s === 0 ? -UTSTIKK : x.s === STUSS ? STUSS + UTSTIKK : x.s, v: 0, r: x.indre }))),
      )
      const ring = e.side === 'gjenger' ? samle(w, [glatt, hold(gjenger(w, e, r, { x: 0, z: STUSS / 2, v: 0 }).trimByPlane([0, 0, -1], -STUSS))]) : glatt
      const merket = merkStuss(w, ring, nr, { midt: [0, 0, STUSS / 2], opp: [0, 0, 1], ut: [0, -1, 0], radius: (r.munnYtre + r.rotYtre) / 2 })
      return { nr, legeme: lesUt(hold((merket?.legeme ?? ring).simplify(0.001))) }
    })
  } finally {
    for (const m of iBruk) m.delete()
    iBruk = []
  }
}

interface Byggvalg {
  /** Graver logo, adresse og varenummer. Tar litt tid, så visningen hopper over det mens man drar. */
  merk?: boolean
  segmenter?: number
  /** Slår sammen ørsmå splinter fra graveringen. For utskriftsfila; på skjermen gir det ujevn skygge. */
  rens?: boolean
  /** Til testing: legemene før minnet frigjøres. */
  sjekk?: (kropp: Manifold, lokk: Manifold[]) => void
}

export function byggAdapter(w: ManifoldToplevel, c: AdapterConfig, valg: Byggvalg = {}): AdapterModell {
  try {
    return bygg(w, c, valg)
  } finally {
    for (const m of iBruk) m.delete()
    iBruk = []
  }
}

function bygg(w: ManifoldToplevel, c: AdapterConfig, { merk = true, segmenter = 96, rens = false, sjekk }: Byggvalg): AdapterModell {
  SEG = segmenter
  const a = radier(c.a, c.passform)
  const utEnder = ender(c).slice(1)
  const utRadier = utEnder.map((id) => radier(c[id], c.passform))

  const plate = c.type === 'flens' ? flens(w, a) : null
  const { kropp: glatt, ut } = plate
    ? { kropp: plate.kropp, ut: [] }
    : c.type === 'fordeler' ? fordeler(w, a, utEnder.map((id, i) => ({ r: utRadier[i], side: id === 'b' ? undefined : { retning: vinkelFor(c[id]), dreid: PLASS[id as 'c'].grader } }))) : enkel(w, a, utRadier[0], c.type === 'bend' ? c.vinkel * GRADER : 0, erSkjot(c))

  const lokk = c.type === 'fordeler'
    ? utEnder.flatMap((id, i) => (c[id].lokk ? [{ id, ...blindlokk(w, c[id], utRadier[i]) }] : []))
    : []

  // Helst på en stuss som går utenpå: der er yttersiden fri. Ellers i en tapp –
  // nummeret er gravert ned, så det endrer ikke passformen der heller.
  const stusser: Stuss[] = [{ x: 0, z: (plate ? plate.topp - STUSS / 2 : STUSS / 2), v: 0, r: a }, ...ut.map((m, i) => ({ ...langs(m.x, m.z, m.v, -STUSS / 2), v: m.v, r: utRadier[i], dreid: m.dreid }))]
  // `v` peker ut av utløpene, men inn i innløpet; på flensen er det motsatt. Gjengene starter alltid i munningen.
  const skrudd = ender(c).flatMap((id, i) => (c[id].side === 'gjenger'
    ? [hold(gjenger(w, c[id], stusser[i].r, { ...stusser[i], v: stusser[i].v + (i > 0 || plate ? Math.PI : 0) }).rotate([0, 0, stusser[i].dreid ?? 0]))]
    : []))
  const umerket = skrudd.length ? samle(w, [glatt, ...skrudd]) : glatt
  if (stusser.length === 2 && c.a.side === 'inni' && c.b.side === 'utenpaa') stusser.reverse()
  // Måles før graveringen, så prisen ikke avhenger av hvor mange tegn nummeret har.
  const volum = umerket.volume() + lokk.reduce((sum, l) => sum + l.legeme.volume(), 0)
  // Et stort utløp kan dekke deler av innløpet. Da graveres det på et utløp i stedet.
  // Merket leses forfra, så det må stå på et rør som ligger i planet.
  const iPlanet = stusser.filter((st) => Math.abs(st.dreid ?? 0) !== 90).map((st) => (st.dreid ? { ...st, x: -st.x, v: -st.v } : st))
  const fri = merk ? iPlanet.find((st) => c.type !== 'fordeler' || erFri(w, umerket, st)) : undefined
  const merketKropp = fri ? merkStuss(w, umerket, varenummer(c), {
    midt: [fri.x, 0, fri.z],
    opp: [Math.sin(fri.v), 0, Math.cos(fri.v)],
    ut: [0, -1, 0],
    radius: (fri.r.munnYtre + fri.r.rotYtre) / 2,
  }) : null
  const kropp = merketKropp?.legeme ?? umerket
  let merket = !merk || merketKropp !== null
  let medLogo = Boolean(merketKropp?.logo)
  if (merk) for (const l of lokk) {
    const m = merkTopp(w, l.legeme, lokkVarenummer(c, l.id), l.rand)
    if (m) l.legeme = m.legeme
    else merket = false
    medLogo &&= Boolean(m?.logo)
  }

  // Høyst 0,001 mm – mer ville flatet ut sirkelen.
  const ut3d = (m: Manifold) => lesUt(rens ? hold(m.simplify(0.001)) : m)

  sjekk?.(kropp, lokk.map((l) => l.legeme))
  const { min, max } = kropp.boundingBox()
  const maal: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  return {
    kropp: ut3d(kropp),
    lokk: lokk.map((l) => ({ id: l.id, lengde: l.lengde, legeme: ut3d(l.legeme) })),
    munninger: [
      { id: 'a', pos: [0, 0, plate?.topp ?? 0], retning: [0, 0, plate ? 1 : -1], radius: a.munnYtre },
      ...ut.map((m, i): Munning => ({
        id: utEnder[i],
        pos: [m.x * Math.cos(m.dreid * GRADER), m.x * Math.sin(m.dreid * GRADER), m.z],
        retning: [Math.sin(m.v) * Math.cos(m.dreid * GRADER), Math.sin(m.v) * Math.sin(m.dreid * GRADER), Math.cos(m.v)],
        radius: m.r,
      })),
    ],
    maal,
    volum,
    passer: maal.every((m) => m <= MAKS_MM),
    merket,
    medLogo,
  }
}
