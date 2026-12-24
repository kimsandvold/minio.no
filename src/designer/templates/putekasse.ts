import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Bom, BuildOptions, KapplisteDel, ProductTemplate } from '../types'
import type { BomLinePlan, HefteInfo, KapplisteDelPlan, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg, TRESLAG } from '../materials'
import { PRISER } from '../priser'
import { rundOppKapp } from '../geometri'
import { lagKappeplan } from '../plan-kapp'
import { kappCm, lagMatFabrikk, stegTilTekst, type V3 } from './smaa-felles'
import { niPris } from './fuglekasse'
import { B, FLATER, LAGER, P48, P98, PPE, T, delGeom, rekt, type Del } from './hagebenk'
import { PUTE, VIRKE, kapplisteAv, raadMobel, ytreMaal } from './hagemobel'

/**
 * Putekasse i samme serie som hagesofaen: rette gavler i 48 × 98 med liggende
 * bord imellom.
 *
 * Spiler alene slipper vannet rett ned på putene. Derfor er lokket en 12 mm
 * kryssfinerplate med gummiduk (EPDM) under spilene, og veggene har vindtett,
 * diffusjonsåpen duk bak bordene. Spilene på lokket ligger på tvers, så vannet
 * renner ut mellom dem, og høyere knotter bak gir fallet. Bunnen har åpne
 * fuger, så fukt slipper ut. Alle kapp er rette.
 *
 * ÉN KILDE: `geo(c)` gir 3D, kappliste, skruer og materialliste. Mål i cm.
 */
export interface PutekasseConfig {
  modell: string // 'lav' | 'hoy'
  lengde: number
  sete: string // 'spiler' | 'terrasse'
  apent: boolean // bare visning
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; nivaa: number; nivaaNavn: string; pris: number; note: string; timer: number; rader: Record<string, number> }> = {
  lav: { navn: 'Putekasse, lav', kort: 'Lav', nivaa: 2, nivaaNavn: 'Litt øvet', pris: 149, note: 'For putene til en hagesofa.', timer: 9, rader: { spiler: 6, terrasse: 4 } },
  hoy: { navn: 'Putekasse, høy', kort: 'Høy', nivaa: 2, nivaaNavn: 'Litt øvet', pris: 199, note: 'For putene til hjørnesofaen.', timer: 11, rader: { spiler: 9, terrasse: 6 } },
}
const modellAv = (c: PutekasseConfig) => MODELLER[c.modell] ?? MODELLER.lav
const flateAv = (c: PutekasseConfig) => (c.sete === 'terrasse' ? FLATER.terrasse : FLATER.spiler)

/** Spilene på lokket er tynnere enn i veggene (samme bredde), så lokket blir lettere å løfte. */
const lokkFlate = (c: PutekasseConfig) => (c.sete === 'terrasse' ? FLATER.terrasse : { ...FLATER.spiler, t: 2.3, profil: '23 × 73 mm' })

/** Klaring under kassen. */
const Y0 = 5
/** Fri dybde mellom lektene: seteputa er 60 cm. */
const DYBDE = 61.5
/** Kryssfineren i lokket, og hvor langt den og spilene stikker ut foran og på sidene. */
const PLATE = 1.2
const PLATE_UT = 1
const LOKK_UT = 2.5
/** Lokklektene går klar av topplekten når lokket svinger. */
const LOKKLEKT_KLAR = 1.5

const X: V3 = [1, 0, 0]
const Y: V3 = [0, 1, 0]
const Z: V3 = [0, 0, 1]

interface Pute { O: V3; b: number; d: number }
interface Geo { deler: Del[]; puter: Pute[]; L: number; D: number; yT: number; Lx: number; H: number; rader: number; bunn: number; spiler: number; lekter: number; midt: number; plass: { seter: number; rygger: number } }

/** Puter til hvor mange sitteplasser? Setene stables først, ryggputene oppå. */
function plassTil(Lx: number, H: number): { seter: number; rygger: number } {
  const s = Math.floor(Lx / PUTE.b)
  const r = Math.floor(Lx / 40)
  let ut = { seter: 0, rygger: 0 }
  for (let k = 1; k <= 8; k++) {
    // Fra fire plasser er det en hjørnesofa, med én ekstra ryggpute i hjørnet.
    const rygger = k >= 4 ? k + 1 : k
    // Putene er myke – 15 mm klemmes lett.
    if ((Math.ceil(k / s) + Math.ceil(rygger / r)) * PUTE.t <= H + 1.5) ut = { seter: k, rygger }
  }
  return ut
}

