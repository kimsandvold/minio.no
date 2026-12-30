import { useState } from 'react'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PlannerDisclaimer from '../../shared/planlegger/PlannerDisclaimer'
import ProductModal from '../../shared/ProductModal/ProductModal'
import NewsletterModal from '../../shared/NewsletterModal/NewsletterModal'
import PageTransition from '../../shared/PageTransition'
import AnimalHouseVisualizer from '../../shared/AnimalHouseVisualizer'
import type { AnimalHouseConfig } from '../../shared/AnimalHouseVisualizer'
import AnimalHousePriceCalculator from '../../shared/AnimalHousePriceCalculator'
import RelatedProducts from '../../shared/RelatedProducts'
import KundeOmtaler from '../../shared/KundeOmtaler'
import Icon from '../../shared/Icon'
import { useSEO } from '../../../hooks/useSEO'
import { useProductBySlug } from '../../../hooks/useProducts'
import { productJsonLd } from '../../../utils/productJsonLd'
import { blueprintGrid, blueprintGridVignette } from '../../../styles/blueprintGrid'

/** Synlig på siden og i FAQPage-data – én kilde, så de alltid sier det samme. */
const FAQ: Array<{ q: string; a: string }> = [
  {
    q: 'Hva koster et kattehus i tre?',
    a: 'Et kattehus etter mål koster fra 5 050 kr for minste størrelse (30 × 30 × 30 cm innvendig, 60 cm over bakken). Et typisk kattehus på 40 × 40 × 40 cm som står 90 cm over bakken koster rundt 6 040 kr. Rampe (fra 310 kr), klorestolpe i sisal (430 kr), grunning, maling, takpapp og levering kommer i tillegg. Vi grunner og maler bare fra mai til september. Konfiguratoren viser eksakt pris for målene du velger.',
  },
  {
    q: 'Hvorfor bør et kattehus stå hevet over bakken?',
    a: 'Katter føler seg tryggest når de har oversikt. Et kattehus på bein holder seg tørt over våt bakke og snø, er vanskeligere for hunder, rev og andre dyr å komme til, og verandaen blir en solplass med utsikt over hagen.',
  },
  {
    q: 'Hvor høyt bør kattehuset stå?',
    a: '60–100 cm over bakken passer de fleste katter: høyt nok til å holde seg tørt og trygt, lavt nok til at også eldre katter kommer opp. I konfiguratoren kan du velge fra 60 til 160 cm. Velg gjerne rampe hvis huset står høyt eller katten er eldre.',
  },
  {
    q: 'Hvor stor bør inngangen på et kattehus være?',
    a: 'Rundt 15–18 cm i diameter er nok for en voksen katt. En liten, rund inngang holder på varmen og holder større dyr ute. Kattehuset har i tillegg en rømningsåpning på siden, så katten aldri kan bli stengt inne.',
  },
  {
    q: 'Hvordan holder jeg en utekatt varm om vinteren?',
    a: 'Et lite, tett kattehus som katten selv varmer opp er bedre enn et stort. Fyll det med halm i stedet for tepper – halm holder seg tørr og isolerer, mens tepper og håndklær trekker til seg fukt og fryser. Plasser huset med inngangen bort fra den vanligste vindretningen.',
  },
  {
    q: 'Kan kattehuset isoleres for vinterbruk?',
    a: 'Ta kontakt hvis du ønsker et isolert kattehus, så ser vi på hva som er mulig for målene du har valgt.',
  },
  {
    q: 'Kan kattehuset leveres?',
    a: 'Ja. Kryss av for levering i konfiguratoren og skriv inn sted eller postnummer, så regnes kjøreavstanden fra Lillehammer ut og legges til prisen – 15 kr per km tur/retur, inntil 200 km. Det dekker blant annet Lillehammer, Gjøvik, Hamar, Elverum, Gudbrandsdalen, Valdres og Oslo-området. Er det lenger, gir vi deg en egen leveringspris.',
  },
]

const KATTEHUS_FAQ = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  inLanguage: 'nb-NO',
  mainEntity: FAQ.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
}

