import { useEffect, useMemo } from 'react'
import styled from 'styled-components'
import { Link, useLocation } from 'react-router-dom'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import ProductModal from '../../shared/ProductModal/ProductModal'
import NewsletterModal from '../../shared/NewsletterModal/NewsletterModal'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { useSEO } from '../../../hooks/useSEO'
import { useAllProducts } from '../../../hooks/useProducts'
import { useActivePoll } from '../../../hooks/useActivePoll'
import PollCard from '../../sections/Portfolio/PollCard'
import { Eyebrow, Knapp, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import ProduktKort, { ProduktKortSkjelett } from '../../editorial/ProduktKort'
import { sorterEtterSesong } from '../../../data/sesong'
import { I_DESIGNVERKTOYET } from '../../../data/products'
import ArsskifteFelt from '../../shared/ArsskifteFelt'
import FerdigeDesignSeksjon from '../FerdigeDesign/FerdigeDesignSeksjon'
import { FERDIGE_DESIGN, planJsonLd, useFerdigeDesign } from '../FerdigeDesign/ferdigeDesignListe'

const SITE_URL = 'https://minio.no'

const ANDRE_VEIER = [
  {
    ikon: 'faCube',
    tittel: 'Design selv i 3D',
    tekst: 'Carport, terrasse, pergola og mer – tegn med dine mål og få materialliste og byggeplan.',
    til: '/designverktoy',
    cta: 'Åpne designverktøyet',
  },
  {
    ikon: 'faLightbulb',
    tittel: 'Har du en egen idé?',
    tekst: 'Få prisanslag på tre trykk og et personlig svar – også på prosjekter som ikke står her.',
    til: '/prosjekthjelp',
    cta: 'Få prisanslag',
  },
]

/**
 * Utstillingsvinduet: det Minio lager som ikke kan tegnes i designverktøyet, og
 * de ferdige designene som selges som byggeplan. De to holdes tydelig fra
 * hverandre, så ingen kjøper en PDF i den tro at de får et møbel.
 *
 * Produkter som også finnes i designverktøyet står ikke som kort, men sidene
 * deres lever videre på samme adresse (viktig for søk).
 */
export default function ProdukterPage() {
  const { data: alle, loading } = useAllProducts()
  // Det som er i sesong først – se src/data/sesong.ts.
  const produkter = sorterEtterSesong(alle.filter((p) => !I_DESIGNVERKTOYET[p.slug]))
  const iDesigneren = alle.filter((p) => I_DESIGNVERKTOYET[p.slug])
  const { liste, feil } = useFerdigeDesign()
  const planLd = useMemo(() => (liste === null ? [] : planJsonLd(liste.filter((f) => f.publisert))), [liste])
  const { activePollId } = useActivePoll()
  const { hash, key } = useLocation()

  useSEO({
    title: 'Produkter og ferdige byggeplaner (PDF) – Minio',
    description: 'Hundehus, kattehus, krakk og robotklippergarasje laget på bestilling – og ferdige byggeplaner (PDF) for carport, garasje, drivhus og mer som du bygger selv.',
    keywords: 'treprodukter på bestilling, hundehus, kattehus, plantestativ, robotklippergarasje, ferdig byggeplan, byggetegning carport, tegning garasje, drivhus tegning, byggeplan pdf, materialliste, kappliste',
    ogImageAlt: 'Produkter og ferdige byggeplaner fra Minio',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Produkter og ferdige byggeplaner',
        url: `${SITE_URL}/produkter`,
        inLanguage: 'nb-NO',
        mainEntity: {
          '@type': 'ItemList',
          name: 'Laget av Minio',
          itemListElement: (produkter ?? []).map((pr, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: pr.title,
            url: `${SITE_URL}/produkter/${pr.slug}`,
          })),
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Produkter', item: `${SITE_URL}/produkter` },
        ],
      },
      ...planLd,
    ],
  })

  // #laget-av-minio og #ferdige-design. Står etter useSEO, som ruller til toppen
  // ved sidebytte. `key` er med så et nytt trykk på samme lenke virker.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [hash, key])

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow="Laget av oss, eller bygget av deg"
            tittel="Produkter"
            ingress={
              <>
                Bestill noe vi lager på verkstedet, eller kjøp en ferdig byggeplan (PDF) og bygg det
                selv.
              </>
            }
            handlinger={
              <>
                <Knapp to="#laget-av-minio" $variant="hvit">Laget av Minio</Knapp>
                <Knapp to={FERDIGE_DESIGN} $variant="glass">Ferdige design (PDF)</Knapp>
              </>
            }
          />

          <ArsskifteFelt kompakt />

          <Seksjon id="laget-av-minio" style={{ scrollMarginTop: '4.5rem' }}>
            <Wrap>
              <Innledning>
                <Eyebrow>Laget på bestilling</Eyebrow>
                <Tittel>Laget av Minio.</Tittel>
              </Innledning>
              <Grid aria-busy={loading}>
                {loading
                  ? Array.from({ length: 4 }, (_, i) => <ProduktKortSkjelett key={i} />)
                  : produkter.map((p, i) => (
                      <Reveal key={p.id} forsinkelse={(i % 4) * 80}>
                        <ProduktKort produkt={p} medBeskrivelse />
                      </Reveal>
                    ))}
                {!loading && activePollId && <PollCard pollId={activePollId} />}
              </Grid>
              <Tegnselv>
                <p>Disse bygger vi også når vi har tid. Du tegner dem i 3D med dine egne mål:</p>
                <ul>
                  {iDesigneren.map((p) => (
                    <li key={p.slug}>
                      <Link to={`/designverktoy/${I_DESIGNVERKTOYET[p.slug].id}`}>{I_DESIGNVERKTOYET[p.slug].navn}</Link>
                    </li>
                  ))}
                </ul>
                <p className="les">
                  Priser og detaljer:{' '}
                  {iDesigneren.map((p, i) => (
                    <span key={p.slug}>
                      {i > 0 && (i === iDesigneren.length - 1 ? ' og ' : ', ')}
                      <Link to={`/produkter/${p.slug}`}>{I_DESIGNVERKTOYET[p.slug].navn.toLowerCase()}</Link>
                    </span>
                  ))}
                </p>
              </Tegnselv>
            </Wrap>
          </Seksjon>

          <FerdigeDesignSeksjon liste={liste} feil={feil} />

          <Seksjon>
            <Wrap>
              <Reveal>
                <Eyebrow>Finner du ikke det du leter etter?</Eyebrow>
                <Tittel>Større prosjekter starter i 3D.</Tittel>
              </Reveal>
              <Veier>
                {ANDRE_VEIER.map((v, i) => (
                  <Reveal key={v.til} forsinkelse={i * 90}>
                    <Vei to={v.til}>
                      <VeiIkon><Icon name={v.ikon} /></VeiIkon>
                      <h3>{v.tittel}</h3>
                      <p>{v.tekst}</p>
                      <VeiCta>
                        {v.cta} <Icon name="faArrowRight" />
                      </VeiCta>
                    </Vei>
                  </Reveal>
                ))}
              </Veier>
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
      <ProductModal />
      <NewsletterModal />
    </>
  )
}

