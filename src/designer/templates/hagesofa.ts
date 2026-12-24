import * as THREE from 'three'
import type { KapplisteDel, ProductTemplate } from '../types'
import type { HefteInfo, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { LAGER } from './hagebenk'
import { stegTilTekst } from './smaa-felles'
import { RYGGHOYDE, ENDEVALG, FLATEVALG, HELLING, PUTE, bakAnker, endeAnkre, endeAv, gavlFor, sidebord, sofaPrikker, antallPuter, beregnMobel, byggMobel, hefteMobel, kapplisteAv, modulDeler, modulPuter, monteringMobel, raadMobel, type Mobel, type Modul } from './hagemobel'

/**
 * Hagesofa: stol, toseter og treseter rundt puter på 60 × 60 cm.
 * Putene er ikke en del av byggeplanen. Konstruksjonen ligger i hagemobel.ts.
 */
export interface HagesofaConfig {
  modell: string // 'stol' | 'to' | 'tre'
  hoyde: number // cm, liggeflaten uten pute
  rygghoyde: number // cm over liggeflaten
  sete: string // 'spiler' | 'planker' | 'terrasse'
  venstre: string // 'arm' | 'bord' | 'ingen'
  hoyre: string
  bakside: boolean
  puter: boolean // vis puter i 3D
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; plasser: number; nivaa: number; nivaaNavn: string; pris: number; note: string; timer: number }> = {
  stol: { navn: 'Loungestol', kort: 'Stol', plasser: 1, nivaa: 2, nivaaNavn: 'Litt øvet', pris: 199, note: 'Én plass.', timer: 8 },
  to: { navn: 'Hagesofa, toseter', kort: 'Toseter', plasser: 2, nivaa: 2, nivaaNavn: 'Litt øvet', pris: 249, note: 'To plasser.', timer: 10 },
  tre: { navn: 'Hagesofa, treseter', kort: 'Treseter', plasser: 3, nivaa: 2, nivaaNavn: 'Litt øvet', pris: 299, note: 'Tre plasser.', timer: 11 },
}
const modellAv = (c: HagesofaConfig) => MODELLER[c.modell] ?? MODELLER.tre

/** Antall bord i dybden: 60 cm sete pluss plass til ryggpute. */
export const DYBDE: Record<string, number> = { spiler: 9, planker: 7, terrasse: 6 } // 72 · 73 · 75 cm

function mobel(c: HagesofaConfig): Mobel {
  const n = modellAv(c).plasser
  const m: Modul = { id: 'a', Li: n * PUTE.b + 1, H: c.hoyde, sete: c.sete, n: DYBDE[c.sete] ?? DYBDE.spiler, rygg: c.rygghoyde, v: gavlFor(endeAv(c.venstre)), h: gavlFor(endeAv(c.hoyre)), bakside: c.bakside !== false, flate: 'Sete' }
  const bord = [...(endeAv(c.venstre) === 'bord' ? [sidebord(m, 'v')] : []), ...(endeAv(c.hoyre) === 'bord' ? [sidebord(m, 'h')] : [])]
  return {
    deler: [...modulDeler(m), ...bord.flatMap((b) => b.deler)], puter: modulPuter(m, n), moduler: [m], bord: bord.map((b) => b.modul),
    ankre: [...endeAnkre(m, 'v', 'venstre'), ...endeAnkre(m, 'h', 'hoyre'), bakAnker(m)],
  }
}

export const hagesofa: ProductTemplate<HagesofaConfig> & { monteringPlan: (c: HagesofaConfig) => MonteringSteg[]; hefte: (c: HagesofaConfig) => HefteInfo; lagerlengder: (c: HagesofaConfig) => number[] } = {
  id: 'hagesofa',
  navn: 'Hagesofa',
  ikon: 'faChair',
  beskrivelse: 'Tegn hagesofa i 3D – loungestol, toseter eller treseter med skrå rygg. Velg armlene, sidebord eller åpen ende på hver side. Tegnet for vanlige puter på 60 × 60 cm. Puter følger ikke med, dem ordner du selv.',
  seoBeskrivelse: 'Tegn hagesofa i 3D: stol, toseter eller treseter for puter på 60 × 60 cm (puter ordner du selv). Monteringshefte med kappliste fra 199 kr.',
  bilde: '/images/products/hagesofa-3d.webp',
  tilgjengelig: true,
  fraPris: 199,
  seoNokkelord: 'hagesofa tegning, bygge hagesofa, utesofa, loungesofa ute, loungestol, sofa av terrassebord, byggeplan hagesofa, hagesofa mål',
  seoProdukt: {
    navn: 'Monteringshefte for hagesofa (PDF)',
    beskrivelse: 'Monteringshefte for hagesofaen du har tegnet: materialliste med lengder å kjøpe, kappliste, målsatte tegninger og illustrerte monteringssteg. Tegnet for seteputer på 60 × 60 cm. Puter følger ikke med.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.kort, pris: m.pris })),
  },
  merknad: (c) => `Puter følger ikke med – du ordner ${antallPuter(mobel(c), 'sete')} seteputer og ${antallPuter(mobel(c), 'rygg')} ryggputer selv (${PUTE.b} × ${PUTE.d} cm)`,
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: {
    modell: 'tre', hoyde: 30, rygghoyde: RYGGHOYDE, sete: 'spiler', venstre: 'arm', hoyre: 'arm', bakside: true, puter: true,
    treslag: 'impregnert', farge: 'klar', understell: 'sort',
  },
  presets: [
    { id: 'treseter', navn: 'Treseter', beskrivelse: 'Spiler mellom sorte gavler. Puter ordner du selv.', config: { modell: 'tre', sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'sidebord', navn: 'Med sidebord', beskrivelse: 'Treseter med fast bord på den ene siden.', config: { modell: 'tre', sete: 'spiler', venstre: 'arm', hoyre: 'bord', farge: 'klar', understell: 'sort' } },
    { id: 'toseter', navn: 'Toseter', beskrivelse: 'Planker i én grå tone.', config: { modell: 'to', sete: 'planker', farge: 'morkegra', understell: 'morkegra' } },
    { id: 'stol', navn: 'Loungestol', beskrivelse: 'Én plass i samme stil.', config: { modell: 'stol', sete: 'spiler', farge: 'klar', understell: 'sort' } },
  ],
  former: {
    key: 'modell',
    label: 'Modell',
    choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note} Puter ordner du selv.`, ikon: `hm-sofa-${id}` })),
  },
  dimensjoner: [
    { key: 'hoyde', label: 'Setehøyde uten pute', min: 26, max: 36, step: 1, axis: 'y', handle: false, markers: [28, 30, 33] },
    { key: 'rygghoyde', label: 'Rygghøyde over setet', min: 38, max: 48, step: 1, axis: 'y', handle: false, markers: [41, 46] },
  ],
  alternativer: [
    { key: 'venstre', label: 'Venstre ende', choices: ENDEVALG },
    { key: 'hoyre', label: 'Høyre ende', choices: ENDEVALG },
    { key: 'sete', label: 'Sete og rygg', choices: FLATEVALG },
  ],
  hotspots: (c) => sofaPrikker([{ felt: 'venstre', navn: 'til venstre', verdi: endeAv(c.venstre) }, { felt: 'hoyre', navn: 'til høyre', verdi: endeAv(c.hoyre) }], c.bakside !== false),
  valg: [
    { key: 'bakside', label: 'Bakvegg', note: 'Kledd bakside. Ta den bort hvis sofaen skal stå inntil en vegg.' },
    { key: 'puter', label: 'Vis puter', note: 'Bare for å vise hvordan det blir. Puter følger ikke med – dem ordner du selv.' },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Sete, rygg og armlener', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Understell', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [
    { key: 'sete', label: 'Sete' },
    { key: 'rygg', label: 'Rygg' },
    { key: 'arm', label: 'Armlener' },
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
    `Puter følger ikke med. Sofaen er tegnet for seteputer på ${PUTE.b} × ${PUTE.d} cm og ca. ${PUTE.t} cm tykkelse. Skaff putene før du kapper, og mål dem.`,
    `Ryggen heller ${HELLING}° bakover. Med ryggputer blir sittedybden rundt 50 cm.`,
    `Med ${PUTE.t} cm tykk pute blir sittehøyden rundt ${c.hoyde + PUTE.t} cm.`,
    ...raadMobel(c.treslag),
  ],
  buildMesh: (c, opts) => byggMobel(mobel(c), c, c.puter !== false, opts),
  bounds: (c) => {
    const s = new THREE.Box3().setFromObject(byggMobel(mobel(c), c, c.puter !== false)).getSize(new THREE.Vector3())
    return { x: s.x, y: s.y, z: s.z }
  },
}
