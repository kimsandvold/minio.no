import type { ProductTemplate } from '../types'
import type { BomLinePlan, PlanUtvidelser } from '../plan-typer'
import { prisFor } from '../priser'
import { treslagValg, fargeValg } from '../materials'
import { basisInn, FELLES_PARTS, KLEDNING_VALG, smahusMetoder, TAK_DIMENSJONER, type SmahusConfig } from './smahus/template'
import type { ApningInn, TilleggDel, VinduSpec } from './smahus/modell'
import type { Modell } from './smahus/modell'
import type { OvnType, PanelType } from './smahus/badstue'

/**
 * Badstue – seks modeller, hver med sin egen arkitektur:
 *  - Glød:    lys kube i lerk med sort takkant, for terrassen.
 *  - Ly:      mørk hagebadstue med pulttak som løfter seg mot en bred glassfront.
 *  - Tind:    bratt saltak uten utstikk, falset ståltak og gavl mot front.
 *  - Utsyn:   lang og lav, med panoramavindu foran benkene.
 *  - Lysning: badstue + overbygd veranda under ett flatt tak.
 *  - Tun:     langhus med saltak – badstue + veranda i gavlenden.
 *
 * Felles: glass fra gulv til dørhøyde i sorte, smale karmer, stående spiler
 * over sort fasadeduk, slank takkant med sort stålbeslag, og lyst panel inne
 * som lyser ut gjennom glasset.
 *
 * Konstruksjonen er småhus-modellen (stenderverk, tak, statikk) med det varme
 * rommet fra `smahus/badstue.ts` (isolasjon, folie, panel, himling, benker,
 * ovn, pipe og ventiler – SINTEF Byggforsk 553.151).
 */
export interface BadstueConfig extends SmahusConfig {
  modell: string // nøkkel i MODELLER
  ovn: string // 'ved' | 'el'
  panel: string // 'osp' | 'termo' | 'or'
  plassering: string // 'bakke' | 'terrasse'
  verandabredde: number // cm
  lysband: boolean
  tekking: string // 'papp' | 'stal'
  /**
   * 1 = designet slik det ble tegnet fram til desember 2026, 2 = dagens.
   * Lagrede og kjøpte planer uten feltet tegnes som 1 (se `eldreConfig`), så en
   * betalt byggeplan aldri endrer seg.
   */
  utgave: number
}

interface ModellSpec {
  navn: string
  kort: string
  note: string
  pris: number
  veranda?: boolean
  tak: { type: 'pulttak' | 'saltak'; retning?: 'bak' | 'venstre'; mone?: 'bredde' | 'dybde' }
  config: Partial<BadstueConfig>
}
const FELLES = { utgave: 2, lysband: true, takpapp: true, kledningsbord: 'lekt', verandabredde: 0 }
const MODELLER: Record<string, ModellSpec> = {
  terrasse: {
    navn: 'Glød',
    kort: 'Terrassebadstue',
    note: '2–3 personer · ca. 190 × 210 cm · står på terrassen · el-ovn',
    pris: 599,
    tak: { type: 'pulttak', retning: 'bak' },
    config: { ...FELLES, bredde: 190, dybde: 210, hoyde: 230, ovn: 'el', panel: 'osp', plassering: 'terrasse', takvinkel: 4, takutstikk: 5, tekking: 'papp', treslag: 'lerk', farge: 'ubehandlet' },
  },
  hage: {
    navn: 'Ly',
    kort: 'Hagebadstue',
    note: '4 personer · ca. 280 × 240 cm · bred glassfront · vedovn med pipe',
    pris: 799,
    tak: { type: 'pulttak', retning: 'bak' },
    config: { ...FELLES, bredde: 280, dybde: 240, hoyde: 230, ovn: 'ved', panel: 'osp', plassering: 'bakke', takvinkel: 8, takutstikk: 25, tekking: 'papp', treslag: 'impregnert', farge: 'sort' },
  },
  tind: {
    navn: 'Tind',
    kort: 'Badstue med saltak',
    note: '3–4 personer · ca. 250 × 250 cm · bratt saltak i sort stål · vedovn med pipe',
    pris: 799,
    tak: { type: 'saltak', mone: 'dybde' },
    config: { ...FELLES, bredde: 250, dybde: 250, hoyde: 230, ovn: 'ved', panel: 'osp', plassering: 'bakke', takvinkel: 42, takutstikk: 5, tekking: 'stal', treslag: 'impregnert', farge: 'sort' },
  },
  utsyn: {
    navn: 'Utsyn',
    kort: 'Panoramabadstue',
    note: '5 personer · ca. 340 × 230 cm · panoramavindu foran benkene · vedovn med pipe',
    pris: 799,
    tak: { type: 'pulttak', retning: 'bak' },
    config: { ...FELLES, bredde: 340, dybde: 230, hoyde: 230, ovn: 'ved', panel: 'termo', plassering: 'bakke', takvinkel: 4, takutstikk: 5, tekking: 'papp', treslag: 'royal', farge: 'ubehandlet' },
  },
  veranda: {
    navn: 'Lysning',
    kort: 'Badstue med veranda',
    note: '3–4 personer + overbygd veranda med benk · ca. 400 × 240 cm · vedovn med pipe',
    pris: 999,
    veranda: true,
    tak: { type: 'pulttak', retning: 'bak' },
    config: { ...FELLES, bredde: 400, dybde: 240, hoyde: 230, ovn: 'ved', panel: 'osp', plassering: 'bakke', verandabredde: 150, takvinkel: 4, takutstikk: 20, tekking: 'papp', treslag: 'lerk', farge: 'ubehandlet' },
  },
  tun: {
    navn: 'Tun',
    kort: 'Langhus med veranda',
    note: '3–4 personer + overbygd veranda med benk · ca. 400 × 240 cm · saltak i sort stål · vedovn med pipe',
    pris: 999,
    veranda: true,
    tak: { type: 'saltak', mone: 'bredde' },
    config: { ...FELLES, bredde: 400, dybde: 240, hoyde: 230, ovn: 'ved', panel: 'osp', plassering: 'bakke', verandabredde: 150, takvinkel: 38, takutstikk: 5, tekking: 'stal', treslag: 'impregnert', farge: 'morkegra' },
  },
}
const REKKEFOLGE = ['terrasse', 'hage', 'tind', 'utsyn', 'veranda', 'tun']
export const PLANPRIS: Record<string, number> = Object.fromEntries(REKKEFOLGE.map((id) => [id, MODELLER[id].pris]))

