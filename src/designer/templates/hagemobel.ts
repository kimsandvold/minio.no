import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Bom, BuildOptions, Hotspot } from '../types'
import type { BomLinePlan, HefteInfo, KapplisteDelPlan, MonteringSteg } from '../plan-typer'
import { TRESLAG } from '../materials'
import { PRISER } from '../priser'
import { rundOppKapp } from '../geometri'
import { ende, kappCm, lagMatFabrikk, type V3 } from './smaa-felles'
import { niPris } from './fuglekasse'
import { lagKappeplan, type KappeplanProfil } from '../plan-kapp'
import { B, FLATER, INNTREKK, LAGER, P48, P98, PPE, T, delGeom, rekt, type Del, type P2 } from './hagebenk'

/**
 * Hagemøbler i samme serie som hagebenken: bord, sofa og hjørnesofa.
 *
 * Alt bygges av samme modul: to rette gavler i 48 × 98, en skjult ramme i
 * 48 × 98 C24 som bærer lasten, og en flate av spiler, planker eller
 * terrassebord. Sofaene har rette stolper, og ryggen settes skrått imellom dem
 * (15°), så bare lektene i ryggen skråkappes. Rette bord kler baksiden, og en
 * topplanke dekker stolper og lekter, så ryggen er pen fra alle kanter. Hjørnesofaen er to slike moduler
 * satt i vinkel.
 */

/** Sete- og ryggputene sofaene er tegnet rundt (cm). Ryggputa er `r` høy. */
export const PUTE = { b: 60, d: 60, t: 12, r: 40 }
/** Standard rygghøyde: ryggputene stikker 5 cm opp over topplanken (46 = i flukt). */
export const RYGGHOYDE = 41
/** Overkant armlene over liggeflaten. */
const ARM = 30
/** Ryggens helling bakover. */
export const HELLING = 15
const TAN = Math.tan((HELLING * Math.PI) / 180)
const COS = Math.cos((HELLING * Math.PI) / 180)
const SIN = Math.sin((HELLING * Math.PI) / 180)
/** Vannrett bredde av en skråstilt 48 mm lekt. */
const LB = T / COS
/** Lektenes forkant øverst ligger så langt bak stolpens forkant at ryggflaten flukter med topplankens forkant. */
const NED = 2.2
/** Klaring mellom setet og nederste ryggbord, målt langs ryggen. Skjules av seteputa. */
const KLAR = 4.6
/** Øverste ryggbord ligger så langt nede på lekten at hjørnet går klar av topplanken. */
const TOPPKLAR = 1.3
/** Topplanken: 48 × 148 mm på flask, med lite overheng bak. */
const BT = 14.8
const P148 = '48 × 148 mm'
const OVERHENG = 1.2

/** Uten bakvegg stikker topplanken bare ut bak, så ryggputene ligger rett mot ryggen. */
const OVERHENG_APEN = 4.8
/** Sidebordets lengde utenfor gavlen (pluss egen gavl). */
const BORD = 45

/** lav: begge bein i setehøyde · apen: stolpe bak, uten armlene · ingen: gavlen hører til naboen. */
type Gavl = 'lav' | 'apen' | 'arm' | 'rygg' | 'ingen'

/** Hva sofaen har i enden. */
export type Ende = 'arm' | 'bord' | 'ingen'
export const endeAv = (v: unknown): Ende => (v === 'bord' || v === 'ingen' ? v : 'arm')
export const gavlFor = (e: Ende): Gavl => (e === 'arm' ? 'arm' : 'apen')

export interface Modul {
  id: string
  /** Lengde mellom gavlene. */
  Li: number
  H: number
  sete: string
  n: number
  /** Rygghøyde over flaten. Utelatt = uten rygg. */
  rygg?: number
  v: Gavl
  h: Gavl
  /** Vinkelbein: to planker i 90° per bein, og sarg på langsidene. Brukes på bordene. */
  vinkelbein?: boolean
  /** Bakside og topplanke forlenges forbi modulen (hjørnesofa), i cm. */
  forleng?: { bakV?: number; toppV?: number; toppH?: number; stolper: number }
  /** Bakvegg av rette bord. Utelatt = med. */
  bakside?: boolean
  /** Forstavelse på delene (sidebordet bygges i et eget steg). */
  gruppe?: string
  /** Navn på flaten: «Sete» eller «Bord». */
  flate: string
}

/** Pute: senter, bredde langs U, høyde langs V og tykkelse på tvers. */
export interface Pute { O: V3; U: V3; V: V3; b: number; h: number; t: number; type: 'sete' | 'rygg' }

/** Ankerpunkt for en tilvalg-prikk i 3D. */
export interface Anker { id: string; O: V3 }

export interface Mobel {
  deler: Del[]
  puter: Pute[]
  moduler: Modul[]
  /** Sidebord som henger på enden av en modul. */
  bord?: Modul[]
  ankre?: Anker[]
}

const MERK = `Begge ender kappes ${HELLING}°, parallelt`
const X: V3 = [1, 0, 0]
const Y: V3 = [0, 1, 0]
const Z: V3 = [0, 0, 1]

export const flate = (sete: string) => FLATER[sete] ?? FLATER.spiler
const ryggFlate = (sete: string) => (sete === 'terrasse' ? FLATER.planker : flate(sete))
export const dybdeAv = (sete: string, n: number) => n * flate(sete).b + (n - 1) * flate(sete).fuge
export const modulLengde = (m: Modul) => m.Li + 2 * T
const antTraverser = (m: Modul) => Math.max(1, Math.ceil((m.Li - 2 * T - B) / flate(m.sete).maksCc)) + 1
const antRygg = (m: Modul) => { const r = ryggFlate(m.sete); return m.rygg ? Math.max(2, Math.floor((m.rygg / COS - TOPPKLAR - KLAR + r.fuge) / (r.b + r.fuge))) : 0 }
/** Hvor langt ryggbordenes forside stikker fram fra lektenes øvre forkant, `ned` cm under toppen. */
const framspring = (sete: string, ned: number) => ned * TAN + ryggFlate(sete).t / COS
/** Plassen den skrå enderyggen tar av setet i hjørnet, målt fra innsiden av gavlen. */
export const endePlass = (sete: string, rygg: number) => NED_ENDE + framspring(sete, rygg - KLAR * COS) + 0.5
/** Lektene på enden flukter med lektene i den korte modulen. */
const NED_ENDE = B - NED - T
/** Dybden av en modul med rygg, fra forkant til baksiden av stolpene. */
export const modulDybde = (m: Modul) => dybdeAv(m.sete, m.n) + 0.4 + B
export const bakTykkelse = (sete: string, bakside = true) => (bakside ? ryggFlate(sete).t : 0)
/** Hvor langt topplanken dekker inn foran stolpenes bakside. */
export const toppDekke = (sete: string, bakside = true) => BT - toppUt(sete, bakside)
export const toppUt = (sete: string, bakside = true) => (bakside ? bakTykkelse(sete) + OVERHENG : OVERHENG_APEN)
/** Antall bord på baksiden: fra topplanken og ned til underkant ramme. */
const antBak = (m: Modul) => { const r = ryggFlate(m.sete); return m.rygg && m.bakside !== false ? Math.round((m.rygg + flate(m.sete).t + B + r.fuge) / (r.b + r.fuge)) : 0 }

