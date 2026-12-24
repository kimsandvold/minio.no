/**
 * Gavekalenderen for gravering – hva graveringssiden og forsiden løfter fram
 * gjennom året.
 *
 * Hver anledning har en periode som regnes ut på nytt hvert år (påske,
 * morsdag og farsdag flytter seg), en prioritet, og teksten som skal stå i
 * toppen av /gravering mens den gjelder. Overlapper to anledninger, vinner den
 * med høyest prioritet. Utenom alle periodene står «Gaver med navnet på».
 *
 * Kalenderen styrer BARE fokus og tekst – aldri hva som finnes. Alle produkter
 * ligger ute hele året.
 *
 * `topp` er dagen gaven skal gis. Da regner vi ut siste trygge bestillingsdag
 * ut fra produksjonstiden (7–10 virkedager + frakt ≈ 14 dager), og viser den
 * på siden så lenge den ikke har passert.
 *
 * Se hele året under /admin/promotering. Forhåndsvis en anledning på siden med
 * /gravering?anledning=<id>.
 */
import type { ProduktId, Valg } from './gravering'
import type { MalKategori } from './graveringMaler'
import { naa } from '../utils/naa'

/** Dager fra bestilling til gaven er framme: 7–10 virkedager pluss frakt. */
export const LEVERINGSDAGER = 14

export interface Periode {
  start: Date
  /** Siste dag anledningen gjelder (hele dagen med). */
  slutt: Date
  /** Dagen gaven gis, hvis det er én bestemt dag. */
  topp?: Date
}

export type Startmotiv = Partial<Pick<Valg, 'flate' | 'oppsett' | 'linjer' | 'font' | 'symbol'>>

export interface GaveAnledning {
  id: string
  /** Kort navn – i adminplanen og som merke. */
  navn: string
  /** Høyest vinner når periodene overlapper. */
  prioritet: number
  periode: (ar: number) => Periode
  /** Toppen av /gravering. */
  eyebrow: string
  tittel: string
  ingress: string
  /**
   * Linja under ingressen. `{frist}` byttes med siste trygge bestillingsdag,
   * `{dag}` med datoen gaven gis. Står det `{frist}` i teksten og fristen er
   * passert, brukes `etterFrist` i stedet (eller ingen linje).
   */
  stripe?: string
  etterFrist?: string
  /** Forsidens gravering-seksjon. Uten denne brukes eyebrow/tittel/ingress. */
  forside?: { eyebrow: string; tittel: string; ingress: string }
  /** Produktene som passer best – i den rekkefølgen de bør løftes fram. */
  produkter: ProduktId[]
  /**
   * Startmotivet i konfiguratoren og på forsidens kort, per produkt. Produkter
   * som ikke står her, starter med sitt vanlige motiv.
   */
  start?: Partial<Record<ProduktId, Startmotiv>>
  /** Malfanen som er åpen – og står først – i perioden. */
  malKategori?: MalKategori
  /** Tekstforslag til gravering og SoMe-poster. `{ar}` og `{nesteAr}` fylles inn. */
  tekstideer: string[]
  /** Vinkelen for Facebook/Instagram i perioden. Målet er trafikk til minio.no. */
  some: string
  /** Søkeord folk bruker i perioden – til SEO og poster. */
  sokeord: string[]
  /** Egen sidetittel og beskrivelse for søk, når anledningen er stor nok. */
  seo?: { title: string; description: string }
}

// --- Datohjelpere ------------------------------------------------------

const d = (ar: number, maned: number, dag: number) => new Date(ar, maned - 1, dag)
const pluss = (dato: Date, dager: number) => new Date(dato.getFullYear(), dato.getMonth(), dato.getDate() + dager)

/** N-te søndag i en måned (morsdag, farsdag). */
function nteSondag(ar: number, maned: number, n: number): Date {
  const forste = d(ar, maned, 1)
  const tilSondag = (7 - forste.getDay()) % 7
  return d(ar, maned, 1 + tilSondag + (n - 1) * 7)
}

/** Første påskedag (gregoriansk, Meeus/Jones/Butcher). */
export function paskedag(ar: number): Date {
  const a = ar % 19, b = Math.floor(ar / 100), c = ar % 100
  const dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - dd - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const maned = Math.floor((h + l - 7 * m + 114) / 31)
  const dag = ((h + l - 7 * m + 114) % 31) + 1
  return d(ar, maned, dag)
}
export const morsdag = (ar: number) => nteSondag(ar, 2, 2)
export const farsdag = (ar: number) => nteSondag(ar, 11, 2)

