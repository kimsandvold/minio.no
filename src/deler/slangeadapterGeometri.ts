import type { Manifold, ManifoldToplevel, Vec3 } from 'manifold-3d'
import { delOpp, LINJE, linjelengde, riller, type Flate } from './merking'
import { ender, KONUS, lokkVarenummer, MAKS_MM, PASSFORM, STUSS, varenummer, VEGG, type AdapterConfig, type Ende, type EndeId } from './slangeadapter'

/**
 * Formen på slangeadapteren, som tette legemer klare for utskrift (mm, z opp).
 *
 * Alt er rør langs en bane: hver stasjon har et punkt, en retning i xz-planet og
 * en radius. Ytterformen og hulrommet bygges hver for seg og trekkes fra
 * hverandre med manifold-3d, som garanterer vanntett resultat også der tre rør
 * møtes. Hele modellen ligger symmetrisk om y = 0, så snittvisningen kutter der.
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
}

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

/** Radiene i en ende. `lop` er det frie løpet innenfor stussen. */
function radier(e: Ende, klaring: number) {
  if (e.side === 'utenpaa') {
    const inn = (e.d + klaring) / 2
    return { munnYtre: inn + VEGG, rotYtre: inn + VEGG, munnIndre: inn + KONUS / 2, rotIndre: inn, lop: e.d / 2 - 1.5 }
  }
  const ut = (e.d - klaring) / 2
  return { munnYtre: ut - KONUS / 2, rotYtre: ut, munnIndre: ut - VEGG, rotIndre: ut - VEGG, lop: ut - VEGG }
}
type Radier = ReturnType<typeof radier>

