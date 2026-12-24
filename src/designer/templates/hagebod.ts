import type { ProductTemplate } from '../types'
import type { PlanUtvidelser } from '../plan-typer'
import { treslagValg, fargeValg } from '../materials'
import { fmt, vedlast } from '../laster'
import { basisInn, FALL_VALG, FELLES_PARTS, GULV_VALG, KLEDNING_VALG, MONE_VALG, smahusMetoder, TAK_DIMENSJONER, TAKTYPE_VALG, type SmahusConfig } from './smahus/template'
import { skilleBord, type ApningInn, type SmahusInput, type VinduSpec } from './smahus/modell'

/**
 * Hagebod – tre modeller i samme uttrykk (mørk kledning, pulttak, smalt lysbånd):
 *  - liten: redskapsbod til spader, gressklipper og grill
 *  - bod: vanlig hagebod med plass til sykler og hagemøbler
 *  - ved: bod og åpent vedlager under samme tak
 * Stenderverk, tak og statikk kommer fra småhus-modellen (`smahus/`).
 */
export interface HagebodConfig extends SmahusConfig {
  modell: string // 'liten' | 'bod' | 'ved'
  dorbredde: number // cm
  dorside: string // 'v' | 'h'
  vindu: boolean
  vedbredde: number // cm
}

const MODELLER: Record<string, { navn: string; kort: string; pris: number; note: string; config: Partial<HagebodConfig> }> = {
  liten: { navn: 'Redskapsbod', kort: 'Liten', pris: 399, note: 'Til redskap, gressklipper og grill.', config: { bredde: 180, dybde: 120, hoyde: 205, dorbredde: 80, vindu: false } },
  bod: { navn: 'Hagebod', kort: 'Hagebod', pris: 499, note: 'Plass til sykler og hagemøbler.', config: { bredde: 300, dybde: 220, hoyde: 215, dorbredde: 100, vindu: true } },
  ved: { navn: 'Hagebod med vedlager', kort: 'Med vedlager', pris: 599, note: 'Bod og åpent vedlager under samme tak.', config: { bredde: 420, dybde: 200, hoyde: 215, dorbredde: 100, vindu: true, vedbredde: 150 } },
}
export const modellAv = (c: Pick<HagebodConfig, 'modell'>) => MODELLER[c.modell] ?? MODELLER.bod

const tall = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

const VINDU: VinduSpec = {
  ramme: 48, dybde: 36, farge: 0x222326, egenRamme: true, rammeMat: 'lekt-36x48', rammeProfil: '36 × 48 mm', lag: 1, sprosser: [0, 0],
  glass: { farge: 0xc6d4d8, opasitet: 0.3, tykkelse: 4, navn: 'Akrylplate 4 mm, klar', mat: 'akryl-4' },
}

/** Skilleveggen mellom bod og vedlager (x, mm). */
function skilleX(c: HagebodConfig): number | undefined {
  if (c.modell !== 'ved') return undefined
  const B = c.bredde * 10
  return B / 2 - Math.min(B - 1800, Math.max(900, tall(c.vedbredde, 150) * 10))
}