// --- Anledningene ------------------------------------------------------

export const ANLEDNINGER: GaveAnledning[] = [
  {
    id: 'jul',
    navn: 'Julegaver',
    prioritet: 50,
    periode: (ar) => ({ start: d(ar, 10, 15), slutt: d(ar, 12, 20), topp: d(ar, 12, 24) }),
    eyebrow: 'Gravering · julegavesesong',
    tittel: 'Julegaver gravert i tre, med navnet på.',
    ingress:
      'Personlige julegaver fra verkstedet på Lillehammer: skjærefjøl i bøk, pregekjevle til pepperkakene og drikkeflaske med navn. Tegn motivet ferdig her i nettleseren, så ser du nøyaktig hva du får før vi skrur på laseren. Har du emnet selv, graverer vi på det.',
    stripe: '<strong>Skal den rekke julen?</strong> Bestill innen {frist}, så rekker vi gravering og frakt.',
    etterFrist: '<strong>Sent ute?</strong> Gi gaven som gavekort – mottakeren designer den selv etter jul.',
    forside: {
      eyebrow: 'Gravering · julegaver',
      tittel: 'Julegaven med navnet på.',
      ingress:
        'Skjærefjøl i bøk, pregekjevle til pepperkakene eller drikkeflaske i stål – med navn, dato eller en hilsen. Du skriver teksten og ser gaven bli til med en gang. Vi graverer i verkstedet på Lillehammer og sender den hjem til deg.',
    },
    produkter: ['kjevle', 'fjol-rekt', 'drikkeflaske', 'glassbrikke'],
    tekstideer: ['Til mormor – jul {ar}', 'God jul fra oss alle', 'Familien Berg · bakt med kjærlighet'],
    some: 'Pepperkakebaksten: kjevla som preger mønsteret, fjøla som blir stående framme. Vis fristen tydelig i hver post de siste tre ukene.',
    sokeord: ['julegave med navn', 'personlig julegave', 'julegave til mamma', 'pepperkakekjevle', 'gravert skjærefjøl'],
  },
  {
    id: 'jul-gavekort',
    navn: 'Siste liten – gavekort',
    prioritet: 60,
    periode: (ar) => ({ start: d(ar, 12, 21), slutt: d(ar, 12, 24), topp: d(ar, 12, 24) }),
    eyebrow: 'Gravering · siste liten',
    tittel: 'Rekker ikke posten? Gi gaven som gavekort.',
    ingress:
      'Velg produkt og pris, så får du et gavekort du kan skrive ut eller sende i dag. Mottakeren tegner sitt eget motiv etter jul, og vi graverer og sender det hjem.',
    stripe: '<strong>Klart på minuttet:</strong> gavekortet kommer med en gang – perfekt under treet.',
    produkter: ['fjol-rekt', 'kjevle', 'drikkeflaske'],
    tekstideer: ['Et gavekort på en gravert gave – du velger motivet selv'],
    some: '«Glemt en gave?» – kort post 21.–23. desember om gavekort som ordnes på to minutter.',
    sokeord: ['last minute julegave', 'gavekort julegave', 'julegave i siste liten'],
  },
  {
    id: 'nyttar',
    navn: 'Nyttårsgaver',
    prioritet: 60,
    periode: (ar) => ({ start: d(ar, 12, 25), slutt: d(ar + 1, 1, 11) }),
    eyebrow: 'Gravering · nytt år',
    tittel: 'Et nytt år – med navnet ditt på.',
    ingress:
      'Drikkeflaska til nyttårsforsettet, fjøla til det nye kjøkkenet eller en takk til vertskapet for nyttårsaften. Har du fått gavekort til jul, designer du gaven din her.',
    stripe: '<strong>Fått gavekort til jul?</strong> Løs det inn når du bestiller – vi graverer og sender i januar.',
    // Bare produkter som er i salg nå. Flaska først: nyttårsforsettet.
    produkter: ['drikkeflaske', 'fjol-rekt', 'kjevle'],
    malKategori: 'nyttar',
    start: {
      drikkeflaske: { flate: 'oliven', oppsett: 'senter', linjer: ['{fornavn}', 'Turåret {nyttar}', ''], font: 'Bebas Neue', symbol: 'mountain-peak' },
      'fjol-rekt': { oppsett: 'senter', linjer: ['{familie}', 'Nytt år, nye minner · {nyttar}', ''], font: 'Cormorant Garamond', symbol: null },
      kjevle: { oppsett: 'monster', linjer: ['Bakt med kjærlighet', '{familie}', ''], font: 'Cormorant Garamond', symbol: 'heart' },
    },
    tekstideer: ['{nesteAr} – mitt år', 'Takk for et fantastisk nyttår', 'Nytt år, nye turer'],
    some: 'Nyttårsforsett: drikkeflaske med navn til treningen/turen. Påminnelse om å løse inn gavekort fra jul.',
    sokeord: ['nyttårsgave', 'vertinnegave nyttår', 'drikkeflaske med navn', 'løs inn gavekort'],
  },
  {
    id: 'morsdag',
    navn: 'Morsdag og valentin',
    prioritet: 40,
    periode: (ar) => {
      const m = morsdag(ar)
      const v = d(ar, 2, 14)
      return { start: d(ar, 1, 12), slutt: m > v ? m : v, topp: m }
    },
    eyebrow: 'Gravering · morsdag',
    tittel: 'Til mamma – med navnet på.',
    ingress:
      'Morsdag og valentinsdag kommer tett i februar. En gravert skjærefjøl, et pregekjevle eller en drikkeflaske med en hilsen hun ser hver dag – tegnet ferdig av deg.',
    stripe: '<strong>Morsdag er {dag}.</strong> Bestill innen {frist}, så rekker den fram.',
    etterFrist: '<strong>Morsdag er {dag}.</strong> Rekker du ikke posten, gi den som gavekort.',
    produkter: ['fjol-rekt', 'termokopp', 'glassbrikke', 'fjol-rund'],
    tekstideer: ['Verdens beste mamma', 'Mormors kjøkken', 'Til deg, fra oss ♥'],
    some: 'Start tre uker før morsdag: «Verdens beste mamma»-fjøl, og en valentin-post med initialer i et hjerte.',
    sokeord: ['morsdagsgave', 'gave til mamma', 'valentinsgave', 'personlig morsdagsgave'],
    seo: {
      title: 'Morsdagsgave med gravering – fjøl, kjevle og flaske | Minio',
      description:
        'Personlig morsdagsgave gravert i Lillehammer: skjærefjøl, pregekjevle eller drikkeflaske med navn og hilsen. Tegn den ferdig selv – vi graverer og sender.',
    },
  },
  {
    id: 'paske',
    navn: 'Påske og hytte',
    prioritet: 32,
    periode: (ar) => {
      const p = paskedag(ar)
      return { start: pluss(p, -10), slutt: pluss(p, 1) }
    },
    eyebrow: 'Gravering · påske',
    tittel: 'Til hytta, med navnet på.',
    ingress:
      'Drikkeflaska til skituren og fjøla til påskelunsjen, med hyttenavnet på. En gravert vertinnegave er noe annet enn enda en sjokoladeboks.',
    produkter: ['termokopp', 'fjol-rekt', 'drikkeflaske', 'skinnlapp'],
    tekstideer: ['Hytta 1987', 'Påskefjellet', 'Familien Dahls hytte'],
    some: 'Hytte og skitur: drikkeflaske i snøen, fjøl med hyttenavn. Fin tid for brukerbilder fra fjellet.',
    sokeord: ['vertinnegave påske', 'hyttegave', 'påskegave', 'drikkeflaske med navn'],
  },
  {
    id: 'konfirmasjon',
    navn: 'Konfirmasjon og dåp',
    prioritet: 30,
    periode: (ar) => ({ start: d(ar, 3, 1), slutt: d(ar, 6, 10), topp: d(ar, 5, 9) }),
    eyebrow: 'Gravering · konfirmasjon',
    tittel: 'Konfirmasjonsgaven som blir med videre.',
    ingress:
      'Navn og dato på noe konfirmanten faktisk tar med seg: fjøla og kjevla til den første egne leiligheten, eller drikkeflaska som ikke blir forvekslet. Passer like fint til dåp og navnefest.',
    stripe: '<strong>Konfirmasjonene starter i april og mai.</strong> Bestill i god tid – gjerne flere med samme motiv.',
    produkter: ['fjol-rekt', 'drikkeflaske', 'kjevle', 'skinnlapp'],
    tekstideer: ['Emma · konfirmert {ar}', 'Til Jonas på dagen din', 'Velkommen, lille Ella · døpt {ar}'],
    some: 'Mars–mai: «Gaven til konfirmanten som skal flytte ut». Vis fjøl + flaske som sett, og dåp/navnefest som eget innlegg.',
    sokeord: ['konfirmasjonsgave', 'konfirmasjonsgave gutt', 'konfirmasjonsgave jente', 'dåpsgave med navn', 'gave navnefest'],
    seo: {
      title: 'Konfirmasjonsgave med navn – gravert fjøl og flaske | Minio',
      description:
        'Personlig konfirmasjonsgave gravert i Lillehammer: skjærefjøl, kjevle og drikkeflaske med navn og dato. Også til dåp og navnefest. Tegn den ferdig selv.',
    },
  },
  {
    id: 'skoleslutt',
    navn: 'Lærergave og skoleslutt',
    prioritet: 35,
    periode: (ar) => ({ start: d(ar, 5, 25), slutt: d(ar, 6, 19), topp: d(ar, 6, 19) }),
    eyebrow: 'Gravering · skoleslutt',
    tittel: 'Takk for i år – gravert.',
    ingress:
      'Lærergave fra hele klassen, en takk til barnehagen eller treneren. Samme motiv på flere, med alle navnene på – og en gave som faktisk blir brukt.',
    stripe: '<strong>Skoleslutt nærmer seg.</strong> Bestill innen {frist}, så rekker vi det før ferien.',
    produkter: ['fjol-rekt', 'termokopp', 'drikkeflaske', 'glassbrikke'],
    tekstideer: ['Takk for i år! Hilsen 3B', 'Verdens beste lærer', 'Takk for tre fine år i Bjørkeli barnehage'],
    some: 'Til klassekontakter: «Felles lærergave på 2 minutter». Post i FAU-/foreldregruppe-vennlig format.',
    sokeord: ['lærergave', 'gave til lærer sommer', 'barnehagegave avslutning', 'gave til trener'],
  },
  {
    id: 'bryllup',
    navn: 'Bryllup',
    prioritet: 25,
    periode: (ar) => ({ start: d(ar, 5, 1), slutt: d(ar, 9, 15) }),
    eyebrow: 'Gravering · bryllup',
    tittel: 'Bryllupsgaven med begge navnene på.',
    ingress:
      'Navnene og datoen på en fjøl som skal stå framme i mange år – eller et pregekjevle til det første felles julebaket. Et gravert minne fra dagen, ikke enda en ting på ønskelista.',
    stripe: '<strong>Skal den med til bryllupet?</strong> Regn med rundt to uker fra bestilling til den er framme.',
    produkter: ['fjol-rekt', 'fjol-rund', 'glassbrikke', 'kjevle'],
    tekstideer: ['Ida & Martin · 14.06.{ar}', 'Mr & Mrs Holm', 'Familien Lie – siden {ar}'],
    some: 'Sommerhelgene: navn + dato på fjøl, brudepar-vinkel. Også bryllupsdag/jubileum for de som har vært gift en stund.',
    sokeord: ['bryllupsgave med navn', 'personlig bryllupsgave', 'gravert skjærefjøl bryllup', 'gave til brudepar'],
    seo: {
      title: 'Bryllupsgave med navn og dato – gravert | Minio',
      description:
        'Personlig bryllupsgave gravert i Lillehammer: skjærefjøl eller pregekjevle med brudeparets navn og dato. Tegn den ferdig selv – vi graverer og sender.',
    },
  },
  {
    id: 'studiestart',
    navn: 'Innflytting og studiestart',
    prioritet: 28,
    periode: (ar) => ({ start: d(ar, 8, 1), slutt: d(ar, 8, 31) }),
    eyebrow: 'Gravering · ny hverdag',
    tittel: 'Første egne kjøkken? Sett navnet på det.',
    ingress:
      'Studiestart, første leilighet eller nytt hus: en fjøl til kjøkkenet, en drikkeflaske til forelesningene og et kjevle til den første egne julebaksten.',
    produkter: ['fjol-rekt', 'termokopp', 'skinnlapp', 'drikkeflaske'],
    tekstideer: ['Kollektivet i Bergensgata', 'Hjem, søte hjem · {ar}', 'Studentkjøkken'],
    some: 'August: innflyttingsgave og «flytte hjemmefra»-vinkel til foreldre. Fjøl med adressen eller familienavnet.',
    sokeord: ['innflyttingsgave', 'gave til student', 'flytte hjemmefra gave', 'skjærefjøl med navn'],
  },
  {
    id: 'bedrift',
    navn: 'Bedriftsgaver til jul',
    prioritet: 22,
    periode: (ar) => ({ start: d(ar, 9, 1), slutt: d(ar, 10, 17) }),
    eyebrow: 'Gravering · bedriftsgaver',
    tittel: 'Julegavene til de ansatte – med logoen på.',
    ingress:
      'Planlegg firmagavene før travelheten: logo og navn på fjøl eller drikkeflaske, fra ett eksemplar til hele staben. Send logoen, så tilpasser vi den.',
    stripe: '<strong>Store opplag tar tid.</strong> Ta kontakt i september eller oktober, så rekker alle gavene jul.',
    produkter: ['termokopp', 'drikkeflaske', 'fjol-rekt', 'glassbrikke'],
    tekstideer: ['Takk for innsatsen i {ar}', 'Velkommen på laget', 'Takk for 10 år'],
    some: 'Til ledere og HR på LinkedIn/Facebook: «Julegavene til de ansatte er ordnet i september». Vis et opplag med logo.',
    sokeord: ['bedriftsgaver', 'firmagaver', 'gaver til ansatte', 'julegave til ansatte', 'firmagave med logo', 'kundegaver', 'bedriftsgaver med logo', 'personalgave', 'jubileumsgave ansatt', 'gave til nyansatt'],
  },
  {
    id: 'halloween',
    navn: 'Halloween',
    prioritet: 52,
    // Starter tidlig: fra ca. 20. oktober tar farsdag over toppen av siden,
    // fordi det er da farsdagsgavene må bestilles. Halloween står likevel i
    // planen til 31. oktober, så SoMe-postene kan gå parallelt.
    periode: (ar) => ({ start: d(ar, 10, 8), slutt: d(ar, 10, 31), topp: d(ar, 10, 31) }),
    eyebrow: 'Gravering · halloween',
    tittel: 'Skumle kjeks og en fjøl med flaggermus.',
    ingress:
      'Pregekjevle med edderkoppnett til halloween-kjeksene, en serveringsfjøl med gresskar til festen – og så står den klar til julebaksten etterpå.',
    produkter: ['kjevle', 'fjol-rund', 'fjol-rekt'],
    tekstideer: ['Knask eller knep', 'Heksekjøkkenet', 'Halloween hos familien Moe'],
    some: 'Bakevideo: kjevle med mønster på halloween-kjeks. Hint om at samme kjevle brukes til pepperkakene.',
    sokeord: ['halloween bakst', 'kjevle med mønster', 'halloween kjeks'],
  },
  {
    id: 'farsdag',
    navn: 'Farsdag',
    prioritet: 55,
    periode: (ar) => {
      const f = farsdag(ar)
      return { start: pluss(f, -21), slutt: f, topp: f }
    },
    eyebrow: 'Gravering · farsdag',
    tittel: 'Til pappa – med navnet på.',
    ingress:
      'Fjøla til grillen eller drikkeflaska til jobben og turen – gravert med en hilsen han ikke klarer å late som han ikke ser.',
    stripe: '<strong>Farsdag er {dag}.</strong> Bestill innen {frist}, så rekker den fram.',
    etterFrist: '<strong>Farsdag er {dag}.</strong> Rekker du ikke posten, gi den som gavekort.',
    produkter: ['termokopp', 'fjol-rekt', 'drikkeflaske', 'skinnlapp'],
    tekstideer: ['Verdens beste pappa', 'Grillmester', 'Bestefars verksted'],
    some: 'Tre uker før: «Grillmester»-fjøl og drikkeflaske til turen. Fristen i hver post siste uka.',
    sokeord: ['farsdagsgave', 'gave til pappa', 'personlig farsdagsgave'],
    seo: {
      title: 'Farsdagsgave med gravering – fjøl, flaske og kjevle | Minio',
      description:
        'Personlig farsdagsgave gravert i Lillehammer: skjærefjøl, drikkeflaske eller pregekjevle med navn og hilsen. Tegn den ferdig selv – vi graverer og sender.',
    },
  },
]