const Hero = styled.section`
  position: relative;
  overflow: hidden;
  ${blueprintGrid}
  color: ${({ theme }) => theme.colors.textLight};
  text-align: center;
  padding: 6rem 2rem 3rem;

  &::after {
    ${blueprintGridVignette}
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 5rem 1rem 2rem;
  }

  h1 {
    position: relative;
    z-index: 1;
    font-size: 2.5rem;
    margin: 0 0 1rem;
    font-weight: 700;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1.7rem;
    }
  }

  p {
    position: relative;
    z-index: 1;
    font-size: 1.15rem;
    max-width: 640px;
    margin: 0 auto;
    color: rgba(255, 255, 255, 0.82);
    line-height: 1.6;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1rem;
    }
  }
`

const Content = styled.section`
  padding: 4rem 2rem;
  background: ${({ theme }) => theme.colors.lightBg};
  position: relative;
  z-index: 10;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 2rem 1rem;
    overflow-x: hidden;
  }
`

const Container = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1fr 420px;
  gap: 2rem;
  align-items: start;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    grid-template-columns: 1fr;
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }
`

const Article = styled.article`
  padding: 0;

  h2 {
    font-size: 1.85rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
    margin: 0 0 1.25rem;
    color: ${({ theme }) => theme.colors.textDark};

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1.5rem;
    }
  }

  h3 {
    font-size: 1.3rem;
    font-weight: 700;
    line-height: 1.25;
    margin: 2.25rem 0 0.85rem;
    color: ${({ theme }) => theme.colors.textDark};
  }

  p {
    font-size: 1.08rem;
    line-height: 1.75;
    margin-bottom: 1.1rem;
    color: #3f3f3f;
  }

  strong {
    font-weight: 700;
    color: ${({ theme }) => theme.colors.textDark};
  }

  ul {
    margin: 0 0 1.2rem;
    padding-left: 1.3rem;
  }

  li {
    font-size: 1.06rem;
    line-height: 1.7;
    color: #3f3f3f;
    margin-bottom: 0.5rem;

    &::marker {
      color: ${({ theme }) => theme.colors.accent};
    }
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    order: 2;
    padding-bottom: 2rem;
    border-bottom: 1px solid #e8e1d7;
  }
`

const Sidebar = styled.aside`
  padding: 0 0 0 2rem;
  height: fit-content;
  position: sticky;
  top: 100px;
  border-left: 1px solid #e8e1d7;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    position: static;
    padding: 0 0 2rem;
    border-left: none;
    border-bottom: 1px solid #e8e1d7;
    order: 1;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }
`

const HeroChips = styled.ul`
  position: relative;
  z-index: 1;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin: 1.5rem auto 0;
  padding: 0;

  li {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.4rem 0.85rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.06);
    font-size: 0.82rem;
    color: rgba(255, 255, 255, 0.88);
  }

  svg { color: ${({ theme }) => theme.colors.accentLight}; font-size: 0.75rem; }
