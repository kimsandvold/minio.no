import type { ProductTemplate } from '../types'
import type { PlanUtvidelser } from '../plan-typer'
import { treslagValg, fargeValg } from '../materials'
import { basisInn, FELLES_PARTS, GULV_VALG, KLEDNING_VALG, MONE_VALG, smahusMetoder, TAK_DIMENSJONER, TAKTYPE_VALG, type SmahusConfig } from './smahus/template'
import { skilleBord, type ApningInn, type SmahusInput, type TilleggDel, type VinduSpec } from './smahus/modell'

/**
 * Lekehus i barnestørrelse, bygget som et ordentlig lite hus:
 *  - hytte: dør og to vinduer
 *  - butikk: dør og salgsluke med disk
 *  - veranda: hus og overbygd veranda med benk
 * Trygge valg er låst: akryl i stedet for glass, magnetlås i stedet for hasp,
 * lavt gulv (ingen fallhøyde) og ingen åpninger et hode kan sette seg fast i.
 */
export interface LekehusConfig extends SmahusConfig {
  modell: string // 'hytte' | 'butikk' | 'veranda'
  plassering: string // 'bakke' | 'terrasse'
  sidevindu: boolean
}

const MODELLER: Record<string, { navn: string; kort: string; pris: number; note: string; config: Partial<LekehusConfig> }> = {
  hytte: { navn: 'Lekehytte', kort: 'Hytte', pris: 299, note: 'Dør og vinduer. Enklest å bygge.', config: { bredde: 200, dybde: 160, hoyde: 145, moneretning: 'dybde' } },
  butikk: { navn: 'Lekebutikk', kort: 'Butikk', pris: 349, note: 'Åpen salgsluke med disk.', config: { bredde: 220, dybde: 160, hoyde: 145, moneretning: 'dybde' } },
  veranda: { navn: 'Lekehus med veranda', kort: 'Med veranda', pris: 399, note: 'Overbygd veranda med benk.', config: { bredde: 300, dybde: 160, hoyde: 145, moneretning: 'bredde' } },
}
export const modellAv = (c: Pick<LekehusConfig, 'modell'>) => MODELLER[c.modell] ?? MODELLER.hytte

const VINDU: VinduSpec = {
  ramme: 48, dybde: 36, farge: 0xefece5, egenRamme: true, rammeMat: 'lekt-36x48', rammeProfil: '36 × 48 mm', lag: 1, sprosser: [0, 0],
  glass: { farge: 0xd3e4e9, opasitet: 0.28, tykkelse: 4, navn: 'Akrylplate 4 mm, klar', mat: 'akryl-4' },
}
const VERANDA = 1000
const KANT = 2 * 96 + 48

