import styled from 'styled-components'
import { Link } from 'react-router-dom'
import Navbar from '../../../layout/Navbar'
import Footer from '../../../layout/Footer'
import ProductModal from '../../../shared/ProductModal/ProductModal'
import NewsletterModal from '../../../shared/NewsletterModal/NewsletterModal'
import PageTransition from '../../../shared/PageTransition'
import { useSEO } from '../../../../hooks/useSEO'
import { company } from '../../../../data/company'
import { Callout, DataTable, H3, Ol, P, Ul } from '../GuideArticleLayout'

const ACCENT = '#a8512c'
const SITE_URL = 'https://minio.no'

/**
 * Fakta her skal være identiske med designverktøyet
 * (src/designer/templates/arbeidsbenk.ts): nivåer, priser, mål og byggetid.
 */
const NIVAER = [
  {
    navn: 'Nybegynner',
    modell: 'Arbeidsbenk',
    pris: 249,
    std: '150 × 60 cm',
    tid: 'ca. 8 timer',
    vekt: 'ca. 57 kg',
    topp: 'To lag 18 mm kryssfiner limt sammen (36 mm)',
    understell: 'Alt i 2×4 (48 × 98) – skrudd og limt',
    utstyr: 'Hylle, benkeskrustikke som tilvalg',
  },
  {
    navn: 'Viderekommen',
    modell: 'Verkstedbenk',
    pris: 349,
    std: '180 × 62 cm',
    tid: 'ca. 14 timer',
    vekt: 'ca. 90 kg',
    topp: 'Laminert 2×4 på høykant (98 mm tykk)',
    understell: 'Doble bein, limt og skrudd med franske treskruer',
    utstyr: 'Én rad benkhakehull Ø20 mm og hylle',
  },
  {
    navn: 'Profesjonell',
    modell: 'Snekkerbenk',
    pris: 449,
    std: '210 × 62 cm',
    tid: 'ca. 32 timer',
    vekt: 'ca. 129 kg',
    topp: 'Laminert 2×4 på høykant (98 mm tykk)',
    understell: 'Doble bein, boltet med gjengestang M10 – kan tas fra hverandre',
    utstyr: 'For- og bakskrustikke, rutenett av benkhakehull, planke-støtte, skuffeseksjon og tvingestativ',
  },
]

/** Benkhøyde etter kroppshøyde – samme tabell som designverktøyet. */
const HOYDER = [
  { kropp: '160 cm', benk: '83 cm' },
  { kropp: '170 cm', benk: '88 cm' },
  { kropp: '180 cm', benk: '93 cm' },
  { kropp: '190 cm', benk: '98 cm' },
  { kropp: '200 cm', benk: '103 cm' },
]

