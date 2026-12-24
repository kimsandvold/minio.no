import * as THREE from 'three'
import type { Bom, BuildOptions, KapplisteDel, ProductTemplate } from '../types'
import type { HefteInfo, MonteringSteg } from '../plan-typer'
import { fargeValg, treslagValg } from '../materials'
import { stegTilTekst } from './smaa-felles'
import { LAGER, PPE, type Del } from './hagebenk'
import { FUNDAMENT_RAAD, HULL, LUFT, NED, P48, T, X, Y, Z, beregnSerie, byggSerie, iXY, iZY, kapplisteSerie, overflate, sentrer, veggDeler, veggFlate, veggPoster, type Post, type VeggGeo } from './hageserie'

/**
 * Levegg i samme serie som hagemøblene: mørke stolper i 98 × 98, liggende bord
 * på baksiden og en topplanke som dekker det hele. Rett, i vinkel eller med
 * blomsterkasse foran. Høyden stopper på 180 cm, som er grensen for hva som
 * normalt kan settes opp uten søknad (SAK10 § 4-1).
 */
export interface LeveggConfig {
  modell: string // 'rett' | 'vinkel' | 'kasse'
  lengde: number
  hoyde: number
  vinge: number
  side: string // 'v' | 'h'
  sete: string // 'spiler' | 'terrasse'
  tetthet: string // 'luftig' | 'tett'
  treslag: string
  farge: string
  understell: string
  [key: string]: number | string | boolean
}

const MODELLER: Record<string, { navn: string; kort: string; nivaa: number; nivaaNavn: string; pris: number; note: string }> = {
  rett: { navn: 'Rett levegg', kort: 'Rett', nivaa: 2, nivaaNavn: 'Litt øvet', pris: 149, note: 'Bare rette kapp.' },
  vinkel: { navn: 'Levegg i vinkel', kort: 'Vinkel', nivaa: 3, nivaaNavn: 'Øvet', pris: 199, note: 'Lun krok med le fra to sider.' },
  kasse: { navn: 'Levegg med blomsterkasse', kort: 'Med blomsterkasse', nivaa: 3, nivaaNavn: 'Øvet', pris: 249, note: 'Kasse i samme bord foran veggen.' },
}
const modellAv = (c: LeveggConfig) => MODELLER[c.modell] ?? MODELLER.rett

/** Blomsterkassen: ytre dybde og antall rader bord. */
const KD = 40
const radK = (sete: string) => (sete === 'terrasse' ? 3 : 5)

interface Kasse { deler: Del[]; rader: number; bunn: number; stasjoner: number; topp: number }
interface Geo extends VeggGeo { kasse?: Kasse }

