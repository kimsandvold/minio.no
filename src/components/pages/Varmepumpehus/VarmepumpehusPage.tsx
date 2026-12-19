import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import PriceCalculator from './PriceCalculator'
import ThreeVisualizer, { type VisualizerConfig } from './ThreeVisualizer'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PlannerDisclaimer from '../../shared/planlegger/PlannerDisclaimer'
import ProductModal from '../../shared/ProductModal/ProductModal'
import NewsletterModal from '../../shared/NewsletterModal/NewsletterModal'
import PageTransition from '../../shared/PageTransition'
import { useSEO } from '../../../hooks/useSEO'
import { useProductBySlug } from '../../../hooks/useProducts'
import { productJsonLd } from '../../../utils/productJsonLd'
import RelatedProducts from '../../shared/RelatedProducts'
import KundeOmtaler from '../../shared/KundeOmtaler'
import { produktISesong } from '../../../data/sesong'

const Hero = styled.section`
  min-height: 50vh;
  background-image: url('/images/products/heating-housing-top.webp');
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  color: ${({ theme }) => theme.colors.textLight};
  text-align: center;
  padding: 6rem 2rem 4rem;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 1;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    min-height: 0;
    padding: 5rem 1rem 1rem;
  }
`

const HeroContent = styled.div`
  position: relative;
  z-index: 2;
  max-width: 800px;

  h1 {
    font-size: 2.5rem;
    margin: 0 0 1rem;
    font-weight: 700;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1.6rem;
      margin: 0;
    }
  }

  p {
    font-size: 1.2rem;
    opacity: 0.95;
    color: white;
    margin: 0;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      display: none;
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
    gap: 2rem;
    display: flex;
    flex-direction: column;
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

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1.2rem;
    }
  }

  p {
    font-size: 1.08rem;
    line-height: 1.75;
    margin-bottom: 1.1rem;
    color: #3f3f3f;

    a {
      color: ${({ theme }) => theme.colors.accent};
      font-weight: 600;
      text-decoration: underline;
      text-decoration-color: rgba(0, 0, 0, 0.3);
      text-decoration-thickness: 1px;
      text-underline-offset: 0.18em;
      transition: text-decoration-color 0.2s ease;
    }

    a:hover {
      text-decoration-color: ${({ theme }) => theme.colors.accent};
    }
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
    padding: 0;
    padding-bottom: 2rem;
    border-bottom: 1px solid #e8e1d7;
    order: 2;
  }
`

/* Ikke sticky: kalkulatoren er høyere enn skjermen, og en sticky kolonne som
   er høyere enn vinduet henger igjen og hopper når man scroller. */
const Sidebar = styled.aside`
  padding: 0 0 0 2rem;
  height: fit-content;
  border-left: 1px solid #e8e1d7;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    position: static;
    padding: 0;
    padding-bottom: 2rem;
    border-left: none;
    border-bottom: 1px solid #e8e1d7;
    order: 1;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }
`

const SidebarTitle = styled.h3`
  font-size: 1.05rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
  color: ${({ theme }) => theme.colors.textDark};
`

const AdvancedCta = styled(Link)`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1.25rem;
  padding: 0.9rem 1rem;
  border-radius: 12px;
  background: #16181d;
  color: #e9e7e1;
  text-decoration: none;
  transition: transform 0.15s ease, background 0.15s ease;

  &:hover {
    background: #202329;
    transform: translateY(-1px);
  }

  .ac-ico {
    flex-shrink: 0;
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border-radius: 9px;
    background: rgba(123, 195, 156, 0.16);
    color: #7bc39c;
    font-size: 0.9rem;
  }

  .ac-txt {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    strong { font-size: 0.9rem; font-weight: 700; color: #fff; }
    em { font-style: normal; font-size: 0.76rem; line-height: 1.4; color: #a8a49b; }
  }

  > svg:last-child { color: #8b877e; font-size: 0.85rem; flex-shrink: 0; }
`
const Steps = styled.ol`
  list-style: none;
  counter-reset: steg;
  && { padding: 0; margin: 0 0 1.2rem; }

  && li {
    counter-increment: steg;
    position: relative;
    padding: 0 0 1.1rem 2.75rem;
    margin: 0;
  }

  li::before {
    content: counter(steg);
    position: absolute;
    left: 0;
    top: 0.1rem;
    width: 1.9rem;
    height: 1.9rem;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.accentSoft};
    color: ${({ theme }) => theme.colors.accentInk};
    font-weight: 700;
    font-size: 0.9rem;
    display: grid;
    place-items: center;
  }
`