const SB = 98
const INN = 39
const T = 48
const SORT = 0x222326

const tall = (v: unknown, d: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, typeof v === 'number' && Number.isFinite(v) ? v : d))
const modellAv = (c: BadstueConfig) => (MODELLER[c.modell] ? c.modell : 'hage')
const specAv = (c: BadstueConfig) => MODELLER[modellAv(c)]
const erSaltak = (c: BadstueConfig) => specAv(c).tak.type === 'saltak'
const harStal = (c: BadstueConfig) => c.tekking === 'stal' && Number(c.takvinkel) >= 8
const gammel = (c: BadstueConfig) => c.utgave === 1

function dorSpec(gml: boolean): VinduSpec {
  return {
    ramme: 42,
    dybde: 68,
    farge: SORT,
    egenRamme: false,
    lag: 1,
    sprosser: [0, 0],
    dor: true,
    stkMat: 'badstudor-glass',
    stkNavn: gml ? 'Badstudør 7 × 19, herdet glass 8 mm (bronse)' : 'Badstudør 7 × 19, herdet klart glass 8 mm',
    glass: { farge: gml ? 0x8c765a : 0xb9c4c6, opasitet: gml ? 0.36 : 0.16, tykkelse: 8, navn: 'Herdet glass 8 mm (følger døra)' },
  }
}
function vinduSpec(navn: string, mat: string, ramme = 52): VinduSpec {
  return {
    ramme,
    dybde: 90,
    farge: SORT,
    egenRamme: false,
    lag: 2,
    sprosser: [0, 0],
    stkMat: mat,
    stkNavn: navn,
    glass: { farge: 0xc6d4d8, opasitet: 0.18, tykkelse: 4, navn: 'Isolerglass (følger vinduet)' },
  }
}

/** Mål i mm som template og modell er enige om. */
function maal(c: BadstueConfig) {
  const b = basisInn(c)
  const modell = modellAv(c)
  const veranda = !!MODELLER[modell].veranda
  const vb = veranda ? Math.round(tall(c.verandabredde, 140, 100, Math.max(100, (b.B - 1700) / 10)) * 10) : 0
  const skilleX = veranda ? b.B / 2 - vb : undefined
  const rx0 = -b.B / 2 + SB
  const rx1 = skilleX !== undefined ? skilleX - SB / 2 : b.B / 2 - SB
  const innH = b.H - 2 * 48 - 98 - INN
  const overH = Math.round(Math.max(850, Math.min(1000, innH - 1100)) / 10) * 10
  return { b, modell, veranda, vb, skilleX, rx0, rx1, innH, overH }
}

/** Fast glassfelt med pris etter størrelse (glass under 0,8 m skal være sikkerhetsglass, TEK17 § 12-17). */
function glassfelt(b: number, h: number): VinduSpec {
  const m2 = (b * h) / 1e6
  if (m2 > 2.2) return vinduSpec('Panoramavindu, 2-lags isolerglass med sikkerhetsglass', 'vindu-panorama', 42)
  if (m2 > 1.2) return vinduSpec('Fastkarmvindu, 2-lags isolerglass med sikkerhetsglass', 'vindu-fast-stor', 42)
  return vinduSpec('Fastkarmvindu, 2-lags isolerglass med sikkerhetsglass', 'vindu-fast-badstue', 42)
}

