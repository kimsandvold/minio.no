/**
 * Landingssidene for minneskiltet: hovedsiden, én side per dyr og en side
 * for dem som skal gi et minne til noen andre.
 *
 * Hvorfor egne sider: folk søker på dyret de har mistet – «minneskilt katt»,
 * «minneplate hund» – og på gaven – «gave til noen som har mistet hunden
 * sin». Én side kan ikke rangere godt for alt det. Hver side har derfor egen
 * tittel, ingress og egne spørsmål, og konfiguratoren starter på riktig dyr.
 *
 * Svarene i `faq` er skrevet så de kan siteres alene (av Google og av
 * AI-assistenter): det konkrete svaret først, så forklaringen. Hold fakta
 * like på tvers av sidene – pris og mål hentes fra gravering.ts.
 *
 * Sitemap: scripts/generate-sitemap.mjs leser `slug:` herfra og tar sidene
 * med når `MINNE_LANSERT` står på true.
 */
import type { DyrId } from './minne'

/** Hovedadressen. Dyresidene ligger under den: /minneskilt-kjaeledyr/katt. */
export const MINNE_STI = '/minneskilt-kjaeledyr'

/** Sist innholdet ble gått gjennom – `dateModified` i strukturerte data. */
export const MINNESIDER_OPPDATERT = '2026-12-12'

export interface Sporsmal {
  sporsmal: string
  svar: string
}

export interface MinneSide {
  /** Del av adressen etter MINNE_STI. Tom for hovedsiden. */
  slug: string
  /** Kort navn i brødsmulestien og lenkene mellom sidene. */
  navn: string
  /** Dyret konfiguratoren starter på. */
  dyr?: DyrId
  /** Gavesiden: konfiguratoren starter med «Dette er en gave» slått på. */
  gave?: boolean
  eyebrow: string
  tittel: string
  ingress: string
  /** <title>. Hold under ~60 tegn. */
  seoTittel: string
  /** Meta-beskrivelse. Hold under ~155 tegn; prisen legges til på siden. */
  beskrivelse: string
  nokkelord: string
  /** Spørsmål som gjelder akkurat denne siden – vises før de felles. */
  faq: Sporsmal[]
}

/** Felles spørsmål, nederst på alle sidene. */
export const felleSporsmal: Sporsmal[] = [
  {
    sporsmal: 'Hvilken størrelse skal jeg velge?',
    svar: '15 × 10 cm er like stort som et vanlig fotografi, og passer på en hylle eller i vinduskarmen. 20 × 15 cm er litt større, og der kommer tegningen mer fram. Begge står i en fot av samme treslag.',
  },
  {
    sporsmal: 'Hva er minneskiltet laget av?',
    svar: 'Massivt tre, enten eik eller bøk, 18 mm tykt. Skiltet er håndpusset og oljet, og står i et spor i en fot av samme treslag. Tegningen og teksten er gravert inn med laser, så de blir mørke og varige.',
  },
  {
    sporsmal: 'Kan jeg bruke min egen tegning?',
    svar: 'Ja. Har du en tegning av dyret som SVG-fil, kan du laste den opp i konfiguratoren og se den på skiltet med en gang. Klargjøring av eget motiv koster 149 kr. Har du bare et bilde, kan du ta kontakt.',
  },
  {
    sporsmal: 'Kan minneskiltet stå ute?',
    svar: 'Nei, det er laget for å stå inne, på en hylle, et bord eller i vinduskarmen. Ute ville treet sprekke og grå med årene.',
  },
  {
    sporsmal: 'Hva skjer når jeg har sendt inn?',
    svar: 'Vi sender deg en korrektur på e-post. Når du har godkjent den, graverer vi skiltet, pusser og oljer det, og sender det til deg.',
  },
  {
    sporsmal: 'Når betaler jeg?',
    svar: 'Du betaler ingenting når du sender inn. Faktura kommer på e-post når skiltet er sendt. Prisen du ser er endelig – vi beregner ikke merverdiavgift.',
  },
]

