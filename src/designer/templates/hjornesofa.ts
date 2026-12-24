import * as THREE from 'three'
import type { KapplisteDel, ProductTemplate } from '../types'
import type { HefteInfo, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { LAGER } from './hagebenk'
import { stegTilTekst } from './smaa-felles'
import { DYBDE } from './hagesofa'
import { RYGGHOYDE, ENDEVALG, FLATEVALG, HELLING, PUTE, bakAnker, endeAnkre, endeAv, gavlFor, sidebord, sofaPrikker, antallPuter, beregnMobel, byggMobel, dybdeAv, endePlass, hefteMobel, kapplisteAv, bakTykkelse, modulDeler, modulDybde, modulLengde, toppDekke, toppUt, modulPuter, monteringMobel, raadMobel, snu, speil, type Mobel, type Modul } from './hagemobel'

/**
 * Hjørnesofa: to moduler i vinkel rundt puter på 60 × 60 cm.
 * Den lange modulen har hjørneplassen, den korte settes foran den.
 * Putene er ikke en del av byggeplanen. Konstruksjonen ligger i hagemobel.ts.
 */
export interface HjornesofaConfig {
  modell: string // 'fire' | 'fem'
  side: string // hjørnet sett forfra: 'hoyre' | 'venstre'
  hoyde: number // cm, liggeflaten uten pute
  rygghoyde: number // cm over liggeflaten
  sete: string // 'spiler' | 'planker' | 'terrasse'
  endeLang: string // enden på den lange siden: 'arm' | 'bord' | 'ingen'
  endeKort: string // enden på den korte siden
  bakside: boolean
  puter: boolean // vis puter i 3D
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; a: number; b: number; nivaa: number; nivaaNavn: string; pris: number; note: string; timer: number }> = {
  fire: { navn: 'Hjørnesofa, fire plasser', kort: 'Fire plasser', a: 2, b: 1, nivaa: 3, nivaaNavn: 'Øvet', pris: 349, note: 'To plasser, hjørne og én plass.', timer: 18 },
  fem: { navn: 'Hjørnesofa, fem plasser', kort: 'Fem plasser', a: 2, b: 2, nivaa: 3, nivaaNavn: 'Øvet', pris: 399, note: 'To plasser på hver side av hjørnet.', timer: 20 },
}
const modellAv = (c: HjornesofaConfig) => MODELLER[c.modell] ?? MODELLER.fem

function mobel(c: HjornesofaConfig): Mobel {
  const { a, b } = modellAv(c)
  const bakside = c.bakside !== false
  const felles = { H: c.hoyde, sete: c.sete, n: DYBDE[c.sete] ?? DYBDE.spiler, rygg: c.rygghoyde, bakside, flate: 'Sete' }
  // Lang modul: a plasser + hjørneplass + plass til den skrå enderyggen.
  const A: Modul = { ...felles, id: 'a', Li: (a + 1) * PUTE.b + endePlass(c.sete, c.rygghoyde) + 1, v: gavlFor(endeAv(c.endeLang)), h: 'rygg' }
  const D = dybdeAv(c.sete, felles.n)
  // Baksiden og topplanken på siden går i ett over begge modulene.
  A.forleng = { toppH: toppUt(c.sete, bakside), stolper: 2 }
  const K: Modul = {
    ...felles, id: 'b', Li: b * PUTE.b + 1, v: 'lav', h: gavlFor(endeAv(c.endeKort)),
    forleng: { bakV: modulDybde(A) + bakTykkelse(c.sete), toppV: modulDybde(A) - toppDekke(c.sete, bakside), stolper: 3 },
  }
  // Den korte modulen: baksiden i flukt med enden av den lange, og tett mot forkanten.
  const bA = endeAv(c.endeLang) === 'bord' ? sidebord(A, 'v') : undefined
  const bK = endeAv(c.endeKort) === 'bord' ? sidebord(K, 'h') : undefined
  const kort = snu([...modulDeler(K), ...(bK?.deler ?? [])], modulPuter(K, b), endeAnkre(K, 'h', 'endeKort'), modulLengde(A) / 2 - D / 2 - 0.4 - 9.8, D / 2 + modulLengde(K) / 2)
  const m: Mobel = { deler: [...modulDeler(A), ...(bA?.deler ?? []), ...kort.deler], puter: [...modulPuter(A, a, true), ...kort.puter], moduler: [A, K], bord: [bA, bK].flatMap((q) => (q ? [q.modul] : [])), ankre: [...endeAnkre(A, 'v', 'endeLang'), ...kort.ankre, bakAnker(A)] }
  return c.side === 'venstre' ? speil(m) : m
}

export const hjornesofa: ProductTemplate<HjornesofaConfig> & { monteringPlan: (c: HjornesofaConfig) => MonteringSteg[]; hefte: (c: HjornesofaConfig) => HefteInfo; lagerlengder: (c: HjornesofaConfig) => number[] } = {
  id: 'hjornesofa',
  navn: 'Hjørnesofa',
  ikon: 'faChair',
  beskrivelse: 'Tegn hjørnesofa til hagen i 3D – fire eller fem plasser, med hjørnet til høyre eller venstre. Skrå rygg og pen bakside hele veien rundt. Bygges i to moduler rundt vanlige puter på 60 × 60 cm. Puter følger ikke med, dem ordner du selv.',
  seoBeskrivelse: 'Tegn hjørnesofa til hagen i 3D: fire eller fem plasser for puter på 60 × 60 cm (puter ordner du selv). Monteringshefte fra 349 kr.',
  bilde: '/images/products/hjornesofa-3d.webp',
  tilgjengelig: true,
  fraPris: 349,
  seoNokkelord: 'hjørnesofa ute, bygge hjørnesofa, hjørnesofa hage tegning, loungesofa ute, utesofa hjørne, byggeplan hjørnesofa, hjørnesofa terrasse',
  seoProdukt: {
    navn: 'Monteringshefte for hjørnesofa (PDF)',
    beskrivelse: 'Monteringshefte for hjørnesofaen du har tegnet: materialliste med lengder å kjøpe, kappliste, målsatte tegninger og illustrerte monteringssteg. Tegnet for seteputer på 60 × 60 cm. Puter følger ikke med.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.kort, pris: m.pris })),
  },
  merknad: (c) => `Puter følger ikke med – du ordner ${antallPuter(mobel(c), 'sete')} seteputer og ${antallPuter(mobel(c), 'rygg')} ryggputer selv (${PUTE.b} × ${PUTE.d} cm)`,
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: {
    modell: 'fem', side: 'hoyre', hoyde: 30, rygghoyde: RYGGHOYDE, sete: 'spiler', endeLang: 'arm', endeKort: 'arm', bakside: true, puter: true,
    treslag: 'impregnert', farge: 'klar', understell: 'sort',
  },
  presets: [
    { id: 'fem', navn: 'Fem plasser', beskrivelse: 'Spiler mellom sorte gavler. Puter ordner du selv.', config: { modell: 'fem', sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'sidebord', navn: 'Med sidebord', beskrivelse: 'Fem plasser med fast bord i enden.', config: { modell: 'fem', sete: 'spiler', endeLang: 'bord', endeKort: 'arm', farge: 'klar', understell: 'sort' } },
    { id: 'fire', navn: 'Fire plasser', beskrivelse: 'For mindre terrasser, i én grå tone.', config: { modell: 'fire', sete: 'planker', farge: 'morkegra', understell: 'morkegra' } },
  ],
  former: {
    key: 'modell',
    label: 'Modell',
    choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note} Puter ordner du selv.`, ikon: `hm-hjorne-${id}` })),
  },
  dimensjoner: [
    { key: 'hoyde', label: 'Setehøyde uten pute', min: 26, max: 36, step: 1, axis: 'y', handle: false, markers: [28, 30, 33] },
    { key: 'rygghoyde', label: 'Rygghøyde over setet', min: 38, max: 48, step: 1, axis: 'y', handle: false, markers: [41, 46] },
  ],
  alternativer: [
    { key: 'side', label: 'Hjørnet sett forfra', choices: [{ id: 'hoyre', label: 'Til høyre' }, { id: 'venstre', label: 'Til venstre' }] },
    { key: 'endeLang', label: 'Enden på den lange siden', choices: ENDEVALG },
    { key: 'endeKort', label: 'Enden på den korte siden', choices: ENDEVALG },
    { key: 'sete', label: 'Sete og rygg', choices: FLATEVALG },
  ],
  hotspots: (c) => sofaPrikker([{ felt: 'endeLang', navn: 'på den lange siden', verdi: endeAv(c.endeLang) }, { felt: 'endeKort', navn: 'på den korte siden', verdi: endeAv(c.endeKort) }], c.bakside !== false),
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