/** Åpningene slik de ble tegnet i utgave 1 – beholdes for lagrede og kjøpte planer. */
function apningerUtgave1(c: BadstueConfig): ApningInn[] {
  const { b, veranda, skilleX, rx0, rx1, innH, overH } = maal(c)
  const apninger: ApningInn[] = []
  const xi0 = rx0 + INN
  const xi1 = rx1 - INN
  const ovnSone = c.ovn === 'el' ? 340 : 120 + 420 + 120
  const dorX = xi1 - ovnSone - 48 - 355
  apninger.push({ side: 'front', navn: 'Badstudør', senter: dorX, bredde: 710, bunn: 0, topp: 1910, terskel: true, blad: 'vindu', vindu: dorSpec(true), hengsel: 'hoyre' })
  const ledig = dorX - 355 - 96 - (xi0 + 60)
  if (ledig >= 300) {
    const w = Math.min(900, Math.floor(ledig / 10) * 10)
    apninger.push({ side: 'front', navn: 'Glassfelt', senter: dorX - 355 - 96 - w / 2, bredde: w, bunn: 350, topp: 1910, terskel: false, blad: 'vindu', vindu: vinduSpec('Fastkarmvindu, 2-lags isolerglass', 'vindu-fast-badstue') })
  }
  if (c.lysband !== false) {
    const zBak = -b.D / 2 + SB + INN
    const bredde = Math.min(1200, b.D - 2 * SB - 2 * INN - 500)
    const bunn = overH + 420
    const topp = Math.min(bunn + 380, innH - 80)
    if (bredde >= 600 && topp - bunn >= 250) apninger.push({ side: 'venstre', navn: 'Lysbånd', senter: zBak + 120 + bredde / 2, bredde, bunn, topp, terskel: false, blad: 'vindu', vindu: vinduSpec('Lysbånd, fastkarm 2-lags isolerglass', 'vindu-lysband') })
  }
  if (veranda && skilleX !== undefined) {
    apninger.push({ side: 'front', navn: 'Verandaåpning', sone: [skilleX + SB / 2, b.B / 2 - SB], bunn: 0, topp: 99999, terskel: false, blad: null, splitt: true })
    apninger.push({ side: 'hoyre', navn: 'Verandavindu (åpent)', sone: [-b.D / 2 + SB + 500, b.D / 2 - SB - 300], bunn: 900, topp: 99999, terskel: false, blad: null, splitt: true })
  }
  return apninger
}

function apningerFor(c: BadstueConfig): { apninger: ApningInn[]; trinn: [number, number] } {
  const { b, veranda, skilleX, rx0, rx1, innH, overH } = maal(c)
  const apninger: ApningInn[] = []
  // Fronten fra høyre: ovnen i hjørnet (tett vegg) – glassdør – glass helt ut mot venstre hjørne.
  const xi0 = rx0 + INN
  const xi1 = rx1 - INN
  const ovnSone = c.ovn === 'el' ? 340 : 120 + 420 + 120
  const dorX = xi1 - ovnSone - 48 - 355
  const TOPP = 1910
  apninger.push({ side: 'front', navn: 'Badstudør', senter: dorX, bredde: 710, bunn: 0, topp: TOPP, terskel: true, blad: 'vindu', vindu: dorSpec(false), hengsel: 'hoyre' })
  const kant = dorX - 355 - 96
  const ledig = kant - (xi0 + 60)
  let venstre = dorX - 355
  if (ledig >= 300) {
    const w = Math.min(1900, Math.floor(ledig / 10) * 10)
    apninger.push({ side: 'front', navn: 'Glassfelt', senter: kant - w / 2, bredde: w, bunn: 100, topp: TOPP, terskel: false, blad: 'vindu', vindu: glassfelt(w, TOPP - 100) })
    venstre = kant - w
  }
  // Lysbånd ved overbenken: i høyre vegg bak ovnen, eller i venstre vegg når verandaen ligger til høyre.
  if (c.lysband !== false) {
    const zBak = -b.D / 2 + SB + INN
    const bredde = veranda ? Math.min(1200, b.D - 2 * SB - 2 * INN - 500) : 800
    const bunn = overH + 380
    const topp = Math.min(bunn + 420, innH - 60)
    if (topp - bunn >= 250) apninger.push({ side: veranda ? 'venstre' : 'hoyre', navn: 'Lysbånd', senter: zBak + 130 + bredde / 2, bredde, bunn, topp, terskel: false, blad: 'vindu', vindu: vinduSpec('Lysbånd, fastkarm 2-lags isolerglass', 'vindu-lysband', 42) })
  }
  if (veranda && skilleX !== undefined) {
    // Verandaen er åpen mot front og mot siden – bare hjørnestolpen og ryggen bak benken står igjen.
    apninger.push({ side: 'front', navn: 'Verandaåpning', sone: [skilleX + SB / 2, b.B / 2 - SB], bunn: 0, topp: 99999, terskel: false, blad: null, splitt: true })
    apninger.push({ side: 'hoyre', navn: 'Sideåpning veranda', sone: [-b.D / 2 + SB + 480, b.D / 2 - SB], bunn: 0, topp: 99999, terskel: false, blad: null, splitt: true })
  }
  return { apninger, trinn: [venstre, veranda ? b.B / 2 - SB : dorX + 355] }
}

