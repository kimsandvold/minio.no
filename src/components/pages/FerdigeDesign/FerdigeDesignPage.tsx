import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import { useSEO } from '../../../hooks/useSEO'
import { Knapp, Reveal, Seksjon, SideHode, Wrap } from '../../editorial'
import { hentPubliserteFerdigDesign } from '../../../services/ferdigDesignService'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import FerdigDesignKort from './FerdigDesignKort'
import Icon from '../../shared/Icon'
import { MODELLNAVN, kr } from './ferdigDesignTekst'

/**
 * Butikken: ferdige, forhåndsdesignede modeller som selges som byggeplan.
 * Admin publiserer dem fra designverktøyet (Bestill-fanen → «Publiser»).
 */
export default function FerdigeDesignPage() {
  const [liste, setListe] = useState<FerdigDesign[] | null>(null)
  const [feil, setFeil] = useState(false)
  const [filter, setFilter] = useState('alle')

  useEffect(() => {
    hentPubliserteFerdigDesign().then(setListe).catch(() => { setFeil(true); setListe([]) })
  }, [])

  // Strukturerte data settes først når lista er hentet – prerender venter på
  // JSON-LD-en, så den statiske HTML-en får med selve byggeplanene.
  const jsonLd = useMemo(() => (liste === null ? undefined : lagJsonLd(liste)), [liste])

  useSEO({
    title: 'Ferdige byggeplaner – tegninger og materialliste som PDF | Minio',
    description: 'Digitale byggeplaner (PDF) for carport, garasje, drivhus og mer: målsatte tegninger, kappliste og materialliste. Du bygger selv – materialer er ikke med.',
    keywords: 'ferdig byggeplan, byggetegning carport, tegning garasje, drivhus tegning, byggeplan pdf, materialliste, kappliste',
    ogImageAlt: 'Ferdige byggeplaner fra Minio – tegninger og materialliste som PDF',
    jsonLd,
  })

  const modeller = useMemo(() => [...new Set((liste ?? []).map((f) => f.templateId))], [liste])
  const synlige = (liste ?? []).filter((f) => filter === 'alle' || f.templateId === filter)
  const laveste = liste?.length ? Math.min(...liste.map((f) => f.pris)) : null

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow="Ferdige byggeplaner"
            tittel="Planen er klar. Du bygger."
            ingress={<>Her kjøper du en <strong>digital byggeplan (PDF)</strong> – målsatte tegninger, kappliste, materialliste og montering trinn for trinn. Materialer, levering og bygging er ikke inkludert. Kjøp planen som den er, eller tilpass designet i 3D først.</>}
            handlinger={<Knapp to="/designverktoy" $variant="glass">Design selv fra bunnen</Knapp>}
          >
            {laveste !== null && (
              <Fakta>
                <li><strong>{liste?.length}</strong><span>{liste?.length === 1 ? 'byggeplan' : 'byggeplaner'}</span></li>
                <li><strong>fra {kr(laveste)}</strong><span>for byggeplanen</span></li>
                <li><strong>PDF</strong><span>lastes ned med én gang</span></li>
              </Fakta>
            )}
          </SideHode>

          <Seksjon>
            <Wrap>
              <Info>
                <InfoIkon><Icon name="faFilePdf" /></InfoIkon>
                <div>
                  <b>Du kjøper en byggeplan – ikke et ferdig produkt</b>
                  <span>Planen leveres digitalt som PDF. Ingen materialer, frakt eller montering er inkludert – du (eller snekkeren din) bygger etter planen, og materiallisten viser hva du må handle inn.</span>
                </div>
              </Info>

              {modeller.length > 1 && (
                <Filterrad role="group" aria-label="Filtrer på modell">
                  {['alle', ...modeller].map((m) => (
                    <FilterKnapp key={m} type="button" aria-pressed={filter === m} $aktiv={filter === m} onClick={() => setFilter(m)}>
                      {m === 'alle' ? 'Alle' : MODELLNAVN[m] ?? m}
                      <small>{m === 'alle' ? liste?.length : liste?.filter((f) => f.templateId === m).length}</small>
                    </FilterKnapp>
                  ))}
                </Filterrad>
              )}

              {liste === null ? (
                <Grid>{Array.from({ length: 6 }, (_, i) => <Skjelett key={i} />)}</Grid>
              ) : synlige.length === 0 ? (
                <Tom>
                  <h3>{feil ? 'Kunne ikke hente byggeplanene' : 'Ingen ferdige byggeplaner ennå'}</h3>
                  <p>{feil ? 'Prøv å laste siden på nytt.' : 'Vi legger ut de første snart. I mellomtiden kan du tegne ditt eget i designverktøyet – helt gratis.'}</p>
                  <Knapp to="/designverktoy">Til designverktøyet</Knapp>
                </Tom>
              ) : (
                <Grid aria-live="polite">
                  {synlige.map((f, i) => (
                    <Reveal key={f.id} forsinkelse={(i % 3) * 70}>
                      <FerdigDesignKort f={f} />
                    </Reveal>
                  ))}
                </Grid>
              )}
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

const SITE_URL = 'https://minio.no'

/** CollectionPage + ItemList over byggeplanene, hver som et digitalt produkt (PDF). */
function lagJsonLd(liste: FerdigDesign[]) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': `${SITE_URL}/ferdige-design#page`,
      name: 'Ferdige byggeplaner',
      url: `${SITE_URL}/ferdige-design`,
      inLanguage: 'nb-NO',
      description:
        'Digitale byggeplaner (PDF) med målsatte tegninger, kappliste, materialliste og montering trinn for trinn. Kjøperen bygger selv eller med egen snekker – materialer, frakt og montering er ikke inkludert.',
      isPartOf: { '@id': `${SITE_URL}/#website` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Ferdige byggeplaner', item: `${SITE_URL}/ferdige-design` },
      ],
    },
    ...(liste.length
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: 'Ferdige byggeplaner (PDF)',
            numberOfItems: liste.length,
            itemListElement: liste.map((f, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              url: `${SITE_URL}/ferdige-design/${f.id}`,
              name: `Byggeplan: ${f.navn} (PDF)`,
            })),
          },
        ]
      : []),
  ]
}

