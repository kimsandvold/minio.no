import GuideArticleLayout, {
  Callout,
  DataTable,
  H3,
  Ol,
  P,
  Ul,
  type ArticleSection,
} from '../GuideArticleLayout'

/*
 * Konstruksjonen følger varmepumpehus-malen i designverktøyet
 * (src/designer/templates/varmepumpehus.ts): lekt 23×48 (36×48 forsterket),
 * laminerte hjørnebein, skrå spjeld kløyvd i 45°, pulttak med fall framover.
 * Endres malen, bør guiden følge etter.
 */

/** Vises på siden og går ut som FAQPage-data – én kilde. */
const FAQ: Array<{ q: string; a: string }> = [
  {
    q: 'Hvor stort må varmepumpehuset være?',
    a: 'Mål utedelen med brakett eller stativ og rørene som går inn i veggen, og legg til klaringen monteringsanvisningen for varmepumpen krever. Som tommelfingerregel bør det være minst 10–15 cm klaring til viften. Det gir de innvendige målene.',
  },
  {
    q: 'Hvilket treslag bør jeg bruke?',
    a: 'Trykkimpregnert furu er det vanligste og tåler å stå ute uten behandling. Royalimpregnert, lerk og Kebony er alternativer hvis du vil ha et annet uttrykk. Bruk rustfrie A4-skruer uansett treslag.',
  },
  {
    q: 'Hvorfor skrå spjeld og ikke vanlige spiler?',
    a: 'Skrå spjeld slipper lufta gjennom, men skygger for regn og snø og skjuler varmepumpen bedre enn rette spiler med åpne mellomrom. Spjeldene monteres skrånende nedover og utover, så vannet renner av.',
  },
  {
    q: 'Skal varmepumpehuset ha bunn?',
    a: 'Nei. Varmepumpen lager avrimingsvann om vinteren, og det må renne fritt ned. En bunn samler vann og is.',
  },
  {
    q: 'Demper et varmepumpehus lyd?',
    a: 'Bare litt. Fronten og sidene må være åpne for lufta, så huset er først og fremst beskyttelse mot vær og slag. Plasseringen av varmepumpen betyr mer for lyden.',
  },
  {
    q: 'Hva koster materialene?',
    a: 'Det avhenger av mål, treslag og taktype. Tegn huset i Minios gratis designverktøy, så regnes materialliste og prisestimat ut for akkurat dine mål.',
  },
]