function kasseDeler(c: LeveggConfig): Kasse {
  const { t, b, profil, ental } = veggFlate(c.sete)
  const e = ental.toLowerCase()
  const L = c.lengde
  const n = radK(c.sete)
  const f = 0.8
  const topp = LUFT + n * b + (n - 1) * f
  const deler: Del[] = []
  const Li = L - 2 * t
  const z0 = 0.2 // går klar av stolpene
  const z1 = KD
  for (let i = 0; i < n; i++) {
    const y = LUFT + i * (b + f)
    for (const [s, z, r] of [['f', z1 - t, 1], ['b', z0, -1]] as const) deler.push({ navn: `Kasse${e}`, part: 'kasse', pid: `kasse-${s}-${i}`, profil, lengde: L, ...iXY(-L / 2, L / 2, y, y + b, z, t), akse: X, ut: [0, 0, r] })
    for (const [s, x, r] of [['v', -L / 2, -1], ['h', L / 2 - t, 1]] as const) deler.push({ navn: `Ende${e}`, part: 'kasse', pid: `kasseende-${s}-${i}`, profil, lengde: z1 - z0 - 2 * t, ...iZY(z0 + t, z1 - t, y, y + b, x, t), akse: Z, ut: [r, 0, 0] })
  }
  const yB = LUFT + T + t
  const st = Math.max(1, Math.ceil((Li - T) / 80))
  for (const [s, z] of [['f', z1 - t - T], ['b', z0 + t]] as const) {
    deler.push({ navn: 'Bunnlekt', part: 'ramme', pid: `bunnlekt-${s}`, profil: P48, lengde: Li, ...iXY(-Li / 2, Li / 2, LUFT, LUFT + T, z, T), akse: X, ut: [0, -0.4, s === 'f' ? 1 : -1] })
    for (let i = 0; i <= st; i++) deler.push({ navn: 'Hjørnelekt', part: 'ramme', pid: `kasselekt-${s}-${i}`, profil: P48, lengde: topp - 1 - yB, ...iZY(z, z + T, yB, topp - 1, -Li / 2 + ((Li - T) * i) / st, T), akse: Y, ut: [0, 0, s === 'f' ? 1 : -1] })
  }
  // Tverrlekter holder langsidene sammen når kassen fylles.
  for (let i = 1; i < st; i++) deler.push({ navn: 'Tverrlekt', part: 'ramme', pid: `tverrlekt-${i}`, profil: P48, lengde: z1 - z0 - 2 * t - 2 * T, ...iZY(z0 + t + T, z1 - t - T, topp - 14, topp - 14 + T, -Li / 2 + ((Li - T) * i) / st, T), akse: Z, ut: [0, 1, 0] })
  const bunn = Math.floor((Li + 1) / (b + 1))
  const fb = (Li - bunn * b) / (bunn - 1)
  for (let i = 0; i < bunn; i++) deler.push({ navn: `Bunn${e}`, part: 'bunn', pid: `kassebunn-${i}`, profil, lengde: z1 - z0 - 2 * t, ...iZY(z0 + t, z1 - t, LUFT + T, yB, -Li / 2 + i * (b + fb), b), akse: Z, ut: [0, -0.6, 0] })
  return { deler, rader: n, bunn, stasjoner: st + 1, topp }
}

function geo(c: LeveggConfig): Geo {
  const vinge = c.modell === 'vinkel' ? c.vinge : 0
  const g = veggDeler({ L: c.lengde, H: c.hoyde, sete: c.sete, fuge: c.tetthet === 'tett' ? 0.8 : 2.2, v: c.side === 'h' ? 0 : vinge, h: c.side === 'h' ? vinge : 0 })
  if (c.modell !== 'kasse') return g
  const kasse = kasseDeler(c)
  return { ...g, deler: [...g.deler, ...kasse.deler], kasse }
}

function skruer(c: LeveggConfig) {
  const g = geo(c)
  const k = g.kasse
  return {
    vegg: g.kryss * 2, topp: g.toppFester * 2,
    kasse: k ? 2 * k.rader * k.stasjoner * 2 + 2 * k.rader * 4 : 0,
    bunn: k ? k.bunn * 4 : 0,
    tverr: k ? (k.stasjoner - 2) * 2 : 0,
    feste: k ? g.stolper * 2 : 0,
    lengde: veggFlate(c.sete).t < 3 ? 70 : 80,
  }
}

const timer = (c: LeveggConfig) => { const g = geo(c); return Math.round(3 + g.stolper * 1.4 + g.kryss * 0.05 + (g.kasse ? 4 : 0)) }
const jord = (c: LeveggConfig) => Math.round(((c.lengde - 8) * (KD - 8) * (geo(c).kasse?.topp ?? 0) * 0.68) / 1000 / 10) * 10

function beregn(c: LeveggConfig): Bom {
  const g = geo(c)
  const s = skruer(c)
  const poster: Post[] = veggPoster(g, c.sete, s.kasse + s.bunn, s.tverr + s.feste)
  if (g.kasse) poster.push(
    { navn: 'Plantekasseduk eller grunnmursplast', antall: Math.ceil((c.lengde / 100) * 1.3 + 0.5), enhet: 'm²', kategori: 'kledning', kommentar: 'Kler innsiden, så jorda ikke ligger mot treet', kr: 45 },
    { navn: 'Belegningsstein, 5 cm tykk', antall: 2 * Math.ceil(c.lengde / 60 + 1), kategori: 'fundament', kommentar: 'Under bunnlektene, ca. 60 cm mellom', kr: 15 },
    { navn: 'Plantejord', antall: jord(c), enhet: 'liter', kategori: 'utstyr', kommentar: 'Fylles til et par cm under kanten', kr: 1.2 },
  )
  poster.push(overflate(c, Math.max(1, Math.round((c.lengde + (c.modell === 'vinkel' ? c.vinge : 0)) * c.hoyde / 40000))))
  return beregnSerie({ deler: g.deler, c, poster, navn: modellAv(c).navn, timer: timer(c), hoyde: c.hoyde, ekstra: `${g.stolper} stolper` })
}