/** Inngangstrinn i hele glassfrontens bredde, på liggende strøer – deler høyden opp til gulvet i to. */
function inngangstrinn(x0: number, x1: number, zVegg: number, gulv: number): TilleggDel[] {
  const vange = gulv - 174 > 230 ? 148 : 98
  const topp = T + vange + 28
  const z0 = zVegg + 15
  const ut: TilleggDel[] = [0, 272].map((dz) => ({ navn: 'Inngangstrinn: strø', profil: '48 × 98 mm', mat: 'bjelke-48x98', part: 'gulv', fra: [x0, 0, z0 + dz], til: [x1, T, z0 + dz + 98], akse: [1, 0, 0], merknad: 'Flatt på heller eller komprimert pukk. Impregnert.' }))
  const n = Math.max(2, Math.ceil((x1 - x0 - 48) / 600) + 1)
  for (let i = 0; i < n; i++) {
    const x = x0 + (i * (x1 - x0 - 48)) / (n - 1)
    ut.push({ navn: 'Inngangstrinn: vange', profil: `48 × ${vange} mm`, mat: `bjelke-48x${vange}`, part: 'gulv', fra: [x, T, z0], til: [x + 48, topp - 28, z0 + 342], akse: [0, 0, 1], merknad: 'c/c ≤ 600, skrus til strøene.' })
  }
  for (let i = 0; i < 3; i++) ut.push({ navn: 'Inngangstrinn: bord', profil: '28 × 120 mm', mat: 'terrassebord-28x120', part: 'gulv', fra: [x0, topp - 28, z0 + i * 125], til: [x1, topp, z0 + i * 125 + 120], akse: [1, 0, 0] })
  ut.push({ navn: 'Inngangstrinn: frontbord', profil: '28 × 120 mm', mat: 'terrassebord-28x120', part: 'gulv', fra: [x0, topp - 148, z0 + 342], til: [x1, topp - 28, z0 + 370], akse: [1, 0, 0], merknad: 'På høykant foran vangene.' })
  return ut
}

export function tilInn(c: BadstueConfig) {
  const { b, veranda, skilleX } = maal(c)
  const gml = gammel(c)
  const ovn: OvnType = c.ovn === 'el' ? 'el' : 'ved'
  const panel: PanelType = c.panel === 'termo' || c.panel === 'or' ? c.panel : 'osp'
  const { tak } = specAv(c)
  const saltak = tak.type === 'saltak'
  const paTerrasse = c.plassering === 'terrasse'
  const ny = gml ? undefined : apningerFor(c)
  const kt = 70 // 47 mm krysslekting + 23 mm spile
  return {
    ...b,
    taktype: tak.type,
    retning: gml ? b.retning : (tak.retning ?? 'bak'),
    moneretning: tak.mone ?? 'bredde',
    vinkel: gml ? b.vinkel : saltak ? tall(c.takvinkel, 40, 30, 45) : tall(c.takvinkel, 6, 4, 20),
    utstikk: gml ? b.utstikk : tall(c.takutstikk, 20, 5, 50) * 10,
    takpapp: b.takpapp || (!gml && harStal(c)),
    produkt: 'badstue',
    spalte: b.kledning === 'lekt' ? (gml ? 20 : 14) : 8,
    dekkeSprekk: 5,
    fundSynlig: paTerrasse ? 48 : gml ? 250 : 200,
    paTerrasse,
    presisFundament: !paTerrasse,
    bruk: 'bod' as const,
    apninger: ny ? ny.apninger : apningerUtgave1(c),
    skillevegger: skilleX !== undefined ? [skilleX] : undefined,
    config: c,
    lufting: true,
    kledLekt: 47,
    badstue: { ovn, panel, skilleX, veranda },
    ...(ny && {
      stramt: true,
      stalfalser: harStal(c),
      tillegg: paTerrasse ? undefined : ({ gulv }: { gulv: number }) => inngangstrinn(ny.trinn[0], ny.trinn[1], b.D / 2 + kt, gulv),
    }),
  }
}

const fmt = (n: number, d = 1) => n.toFixed(d).replace('.', ',')