export function tilInn(c: LekehusConfig): SmahusInput {
  const b = basisInn(c)
  const sx = c.modell === 'veranda' ? b.B / 2 - VERANDA : undefined
  const x0 = -b.B / 2 + 98
  const x1 = sx !== undefined ? sx - 49 : b.B / 2 - 98
  const topp = b.H - 300
  const dor = 560
  const dorX = x0 + KANT + dor / 2
  const apninger: ApningInn[] = [{ side: 'front', navn: 'Dør', senter: dorX, bredde: dor, bunn: 0, topp, terskel: true, blad: 'dor', hengsel: 'venstre', bladSpalte: 3, magnet: true }]
  const plass = x1 - (dorX + dor / 2) - 2 * KANT
  const w = Math.min(c.modell === 'butikk' ? 900 : 600, plass)
  const luke = c.modell === 'butikk'
  const vx = dorX + dor / 2 + KANT + (x1 - (dorX + dor / 2) - KANT) / 2 - KANT / 2
  const bunn = 560
  if (w >= 300) apninger.push(luke
    ? { side: 'front', navn: 'Salgsluke', senter: vx, bredde: w, bunn, topp, terskel: false, blad: null }
    : { side: 'front', navn: 'Vindu', senter: vx, bredde: w, bunn, topp, terskel: false, blad: 'vindu', vindu: VINDU })
  if (c.sidevindu !== false) apninger.push({ side: 'venstre', navn: 'Sidevindu', senter: 0, bredde: 600, bunn, topp, terskel: false, blad: 'vindu', vindu: VINDU })
  if (sx !== undefined) {
    apninger.push({ side: 'front', navn: 'Verandaåpning', sone: [sx + 49, b.B / 2 - 98], bunn: 0, topp: 99999, terskel: false, blad: null, splitt: true })
    apninger.push({ side: 'hoyre', navn: 'Verandavindu (åpent)', sone: [-b.D / 2 + 98, b.D / 2 - 98], bunn: 500, topp: 99999, terskel: false, blad: null, splitt: true })
  }
  const terrasse = c.plassering === 'terrasse'
  return {
    ...b,
    produkt: 'lekehus',
    spalte: b.kledning === 'lekt' ? 20 : 8,
    dekkeSprekk: 5,
    fundSynlig: terrasse ? 48 : 100,
    paTerrasse: terrasse,
    presisFundament: !terrasse,
    pukkM3: true,
    bruk: 'bod' as const,
    apninger,
    skillevegger: sx !== undefined ? [sx] : undefined,
    config: c,
    lufting: true,
    tillegg: ({ gulv, yP }) => {
      const d: TilleggDel[] = []
      if (luke && w >= 300) {
        // Disken ligger på brystningen og stikker ut på begge sider av veggen.
        const zf = b.D / 2
        for (const [z, navn] of [[zf + 30, 'Diskbord'], [zf - 246, 'Diskbord']] as const)
          d.push({ navn, profil: '48 × 148 mm', mat: 'bjelke-48x148', part: 'benk', fra: [vx - w / 2 + 5, gulv + bunn, z], til: [vx + w / 2 - 5, gulv + bunn + 48, z + 148], akse: [1, 0, 0], merknad: 'Hjørnene rundes. Skrus nedenfra.' })
      }
      if (sx !== undefined) {
        d.push(...skilleBord(sx, b.D, gulv + 10, yP))
        const bx0 = sx + 75
        const bx1 = b.B / 2 - 110
        const z0 = -b.D / 2 + 100
        const sete = gulv + 280
        for (const x of [bx0 + 40, bx1 - 88]) d.push({ navn: 'Benkestøtte', profil: '48 × 198 mm', mat: 'bjelke-48x198', part: 'benk', fra: [x, gulv, z0 + 20], til: [x + 48, sete - 28, z0 + 218], akse: [0, 1, 0], merknad: 'Står på gulvet og skrus i gulvbordene.' })
        for (let i = 0; i < 2; i++) d.push({ navn: 'Benkebord', profil: '28 × 120 mm', mat: 'terrassebord-28x120', part: 'benk', fra: [bx0, sete - 28, z0 + i * 126], til: [bx1, sete, z0 + i * 126 + 120], akse: [1, 0, 0], merknad: 'Forkanten rundes.' })
      }
      return d
    },
  }
}

const metoder = smahusMetoder<LekehusConfig>({
  produktNavn: 'Lekehus',
  tilInn,
  raad: (m, c) => [
    'Vinduene er av akryl, ikke glass. Bytt dem ikke ut med vanlige glassvinduer.',
    'Døra har magnetlås, så ingen kan låse seg inne. Sett en klembeskyttelse på hengselsiden hvis små barn skal bruke huset.',
    'Puss alle kanter i barnehøyde, og senk skruehodene. Se etter fliser og løse skruer hver vår.',
    'Velg et sted der du ser huset fra vinduet, unna vei, vann og bratte kanter.',
    ...(c.plassering === 'terrasse' ? ['På terrassen: skru strøene fast i terrassen, så huset ikke flytter seg når det blåser.'] : []),
    ...(m.inn.taktype === 'saltak' ? ['Taket er dimensjonert for snø, ikke for klatring. Ikke sett benker eller kasser inntil veggen.'] : []),
    'Et lekehus under 15 m² og under 4,5 m høyt kan normalt bygges uten søknad, minst 1 m fra nabogrensen.',
  ],
  ekstraSteg: (_m, c) => c.modell === 'hytte' ? [] : [{
    trinn: 'kledning' as const,
    tittel: c.modell === 'butikk' ? 'Disk i salgsluken' : 'Skillevegg og benk på verandaen',
    tekst: c.modell === 'butikk'
      ? 'Rund hjørnene på de to diskbordene, og puss dem godt. Legg ett på utsiden og ett på innsiden av åpningen, i høyde med underkanten. Fest hvert bord med to vinkelbeslag nedenfra, skrudd i stenderne på hver side.'
      : 'Skru stående bord 19 × 148 på verandasiden av skilleveggen, 10 mm over gulvet, med 3 mm mellom bordene. Skru to skruer i hver svill og losholt. Skru så benkestøttene i gulvet med to skruer på skrå i hver side. Legg benkebordene oppå med 6 mm mellomrom, og skru to skruer i hver støtte. Rund forkanten med slipekloss.',
    tidTimer: 1,
  }],
  arbeidstimer: (c) => Math.round(20 + ((c.bredde * c.dybde) / 10000) * 3 + (c.modell === 'veranda' ? 4 : c.modell === 'butikk' ? 2 : 0)),
})