function geo(c: PutekasseConfig): Geo {
  const fl = flateAv(c)
  const { t, b, fuge } = fl
  const L = c.lengde
  const Li = L - 2 * T
  const D = DYBDE + 2 * (t + T)
  const zf = D / 2
  const n = modellAv(c).rader[c.sete === 'terrasse' ? 'terrasse' : 'spiler']
  const yT = Y0 + n * b + (n - 1) * fuge
  const Lx = Li - 2 * t // innvendig
  const yB = Y0 + T + t // overkant bunn
  const H = yT - T - yB
  const deler: Del[] = []
  const iZY = (z0: number, z1: number, y0: number, y1: number, x: number, tykk: number) => ({ pts: rekt(z0, z1, y0, y1), tykk, U: Z, V: Y, W: X, O: [x, 0, 0] as V3 })
  const langs = (x0: number, x1: number, y0: number, y1: number, z: number, tykk: number) => ({ pts: rekt(x0, x1, y0, y1), tykk, U: X, V: Y, W: Z, O: [0, 0, z] as V3, akse: X, lengde: x1 - x0 })

  // Gavler: to bein og et toppstykke, med bordene på innsiden.
  for (const [e, s] of [['v', -1], ['h', 1]] as const) {
    const x0 = s < 0 ? -L / 2 : L / 2 - T
    for (const [f, z] of [['f', zf - B], ['b', -zf]] as const) deler.push({ navn: 'Bein', part: 'bein', pid: `bein-${e}-${f}`, profil: P98, lengde: yT, ...iZY(z, z + B, 0, yT, x0, T), akse: Y, ut: [s, 0, f === 'f' ? 0.6 : -0.6] })
    deler.push({ navn: 'Toppstykke', part: 'bein', pid: `topp-${e}`, profil: P98, lengde: D - 2 * B, ...iZY(-zf + B, zf - B, yT - B, yT, x0, T), akse: Z, ut: [s, 0.5, 0] })
    const xg = s < 0 ? -Li / 2 : Li / 2 - t
    for (let i = 0; i < n; i++) {
      const y = Y0 + i * (b + fuge)
      deler.push({ navn: `Gavl${fl.ental.toLowerCase()}`, part: 'vegg', pid: `gavl-${e}-${i}`, profil: fl.profil, lengde: 2 * (zf - t), ...iZY(-zf + t, zf - t, y, y + b, xg, t), akse: Z, ut: [s, 0, 0] })
    }
    const xl = s < 0 ? -Lx / 2 : Lx / 2 - T
    deler.push({ navn: 'Bæreplank', part: 'ramme', pid: `baere-${e}`, profil: P98, lengde: 2 * (zf - t), ...iZY(-zf + t, zf - t, Y0, Y0 + B, xl, T), akse: Z, ut: [s, 0, 0] })
    for (const [f, z] of [['f', zf - t - T], ['b', -zf + t]] as const) deler.push({ navn: 'Hjørnelekt', part: 'ramme', pid: `hjorne-${e}-${f}`, profil: P48, lengde: yT - T - Y0 - B, ...iZY(z, z + T, Y0 + B, yT - T, xl, T), akse: Y, ut: [s, 0, 0] })
  }

  // Bunn- og topplekter, bunnbord og midtlekter.
  const midt = Lx > 100 ? 1 : 0
  for (const [f, z, r] of [['f', zf - t - T, 1], ['b', -zf + t, -1]] as const) {
    deler.push({ navn: 'Bunnlekt', part: 'ramme', pid: `bunnlekt-${f}`, profil: P48, ...langs(-Lx / 2 + T, Lx / 2 - T, Y0, Y0 + T, z, T), ut: [0, 0, r] })
    deler.push({ navn: 'Topplekt', part: 'ramme', pid: `topplekt-${f}`, profil: P48, ...langs(-Lx / 2, Lx / 2, yT - T, yT, z, T), ut: [0, 0.4, r] })
    if (midt) deler.push({ navn: 'Midtlekt', part: 'ramme', pid: `midtlekt-${f}`, profil: P48, lengde: yT - T - yB, ...iZY(z, z + T, yB, yT - T, -T / 2, T), akse: Y, ut: [0, 0, r] })
    for (let i = 0; i < n; i++) {
      const y = Y0 + i * (b + fuge)
      deler.push({ navn: `Vegg${fl.ental.toLowerCase()}`, part: 'vegg', pid: `vegg-${f}-${i}`, profil: fl.profil, ...langs(-Li / 2 + 0.2, Li / 2 - 0.2, y, y + b, r > 0 ? zf - t : -zf, t), ut: [0, 0, r] })
    }
  }
  // Oddetall, så midtlekta står på et bord.
  const Lb = Lx - 2 * T
  let bunn = Math.floor((Lb - 0.6 + 0.8) / (b + 0.8))
  if (bunn % 2 === 0) bunn -= 1
  const fb = (Lb - bunn * b) / (bunn + 1)
  for (let i = 0; i < bunn; i++) deler.push({ navn: `Bunn${fl.ental.toLowerCase()}`, part: 'bunn', pid: `bunn-${i}`, profil: fl.profil, lengde: 2 * (zf - t), ...iZY(-zf + t, zf - t, Y0 + T, yB, -Lb / 2 + fb + i * (b + fb), b), akse: Z, ut: [0, -0.6, 0] })

  // Lokk: plate med duk, spiler på tvers over og lekter under.
  const W = L + 2 * LOKK_UT
  const spiler = Math.round((W + fuge) / (b + fuge))
  const fs = (W - spiler * b) / (spiler - 1)
  const yP = yT + PLATE
  const lf = lokkFlate(c)
  deler.push({ navn: 'Lokkplate', part: 'lokk', pid: 'plate-0', profil: `12 × ${Math.round((D + PLATE_UT) * 10)} mm`, pts: rekt(-zf, zf + PLATE_UT, yT, yP), tykk: L + 2 * PLATE_UT, U: Z, V: Y, W: X, O: [-L / 2 - PLATE_UT, 0, 0], akse: X, lengde: L + 2 * PLATE_UT, ut: [0, 0.6, 0] })
  for (let i = 0; i < spiler; i++) deler.push({ navn: `Lokk${fl.ental.toLowerCase()}`, part: 'lokk', pid: `lokk-${i}`, profil: lf.profil, lengde: D + LOKK_UT, ...iZY(-zf, zf + LOKK_UT, yP, yP + lf.t, -W / 2 + i * (b + fs), b), akse: Z, ut: [0, 1, 0] })
  // Lektene ligger midt under en fuge, så spilene på hver side kan skrus nedenfra.
  const fugeX = Array.from({ length: spiler - 1 }, (_, i) => -W / 2 + (i + 1) * b + (i + 0.5) * fs)
  const naer = (x: number) => fugeX.reduce((a, q) => (Math.abs(q - x) < Math.abs(a - x) ? q : a))
  const inne = Lx / 2 - T / 2 - 2
  const lx = [...new Set([-1, ...(midt ? [0] : []), 1].map((k) => { const x = naer(k * inne); return Math.abs(x) > inne + 0.01 ? naer(x - Math.sign(x) * (b + fs)) : x }))]
  const zl = zf - t - T - LOKKLEKT_KLAR
  lx.forEach((x, i) => deler.push({ navn: 'Lokklekt', part: 'lokk', pid: `lokklekt-${i}`, profil: P48, lengde: 2 * zl, ...iZY(-zl, zl, yT - T, yT, x - T / 2, T), akse: Z, ut: [0, 0.3, 0] }))

  // Putene som får plass.
  const plass = plassTil(Lx, H)
  const puter: Pute[] = []
  const stabel = (antall: number, bredde: number, y: number) => {
    const per = Math.floor(Lx / bredde)
    for (let i = 0; i < antall; i++) puter.push({ O: [(i % per - (per - 1) / 2) * (Lx / per), y + (Math.floor(i / per) + 0.5) * PUTE.t, 0], b: bredde, d: PUTE.d })
    return y + Math.ceil(antall / per) * PUTE.t
  }
  stabel(plass.rygger, 40, stabel(plass.seter, PUTE.b, yB))
  return { deler, puter, L, D, yT, Lx, H, rader: n, bunn, spiler, lekter: lx.length, midt, plass }
}