/** Når ingen periode gjelder. */
export const STANDARD: GaveAnledning = {
  id: 'standard',
  navn: 'Gaver med navnet på',
  prioritet: 0,
  periode: (ar) => ({ start: d(ar, 1, 1), slutt: d(ar, 12, 31) }),
  eyebrow: 'Gravering',
  tittel: 'Gravert i tre, med ditt navn på.',
  ingress:
    'Gaver, konfirmasjon, bedriftsgaver og dine egne ting – gravert i verkstedet på Lillehammer. Tegn motivet ferdig her i nettleseren, så ser du nøyaktig hva du får før vi skrur på laseren. Har du emnet selv, flatt eller sylindrisk, graverer vi på det.',
  produkter: ['fjol-rekt', 'kjevle', 'drikkeflaske', 'termokopp'],
  tekstideer: ['Gratulerer med 40!', 'Familien Hansen', 'Velkommen til verden, Oda'],
  some: 'Bursdag og hverdagsgaver: «Gaven som blir stående framme». Brukerbilder og nye motiver.',
  sokeord: ['personlig gave', 'gave med navn', 'bursdagsgave med navn', 'gravering'],
}

// --- Oppslag -----------------------------------------------------------

/** Sett en dato her for å se siden som en annen dag, f.eks. `new Date('2027-02-01')`. */
export const KALENDER_TESTDATO: Date | null = null