/** Alle delene i én modul, sentrert i x og z med forkanten mot +z. */
export function modulDeler(m: Modul): Del[] {
  const fl = flate(m.sete)
  const D = dybdeAv(m.sete, m.n)
  const { H, Li } = m
  const L = modulLengde(m)
  const su = H - fl.t
  const zf = D / 2
  const zr = -zf - 0.4 // forkant bakbein når modulen har rygg
  const yT = H + (m.rygg ?? 0)
  const deler: Del[] = []
  const iZY = (pts: P2[], x: number, tykk = T) => ({ pts, tykk, U: Z, V: Y, W: X, O: [x, 0, 0] as V3 })
  const langs = (l: number, y0: number, y1: number, z0: number, dz: number) => ({ pts: rekt(-l / 2, l / 2, y0, y1), tykk: dz, U: X, V: Y, W: Z, O: [0, 0, z0] as V3, akse: X, lengde: l })
  const p = (navn: string, i: string | number) => `${m.gruppe ? `${m.gruppe}-` : ''}${navn}-${m.id}-${i}`

  // Ramme.
  const inn = m.vinkelbein ? T : 1.5
  const zBak = m.rygg ? zr - B + 1.5 : -zf + inn
  for (const [e, s] of [['v', -1], ['h', 1]] as const) {
    deler.push({ navn: 'Bæreplank', part: 'ramme', pid: p('baere', e), profil: P98, lengde: zf - inn - zBak, ...iZY(rekt(zBak, zf - inn, su - B, su), s < 0 ? -Li / 2 : Li / 2 - T), akse: Z, ut: [s, 0, 0] })
  }
  const Lv = Li - 2 * T
  const vi = m.vinkelbein ? T : INNTREKK
  const vz = [zf - vi - T, -zf + vi]
  vz.forEach((z, i) => deler.push({ navn: 'Vange', part: 'ramme', pid: p('vange', i), profil: P98, ...langs(Lv, su - B, su, z, T), ut: [0, 0, i ? -1 : 1] }))
  const nT = antTraverser(m)
  for (let i = 0; i < nT; i++) {
    deler.push({
      navn: 'Travers', part: 'ramme', pid: p('travers', i), profil: P98, lengde: vz[0] - vz[1] - T,
      ...iZY(rekt(vz[1] + T, vz[0], su - T, su), -Lv / 2 + ((Lv - B) * i) / (nT - 1), B), akse: Z, ut: [0, 1, 0],
    })
  }

  if (m.vinkelbein) {
    for (const [i, z] of [zf - T, -zf].entries()) {
      deler.push({ navn: 'Sarg', part: 'ramme', pid: p('sarg', i), profil: P98, ...langs(Li - 2 * B, su - B, su, z, T), ut: [0, 0, i ? -1 : 1] })
      for (const [e, x] of [['v', -Li / 2], ['h', Li / 2 - B]] as const) {
        deler.push({ navn: 'Innerbein', part: 'bein', pid: p('innerbein', `${e}${i}`), profil: P98, lengde: su, pts: rekt(x, x + B, 0, su), tykk: T, U: X, V: Y, W: Z, O: [0, 0, z], akse: Y, ut: [0, 0, i ? -1 : 1] })
      }
    }
  }

  // Gavler.
  const rf = ryggFlate(m.sete)
  const nR = antRygg(m)
  const Ls = Li - 0.6
  for (const [e, s, type] of [['v', -1, m.v], ['h', 1, m.h]] as const) {
    if (type === 'ingen') continue
    const x0 = s < 0 ? -L / 2 : L / 2 - T
    const yF = type === 'arm' ? H + ARM - T : type === 'rygg' ? yT : H
    const bein = (navn: string, id: string, z: number, y: number, r: number) => deler.push({ navn, part: 'bein', pid: p('bein', `${e}${id}`), profil: P98, lengde: y, ...iZY(rekt(z, z + B, 0, y), x0), akse: Y, ut: [s, 0, r] })
    bein(type === 'rygg' ? 'Stolpe' : m.rygg ? 'Forbein' : 'Bein', 'f', zf - B, yF, 0.6)
    if (m.rygg && type !== 'lav') bein('Stolpe', 'b', zr - B, yT, -0.6)
    else if (m.rygg) bein('Bein', 'b', zr - B, H, -0.6)
    else bein('Bein', 'b', -zf, H, -0.6)
    const z0 = m.rygg ? zr : -zf + B
    deler.push({ navn: 'Toppstykke', part: 'bein', pid: p('topp', e), profil: P98, lengde: zf - B - z0, ...iZY(rekt(z0, zf - B, H - B, H), x0), akse: Z, ut: [s, 0.5, 0] })
    // Armlenet stikker ut på utsiden, så putene får full bredde.
    if (type === 'arm') deler.push({ navn: 'Armlene', part: 'arm', pid: p('arm', e), profil: P98, lengde: zf - zr, ...iZY(rekt(zr, zf, H + ARM - T, H + ARM), s < 0 ? -L / 2 - B + T : L / 2 - T, B), akse: Z, ut: [0, 1, 0] })
    if (type === 'rygg') {
      // Skrå rygg på enden (hjørnet), i flukt med ryggen på den korte modulen.
      const y1 = yT
      const xt = Li / 2 - NED_ENDE // lektenes forkant øverst
      const xb = xt - (y1 - H) * TAN
      const bakFlate = (y: number) => zr - NED + framspring(m.sete, y1 - y) + 0.4
      for (const [i, z] of [bakFlate(H), zf - B - T - 0.2].entries()) {
        deler.push({
          navn: 'Endelekt', part: 'rygg', pid: p('endelekt', i), profil: P48, lengde: (y1 - H) / COS + T * TAN,
          pts: [[xb, H], [xb + LB, H], [xt + LB, y1], [xt, y1]], tykk: T, U: X, V: Y, W: Z, O: [0, 0, z], akse: [SIN, COS, 0],
          endeA: ende(HELLING, 'gjaering'), endeB: ende(HELLING, 'gjaering'), merknad: MERK, ut: [1, 0.4, 0],
        })
      }
      for (let i = 0; i < nR; i++) {
        const a = (y1 - H) / COS - TOPPKLAR - rf.b - i * (rf.b + rf.fuge)
        const z = bakFlate(H + a * COS)
        const zs = zf + T // helt fram til ryggen på den korte modulen
        deler.push({ navn: `Ende${rf.ental.toLowerCase()}`, part: 'rygg', pid: p('ende', i), profil: rf.profil, lengde: zs - z, pts: rekt(z, zs, 0, rf.b), tykk: rf.t, U: Z, V: [SIN, COS, 0], W: [-COS, SIN, 0], O: [xb + a * SIN, H + a * COS, 0], akse: Z, ut: [-1, 0.2, 0] })
      }
    }
  }

  // Flate.
  for (let i = 0; i < m.n; i++) {
    deler.push({ navn: `${m.flate}${fl.ental.toLowerCase()}`, part: 'sete', pid: p('sete', i), profil: fl.profil, ...langs(Ls, su, H, zf - fl.b - i * (fl.b + fl.fuge), fl.b), ut: [0, 1, 0] })
  }

  // Rygg: bord på skrå lekter som står på setet og festes i stolpene øverst.
  if (m.rygg) {
    const y1 = yT
    const zt = zr - NED
    const zb = zt + (y1 - H) * TAN
    for (let i = 0; i < nR; i++) {
      const a = (y1 - H) / COS - TOPPKLAR - rf.b - i * (rf.b + rf.fuge)
      deler.push({ navn: `Rygg${rf.ental.toLowerCase()}`, part: 'rygg', pid: p('rygg', i), profil: rf.profil, lengde: Ls, pts: rekt(-Ls / 2, Ls / 2, 0, rf.b), tykk: rf.t, U: X, V: [0, COS, -SIN], W: [0, SIN, COS], O: [0, H + a * COS, zb - a * SIN], akse: X, ut: [0, 0.2, 1] })
    }
    const xs: Array<[string, number]> = [['v', -Li / 2], ['h', Li / 2 - T]]
    if (Li > 120) xs.push(['m', -T / 2])
    for (const [e, x] of xs) deler.push({
      navn: 'Rygglekt', part: 'rygg', pid: p('lekt', e), profil: P48, lengde: (y1 - H) / COS + T * TAN,
      ...iZY([[zb - LB, H], [zb, H], [zt, y1], [zt - LB, y1]], x), akse: [0, COS, -SIN],
      endeA: ende(HELLING, 'gjaering'), endeB: ende(HELLING, 'gjaering'), merknad: MERK, ut: [0, 0, -1],
    })

    // Bakside: rette bord utenpå stolpene, helt ut til endene.
    const zb0 = zr - B
    const { bakV = 0, toppV = 0, toppH = 0 } = m.forleng ?? {}
    const nB = antBak(m)
    const hB = nB * rf.b + (nB - 1) * rf.fuge
    for (let i = 0; i < nB; i++) {
      const y = yT - rf.b - i * (rf.b + rf.fuge)
      deler.push({ navn: `Bak${rf.ental.toLowerCase()}`, part: 'rygg', pid: p('bak', i), profil: rf.profil, lengde: L + bakV, pts: rekt(-L / 2 - bakV, L / 2, y, y + rf.b), tykk: rf.t, U: X, V: Y, W: Z, O: [0, 0, zb0 - rf.t], akse: X, ut: [0, 0, -1] })
    }
    if (nB && Li > 120) deler.push({ navn: 'Baklekt', part: 'rygg', pid: p('baklekt', 0), profil: P48, lengde: hB, ...iZY(rekt(zb0, zb0 + T, yT - hB, yT), T / 2 + 0.3), akse: Y, ut: [0, 0, -1] })
    deler.push({
      navn: 'Topplanke', part: 'arm', pid: p('topplanke', 0), profil: P148, lengde: L + toppV + toppH,
      pts: rekt(-L / 2 - toppV, L / 2 + toppH, yT, yT + T), tykk: BT, U: X, V: Y, W: Z, O: [0, 0, zb0 - toppUt(m.sete, m.bakside !== false)], akse: X, ut: [0, 1, 0],
    })
  }
  return deler
}

