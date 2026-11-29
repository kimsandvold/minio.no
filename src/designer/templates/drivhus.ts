import type { ProductTemplate, OptionGroup } from '../types'
import type { PlanUtvidelser } from '../plan-typer'
import { treslagValg, fargeValg } from '../materials'
import { basisInn, FALL_VALG, FELLES_PARTS, GULV_VALG, KLEDNING_VALG, MONE_VALG, smahusMetoder, TAK_DIMENSJONER, type SmahusConfig } from './smahus/template'
import type { ApningInn, Modell, Veggside, VinduSpec } from './smahus/modell'
import { modellFor } from './smahus/plan'
import type { BeregningKontroll } from '../plan-typer'
import { snolastForConfig } from '../byggested'
import { snolastTak } from '../laster'
import { dimensjonerDrager, tverrsnitt } from '../dimensjonering'
import { prisFor } from '../priser'

/**
 * Drivhus – bygget rundt vinduene du har. Kunden oppgir målet på (brukte)
 * vinduer, og stenderverket tilpasses: hvert vindu står i eget fag med
 * bærestender i hver side og egen overligger (SINTEF Byggforsk – opplegg i
 * hver side av åpningen), brystning med kledning under, glassdør og glasstak
 * av kanalplater. Felles småhus-modell (`smahus/`) gir resten: bjelkelag,
 * stenderverk, sperrer, statikk (NS-EN 1995), kappliste og tegninger.
 */
export interface DrivhusConfig extends SmahusConfig {
  vindusbredde: number // cm, utvendig karm
  vindushoyde: number // cm
  vindustype: string
  vindusfarge: string
  brystning: string // cm (som streng – OptionGroup)
  dorbredde: number // cm
  dorside: string
  taktekke: string // 'glass' | 'papp'
  luftemengde: string // 'standard' | 'ekstra'
}

const T = 48
const KLARING = 20 // råhull = vindu + 2 × 10 mm (kiling)
const LUFTEANDEL: Record<string, number> = { standard: 1 / 6, ekstra: 0.25 }

const VINDUSFARGE: Record<string, number | undefined> = { sort: 0x222326, hvit: 0xefece5, gra: 0x74777a, tre: undefined }
/** Vekt av vindu (glass + ramme), kg/m² – til kontroll av brystningsremmen. */
const VINDUSVEKT: Record<string, number> = { 'brukt-1': 15, 'brukt-koblet': 28, herdet: 13, polykarbonat: 5 }

function vinduSpec(c: DrivhusConfig, rW: number, rH: number): VinduSpec {
  const farge = VINDUSFARGE[String(c.vindusfarge)] ?? VINDUSFARGE.sort
  const sprosser: [number, number] = [rW > 820 ? 1 : 0, rH > 900 ? 1 : 0]
  switch (c.vindustype) {
    case 'brukt-koblet':
      return { ramme: 70, dybde: 92, farge, egenRamme: false, lag: 2, sprosser, stkMat: 'vindu-brukt-koblet', stkNavn: 'Brukt koblet vindu', glass: { farge: 0xd3e4e9, opasitet: 0.2, tykkelse: 3, navn: 'Glass (følger vinduet)' } }
    case 'herdet':
      return { ramme: 48, dybde: 36, farge, egenRamme: true, rammeMat: 'lekt-36x48', rammeProfil: '36 × 48 mm', lag: 1, sprosser: [0, 0], glass: { farge: 0xd7e7eb, opasitet: 0.16, tykkelse: 4, navn: 'Herdet glass 4 mm', mat: 'drivhusglass-herdet' } }
    case 'polykarbonat':
      return { ramme: 48, dybde: 36, farge, egenRamme: true, rammeMat: 'lekt-36x48', rammeProfil: '36 × 48 mm', lag: 1, sprosser: [0, 0], glass: { farge: 0xeef3f4, opasitet: 0.48, tykkelse: 10, navn: 'Kanalplate polykarbonat 10 mm', mat: 'polykarbonat-10' } }
    default:
      return { ramme: 56, dybde: 44, farge, egenRamme: false, lag: 1, sprosser, stkMat: 'vindu-brukt', stkNavn: 'Brukt vindu', glass: { farge: 0xd3e4e9, opasitet: 0.2, tykkelse: 3, navn: 'Glass (følger vinduet)' } }
  }
}

function dorSpec(c: DrivhusConfig): VinduSpec {
  const poly = c.vindustype === 'polykarbonat'
  return {
    ramme: 98,
    dybde: 48,
    farge: VINDUSFARGE[String(c.vindusfarge)] ?? VINDUSFARGE.sort,
    egenRamme: true,
    rammeMat: 'bjelke-48x98',
    rammeProfil: '48 × 98 mm',
    lag: 1,
    sprosser: [0, 1],
    dor: true,
    glass: poly
      ? { farge: 0xeef3f4, opasitet: 0.48, tykkelse: 10, navn: 'Kanalplate polykarbonat 10 mm (dør)', mat: 'polykarbonat-10' }
      : { farge: 0xd7e7eb, opasitet: 0.16, tykkelse: 4, navn: 'Herdet glass 4 mm (dør)', mat: 'drivhusglass-herdet' },
  }
}

const tall = (v: unknown, d: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, typeof v === 'number' && Number.isFinite(v) ? v : d))