const dagStart = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate())

/**
 * Perioden for en anledning som er relevant for en dato: den som gjelder nå,
 * ellers den neste. Perioder som krysser nyttår (nyttår) sjekkes også fra
 * fjoråret.
 */
export function periodeFor(a: GaveAnledning, dato: Date): Periode {
  const dag = dagStart(dato)
  for (const ar of [dag.getFullYear() - 1, dag.getFullYear(), dag.getFullYear() + 1]) {
    const p = a.periode(ar)
    if (dag <= p.slutt) return p
  }
  return a.periode(dag.getFullYear() + 1)
}

export function gjelder(a: GaveAnledning, dato: Date): boolean {
  const p = periodeFor(a, dato)
  const dag = dagStart(dato)
  return dag >= p.start && dag <= p.slutt
}

/** Alle anledninger som gjelder en dato, viktigst først. */
export function aktiveAnledninger(dato: Date = KALENDER_TESTDATO ?? naa()): GaveAnledning[] {
  return ANLEDNINGER.filter((a) => gjelder(a, dato)).sort((x, y) => y.prioritet - x.prioritet)
}

/** Anledningen /gravering skal løfte fram nå. */
export function gjeldendeAnledning(dato: Date = KALENDER_TESTDATO ?? naa()): GaveAnledning {
  return aktiveAnledninger(dato)[0] ?? STANDARD
}