/** Sidebord på enden av en modul: samme ramme og flate, med én egen gavl ytterst. */
export function sidebord(m: Modul, e: 'v' | 'h'): { modul: Modul; deler: Del[] } {
  const modul: Modul = { id: `${m.id}${e}`, Li: BORD, H: m.H, sete: m.sete, n: m.n, v: 'ingen', h: 'lav', gruppe: 'sidebord', flate: 'Bord' }
  const tx = modulLengde(m) / 2 + BORD / 2
  const deler = modulDeler(modul).map((d) => ({ ...d, O: [d.O[0] + tx, d.O[1], d.O[2]] as V3 }))
  return { modul, deler: e === 'h' ? deler : speil({ deler, puter: [], moduler: [] }).deler }
}

/** Ankre for prikkene i en ende: armlene og sidebord, også når de er av. */
export const endeAnkre = (m: Modul, e: 'v' | 'h', navn: string): Anker[] => {
  const s = e === 'v' ? -1 : 1
  return [
    { id: `arm-${navn}`, O: [s * (modulLengde(m) / 2), m.H + ARM + 5, 14] },
    { id: `bord-${navn}`, O: [s * (modulLengde(m) / 2 + BORD / 2), m.H + 5, 0] },
  ]
}
export const bakAnker = (m: Modul): Anker => ({ id: 'bakside', O: [0, m.H + (m.rygg ?? 0) - 14, -modulDybde(m) + dybdeAv(m.sete, m.n) / 2 - 6] })

/** Prikkene: hver ende kan ha armlene, sidebord eller være åpen, og bakveggen kan tas bort. */
export function sofaPrikker(ender: Array<{ felt: string; navn: string; verdi: Ende }>, bakside: boolean): Hotspot[] {
  return [
    ...ender.flatMap(({ felt, navn, verdi }): Hotspot[] => [
      { id: `arm-${felt}`, tittel: `Armlene ${navn}`, tekst: 'Bredt armlene i 48 × 98 mm. Bytter ut sidebordet hvis du har valgt det.', aktiv: verdi === 'arm', paa: { [felt]: 'arm' }, av: { [felt]: 'ingen' } },
      { id: `bord-${felt}`, tittel: `Sidebord ${navn}`, tekst: 'Fast bord på 45 cm i høyde med setet – plass til kaffe, bok og lykt. Bytter ut armlenet.', aktiv: verdi === 'bord', paa: { [felt]: 'bord' }, av: { [felt]: 'ingen' } },
    ]),
    { id: 'bakside', tittel: 'Bakvegg', tekst: 'Kledd bakside som skjuler stolper og støtter. Ta den bort hvis sofaen skal stå inntil en vegg – da sparer du materialer.', aktiv: bakside, paa: { bakside: true }, av: { bakside: false } },
  ]
}

export const ENDEVALG = [
  { id: 'arm', label: 'Armlene' },
  { id: 'bord', label: 'Sidebord', note: '45 cm bord i høyde med setet.' },
  { id: 'ingen', label: 'Åpen' },
]

