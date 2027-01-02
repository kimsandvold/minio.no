import { STANDARD, type AdapterConfig, type Side } from './slangeadapter'

/**
 * Kjente mål på avsugsstusser og slangeender.
 *
 * UTGANGSPUNKT, IKKE FASIT. Kildene er ikke alltid enige, og samme modell kan ha
 * ulik stuss i ulike land. Siden ber derfor alltid kunden måle selv.
 *
 * `kilde`:
 *   produsent – står i bruksanvisning eller på produsentens side
 *   database  – fra en uavhengig måldatabase, ikke bekreftet av produsenten
 */
export type Verktoyslag = 'bordsag' | 'gjaersag' | 'fres' | 'baandsag'

export interface Aapning {
  d: number
  side: Side
}

export interface Verktoy {
  slag: Verktoyslag
  merke: string
  modell: string
  /**
   * Flere når stussen kan brukes både utvendig og innvendig. Tom når vi bare vet
   * hvilken slange som passer: det er ikke et mål på stussen, og skal aldri
   * fylles inn som om det var det.
   */
  aapninger: Aapning[]
  kilde: 'produsent' | 'database'
  lenke: string
  /** Det bruksanvisningen faktisk sier. */
  manual?: string
}

export const SLAG: Record<Verktoyslag, string> = {
  bordsag: 'Bordsag',
  gjaersag: 'Kapp- og gjærsag',
  fres: 'Overfres',
  baandsag: 'Båndsag',
}

const ut = (d: number): Aapning => ({ d, side: 'utenpaa' })
const inn = (d: number): Aapning => ({ d, side: 'inni' })
const DC = (m: string) => `https://dustcoupler.com/makers/${m}/`

const rad = (slag: Verktoyslag, merke: string, kilde: Verktoy['kilde'], lenke: string, aapninger: Aapning[], ...modeller: string[]): Verktoy[] =>
  modeller.map((modell) => ({ slag, merke, modell, aapninger, kilde, lenke }))

/** Hva bruksanvisningene sier om avsuget, per modell (lest januar 2027). */
const MANUAL: Record<string, string> = {
  'DWE7491': 'munnstykker på 57/65 mm bak, 34–40 mm med medfølgende overgang, og 35 mm på bladvernet',
  'DWE7492': 'munnstykker på 57/65 mm bak, 34–40 mm med medfølgende overgang, og 35 mm på bladvernet',
  'TKS 80': '27 mm øvre og 36 mm nedre tilkobling med bajonettfeste, så en rund adapter låser seg kanskje ikke',
  'TS 216': 'stusser på 38 mm på bladvernet og 35/44 mm på sponkassen',
  'TS 254': 'stusser på 35/44 mm på sponkassen',
  'Kapex KS 120': 'Festool-slange på 27 eller 36 mm',
  'Kapex KS 60': 'Festool-slange på 27 eller 36 mm',
  'Kapex KSC 60': 'Festool-slange på 27/32 eller 36 mm',
  'GCM 8 SJL': 'slange på 35 mm rett på sponutkastet',
  'GCM 12 GDL': 'slange på 35 mm i avsugsadapteren',
  'GKF 600': 'slange på 35 mm på avsugsadapteren',
  'GOF 1600 CE': 'slange på 35 mm i avsugsadapteren',
  'GMF 1600 CE': 'slange på 35 mm i avsugsadapteren',
  'OF 1010': 'Festool-slange på 27 eller 36 mm',
  'OF 1400': 'Festool-slange på 27 eller 36 mm',
  'OF 2200': 'Festool-slange på 27 eller 36 mm',
  'MFK 700': 'Festool-slange på 27 mm',
  'BAS 261 Precision': 'tilkobling på 44, 58 og 100 mm',
}

const FARBEN = (fil: string) => `https://shop.farbenmorscher.at/pcsartikelobjekte/manual/manual_FESTOOL_${fil}.pdf`
const TP = (fil: string) => `https://www.trovaprezzi.it/manuali/${fil}.pdf`
/** Modeller der vi kjenner slangen, men ikke målet på stussen. */
const bareManual = (slag: Verktoyslag, merke: string, lenke: string, ...modeller: string[]) => rad(slag, merke, 'produsent', lenke, [], ...modeller)