const sections: ArticleSection[] = [
  {
    id: 'kort-fortalt',
    heading: 'Kort fortalt',
    content: (
      <>
        <P>
          Et varmepumpehus er en åpen kasse i tre som står over utedelen av varmepumpen. Den har
          tak mot snø og is, og skrå spjeld foran og på sidene som slipper lufta gjennom. Hele
          huset kan bygges av vanlig lekt, så det er et overkommelig prosjekt for en
          hjemmesnekker. Med kapplista klar er det gjerne gjort på en helg.
        </P>
        <P>
          Guiden viser huset slik det er tegnet i Minios{' '}
          <a href="/designverktoy/varmepumpehus">designverktøy for varmepumpehus</a>: laminerte
          hjørnebein, spjeld kløyvd i 45° og pulttak med fall framover.
        </P>
        <Callout variant="tip" title="Tegn huset før du kjøper materialer">
          Legg inn dine mål i designverktøyet. Det er gratis, og du får materialliste, kappliste og
          målsatte tegninger for akkurat ditt hus. Du kan også kjøpe en{' '}
          <a href="/ferdige-design?modell=varmepumpehus">ferdig byggeplan som PDF</a>.
        </Callout>
      </>
    ),
  },
  {
    id: 'mal-og-klaring',
    heading: 'Mål og klaring',
    content: (
      <>
        <P>
          Det viktigste i hele prosjektet er at varmepumpen får nok luft. Kommer lufta som blåses
          ut rett tilbake inn i varmepumpen, går effekten ned og strømforbruket opp.
        </P>
        <Ul>
          <li><strong>Mål utedelen:</strong> bredde, høyde og dybde, med veggbrakett eller stativ og rørene inn i veggen.</li>
          <li><strong>Legg til klaring:</strong> monteringsanvisningen oppgir minsteavstand bak, på sidene, over og foran. Som tommelfingerregel bør det være minst 10–15 cm klaring til viften.</li>
          <li><strong>Fronten skal være åpen:</strong> spjeldene foran må aldri tettes, og ikke sett plater eller duk bak dem.</li>
          <li><strong>Ingen bunn:</strong> avrimingsvannet må kunne renne fritt ned.</li>
          <li><strong>Tenk service:</strong> installatøren skal komme til ved service og reparasjon.</li>
        </Ul>
        <Callout variant="warn" title="Monteringsanvisningen går foran">
          Kravene varierer mellom modeller. Står det noe annet i anvisningen for din varmepumpe enn
          i denne guiden, følger du anvisningen. Er du usikker, spør installatøren.
        </Callout>
      </>
    ),
  },
  {
    id: 'konstruksjonen',
    heading: 'Slik er huset bygd opp',
    content: (
      <>
        <Ul>
          <li><strong>Hjørnebein:</strong> to lekter limt og skrudd flate mot flate, litt forskjøvet, så spjeldene får en skulder å feste mot.</li>
          <li><strong>Såle:</strong> en bunnramme av lekt som binder beina sammen nede. Det er en ramme, ikke en bunn.</li>
          <li><strong>Spjeld:</strong> lekt kløyvd på skrå i 45°, så hver lekt blir til to kileformede blad. De monteres skrånende nedover og utover med noen centimeters luft imellom.</li>
          <li><strong>Stivere:</strong> en loddrett stiver bak spjeldene for hver påbegynte 60 cm, og en diagonalstiver på hver side.</li>
          <li><strong>Tak:</strong> pulttak med fall framover, på strekkere og tverrbord. Taket stikker litt ut foran, så vannet drypper klar av spjeldene.</li>
        </Ul>
        <P>
          Står huset under en takkant der snø og is faller ned, bør hele huset bygges av kraftigere
          lekt (36×48 i stedet for 23×48).
        </P>
      </>
    ),
  },
  {
    id: 'materialer',
    heading: 'Materialer og verktøy',
    content: (
      <>
        <DataTable>
          <caption>Materialer til et varmepumpehus – mengdene avhenger av målene</caption>
          <thead>
            <tr>
              <th>Del</th>
              <th>Materiale</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Hjørnebein, såle, strekkere</td><td>Lekt 23×48 mm (36×48 mm forsterket)</td></tr>
            <tr><td>Spjeld</td><td>Lekt 23×48 mm, kløyvd i 45°</td></tr>
            <tr><td>Stivere bak spjeldene</td><td>11×36 mm</td></tr>
            <tr><td>Tak</td><td>Faspanel eller over-/underligger 21×98 mm, eller takpapp på underlag</td></tr>
            <tr><td>Skruer</td><td>Rustfrie A4-skruer, og 6×80 mm gjennom bak-beina til veggen</td></tr>
            <tr><td>Lim</td><td>Utendørs trelim til hjørnebeina</td></tr>
          </tbody>
        </DataTable>
        <P>
          Verktøy: sirkelsag med skråstilt blad til kløyvingen (se{' '}
          <a href="/byggeguider/sirkelsag-dykksag-stikksag">sirkelsag, dykksag eller stikksag</a>),
          drill eller skrutrekker, vinkel, tommestokk og et par tvinger. Les om{' '}
          <a href="/byggeguider/syrefast-vs-galvanisert">syrefast eller galvanisert</a> hvis du er
          usikker på skruene.
        </P>
      </>
    ),
  },
  {
    id: 'steg-for-steg',
    heading: 'Steg for steg',
    content: (
      <>
        <Ol>
          <li>
            <H3>Kapp og kløyv spjeldene</H3>
            <P>
              Still sirkelsagbladet på 45° og kløyv lekta på langs. Hver lekt gir to spjeldblad.
              Kapp spjeldene til front og sider etter kapplista. Sidespjeldene kappes skrått øverst
              der de møter takfallet.
            </P>
          </li>
          <li>
            <H3>Lim hjørnebeina</H3>
            <P>
              Lim og skru to lekter flate mot flate for hvert hjørne, litt forskjøvet, så du får en
              skulder å feste spjeldene mot. Bak-beina er høyere enn front-beina, fordi taket faller
              framover.
            </P>
          </li>
          <li>
            <H3>Bygg sålen og reis beina</H3>
            <P>
              Skru sammen bunnrammen og fest beina i hjørnene. Kontroller at alt står i vinkel ved
              å måle diagonalene, som skal være like lange.
            </P>
          </li>
          <li>
            <H3>Monter stivere og spjeld</H3>
            <P>
              Sett inn de loddrette stiverne og diagonalstiverne. Monter spjeldene fra bunnen og
              opp, skrånende nedover og utover, med samme luftspalte hele veien. Forbor i endene, så
              spjeldene ikke sprekker.
            </P>
          </li>
          <li>
            <H3>Legg taket</H3>
            <P>
              Monter strekkerne og tverrbordene, og legg faspanel, over-/underligger eller takpapp.
              Ved lav takvinkel er takpapp tryggest, så vannet ikke blir stående.
            </P>
          </li>
          <li>
            <H3>Fest huset</H3>
            <P>
              Sett huset over varmepumpen og sjekk klaringen rundt hele utedelen. Et vegghengt hus
              skrus fast i veggen gjennom bak-beina.
            </P>
          </li>
        </Ol>
      </>
    ),
  },
  {
    id: 'overflate',
    heading: 'Overflatebehandling',
    content: (
      <>
        <P>
          Trykkimpregnert virke kan stå ubehandlet. Skal det beises eller males, la det tørke noen
          uker først. Velg gjerne en farge som går i ett med husveggen, så forsvinner varmepumpen
          nesten. Se <a href="/byggeguider/beis-olje-maling">beis, olje eller maling</a> for valg av
          produkt.
        </P>
      </>
    ),
  },
  {
    id: 'vanlige-feil',
    heading: 'Vanlige feil',
    content: (
      <Ul>
        <li><strong>For lite luft:</strong> huset bygges tett rundt varmepumpen, og lufta går i ring.</li>
        <li><strong>Tett front:</strong> plater, duk eller tette spiler foran utblåset.</li>
        <li><strong>Bunn i huset:</strong> avrimingsvannet fryser til is i stedet for å renne bort.</li>
        <li><strong>Spjeld som skråner feil vei:</strong> de skal skråne nedover og utover, ellers renner vannet inn.</li>
        <li><strong>Vanlige skruer:</strong> ruster og gir svarte striper i treverket. Bruk A4.</li>
      </Ul>
    ),
  },
  {
    id: 'sporsmal',
    heading: 'Spørsmål og svar',
    content: (
      <>
        {FAQ.map(({ q, a }) => (
          <div key={q}>
            <H3>{q}</H3>
            <P>{a}</P>
          </div>
        ))}
        <Callout variant="tip" title="Vil du heller ha det ferdig?">
          Minio lager også <a href="/produkter/varmepumpehus">varmepumpehus i tre etter mål</a>,
          vegghengt eller frittstående, med levering og montering fra Lillehammer.
        </Callout>
      </>
    ),
  },
]

export default function ByggeVarmepumpehusPage() {
  return (
    <GuideArticleLayout
      slug="bygge-varmepumpehus"
      readingTime="7 min"
      lead="Slik bygger du et varmepumpehus i tre selv – mål og klaring til viften, skrå spjeld som slipper ut lufta, pulttak mot snø og is, og montering steg for steg."
      sections={sections}
      faq={FAQ}
    />
  )
}