/** Hvilke vegger er gavler (skrå/høy topp) for valgt tak? */
function gavlSider(c: DrivhusConfig): Veggside[] {
  if (c.taktype === 'saltak') return c.moneretning === 'dybde' ? ['front', 'bak'] : ['venstre', 'hoyre']
  return c.takretning === 'venstre' || c.takretning === 'hoyre' ? ['front', 'bak'] : ['venstre', 'hoyre']
}

// ── Takplater: tillatt spenn mellom sperrene (kanalplater opplagt på langsidene) ──
/**
 * Typiske produsentverdier for klare kanalplater i polykarbonat, opplagt på
 * sperrene langs platekantene (H-profil), mot karakteristisk jevnt fordelt last
 * (snø + egenvekt). Verdiene varierer mellom produsenter – kontroller mot valgt
 * produkts lasttabell. Lineær interpolasjon; utenfor tabellen brukes endeverdien.
 */
const PLATE_SPENN: Record<10 | 16, Array<[number, number]>> = {
  10: [[0.75, 1000], [1.0, 870], [1.5, 720], [2.0, 620], [2.5, 540], [3.0, 480], [3.5, 430], [4.0, 390], [5.0, 330]],
  16: [[1.0, 1100], [1.5, 950], [2.0, 820], [2.5, 730], [3.0, 660], [3.5, 600], [4.0, 560], [5.0, 490]],
}
function maksSpenn(t: 10 | 16, q: number): number {
  const tab = PLATE_SPENN[t]
  if (q <= tab[0][0]) return tab[0][1]
  for (let i = 1; i < tab.length; i++) {
    const [q0, s0] = tab[i - 1]
    const [q1, s1] = tab[i]
    if (q <= q1) return Math.round(s0 + ((q - q0) / (q1 - q0)) * (s1 - s0))
  }
  return tab[tab.length - 1][1]
}
const CC_VALG = [600, 550, 500, 450, 400]

/** Takplate + sperre-c/c ut fra snølasten på byggestedet (glasstak). */
function takplater(c: DrivhusConfig) {
  const vinkel = tall(c.takvinkel, 30, 5, 45)
  const sk = snolastForConfig(c)
  const sno = snolastTak(sk.sk, vinkel)
  const q = Math.round((sno.s + 0.03) * 100) / 100
  for (const t of [10, 16] as const) {
    const maks = maksSpenn(t, q)
    const cc = CC_VALG.find((x) => x <= maks)
    if (cc) return { t, cc, maks, q, sk: sk.sk, ok: true }
  }
  return { t: 16 as const, cc: 400, maks: maksSpenn(16, q), q, sk: sk.sk, ok: false }
}

/** Mål i mm avledet av config. */
function maal(c: DrivhusConfig) {
  const b = basisInn(c)
  const rW = Math.round(tall(c.vindusbredde, 90, 40, 150) * 10) + KLARING
  const rH = Math.round(tall(c.vindushoyde, 120, 50, 160) * 10) + KLARING
  const bryst = Math.max(400, Number(c.brystning ?? 40) * 10 || 400)
  const gavler = gavlSider(c)
  const dorside = (['front', 'bak', 'venstre', 'hoyre'].includes(String(c.dorside)) ? c.dorside : gavler[0]) as Veggside
  // Avtrekket sitter i gavlen motsatt døra (eller første gavl hvis døra står på en langvegg).
  const motsatt: Record<Veggside, Veggside> = { front: 'bak', bak: 'front', venstre: 'hoyre', hoyre: 'venstre' }
  const avtrekkSide = gavler.includes(dorside) ? motsatt[dorside] : gavler[0]
  const dW = Math.round(tall(c.dorbredde, 80, 70, 100) * 10) + KLARING
  const dorTopp = 2000
  const gavl = gavler.includes(dorside)
  const L = (c.taktype === 'saltak' && c.moneretning === 'dybde') || (c.taktype === 'pulttak' && (c.takretning === 'venstre' || c.takretning === 'hoyre')) ? b.B : b.D
  // Gavl: veggen er høyere midt på (mønet) – trekk fra sperrehøyde og mønebord.
  const stigning = gavl ? Math.max(0, (L / 2) * Math.tan((b.vinkel * Math.PI) / 180) - 300) : 0
  const behovDor = dorTopp + 148 + 2 * T + 10 - stigning
  const behovVindu = bryst + rH + 148 + 2 * T + 10
  const H = Math.max(b.H, Math.ceil(Math.max(behovVindu, behovDor) / 10) * 10)
  return { b, rW, rH, bryst, gavler, dorside, avtrekkSide, dW, dorTopp, H }
}

// ── Lufting: inntak nede i dørgavlen (lameller i døra), avtrekk oppe i motsatt gavl ──
/** Effektivt areal: lameller (≈ 60 % fritt) × insektnett (≈ 70 %). */
const EFF_LAMELL = 0.6 * 0.7
/** Åpningsbare vinduer: sidehengslet og helt åpent, uten nett. */
const EFF_VINDU = 0.9
/** Lamellfeltet i døra: fra 230 mm over dørens underkant (sparkebord) og opp til 700 mm høyt. */
const DORVENT_FRA = 230
const DORVENT_MAKS = 700

// ── Avstivning: veggskiver av 12 mm konstruksjonskryssfiner (NS-EN 1995-1-1, 9.2.4.2 metode A) ──
/** Ringspiker 2,8 × 50 gjennom 12 mm kryssfiner: F_f,Rk ≈ 0,6 kN; k_mod 0,9 (vind), γ_M 1,3. */
const SPIKER_RD = (0.6 * 0.9) / 1.3
const SKIVE_PRIS = 260 // kr/m², 12 mm konstruksjonskryssfiner (brukes hvis prislista mangler posten)