const LISTE: Verktoy[] = [
  // Tabellen på side 4: D1-i 35 mm, D1-a 41 mm (innen/außen).
  ...rad('gjaersag', 'Metabo', 'produsent', TP('metabo_kgs_254_m'), [ut(41), inn(35)], 'KGS 216', 'KGS 216 M', 'KGS 254 M', 'KGS 305 M', 'KGSV 216 M', 'KGS 18 LTX 216'),
  ...bareManual('bordsag', 'DeWalt', 'https://media.hornbach.se/hb/ownersmanual/as.117399449.pdf', 'DWE7492'),
  ...bareManual('bordsag', 'Festool', FARBEN('TKS_80'), 'TKS 80'),
  ...bareManual('bordsag', 'Metabo', 'https://www.metabo-service.com/', 'TS 216', 'TS 254'),
  // Slangen på 35 mm kobles rett på sponutkastet (bruksanvisningen). Stussen er altså
  // en hylse; 35 mm er utgangspunktet, ikke et oppgitt mål på den.
  ...rad('gjaersag', 'Bosch', 'database', 'https://media.hornbach.nl/hb/ownersmanual/as.46770057.pdf', [inn(35)], 'GCM 8 SJL'),
  ...bareManual('gjaersag', 'Bosch', TP('bosch_gcm_12_gdl'), 'GCM 12 GDL'),
  ...bareManual('fres', 'Bosch', TP('bosch_gkf_600'), 'GKF 600'),
  ...bareManual('fres', 'Bosch', TP('bosch_gof_1600_ce'), 'GOF 1600 CE', 'GMF 1600 CE'),
  ...bareManual('fres', 'Festool', FARBEN('MFK_700'), 'MFK 700'),
  ...bareManual('baandsag', 'Metabo', 'https://media.hornbach.cz/hb/ownersmanual/as.47288784.pdf', 'BAS 261 Precision'),
  ...rad('bordsag', 'Bosch', 'database', DC('bosch'), [inn(56.6)], 'GTS15-10'),
  // Medfølgende adapter er 57 mm på sagsiden; søstermodellen 4100 er 57,15 mm innvendig.
  // Samme side kaller stussen 63 mm utvendig, men da passer ikke deres egen adapter.
  ...rad('bordsag', 'Bosch', 'database', 'https://dustportmatch.com/port-bosch-gts10', [inn(57)], 'GTS 10 XC', 'GTS 10 J'),
  ...rad('bordsag', 'DeWalt', 'database', DC('dewalt'), [inn(57.2)], 'DW745', 'DWE7485', 'DWE7491'),
  ...rad('bordsag', 'Festool', 'database', DC('festool'), [ut(39.8)], 'CS 70 EBG'),
  ...rad('gjaersag', 'DeWalt', 'database', DC('dewalt'), [ut(41.3)], 'DHS790', 'DWS716', 'DWS779', 'DWS780', 'DWS782'),
  ...rad('gjaersag', 'Festool', 'database', DC('festool'), [ut(39.8), inn(35.1)], 'Kapex KS 120', 'Kapex KS 60'),
  ...rad('gjaersag', 'Festool', 'database', DC('festool'), [ut(39.8)], 'Kapex KSC 60'),
  ...rad('gjaersag', 'Makita', 'database', 'https://dustportmatch.com/port-makita-ls1019', [inn(35)], 'LS1019L'),
  ...rad('gjaersag', 'Milwaukee', 'database', DC('milwaukee'), [inn(56.9)], 'M18 FUEL 190 mm (2733)', 'M18 FUEL 254 mm (2734)'),
  ...rad('fres', 'DeWalt', 'database', DC('dewalt'), [ut(39)], 'DCW600', 'DCW604'),
  ...rad('fres', 'Festool', 'database', DC('festool'), [ut(39.8)], 'OF 1010'),
  ...rad('fres', 'Festool', 'database', DC('festool'), [ut(39.8), inn(35.1)], 'OF 1400', 'OF 2200'),
  ...rad('fres', 'Makita', 'database', DC('makita'), [ut(38), inn(32)], 'DRT50', 'RP0900', 'RT0700C'),
  ...rad('fres', 'Makita', 'database', DC('makita'), [ut(37)], 'RP1801', 'RP2301FC', 'RP001G'),
]

export const VERKTOY: Verktoy[] = LISTE.map((v) => ({ ...v, manual: MANUAL[v.modell] })).sort(
  (a, b) => a.merke.localeCompare(b.merke, 'nb') || a.modell.localeCompare(b.modell, 'nb', { numeric: true }),
)

/**
 * Slanger. Målet gjelder plaststykket ytterst, i enden mot verktøyet. Tom liste =
 * vi vet bare hva slangen heter, og tallet i navnet er sjelden målet på enden.
 */