function montering(c: LeveggConfig): MonteringSteg[] {
  const g = geo(c)
  const s = skruer(c)
  const mm = Math.round(g.fuge * 10)
  const vinkel = c.modell === 'vinkel'
  const fl = veggFlate(c.sete)
  const steg: MonteringSteg[] = [
    { tittel: 'Kapp delene', tekst: `${vinkel ? 'Alle kapp er rette, bortsett fra gjæringen på 45° i topplankene.' : 'Alle kapp er rette.'} Vent med å kappe stolpene til de er støpt, så får du toppen helt i vater. Følg kappeplanen, og bruk stoppkloss på bordene.`, verktoy: ['Kappsag eller sirkelsag med føring', 'Vinkelhake', 'Tommestokk', 'Blyant'], tidTimer: 1, advarsel: PPE },
    { tittel: 'Behandle delene', tekst: 'Smør kappflatene med endevedsforsegling eller olje. Det er lettest å beise bordene nå, før de skrus fast.', verktoy: ['Slipekloss', 'Pensel'], tidTimer: 1 },
    {
      tittel: 'Sett ut og grav hullene',
      tekst: `Spenn en snor der veggen skal stå. Det er ${Math.round(g.cc * 10)} mm fra midten av en stolpe til midten av den neste. Grav hull på minst 40 cm bredde og ${HULL} cm dybde. Legg 10 cm pukk i bunnen. Sett støperøret loddrett, 5 cm over bakken, og stamp massen godt rundt.${vinkel ? ' Kontroller vinkelen med 3–4–5-metoden: 60 cm den ene veien, 80 cm den andre og 100 cm på skrå.' : ''}`,
      trinn: 'fundament', verktoy: ['Spade', 'Tommestokk', 'Vater'], tidTimer: g.stolper * 0.8, advarsel: 'Få påvist kabler og rør før du graver.',
    },
    {
      tittel: 'Støp stolpene',
      tekst: `Sett stolpen midt i røret, ned på pukken, med den ukappede fabrikkenden ned. Den skal stå ${NED} cm under bakken. Stiv den av i lodd med to skråbord. Fyll betong i røret og gi toppen fall utover, så vannet renner av. Vent minst en uke før du setter på bord. Sikt så i vater fra den laveste stolpen, og kapp alle ${Math.round((c.hoyde - T) * 10)} mm over bakken.`,
      deler: ['stolpe-*'], trinn: 'reisverk', verktoy: ['Vater', 'Tvinger', 'Bøtte og blander', 'Sag'], tidTimer: g.stolper * 0.5, advarsel: 'Bruk hansker og briller. Fersk betong etser.',
    },
    {
      tittel: vinkel ? 'Kle veggene' : 'Kle veggen',
      tekst: `Bordene skrus på baksiden av stolpene. Start nederst, ${LUFT * 10} mm over bakken, og bruk klosser på ${mm} mm mellom bordene. Skru to skruer i hver stolpe. Forbor Ø4 mm.${vinkel ? ' Ta den lange veggen først, i flukt med hjørnestolpen. Bordene på sideveggen dekker endene.' : ''} Kontroller med vater hver tredje rad. Øverste bord skal være i flukt med toppen av stolpene.`,
      deler: ['vegg-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø4 mm', 'Vater', `Avstandsklosser ${mm} mm`], festemidler: [{ navn: `Skrue 5 × ${s.lengde}`, antall: s.vegg }], tidTimer: Math.max(1, Math.round(g.kryss * 0.04)),
    },
    {
      tittel: vinkel ? 'Legg topplankene' : 'Legg topplanken',
      tekst: `Topplanken ligger flatt oppå stolpene og bordene, med ${Math.round(g.overheng * 10)} mm overheng foran og bak. Bor Ø15 mm, 10 mm dypt, og forbor videre med Ø4 mm. Skru to skruer ned i hver stolpe. Lim treplugger i hullene og puss dem i flukt.${vinkel ? ' Prøv gjæringen i hjørnet før du skrur. Begge plankene festes i hjørnestolpen.' : ''}`,
      deler: ['topplanke-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø15 mm', 'Bor Ø4 mm'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.topp }, { navn: 'Treplugg Ø15', antall: s.topp }], tidTimer: 0.8,
    },
  ]
  if (g.kasse) steg.push(
    {
      tittel: 'Bygg bunnen i kassen',
      tekst: 'Legg de to bunnlektene parallelt, og skru bunnbordene på tvers med to skruer i hver ende. Bordene skal være i flukt med utsiden av lektene. Fugene slipper ut vannet.',
      deler: ['bunnlekt-*', 'kassebunn-*'], trinn: 'bjelkelag', verktoy: ['Drill', 'Bor Ø4 mm', 'Vinkelhake'], festemidler: [{ navn: `Skrue 5 × ${s.lengde}`, antall: s.bunn }], tidTimer: 1,
    },
    {
      tittel: 'Kle kassen',
      tekst: `Skru langsidene til lektene fra utsiden, to skruer i hvert kryss, med 8 mm mellom bordene. Nederste rad festes i bunnlekten. Sett endebordene mellom langsidene. ${s.tverr ? 'Skru tverrlektene mellom lektene, en skrue i hver ende. De holder sidene rette når kassen fylles.' : ''}`,
      deler: ['kasselekt-*', 'kasse-*', 'kasseende-*', 'tverrlekt-*'], trinn: 'kledning', verktoy: ['Drill', 'Bor Ø4 mm', 'Avstandsklosser 8 mm', 'Tvinger'], festemidler: [{ navn: `Skrue 5 × ${s.lengde}`, antall: s.kasse }, ...(s.tverr ? [{ navn: 'Skrue 6 × 140', antall: s.tverr }] : [])], tidTimer: 1.5,
    },
    {
      tittel: 'Sett kassen på plass',
      tekst: `Sett kassen på belegningsstein, ${LUFT * 10} mm over bakken, inntil stolpene. Skru to skruer gjennom baksiden av kassen og inn i hver stolpe. Kle innsiden med duk, stift den øverst og stikk noen hull i bunnen. Fyll jord.`,
      verktoy: ['Drill', 'Vater', 'Stiftepistol', 'Kniv'], festemidler: [{ navn: 'Skrue 6 × 140', antall: s.feste }], tidTimer: 1, advarsel: 'Fyll kassen der den skal stå. Med jord er den for tung å flytte.',
    },
  )
  steg.push({ tittel: 'Ferdig', tekst: `Fyll igjen rundt rørene, og la bakken falle bort fra stolpene. Etterstram skruene etter noen uker.${fl.t < 3 ? '' : ' Beis eller olje på nytt når vannet ikke lenger perler.'}`, ferdig: true, tidTimer: 0.5 })
  return steg
}