/** Kapasitet for én veggskive (bredde b, høyde h, spikeravstand s – mm) i kN. */
function skiveRd(b: number, h: number, s: number) {
  if (b < h / 4) return 0
  const ci = Math.min(1, b / (h / 2))
  return (SPIKER_RD * b * ci) / s
}

interface Plan {
  /** Tett skivefelt (mm) i ende(r) av hver vegg med vinduer: [start, slutt]. */
  ender: Partial<Record<Veggside, [number, number]>>
  /** Spikeravstand langs skivekantene per vegg, mm. */
  spiker: Partial<Record<Veggside, number>>
  dorVentH: number
  avtrekkB: number
  avtrekkH: number
}

/** Vindkraft (kN) som én vegg må ta som skive, for vind mot nabofasaden. */
function vindPerVegg(m: Modell, side: Veggside) {
  const motsatt: Record<Veggside, Veggside[]> = { front: ['venstre', 'hoyre'], bak: ['venstre', 'hoyre'], venstre: ['front', 'bak'], hoyre: ['front', 'bak'] }
  const flate = m.vegger.find((v) => v.ytter && v.side === motsatt[side][0])
  if (!flate) return 0
  const hVegg = (m.niva.plate - m.niva.svill) / 1000
  const stig = Math.max(0, (m.niva.mone - m.niva.plate) / 1000)
  const F = m.statikk.vind.qp * 1.3 * (flate.len / 1000) * (hVegg + (flate.rolle === 'gavl' ? stig / 2 : 0))
  return (0.6 * F) / 2 // ≈ 60 % går via taket til de to avstivende veggene
}

function inndata(c: DrivhusConfig, p: Plan) {
  const { b, rW, rH, bryst, dorside, avtrekkSide, dW, dorTopp, H } = maal(c)
  const vs = vinduSpec(c, rW, rH)
  const dor = dorSpec(c)
  dor.ventil = { fra: DORVENT_FRA, til: DORVENT_FRA + p.dorVentH }
  const lang = (['front', 'bak', 'venstre', 'hoyre'] as Veggside[]).filter((s) => !maal(c).gavler.includes(s))
  const apninger: ApningInn[] = [{ side: dorside, navn: 'Dør', senter: 0, bredde: dW, bunn: 0, topp: dorTopp, terskel: true, blad: 'vindu', vindu: dor, hengsel: 'venstre' }]
  const vindu = (side: Veggside, sone: [number, number], aapne = 0, bredde = rW): ApningInn => ({ side, navn: 'Vindu', sone, gjenta: true, tettPost: true, bredde, bunn: bryst, topp: bryst + rH, terskel: true, blad: 'vindu', vindu: bredde === rW ? vs : vinduSpec(c, bredde, rH), aapningsbare: aapne })
  for (const side of ['front', 'bak', 'venstre', 'hoyre'] as Veggside[]) {
    const halv = (side === 'front' || side === 'bak' ? b.B : b.D) / 2
    // Gavlveggene står mellom langveggene (starter 98 mm inn) – skiva måles fra gavlens egen ende.
    const inn0 = lang.includes(side) ? 0 : 98
    const [e0, e1] = (p.ender[side] ?? [0, 0]).map((e) => (e > 0 ? e + inn0 : 0))
    const aapne = lang.includes(side) ? 2 : 0
    if (side === dorside) {
      // Ett vindu på hver side av døra – så bredt som får plass mellom skiva i hjørnet og døra.
      const kant = dW / 2 + 2 * T + 2
      const plass = halv - e0 - kant - 4 * T - 4
      const wd = Math.min(rW, Math.floor(plass / 10) * 10)
      if (wd >= 400) apninger.push(vindu(side, [-halv + e0, -kant], 0, wd), vindu(side, [kant, halv - e1], 0, wd))
    } else apninger.push(vindu(side, [-halv + e0, halv - e1], aapne))
    if (side === avtrekkSide && side !== dorside) {
      // Avtrekk: rektangulær lamellventil midt i gavltrekanten, over vindusrekka og rett under mønet.
      apninger.push({ side, navn: 'Avtrekksventil', senter: 0, bredde: p.avtrekkB, bunn: 1, fraTopp: p.avtrekkH, topp: 99999, terskel: true, blad: 'lameller', overVinduer: true })
    }
  }
  const glass = c.taktekke !== 'papp'
  const tp = takplater(c)
  return {
    ...b,
    H,
    takpapp: !glass,
    produkt: 'drivhus',
    spalte: 8,
    dekkeSprekk: 8,
    fundSynlig: 150,
    bruk: 'bod' as const,
    apninger,
    config: c,
    lufting: false,
    glasstak: glass,
    glasstakMm: glass ? tp.t : undefined,
    sperreCC: glass ? tp.cc : 600,
    vindskiver: true,
    presisFundament: true,
  }
}

/** Luftebehov og -areal (m², effektivt). */
function luftebehov(c: DrivhusConfig) {
  const b = basisInn(c)
  const andel = LUFTEANDEL[String(c.luftemengde)] ?? LUFTEANDEL.standard
  const gulv = (b.B * b.D) / 1e6
  const krav = andel * gulv
  return { andel, gulv, krav, halv: krav / 2 }
}

/**
 * Plan i to pass: første modell gir vindlast og veggmål. Avstivningen legges i
 * tette fag (minst h/4 brede) i endene av hver vegg; vinduene fyller resten.
 * Lamellfeltet i døra og avtrekksventilen i gavlen gjøres så store som de
 * enkle, rektangulære rammene tillater.
 */
