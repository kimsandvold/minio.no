import * as THREE from 'three'
import type { Bom, BuildOptions, KapplisteDel, ProductTemplate } from '../types'
import type { HefteInfo, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { stegTilTekst } from './smaa-felles'
import { LAGER, PPE, type Del } from './hagebenk'
import { B, FUNDAMENT_RAAD, HULL, LUFT, NED, P148, P48, P98, S, T, X, Z, beregnSerie, byggSerie, iXY, iZY, kapplisteSerie, kontekst, overflate, prikk, sentrer, veggDeler, veggFlate, veggPoster, type Post, type VeggGeo } from './hageserie'

/**
 * Utedusj i samme serie: dusjvegg med nedstøpte stolper (samme vegg som
 * leveggen), en tregulvrist på pukk og en smal hylle. Åpen, med én sidevegg
 * eller skjermet på tre sider. Selve dusjen er bare vist, og følger ikke med.
 */
export interface UtedusjConfig {
  modell: string // 'apen' | 'vinkel' | 'skjermet'
  bredde: number
  hoyde: number
  side: string // 'v' | 'h'
  sete: string
  hylle: boolean
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; nivaa: number; nivaaNavn: string; pris: number; note: string }> = {
  apen: { navn: 'Åpen utedusj', kort: 'Åpen', nivaa: 2, nivaaNavn: 'Litt øvet', pris: 149, note: 'Dusjvegg og gulv. Bare rette kapp.' },
  vinkel: { navn: 'Utedusj med sidevegg', kort: 'Med sidevegg', nivaa: 3, nivaaNavn: 'Øvet', pris: 199, note: 'Skjermet fra to sider.' },
  skjermet: { navn: 'Skjermet utedusj', kort: 'Skjermet', nivaa: 3, nivaaNavn: 'Øvet', pris: 249, note: 'Vegg på tre sider.' },
}
const modellAv = (c: UtedusjConfig) => MODELLER[c.modell] ?? MODELLER.apen

/** Dybden på gulvet justeres så bordene går opp. */
const DYBDE = 100
const HYLLE = 110

interface Geo extends VeggGeo { gb: number; gd: number; bord: number; underlag: number; xm: number }

function geo(c: UtedusjConfig): Geo {
  const { t, b, fuge, profil, ental, maksCc } = { ...veggFlate(c.sete) }
  const L = c.bredde
  const harV = c.modell === 'skjermet' || (c.modell === 'vinkel' && c.side !== 'h')
  const harH = c.modell === 'skjermet' || (c.modell === 'vinkel' && c.side === 'h')
  const bord = Math.round((DYBDE - 2 * T - fuge) / (b + fuge))
  const gd = 2 * T + bord * b + (bord + 1) * fuge
  const z0 = 0.5
  const V = Math.round(z0 + gd)
  const g = veggDeler({ L, H: c.hoyde, sete: c.sete, fuge: 0.8, v: harV ? V : 0, h: harH ? V : 0 })
  const deler = [...g.deler]
  // Gulvet går klar av stolpene i sideveggene.
  const x0 = -L / 2 + (harV ? S + 0.5 : 0)
  const x1 = L / 2 - (harH ? S + 0.5 : 0)
  for (const [e, x, s] of [['v', x0, -1], ['h', x1 - T, 1]] as const) deler.push({ navn: 'Sideplank', part: 'ramme', pid: `gulvside-${e}`, profil: P98, lengde: gd, ...iZY(z0, z0 + gd, 0, B, x, T), akse: Z, ut: [s, 0, 0] })
  for (const [e, z, s] of [['f', z0 + gd - T, 1], ['b', z0, -1]] as const) deler.push({ navn: 'Kantplank', part: 'ramme', pid: `gulvkant-${e}`, profil: P98, lengde: x1 - x0 - 2 * T, ...iXY(x0 + T, x1 - T, 0, B, z, T), akse: X, ut: [0, 0, s] })
  const xi0 = x0 + T
  const xi1 = x1 - T
  const nU = Math.max(1, Math.ceil((xi1 - xi0 - T) / Math.min(50, maksCc)))
  for (let i = 0; i <= nU; i++) deler.push({ navn: 'Underlagslekt', part: 'ramme', pid: `underlag-${i}`, profil: P48, lengde: gd - 2 * T, ...iZY(z0 + T, z0 + gd - T, B - t - T, B - t, xi0 + ((xi1 - xi0 - T) * i) / nU, T), akse: Z, ut: [0, -0.5, 0] })
  for (let i = 0; i < bord; i++) deler.push({ navn: `Gulv${ental.toLowerCase()}`, part: 'gulv', pid: `gulv-${i}`, profil, lengde: xi1 - xi0 - 0.6, ...iXY(xi0 + 0.3, xi1 - 0.3, B - t, B, z0 + T + fuge + i * (b + fuge), b), akse: X, ut: [0, 1, 0] })
  if (c.hylle !== false) deler.push({ navn: 'Hylle', part: 'arm', pid: 'hylle-0', profil: P148, lengde: L - 2 * S - 0.4, ...iXY(-L / 2 + S + 0.2, L / 2 - S - 0.2, HYLLE, HYLLE + T, -S, 14.8), akse: X, ut: [0, 0, 1] })
  return { ...g, deler, gb: x1 - x0, gd, bord, underlag: nU + 1, xm: (x0 + x1) / 2 }
}

function skruer(c: UtedusjConfig) {
  const g = geo(c)
  return { vegg: g.kryss * 2, topp: g.toppFester * 2, ramme: 4 * 3, underlag: g.underlag * 4, gulv: g.bord * g.underlag * 2, hylle: c.hylle !== false ? 6 : 0, lengde: veggFlate(c.sete).t < 3 ? 70 : 80 }
}

function beregn(c: UtedusjConfig): Bom {
  const g = geo(c)
  const s = skruer(c)
  const m2 = ((g.gb + 20) * (g.gd + 20)) / 10000
  const poster: Post[] = [
    ...veggPoster(g, c.sete, s.gulv + s.hylle, s.ramme + s.underlag),
    { navn: 'Fiberduk', antall: Math.ceil(m2 * 1.2), enhet: 'm²', kategori: 'fundament', kommentar: 'Under pukken, så den ikke blander seg med jorda', kr: 15 },
    { navn: 'Pukk 16–32 mm under gulvet', antall: Math.ceil(m2 * 0.3 * 10) / 10, enhet: 'm³', kategori: 'fundament', kommentar: '30 cm dypt. Tar unna vannet', kr: 590 },
    { navn: 'Belegningsstein, 5 cm tykk', antall: 4, kategori: 'fundament', kommentar: 'Under hjørnene på gulvet, i flukt med pukken', kr: 15 },
    { navn: 'Dusj til utendørs bruk – ordner du selv', antall: 1, kategori: 'utstyr', kommentar: 'Følger ikke med. Er ikke med i materialkostnaden', kr: 0 },
    overflate(c, c.modell === 'skjermet' ? 2 : 1),
  ]
  return beregnSerie({ deler: g.deler, c, poster, navn: modellAv(c).navn, timer: Math.round(6 + g.stolper * 1.6 + g.kryss * 0.04), hoyde: c.hoyde, ekstra: 'dusj følger ikke med' })
}

function montering(c: UtedusjConfig): MonteringSteg[] {
  const g = geo(c)
  const s = skruer(c)
  const sider = c.modell !== 'apen'
  const k5 = `Skrue 5 × ${s.lengde}`
  const mm = Math.round(g.fuge * 10)
  const fl = veggFlate(c.sete)
  return [
    { tittel: 'Kapp delene', tekst: `${sider ? 'Alle kapp er rette, bortsett fra gjæringen på 45° i topplankene.' : 'Alle kapp er rette.'} Vent med toppen av stolpene til de er støpt. Følg kappeplanen, og bruk stoppkloss på bordene.`, verktoy: ['Kappsag eller sirkelsag med føring', 'Vinkelhake', 'Tommestokk', 'Blyant'], tidTimer: 1, advarsel: PPE },
    { tittel: 'Behandle delene', tekst: 'Smør kappflatene med endevedsforsegling eller olje. Beis eller olje alle sider av bordene nå. Treet blir ofte vått, så dette steget er verdt tiden.', verktoy: ['Slipekloss', 'Pensel'], tidTimer: 1 },
    {
      tittel: 'Grav og legg pukk',
      tekst: `Grav ${HULL} cm dype hull til stolpene, minst 40 cm brede, og legg 10 cm pukk i bunnen. Det er ${Math.round(g.cc * 10)} mm mellom midten av stolpene i dusjveggen. Grav også ut 30 cm der gulvet skal ligge. Legg fiberduk og fyll med pukk. Legg vannrøret nå, hvis det skal ligge i bakken.`,
      trinn: 'fundament', verktoy: ['Spade', 'Tommestokk', 'Vater'], tidTimer: 2 + g.stolper * 0.6, advarsel: 'Få påvist kabler og rør før du graver.',
    },
    {
      tittel: 'Støp stolpene',
      tekst: `Sett støperørene 5 cm over bakken. Sett stolpene midt i, ${NED} cm under bakken, med fabrikkenden ned. Stiv av i lodd og fyll betong. Gi toppen fall utover. Vent minst en uke, og kapp så alle stolpene ${Math.round((c.hoyde - T) * 10)} mm over bakken.`,
      deler: ['stolpe-*'], trinn: 'reisverk', verktoy: ['Vater', 'Tvinger', 'Bøtte og blander', 'Sag'], tidTimer: g.stolper * 0.5, advarsel: 'Bruk hansker og briller. Fersk betong etser.',
    },
    {
      tittel: sider ? 'Kle veggene' : 'Kle veggen',
      tekst: `Bordene skrus på utsiden av stolpene, to skruer i hver. Start nederst, ${LUFT * 10} mm over bakken, med ${mm} mm klosser imellom.${sider ? ' Ta dusjveggen først. Bordene på siden dekker endene.' : ''} Øverste bord skal være i flukt med toppen av stolpene.`,
      deler: ['vegg-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø4 mm', 'Vater', `Avstandsklosser ${mm} mm`], festemidler: [{ navn: k5, antall: s.vegg }], tidTimer: Math.max(1, Math.round(g.kryss * 0.04)),
    },
    {
      tittel: sider ? 'Legg topplankene' : 'Legg topplanken',
      tekst: `Topplanken ligger flatt oppå stolpene og bordene. Bor Ø15 mm, 10 mm dypt, og skru to skruer ned i hver stolpe. Lim treplugger i hullene og puss dem i flukt.${sider ? ' Prøv gjæringen i hjørnet før du skrur.' : ''}`,
      deler: ['topplanke-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.topp }, { navn: 'Treplugg Ø15', antall: s.topp }], tidTimer: 0.8,
    },
    {
      tittel: 'Bygg rammen til gulvet',
      tekst: `Skru sideplankene på endene av kantplankene, tre skruer i hvert hjørne. Sett underlagslektene mellom kantplankene, ${Math.round(fl.t * 10)} mm under toppen, med to skruer i hver ende. Mål diagonalene. Er de like, er rammen i vinkel.`,
      deler: ['gulvside-*', 'gulvkant-*', 'underlag-*'], trinn: 'bjelkelag', verktoy: ['Drill', 'Bor Ø4 mm', 'Tvinger', 'Vinkelhake'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.ramme + s.underlag }], tidTimer: 1,
    },
    {
      tittel: 'Legg gulvbordene',
      tekst: `Legg bordene ned i rammen med ${Math.round(fl.fuge * 10)} mm mellomrom, i flukt med toppen. Skru to skruer i hver lekt, og senk hodene litt. Legg rammen på pukken, med belegningsstein under hjørnene. Gi gulvet litt fall bort fra veggen.`,
      deler: ['gulv-*'], trinn: 'bjelkelag', verktoy: ['Drill', 'Bor Ø4 mm', `Avstandsklosser ${Math.round(fl.fuge * 10)} mm`, 'Vater'], festemidler: [{ navn: k5, antall: s.gulv }], tidTimer: 1, advarsel: 'Skruehodene må ligge under overflaten. Her går folk barbeint.',
    },
    ...(s.hylle ? [{
      tittel: 'Fest hyllen', tekst: `Sett hyllen mellom stolpene, ${HYLLE * 10} mm over bakken, tett mot bordene. Skru seks skruer gjennom veggbordene bakfra og inn i hyllen. Fas forkanten litt, så vannet renner av.`,
      deler: ['hylle-*'], trinn: 'kledning' as const, verktoy: ['Drill', 'Bor Ø4 mm', 'Vater'], festemidler: [{ navn: k5, antall: s.hylle }], tidTimer: 0.4,
    }] : []),
    { tittel: 'Ferdig', tekst: 'Fest dusjen til topplanken og veggen etter anvisningen som følger med. Fast tilkobling til vannledningen i huset gjøres av rørlegger. En hageslange kan du koble til selv. Steng og tøm anlegget før frosten.', ferdig: true, tidTimer: 0.5 },
  ]
}

const hefte = (c: UtedusjConfig): HefteInfo => {
  const m = modellAv(c)
  return {
    nivaa: m.nivaa, nivaaNavn: m.nivaaNavn, undertittel: m.navn, pakkeEtikett: 'Modell', pakke: m.kort,
    ingress: 'Dusjvegg med nedstøpte stolper og gulv på pukk. Dusjen følger ikke med – den velger du selv.',
    tips: [
      { ok: true, tittel: 'Tenk på hvor vannet skal', tekst: 'Vannet må kunne renne ned i bakken. Velg et sted med god drenering, minst 2 m fra husveggen.' },
      { ok: true, tittel: 'Velg dusj først', tekst: 'Mål hvor rør og feste skal sitte før du setter opp hyllen.' },
      { ok: true, tittel: 'Kjøp stolper i klasse A', tekst: 'Bare NTR A er laget for å stå i bakken. Se etter merket i enden av stolpen.' },
      { ok: true, tittel: 'Bruk rustfrie skruer', tekst: 'Alt her blir vått. Rustfritt gir ingen mørke striper på bordene.' },
      { ok: true, tittel: 'Mye vind?', tekst: 'Stolpene er beregnet for vanlige forhold (vindkast rundt 35 m/s). Spør en fagperson ved værhard kyst eller på fjellet.' },
      { ok: false, tittel: 'Ikke bruk såpe ved vann', tekst: 'Såpevann skal ikke renne ut i bekk eller innsjø. Hold deg til rent vann der.' },
      { ok: false, tittel: 'Ikke la vannet stå i røret', tekst: 'Tøm rør og slange før frosten, ellers sprekker de.' },
    ],
    stell: ['Skrubb gulvet med grønnsåpe hver vår, så det ikke blir glatt.', 'Etterstram skruene etter noen uker, og deretter hver vår.', 'Olje eller beis på nytt når vannet ikke lenger perler.', 'Løft gulvet av og til, og rensk bort løv.', 'Steng og tøm vannet før vinteren.'],
  }
}

const synlig = (d: Del) => d.part === 'vegg' || d.part === 'arm' || d.part === 'gulv'

function buildMesh(c: UtedusjConfig, opts?: BuildOptions): THREE.Group {
  const g = geo(c)
  const gruppe = byggSerie(g.deler, c, opts, synlig)
  if (!opts?.tegning) {
    const krom = new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.35, metalness: 0.7 })
    const sylinder = (r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const m = kontekst(new THREE.Mesh(new THREE.CylinderGeometry(r / 100, r / 100, h / 100, 24), krom))
      m.position.set(x / 100, y / 100, z / 100)
      m.rotation.set(rx, 0, rz)
      gruppe.add(m)
    }
    const topp = 212
    const y0 = 128
    sylinder(1.1, topp - y0, 0, (topp + y0) / 2, 3)
    sylinder(1.1, 40, 0, topp, 22, Math.PI / 2)
    sylinder(1.1, 5, 0, topp - 2, 41)
    sylinder(12.5, 1.2, 0, topp - 5, 41)
    sylinder(2.4, 24, 0, y0, 3, 0, Math.PI / 2)
    for (const y of [y0, c.hoyde - 20]) sylinder(1.4, S + 3, 0, y, (3 - S) / 2, Math.PI / 2)
  }
  gruppe.add(prikk('hylle', c.bredde / 4, HYLLE + 6, 0))
  return sentrer(gruppe)
}