const hefte = (c: LeveggConfig): HefteInfo => {
  const m = modellAv(c)
  return {
    nivaa: m.nivaa, nivaaNavn: m.nivaaNavn, undertittel: m.navn, pakkeEtikett: 'Modell', pakke: m.kort,
    ingress: 'Nedstøpte stolper, liggende bord og en topplanke som dekker det hele. Vanlige dimensjoner fra byggevarehuset.',
    tips: [
      { ok: true, tittel: 'Sjekk reglene først', tekst: 'Inntil 180 cm høyde og 10 m lengde er normalt søknadsfritt, minst 1 m fra nabogrensen. Reguleringsplanen kan si noe annet.' },
      { ok: true, tittel: 'Kjøp stolper i klasse A', tekst: 'Bare NTR A er laget for å stå i bakken. Se etter merket i enden av stolpen.' },
      { ok: true, tittel: 'La vinden slippe gjennom', tekst: 'Litt luft mellom bordene gir roligere le enn en helt tett vegg, og mindre last på stolpene.' },
      { ok: true, tittel: 'Bruk snor og vater', tekst: 'Står stolpene på linje og i lodd, går resten av seg selv.' },
      { ok: false, tittel: 'Ikke bytt til stolpesko', tekst: 'Vanlige stolpesko tar ikke kreftene når det blåser. Veggen er beregnet for nedstøpte stolper.' },
      { ok: false, tittel: 'Ikke bygg høyere', tekst: 'Stolpene og avstanden er beregnet for høyden du har valgt.' },
    ],
    stell: ['Etterstram skruene etter noen uker, og deretter hver vår.', 'Hold jord og løv unna de nederste bordene.', 'Olje eller beis på nytt når vannet ikke lenger perler på bordene.', 'Se over stolpene etter en vinter med mye tele.', 'Små tørkesprekker på langs i treet er normalt.'],
  }
}

