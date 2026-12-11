/**
 * Anledningssidene under /gravering/<slug> – én fast side per gaveanledning.
 *
 * Hvorfor egne sider: /gravering bytter fokus gjennom året (se
 * graveringKalender.ts), men søkemotorer og KI-svar (ChatGPT, Perplexity,
 * Googles AI-oversikt) rangerer og siterer sider som svarer presist på ett
 * spørsmål, på samme adresse, hele året. «Konfirmasjonsgave med navn» skal ha
 * en side som handler om nettopp det – også i oktober, når den bygges opp.
 *
 * Teksten her er derfor tidløs: fristene står som regler («14 dager før»),
 * ikke som datoer. Den konkrete datoen for neste gang regnes ut på siden.
 *
 * Produktene, tekstideene og periodene hentes fra gavekalenderen, så det er
 * bare ett sted å endre dem. Sitemap og prerendring plukker opp nye sider
 * automatisk (scripts/generate-sitemap.mjs leser `slug:` herfra).
 *
 * Nevn bare produkter som faktisk er i salg – sidene lover ikke noe vi ikke
 * leverer.
 */
import { synligeProdukter, type GraveringProdukt } from './gravering'
import { anledningMedId, LEVERINGSDAGER, STANDARD, type GaveAnledning } from './graveringKalender'

/** Datoen innholdet sist ble endret – flytt den når teksten faktisk endres. */
export const GAVESIDER_OPPDATERT = '2026-12-11'

export interface GaveSide {
  slug: string
  /** Anledningen i gavekalenderen siden hører til. */
  anledning: string
  /** Kort navn i lenker og brødsmuler. */
  navn: string
  eyebrow: string
  /** H1 – søkeordet først. */
  tittel: string
  ingress: string
  /** Når anledningen er, og når man bør bestille – tidløst formulert. */
  nar: string
  title: string
  description: string
  faq: Array<{ sporsmal: string; svar: string }>
  /** Delingsbilde (1200 × 630). */
  bilde?: string
  /** Hovedknappen i toppen, hvis den ikke skal gå rett til designverktøyet. */
  handling?: { tekst: string; til: string }
  /** Siden beskriver en tjeneste for bedrifter – gir Service-markup med bedrift som målgruppe. */
  bedrift?: boolean
  /** Bruksområder som egne avsnitt (bedriftssiden: julegaver, kundegaver, jubileum …). */
  bruk?: Array<{ tittel: string; tekst: string }>
}

const LEVERING = `Regn med rundt ${LEVERINGSDAGER} dager fra bestilling til gaven er framme: 7–10 virkedager for korrektur og gravering, pluss frakt.`

