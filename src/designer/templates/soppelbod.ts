import type { ProductTemplate } from '../types'
import type { PlanUtvidelser } from '../plan-typer'
import { treslagValg, fargeValg } from '../materials'
import { basisInn, FALL_VALG, FELLES_PARTS, KLEDNING_VALG, MONE_VALG, smahusMetoder, TAK_DIMENSJONER, TAKTYPE_VALG, type SmahusConfig } from './smahus/template'
import type { ApningInn } from './smahus/modell'

/**
 * Søppelbod – uten gulv: dunkene står på grus/heller på bakken, og fronten er
 * åpen helt ned (ingen terskel). Veggene står på en bunnramme (2 × 48) på
 * punktfundamenter. Bakveggen er åpen fra 1 m over bakken og opp til
 * overliggeren (lufting gjennom front og bak). Takfotkasse: slankt vannbord og
 * kledd underside med luftespalte. Felles småhus-modell (`smahus/`).
 */
export interface SoppelbodConfig extends SmahusConfig {
  bakvegapning: boolean
}

export function tilInn(c: SoppelbodConfig) {
  const b = basisInn(c)
  const apninger: ApningInn[] = [{ side: 'front', navn: 'Åpning', full: true, bunn: 0, topp: 1250, terskel: false, blad: null, splitt: true, aapenNed: true }]
  // Bakveggen: åpen fra 1 m over BAKKEN og så høyt overliggeren tillater.
  if (c.bakvegapning !== false) apninger.push({ side: 'bak', navn: 'Lufteåpning', full: true, bunn: 1000, bunnFraBakken: true, topp: 5000, terskel: true, blad: null, splitt: true })
  return {
    ...b,
    produkt: 'soppelbod',
    spalte: 12,
    dekkeSprekk: 6,
    fundSynlig: 50,
    utenGulv: true,
    takfotKasse: true,
    bruk: 'bod' as const,
    apninger,
    utstyr: { dunker: true },
    config: c,
    lufting: true,
  }
}

const metoder = smahusMetoder<SoppelbodConfig>({
  produktNavn: 'Søppelbod',
  tilInn,
  raad: (m) => [
    'Dunkene står rett på bakken: grav ut matjorda, legg fiberduk og 15–20 cm komprimert pukk med svakt fall utover, og avslutt med grus eller heller i flukt med terrenget foran – da trilles dunkene rett inn uten terskel.',
    'Hold treverket fritt fra jord og vann: bunnrammen står på fundamentene minst 5 cm over ferdig grus/heller, og alt virke nær bakken skal være impregnert (NTR AB).',
    `Fronten er åpen; overliggeren ${m.apninger[0]?.dim.valgt.profil ?? ''} bærer taket${m.apninger.filter((o) => o.side === 'front').length > 1 ? ' og er delt med mellomstolper' : ''}. Ikke fjern bærestenderne i sidene.`,
    'Lufting gjennom åpen front, åpen bakvegg (fra 1 m opp) og luftespalten med insektnett i takfotkassen holder lukt og fukt nede. Spyl underlaget ved behov – grus og heller drenerer.',
    'Står boden nærmere enn 1 m fra nabogrensen eller bolighuset? Sjekk kommunens regler – søppelbod kan ha egne plasskrav (renovasjonsforskrift).',
  ],
  arbeidstimer: (c) => {
    const area = (c.bredde * c.dybde) / 10000
    const sizeN = Math.min(1, Math.max(0, (area - 0.5) / (5.0 - 0.5)))
    let t = 12 + sizeN * 16
    if (c.taktype === 'valmtak') t += 5
    else if (c.taktype === 'saltak') t += 2.5
    if (c.bakvegapning) t += 1.5
    return Math.round(Math.min(35, Math.max(12, t)))
  },
})

export const soppelbod: ProductTemplate<SoppelbodConfig> & PlanUtvidelser<SoppelbodConfig> = {
  id: 'soppelboder',
  navn: 'Søppelbod',
  ikon: 'faDumpster',
  beskrivelse: 'Tegn søppelboden i 3D – åpen front for dunkene, luftet kledning og tak dimensjonert for snølasten der du bor.',
  seoBeskrivelse: 'Tegn søppelboden i 3D – åpen front, luftet kledning og tak for snølasten der du bor. Få materialliste, prisestimat og byggeplan som PDF.',
  bilde: '/images/products/soppelbod-3d.webp',
  tilgjengelig: true,
  fraPris: 349,
  leveranser: ['ferdig', 'plan'],
  defaultConfig: {
    bredde: 300,
    dybde: 90,
    hoyde: 160,
    gulvbord: '28x120',
    kledningsbord: 'lekt',
    taktype: 'valmtak',
    takvinkel: 22.5,
    takutstikk: 10,
    takretning: 'bak',
    moneretning: 'bredde',
    takpapp: true,
    bakvegapning: true,
    treslag: 'lerk',
    farge: 'ubehandlet',
  },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 90, max: 400, step: 5, axis: 'x', markers: [150, 220, 300, 370] },
    { key: 'dybde', label: 'Dybde', min: 80, max: 150, step: 5, axis: 'z' },
    { key: 'hoyde', label: 'Vegghøyde', min: 150, max: 220, step: 5, axis: 'y' },
    // Lite takutstikk passer en søppelbod (takfotkassen kler undersiden).
    ...TAK_DIMENSJONER.map((d) => (d.key === 'takutstikk' ? { ...d, min: 8, max: 30, markers: [8, 10, 15, 20] } : d)),
  ],
  alternativer: [TAKTYPE_VALG, FALL_VALG, MONE_VALG, KLEDNING_VALG],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'gran', 'royal', 'lerk', 'kebony']) },
    { key: 'farge', label: 'Farge / beis', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn']) },
  ],
  valg: [
    { key: 'takpapp', label: 'Takpapp', note: 'To-lags takpapp på 18 mm kryssfiner' },
    { key: 'bakvegapning', label: 'Åpen bakvegg', note: 'Full bredde fra 1 m over bakken og opp til overliggeren' },
  ],
  parts: [...FELLES_PARTS.filter((p) => p.key !== 'gulv'), { key: 'bins', label: 'Søppeldunker' }],
  ...metoder,
}