function profil(r: Radier): Profil[] {
  return [
    { s: 0, ytre: r.munnYtre, indre: r.munnIndre },
    { s: STUSS, ytre: r.rotYtre, indre: r.rotIndre },
    // 45° anslag som slangen stopper mot, og som kan skrives ut uten støtte.
    { s: STUSS + 1.5, ytre: r.rotYtre, indre: r.lop },
    { s: STUSS + KRAGE, ytre: r.lop + VEGG, indre: r.lop },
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

/** Flytter et punkt langs en retning. */
const langs = (x: number, z: number, v: number, s: number) => ({ x: x + Math.sin(v) * s, z: z + Math.cos(v) * s })

/** Hulrommet stikker litt ut av munningen, så snittet blir rent. */
const UTSTIKK = 1

/** Rett adapter og bend: én bane fra A til B. */
function enkel(w: ManifoldToplevel, a: Radier, b: Radier, vinkel: number) {
  const lengde = STUSS + KRAGE
  const storst = Math.max(a.lop, b.lop)
  // Maks ~40° overheng når løpet endrer diameter.
  const trengs = Math.max(6, Math.abs(a.lop - b.lop) * 1.3)
  const krum = vinkel ? Math.max(storst + VEGG + 6, trengs / vinkel) : 0
  const midt = vinkel ? krum * vinkel : trengs
  const delinger = vinkel ? Math.max(6, Math.round((vinkel * 180) / Math.PI / 4)) : 1

  const paaBue = (t: number) => {
    const v = vinkel * t
    return vinkel
      ? { x: krum * (1 - Math.cos(v)), z: lengde + krum * Math.sin(v), v }
      : { x: 0, z: lengde + midt * t, v: 0 }
  }
  const slutt = paaBue(1)
  const ytre: Stasjon[] = []
  const indre: Stasjon[] = []
  for (const p of profil(a)) {
    ytre.push({ x: 0, z: p.s, v: 0, r: p.ytre })
    indre.push({ x: 0, z: p.s === 0 ? -UTSTIKK : p.s, v: 0, r: p.indre })
  }
  for (let i = 1; i < delinger; i++) {
    const t = i / delinger
    const r = a.lop + (b.lop - a.lop) * t
    ytre.push({ ...paaBue(t), r: r + VEGG })
    indre.push({ ...paaBue(t), r })
  }
  for (const p of profil(b).reverse()) {
    const s = lengde - p.s
    ytre.push({ ...langs(slutt.x, slutt.z, slutt.v, s), v: slutt.v, r: p.ytre })
    indre.push({ ...langs(slutt.x, slutt.z, slutt.v, p.s === 0 ? s + UTSTIKK : s), v: slutt.v, r: p.indre })
  }
  const munn = langs(slutt.x, slutt.z, slutt.v, lengde)
  return {
    kropp: trekkFra(ror(w, ytre), ror(w, indre)),
    ut: [{ ...munn, v: slutt.v, r: b.munnYtre }],
  }
}

/** Fordeler: ett innløp, to eller tre utløp i vifte. */
function fordeler(w: ManifoldToplevel, a: Radier, utlop: Radier[]) {
  const vinkler = utlop.length === 3 ? [-Math.PI / 4, 0, Math.PI / 4] : [-Math.PI / 5, Math.PI / 5]
  const zj = STUSS + KRAGE + 4

  // Så langt ut må stussene begynne for at naboslangene skal gå klar av hverandre.
  const LUFT = 10
  let start = a.lop + VEGG + 4
  for (let i = 0; i < utlop.length; i++) {
    for (let j = i + 1; j < utlop.length; j++) {
      const t = vinkler[j] - vinkler[i]
      const ri = Math.max(utlop[i].munnYtre, utlop[i].rotYtre)
      const rj = Math.max(utlop[j].munnYtre, utlop[j].rotYtre)
      start = Math.max(start, (ri + rj * Math.cos(t) + LUFT) / Math.sin(t), (rj + ri * Math.cos(t) + LUFT) / Math.sin(t))
    }
  }
  for (const u of utlop) start = Math.max(start, Math.max(0, u.lop - a.lop) * 1.3 + 2)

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
  const ut = utlop.map((u, i) => {
    const v = vinkler[i]
    const r0 = Math.min(a.lop, u.lop)
    const total = start + KRAGE + STUSS
    const vekst = Math.max(1, (u.lop - r0) * 1.3)
    const paa = (s: number, r: number): Stasjon => ({ ...langs(0, zj, v, s), v, r })
    const y = [paa(0, r0 + VEGG), paa(vekst, u.lop + VEGG)]
    const n = [paa(0, r0), paa(vekst, u.lop)]
    for (const p of profil(u).reverse()) {
      y.push(paa(total - p.s, p.ytre))
      n.push(paa(p.s === 0 ? total + UTSTIKK : total - p.s, p.indre))
    }
    ytre.push(ror(w, y))
    indre.push(ror(w, n))
    return { ...langs(0, zj, v, total), v, r: u.munnYtre }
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

const GRADER = Math.PI / 180

/** Tegnhøyder som er store nok til å skrives ut og leses, største først. */
const HOYDER = [7, 6, 5, 4.5, 4, 3.5, 3]

const graver = (w: ManifoldToplevel, m: Manifold, linjer: string[], h: number, f: Flate) =>
  trekkFra(m, samle(w, riller(linjer, h, f).map((p) => hold(w.Manifold.hull(p)))))

/** Midten av en stuss, og vinkelen den peker i. */
interface Stuss { x: number; z: number; v: number; r: ReturnType<typeof radier> }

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

/** Nummeret rundt en stuss. Helst på forsiden; på smale rør får det gå lenger rundt. */
function merkStuss(w: ManifoldToplevel, m: Manifold, nr: string, f: Flate): Manifold | null {
  for (const bue of [170, 250, 330]) {
    for (const h of HOYDER) {
      let maks = nr.length
      while (maks > 0 && linjelengde(maks, h) > f.radius * bue * GRADER) maks--
      const linjer = delOpp(nr, maks)
      if (linjer && ((linjer.length - 1) * LINJE + 1.2) * h <= STUSS - 3) return graver(w, m, linjer, h, f)
    }
  }
  return null
}

/** Nummeret på den flate toppen av et lokk. */
function merkTopp(w: ManifoldToplevel, m: Manifold, nr: string, radius: number): Manifold | null {
  const f: Flate = { midt: [0, 0, 0], opp: [0, 1, 0], ut: [0, 0, -1], radius: 0 }
  for (const h of HOYDER) {
    for (let maks = nr.length; maks > 0; maks--) {
      const linjer = delOpp(nr, maks)
      if (!linjer) break
      const plass = linjer.every((l, i) => {
        const y = Math.abs((linjer.length - 1) / 2 - i) * LINJE * h + h * 0.6
        return Math.hypot(linjelengde(l.length, h) / 2, y) <= radius - 0.8
      })
      if (plass) return graver(w, m, linjer, h, f)
    }
  }
  return null
}

interface Byggvalg {
  /** Graver varenummeret. Tar litt tid, så visningen hopper over det mens man drar. */
  merk?: boolean
  segmenter?: number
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

function bygg(w: ManifoldToplevel, c: AdapterConfig, { merk = true, segmenter = 96, sjekk }: Byggvalg): AdapterModell {
  SEG = segmenter
  const { klaring } = PASSFORM[c.passform]
  const a = radier(c.a, klaring)
  const utEnder = ender(c).slice(1)
  const utRadier = utEnder.map((id) => radier(c[id], klaring))

  const { kropp: umerket, ut } =
    c.type === 'fordeler' ? fordeler(w, a, utRadier) : enkel(w, a, utRadier[0], c.type === 'bend' ? c.vinkel * GRADER : 0)

  const lokk = c.type === 'fordeler'
    ? utEnder.flatMap((id, i) => (c[id].lokk ? [{ id, ...blindlokk(w, c[id], utRadier[i]) }] : []))
    : []

  // Helst på en stuss som går utenpå: der er yttersiden fri. Ellers i en tapp –
  // nummeret er gravert ned, så det endrer ikke passformen der heller.
  const stusser: Stuss[] = [{ x: 0, z: STUSS / 2, v: 0, r: a }, ...ut.map((m, i) => ({ ...langs(m.x, m.z, m.v, -STUSS / 2), v: m.v, r: utRadier[i] }))]
  if (c.type !== 'fordeler' && c.a.side === 'inni' && c.b.side === 'utenpaa') stusser.reverse()
  // Måles før graveringen, så prisen ikke avhenger av hvor mange tegn nummeret har.
  const volum = umerket.volume() + lokk.reduce((sum, l) => sum + l.legeme.volume(), 0)
  // Et stort utløp kan dekke deler av innløpet. Da graveres det på et utløp i stedet.
  const fri = merk ? stusser.find((st) => c.type !== 'fordeler' || erFri(w, umerket, st)) : undefined
  const merketKropp = fri ? merkStuss(w, umerket, varenummer(c), {
    midt: [fri.x, 0, fri.z],
    opp: [Math.sin(fri.v), 0, Math.cos(fri.v)],
    ut: [0, -1, 0],
    radius: (fri.r.munnYtre + fri.r.rotYtre) / 2,
  }) : null
  const kropp = merketKropp ?? umerket
  let merket = !merk || merketKropp !== null
  if (merk) for (const l of lokk) {
    const m = merkTopp(w, l.legeme, lokkVarenummer(c, l.id), l.rand)
    if (m) l.legeme = m
    else merket = false
  }

  sjekk?.(kropp, lokk.map((l) => l.legeme))
  const { min, max } = kropp.boundingBox()
  const maal: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  return {
    kropp: lesUt(kropp),
    lokk: lokk.map((l) => ({ id: l.id, lengde: l.lengde, legeme: lesUt(l.legeme) })),
    munninger: [
      { id: 'a', pos: [0, 0, 0], retning: [0, 0, -1], radius: a.munnYtre },
      ...ut.map((m, i): Munning => ({
        id: utEnder[i],
        pos: [m.x, 0, m.z],
        retning: [Math.sin(m.v), 0, Math.cos(m.v)],
        radius: m.r,
      })),
    ],
    maal,
    volum,
    passer: maal.every((m) => m <= MAKS_MM),
    merket,
  }
}
