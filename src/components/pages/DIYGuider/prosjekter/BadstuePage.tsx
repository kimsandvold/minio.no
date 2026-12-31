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
 * (src/designer/templates/badstue.ts og smahus/badstue.ts): modeller, priser,
 * mål, oppbygging og benkehøyder.
 */
const MODELLER = [
  { navn: 'Glød', type: 'Terrassebadstue', pris: 599, mal: 'ca. 190 × 210 cm', personer: '2–3 personer', star: 'På en eksisterende terrasse (liggende strøer)', ovn: 'El-ovn (anbefalt) eller vedovn' },
  { navn: 'Ly', type: 'Hagebadstue', pris: 799, mal: 'ca. 280 × 240 cm', personer: '4 personer', star: 'Frostsikre punktfundament i hagen', ovn: 'Vedovn med pipe eller el-ovn' },
  { navn: 'Tind', type: 'Badstue med saltak', pris: 799, mal: 'ca. 250 × 250 cm', personer: '3–4 personer', star: 'Frostsikre punktfundament i hagen', ovn: 'Vedovn med pipe eller el-ovn' },
  { navn: 'Utsyn', type: 'Panoramabadstue', pris: 799, mal: 'ca. 340 × 230 cm', personer: '5 personer', star: 'Frostsikre punktfundament i hagen', ovn: 'Vedovn med pipe eller el-ovn' },
  { navn: 'Lysning', type: 'Badstue med veranda', pris: 999, mal: 'ca. 400 × 240 cm', personer: '3–4 personer + veranda', star: 'Frostsikre punktfundament i hagen', ovn: 'Vedovn med pipe eller el-ovn' },
  { navn: 'Tun', type: 'Langhus med veranda', pris: 999, mal: 'ca. 400 × 240 cm', personer: '3–4 personer + veranda', star: 'Frostsikre punktfundament i hagen', ovn: 'Vedovn med pipe eller el-ovn' },
]

/** Veggoppbygging innenfra og ut – samme lag som modellen tegner. */
const LAG = [
  { lag: 'Badstuepanel 15 × 90 mm', hvorfor: 'Osp, termo-osp eller or. Stående, 10 mm over gulvet.' },
  { lag: 'Lekter 23 × 48 mm c/c 600', hvorfor: 'Luftespalte bak panelet – panelet tørker raskt.' },
  { lag: 'Aluminiumsfolie', hvorfor: 'Damp- og varmesperre. Blank side inn, alle skjøter tapes med alutape.' },
  { lag: '100 mm mineralull mellom stendere 48 × 98', hvorfor: 'Holder varmen – badstuen varmes raskere og bruker mindre ved/strøm.' },
  { lag: 'Vindsperre / UV-bestandig fasadeduk', hvorfor: 'Stopper vind. Bak spilekledning må duken tåle sol.' },
  { lag: 'Krysslekting 23 × 48 mm', hvorfor: 'Luftet kledning – fukt kan tørke ut bak kledningen.' },
  { lag: 'Kledning', hvorfor: 'Spiler 23 × 48, stående 19 × 98 eller tømmermannskledning.' },
]