const Tips = styled.div`
  padding: 1rem 1.2rem;
  border-radius: ${({ theme }) => theme.borderRadius.medium};
  background: ${({ theme }) => theme.colors.sunken};
  border-left: 3px solid ${({ theme }) => theme.colors.accent};
  margin: 0 0 1.2rem;

  && p { margin: 0; font-size: 0.98rem; }
`

const FaqList = styled.div`
  border-top: 1px solid #e8e1d7;
  margin-bottom: 1.5rem;

  details {
    border-bottom: 1px solid #e8e1d7;
  }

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

/*
 * Prisene i FAQ-en er regnet ut med samme formel som PriceCalculator
 * (grunnpris 3 590 kr for 70 × 50 × 40 cm + 1 000 kr per ekstra m² kledd flate,
 * frittstående +25 %, grunnet/malt 800/1 500 kr + 350/650 kr per ekstra m²).
 * Endres formelen, må tallene her oppdateres.
 */
/** Synlig på siden og i FAQPage-data – én kilde, så de alltid sier det samme. */
const FAQ: Array<{ q: string; a: string }> = [
  {
    q: 'Hva koster et varmepumpehus i tre?',
    a: 'Et varmepumpehus etter mål koster fra 3 590 kr for minste størrelse (70 × 50 × 40 cm innvendig). Et vegghengt hus på 100 × 75 × 50 cm koster for eksempel ca. 4 560 kr ubehandlet, og et på 120 × 100 × 60 cm ca. 5 680 kr. Frittstående koster 25 % mer. Grunning og maling følger størrelsen: grunnet og malt koster fra 1 500 kr for minste hus, og ca. 2 130 kr på 100 × 75 × 50 cm. Levering og montering kommer i tillegg. Priskalkulatoren viser prisen for akkurat dine mål.',
  },
  {
    q: 'Hvorfor koster det mer enn et varmepumpehus fra butikken?',
    a: 'Butikkenes varmepumpehus er masseprodusert i noen få faste størrelser. Våre lages for hånd, ett og ett, etter målene på din varmepumpe og plassen rundt den – og du kan få egne ønsker i utførelsen. Hvert hus er flere timers håndarbeid på verkstedet, og prisen speiler det.',
  },
  {
    q: 'Kan jeg få egne ønsker i utførelsen?',
    a: 'Ja. Skriv ønskene i feltet for tilleggsinformasjon når du sender forespørselen – for eksempel en bestemt farge, en kledning som matcher huset, utsparing rundt rør, nedløp eller vindu, eller en luke for service. Vi ser på det og tar tillegget med i tilbudet, så du vet prisen før noe er bestemt.',
  },
  {
    q: 'Hvilke mål trenger jeg?',
    a: 'Mål bredde, høyde og dybde på utedelen av varmepumpen – med veggbrakett eller stativ, og rørene som går inn i veggen. Legg til klaringen som monteringsanvisningen for din varmepumpe krever. Det blir de innvendige målene du velger i kalkulatoren, fra 70 × 50 × 40 cm opp til 200 × 200 × 150 cm.',
  },
  {
    q: 'Hvor mye luft trenger varmepumpen inne i huset?',
    a: 'Det står i monteringsanvisningen for din modell, som oppgir minsteavstand bak, på sidene, over og foran utedelen. Som tommelfingerregel bør det være minst 10–15 cm klaring til viften, og lufta som blåses ut foran må aldri stenges inne. Er du usikker, spør installatøren før du bestemmer målene.',
  },
  {
    q: 'Demper et varmepumpehus støy?',
    a: 'Bare litt. Fronten og sidene må være åpne for at lufta skal komme ut og inn, så et varmepumpehus er først og fremst beskyttelse mot snø, is, regn og slag – ikke en lyddemper. Plasseringen av varmepumpen betyr langt mer for lyden enn huset rundt.',
  },
  {
    q: 'Tåler varmepumpehuset snø fra taket?',
    a: 'Taket tar imot snø og is som drypper eller faller fra takkanten. Står varmepumpen rett under en takkant der snøen raser, anbefaler vi forsterket utførelse, der hele huset bygges i kraftigere 36×48 lekt. Et stort takras kan likevel skade både hus og varmepumpe – mangler hustaket snøfangere over varmepumpen, er det lurt å vurdere det.',
  },
  {
    q: 'Vegghengt eller frittstående – hva skal jeg velge?',
    a: 'Vegghengt passer når varmepumpen står inntil husveggen: huset har skrå spjeld foran og på begge sider, og skrus fast i veggen. Frittstående passer når varmepumpen står for seg selv i hagen eller på et dekke: da har huset skrå spjeld på alle fire sider.',
  },
  {
    q: 'Hva er forskjellen på varmepumpehus, varmepumpekasse og varmepumpetak?',
    a: 'Det er ulike navn på omtrent det samme: et overbygg som skjermer utedelen av varmepumpen. Et varmepumpetak er bare taket, mens et varmepumpehus eller en varmepumpekasse også har sider og front – hos oss med skrå spjeld. Hos oss velger du selv om huset skal være vegghengt eller frittstående.',
  },
  {
    q: 'Kan jeg bygge varmepumpehuset selv?',
    a: 'Ja. I det gratis 3D-designverktøyet tegner du huset med dine mål og får materialliste og prisestimat, eller du kan kjøpe en ferdig byggeplan som PDF med målsatte tegninger, kappliste og materialliste. Byggeguiden «Bygge varmepumpehus» viser fremgangsmåten steg for steg.',
  },
  {
    q: 'Når kan jeg få varmepumpehuset?',
    a: 'Varmepumpehus lages mest fra mars til oktober. Du kan sende forespørsel hele året – om vinteren lager vi dem når været tillater det. Leveringstiden får du i svaret på forespørselen.',
  },
  {
    q: 'Leverer og monterer dere?',
    a: 'Ja. Kryss av for levering i kalkulatoren og skriv inn sted eller postnummer, så regnes kjøreavstanden fra Lillehammer ut – 15 kr per km tur/retur, inntil 200 km. Det dekker blant annet Lillehammer, Gjøvik, Hamar, Elverum, Gudbrandsdalen, Valdres og Oslo-området. Montering koster 1 000 kr. Er det lenger enn 200 km, får du en egen leveringspris.',
  },
  {
    q: 'Hvordan bestiller jeg?',
    a: 'Velg mål, monteringstype, tak, kvalitet og overflate i kalkulatoren, og legg varmepumpehuset i forespørselen. Skriv eventuelle egne ønsker i feltet for tilleggsinformasjon. Du får et endelig tilbud med pris og leveringstid før noe blir bestemt.',
  },
]

const VARMEPUMPEHUS_FAQ = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  inLanguage: 'nb-NO',
  mainEntity: FAQ.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
}


/* Lys variant av CTA-en over – byggeplanen er et sidespor, ikke hovedvalget. */
const PlanCta = styled(AdvancedCta)`
  margin-top: 0.6rem;
  background: #fff;
  color: ${({ theme }) => theme.colors.textDark};
  border: 1px solid #e8e1d7;

  &:hover { background: #faf7f2; }

  .ac-ico {
    background: ${({ theme }) => theme.colors.accentSoft};
    color: ${({ theme }) => theme.colors.accentInk};
  }

  .ac-txt {
    strong { color: ${({ theme }) => theme.colors.textDark}; }
    em { color: #6b6359; }
  }

  > svg:last-child { color: #8b877e; }
`

/* Vinterbeskjed over kalkulatoren (nov–feb) – bestilling er åpen hele året. */
const Vinterpause = styled.div`
  display: flex;
  gap: 0.65rem;
  align-items: flex-start;
  margin: 0 0 1.25rem;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.sunken};
  border-left: 3px solid ${({ theme }) => theme.colors.accent};
  font-size: 0.85rem;
  line-height: 1.5;
  color: #3f3f3f;

  > svg { margin-top: 0.2rem; color: ${({ theme }) => theme.colors.accent}; flex-shrink: 0; }
  strong { color: ${({ theme }) => theme.colors.textDark}; }
`

const REVIEWS = [
  {
    stars: 5,
    text: 'Rask levering, ferdig grunnet og montert. Veldig hyggelig og fin utførelse.',
    author: 'Anonym',
    location: 'Vingrom',
  },
  {
    stars: 5,
    text: 'Veldig fin dialog i forkant. Vi utvekslet ideer og jeg fikk tilsendt skisser. Prisen synes jeg var høy, men vi inngikk et kompromiss på utførelsen og fikk et knakende godt tilbud. Ferdigstillelse innen leveringsdato. Anbefaler!',
    author: 'Fred',
    location: 'Ski',
  },
  {
    stars: 5,
    text: 'Hadde kjøpt meg varmepumpe, men fikk ikke kjøpt varmepumpehus som passet noe sted. Etter fin dialog bestilte jeg et ferdig grunnet varmepumpehus. Det var akkurat som bestilt og veldig enkelt å montere på veggen.',
    author: 'Inge',
    location: 'Hamar',
  },
]

type VisualizerDims = VisualizerConfig

const DEFAULT_BASE_PRICE = 3590

export default function VarmepumpehusPage() {
  const { data: product } = useProductBySlug('varmepumpehus')
  // Avgjøres i nettleseren, ikke ved prerender: HTML-en kan være bygd i en
  // annen måned enn den besøkende ser siden.
  const [vinterpause, setVinterpause] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dato er bare kjent i nettleseren
    setVinterpause(!produktISesong('varmepumpehus'))
  }, [])
  const [dims, setDims] = useState<VisualizerDims>({
    width: 70,
    height: 50,
    depth: 40,
    angle: 22,
    mounting: 'wall',
    finish: 'ubehandlet',
    roof: 'faspanel',
    quality: 'standard',
  })

  const baseJsonLd = product
    ? productJsonLd(product, '/produkter/varmepumpehus', {
        alternativeNavn: ['Varmepumpekasse', 'Varmepumpeskjerm', 'Overbygg til varmepumpe', 'Håndlaget varmepumpehus i tre etter mål'],
        kategori: 'Hus og hage > Varmepumpe > Varmepumpehus',
        // Største mål, frittstående, forsterket, grunnet og malt, over-/underligger – uten levering/montering.
        hoyestePris: 34360,
        egenskaper: [
          ['Materiale', 'Tre'],
          ['Innvendig bredde', '70–200 cm'],
          ['Innvendig høyde', '50–200 cm'],
          ['Innvendig dybde', '40–150 cm'],
          ['Takvinkel', '0–45°'],
          ['Monteringstype', 'Vegghengt eller frittstående'],
          ['Tak', 'Faspanel, takpapp eller over-/underligger, pulttak med fall framover'],
          ['Kledning', 'Skrå spjeld av lekt kløyvd i 45°'],
          ['Kvalitet', 'Standard eller forsterket'],
          ['Overflate', 'Ubehandlet, grunnet eller grunnet og malt – pris etter størrelse'],
          ['Levering', 'Fra Lillehammer, 15 kr/km tur/retur inntil 200 km'],
          ['Montering', '1 000 kr'],
          ['Utførelse', 'Håndlaget på bestilling; egne ønsker prises i tilbudet'],
        ],
      })
    : []

  useSEO({
    title: 'Håndlaget varmepumpehus i tre etter mål | Minio',
    description:
      'Håndlaget varmepumpehus i tre etter målene på din varmepumpe – vegghengt eller frittstående, med plass til egne ønsker. Se prisen med en gang. Fra 3 590 kr.',
    keywords: [
      'varmepumpehus', 'varmepumpehus i tre', 'varmepumpehus etter mål', 'skreddersydd varmepumpehus', 'håndlaget varmepumpehus',
      'varmepumpekasse', 'varmepumpeskjerm', 'varmepumpetak', 'tak over varmepumpe', 'overbygg varmepumpe',
      'kasse til varmepumpe', 'stort varmepumpehus', 'varmepumpehus luft til vann', 'frittstående varmepumpehus',
      'vegghengt varmepumpehus', 'varmepumpehus pris', 'kjøpe varmepumpehus', 'varmepumpehus med montering',
      'varmepumpehus Lillehammer', 'varmepumpehus Hamar', 'varmepumpehus Gjøvik', 'varmepumpehus Innlandet',
    ].join(', '),
    ogImage: '/images/products/heating-housing-top.webp',
    ogImageAlt: 'Varmepumpehus i tre med skrå spjeld og pulttak, montert over varmepumpen på en husvegg',
    jsonLd: [...baseJsonLd, VARMEPUMPEHUS_FAQ],
  })

  return (
    <>
      <Navbar />
      <PageTransition>
      <main id="main-content">
        <Hero>
          <HeroContent>
            <h1>Håndlaget varmepumpehus i tre etter mål</h1>
            <p>Laget for hånd etter målene på din varmepumpe – med plass til egne ønsker</p>
          </HeroContent>
        </Hero>

        <Content>
          <Container>
            <Article>
              <h2>Et varmepumpehus som passer din varmepumpe</h2>
              <p>
                Ferdige varmepumpehus finnes i noen få standardstørrelser, og passer ofte ikke. Enten
                er varmepumpen for stor, eller så står den på en brakett, under et vindu eller i et
                hjørne der standardhuset ikke får plass. Derfor lager vi{' '}
                <strong>varmepumpehus i tre på bestilling etter dine mål</strong>, fra 70 × 50 × 40 cm
                til 200 × 200 × 150 cm innvendig. Det dekker luft-til-luft-varmepumper og store
                utedeler til luft-til-vann.
              </p>
              <p>
                Du velger mål, monteringstype, tak, kvalitet og overflate i kalkulatoren, og ser huset
                i 3D og prisen med en gang.
              </p>

              <h3>Håndlaget kvalitet – ikke en standardkasse</h3>
              <p>
                Hvert varmepumpehus lages for hånd, ett og ett, på verkstedet på Lillehammer. Det er
                flere timers arbeid i hvert hus: kapping, laminerte hjørnebein, skrå spjeld med jevne luftspalter
                og et tak som er tilpasset takvinkelen du har valgt. Resultatet er et hus som passer
                varmepumpen og veggen den står på, og som er bygd for å stå ute i norsk vær år etter
                år.
              </p>

              <h3>Egne ønsker i utførelsen</h3>
              <p>
                Mål, tak, kvalitet og overflate velger du i kalkulatoren. Vil du ha noe utover det,
                skriver du det i feltet for tilleggsinformasjon når du sender forespørselen. Det kan
                for eksempel være:
              </p>
              <ul>
                <li>en bestemt farge, eller en kledning som matcher huset ditt</li>
                <li>utsparing rundt rør, nedløp, vindu eller utelys</li>
                <li>en luke eller et avtakbart parti for service</li>
                <li>en annen form eller høyde enn kalkulatoren gir</li>
              </ul>
              <p>
                Vi ser på hva som er mulig, og tar tillegget med i tilbudet. Du vet altså prisen før
                noe er bestemt.
              </p>

              <h3>Hva et varmepumpehus gjør</h3>
              <ul>
                <li><strong>Skjermer mot snø og is</strong> – taket tar imot det som drypper og faller fra takkanten</li>
                <li><strong>Holder unna regn, løv og rusk</strong> som ellers samler seg på og rundt utedelen</li>
                <li><strong>Beskytter mot slag</strong> fra snømåking, hagearbeid, ballspill og lek</li>
                <li><strong>Gir et ryddigere uteområde</strong> – varmepumpen blir en del av huset, ikke en boks på veggen</li>
              </ul>
              <p>
                Et varmepumpehus er ikke en lyddemper. Fronten og sidene må være åpne for at lufta skal
                komme ut og inn, så huset demper bare litt lyd. Plasseringen av varmepumpen betyr langt
                mer for lyden.
              </p>

              <h3>Slik måler du varmepumpen</h3>
              <Steps>
                <li><strong>Mål utedelen:</strong> bredde, høyde og dybde – med veggbrakett eller stativ, og rørene som går inn i veggen.</li>
                <li><strong>Legg til klaring:</strong> monteringsanvisningen for din varmepumpe oppgir minsteavstand bak, på sidene, over og foran. Som tommelfingerregel bør det være minst 10–15 cm til viften.</li>
                <li><strong>Sjekk omgivelsene:</strong> vinduer, nedløp, utelys og takkant over varmepumpen setter grenser for hvor høyt og bredt huset kan bli.</li>
              </Steps>
              <Tips>
                <p>
                  Målene du legger inn i kalkulatoren er <strong>innvendige mål</strong>. Er du usikker på
                  klaringen, spør installatøren før du bestemmer deg.
                </p>
              </Tips>

              <h3>Luft til viften og fritt for avrimingsvann</h3>
              <p>
                Lufta som blåses ut foran må aldri stenges inne. Kommer den rett tilbake inn i
                varmepumpen, går effekten ned og strømforbruket opp. Alle varmepumpehusene våre har
                skrå spjeld foran og på sidene som slipper lufta ut og skygger for regn, og ingen bunn, så avrimingsvannet renner
                fritt ned. Tenk også på at installatøren skal komme til for service.
              </p>

              <h3>Vegghengt eller frittstående</h3>
              <ul>
                <li><strong>Vegghengt</strong> – skrå spjeld foran og på begge sider, skrus fast i husveggen</li>
                <li><strong>Frittstående</strong> – skrå spjeld på alle fire sider, til varmepumper som står fritt på en flate i hagen eller på et dekke</li>
              </ul>

              <h3>Tak, kvalitet og overflate</h3>
              <ul>
                <li><strong>Tak</strong> – pulttak med fall framover i faspanel, takpapp eller over-/underligger, med valgfri takvinkel</li>
                <li><strong>Standard utførelse</strong> – solid konstruksjon for vanlig bruk</li>
                <li><strong>Forsterket utførelse</strong> – hele huset i kraftigere 36×48 lekt i stedet for 23×48, anbefalt der snø og is fra hustaket faller ned på huset</li>
                <li><strong>Overflate</strong> – ubehandlet (du beiser eller maler selv), grunnet (klar for maling i din farge) eller grunnet og malt (ferdig til montering). Prisen følger størrelsen på huset</li>
              </ul>

              <h3>Varmepumpehus, varmepumpekasse eller varmepumpetak?</h3>
              <p>
                Det er ulike navn på omtrent det samme: et overbygg som skjermer utedelen av
                varmepumpen. Et varmepumpetak er bare taket, mens et varmepumpehus eller en
                varmepumpekasse også har sider og front. Våre har skrå spjeld. Vil du bygge selv, kan du tegne
                huset gratis i <Link to="/designverktoy/varmepumpehus">3D-designverktøyet</Link>,
                kjøpe en <Link to="/ferdige-design?modell=varmepumpehus">ferdig byggeplan som PDF</Link>{' '}
                og følge byggeguiden{' '}
                <Link to="/byggeguider/bygge-varmepumpehus">Bygge varmepumpehus</Link>.
              </p>

              <h3>Levering og montering</h3>
              <p>
                Vi leverer fra Lillehammer, for 15 kr per km tur/retur og inntil 200 km. Det dekker
                blant annet Gjøvik, Hamar, Elverum, Gudbrandsdalen, Valdres og Oslo-området. Montering
                koster 1 000 kr. Bor du lenger unna, får du en egen leveringspris.
              </p>

              <h3>Slik bestiller du</h3>
              <Steps>
                <li><strong>Velg mål og utførelse</strong> i kalkulatoren. 3D-modellen og prisen oppdateres mens du justerer.</li>
                <li><strong>Legg varmepumpehuset i forespørselen.</strong> Alle målene og valgene følger med, og egne ønsker skriver du i feltet for tilleggsinformasjon.</li>
                <li><strong>Få et endelig tilbud</strong> med pris og leveringstid, før noe er bestemt.</li>
              </Steps>

              <h3>Ofte stilte spørsmål om varmepumpehus</h3>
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
              <ThreeVisualizer
                width={dims.width}
                height={dims.height}
                depth={dims.depth}
                angle={dims.angle}
                mounting={dims.mounting}
                finish={dims.finish}
                roof={dims.roof}
                quality={dims.quality}
                onConfigChange={setDims}
              />
              {vinterpause && (
                <Vinterpause role="note">
                  <Icon name="faClock" />
                  <span>
                    <strong>Vinter:</strong> du kan fortsatt sende forespørsel. Varmepumpehus lages
                    mest fra mars til oktober, men om vinteren lager vi dem når været tillater det.
                    Leveringstiden får du i svaret.
                  </span>
                </Vinterpause>
              )}
              <SidebarTitle>Priskalkulator</SidebarTitle>
              <PriceCalculator basePrice={product?.basePrice ?? DEFAULT_BASE_PRICE} config={dims} onDimensionsChange={setDims} />

              <AdvancedCta to="/designverktoy/varmepumpehus">
                <span className="ac-ico"><Icon name="faCube" /></span>
                <span className="ac-txt">
                  <strong>Vil du ha flere valg?</strong>
                  <em>Åpne 3D-designverktøyet for avansert design – dra i målene, mal hver del, se byggeplan.</em>
                </span>
                <Icon name="faArrowRight" />
              </AdvancedCta>

              <PlanCta to="/ferdige-design?modell=varmepumpehus">
                <span className="ac-ico"><Icon name="faFilePdf" /></span>
                <span className="ac-txt">
                  <strong>Vil du bygge selv?</strong>
                  <em>Kjøp en ferdig byggeplan som PDF – målsatte tegninger, kappliste og materialliste.</em>
                </span>
                <Icon name="faArrowRight" />
              </PlanCta>
            </Sidebar>
          </Container>

          <KundeOmtaler kategori="varmepumpehus" produktId="https://minio.no/produkter/varmepumpehus#produkt" produktNavn={product?.title} faste={REVIEWS} />

          <RelatedProducts currentSlug="varmepumpehus" />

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