/** Puter i en modul: `antall` plasser fra venstre gavl, eventuelt med hjørneplass til slutt. */
export function modulPuter(m: Modul, antall: number, hjorne = false): Pute[] {
  const D = dybdeAv(m.sete, m.n)
  const zf = D / 2
  const rygg = m.rygg ?? 0
  const h = PUTE.r
  const y0 = m.H + PUTE.t // ryggputene står oppå seteputene
  const ned = m.H + rygg - y0
  const zp = -zf - 0.4 - NED + framspring(m.sete, ned) // ryggens forside i høyde y0
  const nn = antall + (hjorne ? 1 : 0)
  const puter: Pute[] = []
  // Putene er myke: ryggputa synker litt ned i seteputa.
  const lav = y0 - 2.4
  for (let i = 0; i < nn; i++) {
    const x = -m.Li / 2 + 0.5 + PUTE.b * (i + 0.5)
    puter.push({ O: [x, m.H + PUTE.t / 2, zf - PUTE.d / 2], U: X, V: Z, b: PUTE.b - 0.6, h: PUTE.d - 0.6, t: PUTE.t, type: 'sete' })
    puter.push({ O: [x, lav + (h / 2) * COS + (PUTE.t / 2) * SIN, zp + 0.4 - (h / 2) * SIN + (PUTE.t / 2) * COS], U: X, V: [0, COS, -SIN], b: PUTE.b - 1, h, t: PUTE.t - 0.6, type: 'rygg' })
  }
  if (hjorne) {
    const xp = m.Li / 2 - NED_ENDE - framspring(m.sete, ned)
    const z0 = zp + PUTE.t / COS + 1
    puter.push({ O: [xp - 0.4 + (h / 2) * SIN - (PUTE.t / 2) * COS, lav + (h / 2) * COS + (PUTE.t / 2) * SIN, (z0 + zf) / 2], U: Z, V: [SIN, COS, 0], b: zf - z0, h, t: PUTE.t - 0.6, type: 'rygg' })
  }
  return puter
}

/** Snur en modul 90°, så forkanten peker mot −x, og flytter den. */
export function snu(deler: Del[], puter: Pute[], ankre: Anker[], tx: number, tz: number): { deler: Del[]; puter: Pute[]; ankre: Anker[] } {
  const r = ([x, y, z]: V3): V3 => [-z, y, x]
  return {
    deler: deler.map((d) => { const o = r(d.O); return { ...d, U: r(d.U), V: r(d.V), W: r(d.W), akse: r(d.akse), ut: r(d.ut), O: [o[0] + tx, o[1], o[2] + tz] } }),
    ankre: ankre.map((q) => { const o = r(q.O); return { ...q, O: [o[0] + tx, o[1], o[2] + tz] } }),
    puter: puter.map((q) => { const o = r(q.O); return { ...q, U: r(q.U), V: r(q.V), O: [o[0] + tx, o[1], o[2] + tz] } }),
  }
}

/** Speiler hele møbelet (venstre/høyre). */
export function speil(m: Mobel): Mobel {
  const s = (v: V3): V3 => [-v[0], v[1], v[2]]
  return {
    ...m,
    ankre: m.ankre?.map((q) => ({ ...q, O: s(q.O) })),
    deler: m.deler.map((d) => ({ ...d, U: s(d.U), V: s(d.V), W: s(d.W), akse: s(d.akse), ut: s(d.ut), O: s(d.O) })),
    puter: m.puter.map((q) => ({ ...q, U: s(q.U), V: s(q.V), O: s(q.O) })),
  }
}

/** Ytre mål i cm. */
export function ytreMaal(deler: Del[]): { x: number; y: number; z: number } {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const d of deler) for (const [u, v] of d.pts) for (const w of [0, d.tykk]) for (let i = 0; i < 3; i++) {
    const q = d.O[i] + d.U[i] * u + d.V[i] * v + d.W[i] * w
    min[i] = Math.min(min[i], q)
    max[i] = Math.max(max[i], q)
  }
  return { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] }
}

// ── 3D ──────────────────────────────────────────────────────────────

export interface Utseende { treslag: string; farge: string; understell: string }

export function byggMobel(mb: Mobel, c: Utseende, visPuter: boolean, opts?: BuildOptions): THREE.Group {
  const group = new THREE.Group()
  const topp = lagMatFabrikk(c.treslag, c.farge, opts, 0.72)
  const under = lagMatFabrikk(c.treslag, c.understell, opts, 0.76)
  for (const d of mb.deler) {
    const synlig = d.part === 'sete' || d.part === 'arm' || /^(rygg|ende|bak)-/.test(d.pid)
    const m = new THREE.Mesh(delGeom(d, opts?.tegning), (synlig ? topp : under)(d.pid))
    m.castShadow = true
    m.receiveShadow = true
    Object.assign(m.userData, {
      part: d.part, pid: d.pid, akse: [...d.akse],
      info: { navn: d.navn, profil: d.profil, lengdeCm: kappCm(d.lengde * 10) },
      explode: new THREE.Vector3(...d.ut).normalize().multiplyScalar(0.14),
    })
    group.add(m)
  }
  const bb = new THREE.Box3().setFromObject(group)
  if (visPuter && !opts?.tegning) {
    const stoff = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.95 })
    for (const q of mb.puter) {
      const m = new THREE.Mesh(new RoundedBoxGeometry(q.b / 100, q.h / 100, q.t / 100, 4, 0.03), stoff)
      const u = new THREE.Vector3(...q.U)
      const v = new THREE.Vector3(...q.V)
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, u.clone().cross(v)))
      m.position.set(q.O[0] / 100, q.O[1] / 100, q.O[2] / 100)
      m.castShadow = true
      m.receiveShadow = true
      // Kontekst: vises i 3D, men er ikke med i kapplista eller tegningene.
      m.userData.kontekst = true
      m.userData.tilbehor = true
      m.userData.explode = new THREE.Vector3(0, q.type === 'sete' ? 0.3 : 0.4, 0)
      group.add(m)
    }
  }
  for (const a of mb.ankre ?? []) {
    const o = new THREE.Object3D()
    o.userData.hotspot = a.id
    o.position.set(a.O[0] / 100, a.O[1] / 100, a.O[2] / 100)
    group.add(o)
  }
  group.position.set(-(bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2)
  const ytre = new THREE.Group()
  ytre.add(group)
  return ytre
}

// ── Kappliste og materialliste ───────────────────────────────────────

export function kapplisteAv(deler: Del[], treslag: string): KapplisteDelPlan[] {
  const map = new Map<string, KapplisteDelPlan>()
  for (const d of deler) {
    const cm = kappCm(d.lengde * 10)
    const key = `${d.navn}|${d.profil}|${cm}`
    const ex = map.get(key)
    if (ex) { ex.antall += 1; continue }
    map.set(key, {
      navn: d.navn, profil: d.profil, lengdeCm: cm, lengdeMm: rundOppKapp(d.lengde * 10), antall: 1, endeA: d.endeA, endeB: d.endeB, merknad: d.merknad,
      kvalitet: treslag === 'impregnert' ? 'NTR A/AB' : undefined, kategori: d.part === 'sete' ? 'dekke' : 'konstruksjon',
    })
  }
  return [...map.values()]
}