export function tilInn(c: HagebodConfig): SmahusInput {
  const b = basisInn(c)
  const sx = skilleX(c)
  const spiler = b.kledning === 'lekt'
  const x0 = -b.B / 2 + 98
  const x1 = sx !== undefined ? sx - 49 : b.B / 2 - 98
  const kant = 2 * 96 + 48
  const dor = Math.min(tall(c.dorbredde, 90) * 10, x1 - x0 - 2 * kant)
  const vindu = c.vindu !== false
  const topp = b.H - 300
  // Vinduet får plassen ved siden av døra. Uten vindu står døra midt i rommet.
  const vb = Math.min(1000, x1 - x0 - dor - 3 * kant - 20)
  const harVindu = vindu && vb >= 400
  const hoyre = c.dorside === 'h'
  const dorX = harVindu ? (hoyre ? x1 - kant - dor / 2 : x0 + kant + dor / 2) : (x0 + x1) / 2
  const vX = hoyre ? (x0 + (x1 - 2 * kant - dor)) / 2 + kant / 2 : (x0 + 2 * kant + dor + x1) / 2 - kant / 2
  const apninger: ApningInn[] = [{ side: 'front', navn: 'Dør', senter: dorX, bredde: dor, bunn: 0, topp, terskel: true, blad: 'dor', hengsel: hoyre ? 'hoyre' : 'venstre', bladSpalte: 3 }]
  if (harVindu) apninger.push({ side: 'front', navn: 'Lysbånd', senter: vX, bredde: vb, bunn: topp - 450, topp, terskel: false, blad: 'vindu', vindu: VINDU })
  if (sx !== undefined) apninger.push({ side: 'front', navn: 'Vedåpning', sone: [sx + 49, b.B / 2 - 98], bunn: 0, topp: 99999, terskel: false, blad: null, splitt: true })
  return {
    ...b,
    produkt: 'hagebod',
    spalte: spiler ? 20 : 8,
    dekkeSprekk: 5,
    fundSynlig: 150,
    bruk: 'bod' as const,
    lagerKN: sx !== undefined ? vedlast(Math.max(0.5, b.H / 1000 - 0.3)) : undefined,
    apninger,
    skillevegger: sx !== undefined ? [sx] : undefined,
    utstyr: sx !== undefined ? { ved: c.visVed !== false, vedFra: sx } : undefined,
    tillegg: sx !== undefined ? ({ gulv, yP }) => skilleBord(sx, b.D, gulv + 10, yP) : undefined,
    config: c,
    lufting: true,
    // Åpen kledning får duk og lekter bak, så redskapen står tørt.
    kledLekt: b.kledning === '19x148' ? undefined : 47,
    minSperreH: 148,
    vindkryss: true,
    vindkryssBand: true,
    presisFundament: true,
    pukkM3: true,
  }
}

const metoder = smahusMetoder<HagebodConfig>({
  produktNavn: 'Hagebod',
  tilInn,
  raad: (m, c) => [
    'En frittliggende bod under 15 m² og under 4,5 m høy kan normalt bygges uten søknad, minst 1 m fra nabogrensen og 1 m fra andre bygninger. Sjekk reguleringsplanen.',
    'Mål det største du skal ha inn, for eksempel gressklipperen eller sykkelen, før du velger dørbredde.',
    'Boden er uisolert og luftet. Den holder ting tørre for regn, men den holder ikke varmen.',
    ...(c.modell === 'ved' ? [`Gulvet er dimensjonert for stablet ved, ${fmt(m.inn.lagerKN ?? 0, 1)} kN/m². La det være 5–10 cm luft mellom veden og veggen. Over skilleveggen er det åpent, så lufta slipper gjennom.`] : []),
    ...(m.inn.kledning === 'lekt' ? ['Bak spilene skal det være UV-bestandig, sort fasadeduk. Vanlig vindsperre tåler ikke sola.'] : []),
  ],
  ekstraSteg: (_m, c) => c.modell !== 'ved' ? [] : [{ trinn: 'kledning' as const, tittel: 'Kle skilleveggen', tekst: 'Skru stående bord 19 × 148 på vedsiden av skilleveggen, 10 mm over gulvet og opp til toppen av veggen. La det være 3 mm mellom bordene. Skru to skruer i bunnsvill, losholt og toppsvill.', tidTimer: 1.5 }],
  arbeidstimer: (c) => Math.round(18 + ((c.bredde * c.dybde) / 10000) * 4.5 + (c.modell === 'ved' ? 6 : 0) + (c.taktype === 'valmtak' ? 12 : c.taktype === 'saltak' ? 6 : 0)),
})