function raad(m: Modell, c: BadstueConfig): string[] {
  const bs = m.badstue
  if (!bs) return []
  const r: string[] = []
  r.push(`Rommet blir ${fmt(bs.innB / 1000, 2)} × ${fmt(bs.innD / 1000, 2)} m innvendig, ${fmt(bs.innH / 1000, 2)} m under himlingen – ${fmt(bs.volumM3)} m³. Overbenken ligger ${bs.benk.over} mm over gulvet (≈ ${bs.innH - bs.benk.over} mm takhøyde over benken), underbenken ${bs.benk.under} mm. Benkene er ${fmt(bs.benk.lengde / 1000, 2)} m lange – ${bs.benk.plasser} sitteplasser på overbenken (ca. 60 cm hver) og like mange på underbenken.`)
  if (bs.ovn === 'ved') {
    r.push(`Vedovn: velg en CE-merket badstuovn der ${fmt(bs.regneVolumM3)} m³ ligger innenfor volumområdet (rommet er ${fmt(bs.volumM3)} m³, og ${fmt(bs.glassM2)} m² glass teller 1,2 m³ per m²). Planen har ovnen ${bs.avstand.vegg} mm fra panelet bak strålingsvernet, ${bs.avstand.benk} mm fra underbenken og ${bs.avstand.himling} mm under himlingen. Kontroller ALLTID mot ovnens monteringsanvisning – flytt ovnen eller bruk ovnsmantel/strålingsskjerm hvis den krever mer.`)
    r.push('Nytt ildsted skal meldes til kommunen (feiervesenet) før det tas i bruk (forskrift om brannforebygging § 7). Bruk et komplett, typegodkjent pipesett for badstue med himlings- og takgjennomføring, og la feieren se på installasjonen. Pipa skal stå minst 800 mm over takflaten og ha gnistfanger.')
    r.push('Ildfast gulvplate under ovnen, minst 300 mm foran ildstedsåpningen. Ha et pulverapparat eller brannteppe like utenfor døra, og røykvarsler i rommet ved siden av hvis badstuen henger sammen med et annet rom.')
  } else {
    r.push(`El-ovn: glass varmes ikke opp som panel, så hver m² glass regnes som 1,2 m³ ekstra. Rommet er ${fmt(bs.volumM3)} m³ med ${fmt(bs.glassM2)} m² glass – regn med ${fmt(bs.regneVolumM3)} m³, og velg en ovn der dette ligger innenfor produsentens volumområde (typisk 4,5 kW for 3–6 m³, 6 kW for 5–8 m³, 8 kW for 7–12 m³). Ovnen henges på høyre vegg med veggfestet som følger med, og avstandene i ovnens anvisning gjelder.`)
    r.push('El-ovnen kobles til av elektriker på egen kurs (fast tilkoblet, NEK 400 del 7-703 om rom med badstuovn). Avtal plassering av ovn, styring og lys med elektrikeren før isolasjon og panel settes opp. Større ovner krever ofte 400 V – sjekk hva anlegget ditt har tidlig.')
  }
  if (c.plassering === 'terrasse') r.push('På terrassen: badstuen med folk, ovn og snø på taket gir mye last på liten flate. Strøene fordeler lasten på terrassebjelkene – sjekk at terrassen har bjelker c/c ≤ 600 og solide fundamenter rett under. El-ovn er det klare valget på en tre-terrasse (ingen gnister og ingen pipe).')
  r.push('Isolasjon, folie og panel: aluminiumsfolien skal være helt tett – tape alle skjøter og hjørner med alutape, og la den gå 100 mm inn på himlingen. Lekter bak panelet gir luftespalte, og panelet holdes 10 mm over gulvet.')
  r.push('Behandle aldri benker og panel med lakk eller maling inne i badstuen – det blir klissete og avgir lukt når det varmes. Bruk badstueolje/parafinolje på benkene, eller la treet være ubehandlet. Osp er standard fordi det ikke blir glovarmt og ikke skiller ut kvae.')
  r.push('Lufting: tilluftsventilen sitter lavt ved ovnen og avtrekket høyt motsatt. Etter bruk: la døra stå på gløtt og ventilene åpne til rommet er tørt – det er det som gjør at badstuen holder i 30 år.')
  r.push('Byggesak: en frittstående badstue under 15 m² BYA med mønehøyde under 4,5 m kan normalt bygges uten søknad hvis den står minst 1 m fra nabogrensen og 1 m fra andre bygninger (SAK10 § 4-1). Med vedovn gjelder brannkravene i TEK17 – står badstuen nærmere enn 8 m annen bygning, avklar avstanden med kommunen/feiervesenet. Sjekk alltid reguleringsplanen.')
  if (m.inn.kledning === 'lekt') r.push('Spilekledning: duken bak spilene får sol og vær – bruk UV-bestandig, sort fasadeduk (ikke vanlig vindsperre). Den gir det mørke, rolige uttrykket mellom spilene.')
  if (bs.veranda) r.push(`Verandaen (${fmt(bs.veranda.bredde / 1000, 2)} m bred) er uisolert og åpen, med benk og panel – avkjøling og omkledning under tak. Den er en del av samme bygg; tell med verandaen i BYA.`)
  return r
}