export function anledningMedId(id: string | null | undefined): GaveAnledning | null {
  if (!id) return null
  if (id === STANDARD.id) return STANDARD
  return ANLEDNINGER.find((a) => a.id === id) ?? null
}

/** Siste trygge bestillingsdag for en anledning med fast dag. */
export function bestillInnen(p: Periode): Date | null {
  return p.topp ? pluss(p.topp, -LEVERINGSDAGER) : null
}

const MANEDER = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember']
export const datoTekst = (x: Date) => `${x.getDate()}. ${MANEDER[x.getMonth()]}`

/**
 * Linja under ingressen, ferdig utfylt – eller null. HTML-en er vår egen
 * (bare <strong>), aldri brukerinnhold.
 */
export function stripeFor(a: GaveAnledning, dato: Date = KALENDER_TESTDATO ?? naa()): string | null {
  if (!a.stripe) return null
  const p = periodeFor(a, dato)
  const frist = bestillInnen(p)
  const passert = frist ? dagStart(dato) > frist : false
  const mal = a.stripe.includes('{frist}') && passert ? a.etterFrist : a.stripe
  if (!mal) return null
  return mal
    .replace('{frist}', frist ? datoTekst(frist) : '')
    .replace('{dag}', p.topp ? `${['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'][p.topp.getDay()]} ${datoTekst(p.topp)}` : '')
}

export interface PlanRad {
  a: GaveAnledning
  p: Periode
  frist: Date | null
}

/** Hele året sortert etter start – til adminplanen. */
export function arsplan(ar: number): PlanRad[] {
  return ANLEDNINGER.map((a) => {
    const p = a.periode(ar)
    return { a, p, frist: bestillInnen(p) }
  }).sort((x, y) => x.p.start.getTime() - y.p.start.getTime())
}

/** Tekstforslaget med årstall fylt inn. */
export const tekstide = (t: string, ar: number) => t.replace('{ar}', String(ar)).replace('{nesteAr}', String(ar + 1))
