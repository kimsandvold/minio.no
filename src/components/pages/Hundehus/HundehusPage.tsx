import { useState, useCallback } from 'react'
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
    q: 'Hva koster et hundehus i tre?',
    a: 'Et hundehus etter mål koster fra 4 500 kr for minste størrelse (40 × 40 × 35 cm innvendig). Til en liten hund (under 10 kg) ligger prisen rundt 5 050 kr, til en middels hund rundt 6 350 kr, et stort hundehus til f.eks. labrador eller schæfer rundt 8 600 kr, og et ekstra stort hundehus rundt 11 250 kr. Grunning, maling, takpapp og levering kommer i tillegg. Vi grunner og maler bare fra mai til september. Konfiguratoren viser eksakt pris for målene du velger.',
  },
  {
    q: 'Hvilken størrelse trenger hunden?',
    a: 'Hunden skal kunne gå inn, snu seg og ligge utstrakt – men ikke mye mer. Et hus som er for stort, blir kaldt fordi hunden selv må varme opp lufta. Mål hunden fra snute til haterot og legg til 10–15 cm for innvendig dybde. Innvendig høyde bør være litt over hodehøyden når hunden sitter.',
  },
  {
    q: 'Hvor stort hundehus trenger en labrador eller schæfer?',
    a: 'En voksen labrador, golden retriever eller schæfer (25–40 kg) trenger typisk rundt 80 × 95 cm innvendig gulv og 70 cm innvendig høyde. Velg «Stor» i konfiguratoren for dette utgangspunktet, og juster etter hundens faktiske mål.',
  },
  {
    q: 'Hvor stor bør åpningen være?',
    a: 'Åpningen bør være litt høyere enn hundens skulderhøyde og så bred at den kommer lett inn uten å presse seg. En mindre åpning holder bedre på varmen, så ikke gjør den større enn nødvendig.',
  },
  {
    q: 'Hvilken takvinkel bør jeg velge?',
    a: 'Brattere tak gir bedre avrenning for regn og snø og et klassisk uttrykk. Slakere tak gir et lavere hus som er lettere å plassere under en takutstikk eller i en krok. 35–45° er et godt utgangspunkt.',
  },
  {
    q: 'Hvor bør hundehuset stå?',
    a: 'Sett det på et plant, drenerende underlag – heller, et lite støpt dekke eller klosser – så gulvet ikke ligger i fukt. Snu åpningen bort fra den vanligste vindretningen, og velg et sted med skygge om sommeren.',
  },
  {
    q: 'Hvordan holder hundehuset varmen om vinteren?',
    a: 'Det viktigste er riktig størrelse – hunden varmer opp et lite hus selv, men ikke et for stort. Et tett hus med liggende kledning, en åpning som ikke er større enn nødvendig, et tørt underlag og tørr halm eller et liggeunderlag inni holder hundehuset lunt også på kalde vinterdager.',
  },
  {
    q: 'Kan hundehuset isoleres for vinterbruk?',
    a: 'Ta kontakt hvis du ønsker et isolert hundehus, så ser vi på hva som er mulig for målene du har valgt.',
  },
  {
    q: 'Kan hundehuset leveres?',
    a: 'Ja. Kryss av for levering i konfiguratoren og skriv inn sted eller postnummer, så regnes kjøreavstanden fra Lillehammer ut og legges til prisen – 15 kr per km tur/retur, inntil 200 km. Det dekker blant annet Lillehammer, Gjøvik, Hamar, Elverum, Gudbrandsdalen, Valdres og Oslo-området. Er det lenger, gir vi deg en egen leveringspris.',
  },
  {
    q: 'Hvordan bestiller jeg?',
    a: 'Velg mål, inngang, tak og overflate i konfiguratoren, og legg hundehuset i forespørselen. Du får et endelig tilbud med pris og leveringstid før noe blir bestemt.',
  },
]

const HUNDEHUS_FAQ = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  inLanguage: 'nb-NO',
  mainEntity: FAQ.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
}

/** Utgangspunkt per hundestørrelse – innvendige mål i cm. */
const STORRELSER = [
  { key: 'liten', navn: 'Liten', hint: 'under 10 kg', eks: 'dachs, jack russell', width: 45, depth: 55, height: 40 },
  { key: 'middels', navn: 'Middels', hint: '10–25 kg', eks: 'beagle, cocker spaniel', width: 60, depth: 70, height: 55 },
  { key: 'stor', navn: 'Stor', hint: '25–40 kg', eks: 'labrador, schæfer', width: 80, depth: 95, height: 70 },
  { key: 'xl', navn: 'Ekstra stor', hint: 'over 40 kg', eks: 'berner sennen, newfoundland', width: 100, depth: 115, height: 85 },
] as const