function ekstraSteg(m: Modell) {
  const bs = m.badstue
  if (!bs) return []
  const ved = bs.ovn === 'ved'
  return [
    {
      trinn: 'ferdig' as const,
      tittel: ved ? 'Pipegjennomføring og elektrisk' : 'Elektrisk: kabel til ovn og lys',
      tekst: ved
        ? 'Før isolasjonen: merk av pipas plass, sag hull i himlingen og taket etter pipesettets anvisning (avstand til brennbart), og monter himlings- og takgjennomføringen. Lys i badstuen må være for badstue (min. IP24, tåler 125 °C) og legges av elektriker.'
        : 'Før isolasjonen: elektrikeren trekker tilførsel til el-ovnen og styringen, og til badstuelyset (IP24, tåler 125 °C). Bestem nøyaktig hvor ovnen henger – kabelen skal inn bak veggfestet.',
      tidTimer: 2,
      advarsel: ved ? 'Pipa skal stå minst 800 mm over takflaten. Meld ildstedet til kommunen før første fyring.' : 'Alt elektrisk arbeid i badstuen gjøres av elektriker.',
    },
    {
      trinn: 'ferdig' as const,
      tittel: 'Isolasjon og aluminiumsfolie',
      tekst: `Skru himlingsremmene 48 × 98 flatt mot stenderne med overkant 96 mm under toppsvillen, og heng himlingsbjelkene i bjelkesko c/c ≤ 600. Klem 100 mm mineralull mellom stenderne i alle veggene i det varme rommet${bs.veranda ? ' (og i skilleveggen mot verandaen)' : ''} og legg 100 mm på himlingen. Stift aluminiumsfolie med blank side inn – himlingen først, så veggene med 100 mm omlegg – og tape alle skjøter, hjørner og gjennomføringer med alutape.`,
      tidTimer: 5,
    },
    {
      trinn: 'ferdig' as const,
      tittel: 'Lekter og badstuepanel',
      tekst: `Skru lekter 23 × 48 gjennom folien: på tvers av himlingsbjelkene c/c 550, og liggende c/c 600 på veggene. Panel himlingen først (${bs.panel === 'termo' ? 'termo-osp' : bs.panel === 'or' ? 'or' : 'osp'} 15 × 90, fjær mot deg), så veggene stående, 10 mm over gulvet. Spikre skjult i fjæra med rustfri dykkert 1,6 × 35. Kapp panelet rundt dør og vinduer og avslutt med listverk i samme tre.`,
      tidTimer: 8,
    },
    {
      trinn: 'ferdig' as const,
      tittel: 'Benker og ryggstø',
      tekst: `Overbenken: bærelist 48 × 98 skrus gjennom panelet til stenderne i bakveggen, fremkantrem og tverrliggere c/c ≤ 600, med ben ned til gulvet. Listene 28 × 90 i osp legges med 10 mm luft og skrus nedenfra, så ingen skruer synes på sittesiden. Overkant overbenk ${bs.benk.over} mm, underbenk ${bs.benk.under} mm. Ryggstø med to lister 40–55 mm ut fra panelet.`,
      tidTimer: 5,
    },
    {
      trinn: 'ferdig' as const,
      tittel: ved ? 'Ovn, pipe og ovnsrekkverk' : 'El-ovn og ovnsrekkverk',
      tekst: ved
        ? `Legg den ildfaste gulvplaten, monter strålingsvernet med 25–30 mm luft mot panelet, sett ovnen på plass (${bs.avstand.vegg} mm fra panelet, ${bs.avstand.benk} mm fra underbenken) og koble røykrøret til pipesettet. Fyll steinmagasinet. Bygg ovnsrekkverket i osp mot benkene og døra. Prøvefyr med døra åpen første gang – ovnen «brenner inn».`
        : `Heng ovnen på veggfestet på høyre vegg etter ovnens anvisning, og la elektrikeren koble den til. Fyll steinene løst (ikke pakk dem). Bygg ovnsrekkverket i osp mot benkene og døra.`,
      tidTimer: 4,
    },
    {
      trinn: 'ferdig' as const,
      tittel: 'Ventiler, badstudør og listverk',
      tekst: 'Bor hull Ø100 og sett inn tilluftsventilen lavt ved ovnen og avtrekksventilen høyt på motsatt vegg, med rør gjennom veggen og rist på utsiden. Monter badstudøra (slår UTOVER, uten lås) med kiler og fugeskum. Avslutt med listverk i osp: taklist rundt himlingen, hjørnelister og list rundt dør og vinduer.',
      tidTimer: 3,
    },
  ]
}