function plan(c: DrivhusConfig): Plan {
  const { b, avtrekkSide, dW } = maal(c)
  const { halv } = luftebehov(c)
  const p0: Plan = { ender: {}, spiker: {}, dorVentH: 500, avtrekkB: 800, avtrekkH: 600 }
  const m0 = modellFor(inndata(c, p0))
  // Skivehøyde per vegg: flate vegger fra svill til toppsvill, gavler i hjørnet (lavest).
  const hFor = (side: Veggside) => {
    const v = m0.vegger.find((w) => w.ytter && w.side === side)
    return v ? Math.max(v.toppAbs(1), v.toppAbs(v.len - 1)) - m0.niva.svill : m0.niva.plate - m0.niva.svill
  }
  const ender: Plan['ender'] = {}
  const spiker: Plan['spiker'] = {}
  for (const side of ['front', 'bak', 'venstre', 'hoyre'] as Veggside[]) {
    const F = vindPerVegg(m0, side)
    const h = hFor(side)
    const len = side === 'front' || side === 'bak' ? b.B : b.D
    // Symmetrisk: like, smalest mulige tette skiver i begge ender (min. h/4 etter
    // NS-EN 1995-1-1 9.2.4.2); vinduene sentreres mellom dem. Spikring c/c 75, ellers 50.
    let valgt: { e: [number, number]; s: number } | undefined
    for (let bb = Math.ceil(h / 4 / 10) * 10 + 10; bb <= Math.min(1500, len / 2) && !valgt; bb += 10) {
      for (const s of [75, 50]) {
        if (2 * skiveRd(bb, h, s) + 1e-9 >= F) {
          valgt = { e: [bb, bb], s }
          break
        }
      }
    }
    const v = valgt ?? { e: [Math.min(1500, len / 2), Math.min(1500, len / 2)] as [number, number], s: 50 }
    ender[side] = v.e
    spiker[side] = v.s
  }
  // Avtrekk i gavltrekanten over vinduene: et rektangel med god plass under takfallet
  // (halve gavlbredden gir størst rektangel i en trekant); høyden begrenses av
  // takfallet og overliggerne under (motoren).
  const gLen = avtrekkSide === 'front' || avtrekkSide === 'bak' ? b.B : b.D
  const avtrekkB = Math.max(400, Math.min(1200, Math.floor(gLen / 2 / 50) * 50))
  const behovHull = halv / EFF_LAMELL
  const avtrekkH = Math.max(300, Math.min(900, Math.ceil(behovHull / (avtrekkB / 1000) / 0.05) * 50))
  const dorKlar = dW - 2 * 8 - 2 * 98
  const dorVentH = Math.max(300, Math.min(DORVENT_MAKS, Math.ceil(behovHull / (dorKlar / 1000) / 0.05) * 50))
  return { ender, spiker, dorVentH, avtrekkB, avtrekkH }
}

export function tilInn(c: DrivhusConfig) {
  return inndata(c, plan(c))
}

const SIDE_NAVN: Record<Veggside, string> = { front: 'fronten', bak: 'bakveggen', venstre: 'venstre side', hoyre: 'høyre side' }
const f1 = (x: number, d = 2) => x.toFixed(d).replace('.', ',')

function vinduTelling(m: Modell) {
  const per = new Map<Veggside, number>()
  for (const o of m.apninger) if (o.blad === 'vindu' && !o.vindu?.dor && o.side) per.set(o.side, (per.get(o.side) ?? 0) + 1)
  const tot = [...per.values()].reduce((a, n) => a + n, 0)
  return { per, tot }
}

/** Faktisk lufteareal i modellen (effektivt, m²). */
function lufteareal(m: Modell) {
  const sum = (type: 'lav' | 'hoy' | 'vindu', f: number) => m.luker.filter((l) => l.type === type).reduce((a, l) => a + (l.bredde * l.hoyde) / 1e6, 0) * f
  const lav = m.luker.filter((l) => l.type === 'lav')
  const hoy = m.luker.filter((l) => l.type === 'hoy')
  const midt = (ls: typeof lav) => (ls.length ? ls.reduce((a, l) => a + l.yMidt, 0) / ls.length : 0)
  return { inn: sum('lav', EFF_LAMELL), ut: sum('hoy', EFF_LAMELL), vindu: sum('vindu', EFF_VINDU), nVindu: m.luker.filter((l) => l.type === 'vindu').length, hoydeforskjell: midt(hoy) - midt(lav) }
}

/** Avstivningskontroll per vegg: vindkraft mot sum av veggskivene. */
function skiveKontroller(m: Modell, c: DrivhusConfig): BeregningKontroll[] {
  const p = plan(c)
  const res: BeregningKontroll[] = []
  for (const side of ['front', 'bak', 'venstre', 'hoyre'] as Veggside[]) {
    const F = vindPerVegg(m, side)
    const s = p.spiker[side] ?? 75
    const sk = m.skiver.filter((k) => k.side === side)
    const R = sk.reduce((a, k) => a + skiveRd(k.b, k.h, s), 0)
    res.push({
      komponent: `Veggskiver ${SIDE_NAVN[side]}`,
      tverrsnitt: `${sk.length} × 12 mm kryssfiner`,
      kontroll: 'Skivekraft (vind)',
      utnyttelse: R > 0 ? F / R : 9.99,
      krav: 'F_v,Ed ≤ Σ F_f,Rd · b_i · c_i / s (NS-EN 1995-1-1, 9.2.4.2)',
      detalj: `${f1(F)} / ${f1(R)} kN`,
      ccMm: s,
      kommentar: `Tette fag i full høyde: ${sk.map((k) => `${Math.round(k.b)} mm`).join(', ') || 'ingen'}. Ringspiker 2,8 × 50 c/c ${s} langs kantene. Glassfeltene regnes ikke som avstivende.`,
    })
  }
  return res
}