/** Stolper topplanken hviler på. */
const toppStolper = (m: Modul) => (m.rygg ? 2 : 0)

/** Skruer per sarg: annenhver oppe og nede, ca. 25 cm mellom. */
const sargSkruer = (m: Modul) => Math.max(3, Math.ceil((m.Li - 2 * B) / 25))

/** Skruer for hele møbelet, etter bruk. */
export function skruerAv(mb: Mobel) {
  const sum = (f: (m: Modul) => number) => mb.moduler.reduce((a, m) => a + f(m), 0)
  const bordSum = (f: (m: Modul) => number) => (mb.bord ?? []).reduce((a, m) => a + f(m), 0)
  const antall = (pre: string) => mb.deler.filter((d) => d.pid.startsWith(`${pre}-`)).length
  const ender = (m: Modul) => (m.v === 'rygg' ? 1 : 0) + (m.h === 'rygg' ? 1 : 0)
  return {
    // Ø6 × 140
    ramme: sum((m) => 4 * 3 + antTraverser(m) * 4),
    arm: antall('arm') * 4,
    // Topplanke → stolper, ovenfra med plugg.
    topp: sum((m) => 2 * toppStolper(m)),
    // Ø6 × 90
    gavl: sum((m) => 2 * (m.vinkelbein ? 9 : 11)),
    // Vinkelbein: innerbein → gavlbein (Ø6 × 140), vange → innerbein og vange → sarg (Ø6 × 90).
    vinkelbein: antall('innerbein') * 3,
    innerbein: antall('innerbein') * 2,
    sarg: sum((m) => (m.vinkelbein ? 2 * sargSkruer(m) : 0)),
    // Sidebord: ramme (Ø6 × 140), gavl og feste i sofaen (Ø6 × 90), flate (Ø5).
    bordRamme: bordSum((m) => 4 * 3 + antTraverser(m) * 4),
    bordGavl: bordSum(() => 11 + 6),
    bordFlate: bordSum((m) => 2 * Math.max(3, antTraverser(m)) + (m.n - 2) * antTraverser(m) * 2),
    // Ytterlektene i stolpene, og alle lekter skrått opp i topplanken.
    rygglekt: sum((m) => (m.rygg ? (m.v === 'lav' ? 2 : 4) : 0)),
    topplekt: antall('lekt') + antall('endelekt'),
    kobling: (mb.moduler.length - 1) * 4,
    // Ø5
    fot: antall('lekt') + antall('endelekt'),
    sete: sum((m) => 2 * Math.max(3, antTraverser(m)) + (m.n - 2) * antTraverser(m) * 2),
    rygg: sum((m) => antRygg(m) * (m.rygg ? (m.Li > 120 ? 3 : 2) : 0) * 2),
    ende: sum((m) => ender(m) * antRygg(m) * 2 * 2),
    bak: sum((m) => antBak(m) * 2 * ((m.forleng?.stolper ?? 2) + (m.Li > 120 ? 1 : 0))),
    seteLengde: flate(mb.moduler[0].sete).t < 3 ? 70 : 80,
  }
}

export const VIRKE: Record<string, { navn: string; prisId: string }> = {
  '48×98': { navn: 'Konstruksjonsvirke 48 × 98 mm C24', prisId: 'bjelke-48x98' },
  '48×148': { navn: 'Konstruksjonsvirke 48 × 148 mm C24', prisId: 'bjelke-48x148' },
  '48×48': { navn: 'Lekt 48 × 48 mm', prisId: 'stolpe-48x48' },
  '36×73': { navn: 'Lekt 36 × 73 mm, justert', prisId: 'lekt-36x73' },
  '28×120': { navn: 'Terrassebord 28 × 120 mm', prisId: 'terrassebord-28x120' },
  '23×73': { navn: 'Lekt 23 × 73 mm, justert', prisId: 'lekt-23x73' },
  '98×98': { navn: 'Stolpe 98 × 98 mm, trykkimpregnert klasse A', prisId: 'stolpe-98x98' },
}

/** Høye bord får vinkelbeslag i rammehjørnene, så de står stødig på langs. */
const vinkler = (mb: Mobel) => (mb.moduler[0].flate === 'Bord' && mb.moduler[0].H > 60 ? 4 : 0)

export const antallPuter = (mb: Mobel, type: Pute['type']) => mb.puter.filter((q) => q.type === type).length