/** Ofte stilte spørsmål – vises både på siden og som FAQPage-schema. */
const FAQ = [
  {
    q: 'Hvor høy bør en arbeidsbenk være?',
    a: 'En god tommelfingerregel er at benketoppen når omtrent til håndleddet når armen henger rett ned. For en person på 180 cm gir det ca. 93 cm. Til høvling og grovt arbeid er litt lavere bedre; til fint arbeid og montering kan den være litt høyere.',
  },
  {
    q: 'Hvor stor bør en arbeidsbenk være?',
    a: 'Til de fleste hjemmeverksteder passer en lengde på 150–210 cm og en dybde på 60–65 cm. Kortere enn 120 cm blir trangt for lange bord, og dypere enn ca. 80 cm gjør det vanskelig å nå innerst. I Minios designverktøy kan lengden velges fra 120 til 250 cm og dybden fra 48 til 82 cm.',
  },
  {
    q: 'Kan jeg bygge en arbeidsbenk av 2×4?',
    a: 'Ja. Alle tre nivåene i Minios designverktøy er bygd av vanlig høvlet konstruksjonsvirke 48 × 98 mm (2×4). Nybegynnerbenken har topp av to lag 18 mm kryssfiner, mens verkstedbenken og snekkerbenken har topp av 2×4 limt sammen på høykant – en tung, stiv og rimelig topp.',
  },
  {
    q: 'Hva er benkhakehull?',
    a: 'Benkhakehull er hull på Ø20 mm i benketoppen. Med benkhaker (korte pinner) i hullene og en skrustikke kan du spenne fast emner flatt på benken uten tvinger – praktisk når du høvler, pusser eller hogger. Hullene bores helt loddrett med en boreføring.',
  },
  {
    q: 'Hvor får jeg kjøpt materialer til en arbeidsbenk?',
    a: 'Alt fås hos vanlige byggevare- og jernvarekjeder som Byggmax, Maxbo, Biltema og Jula: høvlet konstruksjonsvirke 48 × 98 og 48 × 148, kryssfiner, trelim, skruer, gjengestang og skrustikke. Ingen planke er lengre enn 4,8 m, så alt kan fraktes på taket av en bil.',
  },
  {
    q: 'Hvor lang tid tar det å bygge en arbeidsbenk?',
    a: 'Regn med ca. 8 timer for en enkel benk i 2×4 og kryssfiner, ca. 14 timer for en verkstedbenk med laminert topp, og ca. 32 timer for en snekkerbenk med to skrustikker, skuffer og planke-støtte. Limingen av toppen tar tid fordi limet må herde mellom omgangene.',
  },
  {
    q: 'Finnes det tegninger og byggeplan for arbeidsbenk?',
    a: 'Ja. I Minios gratis 3D-designverktøy tegner du benken med egne mål og velger nivå. Monteringsheftet (PDF) har materialliste, kappliste og kappeplan, plateoppdeling, målsatte tegninger og illustrerte monteringssteg. Det koster 249 kr for nybegynner, 349 kr for viderekommen og 449 kr for profesjonell.',
  },
  {
    q: 'Passer en byggeplan for arbeidsbenk som gave?',
    a: 'Ja – en arbeidsbenk er et prosjekt mange drømmer om å bygge selv. Gi et Minio-gavekort, så kan mottakeren tegne sin egen benk og løse inn monteringsheftet. Et gavekort på 500 kr dekker alle tre nivåene.',
  },
]

const Header = styled.header`
  background: linear-gradient(180deg, #fff 0%, ${({ theme }) => theme.colors.lightBg} 100%);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  padding: 7rem 2rem 2.5rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 6rem 1.25rem 2rem;
  }
`

const Container = styled.div`
  max-width: 880px;
  margin: 0 auto;
`

const Breadcrumb = styled.nav`
  font-size: 0.85rem;
  color: #7a6f61;
  margin-bottom: 1.25rem;

  a {
    color: ${ACCENT};
    text-decoration: none;
    font-weight: 600;

    &:hover {
      text-decoration: underline;
    }
  }

  span {
    margin: 0 0.5rem;
    color: #bbb;
  }
`

const Eyebrow = styled.span`
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${ACCENT};
  margin-bottom: 0.75rem;
`

const Title = styled.h1`
  font-size: 2.6rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 1rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    font-size: 1.9rem;
  }
`

const Lead = styled.p`
  font-size: 1.22rem;
  line-height: 1.6;
  color: #4a4a4a;
  max-width: 64ch;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    font-size: 1.08rem;
  }
`

const FactsBar = styled.dl`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  margin-top: 2rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(0, 0, 0, 0.08);

  @media (max-width: ${({ theme }) => theme.breakpoints.smallMobile}) {
    grid-template-columns: repeat(2, 1fr);
    gap: 1.25rem;
  }

  div {
    min-width: 0;
  }

  dt {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #7a6f61;
    margin-bottom: 0.3rem;
  }

  dd {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.textDark};
  }
`

const Body = styled.section`
  padding: 2.75rem 2rem 4rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 2rem 1.25rem 3rem;
  }
`

const Figure = styled.figure`
  margin: 0 0 2.5rem;

  figcaption {
    margin-top: 0.6rem;
    font-size: 0.85rem;
    color: #7a6f61;
    text-align: center;
  }
`

const HeroImg = styled.img`
  width: 100%;
  height: auto;
  display: block;
  border-radius: 14px;
  border: 1px solid rgba(0, 0, 0, 0.08);
  background: ${({ theme }) => theme.colors.lightBg};
`

const Section = styled.section`
  & + & {
    margin-top: 2.75rem;
  }

  > h2 {
    font-size: 1.55rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.textDark};
    margin-bottom: 1rem;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1.35rem;
    }
  }
`