const metoder = smahusMetoder<DrivhusConfig>({
  produktNavn: 'Drivhus',
  tilInn,
  raad: (m, c) => {
    const { rW, rH, dorside, avtrekkSide } = maal(c)
    const hevet = m.inn.H > basisInn(c).H
    const { per, tot } = vinduTelling(m)
    const lb = luftebehov(c)
    const la = lufteareal(m)
    const brukt = c.vindustype === 'brukt-1' || c.vindustype === 'brukt-koblet'
    const grunn = la.inn + la.ut
    const r: string[] = [
      'Bygget for gjør-det-selv: bare rektangulære åpninger, standard trelast (48 × 98, 19 × 148/98, 12 mm kryssfiner) og rette kapp. Hvert vindu står i sitt eget fag med en felles 2 × 48-post mot nabovinduet – mest mulig glass og sol til plantene, uten spesialtilpasset glass.',
      `Det er plass til ${tot} vinduer à ${Math.round((rW - KLARING) / 10)} × ${Math.round((rH - KLARING) / 10)} cm: ${[...per.entries()].map(([s, n]) => `${n} på ${SIDE_NAVN[s]}`).join(', ')}. Råhullet er 20 mm større enn vinduet (10 mm kiling rundt).`,
      `Lufting gavl til gavl: kjølig luft trekkes inn gjennom lamellfeltet nederst i døra (${SIDE_NAVN[dorside]}), varm luft stiger og går ut gjennom lamellventilen rett under mønet i ${SIDE_NAVN[avtrekkSide]} – ${f1(la.hoydeforskjell / 1000, 1)} m høydeforskjell gir skorsteinseffekt. Begge kan lukkes med en innvendig lem om vinteren.`,
      `Krav ${Math.round(lb.andel * 100)} % av gulvarealet (${f1(lb.gulv, 1)} m²) = ${f1(lb.krav)} m² effektivt. Lamellene gir ${f1(grunn)} m² (${f1(la.inn)} nede + ${f1(la.ut)} oppe) som grunnlufting${grunn + 1e-9 < lb.krav ? ' – det rekker ikke alene' : ''}. ${la.nVindu} åpningsbare vinduer på langveggene gir ${f1(la.vindu)} m² ekstra på varme dager${grunn + la.vindu >= lb.krav ? ', og sammen dekker de kravet' : ' – åpne døra i tillegg på de varmeste dagene'}.`,
      'Snu gjerne drivhuset så døra (inntaket) vender mot den vanligste sommervinden – da presser vinden luft inn nede og ut oppe i motsatt gavl.',
      'Mål opp ALLE vinduene før du bygger, og sorter dem etter størrelse. Er de ulike, still inn vindusmålet etter de minste og kil/forer opp de største – eller sett like vinduer på samme vegg.',
    ]
    if (brukt) {
      r.push('Brukte vinduer: sjekk for råte i bunnkarmen og løs kitt. Gammel maling/kitt (før ca. 1980) kan inneholde bly eller PCB – ikke slip tørt; bruk fuktig skraping, munnbind og lever avfallet som farlig avfall.')
      r.push('Skift løs kitt med linoljekitt, mal rammene med linoljemaling, og skru de faste vinduene gjennom karmen inn i bærestenderne (rustfrie karmskruer). De åpningsbare hengsles i siden og får stormkrok.')
    } else if (c.vindustype === 'herdet') {
      r.push('Herdet glass kan ikke kappes etterpå – bestill rektangulære ruter på mål etter rammene du har bygget (mål innvendig fals + 2 × 12 mm). Legg glasset i silikon/glasspakning og skru på glasslister.')
    } else {
      r.push('Kanalplatene kappes rett med fintannet sag. Tape kanalene i overkant (tett) og underkant (filter) så det ikke kommer inn smuss og alger.')
    }
    if (m.inn.glasstak) {
      const tp = takplater(c)
      r.push(`Glasstaket er ${tp.t} mm kanalplater i polykarbonat. Med snølast ${f1(tp.q)} kN/m² på taket tåler platene ${tp.maks} mm spenn – sperrene står derfor c/c ${tp.cc} mm${tp.cc < 600 ? ' (tettere enn vanlig 600)' : ''}${tp.t === 16 ? ', og platene er 16 mm fordi 10 mm ikke holdt' : ''}. Kost av tung snø.`)
    }
    r.push(`Avstivning uten synlige stag: glassfeltene gir ingen stivhet, så hver vegg har et smalt, tett felt i hver ende (${Math.round(Math.min(...m.skiver.map((k) => k.b)) / 10)}–${Math.round(Math.max(...m.skiver.map((k) => k.b)) / 10)} cm) kledd på innsiden med 12 mm konstruksjonskryssfiner. Det er det smaleste en veggskive kan være (h/4, NS-EN 1995-1-1 9.2.4.2) – brystningen og gavltrekanten alene kan ikke avstive vindusfeltene. Feltene er like i begge ender, så vinduene står midt på veggen.`)
    const svak = skiveKontroller(m, c).filter((k) => k.utnyttelse > 1)
    if (svak.length) r.push(`Avstivning: ${svak.map((k) => k.komponent.replace('Veggskiver ', '')).join(' og ')} har for lite tett vegg til veggskiver (minst ${Math.round((m.niva.plate - m.niva.svill) / 4 / 10)} cm brede felt i full høyde). Gjør gavlen bredere, velg smalere dør, eller flytt døra til en langvegg.`)
    if (hevet) r.push(`Vegghøyden er hevet til ${Math.round(m.inn.H / 10)} cm så vinduene og døra får plass med overligger og dobbel toppsvill.`)
    r.push('Gulv: bordgulvet har luft mellom bordene. Vil du dyrke rett i jorda, kan du droppe gulvbordene i et felt og lage plantebed mellom bjelkene.')
    return r
  },
  ekstraSteg: (m, c) => {
    const vs = vinduSpec(c, maal(c).rW, maal(c).rH)
    const { tot } = vinduTelling(m)
    const p = plan(c)
    const la = lufteareal(m)
    const sMin = Math.min(...Object.values(p.spiker).map((x) => x ?? 75))
    return [
      {
        trinn: 'reisverk',
        tittel: 'Veggskiver (avstivning)',
        tekst: `Kle de tette endefeltene i full høyde (ett i hver ende av hver vegg) på innsiden med 12 mm konstruksjonskryssfiner (utvendig kvalitet), fra bunnsvill til toppsvill. Platekantene skal ligge på stender/svill. Spikre med ringspiker 2,8 × 50 c/c ${sMin} langs alle kanter og c/c 150 i feltet. Gjør dette før vinduene settes inn – veggen står da stivt i lodd.`,
        verktoy: ['sirkelsag', 'spikerpistol/hammer'],
        tidTimer: 1 + m.skiver.length * 0.4,
      },
      {
        trinn: 'kledning',
        tittel: 'Vinduer og glassdør',
        tekst: `${vs.egenRamme ? `Bygg ${tot} rektangulære vindusrammer av lekt ${vs.rammeProfil} (limt og skrudd i hjørnene, rette kapp) etter kapplista, og ${c.vindustype === 'polykarbonat' ? 'skru kanalplatene på med tetningsskiver og glasslist' : 'legg det herdede glasset i pakning og skru på glasslister'}. Sett rammene i råhullene med 10 mm kiling, i flukt med kledningen.` : `Sett de ${tot} vinduene i råhullene med 10 mm kiling rundt – ytterflaten i flukt med kledningen – og skru de faste gjennom karmen inn i bærestenderne.`} ${la.nVindu} vinduer på langveggene hengsles i siden (to hengsler + stormkrok) så de kan åpnes om sommeren. Glassdøra bygges av 48 × 98 med et 48 × 223 sparkebord nederst, lamellfelt over det og rigel under glasset; heng den med to hengsler.`,
        tidTimer: 1 + tot * (vs.egenRamme ? 0.9 : 0.45),
        advarsel: m.advarsler.find((a) => a.includes('råhøyde')),
      },
      {
        trinn: 'kledning',
        tittel: 'Lufteventiler (lameller)',
        tekst: `Inntaket er lamellfeltet nederst i døra (${p.dorVentH} mm høyt), avtrekket en rektangulær ventil rett under mønet i motsatt gavl, over vindusrekka: brystningsrem på overliggerne under, stender i hver side og vanlig overligger. Lamellene er bord 19 × 98 skrudd skrått (45°, faller utover) til skråkappede klosser i sidene, c/c 70. Stift insektnett bak, og lag en innvendig lem av bord som kan henges foran om vinteren.`,
        tidTimer: 2,
      },
    ]
  },
  ekstraLinjer: (m, c) => {
    const p = plan(c)
    const m2 = m.skiver.reduce((a, k) => a + (k.b * k.h) / 1e6, 0)
    if (m2 <= 0) return []
    const areal = Math.ceil(m2 * 1.15 * 10) / 10
    const pris = prisFor('kryssfiner-12') || SKIVE_PRIS
    const sMin = Math.min(...Object.values(p.spiker).map((x) => x ?? 75))
    const omkrets = m.skiver.reduce((a, k) => a + 2 * (k.b + k.h), 0) / 1000
    const spiker = Math.ceil((omkrets / (sMin / 1000) + m2 * 45) / 100) * 100
    return [
      { navn: 'Konstruksjonskryssfiner 12 mm, utvendig kvalitet (veggskiver)', spesifikasjon: `${f1(m2, 1)} m² + 15 % kapp`, antall: areal, enhet: 'm²', kategori: 'konstruksjon', prisId: 'kryssfiner-12', prisKr: Math.round(areal * pris) },
      { navn: 'Ringspiker 2,8 × 50 varmforsinket (veggskiver)', spesifikasjon: `c/c ${sMin} kant / 150 felt`, antall: spiker, enhet: 'stk', kategori: 'festemidler', prisId: 'skrue', prisKr: Math.round(spiker * 0.3) },
    ]
  },
  beregning: (m, c) => {
    const lb = luftebehov(c)
    const la = lufteareal(m)
    const { dorside, avtrekkSide } = maal(c)
    const kontroller: BeregningKontroll[] = [
      {
        komponent: 'Lufting – inntak nede (dørgavl)',
        tverrsnitt: 'lamellfelt i døra',
        kontroll: 'Lufteareal',
        utnyttelse: la.inn > 0 ? lb.halv / la.inn : 9.99,
        krav: `≥ ${f1(lb.halv)} m² (½ av ${Math.round(lb.andel * 100)} % av gulvarealet)`,
        detalj: `${f1(la.inn)} m² effektivt`,
        kommentar: `I ${SIDE_NAVN[dorside]}. Effektivt areal = hull × 0,6 (lameller) × 0,7 (insektnett).${la.inn < lb.halv ? ` Resten dekkes av ${la.nVindu} åpningsbare vinduer (${f1(la.vindu)} m²) og åpen dør på varme dager.` : ''}`,
      },
      {
        komponent: 'Lufting – avtrekk oppe (bakgavl)',
        tverrsnitt: 'lamellventil under mønet',
        kontroll: 'Lufteareal',
        utnyttelse: la.ut > 0 ? lb.halv / la.ut : 9.99,
        krav: `≥ ${f1(lb.halv)} m²`,
        detalj: `${f1(la.ut)} m² effektivt`,
        kommentar: `I ${SIDE_NAVN[avtrekkSide]}, ${f1(la.hoydeforskjell / 1000, 1)} m over inntaket (skorsteinseffekt).`,
      },
      {
        komponent: 'Lufting – sommer (med åpningsbare vinduer)',
        tverrsnitt: `${la.nVindu} vinduer + lameller`,
        kontroll: 'Lufteareal',
        utnyttelse: lb.krav / Math.max(1e-6, la.inn + la.ut + la.vindu),
        krav: `≥ ${f1(lb.krav)} m² (${Math.round(lb.andel * 100)} % av gulvarealet)`,
        detalj: `${f1(la.inn + la.ut + la.vindu)} m² effektivt`,
        kommentar: 'Sidehengslede vinduer helt åpne (≈ 0,9 av glassarealet). Døra er ekstra og ikke regnet med.',
      },
    ]
    if (m.inn.glasstak) {
      const tp = takplater(c)
      kontroller.push({
        komponent: `Takplate kanalplate ${tp.t} mm`,
        tverrsnitt: `${tp.t} mm PC`,
        kontroll: 'Spenn mellom sperrer (snø)',
        utnyttelse: m.sperreCC / tp.maks,
        ccMm: m.sperreCC,
        krav: `c/c ≤ ${tp.maks} mm ved ${f1(tp.q)} kN/m²`,
        kommentar: `Typiske produsentverdier for kanalplater opplagt på sperrene (H-profil) – kontroller mot valgt produkt.${m.sperreCC < 600 ? ` Sperrene er satt tettere (c/c ${m.sperreCC}) for at platene skal holde.` : ''}`,
      })
    }
    kontroller.push(...skiveKontroller(m, c))
    // Brystningsremmen bærer vinduet.
    const { rW, rH } = maal(c)
    const vekt = VINDUSVEKT[String(c.vindustype)] ?? 15
    const qk = (vekt * ((rW - KLARING) / 1000) * ((rH - KLARING) / 1000) * 9.81) / 1000 / (rW / 1000)
    const rem = dimensjonerDrager({ spennM: Math.min(600, rW) / 1000, lastbreddeM: 0, flatelaster: [], ekstraLinjelaster: [{ navn: 'Vindu (glass + ramme)', type: 'egen', qk }], sidestottet: true, opplegglengdeMm: 48, kandidater: [tverrsnitt(98, 48, 1, 'C24', 'bjelke-48x98')] })
    rem.kontroll.navn = 'Brystningsrem (vindusvekt)'
    return {
      deler: { 'Brystningsrem (vindusvekt)': rem },
      kontroller,
      forutsetninger: [
        { navn: 'Lufteareal (krav)', verdi: `${Math.round(lb.andel * 100)} % av gulvarealet = ${f1(lb.krav)} m²`, kilde: 'Vanlig dimensjonering for drivhus (≈ 1/6 av gulvarealet); NS-EN 13031-1 som referanse' },
        { navn: 'Avstivning', verdi: 'Veggskiver 12 mm kryssfiner, ringspiker 2,8 × 50', kilde: 'NS-EN 1995-1-1, 9.2.4.2 (metode A); F_f,Rk ≈ 0,6 kN per spiker (anslått)', usikker: true },
        { navn: 'Vindusvekt', verdi: vekt, enhet: 'kg/m²', kilde: 'Anslått for valgt vindustype' },
        ...(m.inn.glasstak ? [{ navn: 'Takplater', verdi: `Kanalplate polykarbonat ${takplater(c).t} mm, sperrer c/c ${m.sperreCC}`, kilde: 'Typiske produsentverdier – kontroller mot valgt produkt', usikker: true }] : []),
      ],
      merknader: [
        'Drivhuset er prosjektert som et lite, uoppvarmet privat veksthus. NS-EN 13031-1 (veksthus) er brukt som referanse for laster og glassdekke sammen med NS-EN 1990, NS-EN 1991-1-3 (snø), NS-EN 1991-1-4 (vind) og NS-EN 1995-1-1 (tre).',
        'Glass i vegger bæres av brystningsremmen; overliggerne bærer tak og vegg over åpningene. Glassfeltene regnes ikke som avstivende – vindkrefter tas av veggskiver av kryssfiner i de tette fagene (skjult bak kledningen).',
      ],
      standarder: [{ kode: 'NS-EN 13031-1:2019', tittel: 'Veksthus – prosjektering og bygging (referanse)' }],
    }
  },
})