const gaveSporsmal: Sporsmal = {
  sporsmal: 'Kan jeg gi minneskiltet i gave?',
  svar: 'Ja. Vet du navnet og datoene, lager du skiltet selv, og vi sender det rett til mottakeren uten pris eller faktura i pakken. Vet du dem ikke, kan du gi et gavekort, så lager mottakeren skiltet når hen er klar.',
}

export const minneSider: MinneSide[] = [
  {
    slug: '',
    navn: 'Minneskilt til kjæledyr',
    eyebrow: 'Minne · kjæledyr',
    tittel: 'En siste hilsen til en god venn.',
    ingress:
      'Et minneskilt i massivt tre, med en tegning av dyret, navnet og datoene gravert inn. Det står på en liten fot, på hylla eller i vinduskarmen. Hvert skilt lages for hånd i verkstedet, ett om gangen.',
    seoTittel: 'Minneskilt til kjæledyr – med tegning og navn | Minio',
    beskrivelse:
      'Minneskilt i massivt tre til katt, hund og andre kjæledyr, med tegning av dyret, navn og datoer gravert inn. Står på en fot.',
    nokkelord:
      'minneskilt kjæledyr, minneskilt, minneplate kjæledyr, minnesmerke kjæledyr, minnegave kjæledyr, minneskilt i tre, gravert minneskilt, minne om kjæledyr',
    faq: [
      {
        sporsmal: 'Hvilke dyr har dere tegninger av?',
        svar: 'Ti katter og ti hunder i ulike positurer og raser, og kaniner, marsvin, hamster, rotte, ilder, undulat, kanari, papegøye, hest, skilpadde og gullfisk. Potetråkk med hjerte passer alle dyr.',
      },
      gaveSporsmal,
    ],
  },
  {
    slug: 'katt',
    navn: 'Katt',
    dyr: 'katt',
    eyebrow: 'Minneskilt · katt',
    tittel: 'Til minne om katten.',
    ingress:
      'Velg den av de ti kattetegningene som ligner mest – katten som sov med potene fram, satt i vinduet eller lå krøllet sammen i en ball. Skriv navnet og årene, og se skiltet før vi lager det.',
    seoTittel: 'Minneskilt til katt – med tegning og navn | Minio',
    beskrivelse:
      'Minneskilt i tre til katten din: velg blant ti kattetegninger, skriv navn og datoer, og se skiltet før vi lager det. Står på en fot.',
    nokkelord:
      'minneskilt katt, minneplate katt, minne katt, minnesmerke katt, minnegave katt, gave når katten dør, gave til noen som har mistet katten sin, katt død minne',
    faq: [
      {
        sporsmal: 'Hvilke kattetegninger kan jeg velge mellom?',
        svar: 'Ti: katt som sover med potene fram, sitter, sitter med ryggen til, ligger krøllet sammen, strekker seg, sitter i vinduet og sitter med et hjerte, et portrett av en korthåret og en langhåret katt, og en kattunge med garnnøste.',
      },
      {
        sporsmal: 'Har dere tegning av langhåret katt, som norsk skogkatt?',
        svar: 'Ja. Portrettet av den langhårede katten har dusker på ørene og pelskrage, og passer norsk skogkatt, maine coon og andre langhårede raser.',
      },
      {
        sporsmal: 'Hva kan jeg gi til noen som har mistet katten sin?',
        svar: 'Et minneskilt med kattens navn er en stille gave som blir stående. Vi kan sende det rett til mottakeren, eller du kan gi et gavekort så de lager det selv.',
      },
    ],
  },
  {
    slug: 'hund',
    navn: 'Hund',
    dyr: 'hund',
    eyebrow: 'Minneskilt · hund',
    tittel: 'Til minne om hunden.',
    ingress:
      'Ti hundetegninger å velge mellom: hunden som sov med hodet på potene, la ballen foran seg eller satt og så ut i det fjerne – og portretter av retriever, schæfer og spisshund. Skriv navnet og årene, og se skiltet før vi lager det.',
    seoTittel: 'Minneskilt til hund – med tegning og navn | Minio',
    beskrivelse:
      'Minneskilt i tre til hunden din: velg blant ti hundetegninger og raser, skriv navn og datoer, og se skiltet før vi lager det. Står på en fot.',
    nokkelord:
      'minneskilt hund, minneplate hund, minne hund, minnesmerke hund, minnegave hund, gave når hunden dør, gave til noen som har mistet hunden sin, hund død minne',
    faq: [
      {
        sporsmal: 'Hvilke hundetegninger kan jeg velge mellom?',
        svar: 'Ti: hund som sover med hodet på potene, sitter, hviler med ballen, ser ut i det fjerne, en dachs som hviler, en liten hund, en valp, og portretter av retriever, schæfer og spisshund.',
      },
      {
        sporsmal: 'Finnes det en tegning av min hunderase?',
        svar: 'Vi har retriever (labrador og golden), schæfer, dachs og spisshund (husky og elghund), og en liten hund som passer cavalier og spaniel. Finner du ikke rasen, passer de rolige hundetegningene de fleste, eller du kan laste opp din egen tegning.',
      },
      {
        sporsmal: 'Hva kan jeg gi til noen som har mistet hunden sin?',
        svar: 'Et minneskilt med hundens navn er en stille gave som blir stående. Vi kan sende det rett til mottakeren, eller du kan gi et gavekort så de lager det selv.',
      },
    ],
  },
  {
    slug: 'kanin',
    navn: 'Kanin',
    dyr: 'kanin',
    eyebrow: 'Minneskilt · kanin',
    tittel: 'Til minne om kaninen.',
    ingress:
      'Velg kaninen som sitter med ørene opp, eller vedderen som ligger med hengeører. Skriv navnet og årene, og se skiltet før vi lager det.',
    seoTittel: 'Minneskilt til kanin – med tegning og navn | Minio',
    beskrivelse:
      'Minneskilt i tre til kaninen din, med tegning av kanin, navn og datoer gravert inn. Se skiltet før vi lager det. Står på en fot.',
    nokkelord: 'minneskilt kanin, minne kanin, minneplate kanin, minnesmerke kanin, kanin død minne, minnegave kanin',
    faq: [
      {
        sporsmal: 'Har dere tegning av kanin med hengeører?',
        svar: 'Ja. Vi har en kanin som sitter med ørene opp, og en vedder som ligger med hengeører.',
      },
    ],
  },
  {
    slug: 'marsvin',
    navn: 'Marsvin',
    dyr: 'marsvin',
    eyebrow: 'Minneskilt · marsvin',
    tittel: 'Til minne om marsvinet.',
    ingress:
      'Et marsvin som ligger og hviler, eller to ved siden av hverandre – de lever jo ofte i par. Skriv navnet, eller begge navnene, og se skiltet før vi lager det.',
    seoTittel: 'Minneskilt til marsvin – med tegning og navn | Minio',
    beskrivelse:
      'Minneskilt i tre til marsvinet ditt, med tegning, navn og datoer gravert inn. Også med to marsvin og to navn. Står på en fot.',
    nokkelord: 'minneskilt marsvin, minne marsvin, minneplate marsvin, marsvin død minne, minnegave marsvin',
    faq: [
      {
        sporsmal: 'Kan det stå to navn på skiltet?',
        svar: 'Ja. Skriv begge navnene på navnelinja, for eksempel «Nøtti og Bamse», og velg tegningen med to marsvin. Datoene kan stå på linja under.',
      },
    ],
  },
  {
    slug: 'fugl',
    navn: 'Fugl',
    dyr: 'fugl',
    eyebrow: 'Minneskilt · fugl',
    tittel: 'Til minne om fuglen.',
    ingress:
      'Undulat på en gren, en liten sangfugl på en kvist, eller kakadue i profil. Skriv navnet og årene, og se skiltet før vi lager det.',
    seoTittel: 'Minneskilt til fugl og undulat – med navn | Minio',
    beskrivelse:
      'Minneskilt i tre til undulat, kanari eller papegøye, med tegning, navn og datoer gravert inn. Se skiltet før vi lager det.',
    nokkelord: 'minneskilt fugl, minneskilt undulat, minne undulat, minne papegøye, minne kanari, fugl død minne',
    faq: [
      {
        sporsmal: 'Hvilke fugler har dere tegninger av?',
        svar: 'Undulat på en gren, en sangfugl som passer kanari og andre småfugler, og en kakadue som også passer andre papegøyer.',
      },
    ],
  },
  {
    slug: 'hest',
    navn: 'Hest',
    dyr: 'hest',
    eyebrow: 'Minneskilt · hest',
    tittel: 'Til minne om hesten.',
    ingress:
      'Et hestehode med manke, eller hoppe og føll mule mot mule. Skriv navnet og årene, og se skiltet før vi lager det.',
    seoTittel: 'Minneskilt til hest – med tegning og navn | Minio',
    beskrivelse:
      'Minneskilt i tre til hesten din, med tegning av hest, navn og datoer gravert inn. Se skiltet før vi lager det. Står på en fot.',
    nokkelord: 'minneskilt hest, minne hest, minneplate hest, minnesmerke hest, hest død minne, minnegave hest, minnegave hesteeier',
    faq: [
      {
        sporsmal: 'Kan skiltet henge i stallen?',
        svar: 'Det er laget for å stå inne, på en hylle eller i vinduskarmen, og står i en fot. Stallen er for fuktig og støvete for oljet tre over tid.',
      },
    ],
  },
  {
    slug: 'gave',
    navn: 'Gave',
    gave: true,
    eyebrow: 'Gave · når noen har mistet et kjæledyr',
    tittel: 'Når noen du kjenner har mistet dyret sitt.',
    ingress:
      'Det er vanskelig å vite hva man skal si. Et minneskilt med dyrets navn sier at du husker det også. Vi sender det rett til mottakeren, eller du gir et gavekort så de lager det selv når de er klare.',
    seoTittel: 'Gave til noen som har mistet et kjæledyr | Minio',
    beskrivelse:
      'Minneskilt med dyrets navn og tegning – en gave til noen som har mistet katten, hunden eller et annet kjæledyr. Sendes rett til mottakeren, eller som gavekort.',
    nokkelord:
      'gave til noen som har mistet kjæledyr, gave når hunden dør, gave når katten dør, sympatigave kjæledyr, minnegave, gave til noen som har mistet hunden sin, gave til noen som har mistet katten sin, kondolansegave',
    faq: [
      {
        sporsmal: 'Hva gir man til noen som har mistet et kjæledyr?',
        svar: 'Noe som viser at du husker dyret også. Et minneskilt med navnet og en tegning av dyret er en stille gave som blir stående – mange setter det ved et bilde eller i vinduskarmen.',
      },
      {
        sporsmal: 'Kan dere sende gaven rett til mottakeren?',
        svar: 'Ja. Velg «Send det ferdige minnet», skriv mottakerens adresse og en hilsen, så legger vi ved et kort. Det er ingen pris eller faktura i pakken – fakturaen går til deg.',
      },
      {
        sporsmal: 'Hva om jeg ikke vet navnet eller datoene?',
        svar: 'Gi et gavekort. Du får en kode og en lenke du kan sende eller skrive i et kort, og mottakeren velger tegning, navn og datoer selv. Gavekortet blir aktivt når fakturaen er betalt.',
      },
    ],
  },
]

export function minneSide(slug: string | undefined): MinneSide | null {
  return minneSider.find((s) => s.slug === (slug ?? '')) ?? null
}

/** Full adresse til en side. */
export const minneSti = (side: Pick<MinneSide, 'slug'>) => (side.slug ? `${MINNE_STI}/${side.slug}` : MINNE_STI)