export const utedusj: ProductTemplate<UtedusjConfig> & { monteringPlan: (c: UtedusjConfig) => MonteringSteg[]; hefte: (c: UtedusjConfig) => HefteInfo; lagerlengder: () => number[] } = {
  id: 'utedusj',
  navn: 'Utedusj',
  ikon: 'faDroplet',
  beskrivelse: 'Tegn utedusj i 3D – åpen, med sidevegg eller skjermet på tre sider. Tregulv på pukk og hylle til såpen. Dusjen velger du selv.',
  seoBeskrivelse: 'Tegn utedusj i 3D – åpen eller skjermet, med tregulv og hylle. Fin ved badstue, stamp og hytte. Monteringshefte med kappliste fra 149 kr.',
  bilde: '/images/products/utedusj-3d.webp',
  tilgjengelig: true,
  fraPris: 149,
  seoNokkelord: 'utedusj tegning, bygge utedusj, utedusj hytte, dusjvegg ute, utedusj ved badstue, utedusj skjermvegg, byggeplan utedusj',
  seoProdukt: {
    navn: 'Monteringshefte for utedusj (PDF)',
    beskrivelse: 'Monteringshefte for utedusjen du har tegnet: materialliste, kappliste, målsatte tegninger, nedstøping av stolper, gulv på pukk og illustrerte monteringssteg. Selve dusjen følger ikke med.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.kort, pris: m.pris })),
  },
  merknad: () => 'Selve dusjen følger ikke med',
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: { modell: 'vinkel', bredde: 120, hoyde: 180, side: 'v', sete: 'spiler', hylle: true, treslag: 'impregnert', farge: 'klar', understell: 'sort' },
  presets: [
    { id: 'apen', navn: 'Åpen', beskrivelse: 'Enkel dusjvegg ved stampen.', config: { modell: 'apen', bredde: 110, farge: 'klar', understell: 'sort' } },
    { id: 'vinkel', navn: 'Med sidevegg', beskrivelse: 'Skjermet fra to sider.', config: { modell: 'vinkel', bredde: 120, farge: 'klar', understell: 'sort' } },
    { id: 'skjermet', navn: 'Skjermet', beskrivelse: 'Vegg på tre sider.', config: { modell: 'skjermet', bredde: 130, farge: 'klar', understell: 'sort' } },
  ],
  former: { key: 'modell', label: 'Modell', choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `ud-${id}` })) },
  dimensjoner: [
    { key: 'bredde', label: 'Bredde', min: 100, max: 138, step: 2, axis: 'x', markers: [100, 120, 130] },
    { key: 'hoyde', label: 'Vegghøyde', min: 160, max: 180, step: 5, axis: 'y', markers: [170, 180] },
  ],
  alternativer: [
    { key: 'side', label: 'Sidevegg', visibleWhen: (c) => c.modell === 'vinkel', choices: [{ id: 'v', label: 'Venstre' }, { id: 'h', label: 'Høyre' }] },
    { key: 'sete', label: 'Kledning og gulv', choices: [{ id: 'spiler', label: 'Spiler', note: '36 × 73 mm – lettest uttrykk.' }, { id: 'terrasse', label: 'Terrassebord', note: '28 × 120 mm – færre deler.' }] },
  ],
  hotspots: (c) => [{ id: 'hylle', tittel: 'Hylle', tekst: 'Smal hylle i 48 × 148 mm mellom stolpene, til såpe og sjampo.', aktiv: c.hylle !== false, paa: { hylle: true }, av: { hylle: false } }],
  valg: [{ key: 'hylle', label: 'Hylle', note: 'Mellom stolpene, 110 cm over bakken.' }],
  materialer: [
    { key: 'treslag', label: 'Treslag (bord)', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Vegger og gulv', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Stolper og ramme', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [{ key: 'vegg', label: 'Vegger' }, { key: 'arm', label: 'Topplanke og hylle' }, { key: 'gulv', label: 'Gulv' }, { key: 'stolpe', label: 'Stolper' }, { key: 'ramme', label: 'Gulvramme' }],
  beregn,
  kappliste: (c) => kapplisteSerie(geo(c).deler, c.treslag) as KapplisteDel[],
  monteringPlan: montering,
  hefte,
  planPris: (c) => modellAv(c).pris,
  lagerlengder: () => LAGER,
  montering: (c) => stegTilTekst(montering(c)),
  raad: () => [
    'Vannet skal kunne synke ned i bakken. Hør med kommunen hvis du er på hytte uten utslippstillatelse, også når du bare bruker rent vann.',
    'Fast tilkobling til vannledningen i huset gjøres av rørlegger. En hageslange kan du koble til selv.',
    ...FUNDAMENT_RAAD,
  ],
  buildMesh,
  bounds: (c) => { const s = new THREE.Box3().setFromObject(buildMesh(c)).getSize(new THREE.Vector3()); return { x: s.x, y: s.y, z: s.z } },
}