export const GAVESIDER: GaveSide[] = [
  {
    slug: 'julegave',
    anledning: 'jul',
    navn: 'Julegave',
    eyebrow: 'Gravering · jul',
    tittel: 'Julegave med gravering – med navnet på.',
    ingress:
      'Skjærefjøl i bøk, pregekjevle til pepperkakene eller drikkeflaske med navn. Du tegner gaven ferdig i nettleseren og ser nøyaktig hva du får – vi graverer den i verkstedet på Lillehammer og sender den hjem.',
    nar: `Bestill senest rundt 10. desember for å være trygg på at gaven er framme til jul. ${LEVERING} Etter fristen kan du gi gaven som gavekort – mottakeren designer den selv etter jul.`,
    title: 'Julegave med gravering – fjøl, kjevle og flaske | Minio',
    description:
      'Personlig julegave med navn: gravert skjærefjøl i bøk, pregekjevle til pepperkakene eller drikkeflaske. Design den selv – gravert i Lillehammer. Bestill innen 10. desember.',
    bilde: '/images/featured/gravering-deling.webp',
    faq: [
      {
        sporsmal: 'Når må jeg bestille for at julegaven skal rekke jul?',
        svar: `Bestill senest rundt 10. desember. ${LEVERING}`,
      },
      {
        sporsmal: 'Hva er en fin personlig julegave til mamma eller pappa?',
        svar: 'En skjærefjøl i bøk med familienavnet, eller et pregekjevle som preger mønster i pepperkakedeigen. Begge brukes hver dag i desember og blir stående framme resten av året.',
      },
      {
        sporsmal: 'Hva gjør jeg hvis jeg er for sent ute?',
        svar: 'Velg gavekort i designverktøyet. Du får en kode med en gang som du kan gi bort, og mottakeren designer gaven selv etter jul.',
      },
      {
        sporsmal: 'Kan vi bestille julegaver til hele firmaet?',
        svar: 'Ja. Lim inn en navneliste i designverktøyet, så får hver gave sitt eget navn. Logo kan lastes opp som eget motiv. Store opplag bør bestilles i september eller oktober.',
      },
    ],
  },
  {
    slug: 'nyttarsgave',
    anledning: 'nyttar',
    navn: 'Nyttårsgave',
    eyebrow: 'Gravering · nyttår',
    tittel: 'Nyttårsgave og vertinnegave – gravert med navn.',
    ingress:
      'En drikkeflaske med navn til nyttårsforsettet, eller en skjærefjøl som takk til vertskapet. Har du fått gavekort til jul, løser du det inn her og designer gaven selv.',
    nar: `Nyttårsgaver bestilles gjerne i romjula og sendes i januar. ${LEVERING}`,
    title: 'Nyttårsgave med gravering – flaske og fjøl med navn | Minio',
    description:
      'Nyttårsgave eller vertinnegave med navn: gravert drikkeflaske til nyttårsforsettet eller skjærefjøl i bøk. Løs inn gavekortet fra jul og design gaven selv.',
    faq: [
      {
        sporsmal: 'Kan jeg løse inn et gavekort fra jul?',
        svar: 'Ja. Skriv inn koden når du bestiller i designverktøyet, så designer du gaven selv. Vi graverer og sender den i januar.',
      },
      {
        sporsmal: 'Hva er en fin vertinnegave til nyttårsaften?',
        svar: 'En skjærefjøl i bøk med vertskapets navn eller årstallet. Den brukes til ost og spekemat samme kveld, og blir stående som et minne etterpå.',
      },
      {
        sporsmal: 'Hvor lang tid tar det?',
        svar: LEVERING,
      },
    ],
  },
  {
    slug: 'morsdagsgave',
    anledning: 'morsdag',
    navn: 'Morsdagsgave',
    eyebrow: 'Gravering · morsdag',
    tittel: 'Morsdagsgave med navn – gravert til mamma.',
    ingress:
      'En skjærefjøl, et pregekjevle eller en drikkeflaske med en hilsen hun ser hver dag. Du skriver teksten og ser gaven ferdig før vi graverer den.',
    nar: `Morsdag i Norge er andre søndag i februar. Bestill senest to uker før, så rekker den fram. ${LEVERING}`,
    title: 'Morsdagsgave med gravering – fjøl, kjevle og flaske | Minio',
    description:
      'Personlig morsdagsgave med navn: gravert skjærefjøl i bøk, pregekjevle eller drikkeflaske. Morsdag er andre søndag i februar – bestill to uker før.',
    faq: [
      {
        sporsmal: 'Når er morsdag i Norge?',
        svar: 'Morsdag i Norge er andre søndag i februar. Den flytter seg litt fra år til år, men ligger alltid mellom 8. og 14. februar.',
      },
      {
        sporsmal: 'Når må jeg bestille morsdagsgaven?',
        svar: `Senest to uker før morsdag. ${LEVERING}`,
      },
      {
        sporsmal: 'Hva kan jeg skrive på en morsdagsgave?',
        svar: 'Kort og personlig fungerer best: «Verdens beste mamma», «Mormors kjøkken» eller barnas navn. Du ser teksten på gaven før du bestiller.',
      },
      {
        sporsmal: 'Passer den også som valentinsgave?',
        svar: 'Ja. Initialer i et hjerte eller datoen dere møttes er populært. Valentinsdagen er 14. februar, samme uke som morsdag.',
      },
    ],
  },
  {
    slug: 'hyttegave',
    anledning: 'paske',
    navn: 'Hyttegave',
    eyebrow: 'Gravering · påske og hytte',
    tittel: 'Hyttegave og vertinnegave – med hyttenavnet på.',
    ingress:
      'En skjærefjøl med hyttenavnet til påskelunsjen, eller drikkeflasker med navn til skituren. En gravert gave til vertskapet blir stående på hytta i mange år.',
    nar: `Til påske: bestill senest to uker før skjærtorsdag. ${LEVERING}`,
    title: 'Hyttegave med gravering – fjøl med hyttenavn | Minio',
    description:
      'Hyttegave og vertinnegave med navn: skjærefjøl i bøk med hyttenavnet, eller gravert drikkeflaske til skituren. Design den selv – gravert i Lillehammer.',
    faq: [
      {
        sporsmal: 'Hva er en fin vertinnegave til hytta?',
        svar: 'En skjærefjøl i bøk med hyttenavnet eller familienavnet. Den brukes til lunsj og spekemat, og blir stående på hytta.',
      },
      {
        sporsmal: 'Når må jeg bestille før påske?',
        svar: `Senest to uker før skjærtorsdag. ${LEVERING}`,
      },
      {
        sporsmal: 'Kan alle i familien få hver sin flaske?',
        svar: 'Ja. Lim inn navnene i designverktøyet, ett per linje, så får hver flaske sitt eget navn.',
      },
    ],
  },
  {
    slug: 'konfirmasjonsgave',
    anledning: 'konfirmasjon',
    navn: 'Konfirmasjonsgave',
    eyebrow: 'Gravering · konfirmasjon og dåp',
    tittel: 'Konfirmasjonsgave med navn – gravert til konfirmanten.',
    ingress:
      'Navn og dato på noe konfirmanten faktisk tar med seg videre: skjærefjøla og kjevla til den første egne leiligheten, eller drikkeflaska som aldri blir forvekslet. Passer like godt til dåp og navnefest.',
    nar: `Konfirmasjonene er i hovedsak i april, mai og juni. Bestill senest to uker før – gjerne tidligere i mai, når mange bestiller samtidig. ${LEVERING}`,
    title: 'Konfirmasjonsgave med navn – gravert fjøl og flaske | Minio',
    description:
      'Personlig konfirmasjonsgave med navn og dato: gravert skjærefjøl i bøk, pregekjevle eller drikkeflaske. Også til dåp og navnefest. Bestill to uker før.',
    faq: [
      {
        sporsmal: 'Hva er en fin konfirmasjonsgave med navn?',
        svar: 'Noe konfirmanten bruker etter at hen flytter hjemmefra: en skjærefjøl i bøk med navn og dato, eller en drikkeflaske med navn til trening og tur. Fjøl og flaske sammen er et populært sett.',
      },
      {
        sporsmal: 'Når må jeg bestille konfirmasjonsgaven?',
        svar: `Senest to uker før konfirmasjonen. ${LEVERING}`,
      },
      {
        sporsmal: 'Hva skriver man på en konfirmasjonsgave?',
        svar: 'Navnet og datoen er vanligst, gjerne med «Konfirmert» og årstallet. Et kort ord eller en bibelreferanse fungerer også.',
      },
      {
        sporsmal: 'Passer det som dåpsgave?',
        svar: 'Ja. Barnets navn og dåpsdato på en skjærefjøl er en gave familien tar vare på. Du tegner den ferdig på samme måte.',
      },
    ],
  },
  {
    slug: 'laerergave',
    anledning: 'skoleslutt',
    navn: 'Lærergave',
    eyebrow: 'Gravering · skoleslutt',
    tittel: 'Lærergave med gravering – fra hele klassen.',
    ingress:
      'En felles gave fra klassen: skjærefjøl med en takk og klassens navn, eller en drikkeflaske til læreren som alltid er ute. Klassekontakten bestiller på to minutter.',
    nar: `Skoleåret slutter rundt 20. juni. Bestill senest to uker før siste skoledag. ${LEVERING}`,
    title: 'Lærergave med gravering – fjøl og flaske fra klassen | Minio',
    description:
      'Felles lærergave til skoleslutt: gravert skjærefjøl i bøk eller drikkeflaske med en takk fra klassen. Bestill senest to uker før siste skoledag.',
    faq: [
      {
        sporsmal: 'Hva er en fin felles lærergave?',
        svar: 'En skjærefjøl med «Takk for et fantastisk år» og klassens navn. Den er personlig uten å bli privat, og lærere får sjelden noe som varer.',
      },
      {
        sporsmal: 'Når må lærergaven bestilles?',
        svar: `Senest to uker før siste skoledag. ${LEVERING}`,
      },
      {
        sporsmal: 'Kan barnas navn stå på gaven?',
        svar: 'Ja, så lenge det får plass. Designverktøyet viser teksten i riktig størrelse på emnet, så du ser om det blir for smått før du bestiller.',
      },
    ],
  },
  {
    slug: 'bryllupsgave',
    anledning: 'bryllup',
    navn: 'Bryllupsgave',
    eyebrow: 'Gravering · bryllup',
    tittel: 'Bryllupsgave med navn og dato – gravert.',
    ingress:
      'Brudeparets navn og bryllupsdatoen på en skjærefjøl som skal stå framme i mange år. Et gravert minne fra dagen, ikke enda en ting på ønskelista. Passer også til bryllupsdag og jubileum.',
    nar: `De fleste bryllupene i Norge er fra mai til september. Bestill senest to uker før. ${LEVERING}`,
    title: 'Bryllupsgave med gravering – navn og dato på fjøl | Minio',
    description:
      'Personlig bryllupsgave med brudeparets navn og dato: gravert skjærefjøl i bøk eller pregekjevle. Også til bryllupsdag og jubileum. Bestill to uker før.',
    faq: [
      {
        sporsmal: 'Hva er en personlig bryllupsgave?',
        svar: 'Brudeparets navn og bryllupsdatoen på noe de bruker sammen, som en skjærefjøl i bøk. Den blir et minne fra dagen hver gang den tas fram.',
      },
      {
        sporsmal: 'Når må jeg bestille bryllupsgaven?',
        svar: `Senest to uker før bryllupet. ${LEVERING}`,
      },
      {
        sporsmal: 'Hva er tradisjonell gave til bryllupsdagen?',
        svar: 'Femte bryllupsdag er tre-bryllup, så en gravert skjærefjøl i tre passer perfekt. Skriv navnene og datoen dere giftet dere.',
      },
    ],
  },
  {
    slug: 'innflyttingsgave',
    anledning: 'studiestart',
    navn: 'Innflyttingsgave',
    eyebrow: 'Gravering · innflytting',
    tittel: 'Innflyttingsgave med navn – til det nye kjøkkenet.',
    ingress:
      'Første leilighet, nytt hus eller studiestart: en skjærefjøl med familienavnet eller adressen, en drikkeflaske til forelesningene og et kjevle til den første egne julebaksten.',
    nar: `Innflyttingsgaver passer hele året, men flest bestiller i august, når studentene flytter. ${LEVERING}`,
    title: 'Innflyttingsgave med gravering – fjøl med navn | Minio',
    description:
      'Innflyttingsgave med navn: gravert skjærefjøl i bøk med familienavnet eller adressen, drikkeflaske eller pregekjevle. Også til studiestart.',
    faq: [
      {
        sporsmal: 'Hva er en fin innflyttingsgave?',
        svar: 'Noe til kjøkkenet som blir stående: en skjærefjøl i bøk med familienavnet, adressen eller «Hjem, søte hjem» og årstallet.',
      },
      {
        sporsmal: 'Hva gir man til en som flytter hjemmefra?',
        svar: 'En skjærefjøl og et kjevle med navnet er en god start på det første egne kjøkkenet. En drikkeflaske med navn blir ikke forvekslet på skolen.',
      },
      {
        sporsmal: 'Hvor lang tid tar det?',
        svar: LEVERING,
      },
    ],
  },
  {
    slug: 'bedriftsgaver',
    anledning: 'bedrift',
    navn: 'Bedriftsgaver',
    eyebrow: 'Gravering · bedrift',
    tittel: 'Bedriftsgaver og firmagaver med logo.',
    ingress:
      'Gaver til ansatte og kunder med firmalogoen og hver mottakers navn: skjærefjøl i bøk eller drikkeflaske i stål, gravert i verkstedet på Lillehammer. Fra én gave til hele staben – lim inn navnelista, så får alle sin egen.',
    nar: `Bedriftsgaver bestilles hele året – til jul, jubileer, nyansatte og kunder. Til jul bør store opplag bestilles i september eller oktober. Mindre bestillinger går som vanlig: ${LEVERING.charAt(0).toLowerCase()}${LEVERING.slice(1)}`,
    title: 'Bedriftsgaver med logo – firmagaver til ansatte | Minio',
    description:
      'Bedriftsgaver og firmagaver med logo og navn: gravert skjærefjøl i bøk eller drikkeflaske. Julegaver til ansatte, kundegaver og jubileum. Faktura til bedriften.',
    handling: { tekst: 'Be om tilbud', til: '/kontakt?subject=Bedriftsgaver' },
    bedrift: true,
    bruk: [
      {
        tittel: 'Julegaver til ansatte',
        tekst: 'Logo og «Takk for innsatsen» på alle – og navnet til hver enkelt. En gave som brukes, ikke enda en ting med logo i en skuff.',
      },
      {
        tittel: 'Kundegaver',
        tekst: 'En gravert fjøl eller flaske til gode kunder og samarbeidspartnere. Blir stående framme, med logoen synlig.',
      },
      {
        tittel: 'Jubileum og avslutning',
        tekst: '«Takk for 10 år», «Takk for 25 år» eller en avskjedsgave med navn og årstall.',
      },
      {
        tittel: 'Velkomstgave til nyansatte',
        tekst: 'Drikkeflaske med logo og navn fra første dag – på kontoret, på tur og på jobbreiser.',
      },
    ],
    faq: [
      {
        sporsmal: 'Kan hver ansatt få sitt eget navn?',
        svar: 'Ja. Lim inn en navneliste i designverktøyet, ett navn per linje, så får hver gave sitt eget navn med samme logo og oppsett.',
      },
      {
        sporsmal: 'Kan dere gravere logoen vår?',
        svar: 'Ja. Last opp logoen som eget motiv i designverktøyet, helst som SVG, PDF eller høyoppløst PNG. Vi sjekker at den graverer godt og sender korrektur før vi starter.',
      },
      {
        sporsmal: 'Hvor mange gaver kan vi bestille?',
        svar: 'Fra én gave til hele staben. Skal dere ha mange, ta kontakt for et tilbud og en realistisk leveringsdato.',
      },
      {
        sporsmal: 'Når bør vi bestille julegavene til de ansatte?',
        svar: 'Store opplag bør bestilles i september eller oktober, så alt er klart i god tid før jul. Mindre bestillinger tar rundt to uker.',
      },
      {
        sporsmal: 'Får bedriften faktura?',
        svar: 'Ja. Ingenting betales ved bestilling – dere får korrektur først, og faktura når varene sendes.',
      },
      {
        sporsmal: 'Graverer dere på våre egne produkter?',
        svar: 'Ja. Har dere egne emner – flasker, krus, termoser, skilt eller lær – kan vi gravere logoen på dem. Ta kontakt, så finner vi ut av det.',
      },
    ],
  },
  {
    slug: 'farsdagsgave',
    anledning: 'farsdag',
    navn: 'Farsdagsgave',
    eyebrow: 'Gravering · farsdag',
    tittel: 'Farsdagsgave med navn – gravert til pappa.',
    ingress:
      'Skjærefjøla til grillen, drikkeflaska til jobben og turen, eller kjevla til den som baker. Gravert med en hilsen han ikke klarer å late som han ikke ser.',
    nar: `Farsdag i Norge er andre søndag i november. Bestill senest to uker før, så rekker den fram. ${LEVERING}`,
    title: 'Farsdagsgave med gravering – fjøl, flaske og kjevle | Minio',
    description:
      'Personlig farsdagsgave med navn: gravert skjærefjøl i bøk, drikkeflaske eller pregekjevle. Farsdag er andre søndag i november – bestill to uker før.',
    faq: [
      {
        sporsmal: 'Når er farsdag i Norge?',
        svar: 'Farsdag i Norge er andre søndag i november. Den ligger alltid mellom 8. og 14. november.',
      },
      {
        sporsmal: 'Når må jeg bestille farsdagsgaven?',
        svar: `Senest to uker før farsdag. ${LEVERING}`,
      },
      {
        sporsmal: 'Hva kan jeg skrive på en farsdagsgave?',
        svar: '«Verdens beste pappa», «Grillmester» eller barnas navn er populært. Du ser teksten på gaven før du bestiller.',
      },
    ],
  },
  {
    slug: 'bursdagsgave',
    anledning: STANDARD.id,
    navn: 'Bursdagsgave',
    eyebrow: 'Gravering · bursdag',
    tittel: 'Bursdagsgave med navn – gravert i tre og stål.',
    ingress:
      'Til 30-, 50- eller 70-årsdagen: en skjærefjøl i bøk, et pregekjevle eller en drikkeflaske med navnet og en hilsen. Du tegner gaven ferdig selv og ser nøyaktig hva du får.',
    nar: `Bestill senest to uker før bursdagen. ${LEVERING} Er det for sent, kan du gi den som gavekort.`,
    title: 'Bursdagsgave med navn – gravert fjøl, kjevle og flaske | Minio',
    description:
      'Personlig bursdagsgave med navn: gravert skjærefjøl i bøk, pregekjevle eller drikkeflaske. Til runde dager og vanlige bursdager. Design den selv.',
    faq: [
      {
        sporsmal: 'Hva er en personlig bursdagsgave?',
        svar: 'En gave med navnet og en hilsen gravert inn, som en skjærefjøl i bøk eller en drikkeflaske. Den blir brukt hver dag, ikke lagt i en skuff.',
      },
      {
        sporsmal: 'Når må jeg bestille?',
        svar: `Senest to uker før bursdagen. ${LEVERING}`,
      },
      {
        sporsmal: 'Hva hvis jeg er for sent ute?',
        svar: 'Velg gavekort i designverktøyet. Du får koden med en gang, og bursdagsbarnet designer gaven selv.',
      },
    ],
  },
]

export function gaveSide(slug: string | undefined): GaveSide | null {
  return GAVESIDER.find((s) => s.slug === slug) ?? null
}

/** Siden som hører til en anledning i kalenderen, hvis den har en. */
export function gaveSideFor(anledningId: string): GaveSide | null {
  return GAVESIDER.find((s) => s.anledning === anledningId) ?? null
}

export function anledningFor(side: GaveSide): GaveAnledning {
  return anledningMedId(side.anledning) ?? STANDARD
}

/** Produktene anledningen løfter fram – bare de som faktisk er i salg. */
export function produkterISalg(a: GaveAnledning): GraveringProdukt[] {
  const valgt = a.produkter
    .map((id) => synligeProdukter.find((p) => p.id === id))
    .filter((p): p is GraveringProdukt => Boolean(p))
  // Fyll på med resten av utvalget, så siden alltid viser alt vi selger.
  return [...valgt, ...synligeProdukter.filter((p) => !valgt.includes(p))]
}
