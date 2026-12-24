import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Bom, BuildOptions, KapplisteDel, ProductTemplate } from '../types'
import type { HefteInfo, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { stegTilTekst, type V3 } from './smaa-felles'
import { FLATER, LAGER, PPE, type Del, type P2 } from './hagebenk'
import { FLATEVALG, raadMobel } from './hagemobel'
import { B, P48, P98, T, X, Y, Z, beregnSerie, byggSerie, iXY, iZY, kapplisteSerie, kontekst, overflate, prikk, sentrer, type Post } from './hageserie'

/**
 * Solseng i samme serie: slanke gavler på langsidene, spiler på tvers og rygg
 * som reguleres i fire stillinger. Ryggen svinger på hengsler. To støtteben
 * henger i ryggen, og de runde føttene faller ned i hakk i en list på hver side.
 * Koordinater: x = lengde med hodet mot +x, y = opp, z = bredde. Mål i cm.
 */
export interface SolsengConfig {
  modell: string // 'enkel' | 'dobbel'
  bredde: number
  hoyde: number
  sete: string
  rygg: string // '0' | '1' | '2' | '3' – bare visning
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; nivaa: number; nivaaNavn: string; pris: number; note: string; timer: number }> = {
  enkel: { navn: 'Enkel solseng', kort: 'Enkel', nivaa: 3, nivaaNavn: 'Øvet', pris: 149, note: 'For én, med regulerbar rygg.', timer: 9 },
  dobbel: { navn: 'Dobbel solseng', kort: 'Dobbel', nivaa: 3, nivaaNavn: 'Øvet', pris: 199, note: 'For to. Ryggene reguleres hver for seg.', timer: 13 },
}
const modellAv = (c: SolsengConfig) => MODELLER[c.modell] ?? MODELLER.enkel
const flateAv = (c: SolsengConfig) => FLATER[c.sete] ?? FLATER.spiler

const VINKLER = [0, 20, 35, 50]
const RAD = Math.PI / 180
/** Støttebenet: avstand fra hengselet til bolten, og fra bolten til foten. */
const A = 38
const P = 34
const R = T / 2
/** Hakklisten ligger så langt under flaten at benet går fritt når ryggen er flat. */
const HAKK_NED = 5
const HAKK_DYBDE = 2.8

interface Bay { z0: number; z1: number }
interface Geo { deler: Del[]; L: number; W: number; x0: number; su: number; faste: number; rygg: number; bjelker: number; bays: Bay[]; hakk: number[]; xa: number; grad: number; Rb: number }

function geo(c: SolsengConfig, stilling = Number(c.rygg)): Geo {
  const fl = flateAv(c)
  const { t, b, fuge: f, profil } = fl
  const e = fl.ental.toLowerCase()
  const dobbel = c.modell === 'dobbel'
  const W = dobbel ? 2 * c.bredde - T : c.bredde
  const H = c.hoyde
  const su = H - t
  const grad = VINKLER[stilling] ?? 0
  const maks = VINKLER[3] * RAD

  // Lengder: faste spiler, ryggspiler og én fast spile ytterst ved hodet.
  const nR = Math.round((75 + f) / (b + f))
  const nF = Math.round((200 - (nR + 1) * (b + f)) / (b + f))
  const x0 = nF * b + (nF - 1) * f + R // hengselet
  // Første ryggspile går klar av den siste faste når ryggen reises.
  const u0 = Math.max(f, (t * Math.sin(maks) - R + 0.4) / Math.cos(maks))
  const Rb = u0 + nR * b + (nR - 1) * f
  const L = x0 + Rb + f + b
  const xe = L - 1.5 - T // innsiden av endestykket

  const deler: Del[] = []
  const zg = W / 2
  // Gavler på langsidene.
  for (const [s, z, r] of [['f', zg - T, 1], ['b', -zg, -1]] as const) {
    for (const [i, x] of [0, L - B].entries()) deler.push({ navn: 'Bein', part: 'bein', pid: `bein-${s}-${i}`, profil: P98, lengde: H, ...iXY(x, x + B, 0, H, z, T), akse: Y, ut: [i ? 0.5 : -0.5, 0, r] })
    deler.push({ navn: 'Toppstykke', part: 'bein', pid: `topp-${s}`, profil: P98, lengde: L - 2 * B, ...iXY(B, L - B, H - B, H, z, T), akse: X, ut: [0, 0.4, r] })
  }
  // Ramme: bæreplanker på langs, endestykker og en tverrplank ved hengselet.
  const bz = dobbel ? [-zg + T, -R, zg - 2 * T] : [-zg + T, zg - 2 * T]
  bz.forEach((z, i) => {
    const midt = dobbel && i === 1
    const a = 1.5 + (midt ? T : 0)
    deler.push({ navn: midt ? 'Midtplank' : 'Bæreplank', part: 'ramme', pid: `baere-${i}`, profil: P98, lengde: L - 2 * a, ...iXY(a, L - a, su - B, su, z, T), akse: X, ut: [0, 0, z + R > 0.1 ? 1 : z + R < -0.1 ? -1 : 0.01] })
  })
  const zi = zg - 2 * T
  for (const [s, x, r] of [['fot', 1.5, -1], ['hode', xe, 1]] as const) deler.push({ navn: 'Endestykke', part: 'ramme', pid: `ende-${s}`, profil: P98, lengde: 2 * zi, ...iZY(-zi, zi, su - B, su, x, T), akse: Z, ut: [r, 0, 0] })
  const bays: Bay[] = bz.slice(0, -1).map((z, i) => ({ z0: z + T, z1: bz[i + 1] }))

  // Faste spiler.
  const Ls = W - 2 * T - 0.6
  const spile = (x: number, id: number) => deler.push({ navn: `Sete${e}`, part: 'sete', pid: `sete-${id}`, profil, lengde: Ls, ...iZY(-Ls / 2, Ls / 2, su, H, x, b), akse: Z, ut: [0, 1, 0] })
  for (let i = 0; i < nF; i++) spile(i * (b + f), i)
  spile(L - b, nF)

  // Støttebenets fot for hver stilling (absolutt x).
  const yh = su - HAKK_NED + (R - HAKK_DYBDE) // fotens sentrum i hakket
  const bolt = (g: number): [number, number] => [x0 + A * Math.cos(g) + R * Math.sin(g), su + A * Math.sin(g) - R * Math.cos(g)]
  const fot = (g: number) => { const [qx, qy] = bolt(g); return qx + Math.sqrt(P * P - (qy - yh) ** 2) }
  const hakk = VINKLER.slice(1).map((v) => fot(v * RAD)).sort((a, q) => a - q)
  // Listene er bare så lange som hakkene trenger, så de ikke synes under gavlen.
  const xa = Math.max(x0 + 0.3, hakk[0] - 12)

  const g = grad * RAD
  const cos = Math.cos(g)
  const sin = Math.sin(g)
  const u: V3 = [cos, sin, 0]
  const v: V3 = [-sin, cos, 0]
  const O = (z: number): V3 => [x0, su, z]
  const [qx, qy] = bolt(g)
  const [fx, fy] = grad ? [fot(g), yh] : [qx + P, qy]
  const pu: V3 = [(fx - qx) / P, (fy - qy) / P, 0]
  const pv: V3 = [-pu[1], pu[0], 0]
  /** Benet er rundet i begge ender. */
  const bue = (x: number, fra: number): P2[] => Array.from({ length: 9 }, (_, i) => { const a = (fra + (i * 180) / 8) * RAD; return [x + R * Math.cos(a), R * Math.sin(a)] })
  const benPts: P2[] = [...bue(P, -90), ...bue(0, 90)]

  bays.forEach(({ z0, z1 }, k) => {
    deler.push({ navn: 'Tverrplank', part: 'ramme', pid: `tverr-${k}`, profil: P98, lengde: z1 - z0, ...iZY(z0, z1, su - B, su, x0 - T, T), akse: Z, ut: [0, -1, 0] })
    for (const [s, zk, r] of [['v', z0, 1], ['h', z1, -1]] as const) {
      const lag = (n: number, d: number) => (r > 0 ? zk + n : zk - n - d)
      const xb = xe - 0.3
      const yk = su - HAKK_NED
      deler.push({ navn: 'Foring', part: 'ramme', pid: `foring-${k}${s}`, profil: P98, lengde: xb - xa, ...iXY(xa, xb, yk - B, yk, lag(0, T), T), akse: X, ut: [0, -1, 0] })
      // Hakk med rund bunn, sett ovenfra i lista.
      const pts: P2[] = [[xa, yk - B], [xb, yk - B], [xb, yk]]
      for (const h of [...hakk].reverse()) {
        const r0 = R + 0.1
        const y0 = yh - yk
        const a0 = Math.asin(-y0 / r0)
        for (let i = 0; i <= 8; i++) { const a = a0 - (i / 8) * (Math.PI + 2 * a0); pts.push([h + r0 * Math.cos(a), yh + r0 * Math.sin(a)]) }
      }
      pts.push([xa, yk])
      deler.push({ navn: 'Hakklist', part: 'ramme', pid: `hakklist-${k}${s}`, profil: P98, lengde: xb - xa, pts, tykk: T, U: X, V: Y, W: Z, O: [0, 0, lag(T, T)], akse: X, knekt: true, merknad: 'Tre hakk – se tegningen «Oppmerking»', ut: [0, -1, 0] })
      deler.push({ navn: 'Rygglekt', part: 'rygg', pid: `lekt-${k}${s}`, profil: P48, lengde: Rb - 0.5 - T, pts: [[T, -T], [Rb - 0.5, -T], [Rb - 0.5, 0], [T, 0]], tykk: T, U: u, V: v, W: Z, O: O(lag(0.3, T)), akse: u, ut: [0, -0.6, 0] })
      deler.push({ navn: 'Støtteben', part: 'rygg', pid: `stotte-${k}${s}`, profil: P48, lengde: P + 2 * R, pts: benPts, tykk: T, U: pu, V: pv, W: Z, O: [qx, qy, lag(T + 0.5, T)], akse: pu, merknad: 'Begge ender rundes, radius 24 mm', ut: [0, -1, 0] })
    }
    deler.push({ navn: 'Bunnstykke', part: 'rygg', pid: `bunnstykke-${k}`, profil: P48, lengde: z1 - z0 - 0.6, pts: [[0, -T], [T, -T], [T, 0], [0, 0]], tykk: z1 - z0 - 0.6, U: u, V: v, W: Z, O: O(z0 + 0.3), akse: Z, ut: [0, -0.6, 0] })
    const zs0 = z0 + 2 * T + 0.5
    const zs1 = z1 - 2 * T - 0.5
    deler.push({ navn: 'Tverrstag', part: 'rygg', pid: `stag-${k}`, profil: P48, lengde: zs1 - zs0, pts: [[20, -R], [20 + T, -R], [20 + T, R], [20, R]], tykk: zs1 - zs0, U: pu, V: pv, W: Z, O: [qx, qy, zs0], akse: Z, ut: [0, -1, 0] })
    // Ryggspilene: fra gavl til gavl, eller til midten når det er to rygger.
    const za = k === 0 ? -zg + T + 0.3 : 0.3
    const zb = k === bays.length - 1 ? zg - T - 0.3 : -0.3
    for (let i = 0; i < nR; i++) {
      const a = u0 + i * (b + f)
      deler.push({ navn: `Rygg${e}`, part: 'rygg', pid: `rygg-${k}-${i}`, profil, lengde: zb - za, pts: [[a, 0], [a + b, 0], [a + b, t], [a, t]], tykk: zb - za, U: u, V: v, W: Z, O: O(za), akse: Z, ut: [-0.3, 1, 0] })
    }
  })
  return { deler, L, W, x0, su, faste: nF + 1, rygg: nR, bjelker: bz.length, bays, hakk, xa, grad, Rb }
}

function skruer(c: SolsengConfig) {
  const g = geo(c)
  const n = g.bays.length
  const t = flateAv(c).t
  return {
    ramme: 4 * 3 + (g.bjelker - 2) * 6 + n * 6, bunnstykke: n * 4,
    gavl: 4 * 4 + 2 * 5, hakk: n * 16, stag: n * 4,
    sete: g.faste * g.bjelker * 2, rygg: n * g.rygg * 4, ryggL: t < 3 ? 70 : 80,
    hengsler: n * 3, bolter: n * 2,
  }
}

function beregn(c: SolsengConfig): Bom {
  const g = geo(c)
  const s = skruer(c)
  const n = g.bays.length
  const poster: Post[] = [
    { navn: 'Konstruksjonsskruer 6 × 140 mm, utendørs', antall: s.ramme + s.bunnstykke, kommentar: 'Rammen og ryggen', kr: 4 },
    { navn: 'Konstruksjonsskruer 6 × 90 mm, utendørs', antall: s.gavl + s.hakk + s.stag, kommentar: 'Gavlene, hakklistene og støtten', kr: 3 },
    ...(s.ryggL === 80
      ? [{ navn: 'Terrasseskruer 5 × 80 mm, utendørs', antall: s.rygg, kommentar: 'Ryggen, skrudd bakfra', kr: 1.5 }, { navn: 'Terrasseskruer 5 × 70 mm, utendørs', antall: s.sete, kommentar: 'Flaten, skråskrudd nedenfra', kr: 1.5 }]
      : [{ navn: 'Terrasseskruer 5 × 70 mm, utendørs', antall: s.rygg + s.sete, kommentar: 'Flaten og ryggen, skrudd nedenfra', kr: 1.5 }]),
    { navn: 'Bladhengsler ca. 100 mm, rustfrie, med skruer', antall: s.hengsler, kommentar: 'Mellom tverrplanken og ryggen', kr: 60 },
    { navn: 'Bolt M10 × 120 mm med låsemutter og tre skiver, rustfri', antall: s.bolter, kommentar: 'Støttebena svinger på disse', kr: 35 },
    { navn: 'Knotter av gummi/plast til beina', antall: 4, kategori: 'utstyr', kommentar: 'Løfter endeveden fra bakken, så beina holder seg tørre', kr: 10 },
    { navn: 'Solsengpute – ordner du selv', antall: n, kategori: 'utstyr', kommentar: 'Ca. 60 × 190 cm. Følger ikke med, og er ikke med i materialkostnaden', kr: 0 },
    overflate(c, 1),
  ]
  return beregnSerie({ deler: geo(c, 0).deler, c, poster, navn: modellAv(c).navn, timer: modellAv(c).timer, hoyde: c.hoyde, ekstra: 'pute følger ikke med' })
}

function montering(c: SolsengConfig): MonteringSteg[] {
  const g = geo(c)
  const s = skruer(c)
  const fl = flateAv(c)
  const to = g.bays.length > 1
  const mm = Math.round(fl.fuge * 10)
  // Målene på hakkene regnes fra enden ved hengselet.
  const hakkMm = g.hakk.map((h) => Math.round((h - g.xa) * 10))
  return [
    { tittel: 'Kapp delene', tekst: `Alle kapp er rette. Støttebena rundes i begge ender: tegn en sirkel på Ø48 mm, sag av hjørnene og puss.${to ? ' Du lager to like rygger.' : ''} Følg kappeplanen og merk delene med bokstav.`, verktoy: ['Kappsag eller sirkelsag med føring', 'Vinkelhake', 'Tommestokk', 'Blyant'], tidTimer: 1.5, advarsel: PPE },
    { tittel: 'Lag hakkene', tekst: `Merk midten av hakkene på oversiden av hakklistene, ${hakkMm.join(', ')} mm fra den ene enden (den som skal vende mot fotenden). Legg to lister mot hverandre med en tvinge, og bor gjennom med Ø50 mm hullsag, med sentrum 4 mm under overkanten. Tegn av den ene lista på den andre, så hakkene blir helt like. Puss dem glatte.`, fokus: ['hakklist-*'], deler: ['hakklist-*'], verktoy: ['Drill', 'Hullsag Ø50 mm', 'Tvinger', 'Sandpapir korn 80'], tidTimer: 1, advarsel: 'Hakkene må sitte likt på begge sider. Ellers står ryggen skjevt.' },
    { tittel: 'Behandle endene', tekst: 'Bryt alle kanter lett med slipekloss. Smør kappflatene med endevedsforsegling eller olje, to strøk nederst på beina.', verktoy: ['Slipekloss', 'Pensel'], tidTimer: 0.5 },
    {
      tittel: 'Bygg rammen',
      tekst: `Legg delene på et flatt underlag med overkantene i flukt. Skru gjennom bæreplankene og inn i endestykkene, tre skruer i hvert hjørne.${to ? ' Sett midtplanken midt mellom, med tre skruer gjennom hvert endestykke.' : ''} Sett tverrplanken ${Math.round((g.x0 - T - 1.5) * 10)} mm fra ytterkanten av rammen ved fotenden, med tre skruer i hver ende. Forbor Ø4 mm. Mål diagonalene.`,
      deler: ['baere-*', 'ende-*', 'tverr-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.ramme }], tidTimer: 1.2,
    },
    {
      tittel: 'Fest foringer og hakklister',
      tekst: `Skru foringene på innsiden av bæreplankene, 3 mm fra endestykket ved hodet og ${HAKK_NED * 10} mm under overkanten, med fire skruer i hver. Skru hakklistene utenpå foringene på samme måte, med hakkene opp.`,
      deler: ['foring-*', 'hakklist-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.hakk }], tidTimer: 0.8,
    },
    {
      tittel: 'Fest gavlene',
      tekst: `Legg bein og toppstykke flatt og tett sammen. Sett rammen på høykant oppå, med overkanten ${Math.round(fl.t * 10)} mm under toppen og endene 15 mm innenfor beina. Skru fra innsiden: fire skruer i hvert bein og fem i toppstykket. Snu og gjør det samme på den andre siden.`,
      deler: ['bein-*', 'topp-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.gavl }], tidTimer: 0.8,
    },
    {
      tittel: 'Legg de faste bordene',
      tekst: `Start ved fotenden, i flukt med beina, med ${mm} mm klosser imellom. Det siste før ryggen skal dekke halve tverrplanken. Legg også ett bord helt ytterst ved hodet. Skråskru nedenfra, to skruer i hvert kryss: start 35 mm under overkanten av plankene, og hold drillen 30° fra loddrett.`,
      deler: ['sete-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', `Avstandsklosser ${mm} mm`, 'Tvinger'], festemidler: [{ navn: 'Skrue 5 × 70', antall: s.sete }], tidTimer: 1.2, advarsel: 'Prøv vinkelen på en kappbit først, så skruen ikke går gjennom bordet.',
    },
    {
      tittel: to ? 'Bygg de to ryggene' : 'Bygg ryggen',
      tekst: `Skru bunnstykket på enden av rygglektene, to skruer i hver. Legg ryggbordene på tvers med ${mm} mm imellom, og det første ${Math.round((g.Rb - g.rygg * fl.b - (g.rygg - 1) * fl.fuge) * 10)} mm fra kanten av bunnstykket. Skru bakfra gjennom lektene, to skruer i hvert kryss.`,
      deler: ['bunnstykke-*', 'lekt-*', 'rygg-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø4 mm', 'Vinkelhake', `Avstandsklosser ${mm} mm`], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.bunnstykke }, { navn: `Skrue 5 × ${s.ryggL}`, antall: s.rygg }], tidTimer: to ? 2 : 1.2,
    },
    {
      tittel: 'Monter støtten',
      tekst: `Skru tverrstaget mellom støttebena, to skruer i hver ende. Bor Ø11 mm hull midt i den øverste enden av hvert ben, og gjennom rygglektene ${A * 10} mm fra hengselkanten. Bolt bena på innsiden av lektene, med en skive mellom. Stram låsemutteren til bena akkurat svinger fritt.`,
      deler: ['stotte-*', 'stag-*'], trinn: 'reisverk', verktoy: ['Drill', 'Bor Ø11 mm', 'Fastnøkkel, 2 stk'], festemidler: [{ navn: 'Skrue 6 × 90', antall: s.stag }, { navn: 'Bolt M10 × 120', antall: s.bolter }], tidTimer: 0.8,
    },
    { tittel: to ? 'Heng opp ryggene' : 'Heng opp ryggen', tekst: 'Legg ryggen flatt på plass. Fest tre hengsler mellom tverrplanken og bunnstykket, med leddet opp. Reis ryggen og la føttene falle ned i hakkene. Prøv alle stillingene før noen legger seg.', verktoy: ['Drill', 'Bor Ø3 mm', 'Skrutrekker'], festemidler: [{ navn: 'Bladhengsel', antall: s.hengsler }], tidTimer: 0.6, advarsel: 'Hold fingrene unna leddet når ryggen legges ned.' },
    { tittel: 'Ferdig', tekst: 'Puss flaten godt, så den er fri for fliser. Beis eller olje når treet er tørt. Skru knottene under beina, og etterstram skruer og bolter etter noen uker.', ferdig: true, tidTimer: 1 },
  ]
}

const hefte = (c: SolsengConfig): HefteInfo => {
  const m = modellAv(c)
  return {
    nivaa: m.nivaa, nivaaNavn: m.nivaaNavn, undertittel: m.navn, pakkeEtikett: 'Modell', pakke: m.kort,
    ingress: 'Rygg i fire stillinger og vanlige dimensjoner. Puten følger ikke med – den ordner du selv.',
    tips: [
      { ok: true, tittel: 'Skaff puten først', tekst: 'Solsengen er tegnet for puter på ca. 60 × 190 cm. Puten bør kunne brettes ved ryggen.' },
      { ok: true, tittel: 'Bruk C24 der det bærer', tekst: 'Gavler, ramme og hakklister skal være styrkesortert C24.' },
      { ok: true, tittel: 'Lag hakkene i par', tekst: 'Merk begge listene samtidig. Da står ryggen rett i alle stillinger.' },
      { ok: true, tittel: 'Puss ekstra godt', tekst: 'Her ligger du med bar hud. Bryt alle kanter og puss flaten med korn 120.' },
      { ok: false, tittel: 'Ikke sitt på ryggen', tekst: 'Den er laget for å lene seg mot, ikke for å sitte på når den er reist.' },
      { ok: false, tittel: 'Ikke skru ovenfra', tekst: 'Skruer i flaten samler vann og blir varme i sola. Alt festes nedenfra.' },
    ],
    stell: ['Etterstram skruer, hengsler og bolter etter noen uker, og deretter hver vår.', 'Vask med mildt såpevann og en myk kost om våren.', 'Olje eller beis på nytt når vannet ikke lenger perler på flaten.', 'Ta inn puten når det regner.', 'Legg ryggen flatt når det blåser.'],
  }
}

const synlig = (d: Del) => d.part === 'sete' || d.pid.startsWith('rygg-')

function buildMesh(c: SolsengConfig, opts?: BuildOptions): THREE.Group {
  // Tegningene viser ryggen flat: alle mål er da rette.
  const g = geo(c, opts?.tegning ? 0 : undefined)
  const gruppe = byggSerie(g.deler.map((d) => ({ ...d })), c, opts, synlig)
  // Hakklisten er ikke konveks – oppgi omrisset til tegningen «Oppmerking».
  for (const o of gruppe.children) {
    const d = o.userData.pid?.startsWith('hakklist-') ? g.deler.find((q) => q.pid === o.userData.pid) : undefined
    if (d) { o.userData.omriss = d.pts.map(([p, q]) => [p / 100, q / 100, d.O[2] / 100]); o.userData.emne = B * 10; o.userData.hakk = g.hakk.map((h) => (h - g.xa) * 10) }
  }
  if (!opts?.tegning) {
    const stoff = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.95 })
    const t = 7
    const H = c.hoyde
    const a = g.grad * RAD
    const bred = Math.min(62, c.bredde - 12)
    g.bays.forEach((_, k) => {
      const z = g.bays.length > 1 ? (k ? 1 : -1) * (g.W / 4 - 1) : 0
      const bunn = new THREE.Mesh(new RoundedBoxGeometry((g.x0 - 7) / 100, t / 100, bred / 100, 4, 0.025), stoff)
      bunn.position.set((g.x0 - 1) / 200 + 0.02, (H + t / 2) / 100, z / 100)
      const l = g.Rb + 2
      const rygg = new THREE.Mesh(new RoundedBoxGeometry(l / 100, t / 100, bred / 100, 4, 0.025), stoff)
      const ft = flateAv(c).t
      const m = l / 2 + 1
      const n = ft + t / 2
      rygg.position.set((g.x0 + m * Math.cos(a) - n * Math.sin(a)) / 100, (g.su + m * Math.sin(a) + n * Math.cos(a)) / 100, z / 100)
      rygg.rotation.z = a
      gruppe.add(kontekst(bunn, 0.3), kontekst(rygg, 0.4))
    })
  }
  gruppe.add(prikk('rygg', g.x0 + g.Rb * Math.cos(g.grad * RAD) - 6 * Math.sin(g.grad * RAD), g.su + g.Rb * Math.sin(g.grad * RAD) + 12, 0))
  return sentrer(gruppe)
}