const Fakta = styled.ul`
  list-style: none;
  margin: 0;
  padding: 2rem 0 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
  border-top: 1px solid ${({ theme }) => theme.colors.borderInverted};
  li { display: flex; flex-direction: column; gap: 0.3rem; }
  strong { font-size: clamp(1.6rem, 3vw, 2.4rem); font-weight: 600; letter-spacing: -0.03em; color: ${({ theme }) => theme.colors.inkInverted}; }
  span { font-size: 0.92rem; color: ${({ theme }) => theme.colors.inkInvertedMuted}; }
  @media (max-width: 640px) { grid-template-columns: 1fr 1fr; }
`

const Filterrad = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  margin-bottom: 2rem;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.sunken};
`

const FilterKnapp = styled.button<{ $aktiv: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 38px;
  padding: 0 1rem;
  border: none;
  border-radius: 999px;
  background: ${({ $aktiv, theme }) => ($aktiv ? theme.colors.surface : 'transparent')};
  box-shadow: ${({ $aktiv }) => ($aktiv ? '0 1px 3px rgba(16,24,40,0.1)' : 'none')};
  color: ${({ $aktiv, theme }) => ($aktiv ? theme.colors.ink : theme.colors.inkMuted)};
  font: inherit;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  small { font-size: 0.75rem; color: ${({ theme }) => theme.colors.inkSubtle}; }
`

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.5rem;
  @media (max-width: 640px) { grid-template-columns: 1fr; }
`

const Skjelett = styled.div`
  aspect-ratio: 4 / 4.3;
  border-radius: 24px;
  background: linear-gradient(90deg, #eef0f3 0%, #f7f8fa 50%, #eef0f3 100%);
  background-size: 200% 100%;
  animation: skimmer 1.4s ease-in-out infinite;
  @keyframes skimmer { to { background-position: -200% 0; } }
`

const Tom = styled.div`
  max-width: 520px;
  margin: 2rem auto;
  text-align: center;
  h3 { margin: 0 0 0.5rem; font-size: 1.4rem; font-weight: 600; letter-spacing: -0.02em; }
  p { margin: 0 0 1.5rem; color: ${({ theme }) => theme.colors.inkMuted}; line-height: 1.6; }
`

const Info = styled.div`
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  margin-bottom: 2rem;
  padding: 1.1rem 1.25rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
  div { display: flex; flex-direction: column; gap: 0.25rem; }
  b { font-size: 1rem; font-weight: 600; }
  span { font-size: 0.92rem; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const InfoIkon = styled.i`
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  background: #fdeee6;
  color: #bf4b1c;
  font-size: 1.1rem;
`