const synlig = (d: Del) => d.part === 'vegg' || d.part === 'arm' || /^(kasse|kasseende)-/.test(d.pid)

function buildMesh(c: LeveggConfig, opts?: BuildOptions): THREE.Group {
  const g = geo(c)
  const gruppe = byggSerie(g.deler, c, opts, synlig)
  if (g.kasse && !opts?.tegning) {
    const jordM = new THREE.Mesh(new THREE.BoxGeometry((c.lengde - 8) / 100, 0.02, (KD - 8) / 100), new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 }))
    jordM.position.set(0, (g.kasse.topp - 4) / 100, (KD / 2) / 100)
    Object.assign(jordM.userData, { kontekst: true, tilbehor: true })
    gruppe.add(jordM)
    // Enkle planter, bare til illustrasjon.
    const blad = [0x5c7a4c, 0x6d8a58, 0x4d6a44].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))
    const n = Math.floor(c.lengde / 24)
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + i
      const h = 0.2 + 0.1 * Math.abs(Math.sin(i * 2.3 + k * 1.7))
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.014, h, 5), blad[(i + k) % 3])
      m.position.set(((i + 0.5) * (c.lengde - 14)) / n / 100 - (c.lengde - 14) / 200 + Math.cos(a) * 0.045, (g.kasse.topp - 4) / 100 + h / 2 - 0.01, KD / 200 + Math.sin(a) * 0.045)
      m.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35)
      m.castShadow = true
      Object.assign(m.userData, { kontekst: true, tilbehor: true })
      gruppe.add(m)
    }
  }
  return sentrer(gruppe)
}