export function beregnMobel(mb: Mobel, c: Utseende, navn: string, timer: number): Bom {
  const kapp = lagKappeplan(kapplisteAv(mb.deler, c.treslag).map((d) => ({ profil: d.profil, pos: d.navn, lengdeMm: d.lengdeMm ?? d.lengdeCm * 10, antall: d.antall })), LAGER)
  const lengder = (k: KappeplanProfil) => {
    const per = new Map<number, number>()
    for (const gr of k.grupper) per.set(gr.lager, (per.get(gr.lager) ?? 0) + gr.antall)
    return [...per].sort((a, b) => b[0] - a[0]).map(([l, n]) => `${n} à ${(l / 1000).toFixed(1).replace('.', ',')} m`).join(' + ')
  }
  const REKKE = Object.keys(VIRKE)
  const linjer: BomLinePlan[] = [...kapp].sort((a, b) => REKKE.indexOf(a.profil) - REKKE.indexOf(b.profil)).map((k) => ({
    navn: VIRKE[k.profil].navn, antall: k.antallPlanker, enhet: 'stk', kategori: 'konstruksjon', kvalitet: TRESLAG[c.treslag]?.label, kommentar: `${lengder(k)} · se kappeplanen`,
  }))
  const sk = skruerAv(mb)
  const rygg = sk.rygg > 0
  const feste = (n: string, antall: number, kommentar: string) => { if (antall) linjer.push({ navn: n, antall, enhet: 'stk', kategori: 'festemidler', kommentar }) }
  feste('Konstruksjonsskruer 6 × 140 mm, utendørs', sk.ramme + sk.bordRamme + sk.arm + sk.topp + sk.vinkelbein, `Rammen${sk.arm ? ', armlenene og topplanken' : sk.topp ? ' og topplanken' : sk.vinkelbein ? ' og vinkelbeina' : ''}`)
  feste('Konstruksjonsskruer 6 × 90 mm, utendørs', sk.gavl + sk.bordGavl + sk.innerbein + sk.sarg + sk.rygglekt + sk.topplekt + sk.kobling, `Gavlene${rygg ? ' og ryggen' : ''}, skrudd fra innsiden`)
  if (sk.seteLengde === 80) feste('Terrasseskruer 5 × 80 mm, utendørs', sk.sete + sk.bordFlate + sk.rygg + sk.ende + sk.fot + sk.bak, `Flaten nedenfra${rygg ? ' og ryggen bakfra' : ''}`)
  else {
    feste('Terrasseskruer 5 × 70 mm, utendørs', sk.sete + sk.bordFlate, 'Flaten nedenfra')
    feste('Terrasseskruer 5 × 80 mm, utendørs', sk.rygg + sk.ende + sk.fot + sk.bak, 'Ryggen bakfra')
  }
  feste('Treplugger Ø15 mm og utendørs trelim', sk.arm / 2 + sk.topp, sk.arm ? 'Skjuler skruene oppå armlenene og topplanken' : 'Skjuler skruene oppå topplanken')
  feste('Vinkelbeslag 90 × 90 × 65 mm med 8 beslagskruer 5 × 40 hver, varmforsinket', vinkler(mb), 'Innvendig i rammehjørnene, mellom vange og bæreplank')
  if (sk.vinkelbein) linjer.push({ navn: 'Trelim for utendørs bruk (D4)', antall: 1, enhet: 'stk', kategori: 'festemidler', kommentar: 'Vinkelbeina limes og skrus' })
  if (mb.moduler.length > 1) feste('Hullplater 40 × 240 mm med 8 beslagskruer hver, varmforsinket', 2, 'Binder modulene sammen på undersiden')
  linjer.push({ navn: 'Knotter eller klosser av gummi/plast til beina', antall: mb.moduler.length * 4 + (mb.bord?.length ?? 0) * 2, enhet: 'stk', kategori: 'utstyr', kommentar: 'Løfter endeveden fra bakken, så beina holder seg tørre' })
  if (mb.puter.length) {
    linjer.push({ navn: `Seteputer ${PUTE.b} × ${PUTE.d} × ${PUTE.t} cm – ordner du selv`, antall: antallPuter(mb, 'sete'), enhet: 'stk', kategori: 'utstyr', kvalitet: '–', kommentar: 'Følger ikke med. Er ikke med i materialkostnaden' })
    linjer.push({ navn: `Ryggputer ${PUTE.b} × 40 cm – ordner du selv`, antall: antallPuter(mb, 'rygg'), enhet: 'stk', kategori: 'utstyr', kvalitet: '–', kommentar: 'Følger ikke med. Er ikke med i materialkostnaden' })
  }
  linjer.push({ navn: c.farge === 'ubehandlet' && c.understell === 'ubehandlet' ? 'Endevedsforsegling eller olje til kappflatene' : 'Terrassebeis eller olje, ca. 1 liter', antall: mb.moduler.length, enhet: 'stk', kategori: 'overflate', kommentar: 'Kappflatene behandles først' })

  const tre = kapp.reduce((s, k) => s + k.kjoptLm * (PRISER[VIRKE[k.profil].prisId]?.pris ?? 40), 0) * (TRESLAG[c.treslag]?.prisFaktor ?? 1)
  const seks = sk.ramme + sk.bordRamme + sk.arm + sk.topp + sk.vinkelbein + sk.gavl + sk.bordGavl + sk.innerbein + sk.sarg + sk.rygglekt + sk.topplekt + sk.kobling
  const estimatKr = niPris(tre + seks * 4 + (sk.sete + sk.bordFlate + sk.rygg + sk.ende + sk.fot + sk.bak) * 1.5 + 200 * mb.moduler.length + vinkler(mb) * 35)
  const volum = mb.deler.reduce((s, d) => s + (d.pts[1][0] - d.pts[0][0]) * (d.pts[2][1] - d.pts[1][1]) * d.tykk, 0)
  const kg = Math.round((volum * 0.0005) / 5) * 5
  const y = ytreMaal(mb.deler)
  const r = Math.round
  return {
    linjer,
    estimatKr,
    sammendrag: `${navn} · ${r(y.x)} × ${r(y.z)} cm · høyde ${r(y.y)} cm · ca. ${kg} kg${mb.puter.length ? ' · puter følger ikke med' : ''}`,
    maal: `${r(y.x)} × ${r(y.z)} cm`,
    arbeidstimer: timer,
  }
}

// ── Montering ────────────────────────────────────────────────────────