export const hagebod: ProductTemplate<HagebodConfig> & PlanUtvidelser<HagebodConfig> = {
  id: 'hagebod',
  navn: 'Hagebod',
  ikon: 'faWarehouse',
  bilde: '/images/products/hagebod-3d.webp',
  beskrivelse: 'Tegn hageboden i 3D – liten redskapsbod, vanlig hagebod eller bod med vedlager. Dimensjonert for snølasten der du bor.',
  seoBeskrivelse: 'Tegn hagebod i 3D – redskapsbod, hagebod eller bod med vedlager. Materialliste, kappliste og byggeplan for snølasten der du bor, fra 399 kr.',
  seoNokkelord: 'bygge hagebod, hagebod tegning, redskapsbod, bygge bod selv, bod med vedlager, sykkelbod, bod uten søknad, byggeplan bod, bod materialliste',
  seoProdukt: {
    navn: 'Byggeplan for hagebod (PDF)',
    beskrivelse: 'Byggeplan for hageboden du har tegnet: materialliste med pris, kappliste, målsatte tegninger, beregning for snølasten der du bor og montering steg for steg.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.navn, pris: m.pris })),
  },
  tilgjengelig: true,
  fraPris: 399,
  leveranser: ['plan'],
  defaultConfig: {
    modell: 'bod', bredde: 300, dybde: 220, hoyde: 215, dorbredde: 100, dorside: 'v', vindu: true, vedbredde: 150, visVed: true,
    gulvbord: '28x120', kledningsbord: 'lekt', taktype: 'pulttak', takvinkel: 8, takutstikk: 25, takretning: 'bak', moneretning: 'bredde', takpapp: true, treslag: 'impregnert', farge: 'sort',
  },
  presets: Object.entries(MODELLER).map(([id, m]) => ({ id, navn: m.navn, beskrivelse: m.note, config: { modell: id, ...m.config } })),
  former: { key: 'modell', label: 'Modell', choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `bod-${id}`, patch: m.config })) },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 160, max: 500, step: 5, axis: 'x', markers: [180, 300, 420] },
    { key: 'dybde', label: 'Dybde', min: 100, max: 300, step: 5, axis: 'z', markers: [120, 220] },
    { key: 'hoyde', label: 'Vegghøyde (lav side)', min: 200, max: 240, step: 5, axis: 'y', markers: [215] },
    { key: 'dorbredde', label: 'Dørbredde', min: 70, max: 110, step: 5, axis: 'x', handle: false, markers: [80, 90, 100] },
    { key: 'vedbredde', label: 'Bredde på vedlager', min: 90, max: 220, step: 5, axis: 'x', handle: false, visibleWhen: (c) => c.modell === 'ved' },
    ...TAK_DIMENSJONER,
  ],
  alternativer: [
    { key: 'dorside', label: 'Dør', visibleWhen: (c) => c.vindu !== false, choices: [{ id: 'v', label: 'Venstre' }, { id: 'h', label: 'Høyre' }] },
    TAKTYPE_VALG, FALL_VALG, MONE_VALG, KLEDNING_VALG, GULV_VALG,
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'gran', 'royal', 'lerk', 'kebony']) },
    { key: 'farge', label: 'Farge / beis', asSwatches: true, choices: fargeValg(['sort', 'morkegra', 'brun', 'klar', 'ubehandlet', 'lysgra', 'hvit', 'gronn']) },
  ],
  valg: [
    { key: 'vindu', label: 'Lysbånd', note: 'Smalt vindu høyt ved siden av døra' },
    { key: 'takpapp', label: 'Takpapp', note: 'To-lags takpapp på 18 mm kryssfiner' },
    { key: 'visVed', label: 'Vis vedstabel', note: 'Kun illustrasjon', visibleWhen: (c) => c.modell === 'ved' },
  ],
  parts: [...FELLES_PARTS, { key: 'dor', label: 'Dør' }, { key: 'bins', label: 'Vedstabel' }],
  planPris: (c) => modellAv(c).pris,
  ...metoder,
}