// ── 3D ──────────────────────────────────────────────────────────────

function buildMesh(c: PutekasseConfig, opts?: BuildOptions): THREE.Group {
  const g = geo(c)
  const apent = c.apent === true && !opts?.tegning
  const ytre = new THREE.Group()
  const topp = lagMatFabrikk(c.treslag, c.farge, opts, 0.72)
  const under = lagMatFabrikk(c.treslag, c.understell, opts, 0.76)
  const duk = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.9 })
  // Lokket dreier om bakre overkant av kassen.
  const lokk = new THREE.Group()
  const py = g.yT / 100
  const pz = -g.D / 200
  lokk.position.set(0, py, pz)
  if (apent) lokk.rotation.x = -1.66
  ytre.add(lokk)
  for (const d of g.deler) {
    const m = new THREE.Mesh(delGeom(d, opts?.tegning), d.pid === 'plate-0' ? duk : (d.part === 'vegg' || d.part === 'lokk' || d.part === 'bunn' ? topp : under)(d.pid))
    m.castShadow = true
    m.receiveShadow = true
    Object.assign(m.userData, { part: d.part, pid: d.pid, akse: [...d.akse], info: { navn: d.navn, profil: d.profil, lengdeCm: kappCm(d.lengde * 10) }, explode: new THREE.Vector3(...d.ut).multiplyScalar(0.16) })
    if (d.part === 'lokk') { m.position.set(0, -py, -pz); lokk.add(m) } else ytre.add(m)
  }
  if (apent) {
    const stoff = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.95 })
    for (const q of g.puter) {
      const m = new THREE.Mesh(new RoundedBoxGeometry((q.b - 0.8) / 100, (PUTE.t - 0.4) / 100, (q.d - 0.6) / 100, 4, 0.03), stoff)
      m.position.set(q.O[0] / 100, q.O[1] / 100, q.O[2] / 100)
      m.castShadow = true
      m.receiveShadow = true
      Object.assign(m.userData, { kontekst: true, tilbehor: true, explode: new THREE.Vector3(0, 0.3, 0) })
      ytre.add(m)
    }
  }
  const prikk = new THREE.Object3D()
  prikk.userData.hotspot = 'lokk'
  prikk.position.set(0, 0.09, g.D / 100 - 0.06)
  lokk.add(prikk)
  return ytre
}