const VINDUSTYPE: OptionGroup = {
  key: 'vindustype',
  label: 'Vinduer',
  choices: [
    { id: 'brukt-1', label: 'Brukte vinduer', note: 'Ett lag glass – gjenbruk fra Finn, riving eller loftet' },
    { id: 'brukt-koblet', label: 'Brukte koblede', note: 'To rammer med glass – varmere, holder lenger på varmen' },
    { id: 'herdet', label: 'Herdet glass', note: 'Egenbygde rammer 36 × 48 med 4 mm herdet glass' },
    { id: 'polykarbonat', label: 'Polykarbonat', note: 'Kanalplater 10 mm – lett, slagfast og rimelig' },
  ],
}

const BRYSTNING: OptionGroup = {
  key: 'brystning',
  label: 'Brystning (kledd vegg under vinduene)',
  choices: [
    { id: '40', label: '40 cm' },
    { id: '60', label: '60 cm' },
    { id: '80', label: '80 cm', note: 'Plantebenk i brysthøyde' },
  ],
}

const VINDUSFARGE_VALG: OptionGroup = {
  key: 'vindusfarge',
  label: 'Rammefarge',
  choices: [
    { id: 'sort', label: 'Sort' },
    { id: 'hvit', label: 'Hvit' },
    { id: 'gra', label: 'Grå' },
    { id: 'tre', label: 'Treverk' },
  ],
}