const DETALJER = [
  { ikon: 'faHome', tittel: 'Saltak med utstikk', tekst: 'Velg takvinkel selv. Utstikket over gavl og takfot holder regn og snø unna veggene og inngangen.' },
  { ikon: 'faBorderAll', tittel: 'Liggende kledning', tekst: 'Falsede bord med hjørnebord, ført helt opp i gavlene – tett, solid og pent fra alle kanter.' },
  { ikon: 'faRulerCombined', tittel: 'Inngang etter mål', tekst: 'Bestem bredde og høyde på åpningen. Karm, overligger og vannbrett leder vannet ut fra veggen.' },
  { ikon: 'faSwatchbook', tittel: 'Overflate og tak', tekst: 'Ubehandlet, grunnet eller ferdig malt – med takbord i tre eller tett takpapp. Grunning og maling mai–september.' },
]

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

const SidebarTitle = styled.h3`
  font-size: 1.05rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
  color: ${({ theme }) => theme.colors.textDark};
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

const SizePicker = styled.div`
  margin: 0 0 1.25rem;
`

const SizeLabel = styled.div`
  font-size: 0.85rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.5rem;
`

const SizeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.4rem;

  @media (max-width: 420px) {
    grid-template-columns: repeat(2, 1fr);
  }
`

const SizeBtn = styled.button<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  padding: 0.55rem 0.3rem;
  border-radius: ${({ theme }) => theme.borderRadius.medium};
  border: 1px solid ${({ $active, theme }) => ($active ? theme.colors.accent : '#e8e1d7')};
  background: ${({ $active, theme }) => ($active ? theme.colors.accentSoft : '#fff')};
  color: ${({ $active, theme }) => ($active ? theme.colors.accentInk : theme.colors.textDark)};
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.15s ease;

  &:hover { border-color: ${({ theme }) => theme.colors.accent}; transform: translateY(-1px); }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }

  strong { font-size: 0.8rem; font-weight: 600; }
  span { font-size: 0.66rem; color: ${({ $active, theme }) => ($active ? theme.colors.accentInk : '#7a6f61')}; }
`

const SizeExample = styled.p`
  font-size: 0.72rem;
  color: #7a6f61;
  margin: 0.45rem 0 0;
  min-height: 1em;
`

const DetailGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
  margin: 0 0 1rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.smallMobile}) {
    grid-template-columns: 1fr;
  }
`