export function monteringMobel(mb: Mobel): MonteringSteg[] {
  const s = skruerAv(mb)
  const fl = flate(mb.moduler[0].sete)
  const rygg = s.rygg > 0
  const flere = mb.moduler.length > 1
  const lekter = (pre: string) => mb.deler.filter((d) => d.pid.startsWith(`${pre}-`)).length
  const bord = !rygg
  const mmF = Math.round(fl.fuge * 10)
  const vinkelbeinSteg: MonteringSteg[] = [
    {
      tittel: 'Lag de fire vinkelbeina',
      tekst: 'Hvert bein er to planker i 90 grader: et bein og et innerbein. Det gjør bordet stødig begge veier. Sett kanten på innerbeinet mot flaten på beinet, i flukt ytterst og nederst. Innerbeinet er kortere og stopper under bordplaten. Bor Ø15 mm, 30 mm dypt inn i den frie kanten på innerbeinet, og forbor videre med Ø4 mm. Lim fugen og skru tre skruer, de to nederste og én midt på. Lag to høyre og to venstre.',
      deler: ['bein-*', 'innerbein-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.vinkelbein }], tidTimer: 1.2,
      advarsel: 'Hold alle tre skruene lavere enn 150 mm fra toppen av innerbeinet. Der kommer sargen.',
    },
    {
      tittel: 'Fest beina, toppstykkene og sargen',
      tekst: `Sett rammen opp ned på et flatt underlag, løftet ${Math.round(fl.t * 10)} mm på klosser. Sett et vinkelbein i hvert hjørne, tett inntil rammen, og legg toppstykket mellom beina i hver ende. Skru fra innsiden av rammen: tre skruer i hvert bein, to i hvert innerbein og tre i hvert toppstykke. Sett sargen stramt mellom innerbeina på langsidene, og skru den fast gjennom vangen med ca. 25 cm mellom skruene, annenhver oppe og nede.`,
      deler: ['topp-*', 'sarg-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.gavl + s.innerbein + s.sarg }], tidTimer: 1,
      advarsel: 'Mål sargen på stedet før du kapper den. Den skal sitte stramt – det er den som låser beina.',
    },
  ]
  const steg: MonteringSteg[] = [
    {
      tittel: 'Kapp delene',
      tekst: `${rygg ? `Alle kapp er rette, bortsett fra lektene i ryggen. De kappes ${HELLING}° i begge ender, og de to kappene skal være parallelle.` : 'Alle kapp er rette.'} Følg kappeplanen og merk delene med bokstav. Sett en stoppkloss på sagen når flere deler skal være like lange.${mb.puter.length ? ` Mål putene dine først: sofaen er tegnet for seteputer på ${PUTE.b} × ${PUTE.d} cm.` : ''}`,
      verktoy: ['Kappsag eller sirkelsag med føring', 'Vinkelhake', 'Tommestokk', 'Blyant'], tidTimer: flere ? 2 : 1, advarsel: PPE,
    },
    { tittel: 'Behandle endene', tekst: 'Bryt alle kanter lett med slipekloss. Smør kappflatene med endevedsforsegling eller olje, to strøk nederst og øverst på beina.', verktoy: ['Slipekloss', 'Pensel'], tidTimer: 0.5 },
    {
      tittel: flere ? 'Bygg de to rammene' : 'Bygg rammen',
      tekst: 'Legg delene på et flatt underlag med overkantene i flukt. Skru gjennom bæreplankene og inn i vangene, tre skruer i hver ende. Traversene ligger på flask mellom vangene, i flukt med toppen – to skruer i hver ende. Forbor Ø4 mm. Mål diagonalene: er de like, er rammen i vinkel.' + (vinkler(mb) ? ' Skru til slutt et vinkelbeslag i hvert innvendige hjørne, mellom vangen og bæreplanken. De holder bordet stødig på langs.' : ''),
      deler: ['baere-*', 'vange-*', 'travers-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake', 'Tommestokk'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.ramme }, ...(vinkler(mb) ? [{ navn: 'Vinkelbeslag 90 × 90', antall: vinkler(mb) }] : [])], tidTimer: flere ? 1.8 : 1,
    },
    ...(s.vinkelbein ? vinkelbeinSteg : [
    {
      tittel: 'Fest gavlene',
      tekst: `Legg gavldelene flatt og tett sammen. Sett rammen på høykant oppå, med overkanten ${Math.round(fl.t * 10)} mm under toppen av toppstykket og forkanten 15 mm bak beinet. Skru fra innsiden: fire skruer i hvert bein og tre i toppstykket. Snu og gjør det samme på den andre siden.`,
      deler: ['bein-*', 'topp-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.gavl }], tidTimer: flere ? 1.5 : 0.8,
      advarsel: 'Vær to når rammen reises. Gavlen er først stiv når alle skruene sitter.',
    },
    ] satisfies MonteringSteg[]),
  ]
  if (s.arm) steg.push({
    tittel: 'Fest armlenene',
    tekst: 'Legg armlenet flatt på forbeinet, i flukt med innsiden av gavlen og tett mot stolpen bak. Det stikker 50 mm ut på utsiden, så putene får full bredde. Foran: bor Ø15 mm, 10 mm dypt, og skru to skruer ned i beinet. Bak: bor Ø15 mm, 30 mm dypt fra baksiden av stolpen, og skru to skruer inn i armlenet. Lim treplugger i hullene oppå og puss dem i flukt.',
    deler: ['arm-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.arm }, { navn: 'Treplugg Ø15', antall: s.arm / 2 }], tidTimer: 0.8,
  })
  steg.push({
    tittel: bord ? 'Legg bordplaten' : 'Legg setet',
    tekst: `Legg bordene med ${mmF} mm klosser imellom. Skru nedenfra: de midterste gjennom traversene, to skruer i hvert kryss. Det ytterste på hver side skrus gjennom ${s.vinkelbein ? 'sargen' : 'vangen'} – bor først Ø15 mm, 50 mm dypt opp i ${s.vinkelbein ? 'sargen' : 'vangen'}, så skruen rekker fram.`,
    deler: ['sete-*'], verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', `Avstandsklosser ${mmF} mm`], festemidler: [{ navn: `Skrue 5 × ${s.seteLengde}`, antall: s.sete }], tidTimer: flere ? 1.8 : 1,
    advarsel: 'Sett tape på boret som dybdemerke, så du ikke borer gjennom bordet.',
  })
  const nBord = mb.bord?.length ?? 0
  if (nBord) steg.push({
    tittel: nBord > 1 ? 'Bygg og fest sidebordene' : 'Bygg og fest sidebordet',
    tekst: `Bygg en liten ramme på samme måte som den store, og fest en gavl med to korte bein ytterst. Sett bordet inntil sofaen med forkanten og toppen i flukt. Skru seks skruer fra innsiden av bordrammen og inn i gavlen på sofaen.${nBord > 1 ? ' Skruene gjelder begge bordene.' : ''}`,
    deler: ['sidebord-baere-*', 'sidebord-vange-*', 'sidebord-travers-*', 'sidebord-bein-*', 'sidebord-topp-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'],
    festemidler: [{ navn: 'Skrue 6 × 140', antall: s.bordRamme }, { navn: 'Skrue 6 × 90', antall: s.bordGavl }], tidTimer: nBord,
  }, {
    tittel: nBord > 1 ? 'Legg flaten på sidebordene' : 'Legg flaten på sidebordet',
    tekst: 'Legg bordene med samme mellomrom som i setet, så linjene går rett gjennom. Skru nedenfra på samme måte som setet.',
    deler: ['sidebord-sete-*'], verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', `Avstandsklosser ${mmF} mm`], festemidler: [{ navn: `Skrue 5 × ${s.seteLengde}`, antall: s.bordFlate }], tidTimer: 0.5 * nBord,
  })
  if (rygg) steg.push({
    tittel: flere ? 'Bygg og fest de to ryggene' : 'Bygg og fest ryggen',
    tekst: `Ryggen heller ${HELLING}° bakover, så den blir god å sitte i. Legg ryggbordene med forsiden ned og ${Math.round(ryggFlate(mb.moduler[0].sete).fuge * 10)} mm mellomrom. Det øverste bordet skal ligge 13 mm under toppen av lektene. Skru lektene på bakfra, to skruer i hvert kryss. Sett ryggen mellom stolpene: lektene står på setet, og øverst er de i flukt med toppen av stolpene og går klar av baksiden. Skru to skruer gjennom ytterlekten og inn i stolpen, 4 og 15 cm fra toppen. Skråskru én skrue bakfra gjennom foten av hver lekt og ned i setet.${flere ? ' Vent med ryggen på den korte modulen til modulene er satt sammen, så den kan flukte med hjørnet.' : ''}`,
    deler: ['rygg-*', 'lekt-*'], verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 5 × 80', antall: s.rygg + lekter('lekt') }, { navn: 'Skrue 6 × 90', antall: s.rygglekt }], tidTimer: flere ? 1.8 : 1,
  })
  if (flere) steg.push({
    tittel: 'Sett modulene sammen',
    tekst: 'Gjør dette der sofaen skal stå, på et jevnt underlag. Sett den korte modulen mot forkanten av den lange, med utsiden i flukt. Skru fire skruer gjennom det bakre beinet på den korte modulen og inn i hjørnestolpen. Fest en hullplate foran og en bak på undersiden, fra vangen til bæreplanken.',
    verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.kobling }, { navn: 'Hullplate 40 × 240', antall: 2 }], tidTimer: 0.5,
  })
  if (s.ende) steg.push({
    tittel: 'Bygg og fest enderyggen',
    tekst: 'Hjørnet får samme skrå rygg på enden. Skru endebordene på de to endelektene, to skruer i hvert kryss. Bordene har ulik lengde: det korteste skal nederst, og alle skal være i flukt i enden mot den korte modulen. Sett ryggen på plass i flukt med ryggen ved siden av, og skråskru én skrue gjennom hver fot og ned i setet.',
    deler: ['endelekt-*', 'ende-*'], verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 5 × 80', antall: s.ende + lekter('endelekt') }], tidTimer: 0.8,
  })
  if (rygg) steg.push({
    tittel: flere ? 'Legg topplankene' : 'Legg topplanken',
    tekst: `Topplanken ligger flatt oppå stolpene og stikker ${Math.round(toppUt(mb.moduler[0].sete, s.bak > 0) * 10)} mm ut bak${s.bak ? ', så den dekker baksiden' : ''}.${flere ? ' Den lange går helt ut i hjørnet, og den andre legges tett inntil.' : ''} Bor Ø15 mm, 10 mm dypt, og skru to skruer ned i hver stolpe. Skråskru så én skrue bakfra gjennom toppen av hver lekt og opp i topplanken. Lim treplugger i hullene og puss dem i flukt.`,
    deler: ['topplanke-*'], verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.topp }, { navn: 'Skrue 6 × 90', antall: s.topplekt }, { navn: 'Treplugg Ø15', antall: s.topp }], tidTimer: 0.8,
  })
  if (s.bak) steg.push({
    tittel: 'Kle baksiden',
    tekst: `Start øverst, tett under topplanken, og jobb deg nedover med ${Math.round(ryggFlate(mb.moduler[0].sete).fuge * 10)} mm klosser mellom bordene. Skru to skruer i hver stolpe. Bruk rustfrie skruer og hold dem på rett linje – de er synlige bakfra.${flere ? ' Bordene på siden går i ett over begge modulene og dekker endene av bordene bak.' : ''}${lekter('baklekt') ? ' Fest baklekten fra innsiden midt på, så bordene holder seg rette. Sett den inn før du skrur på de nederste bordene.' : ''}`,
    deler: ['bak-*', 'baklekt-*'], verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 5 × 80', antall: s.bak }], tidTimer: flere ? 2 : 1.2,
  })
  steg.push(
    { tittel: 'Overflate', tekst: `Puss lett og fjern støv. Beis eller olje når treet er tørt. Nytt trykkimpregnert virke er ofte fuktig og bør tørke noen uker først.${bord ? ' Bruk en olje som er beregnet for bordflater.' : ' La overflaten tørke helt før du legger på puter, ellers kan den smitte av.'}`, verktoy: ['Sandpapir korn 80', 'Pensel', 'Klut'], tidTimer: 1 },
    { tittel: 'Ferdig', tekst: `Skru knottene under beina og sett møbelet på et jevnt, drenert underlag. Etterstram skruene etter noen uker, når treet har tørket.${mb.puter.length ? ' Legg på putene du har kjøpt.' : ''}`, ferdig: true, tidTimer: 0.3 },
  )
  return steg
}