export const solseng: ProductTemplate<SolsengConfig> & { monteringPlan: (c: SolsengConfig) => MonteringSteg[]; hefte: (c: SolsengConfig) => HefteInfo; lagerlengder: () => number[] } = {
  id: 'solseng',
  navn: 'Solseng',
  ikon: 'faSun',
  beskrivelse: 'Tegn solseng i 3D – enkel eller dobbel, med rygg i fire stillinger. Samme design som hagesofaen, og plass til vanlige puter.',
  seoBeskrivelse: 'Tegn solseng i 3D – enkel eller dobbel, med regulerbar rygg i fire stillinger. Monteringshefte med kappliste i vanlige dimensjoner fra 149 kr.',
  bilde: '/images/products/solseng-3d.webp',
  tilgjengelig: true,
  fraPris: 149,
  seoNokkelord: 'solseng tegning, bygge solseng, solseng i tre, dobbel solseng, daybed ute, solseng regulerbar rygg, byggeplan solseng, solseng mål',
  seoProdukt: {
    navn: 'Monteringshefte for solseng (PDF)',
    beskrivelse: 'Monteringshefte for solsengen du har tegnet: materialliste med lengder å kjøpe, kappliste, målsatte tegninger, mal for hakkene i ryggstøtten og illustrerte monteringssteg. Pute følger ikke med.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.kort, pris: m.pris })),
  },
  merknad: () => 'Tegnet for puter på ca. 60 × 190 cm. Pute følger ikke med',
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: { modell: 'enkel', bredde: 74, hoyde: 34, sete: 'spiler', rygg: '2', treslag: 'impregnert', farge: 'klar', understell: 'sort' },
  presets: [
    { id: 'enkel', navn: 'Enkel', beskrivelse: 'For én, med rygg i fire stillinger.', config: { modell: 'enkel', bredde: 74, sete: 'spiler', rygg: '2', farge: 'klar', understell: 'sort' } },
    { id: 'dobbel', navn: 'Dobbel', beskrivelse: 'For to. Ryggene reguleres hver for seg.', config: { modell: 'dobbel', bredde: 74, sete: 'spiler', rygg: '2', farge: 'klar', understell: 'sort' } },
    { id: 'gra', navn: 'Grå', beskrivelse: 'Terrassebord i én grå tone.', config: { modell: 'enkel', bredde: 74, sete: 'terrasse', rygg: '1', farge: 'morkegra', understell: 'morkegra' } },
  ],
  former: { key: 'modell', label: 'Modell', choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `ss-${id}` })) },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde per plass', min: 70, max: 84, step: 2, axis: 'z', markers: [70, 74, 80] },
    { key: 'hoyde', label: 'Høyde uten pute', min: 30, max: 40, step: 1, axis: 'y', markers: [30, 34, 40] },
  ],
  alternativer: [
    { key: 'sete', label: 'Flate', choices: FLATEVALG },
    { key: 'rygg', label: 'Vis ryggen', choices: [{ id: '0', label: 'Flat' }, { id: '1', label: 'Litt opp' }, { id: '2', label: 'Halvt opp' }, { id: '3', label: 'Lesestilling' }] },
  ],
  hotspots: (c) => [{ id: 'rygg', tittel: 'Regulerbar rygg', tekst: 'Flat, 20°, 35° eller 50°. Alle stillingene er med i planen.', aktiv: c.rygg !== '0', paa: { rygg: '2' }, av: { rygg: '0' } }],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Flate og rygg', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Gavler', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [{ key: 'sete', label: 'Flate' }, { key: 'rygg', label: 'Rygg' }, { key: 'bein', label: 'Gavler' }, { key: 'ramme', label: 'Ramme' }],
  beregn,
  kappliste: (c) => kapplisteSerie(geo(c, 0).deler, c.treslag) as KapplisteDel[],
  monteringPlan: montering,
  hefte,
  planPris: (c) => modellAv(c).pris,
  lagerlengder: () => LAGER,
  montering: (c) => stegTilTekst(montering(c)),
  raad: (c) => ['Ryggen reguleres i fire stillinger. Løft den litt og skyv støtten ut av hakket for å legge den ned.', 'Mål puten din før du kapper. Vanlige solsengputer er 55–60 cm brede og 190–200 cm lange.', ...raadMobel(c.treslag)],
  buildMesh,
  bounds: (c) => { const s = new THREE.Box3().setFromObject(buildMesh(c)).getSize(new THREE.Vector3()); return { x: s.x, y: s.y, z: s.z } },
}