// ── Kappliste og materialliste ───────────────────────────────────────

function kappliste(c: PutekasseConfig): KapplisteDelPlan[] {
  const { deler } = geo(c)
  const p = deler.find((d) => d.pid === 'plate-0')!
  return [
    ...kapplisteAv(deler.filter((d) => d !== p), c.treslag).map((d) => (/^(vegg|gavl|lokk(?!lekt)|bunn(?!lekt))/i.test(d.navn) ? { ...d, kategori: 'kledning' as const } : d)),
    { navn: p.navn, profil: p.profil, lengdeCm: kappCm(p.lengde * 10), lengdeMm: rundOppKapp(p.lengde * 10), antall: 1, kvalitet: 'Kryssfiner', kategori: 'konstruksjon' },
  ]
}

const HENGSEL_SKRUER = 6

function skruer(c: PutekasseConfig) {
  const g = geo(c)
  const langs = Math.max(3, Math.ceil(g.Lx / 30) + 1) // langs bunn- og topplekt
  const hengsler = g.L > 110 ? 3 : 2
  return {
    // Ø6 × 120
    hjorne: 4 * 3, baere: 4 * 2, bunnlekt: 4 * 2,
    // Ø5, lengde etter bordet
    gavl: g.rader * 8, topp: 2 * 4, bunn: g.bunn * 4,
    vegg: 2 * (2 * langs + (g.rader - 2) * 2 * (2 + g.midt)),
    // Ø5 × 30
    lokklekt: g.lekter * 4, spiler: g.spiler * 6, hengsel: hengsler * HENGSEL_SKRUER,
    hengsler,
    lengde: flateAv(c).t < 3 ? 70 : 80,
  }
}

/** Vekt av lokket, kg. */
const kgAv = (deler: Del[]) => deler.reduce((s, d) => s + (d.pts[1][0] - d.pts[0][0]) * (d.pts[2][1] - d.pts[1][1]) * d.tykk, 0) * 0.0005
const lokkKg = (c: PutekasseConfig) => Math.round(kgAv(geo(c).deler.filter((d) => d.part === 'lokk')) + 2)
const komma = (n: number) => n.toFixed(1).replace('.', ',')
const plassTekst = (p: { seter: number; rygger: number }) => `${p.seter} ${p.seter === 1 ? 'setepute' : 'seteputer'} og ${p.rygger} ${p.rygger === 1 ? 'ryggpute' : 'ryggputer'}`