const Innledning = styled.div`
  margin-bottom: clamp(2rem, 4vw, 3rem);
`

const Tegnselv = styled.div`
  margin-top: clamp(2.5rem, 5vw, 4rem);
  padding-top: 1.75rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};

  p {
    margin: 0 0 1rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  ul {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
  }
  .les {
    margin: 1.25rem 0 0;
    font-size: 0.95rem;
    line-height: 1.9;
  }
  .les a {
    color: ${({ theme }) => theme.colors.accent};
  }
  li a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 1.1rem;
    border-radius: 999px;
    background: ${({ theme }) => theme.colors.surface};
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
    color: ${({ theme }) => theme.colors.ink};
    font-weight: 500;
    text-decoration: none;
    transition: box-shadow ${({ theme }) => theme.transitions.default};
  }
  li a:hover {
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.accent};
  }
`

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3rem 1.5rem;

  @media (max-width: 960px) {
    grid-template-columns: repeat(2, 1fr);
    gap: 2.5rem 1rem;
  }

  /* Mobil: to kolonner som i en nettbutikk – bilde, navn og pris er nok. */
  @media (max-width: 520px) {
    gap: 2rem 0.75rem;

    .beskrivelse {
      display: none;
    }
  }
`

const Veier = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1.25rem;
  margin-top: clamp(2rem, 4vw, 3rem);

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
  }
`

const Vei = styled(Link)`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 2rem;
  border-radius: 24px;
  background: ${({ theme }) => theme.colors.surface};
  color: inherit;
  text-decoration: none;
  transition: transform ${({ theme }) => theme.transitions.soft}, box-shadow ${({ theme }) => theme.transitions.soft};

  h3 {
    margin: 1.5rem 0 0.5rem;
    font-size: 1.6rem;
    letter-spacing: -0.03em;
  }

  p {
    margin: 0 0 1.75rem;
    color: ${({ theme }) => theme.colors.inkMuted};
    max-width: 44ch;
  }

  &:hover {
    transform: translateY(-4px);
    box-shadow: 0 24px 48px rgba(28, 26, 24, 0.08);
  }

  &:hover svg:last-child {
    transform: translateX(4px);
  }

  @media (prefers-reduced-motion: reduce) {
    &:hover {
      transform: none;
    }
  }
`

const VeiIkon = styled.span`
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  font-size: 1.15rem;
  color: ${({ theme }) => theme.colors.accent};
  background: ${({ theme }) => theme.colors.accentSoft};
`

const VeiCta = styled.span`
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.accent};

  svg {
    font-size: 0.8em;
    transition: transform ${({ theme }) => theme.transitions.default};
  }
`