export const levegg: ProductTemplate<LeveggConfig> & { monteringPlan: (c: LeveggConfig) => MonteringSteg[]; hefte: (c: LeveggConfig) => HefteInfo; lagerlengder: () => number[] } = {
  id: 'levegg',
  navn: 'Levegg',
  ikon: 'faBorderAll',
  beskrivelse: 'Tegn levegg i 3D – rett, i vinkel eller med blomsterkasse. Samme stil som hagemøblene, og inntil 180 cm høy så den normalt er søknadsfri.',
  seoBeskrivelse: 'Tegn levegg i 3D – rett, i vinkel eller med blomsterkasse. Materialliste, kappliste og monteringshefte i vanlige dimensjoner fra 149 kr.',
  bilde: '/images/products/levegg-3d.webp',
  tilgjengelig: true,
  fraPris: 149,
  seoNokkelord: 'levegg tegning, bygge levegg, levegg med blomsterkasse, skjermvegg terrasse, spilevegg ute, levegg stolper avstand, byggeplan levegg, levegg høyde',
  seoProdukt: {
    navn: 'Monteringshefte for levegg (PDF)',
    beskrivelse: 'Monteringshefte for leveggen du har tegnet: materialliste med lengder å kjøpe, kappliste, målsatte tegninger, nedstøping av stolper og illustrerte monteringssteg.',
    tilbud: Object.values(MODELLER).map((m) => ({ navn: m.kort, pris: m.pris })),
  },
  merknad: (c) => `${geo(c).stolper} stolper støpes ${NED} cm ned i bakken`,
  leveranser: ['ferdig', 'plan'],
  byggPaaForesporsel: true,
  defaultConfig: { modell: 'rett', lengde: 300, hoyde: 180, vinge: 150, side: 'v', sete: 'spiler', tetthet: 'luftig', treslag: 'impregnert', farge: 'klar', understell: 'sort' },
  presets: [
    { id: 'rett', navn: 'Rett', beskrivelse: 'Tre meter spilevegg.', config: { modell: 'rett', lengde: 300, hoyde: 180, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'vinkel', navn: 'Lun krok', beskrivelse: 'Vinkel rundt sofaen.', config: { modell: 'vinkel', lengde: 300, vinge: 150, hoyde: 160, sete: 'spiler', farge: 'klar', understell: 'sort' } },
    { id: 'kasse', navn: 'Med blomster', beskrivelse: 'Vegg og blomsterkasse i ett.', config: { modell: 'kasse', lengde: 240, hoyde: 160, sete: 'spiler', farge: 'klar', understell: 'sort' } },
  ],
  former: { key: 'modell', label: 'Modell', choices: Object.entries(MODELLER).map(([id, m]) => ({ id, label: m.kort, note: `${m.pris} kr – ${m.note}`, ikon: `lv-${id}` })) },
  dimensjoner: [
    { key: 'lengde', label: 'Lengde', min: 120, max: 480, step: 10, axis: 'x', markers: [180, 240, 300, 360, 480] },
    { key: 'hoyde', label: 'Høyde', min: 100, max: 180, step: 5, axis: 'y', markers: [120, 150, 180] },
    { key: 'vinge', label: 'Sidevegg', min: 60, max: 240, step: 10, axis: 'z', markers: [90, 150, 240], visibleWhen: (c) => c.modell === 'vinkel' },
  ],
  alternativer: [
    { key: 'side', label: 'Sidevegg', visibleWhen: (c) => c.modell === 'vinkel', choices: [{ id: 'v', label: 'Venstre' }, { id: 'h', label: 'Høyre' }] },
    { key: 'sete', label: 'Kledning', choices: [{ id: 'spiler', label: 'Spiler', note: '36 × 73 mm – lettest uttrykk.' }, { id: 'terrasse', label: 'Terrassebord', note: '28 × 120 mm – færre deler.' }] },
    { key: 'tetthet', label: 'Åpning mellom bordene', choices: [{ id: 'luftig', label: 'Luftig', note: 'Ca. 2 cm. Best når det blåser.' }, { id: 'tett', label: 'Tett', note: 'Ca. 1 cm. Mer skjermet.' }] },
  ],
  materialer: [
    { key: 'treslag', label: 'Treslag (bord)', choices: treslagValg(['impregnert', 'furu', 'lerk']) },
    { key: 'farge', label: 'Bord og topplanke', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
    { key: 'understell', label: 'Stolper', asSwatches: true, choices: fargeValg(['ubehandlet', 'klar', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn', 'hvit']) },
  ],
  parts: [{ key: 'vegg', label: 'Vegg' }, { key: 'arm', label: 'Topplanke' }, { key: 'stolpe', label: 'Stolper' }, { key: 'kasse', label: 'Blomsterkasse' }],
  beregn,
  kappliste: (c) => kapplisteSerie(geo(c).deler, c.treslag) as KapplisteDel[],
  monteringPlan: montering,
  hefte,
  planPris: (c) => modellAv(c).pris,
  lagerlengder: () => LAGER,
  montering: (c) => stegTilTekst(montering(c)),
  raad: () => [
    'Levegg inntil 180 cm høy og 10 m lang kan normalt settes opp uten søknad, minst 1 m fra nabogrensen. Er den under 5 m lang, kan den stå helt i grensen. Sjekk reguleringsplanen, og fri sikt mot vei.',
    'Stolpeavstanden er beregnet for vanlige forhold (vindkast rundt 35 m/s). Bygger du på værhard kyst eller på fjellet, bør du velge lavere vegg eller spørre en fagperson.',
    ...FUNDAMENT_RAAD,
    'Stolpene kappes i toppen etter støping. Er bakken ujevn, må du kjøpe dem i neste lengde.',
  ],
  buildMesh,
  bounds: (c) => { const s = new THREE.Box3().setFromObject(buildMesh(c)).getSize(new THREE.Vector3()); return { x: s.x, y: s.y, z: s.z } },
}