function beregn(c: PutekasseConfig): Bom {
  const g = geo(c)
  const sk = skruer(c)
  const kapp = lagKappeplan(kappliste(c).filter((d) => d.kvalitet !== 'Kryssfiner').map((d) => ({ profil: d.profil, pos: d.navn, lengdeMm: d.lengdeMm ?? d.lengdeCm * 10, antall: d.antall })), LAGER)
  const REKKE = Object.keys(VIRKE)
  const linjer: BomLinePlan[] = [...kapp].sort((a, b) => REKKE.indexOf(a.profil) - REKKE.indexOf(b.profil)).map((k) => {
    const per = new Map<number, number>()
    for (const gr of k.grupper) per.set(gr.lager, (per.get(gr.lager) ?? 0) + gr.antall)
    return { navn: VIRKE[k.profil].navn, antall: k.antallPlanker, enhet: 'stk', kategori: 'konstruksjon', kvalitet: TRESLAG[c.treslag]?.label, kommentar: `${[...per].sort((a, b) => b[0] - a[0]).map(([l, n]) => `${n} à ${komma(l / 1000)} m`).join(' + ')} · se kappeplanen` }
  })
  linjer.push({ navn: 'Kryssfiner 12 mm for utendørs bruk, 122 × 244 cm', antall: 1, enhet: 'stk', kategori: 'konstruksjon', kvalitet: 'Vannfast liming', kommentar: 'Lokkplaten. Mange butikker kapper den for deg' })
  const m2Lokk = ((g.L + 14) * (g.D + 14)) / 10000
  const m2Vegg = Math.ceil(((2 * (g.L + g.D) + 20) * (g.yT - Y0 + 5)) / 10000)
  linjer.push({ navn: `Gummiduk (EPDM) 1–1,2 mm, ca. ${komma((g.L + 14) / 100)} × ${komma((g.D + 14) / 100)} m`, antall: 1, enhet: 'stk', kategori: 'kledning', kvalitet: '–', kommentar: 'Ett helt stykke uten skjøt. Gjør lokket tett' })
  linjer.push({ navn: 'Fasadeduk, sort, UV-bestandig og diffusjonsåpen', antall: m2Vegg, enhet: 'm²', kategori: 'kledning', kvalitet: '–', kommentar: 'Bak bordene i veggene. Stopper slagregn' })
  const feste = (navn: string, antall: number, kommentar: string) => linjer.push({ navn, antall, enhet: 'stk', kategori: 'festemidler', kommentar })
  feste('Konstruksjonsskruer 6 × 120 mm, utendørs', sk.hjorne + sk.baere + sk.bunnlekt, 'Ramme og hjørnelekter, skrudd fra innsiden')
  feste(`Terrasseskruer 5 × ${sk.lengde} mm, utendørs`, sk.gavl + sk.topp + sk.bunn + sk.vegg, 'Vegger, toppstykker og bunn')
  feste('Terrasseskruer 5 × 30 mm, rustfrie', sk.lokklekt + sk.spiler + sk.hengsel, 'Lokket og hengslene')
  feste('Bladhengsler ca. 100 mm, rustfrie', sk.hengsler, 'Med tre skruer i hvert blad')
  linjer.push({ navn: 'Dempet lokkstag (gass eller brems), sett med to', antall: 1, enhet: 'stk', kategori: 'festemidler', kommentar: `Lokket veier ca. ${lokkKg(c)} kg. Følg monteringsmålene fra produsenten` })
  linjer.push({ navn: 'Butyltape, 20 mm bred', antall: 1, enhet: 'stk', kategori: 'festemidler', kommentar: 'Tetter duken der skruene går gjennom' })
  linjer.push({ navn: 'Rustfrie stifter 10 mm', antall: 1, enhet: 'stk', kategori: 'festemidler', kommentar: 'Én eske, til dukene' })
  linjer.push({ navn: 'Knotter av gummi/plast: to på 10 mm og to på 25 mm', antall: 4, enhet: 'stk', kategori: 'utstyr', kommentar: 'De høye står bak, så vannet renner framover av lokket' })
  linjer.push({ navn: c.farge === 'ubehandlet' && c.understell === 'ubehandlet' ? 'Endevedsforsegling eller olje til kappflatene' : 'Terrassebeis eller olje, ca. 1 liter', antall: c.modell === 'hoy' ? 2 : 1, enhet: 'stk', kategori: 'overflate', kommentar: 'Kappflatene behandles først' })

  const tre = kapp.reduce((s, k) => s + k.kjoptLm * (PRISER[VIRKE[k.profil].prisId]?.pris ?? 40), 0) * (TRESLAG[c.treslag]?.prisFaktor ?? 1)
  const seks = sk.hjorne + sk.baere + sk.bunnlekt
  const fem = sk.gavl + sk.topp + sk.bunn + sk.vegg + sk.lokklekt + sk.spiler + sk.hengsel
  const estimatKr = niPris(tre + 650 + m2Lokk * 170 + m2Vegg * (PRISER['fasadeduk-uv']?.pris ?? 59) + seks * 4 + fem * 1.5 + sk.hengsler * 60 + 350 + 100 + 60 + 80 + (c.modell === 'hoy' ? 400 : 200))
  const y = ytreMaal(g.deler)
  const r = Math.round
  const kg = r(kgAv(g.deler) / 5) * 5
  return {
    linjer, estimatKr,
    sammendrag: `${modellAv(c).navn} · ${r(y.x)} × ${r(y.z)} cm · høyde ${r(y.y)} cm · ca. ${kg} kg · plass til ${plassTekst(g.plass)}`,
    maal: `${r(y.x)} × ${r(y.z)} cm`,
    arbeidstimer: modellAv(c).timer,
  }
}

// ── Montering ────────────────────────────────────────────────────────