const TAKTEKKE_VALG: OptionGroup = {
  key: 'taktekke',
  label: 'Tak',
  choices: [
    { id: 'glass', label: 'Glasstak', note: 'Kanalplater polykarbonat 10 mm' },
    { id: 'papp', label: 'Tett tak', note: 'Kryssfiner + to-lags takpapp (skygge)' },
  ],
}

const LUFTING_VALG: OptionGroup = {
  key: 'luftemengde',
  label: 'Lufting',
  choices: [
    { id: 'standard', label: 'Standard', note: '≈ 17 % av gulvarealet (1/6)' },
    { id: 'ekstra', label: 'Ekstra', note: '≈ 25 % – varme somre, sørvendt' },
  ],
}

const DORSIDE_VALG: OptionGroup = {
  key: 'dorside',
  label: 'Dør',
  choices: [
    { id: 'front', label: 'Front' },
    { id: 'venstre', label: 'Venstre' },
    { id: 'hoyre', label: 'Høyre' },
    { id: 'bak', label: 'Bak' },
  ],
}

const TAKTYPE_DRIVHUS: OptionGroup = {
  key: 'taktype',
  label: 'Taktype',
  choices: [
    { id: 'saltak', label: 'Saltak', patch: { takvinkel: 30 } },
    { id: 'pulttak', label: 'Pulttak', patch: { takvinkel: 15 } },
  ],
}