/** Poster modellen ikke tegner som egne deler: listverk, dykkert og beslag over åpningene. */
function ekstraLinjer(m: Modell): BomLinePlan[] {
  const bs = m.badstue
  if (!bs) return []
  const linje = (prisId: string, navn: string, antall: number, enhet: BomLinePlan['enhet'], kategori: BomLinePlan['kategori'], spesifikasjon?: string, kommentar?: string): BomLinePlan => ({ navn, spesifikasjon, antall, enhet, kategori, prisId, prisKr: Math.round(antall * prisFor(prisId)), kommentar })
  const bord = m.deler.filter((d) => d.mat.startsWith('badstuepanel'))
  // Én dykkert per bord per lekt (lekter c/c 550–600).
  const dykkert = bord.reduce((a, d) => a + Math.ceil(d.lengdeMm / 600) + 1, 0)
  const ut: BomLinePlan[] = [
    linje('listverk-osp', 'Listverk osp 15 × 42 mm', Math.ceil(bs.listverkM * 1.1), 'lm', 'innvendig', 'taklist, hjørnelister og list rundt dør og vinduer', 'inkl. 10 % svinn'),
    linje('dykkert-rustfri', 'Dykkert rustfri 1,6 × 35 mm (pakke 250)', Math.max(1, Math.ceil((dykkert * 1.15) / 250)), 'stk', 'festemidler', `≈ ${dykkert} stk – skjult spikring i fjæra`),
  ]
  if (m.inn.stramt) {
    // Takbeslag rundt hele taket (møne i tillegg på saltak).
    const kanter = m.deler.filter((d) => d.navn === 'Takbeslag, sort stål').reduce((a, d) => a + d.lengdeMm, 0) / 1000
    ut.push(linje('vindskibeslag', 'Takbeslag, sort lakkert stål', Math.ceil(kanter * 1.1), 'lm', 'tak', 'rundt hele takkanten', 'inkl. 10 % omlegg'))
    if (m.inn.taktype === 'saltak') ut.push(linje('monebeslag', 'Mønebeslag, sort lakkert stål', Math.ceil(((m.ramme.M + 2 * m.gOh) / 1000) * 1.1), 'lm', 'tak'))
    if (m.inn.stalfalser) ut.push(linje('underlagsbelegg', 'Underlagsbelegg under ståltaket', Math.ceil(m.takArealM2 * 1.1), 'm²', 'tak', undefined, 'inkl. omlegg'))
  }
  if (bs.glassApninger) ut.push(linje('beslag-vindu', 'Beslag over dør og vinduer', bs.glassApninger, 'stk', 'beslag', 'vannbrett med fall ut, over karmen'))
  return ut
}

const metoder = smahusMetoder<BadstueConfig>({
  produktNavn: 'Badstue',
  tilInn,
  raad,
  ekstraSteg,
  ekstraLinjer,
})

const TAKVINKEL = TAK_DIMENSJONER.find((d) => d.key === 'takvinkel')!
const TAKUTSTIKK = TAK_DIMENSJONER.find((d) => d.key === 'takutstikk')!