function montering(c: PutekasseConfig): MonteringSteg[] {
  const g = geo(c)
  const s = skruer(c)
  const fl = flateAv(c)
  const mm = Math.round(fl.fuge * 10)
  const k5 = `Skrue 5 × ${s.lengde}`
  const midt = g.midt > 0
  return [
    {
      tittel: 'Kapp delene', tekst: `Alle kapp er rette. Følg kappeplanen og merk delene med bokstav. Bruk stoppkloss, for mange deler er like lange. Mål putene dine først: kassen er ${Math.floor(g.Lx)} × ${Math.floor(DYBDE)} cm innvendig og ${Math.floor(g.H)} cm høy.`,
      verktoy: ['Kappsag eller sirkelsag med føring', 'Vinkelhake', 'Tommestokk', 'Blyant'], tidTimer: 1.5, advarsel: PPE,
    },
    { tittel: 'Behandle delene', tekst: 'Bryt alle kanter lett med slipekloss. Smør kappflatene med endevedsforsegling eller olje. Det er lettest å beise bordene nå, før de skrus fast.', verktoy: ['Slipekloss', 'Pensel'], tidTimer: 1 },
    {
      tittel: 'Bygg de to gavlene',
      tekst: `Legg to bein flatt med toppstykket mellom, i flukt øverst. Legg gavlbordene over beina: det nederste ${Y0 * 10} mm fra bunnen av beina, resten med ${mm} mm klosser imellom. Endene skal ligge ${Math.round(fl.t * 10)} mm innenfor ytterkanten av beina på begge sider. Der kommer veggbordene. Skru to skruer i hvert bein og fire inn i toppstykket. Forbor Ø4 mm.`,
      deler: ['bein-*', 'topp-*', 'gavl-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Vinkelhake', `Avstandsklosser ${mm} mm`], festemidler: [{ navn: k5, antall: s.gavl + s.topp }], tidTimer: 1.2,
      advarsel: 'Denne siden vender inn. Bygg de to gavlene likt, og kontroller at diagonalene er like.',
    },
    {
      tittel: 'Fest duk, bæreplank og hjørnelekter',
      tekst: `Stift fasadeduken stramt på innsiden av gavlen, og la ca. 10 cm henge ut foran og bak. Legg bæreplanken på duken, i flukt med underkanten av det nederste bordet, og skru to skruer inn i hvert bein. Sett en hjørnelekt i hver ende oppå bæreplanken, i flukt med enden av gavlbordene. Skru tre skruer gjennom hver lekt og inn i beinet. Lekten stopper ${T * 10} mm under toppen.`,
      deler: ['baere-*', 'hjorne-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Stiftepistol', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 120', antall: s.baere + s.hjorne }], tidTimer: 0.8,
    },
    {
      tittel: 'Sett gavlene sammen',
      tekst: `Reis gavlene. Sett bunnlektene mellom bæreplankene, i flukt med underkanten, én foran og én bak. Skru to skruer gjennom bæreplanken i hver ende. Forbor godt. Legg topplektene oppå hjørnelektene, tett mellom gavlene.${midt ? ' Midtlektene kommer etter at bunnen er lagt.' : ''}`,
      deler: ['bunnlekt-*', 'topplekt-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Tommestokk'], festemidler: [{ navn: 'Skrue 6 × 120', antall: s.bunnlekt }], tidTimer: 0.8,
      advarsel: 'Vær to. Hold topplektene på plass med tvinger til veggbordene er skrudd fast – det er de som binder kassen sammen.',
    },
    {
      tittel: 'Legg bunnen',
      tekst: `Fordel bordene jevnt på bunnlektene med rundt 10 mm luft imellom. Skru ovenfra, to skruer i hver ende. Fugene lufter putene og slipper ut fukt, så ikke tett dem.${midt ? ' Sett en midtlekt foran og en bak, midt på, mellom bunnen og topplekten.' : ''}`,
      deler: ['bunn-*', 'midtlekt-*'], trinn: 'bjelkelag', verktoy: ['Drill', 'Bor Ø4 mm'], festemidler: [{ navn: k5, antall: s.bunn }], tidTimer: 0.6,
    },
    {
      tittel: 'Kle foran og bak',
      tekst: `Stram fasadeduk utenpå lektene foran og bak, og legg den over duken fra gavlene i hjørnene. Sett veggbordene mellom beina, i høyde med gavlbordene. Skru fra innsiden, gjennom lektene og inn i bordet: to skruer i hver lekt, og ca. 30 cm mellom skruene i det øverste og nederste bordet. Hold bordet inn med en tvinge mens du skrur.`,
      deler: ['vegg-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø4 mm', 'Stiftepistol', 'Tvinger', `Avstandsklosser ${mm} mm`], festemidler: [{ navn: k5, antall: s.vegg }], tidTimer: g.rader > 6 ? 2 : 1.5,
    },
    {
      tittel: 'Gjør lokkplaten tett',
      tekst: `Kapp kryssfineren. Tegn opp hvor lokklektene skal stå, og skru dem fast ovenfra med fire skruer i hver, med hodene i flukt. De skal ligge ${Math.round((g.D / 2 + PLATE_UT - (g.D / 2 - fl.t - T - LOKKLEKT_KLAR)) * 10)} mm inn fra forkanten av platen. Legg gummiduken over i ett stykke, brett den rundt kantene og stift den på undersiden.`,
      deler: ['plate-*', 'lokklekt-*'], trinn: 'kledning', verktoy: ['Sirkelsag med føring', 'Drill', 'Stiftepistol', 'Kniv'], festemidler: [{ navn: 'Skrue 5 × 30', antall: s.lokklekt }], tidTimer: 0.8,
      advarsel: 'Ikke stift på oversiden. Hvert hull der kan bli en lekkasje.',
    },
    {
      tittel: 'Fest spilene på lokket',
      tekst: `Legg bordene opp ned på et flatt underlag med jevne fuger, på tvers av lokket. Fest korte biter butyltape der skruene skal gå. Legg platen oppå med duken ned. Bordene skal være i flukt med platen bak og stikke ${Math.round((LOKK_UT - PLATE_UT) * 10)} mm utenfor foran. Skru nedenfra: to skruer tre steder i hvert bord.`,
      deler: ['lokk-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø3 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 5 × 30', antall: s.spiler }], tidTimer: 1,
      advarsel: 'Bruk 30 mm skruer, ikke lengre. Ellers går de gjennom bordet.',
    },
    {
      tittel: 'Heng opp lokket',
      tekst: `Legg lokket på kassen, i flukt bak og likt på sidene. Fest de ${s.hengsler === 3 ? 'tre' : 'to'} hengslene bak, med det ene bladet på topplekten og det andre under platen. Skruene i platen skal gå opp i et bord. Monter lokkstagene etter målene fra produsenten.`,
      verktoy: ['Drill', 'Bor Ø3 mm', 'Skrutrekker'], festemidler: [{ navn: 'Skrue 5 × 30', antall: s.hengsel }, { navn: 'Bladhengsel', antall: s.hengsler }], tidTimer: 0.8,
      advarsel: `Lokket veier ca. ${lokkKg(c)} kg. Vær to, og bruk ikke kassen før stagene er på. De hindrer at lokket faller ned på fingrene.`,
    },
    { tittel: 'Ferdig', tekst: 'Skru på knottene: de lave foran og de høye bak. Da heller lokket litt framover, så vannet renner av. La det stå minst 10 cm til veggen bak, så lokket kan åpnes helt. Prøv med hageslange før du legger i putene.', ferdig: true, tidTimer: 0.3 },
  ]
}