export const SLANGER: Array<{ navn: string; aapninger: Aapning[]; merknad?: string }> = [
  { navn: 'Bosch 35 mm', aapninger: [ut(35.3)] },
  { navn: 'DeWalt DWV901 / DWV902', aapninger: [], merknad: 'Slangen er 32 mm innvendig. Enden med AirLock er større.' },
  { navn: 'DeWalt DCV586', aapninger: [], merknad: 'Slangen er 32 mm innvendig. Enden med AirLock er større.' },
  { navn: 'DeWalt DWV9316-slange', aapninger: [], merknad: 'Slangen er 35 mm utvendig, men enden er ikke oppgitt.' },
  { navn: 'Festool D27', aapninger: [ut(35)] },
  { navn: 'Festool D36', aapninger: [ut(44), inn(38)] },
  { navn: 'Festool D50', aapninger: [] },
  { navn: 'Kärcher WD 2–6', aapninger: [ut(35)], merknad: 'Målet gjelder tuppen på håndtaket.' },
  { navn: 'Kärcher NT 22/1, 30/1, 40/1', aapninger: [], merknad: 'Slangen er 35 mm innvendig, men enden er ikke oppgitt.' },
  { navn: 'Makita 28 mm', aapninger: [] },
  { navn: 'Makita 38 mm', aapninger: [] },
  { navn: 'Metabo 35 mm', aapninger: [] },
  { navn: 'Nilfisk Aero / Attix', aapninger: [], merknad: 'Slangen er 32 mm, og rørene er 36 mm. Enden er ikke oppgitt.' },
  { navn: 'Nilfisk Multi II / Buddy II', aapninger: [], merknad: 'Rør og munnstykker er 36 mm. Enden er ikke oppgitt.' },
]

export const fulltNavn = (v: Verktoy) => `${v.merke} ${v.modell}`

/** Det vi vet om noe kunden har valgt, ut fra navnet som ligger i configen. */
export function finnKjent(navn: string): { aapninger: Aapning[]; verktoy?: Verktoy; merknad?: string } | undefined {
  const verktoy = VERKTOY.find((v) => fulltNavn(v) === navn)
  return verktoy ? { aapninger: verktoy.aapninger, verktoy } : SLANGER.find((s) => s.navn === navn)
}

/**
 * Ferdige koblinger på tvers av merker: ett trykk fyller inn hele adapteren.
 * Målene hentes fra listene over, så en rettelse der slår inn her også.
 */
export interface Kobling {
  id: string
  fra: string
  /** Hva slags verktøy det er, f.eks. «Overfres». */
  slag: string
  til: string
  config: Partial<AdapterConfig>
}

function kobling(slange: string, modeller: string[], form: Partial<AdapterConfig> = {}): Kobling[] {
  const s = SLANGER.find((x) => x.navn === slange)
  const v = modeller.map((m) => VERKTOY.find((x) => x.modell === m))
  // Forsvinner en modell fra lista, forsvinner koblingen – den skal aldri vise feil mål.
  if (!s || v.some((x) => !x?.aapninger.length)) return []
  const verktoy = v as Verktoy[]
  // På en fordeler: toppen, og så de to sidene midt imot hverandre.
  const [b, c, e] = verktoy.map((x) => ({ ...x.aapninger[0], navn: fulltNavn(x), lokk: verktoy.length > 1, paa: true }))
  return [{
    id: `${slange}|${modeller.join('|')}`,
    fra: verktoy.length > 1 ? verktoy.map((x) => x.merke).filter((m, i, alle) => alle.indexOf(m) === i).join(' + ') : fulltNavn(verktoy[0]),
    slag: verktoy.length > 1 ? `${verktoy.length} verktøy` : SLAG[verktoy[0].slag],
    til: slange,
    config: {
      type: 'rett',
      ...form,
      a: { ...s.aapninger[0], navn: s.navn, lokk: false },
      b,
      c: c ?? STANDARD.c,
      d: STANDARD.d,
      e: e ?? STANDARD.e,
      f: STANDARD.f,
    },
  }]
}

const D27 = 'Festool D27'
const D36 = 'Festool D36'
const KARCHER = 'Kärcher WD 2–6'

/** Vanlige maskiner i norske butikker først. */
export const KOBLINGER: Kobling[] = [
  ...kobling(KARCHER, ['GTS 10 XC']),
  ...kobling(KARCHER, ['GCM 8 SJL'], { type: 'bend', vinkel: 45 }),
  ...kobling(D36, ['GTS 10 J']),
  ...kobling(KARCHER, ['DWE7485']),
  ...kobling(D36, ['DWE7491']),
  ...kobling(D36, ['DWS780'], { type: 'bend', vinkel: 45 }),
  ...kobling(D36, ['LS1019L']),
  ...kobling(D27, ['DRT50']),
  ...kobling(D36, ['M18 FUEL 254 mm (2734)']),
  ...kobling(D36, ['KGS 254 M']),
  ...kobling('Bosch 35 mm', ['Kapex KS 120']),
  ...kobling(KARCHER, ['GTS 10 XC', 'GCM 8 SJL', 'DRT50'], { type: 'fordeler' }),
]