export const drivhus: ProductTemplate<DrivhusConfig> & PlanUtvidelser<DrivhusConfig> = {
  id: 'drivhus',
  navn: 'Drivhus',
  ikon: 'faSeedling',
  bilde: '/images/products/drivhus-3d.webp',
  beskrivelse: 'Tegn drivhuset rundt vinduene du har – brukte vinduer i solid treramme, glasstak, lufting gavl til gavl og skjult avstivning. Enkelt å bygge selv.',
  seoBeskrivelse: 'Bygg drivhus av brukte vinduer: tegn det i 3D med dine vindusmål, og få stenderverk, materialliste, kappliste og byggeplan etter norsk standard.',
  tilgjengelig: true,
  fraPris: 349,
  leveranser: ['plan'],
  defaultConfig: {
    bredde: 350,
    dybde: 410,
    hoyde: 175,
    gulvbord: '28x120',
    kledningsbord: '19x148',
    vindusbredde: 90,
    vindushoyde: 120,
    vindustype: 'brukt-1',
    vindusfarge: 'sort',
    brystning: '40',
    dorbredde: 80,
    dorside: 'front',
    taktekke: 'glass',
    luftemengde: 'standard',
    taktype: 'saltak',
    takvinkel: 30,
    takutstikk: 15,
    takretning: 'bak',
    moneretning: 'dybde',
    takpapp: false,
    treslag: 'impregnert',
    farge: 'sort',
  },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 160, max: 500, step: 5, axis: 'x' },
    { key: 'dybde', label: 'Dybde', min: 140, max: 600, step: 5, axis: 'z' },
    { key: 'hoyde', label: 'Vegghøyde (minst)', min: 170, max: 260, step: 5, axis: 'y' },
    { key: 'vindusbredde', label: 'Vindusbredde (dine vinduer)', min: 40, max: 150, step: 1, axis: 'x', handle: false, markers: [60, 80, 90, 100] },
    { key: 'vindushoyde', label: 'Vindushøyde (dine vinduer)', min: 50, max: 160, step: 1, axis: 'y', handle: false, markers: [80, 100, 120] },
    { key: 'dorbredde', label: 'Dørbredde', min: 70, max: 100, step: 5, axis: 'x', handle: false },
    ...TAK_DIMENSJONER,
  ],
  alternativer: [VINDUSTYPE, VINDUSFARGE_VALG, BRYSTNING, LUFTING_VALG, TAKTEKKE_VALG, TAKTYPE_DRIVHUS, FALL_VALG, MONE_VALG, DORSIDE_VALG, KLEDNING_VALG, GULV_VALG],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'gran', 'royal', 'lerk', 'kebony']) },
    { key: 'farge', label: 'Farge / beis', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn']) },
  ],
  parts: [...FELLES_PARTS, { key: 'vegg', label: 'Vinduer og glassdør' }],
  ...metoder,
}
