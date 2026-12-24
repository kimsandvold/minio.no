import * as THREE from 'three'
import type { KapplisteDel, ProductTemplate } from '../types'
import type { HefteInfo, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { B, LAGER } from './hagebenk'
import { stegTilTekst } from './smaa-felles'
import { FLATEVALG, beregnMobel, byggMobel, flate, hefteMobel, kapplisteAv, modulDeler, monteringMobel, raadMobel, type Mobel, type Modul } from './hagemobel'

/**
 * Hagebord i samme serie som hagebenken: spisebord og sofabord.
 * Konstruksjonen ligger i hagemobel.ts.
 */
export interface HagebordConfig {
  modell: string // 'spise' | 'sofa'
  lengde: number // cm, spisebordet
  sofalengde: number // cm, sofabordet
  hoyde: number // cm, spisebordet
  sofahoyde: number // cm, sofabordet
  bredde: string // 'standard' | 'bred' (spisebordet)
  sete: string // bordflaten: 'spiler' | 'planker' | 'terrasse'
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; nivaa: number; nivaaNavn: string; pris: number; note: string; timer: number }> = {
  spise: { navn: 'Spisebord', kort: 'Spisebord', nivaa: 1, nivaaNavn: 'Nybegynner', pris: 199, note: 'Passer til hagebenken.', timer: 8 },
  sofa: { navn: 'Sofabord', kort: 'Sofabord', nivaa: 1, nivaaNavn: 'Nybegynner', pris: 149, note: 'Lavt bord til hagesofaen.', timer: 6 },
}
const modellAv = (c: HagebordConfig) => MODELLER[c.modell] ?? MODELLER.spise
const erSofa = (c: HagebordConfig) => c.modell === 'sofa'

/** Antall bord i flaten – gir bredden. */
const ANTALL: Record<string, { standard: number; bred: number; sofa: number }> = {
  spiler: { standard: 10, bred: 11, sofa: 8 }, // 80 · 88 · 64 cm
  planker: { standard: 7, bred: 8, sofa: 6 }, // 73 · 84 · 63 cm
  terrasse: { standard: 6, bred: 7, sofa: 5 }, // 75 · 88 · 62 cm
}

function mobel(c: HagebordConfig): Mobel {
  const a = ANTALL[c.sete] ?? ANTALL.spiler
  const L = erSofa(c) ? c.sofalengde : c.lengde
  const m: Modul = {
    id: 'a', Li: L - 9.6, H: erSofa(c) ? c.sofahoyde : c.hoyde, sete: c.sete, n: erSofa(c) ? a.sofa : c.bredde === 'bred' ? a.bred : a.standard,
    v: 'lav', h: 'lav', flate: 'Bord', vinkelbein: true,
  }
  return { deler: modulDeler(m), puter: [], moduler: [m] }
}

export const hagebord: ProductTemplate<HagebordConfig> & { monteringPlan: (c: HagebordConfig) => MonteringSteg[]; hefte: (c: HagebordConfig) => HefteInfo; lagerlengder: (c: HagebordConfig) => number[] } = {
  id: 'hagebord',
  navn: 'Hagebord',
  ikon: 'faChair',
  beskrivelse: 'Tegn hagebord i 3D – spisebord eller sofabord med stødige vinkelbein og flate av spiler, planker eller terrassebord. Samme design som hagebenken og hagesofaen, og bare rette kapp.',
  seoBeskrivelse: 'Tegn hagebord i 3D: spisebord eller sofabord. Velg lengde, bredde, høyde og farge. Monteringshefte med kappliste fra 149 kr.',
  bilde: '/images/products/hagebord-3d.webp',
  tilgjengelig: true,
  fraPris: 149,
  seoNokkelord: 'hagebord tegning, bygge hagebord, spisebord ute, sofabord ute, bord av terrassebord, utebord, byggeplan hagebord, langbord ute',
  seoProdukt: {
    navn: 'Monteringshefte for hagebord (PDF)',
    beskrivelse: 'Monteringshefte for hagebordet du har tegnet: materialliste med lengder å kjøpe, kappliste, målsatte tegninger og illustrerte monteringssteg. Bygges av vanlig 48 × 98 mm med flate av spiler, planker eller terrassebord.',
    tilbud: [{ navn: 'Sofabord', pris: MODELLER.sofa.pris }, { navn: 'Spisebord', pris: MODELLER.spise.pris }],
  },
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: {
    modell: 'spise', lengde: 200, sofalengde: 110, hoyde: 76, sofahoyde: 40, bredde: 'standard', sete: 'spiler',
    treslag: 'impregnert', farge: 'klar', understell: 'sort',
  },
  presets: [
    { id: 'spisebord', navn: 'Spisebord', beskrivelse: '200 cm – seks til åtte personer.', config: { modell: 'spise', lengde: 200, bredde: 'standard', sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'sofabord', navn: 'Sofabord', beskrivelse: '110 cm – lavt bord til hagesofaen.', config: { modell: 'sofa', sofalengde: 110, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'langbord', navn: 'Langbord', beskrivelse: '250 cm med planker i én grå tone.', config: { modell: 'spise', lengde: 250, bredde: 'bred', sete: 'planker', farge: 'morkegra', understell: 'morkegra' } },
  ],
  former: {
    key: 'modell',
    label: 'Modell',
    choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `hm-bord-${id}` })),
  },
  dimensjoner: [
    { key: 'lengde', label: 'Lengde', min: 120, max: 260, step: 5, axis: 'x', markers: [140, 180, 200, 240], visibleWhen: (c) => c.modell !== 'sofa' },
    { key: 'sofalengde', label: 'Lengde', min: 70, max: 160, step: 5, axis: 'x', markers: [80, 110, 140], visibleWhen: (c) => c.modell === 'sofa' },
    { key: 'hoyde', label: 'Høyde', min: 74, max: 78, step: 1, axis: 'y', handle: false, markers: [75, 76, 77], visibleWhen: (c) => c.modell !== 'sofa' },
    { key: 'sofahoyde', label: 'Høyde', min: 34, max: 48, step: 1, axis: 'y', handle: false, markers: [36, 40, 44], visibleWhen: (c) => c.modell === 'sofa' },
  ],
  alternativer: [
    { key: 'sete', label: 'Bordflate', choices: FLATEVALG },
    {
      key: 'bredde', label: 'Bredde', visibleWhen: (c) => c.modell !== 'sofa',
      choices: [{ id: 'standard', label: 'Standard', note: '73–80 cm, etter bordflaten.' }, { id: 'bred', label: 'Bred', note: '84–88 cm – god plass til fat på midten.' }],
    },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Bordflate', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Understell', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [
    { key: 'sete', label: 'Bordflate' },
    { key: 'bein', label: 'Gavler' },
    { key: 'ramme', label: 'Ramme' },
  ],
  beregn: (c) => beregnMobel(mobel(c), c, modellAv(c).navn, modellAv(c).timer),
  kappliste: (c) => kapplisteAv(mobel(c).deler, c.treslag) as KapplisteDel[],
  monteringPlan: (c) => monteringMobel(mobel(c)),
  hefte: (c) => hefteMobel(mobel(c), { ...modellAv(c), pakke: modellAv(c).kort }),
  planPris: (c) => modellAv(c).pris,
  lagerlengder: () => LAGER,
  montering: (c) => stegTilTekst(monteringMobel(mobel(c))),
  raad: (c) => [
    ...raadMobel(c.treslag),
    ...(erSofa(c) ? [] : [`Fri høyde under rammen er ca. ${Math.floor(c.hoyde - flate(c.sete).t - B)} cm. En sittehøyde på 45 cm passer godt.`, 'Skal hagebenken skyves helt inn under bordet, må den være minst 30 cm kortere enn bordet.']),
    'Fugene slipper vann og smuler gjennom. Bruk brett under glass med smal fot.',
  ],
  buildMesh: (c, opts) => byggMobel(mobel(c), c, false, opts),
  bounds: (c) => {
    const s = new THREE.Box3().setFromObject(byggMobel(mobel(c), c, false)).getSize(new THREE.Vector3())
    return { x: s.x, y: s.y, z: s.z }
  },
}