const Cta = styled.div`
  margin-top: 3rem;
  padding: 2rem;
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.darkBg};
  color: ${({ theme }) => theme.colors.textLight};
  text-align: center;

  h3 {
    font-size: 1.3rem;
    font-weight: 700;
    margin-bottom: 0.5rem;
  }

  p {
    color: rgba(255, 255, 255, 0.8);
    margin-bottom: 1.25rem;
    line-height: 1.55;
  }

  a {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.7rem 1.4rem;
    border-radius: ${({ theme }) => theme.borderRadius.pill};
    font-size: 0.95rem;
    font-weight: 600;
    text-decoration: none;
    background: ${ACCENT};
    color: #fff;
    transition: transform 0.2s ease;

    &:hover {
      transform: translateY(-1px);
    }
  }
`

export default function ArbeidsbenkPage() {
  const pageUrl = `${SITE_URL}/byggeguider/prosjekter/arbeidsbenk`
  const imageUrl = `${SITE_URL}/images/products/arbeidsbenk-3d.webp`

  useSEO({
    title: 'Bygge arbeidsbenk – mål, høyde og byggeplan i tre nivåer | Minio',
    description:
      'Slik bygger du arbeidsbenk av 2×4: riktig høyde og mål, materialer og fremgangsmåte – fra enkel benk til snekkerbenk med skrustikker og benkhakehull.',
    keywords:
      'bygge arbeidsbenk, arbeidsbenk 2x4, arbeidsbenk mål, arbeidsbenk høyde, snekkerbenk, høvelbenk, verkstedbenk, arbeidsbenk tegning, arbeidsbenk byggeplan, benkhaker, arbeidsbenk med skrustikke, laminert benkeplate',
    ogImage: '/images/products/arbeidsbenk-3d.webp',
    ogImageAlt: '3D-tegning av en snekkerbenk med laminert topp, to skrustikker, benkhakehull og skuffer',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        name: 'Bygge arbeidsbenk av 2×4',
        datePublished: '2026-12-20',
        dateModified: '2026-12-20',
        author: {
          '@type': 'Person',
          name: company.founder,
          jobTitle: company.founderTitle,
          url: `${SITE_URL}/handlaget-i-tre`,
        },
        inLanguage: 'nb-NO',
        description:
          'Byggeguide for en verkstedbenk med topp av laminert 2×4, doble bein, limt og skrudd understell, hylle og benkhakehull.',
        image: imageUrl,
        totalTime: 'PT14H',
        supply: [
          { '@type': 'HowToSupply', name: 'Høvlet konstruksjonsvirke 48 × 98 mm (2×4)' },
          { '@type': 'HowToSupply', name: 'Høvlet konstruksjonsvirke 48 × 148 mm til nedre liggere og sarg' },
          { '@type': 'HowToSupply', name: 'Høvlet bord 21 × 145 mm til hylla' },
          { '@type': 'HowToSupply', name: 'Trelim D3' },
          { '@type': 'HowToSupply', name: 'Franske treskruer 10 × 140 mm og 8 × 160 mm med skive' },
          { '@type': 'HowToSupply', name: 'Treskruer 5 × 90 mm' },
          { '@type': 'HowToSupply', name: 'Rundstav i bøk Ø20 mm til benkhaker' },
          { '@type': 'HowToSupply', name: 'Hardvoksolje til benketoppen' },
        ],
        tool: [
          { '@type': 'HowToTool', name: 'Kappsag eller sirkelsag med føring' },
          { '@type': 'HowToTool', name: 'Drill med bor Ø7, Ø11 og Ø20 mm' },
          { '@type': 'HowToTool', name: 'Minst 6 skrutvinger' },
          { '@type': 'HowToTool', name: 'Båndsliper, eksentersliper eller høvel' },
          { '@type': 'HowToTool', name: 'Vinkelhake, tommestokk og rettholt' },
        ],
        step: [
          { '@type': 'HowToStep', name: 'Kapp alle delene', text: 'Plukk de retteste bordene til toppen og kapp alle delene etter kapplista. Like deler kappes mot en stoppkloss så de blir like lange.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Lim beina', text: 'Hvert bein er to lag 48 × 98 limt og skrudd sammen.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Bygg gavlene', text: 'Lim og skru tverrliggerne mellom beina i hver ende med franske treskruer. Forbor Ø11 mm gjennom beinet og Ø7 mm i liggeren.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Reis understellet', text: 'Lim og skru langliggerne nede og sargen bak mellom gavlene, og mål diagonalene.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Lim benketoppen', text: 'Lim stavene sammen på høykant i omganger på 3–4 stykker, med årringene vekslende.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Plan og fest toppen', text: 'Slip eller høvle toppen plan, og fest den med franske treskruer gjennom tverrliggerne og sargen.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Bor benkhakehull', text: 'Bor hull på Ø20 mm helt loddrett med en boreføring, og kapp benkhaker av rundstaven.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Hylle og overflate', text: 'Monter hyllelister og hyllebord, og olje toppen med hardvoksolje.', url: `${pageUrl}#slik-bygger-du` },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Byggeguider', item: `${SITE_URL}/byggeguider` },
          { '@type': 'ListItem', position: 3, name: 'Arbeidsbenk', item: pageUrl },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        inLanguage: 'nb-NO',
        mainEntity: FAQ.map(({ q, a }) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      },
    ],
  })

  return (
    <>
      <Navbar />
      <PageTransition>
        <main>
          <Header>
            <Container>
              <Breadcrumb aria-label="Brødsmulesti">
                <Link to="/byggeguider">Byggeguider</Link>
                <span>›</span>
                Prosjekter
                <span>›</span>
                Arbeidsbenk
              </Breadcrumb>
              <Eyebrow>Prosjekt</Eyebrow>
              <Title>Arbeidsbenk</Title>
              <Lead>
                En solid arbeidsbenk er hjertet i ethvert verksted. Her finner du riktig høyde og mål,
                hvilke materialer du trenger og hvordan du bygger en stødig benk av vanlig 2×4 – i tre
                nivåer, fra en enkel benk du lager på en dag til en snekkerbenk med to skrustikker,
                benkhakehull og skuffer.
              </Lead>
              <FactsBar>
                <div>
                  <dt>Nivå</dt>
                  <dd>Nybegynner–profesjonell</dd>
                </div>
                <div>
                  <dt>Tid</dt>
                  <dd>8–32 timer</dd>
                </div>
                <div>
                  <dt>Materiale</dt>
                  <dd>2×4 og kryssfiner</dd>
                </div>
                <div>
                  <dt>Byggeplan</dt>
                  <dd>Fra 249 kr</dd>
                </div>
              </FactsBar>
            </Container>
          </Header>

          <Body>
            <Container>
              <Figure>
                <HeroImg
                  src="/images/products/arbeidsbenk-3d.webp"
                  alt="3D-tegning av en snekkerbenk med laminert topp, for- og bakskrustikke, benkhakehull, skuffer og tvingestativ"
                  width={1000}
                  height={700}
                />
                <figcaption>Snekkerbenken (profesjonell) tegnet i Minios 3D-designverktøy.</figcaption>
              </Figure>

              <Section>
                <h2>Tre nivåer – velg benken som passer deg</h2>
                <P>
                  Alle tre benkene bygges av høvlet konstruksjonsvirke 48 × 98 mm (2×4) som fås hos
                  vanlige byggevarehus. Forskjellen ligger i toppen, hvordan understellet settes
                  sammen og hvor mye utstyr benken har.
                </P>
                <DataTable>
                  <caption>Nivåene i Minios designverktøy (standardmål)</caption>
                  <thead>
                    <tr>
                      <th>Nivå</th>
                      <th>Topp</th>
                      <th>Understell</th>
                      <th>Utstyr</th>
                      <th>Tid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {NIVAER.map((n) => (
                      <tr key={n.navn}>
                        <td>
                          <strong>{n.navn}</strong>
                          <br />
                          {n.modell}, {n.std}
                        </td>
                        <td>{n.topp}</td>
                        <td>{n.understell}</td>
                        <td>{n.utstyr}</td>
                        <td>{n.tid}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <Callout variant="tip" title="Ny til bygging?">
                  Start med nybegynnerbenken: bare rette kapp, skruer og lim. Les gjerne{' '}
                  <Link to="/byggeguider/trevirke">Trevirke</Link> og{' '}
                  <Link to="/byggeguider/saging-og-sammenfoyning">Saging &amp; sammenføyning</Link> først.
                </Callout>
              </Section>

              <Section id="hoyde">
                <h2>Riktig høyde på arbeidsbenken</h2>
                <P>
                  Det viktigste målet er høyden. Benketoppen bør nå omtrent til håndleddet når armen
                  henger rett ned – da kan du både sage, høvle og skru uten å bøye ryggen. Tabellen er
                  den samme som designverktøyet bruker når du velger kroppshøyde.
                </P>
                <DataTable>
                  <caption>Benkhøyde etter kroppshøyde</caption>
                  <thead>
                    <tr>
                      <th>Kroppshøyde</th>
                      <th>Benkhøyde</th>
                    </tr>
                  </thead>
                  <tbody>
                    {HOYDER.map((h) => (
                      <tr key={h.kropp}>
                        <td>{h.kropp}</td>
                        <td>{h.benk}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <P>
                  Lengde og dybde avhenger av plassen: 150–210 cm lang og 60–65 cm dyp passer de fleste
                  garasjer og boder. Er benken mot en vegg, holder 60 cm; står den fritt, kan den gjerne
                  være dypere.
                </P>
              </Section>

              <Section>
                <h2>Materialer</h2>
                <P>
                  Mengdene under gjelder standardmålene. Tegner du benken i designverktøyet, regnes
                  materiallista, kapplista og kappeplanen ut for akkurat dine mål – og ingen planke er
                  lengre enn 4,8 m.
                </P>
                <DataTable>
                  <caption>Hovedmaterialer per nivå (standardmål)</caption>
                  <thead>
                    <tr>
                      <th>Materiale</th>
                      <th>Nybegynner</th>
                      <th>Viderekommen</th>
                      <th>Profesjonell</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Konstruksjonsvirke 48 × 98 mm, høvlet</td>
                      <td>5 lengder</td>
                      <td>8 lengder</td>
                      <td>9 lengder</td>
                    </tr>
                    <tr>
                      <td>Konstruksjonsvirke 48 × 148 mm, høvlet</td>
                      <td>–</td>
                      <td>1 lengde</td>
                      <td>2 lengder</td>
                    </tr>
                    <tr>
                      <td>Kryssfiner 122 × 244 cm</td>
                      <td>1 plate 18 mm</td>
                      <td>–</td>
                      <td>1 plate 18 mm + 1 plate 12 mm (skuffer)</td>
                    </tr>
                    <tr>
                      <td>Festemidler</td>
                      <td>Treskruer</td>
                      <td>Franske treskruer og treskruer</td>
                      <td>Gjengestang M10, mutre og skiver</td>
                    </tr>
                    <tr>
                      <td>Skrustikke</td>
                      <td>Benkeskrustikke (tilvalg)</td>
                      <td>–</td>
                      <td>2 snekkerskrustikker</td>
                    </tr>
                  </tbody>
                </DataTable>
                <Callout variant="tip" title="Hvor kjøper jeg?">
                  Alt fås hos vanlige byggevare- og jernvarekjeder som Byggmax, Maxbo, Biltema og Jula.
                  Plukk de retteste bordene uten vridning til toppen – sikt langs kanten før du kjøper.
                </Callout>
              </Section>

              <Section>
                <h2>Verktøy</h2>
                <Ul>
                  <li>Kappsag eller sirkelsag med føring</li>
                  <li>Drill med bits og bor (Ø7, Ø11 og Ø20 mm), gjerne boreføring til benkhakehullene</li>
                  <li>Minst 6 skrutvinger til limingen av toppen</li>
                  <li>Båndsliper, eksentersliper eller høvel og rettholt til å plane toppen</li>
                  <li>Vinkelhake, tommestokk og blyant</li>
                  <li>Vernebriller, hørselvern og støvmaske</li>
                </Ul>
              </Section>

              <Section id="slik-bygger-du">
                <h2>Slik bygger du en verkstedbenk</h2>
                <Callout variant="tip" title="Vil du ha illustrerte steg og kappeplan?">
                  Tegn benken i <Link to="/designverktoy/arbeidsbenk">3D-designverktøyet</Link> og last
                  ned et monteringshefte med deleoversikt, kappliste, kappeplan, målsatte tegninger og
                  illustrerte monteringssteg for akkurat dine mål. Under er hovedtrinnene for
                  verkstedbenken (viderekommen).
                </Callout>
                <Ol>
                  <li>
                    <strong>Kapp alle delene</strong>. Plukk de retteste bordene til toppen. Like deler
                    kappes mot en stoppkloss, så de blir helt like.
                  </li>
                  <li>
                    <strong>Lim beina</strong>. Hvert bein er to lag 48 × 98 limt og skrudd sammen
                    fra innsiden.
                  </li>
                  <li>
                    <strong>Bygg gavlene</strong>. Sett tverrliggerne mellom beina i hver ende. Bor Ø11
                    mm gjennom beinet, forbor Ø7 mm inn i enden av liggeren, smør lim og skru fast med
                    fransk treskrue og skive.
                  </li>
                  <li>
                    <strong>Reis understellet</strong>. Lim og skru langliggerne nede og sargen bak
                    under toppen på samme måte. Er diagonalene like lange, står understellet i vinkel.
                  </li>
                  <li>
                    <strong>Lim benketoppen</strong>. Lim stavene sammen på høykant i omganger på 3–4
                    stykker, med tvinger hver 25. cm. Snu annenhver stav, så årringene veksler og toppen
                    holder seg plan.
                  </li>
                  <li>
                    <strong>Plan og fest toppen</strong>. Skrap av limrester, slip eller høvle toppen
                    plan og kapp endene rette. Fest den med franske treskruer gjennom tverrliggerne og
                    sargen – bor avlange hull, så toppen kan arbeide med fukten.
                  </li>
                  <li>
                    <strong>Bor benkhakehull</strong> på Ø20 mm helt loddrett, og kapp benkhaker av en
                    rundstav i bøk.
                  </li>
                  <li>
                    <strong>Hylle og overflate</strong>. Monter hyllelistene og hyllebordene, og olje
                    toppen med hardvoksolje i to strøk.
                  </li>
                </Ol>
                <H3>Tips underveis</H3>
                <P>
                  Skru aldri i benkeflaten der du skal høvle eller bore benkhakehull – limet holder
                  toppen sammen. Etterstram skruer og bolter etter den første måneden.
                </P>
              </Section>

              <Section id="byggeplan">
                <h2>Monteringshefte og priser</h2>
                <P>
                  Å tegne benken i{' '}
                  <Link to="/designverktoy/arbeidsbenk">Minios 3D-designverktøy for arbeidsbenk</Link> er
                  gratis. Velg nivå, mål og kroppshøyde, og legg til tilvalg rett på modellen. Når du er
                  fornøyd, kan du kjøpe et monteringshefte (PDF) tilpasset akkurat din benk:
                </P>
                <Ul>
                  {NIVAER.map((n) => (
                    <li key={n.navn}>
                      <strong>
                        {n.navn} ({n.modell}) – {n.pris} kr
                      </strong>
                      : {n.utstyr.charAt(0).toLowerCase() + n.utstyr.slice(1)}.
                    </li>
                  ))}
                </Ul>
                <P>
                  Heftet har materialliste med lengder å kjøpe, kappliste og kappeplan, plateoppdeling
                  for kryssfineren, målsatte tegninger og illustrerte monteringssteg. Vil du gi bort
                  prosjektet, passer et <Link to="/gavekort?gave=snekkerbenk">gavekort</Link> – 500 kr dekker alle tre
                  nivåene.
                </P>
              </Section>

              <Section>
                <h2>Ofte stilte spørsmål</h2>
                {FAQ.map(({ q, a }) => (
                  <div key={q}>
                    <H3>{q}</H3>
                    <P>{a}</P>
                  </div>
                ))}
              </Section>

              <Cta>
                <h3>Tegn din egen arbeidsbenk</h3>
                <p>Tre nivåer fra nybegynner til profesjonell – gratis å tegne, med monteringshefte fra 249 kr.</p>
                <Link to="/designverktoy/arbeidsbenk">Åpne designverktøyet</Link>
              </Cta>
            </Container>
          </Body>
        </main>
      </PageTransition>
      <Footer />
      <ProductModal />
      <NewsletterModal />
    </>
  )
}