const DetailCard = styled.div`
  padding: 1.15rem 1.2rem;
  border-radius: ${({ theme }) => theme.borderRadius.large};
  background: #fff;
  border: 1px solid #ece5db;
  box-shadow: 0 1px 2px rgba(60, 42, 28, 0.04);

  .ikon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: ${({ theme }) => theme.colors.accentSoft};
    color: ${({ theme }) => theme.colors.accent};
    margin-bottom: 0.7rem;
    font-size: 0.9rem;
  }

  h4 {
    font-size: 1rem;
    font-weight: 700;
    margin: 0 0 0.35rem;
    color: ${({ theme }) => theme.colors.textDark};
  }

  && p {
    font-size: 0.93rem;
    line-height: 1.6;
    margin: 0;
  }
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
    display: flex;
    align-items: center;
    justify-content: center;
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
 * Prisgrunnlag: timepris 450 kr, uten mva (Minio er ikke mva-registrert).
 * Hundehuset er enklere enn kattehuset – minste størrelse ca. 4 t + ca. 700 kr
 * materialer + ca. 2 000 kr for henting av plank, skruer og småting (nesten likt
 * for små og store hus) → 4 500,-. Større hus prises etter overflate (vegg, gulv, tak, gavl).
 * Satsen per ekstra m² er satt etter et hus Minio har bygget: 120 × 80 × 70 cm
 * tok 8 t + ca. 4 000 kr i materialer, pluss skruer, småting og henting av
 * plank → 10 000,- (ubehandlet, paneltak, 40° takvinkel).
 */
const DEFAULT_BASE_PRICE = 4500
const KR_PER_M2 = 1121.7
const START = STORRELSER[1]

export default function HundehusPage() {
  const { data: product } = useProductBySlug('hundehus')
  const [config, setConfig] = useState<AnimalHouseConfig>({
    width: START.width,
    depth: START.depth,
    height: START.height,
    roof: 'panel',
    finish: 'natural',
    entrance: 'door',
    roofPitch: 40,
  })
  const [storrelse, setStorrelse] = useState<string>(START.key)
  const [preset, setPreset] = useState<{ width: number; depth: number; height: number }>(
    { width: START.width, depth: START.depth, height: START.height },
  )
  const valgt = STORRELSER.find((x) => x.key === storrelse)

  const velgStorrelse = (x: (typeof STORRELSER)[number]) => {
    setStorrelse(x.key)
    setPreset({ width: x.width, depth: x.depth, height: x.height })
  }

  // Egen justering av målene: størrelsesknappen er ikke lenger «valgt».
  const onConfigChange = useCallback((cfg: AnimalHouseConfig) => {
    setConfig(cfg)
    setStorrelse((naa) => {
      const s = STORRELSER.find((x) => x.key === naa)
      return s && s.width === cfg.width && s.depth === cfg.depth && s.height === cfg.height ? naa : ''
    })
  }, [])

  const baseJsonLd = product
    ? productJsonLd(product, '/produkter/hundehus', {
        alternativeNavn: ['Hundebu', 'Hundehytte', 'Hundehus i tre etter mål'],
        kategori: 'Kjæledyr > Hund > Hundehus',
        hoyestePris: 15310,
        egenskaper: [
          ['Materiale', 'Tre (furu) med liggende kledning'],
          ['Innvendig bredde', '40–120 cm'],
          ['Innvendig dybde', '40–120 cm'],
          ['Innvendig høyde', '35–90 cm'],
          ['Takvinkel', '15–50°'],
          ['Tak', 'Panel eller takpapp'],
          ['Overflate', 'Ubehandlet, grunnet eller grunnet og malt (grunning og maling mai–september)'],
          ['Inngang', 'Rektangulær åpning med karm og vannbrett, valgfri bredde og høyde'],
          ['Levering', 'Fra Lillehammer, 15 kr/km tur/retur inntil 200 km'],
        ],
      })
    : []

  useSEO({
    title: 'Hundehus i tre etter mål – tegn i 3D | Minio',
    description:
      'Hundehus i tre etter mål – fra lite hundehus til stort hundehus for labrador og schæfer. Velg størrelse, inngang, takvinkel og finish i 3D, se prisen med en gang, og få det levert. Laget på bestilling.',
    keywords: [
      'hundehus', 'hundehus i tre', 'hundehus etter mål', 'skreddersydd hundehus', 'hundebu', 'hundehytte',
      'stort hundehus', 'hundehus til stor hund', 'hundehus labrador', 'hundehus schæfer', 'hundehus golden retriever',
      'lite hundehus', 'hundehus liten hund', 'hundehus med saltak', 'hundehus utendørs', 'hundehus til hagen',
      'hundehus til vinteren', 'isolert hundehus', 'lunt hundehus', 'hundehus pris', 'kjøpe hundehus',
      'hundehus med levering', 'hundehus Lillehammer', 'hundehus Hamar', 'hundehus Gjøvik', 'hundehus Innlandet',
    ].join(', '),
    ogImage: '/images/products/hundehus.webp',
    ogImageAlt: 'Illustrasjon: hundehus i tre med saltak og liggende kledning i en norsk hage',
    jsonLd: [...baseJsonLd, HUNDEHUS_FAQ],
  })

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <Hero>
            <h1>Hundehus i tre etter mål</h1>
            <p>Tegn hundehuset i 3D – velg størrelse, inngang, tak og finish, og se prisen med en gang.</p>
            <HeroChips>
              <li><Icon name="faCheck" /> Innvendige mål etter hunden</li>
              <li><Icon name="faCheck" /> Inngang i den størrelsen du vil</li>
              <li><Icon name="faCheck" /> Laget på bestilling</li>
            </HeroChips>
          </Hero>

          <Content>
            <Container>
              <Article>
                <h2>Et tørt og lunt sted for hunden</h2>
                <p>
                  Hundehuset lages på bestilling etter målene du velger. Et hus som er{' '}
                  <strong>akkurat passe stort</strong> holder bedre på varmen enn et som er for
                  romslig – derfor setter du de innvendige målene selv, og bestemmer hvor stor
                  åpningen skal være.
                </p>

                <h3>Detaljene som gjør forskjellen</h3>
                <DetailGrid>
                  {DETALJER.map((x) => (
                    <DetailCard key={x.tittel}>
                      <span className="ikon"><Icon name={x.ikon} /></span>
                      <h4>{x.tittel}</h4>
                      <p>{x.tekst}</p>
                    </DetailCard>
                  ))}
                </DetailGrid>

                <h3>Slik finner du riktig størrelse</h3>
                <Steps>
                  <li><strong>Lengde:</strong> mål hunden fra snute til haterot. Legg til 10–15 cm – det er innvendig dybde.</li>
                  <li><strong>Høyde:</strong> mål fra bakken til toppen av hodet når hunden sitter. Innvendig høyde bør være litt over det.</li>
                  <li><strong>Åpning:</strong> litt høyere enn skulderhøyden, og bred nok til at hunden kommer lett inn.</li>
                </Steps>
                <Tips>
                  <p>
                    Usikker? Velg hundens størrelse øverst i konfiguratoren for et godt
                    utgangspunkt, og juster derfra.
                  </p>
                </Tips>

                <h3>Hundehus, hundebu eller hundehytte – til små og store hunder</h3>
                <p>
                  Uansett om du kaller det hundehus, hundebu eller hundehytte, er poenget det
                  samme: et tørt og lunt hus i tre som passer akkurat din hund. Konfiguratoren
                  dekker alt fra et lite hundehus til dachs og jack russell, via middels store
                  hunder som beagle og cocker spaniel, til{' '}
                  <strong>store hundehus til labrador, golden retriever, schæfer og berner
                  sennen</strong> – med innvendige mål opp til 120 × 120 × 90 cm.
                </p>
                <p>
                  Huset passer i hagen, på terrassen eller ved hytta, og er laget for å stå ute
                  hele året i norsk vær – med saltak, utstikk, liggende kledning og karm med
                  vannbrett over inngangen.
                </p>

                <h3>Derfor bør hunden ha sitt eget hus</h3>
                <p>
                  En hund som er mye ute trenger et sted som er sitt eget – et fast punkt der den
                  kan trekke seg tilbake, hvile og føle seg trygg:
                </p>
                <ul>
                  <li><strong>Ly for vær og vind</strong> – beskyttelse mot regn, snø, sol og trekk gjennom hele året</li>
                  <li><strong>Varme på kalde dager</strong> – et tett hus i riktig størrelse holder på kroppsvarmen</li>
                  <li><strong>Trygghet og ro</strong> – et eget «hi» gir hunden en fast plass og demper stress og uro</li>
                  <li><strong>Renere uteplass</strong> – et fast liggested samler hår, pels og skitt på ett sted</li>
                </ul>

                <h3>Hvor bør det stå?</h3>
                <p>
                  Sett hundehuset på et plant underlag som drenerer – heller, et lite støpt dekke
                  eller klosser – så gulvet aldri ligger i fukt. Snu åpningen bort fra den vanligste
                  vindretningen, og velg gjerne et sted med skygge om sommeren.
                </p>

                <h3>Slik bestiller du</h3>
                <Steps>
                  <li><strong>Tegn hundehuset</strong> – velg størrelse, inngang, takvinkel, tak, overflate og eventuell levering. Modellen og prisen oppdateres mens du justerer.</li>
                  <li><strong>Legg det i forespørselen</strong> – en skisse av modellen og alle målene følger med.</li>
                  <li><strong>Få et endelig tilbud</strong> – med pris og leveringstid, før noe er bestemt.</li>
                </Steps>

                <h3>Ofte stilte spørsmål om hundehus</h3>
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
                <SizePicker>
                  <SizeLabel>Hvor stor er hunden?</SizeLabel>
                  <SizeGrid role="group" aria-label="Hundens størrelse">
                    {STORRELSER.map((x) => (
                      <SizeBtn key={x.key} type="button" $active={storrelse === x.key}
                        aria-pressed={storrelse === x.key} onClick={() => velgStorrelse(x)}>
                        <strong>{x.navn}</strong>
                        <span>{x.hint}</span>
                      </SizeBtn>
                    ))}
                  </SizeGrid>
                  <SizeExample>
                    {valgt ? `F.eks. ${valgt.eks} – juster gjerne målene under.` : 'Egne mål – velg en størrelse for å starte på nytt.'}
                  </SizeExample>
                </SizePicker>
                <SidebarTitle>Pris kalkulator</SidebarTitle>
                <AnimalHousePriceCalculator
                  type="Hundehus"
                  basePrice={product?.basePrice ?? DEFAULT_BASE_PRICE}
                  width={{ min: 40, max: 120 }}
                  depth={{ min: 40, max: 120 }}
                  height={{ min: 35, max: 90 }}
                  volumeCostFactor={0.004}
                  arealKrPerM2={KR_PER_M2}
                  finishPrices={{ primed: 600, painted: 1200 }}
                  roofPrices={{ felt: 300 }}
                  roofPitch={{ min: 15, max: 50, standard: 40 }}
                  preset={preset}
                  onConfigChange={onConfigChange}
                />
              </Sidebar>
            </Container>

            <KundeOmtaler kategori="hundehus" produktId="https://minio.no/produkter/hundehus#produkt" produktNavn={product?.title} />

            <RelatedProducts currentSlug="hundehus" />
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