function hefte(c: PutekasseConfig): HefteInfo {
  const m = modellAv(c)
  return {
    nivaa: m.nivaa, nivaaNavn: m.nivaaNavn, undertittel: m.navn,
    ingress: 'Tett lokk med gummiduk og luftet bunn. Bare rette kapp og vanlige dimensjoner fra byggevarehuset.',
    pakkeEtikett: 'Modell', pakke: m.kort,
    tips: [
      { ok: true, tittel: 'Mål putene først', tekst: `Kassen er tegnet for puter på ${PUTE.b} × ${PUTE.d} cm. Denne har plass til ${plassTekst(geo(c).plass)}.` },
      { ok: true, tittel: 'Kjøp duken i ett stykke', tekst: 'Gummiduk uten skjøt er det som holder lokket tett. Den selges som takduk og damduk.' },
      { ok: true, tittel: 'Hold fugene like', tekst: 'Bordene i gavler og vegger skal ligge i samme høyde. Da går linjene rundt hele kassen.' },
      { ok: true, tittel: 'Bruk utendørs skruer', tekst: 'Velg varmforsinket eller rustfritt. Vanlige elforsinkede skruer ruster i trykkimpregnert tre.' },
      { ok: false, tittel: 'Ikke legg inn våte puter', tekst: 'Kassen holder regn ute, men fuktige puter mugner. La dem tørke helt først.' },
      { ok: false, tittel: 'Ikke monter hasp som smekker', tekst: 'Barn kan klatre oppi. Lokket må alltid kunne åpnes fra innsiden.' },
    ],
    stell: [
      'Etterstram skruer og hengsler etter noen uker, og deretter hver vår.',
      'Børst bort løv mellom spilene på lokket, så vannet får renne av.',
      'Olje eller beis på nytt når vannet ikke lenger perler på bordene.',
      'Ta putene inn i oppvarmet rom om vinteren.',
      'Små tørkesprekker på langs i treet er normalt.',
    ],
  }
}

// ── Template ─────────────────────────────────────────────────────────