`

const FaqList = styled.div`
  border-top: 1px solid #e8e1d7;
  margin-bottom: 1.5rem;

  details { border-bottom: 1px solid #e8e1d7; }

  summary {
    list-style: none;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 1rem 0;
    font-weight: 600;
    font-size: 1.02rem;
    color: ${({ theme }) => theme.colors.textDark};

    &::-webkit-details-marker { display: none; }
    &::after {
      content: '+';
      font-size: 1.3rem;
      font-weight: 400;
      color: ${({ theme }) => theme.colors.accent};
      transition: transform 0.2s ease;
    }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
  }

  details[open] summary::after { transform: rotate(45deg); }

  && details p { margin: 0 0 1rem; font-size: 1rem; }
`

const SidebarTitle = styled.h3`
  font-size: 1.05rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
  color: ${({ theme }) => theme.colors.textDark};
`

/*
 * Prisgrunnlag: timepris 450 kr, uten mva (Minio er ikke mva-registrert).
 *  - Hus og plattform, minste størrelse: ca. 5 t + ca. 800 kr materialer
 *    + ca. 2 000 kr for henting av plank, skruer og småting → 5 050,-
 *  - Større hus: samme sats per ekstra m² overflate som hundehuset
 *  - Rampe: ca. 0,5 t + materialer → 310,- + 2,5 kr per cm stolpehøyde over 60 cm
 *  - Klorestolpe: ca. 0,5 t + ca. 10–12 m sisaltau → 430,-
 */
const DEFAULT_BASE_PRICE = 5050

export default function KattehusPage() {
  const { data: product } = useProductBySlug('kattehus')
  const [config, setConfig] = useState<AnimalHouseConfig>({
    width: 40,
    depth: 40,
    height: 40,
    roof: 'panel',
    finish: 'natural',
    entrance: 'hole',
    poleHeight: 90,
  })

  const baseJsonLd = product
    ? productJsonLd(product, '/produkter/kattehus', {
        alternativeNavn: ['Utekattehus', 'Katthus', 'Kattehytte', 'Kattehus på stolpe', 'Kattehus på bein'],
        kategori: 'Kjæledyr > Katt > Kattehus',
        hoyestePris: 10290,
        egenskaper: [
          ['Materiale', 'Tre (furu) med liggende kledning'],
          ['Innvendig bredde', '30–60 cm'],
          ['Innvendig dybde', '30–55 cm'],
          ['Innvendig høyde', '30–55 cm'],
          ['Høyde over bakken', '60–160 cm'],
          ['Inngang', 'Rund inngang med karm, pluss rømningsåpning på siden'],
          ['Plattform', 'Veranda med kantlist på fire bein med knekter og fotplater'],
          ['Tilvalg', 'Rampe med trinnlister, klorestolpe i sisal'],
          ['Tak', 'Panel eller takpapp'],
          ['Overflate', 'Ubehandlet, grunnet eller grunnet og malt (grunning og maling mai–september)'],
          ['Levering', 'Fra Lillehammer, 15 kr/km tur/retur inntil 200 km'],
        ],
      })
    : []

  useSEO({
    title: 'Kattehus ute i tre – på bein, med veranda | Minio',
    description:
      'Utekattehus i tre etter mål – hevet over bakken med veranda, rund inngang og rømningsåpning. Velg rampe og klorestolpe, se prisen med en gang i 3D, og få det levert.',
    keywords: [
      'kattehus', 'kattehus ute', 'utekattehus', 'kattehus i tre', 'katthus', 'kattehytte', 'kattehus utendørs',
      'kattehus på stolpe', 'kattehus på bein', 'hevet kattehus', 'kattehus med veranda', 'kattehus med rampe',
      'kattehus med klorestolpe', 'kattehus til utekatt', 'kattehus vinter', 'isolert kattehus', 'kattehus til hagen',
      'kattehus etter mål', 'skreddersydd kattehus', 'kattehus pris', 'kjøpe kattehus', 'kattehus med levering',
      'kattehus Lillehammer', 'kattehus Hamar', 'kattehus Gjøvik', 'kattehus Innlandet',
    ].join(', '),
    ogImage: '/images/products/kattehus.webp',
    ogImageAlt: 'Illustrasjon: utekattehus i tre på bein med veranda, rund inngang, takpapp, rampe og klorestolpe i sisal',
    jsonLd: [...baseJsonLd, KATTEHUS_FAQ],
  })

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <Hero>
            <h1>Kattehus ute i tre – hevet over bakken</h1>
            <p>Tegn kattehuset i 3D – velg mål, høyde over bakken, tak, tilvalg og finish, og se prisen med en gang.</p>
            <HeroChips>
              <li><Icon name="faCheck" /> Rund inngang og rømningsåpning</li>
              <li><Icon name="faCheck" /> Veranda med utsikt</li>
              <li><Icon name="faCheck" /> Laget på bestilling</li>
            </HeroChips>
          </Hero>

          <Content>
            <Container>
              <Article>
                <h2>Et trygt utested for katten – hevet over bakken</h2>
                <p>
                  Kattehuset lages på bestilling og står hevet over bakken, slik at katten får et{' '}
                  <strong>tørt og trygt sted med god oversikt</strong>. Du velger selv både husets
                  mål og hvor høyt det skal stå.
                </p>

                <h3>Kattehus, katthus eller kattehytte – et eget sted for utekatten</h3>
                <p>
                  Et godt utekattehus gir katten et tørt, lunt og trygt sted når den er ute –
                  enten den er en ren utekatt, en låvekatt, eller en innekatt som liker å
                  tilbringe dagen i hagen. Kattehuset står på bein med en liten veranda, slik at
                  katten ligger tørt over våt bakke og snø og har oversikt over hagen.
                </p>

                <h3>Tilpass etter katten din</h3>
                <ul>
                  <li><strong>Innvendige mål</strong> – bredde, dybde og høyde</li>
                  <li><strong>Stolpehøyde</strong> – hvor høyt over bakken huset skal stå</li>
                  <li><strong>Tak</strong> – panel eller takpapp</li>
                  <li><strong>Overflate</strong> – ubehandlet, grunnet eller ferdig malt (grunning og maling mai–september)</li>
                  <li><strong>Tilvalg</strong> – rampe med trinnlister og klorestolpe i sisal</li>
                  <li><strong>Levering</strong> – kryss av og skriv inn sted, så legges tilkjøringen til prisen</li>
                </ul>

                <h3>Laget for hvordan katter faktisk bruker et hus</h3>
                <ul>
                  <li><strong>Rund inngang</strong> – stor nok for en voksen katt, liten nok til å holde på varmen og holde større dyr ute</li>
                  <li><strong>Rømningsåpning på siden</strong> – katten blir aldri stengt inne om en annen katt eller et dyr står i inngangen</li>
                  <li><strong>Terskel over gulvet</strong> – holder liggeunderlaget inne og trekken ute</li>
                  <li><strong>Rampe med trinnlister</strong> (tilvalg) – lett vei opp, også for eldre katter</li>
                  <li><strong>Klorestolpe</strong> (tilvalg) – sisaltau rundt det ene beinet, så klørne får et sted å gå</li>
                  <li><strong>Veranda med utsikt</strong> – en solplass med oversikt over hagen</li>
                </ul>

                <h3>Stødig og værbestandig</h3>
                <p>
                  Huset står på en stødig plattform med fire bein, rammebjelker og knekter i
                  begge retninger, og har en liten veranda med kantlist foran. Huset er i solid tre
                  med liggende kledning, og saltak gir god avrenning året rundt.
                </p>

                <p>
                  Bruk konfiguratoren til høyre for å se kattehuset i 3D mens du justerer – prisen
                  oppdaterer seg automatisk.
                </p>

                <h3>Ofte stilte spørsmål om kattehus</h3>
                <FaqList>
                  {FAQ.map(({ q, a }) => (
                    <details key={q}>
                      <summary>{q}</summary>
                      <p>{a}</p>
                    </details>
                  ))}
                </FaqList>
              </Article>

              <Sidebar>
                <AnimalHouseVisualizer {...config} />
                <SidebarTitle>Pris kalkulator</SidebarTitle>
                <AnimalHousePriceCalculator
                  type="Kattehus"
                  basePrice={product?.basePrice ?? DEFAULT_BASE_PRICE}
                  width={{ min: 30, max: 60 }}
                  depth={{ min: 30, max: 55 }}
                  height={{ min: 30, max: 55 }}
                  volumeCostFactor={0.006}
                  arealKrPerM2={1121.7}
                  finishPrices={{ primed: 350, painted: 700 }}
                  roofPrices={{ felt: 250 }}
                  showPole
                  pole={{ min: 60, max: 160 }}
                  polePricePerCm={14}
                  rampe={{ pris: 310, perCmStolpe: 2.5 }}
                  klorestolpe={{ pris: 430 }}
                  onConfigChange={setConfig}
                />
              </Sidebar>
            </Container>

            <KundeOmtaler kategori="kattehus" produktId="https://minio.no/produkter/kattehus#produkt" produktNavn={product?.title} />

            <RelatedProducts currentSlug="kattehus" />
          </Content>
        </main>
      </PageTransition>
      <PlannerDisclaimer />
      <Footer />
      <ProductModal />
      <NewsletterModal />
    </>
  )
}