/** Ofte stilte spørsmål – vises både på siden og som FAQPage-schema. */
const FAQ = [
  {
    q: 'Hvor stor bør en badstue være?',
    a: 'Regn med ca. 60 cm benkelengde per person. En terrassebadstue på ca. 190 × 210 cm gir plass til 2–3 personer, og en hagebadstue på ca. 280 × 240 cm til 4. Innvendig takhøyde på 2,0–2,2 m er nok: varmen samler seg under taket, og en for høy badstue blir tung å varme opp.',
  },
  {
    q: 'Hvor høyt skal badstuebenkene være?',
    a: 'Overbenken bør ligge ca. 1,0–1,2 m under himlingen, slik at du sitter i den varmeste lufta uten å slå hodet i taket – i Minios modeller er det 850–1000 mm over gulvet. Underbenken ligger ca. 44 cm lavere og fungerer som trinn og fotstøtte. Overbenken er 60 cm dyp, underbenken 45 cm.',
  },
  {
    q: 'Vedovn eller el-ovn i badstuen?',
    a: 'En vedovn gir myk varme og stemning, men trenger pipe gjennom taket, og et nytt ildsted skal meldes til kommunen før bruk. En el-ovn trenger ingen pipe, er enklere å styre og er det klare valget på en tre-terrasse – men den skal kobles til av elektriker på egen kurs.',
  },
  {
    q: 'Hvor stor ovn trenger badstuen?',
    a: 'Ovnen velges etter rommets volum. Glass varmes ikke opp som panel, så hver m² glass regnes som 1,2 m³ ekstra. En badstue på 6 m³ med 2 m² glass regnes altså som ca. 8,4 m³. Velg en ovn der dette ligger innenfor produsentens volumområde – typisk 6 kW for 5–8 m³ og 8 kW for 7–12 m³.',
  },
  {
    q: 'Må jeg søke om å bygge badstue?',
    a: 'En frittstående badstue under 15 m² BYA med mønehøyde under 4,5 m kan normalt bygges uten søknad hvis den står minst 1 m fra nabogrensen og andre bygninger (SAK10 § 4-1). Med vedovn gjelder brannkravene i TEK17, og ildstedet skal meldes til kommunen. Sjekk alltid reguleringsplanen for eiendommen.',
  },
  {
    q: 'Kan jeg sette en badstue på terrassen?',
    a: 'Ja, hvis terrassen tåler det. Badstuen med folk, ovn og snø på taket gir mye last på liten flate, så terrassen bør ha bjelker c/c ≤ 600 og solide fundamenter under. Minios terrassebadstue står på liggende strøer som fordeler lasten. El-ovn anbefales på en tre-terrasse.',
  },
  {
    q: 'Hvilket treverk skal jeg bruke inne i badstuen?',
    a: 'Osp er standard: det blir ikke glovarmt, skiller ikke ut kvae og er lyst og rolig. Termo-osp (varmebehandlet) gir et mørkt, moderne uttrykk, og or har en varm, rødlig tone. Bruk aldri lakk eller maling inne – bare badstueolje eller parafinolje på benkene.',
  },
  {
    q: 'Hva koster det å bygge en badstue selv?',
    a: 'Materialene til en isolert utebadstue koster typisk 70 000–135 000 kr, avhengig av størrelse, ovn og treslag. Ovn og pipesett utgjør ofte 15 000–20 000 kr av dette. Designverktøyet regner ut en veiledende materialliste med pris for akkurat dine mål. Byggeplanen koster 599, 799 eller 999 kr.',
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

export default function BadstuePage() {
  const pageUrl = `${SITE_URL}/byggeguider/prosjekter/badstue`
  const imageUrl = `${SITE_URL}/images/products/badstue-3d.webp`

  useSEO({
    title: 'Bygge badstue selv – mål, isolering, benker og ovn | Minio',
    description:
      'Slik bygger du utebadstue: riktige mål og benkehøyder, isolering med aluminiumsfolie, panel, ved- eller el-ovn, pipe og lufting. Terrasse-, hage- og verandabadstue.',
    keywords:
      'bygge badstue, bygge badstue selv, utebadstue, hagebadstue, terrassebadstue, badstue på terrassen, badstue mål, badstuebenk høyde, isolere badstue, aluminiumsfolie badstue, badstue vedovn, badstue el-ovn, badstue byggeplan, badstue tegning',
    ogImage: '/images/products/badstue-3d.webp',
    ogImageAlt: '3D-tegning av en moderne badstue med bratt saltak i sort stål, stående spiler, glassfront og overbygd veranda i gavlenden',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        name: 'Bygge utebadstue selv',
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
          'Byggeguide for en isolert utebadstue på punktfundament eller terrasse: stenderverk, pulttak eller saltak, luftet kledning, mineralull, aluminiumsfolie, badstuepanel, benker i to nivåer, ovn, pipe og ventilasjon.',
        image: imageUrl,
        supply: [
          { '@type': 'HowToSupply', name: 'Konstruksjonsvirke 48 × 98 mm C24' },
          { '@type': 'HowToSupply', name: 'Mineralull 100 mm' },
          { '@type': 'HowToSupply', name: 'Aluminiumsfolie for badstue og alutape' },
          { '@type': 'HowToSupply', name: 'Badstuepanel osp 15 × 90 mm' },
          { '@type': 'HowToSupply', name: 'Benkelister osp 28 × 90 mm' },
          { '@type': 'HowToSupply', name: 'Lekter 23 × 48 mm' },
          { '@type': 'HowToSupply', name: 'Vindsperre eller UV-bestandig fasadeduk' },
          { '@type': 'HowToSupply', name: 'Badstuovn (ved eller el) og badstustein' },
          { '@type': 'HowToSupply', name: 'Isolert stålpipe-sett for badstue (vedovn)' },
          { '@type': 'HowToSupply', name: 'Badstudør i herdet glass' },
        ],
        tool: [
          { '@type': 'HowToTool', name: 'Kappsag og sirkelsag' },
          { '@type': 'HowToTool', name: 'Drill og skrutrekker' },
          { '@type': 'HowToTool', name: 'Stiftemaskin' },
          { '@type': 'HowToTool', name: 'Vater, laser og vinkelhake' },
          { '@type': 'HowToTool', name: 'Dykkertpistol eller hammer og dykkertdor' },
        ],
        step: [
          { '@type': 'HowToStep', name: 'Fundament eller strøer', text: 'Støp frostsikre punktfundament, eller legg liggende strøer på en terrasse som tåler lasten.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Bjelkelag og gulv', text: 'Bygg bjelkelaget og legg gulvbord med 5 mm sprekk, så vann renner ut.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Stenderverk og tak', text: 'Reis veggene i 48 × 98, sett sperrene og tekk taket.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Vindsperre og luftet kledning', text: 'Stift vindsperre, skru krysslekting og kle veggene.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Pipe og elektrisk', text: 'Monter pipegjennomføringene, eller la elektrikeren trekke kabel til el-ovn og lys.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Isolasjon og aluminiumsfolie', text: 'Heng himlingsbjelker, legg 100 mm mineralull og stift aluminiumsfolie med tapede skjøter.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Lekter og panel', text: 'Skru lekter gjennom folien og panel himlingen først, så veggene.', url: `${pageUrl}#slik-bygger-du` },
          { '@type': 'HowToStep', name: 'Benker, ovn og ventiler', text: 'Bygg benkene i to nivåer, monter ovnen med rekkverk og sett inn ventilene.', url: `${pageUrl}#slik-bygger-du` },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Byggeguider', item: `${SITE_URL}/byggeguider` },
          { '@type': 'ListItem', position: 3, name: 'Badstue', item: pageUrl },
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
                Badstue
              </Breadcrumb>
              <Eyebrow>Prosjekt</Eyebrow>
              <Title>Bygge badstue selv</Title>
              <Lead>
                En egen badstue i hagen eller på terrassen er noe av det fineste du kan bygge. Her
                finner du riktige mål og benkehøyder, hvordan veggene isoleres og kles innvendig, valg
                av ved- eller el-ovn og hva du må passe på med pipe, lufting og regelverk.
              </Lead>
              <FactsBar>
                <div>
                  <dt>Nivå</dt>
                  <dd>Erfaren hobbysnekker</dd>
                </div>
                <div>
                  <dt>Størrelse</dt>
                  <dd>2–4 personer</dd>
                </div>
                <div>
                  <dt>Ovn</dt>
                  <dd>Ved eller el</dd>
                </div>
                <div>
                  <dt>Byggeplan</dt>
                  <dd>Fra 599 kr</dd>
                </div>
              </FactsBar>
            </Container>
          </Header>

          <Body>
            <Container>
              <Figure>
                <HeroImg
                  src="/images/products/badstue-3d.webp"
                  alt="3D-tegning av en moderne badstue med bratt saltak i sort stål, stående spiler, glassfront og overbygd veranda i gavlenden"
                  width={1000}
                  height={700}
                />
                <figcaption>Tun – langhus med veranda, tegnet i Minios 3D-designverktøy.</figcaption>
              </Figure>

              <Section>
                <h2>Seks moderne modeller</h2>
                <P>
                  Hver modell har sin egen arkitektur: Glød er en lys kube med flatt tak, Ly har pulttak
                  som løfter seg mot glassfronten, Tind har bratt saltak i sort stål, Utsyn har
                  panoramavindu foran benkene, og Lysning og Tun har overbygd veranda. Felles er
                  glass fra gulv til dørhøyde, stående spiler og lyst panel inne. Mål, ovn, panel,
                  kledning, tak og farge kan endres.
                </P>
                <DataTable>
                  <caption>Modellene i Minios designverktøy (standardmål)</caption>
                  <thead>
                    <tr>
                      <th>Modell</th>
                      <th>Størrelse</th>
                      <th>Står på</th>
                      <th>Ovn</th>
                      <th>Byggeplan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MODELLER.map((m) => (
                      <tr key={m.navn}>
                        <td>
                          <strong>{m.navn}</strong>
                          <br />
                          {m.type}
                        </td>
                        <td>
                          {m.mal}
                          <br />
                          {m.personer}
                        </td>
                        <td>{m.star}</td>
                        <td>{m.ovn}</td>
                        <td>{m.pris} kr</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              </Section>

              <Section id="mal">
                <h2>Mål og benkehøyder</h2>
                <P>
                  Varmen samler seg under taket, så det viktigste målet er avstanden fra overbenken
                  til himlingen: ca. 1,0–1,2 m. Med vegghøyde 230–240 cm blir det ca. 2,0–2,2 m under
                  himlingen innvendig, og overbenken legges 850–1000 mm over gulvet.
                </P>
                <Ul>
                  <li>Overbenk: 60 cm dyp, ca. 85–100 cm over gulvet</li>
                  <li>Underbenk: 45 cm dyp, ca. 44 cm lavere – trinn og fotstøtte</li>
                  <li>Ca. 60 cm benkelengde per person</li>
                  <li>Ryggstø 40–55 mm ut fra panelet, så lufta sirkulerer bak ryggen</li>
                  <li>Badstudør 7 × 19 (ca. 70 × 190 cm) som slår utover og ikke har lås</li>
                </Ul>
              </Section>

              <Section id="isolering">
                <h2>Isolering og innvendig kledning</h2>
                <P>
                  En utebadstue bør isoleres som et lite hus – da blir den varm på kort tid og holder
                  varmen. Veggene bygges slik, innenfra og ut (SINTEF Byggforsk 553.151):
                </P>
                <DataTable>
                  <caption>Veggoppbygging i det varme rommet</caption>
                  <thead>
                    <tr>
                      <th>Lag</th>
                      <th>Hvorfor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LAG.map((l) => (
                      <tr key={l.lag}>
                        <td>{l.lag}</td>
                        <td>{l.hvorfor}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <P>
                  Himlingen bygges på samme måte, med himlingsbjelker 48 × 98 c/c ≤ 600 under
                  toppsvillen og et kaldt, luftet tak over. Gulvet kan være uisolert med sprekk mellom
                  bordene: vann renner rett ut, og varmen holdes oppe der benkene er.
                </P>
                <Callout variant="tip" title="Aluminiumsfolien må være helt tett">
                  Tape alle skjøter, hjørner og gjennomføringer med alutape, og la folien gå 100 mm inn
                  på himlingen. Lekk i folien gir fukt i isolasjonen og råte.
                </Callout>
              </Section>

              <Section id="ovn">
                <h2>Ovn, pipe og lufting</h2>
                <H3>Vedovn</H3>
                <P>
                  Velg en CE-merket badstuovn som passer rommets volum, og følg ovnens
                  sikkerhetsavstander nøyaktig. Bruk et komplett pipesett for badstue med himlings- og
                  takgjennomføring. Pipa skal stå minst 800 mm over takflaten og ha gnistfanger. Legg
                  en ildfast gulvplate under ovnen og strålingsvern på veggen. Et nytt ildsted skal
                  meldes til kommunen før det tas i bruk.
                </P>
                <H3>El-ovn</H3>
                <P>
                  En el-ovn trenger ingen pipe og er det klare valget på en tre-terrasse. Den skal
                  kobles til av elektriker på egen kurs (NEK 400 del 7-703), og større ovner krever ofte
                  400 V – avklar det tidlig. Badstuelyset må tåle høy temperatur.
                </P>
                <H3>Ovnsstørrelse</H3>
                <P>
                  Regn ut rommets volum og legg til 1,2 m³ for hver m² glass. Velg en ovn der dette
                  ligger innenfor produsentens volumområde.
                </P>
                <H3>Lufting</H3>
                <P>
                  Tilluftsventilen sitter lavt på veggen ved ovnen, og avtrekket høyt på motsatt
                  vegg. Etter bruk: la døra stå på gløtt og ventilene åpne til rommet er tørt.
                </P>
                <Callout variant="warn" title="Sikkerhet">
                  Ha brannslukker eller brannteppe like utenfor døra. Alt elektrisk arbeid i
                  badstuen gjøres av elektriker.
                </Callout>
              </Section>

              <Section id="slik-bygger-du">
                <h2>Slik bygger du badstuen</h2>
                <Callout variant="tip" title="Vil du ha byggeplan for akkurat dine mål?">
                  Tegn badstuen i <Link to="/designverktoy/badstue">3D-designverktøyet</Link> og få
                  materialliste med pris, kappliste, målsatte tegninger og steg-for-steg montering.
                  Under er hovedtrinnene.
                </Callout>
                <Ol>
                  <li>
                    <strong>Fundament eller strøer</strong>. Støp frostsikre punktfundament. På en
                    terrasse legges liggende strøer på tvers av terrassebjelkene – sjekk at terrassen
                    tåler lasten.
                  </li>
                  <li>
                    <strong>Bjelkelag og gulv</strong>. Bygg bjelkelaget og legg gulvbord med 5 mm
                    sprekk.
                  </li>
                  <li>
                    <strong>Stenderverk og tak</strong>. Reis veggene i 48 × 98 c/c ≤ 600, sett sperrene
                    med sperrebeslag og tekk taket.
                  </li>
                  <li>
                    <strong>Vindsperre og luftet kledning</strong>. Stift vindsperre (UV-bestandig
                    fasadeduk bak spiler), skru krysslekting og kle veggene.
                  </li>
                  <li>
                    <strong>Pipe og elektrisk</strong>. Monter pipegjennomføringene, eller la
                    elektrikeren trekke kabel til ovn og lys, før isolasjonen.
                  </li>
                  <li>
                    <strong>Isolasjon og folie</strong>. Heng himlingsbjelkene, legg 100 mm
                    mineralull i vegger og himling og stift aluminiumsfolie med tapede skjøter.
                  </li>
                  <li>
                    <strong>Lekter og panel</strong>. Skru lekter gjennom folien og panel himlingen
                    først, så veggene stående, 10 mm over gulvet.
                  </li>
                  <li>
                    <strong>Benker, ovn og ventiler</strong>. Bygg benkene med skruer nedenfra, monter
                    ovnen og ovnsrekkverket, og sett inn ventiler og badstudør.
                  </li>
                </Ol>
              </Section>

              <Section id="regler">
                <h2>Regler for å bygge badstue</h2>
                <P>
                  En frittstående badstue under 15 m² BYA med mønehøyde under 4,5 m kan normalt
                  bygges uten søknad hvis den står minst 1 m fra nabogrensen og andre bygninger
                  (SAK10 § 4-1). Med vedovn gjelder brannkravene i TEK17 – står badstuen nærmere enn
                  8 m annen bygning, avklar avstanden med kommunen eller feiervesenet. Sjekk alltid
                  reguleringsplanen.
                </P>
              </Section>

              <Section id="byggeplan">
                <h2>Byggeplan og priser</h2>
                <P>
                  Å tegne badstuen i{' '}
                  <Link to="/designverktoy/badstue">Minios 3D-designverktøy for badstue</Link> er gratis.
                  Velg modell, mål, ovn og panel, og se materialliste og veiledende pris med en gang.
                  Byggeplanen (PDF) for akkurat din badstue koster:
                </P>
                <Ul>
                  {MODELLER.map((m) => (
                    <li key={m.navn}>
                      <strong>
                        {m.navn} ({m.type.toLowerCase()}) – {m.pris} kr
                      </strong>
                      : {m.mal}, {m.personer}.
                    </li>
                  ))}
                </Ul>
                <P>
                  Minio bygger ikke badstuen – planen er for deg som bygger selv, eller sammen med en
                  snekker. Alle materialer fås hos vanlige byggevarehus som Byggmax, Maxbo, Biltema og
                  Jula. Ovn, pipesett og badstudør kjøpes ferdig.
                </P>
                <P>
                  Vil du gi bort en badstue, passer et <Link to="/gavekort?gave=badstue">gavekort</Link> –
                  999 kr dekker byggeplanen til alle seks modellene.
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
                <h3>Tegn din egen badstue</h3>
                <p>Seks moderne modeller – gratis å tegne, med byggeplan fra 599 kr.</p>
                <Link to="/designverktoy/badstue">Åpne designverktøyet</Link>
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