export const putekasse: ProductTemplate<PutekasseConfig> & { monteringPlan: (c: PutekasseConfig) => MonteringSteg[]; hefte: (c: PutekasseConfig) => HefteInfo; lagerlengder: (c: PutekasseConfig) => number[] } = {
  id: 'putekasse',
  navn: 'Putekasse',
  ikon: 'faBoxOpen',
  beskrivelse: 'Tegn putekasse i 3D – med tett lokk, luftet bunn og plass til putene til hagesofaen eller hjørnesofaen. Samme design som resten av hagemøblene, og bare rette kapp.',
  seoBeskrivelse: 'Tegn putekasse i 3D med tett lokk og luftet bunn. Plass til putene til hagesofa eller hjørnesofa. Monteringshefte med kappliste fra 149 kr.',
  bilde: '/images/products/putekasse-3d.webp',
  tilgjengelig: true,
  fraPris: 149,
  seoNokkelord: 'putekasse tegning, bygge putekasse, putekasse ute, oppbevaring hageputer, putekiste, kasse til hageputer, byggeplan putekasse, putekasse mål',
  seoProdukt: {
    navn: 'Monteringshefte for putekasse (PDF)',
    beskrivelse: 'Monteringshefte for putekassen du har tegnet: materialliste med lengder å kjøpe, kappliste, målsatte tegninger og illustrerte monteringssteg. Tett lokk med gummiduk, duk i veggene og luftet bunn. Puter følger ikke med.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.kort, pris: m.pris })),
  },
  merknad: (c) => `Plass til ${plassTekst(geo(c).plass)} på ${PUTE.b} cm. Puter følger ikke med`,
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: { modell: 'lav', lengde: 140, sete: 'spiler', apent: false, treslag: 'impregnert', farge: 'klar', understell: 'sort' },
  presets: [
    { id: 'sofa', navn: 'Til hagesofaen', beskrivelse: 'Lav kasse for putene til en treseter.', config: { modell: 'lav', lengde: 140, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'hjornesofa', navn: 'Til hjørnesofaen', beskrivelse: 'Høy kasse for alle putene til den store hjørnesofaen.', config: { modell: 'hoy', lengde: 140, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'gra', navn: 'Grå', beskrivelse: 'Terrassebord i én grå tone.', config: { modell: 'lav', lengde: 140, sete: 'terrasse', farge: 'morkegra', understell: 'morkegra' } },
  ],
  former: {
    key: 'modell', label: 'Modell',
    choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `hm-kasse-${id}` })),
  },
  dimensjoner: [{ key: 'lengde', label: 'Lengde', min: 80, max: 160, step: 5, axis: 'x', markers: [80, 120, 140, 160] }],
  alternativer: [{ key: 'sete', label: 'Kledning og lokk', choices: [{ id: 'spiler', label: 'Spiler', note: '36 × 73 mm i veggene og 23 × 73 mm på lokket.' }, { id: 'terrasse', label: 'Terrassebord', note: '28 × 120 mm – færre deler.' }] }],
  hotspots: (c) => [{ id: 'lokk', tittel: 'Åpent lokk', tekst: 'Se inn i kassen, og hvor mange puter som får plass. Endrer ikke byggeplanen.', aktiv: c.apent === true, paa: { apent: true }, av: { apent: false } }],
  valg: [{ key: 'apent', label: 'Vis åpent lokk', note: 'Bare for å vise hvordan det blir. Puter følger ikke med.' }],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Vegger og lokk', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Gavler', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [
    { key: 'lokk', label: 'Lokk' },
    { key: 'vegg', label: 'Vegger' },
    { key: 'bein', label: 'Gavler' },
    { key: 'ramme', label: 'Ramme' },
    { key: 'bunn', label: 'Bunn' },
  ],
  beregn,
  kappliste: (c) => kappliste(c) as KapplisteDel[],
  monteringPlan: montering,
  hefte,
  planPris: (c) => modellAv(c).pris,
  lagerlengder: () => LAGER,
  montering: (c) => stegTilTekst(montering(c)),
  raad: (c) => [
    `Innvendig er kassen ${Math.floor(geo(c).Lx)} × ${Math.floor(DYBDE)} cm og ${Math.floor(geo(c).H)} cm høy. Mål putene dine før du kapper.`,
    `Lokket veier ca. ${lokkKg(c)} kg. Bruk dempede lokkstag.`,
    'Lokket er ikke laget for å sitte på.',
    'La det stå minst 10 cm bak kassen, så lokket kan åpnes helt.',
    ...raadMobel(c.treslag),
  ],
  buildMesh,
  bounds: (c) => {
    const s = new THREE.Box3().setFromObject(buildMesh(c)).getSize(new THREE.Vector3())
    return { x: s.x, y: s.y, z: s.z }
  },
}