export const lekehus: ProductTemplate<LekehusConfig> & PlanUtvidelser<LekehusConfig> = {
  id: 'lekehus',
  navn: 'Lekehus',
  ikon: 'faHome',
  bilde: '/images/products/lekehus-3d.webp',
  beskrivelse: 'Tegn lekehuset i 3D – hytte, butikk med salgsluke eller hus med veranda. Akrylvinduer, magnetlås og lavt gulv.',
  seoBeskrivelse: 'Tegn lekehus i 3D – lekehytte, lekebutikk eller lekehus med veranda. Trygge løsninger, materialliste og byggeplan steg for steg fra 299 kr.',
  seoNokkelord: 'bygge lekehus, lekehus tegning, lekestue, lekestue tegning, lekehus med veranda, lekebutikk ute, lekehus hage, byggeplan lekehus, bygge lekestue selv',
  seoProdukt: {
    navn: 'Byggeplan for lekehus (PDF)',
    beskrivelse: 'Byggeplan for lekehuset du har tegnet: materialliste med pris, kappliste, målsatte tegninger og montering steg for steg. Med akrylvinduer og magnetlås.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.navn, pris: m.pris })),
  },
  tilgjengelig: true,
  fraPris: 299,
  leveranser: ['plan'],
  defaultConfig: {
    modell: 'veranda', bredde: 300, dybde: 160, hoyde: 145, plassering: 'bakke', sidevindu: true,
    gulvbord: '28x120', kledningsbord: '19x148', taktype: 'saltak', takvinkel: 35, takutstikk: 18, takretning: 'bak', moneretning: 'bredde', takpapp: true, treslag: 'impregnert', farge: 'gronn',
  },
  presets: Object.entries(MODELLER).map(([id, m]) => ({ id, navn: m.navn, beskrivelse: m.note, config: { modell: id, ...m.config } })),
  former: { key: 'modell', label: 'Modell', choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `lh-${id}`, patch: m.config })) },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 170, max: 340, step: 5, axis: 'x', markers: [200, 220, 300] },
    { key: 'dybde', label: 'Dybde', min: 130, max: 240, step: 5, axis: 'z', markers: [160, 200] },
    { key: 'hoyde', label: 'Vegghøyde', min: 135, max: 170, step: 5, axis: 'y', markers: [145, 160] },
    ...TAK_DIMENSJONER,
  ],
  alternativer: [
    { key: 'plassering', label: 'Står på', choices: [{ id: 'bakke', label: 'Punktfundament', note: 'I hagen' }, { id: 'terrasse', label: 'Terrasse', note: 'Strøer på terrassebordene' }] },
    TAKTYPE_VALG, MONE_VALG, KLEDNING_VALG, GULV_VALG,
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'gran', 'royal', 'lerk']) },
    { key: 'farge', label: 'Farge / beis', asSwatches: true, choices: fargeValg(['gronn', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'klar', 'ubehandlet']) },
  ],
  valg: [
    { key: 'sidevindu', label: 'Vindu på siden', note: 'Akryl, i venstre vegg' },
    { key: 'takpapp', label: 'Takpapp', note: 'To-lags takpapp på 18 mm kryssfiner' },
  ],
  parts: [...FELLES_PARTS, { key: 'dor', label: 'Dør' }, { key: 'benk', label: 'Disk og benk' }],
  planPris: (c) => modellAv(c).pris,
  ...metoder,
}