export const badstue: ProductTemplate<BadstueConfig> & PlanUtvidelser<BadstueConfig> = {
  id: 'badstue',
  navn: 'Badstue',
  ikon: 'faFireBurner',
  bilde: '/images/products/badstue-3d.webp',
  beskrivelse: 'Tegn badstuen i 3D – seks moderne modeller, fra terrassebadstue til langhus med veranda. Isolert rom med panel, benker i to nivåer, ved- eller el-ovn, og glass fra gulv til dørhøyde.',
  seoBeskrivelse: 'Bygg badstue selv: seks moderne modeller i 3D – terrasse, hage, saltak, panorama eller veranda. Materialliste, kappliste, isolasjon, benker, ovn og pipe – byggeplan fra 599 kr.',
  seoNokkelord: 'bygge badstue, badstue tegning, utebadstue, hagebadstue, terrassebadstue, moderne badstue, badstue med saltak, badstue med panoramavindu, badstue med veranda, bygge badstue selv, badstue vedovn, badstue el-ovn, badstue materialliste, badstue byggeplan',
  seoProdukt: {
    navn: 'Byggeplan for badstue (PDF)',
    beskrivelse: 'Byggeplan for badstuen du har tegnet: materialliste med pris, kappliste, målsatte tegninger og steg-for-steg montering – fundament, stenderverk, tak, luftet kledning, isolasjon og aluminiumsfolie, panel, benker, ved- eller el-ovn med pipe og ventilasjon. Seks modeller: terrassebadstue, hagebadstue, badstue med saltak, panoramabadstue, badstue med veranda og langhus med veranda.',
    tilbud: REKKEFOLGE.map((id) => ({ navn: `${MODELLER[id].navn} – ${MODELLER[id].kort.toLowerCase()}`, pris: PLANPRIS[id] })),
  },
  tilgjengelig: true,
  fraPris: 599,
  leveranser: ['plan'],
  defaultConfig: {
    gulvbord: '28x120',
    takretning: 'bak',
    moneretning: 'bredde',
    taktype: 'pulttak',
    modell: 'hage',
    ...(MODELLER.hage.config as Omit<BadstueConfig, 'gulvbord' | 'takretning' | 'moneretning' | 'taktype' | 'modell'>),
  } as BadstueConfig,
  eldreConfig: { utgave: 1 },
  presets: REKKEFOLGE.map((id) => ({
    id,
    navn: `${MODELLER[id].navn} – ${MODELLER[id].kort.toLowerCase()}`,
    beskrivelse: MODELLER[id].note,
    config: { modell: id, ...MODELLER[id].config },
  })),
  former: {
    key: 'modell',
    label: 'Modell',
    choices: REKKEFOLGE.map((id) => ({
      id,
      label: `${MODELLER[id].navn} – ${MODELLER[id].kort}`,
      note: `${MODELLER[id].note} · byggeplan ${PLANPRIS[id]} kr`,
      bilde: `/images/products/badstue/${id}.webp`,
      patch: MODELLER[id].config,
    })),
  },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 160, max: 420, step: 5, axis: 'x', markers: [190, 280, 340, 400] },
    { key: 'dybde', label: 'Dybde', min: 190, max: 300, step: 5, axis: 'z', markers: [210, 240] },
    { key: 'hoyde', label: 'Vegghøyde (lav side)', min: 225, max: 260, step: 5, axis: 'y', handle: false, markers: [230, 240] },
    { key: 'verandabredde', label: 'Verandabredde', min: 100, max: 200, step: 5, axis: 'x', handle: false, visibleWhen: (c) => !!specAv(c as BadstueConfig).veranda },
    { ...TAKVINKEL, min: 4, max: 20, markers: [4, 8, 12], visibleWhen: (c) => !erSaltak(c as BadstueConfig) },
    { ...TAKVINKEL, min: 30, max: 45, markers: [38, 42], visibleWhen: (c) => erSaltak(c as BadstueConfig) },
    { ...TAKUTSTIKK, min: 5, max: 40, markers: [5, 20, 30] },
  ],
  alternativer: [
    {
      key: 'ovn',
      label: 'Ovn',
      choices: [
        { id: 'el', label: 'Elektrisk ovn', note: 'Ingen pipe – tilkobles av elektriker. Best på terrassen.' },
        { id: 'ved', label: 'Vedovn', note: 'Myk varme og knitring. Pipe gjennom taket, meldes til kommunen.' },
      ],
    },
    {
      key: 'panel',
      label: 'Panel og benker inne',
      choices: [
        { id: 'osp', label: 'Osp (lys)', note: 'Klassisk, lys og rolig. Benker i osp.' },
        { id: 'termo', label: 'Termo-osp (mørk)', note: 'Varmebehandlet, mørk og moderne – lyse ospebenker gir kontrast.' },
        { id: 'or', label: 'Or (varm)', note: 'Varm, rødlig tone.' },
      ],
    },
    {
      key: 'plassering',
      label: 'Står på',
      choices: [
        { id: 'bakke', label: 'Punktfundament', note: 'Frostsikre pilarrør i bakken' },
        { id: 'terrasse', label: 'Eksisterende terrasse', note: 'Liggende strøer på terrassebordene' },
      ],
    },
    KLEDNING_VALG,
    {
      key: 'tekking',
      label: 'Taktekking',
      choices: [
        { id: 'papp', label: 'Takpapp', note: 'To lag på 18 mm kryssfiner. Rimeligst.' },
        { id: 'stal', label: 'Falset ståltak, sort', note: 'Stående falser. Krever minst 8° fall.', visibleWhen: (c) => Number(c.takvinkel) >= 8 },
      ],
    },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag (utvendig)', choices: treslagValg(['impregnert', 'gran', 'royal', 'lerk', 'kebony']) },
    { key: 'farge', label: 'Farge / beis', asSwatches: true, choices: fargeValg(['sort', 'morkegra', 'brun', 'klar', 'ubehandlet', 'lysgra']) },
  ],
  valg: [
    { key: 'lysband', label: 'Lysbånd ved overbenken', note: 'Liggende vindu i sideveggen, ved overbenken' },
    { key: 'takpapp', label: 'Takpapp', note: 'To-lags takpapp på 18 mm kryssfiner' },
  ],
  parts: [
    ...FELLES_PARTS,
    { key: 'dor', label: 'Glassdør og vinduer' },
    { key: 'isolasjon', label: 'Isolasjon og folie' },
    { key: 'innvendig', label: 'Panel og himling' },
    { key: 'benk', label: 'Benker' },
    { key: 'ovn', label: 'Ovn og pipe' },
    { key: 'veranda', label: 'Veranda' },
  ],
  planPris: (c) => PLANPRIS[modellAv(c)] ?? 799,
  ...metoder,
}