// ── Hefte ────────────────────────────────────────────────────────────

export function hefteMobel(mb: Mobel, inn: { navn: string; nivaa: number; nivaaNavn: string; pakke: string }): HefteInfo {
  const pute = mb.puter.length > 0
  return {
    nivaa: inn.nivaa,
    nivaaNavn: inn.nivaaNavn,
    undertittel: inn.navn,
    // To linjer på omslaget – hold teksten kort.
    ingress: pute ? 'Skrå, god rygg og vanlige dimensjoner. Puter følger ikke med – dem ordner du selv.' : `Stødige vinkelbein og bordflate av ${flate(mb.moduler[0].sete).navn.toLowerCase()}. Bare rette kapp og vanlige dimensjoner fra byggevarehuset.`,
    pakkeEtikett: 'Modell',
    pakke: inn.pakke,
    tips: [
      ...(pute ? [{ ok: true, tittel: 'Skaff putene først', tekst: `Puter følger ikke med. Du trenger ${antallPuter(mb, 'sete')} seteputer på ${PUTE.b} × ${PUTE.d} cm og ${antallPuter(mb, 'rygg')} ryggputer.${mb.moduler.length > 1 ? ' Ryggputa på enden i hjørnet bør være rundt 50 cm bred.' : ''}` }] : []),
      { ok: true, tittel: 'Velg de retteste bordene', tekst: 'Flaten er det du ser. Sikt langs bordene i butikken, og legg den peneste siden opp.' },
      { ok: true, tittel: 'Bruk C24 der det bærer', tekst: 'Gavler og ramme skal være styrkesortert C24. Lekter og terrassebord er bare flate.' },
      { ok: true, tittel: 'Hold fugene like', tekst: 'Bruk klosser mellom bordene. Fugen slipper vannet gjennom og gir plass til å svelle.' },
      { ok: false, tittel: 'Ikke skru ovenfra', tekst: 'Skruer i flaten samler vann. Alt festes nedenfra, bakfra og fra innsiden.' },
      { ok: false, tittel: 'Ikke hopp over forboring', tekst: 'Skruer nær enden sprekker virket når hullet ikke er forboret.' },
      ...(pute ? [] : [{ ok: true, tittel: 'Bruk utendørs skruer', tekst: 'Velg varmforsinket eller rustfritt. Vanlige elforsinkede skruer ruster i trykkimpregnert tre.' }]),
    ],
    stell: [
      'Etterstram skruene etter noen uker, og deretter hver vår.',
      'Vask med mildt såpevann og en myk kost om våren.',
      'Olje eller beis på nytt når vannet ikke lenger perler på flaten.',
      ...(pute ? ['Ta inn putene når det regner, og la dem tørke helt før de lagres.'] : []),
      'Små tørkesprekker på langs i treet er normalt.',
    ],
  }
}

export const raadMobel = (treslag: string): string[] => [
  'Kjøp styrkesortert C24 til gavler og ramme. Lekter og terrassebord er ikke styrkesortert og brukes bare som flate.',
  'Bruk varmforsinkede eller rustfrie skruer i trykkimpregnert virke.',
  ...(treslag === 'furu' ? ['Ubehandlet furu må beises eller oljes og bør stå under tak om vinteren.'] : []),
]

export const FLATEVALG = [
  { id: 'spiler', label: 'Spiler', note: '36 × 73 mm – lettest uttrykk.' },
  { id: 'planker', label: 'Planker', note: '48 × 98 mm – samme dimensjon i hele møbelet.' },
  { id: 'terrasse', label: 'Terrassebord', note: '28 × 120 mm – fint når du har bord til overs.' },
]
