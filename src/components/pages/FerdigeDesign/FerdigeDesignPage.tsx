import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import { useSEO } from '../../../hooks/useSEO'
import { Eyebrow, Handlingsknapp, Knapp, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import { hentAlleFerdigDesign, hentPubliserteFerdigDesign } from '../../../services/ferdigDesignService'
import { useAuthContext } from '../../../context/AuthContext'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import FerdigDesignKort from './FerdigDesignKort'
import GavekortProduktKort from './GavekortProduktKort'
import Icon from '../../shared/Icon'
import ArsskifteFelt from '../../shared/ArsskifteFelt'
import { INNEPROSJEKTER, gjeldendeArsskifte } from '../../../data/arsskifte'
import { naa } from '../../../utils/naa'
import { MODELLNAVN, kr } from './ferdigDesignTekst'

/**
 * Butikken: ferdige, forhåndsdesignede modeller som selges som byggeplan.
 * Admin publiserer dem fra designverktøyet (Bestill-fanen → «Publiser»).
 *
 * Fra 15. november til julaften løftes planene fram som julegave – en PDF
 * kommer alltid fram i tide. Etter jul forsvinner julebiten av seg selv.
 * Forhåndsvis med ?jul=1.
 */

type Sortering = 'anbefalt' | 'nyest' | 'billigst' | 'dyrest'

const SORTERING: { id: Sortering; navn: string }[] = [
  { id: 'anbefalt', navn: 'Anbefalt' },
  { id: 'nyest', navn: 'Nyeste først' },
  { id: 'billigst', navn: 'Pris: lav til høy' },
  { id: 'dyrest', navn: 'Pris: høy til lav' },
]

/** Dager til julaften i juletida (15. nov–24. des), ellers null. */
function dagerTilJul(idag = naa(), tving = false): number | null {
  const ar = idag.getFullYear()
  const start = new Date(ar, 10, 15)
  const julaften = new Date(ar, 11, 24)
  const dag = new Date(ar, idag.getMonth(), idag.getDate())
  if (!tving && (dag < start || dag > julaften)) return null
  return Math.max(0, Math.round((julaften.getTime() - dag.getTime()) / 86_400_000))
}

const tid = (f: FerdigDesign) => f.createdAt?.toMillis?.() ?? 0

const INNHOLD = [
  { ikon: 'faRulerCombined', tittel: 'Målsatte tegninger', tekst: 'Tegninger med alle mål – lett å lese også for den som ikke har bygd før.' },
  { ikon: 'faClipboardList', tittel: 'Kappliste', tekst: 'Hver bit med lengde og antall, så du kapper riktig første gang og sparer materialer.' },
  { ikon: 'faCartShopping', tittel: 'Materialliste', tekst: 'Alt du må handle, med dimensjoner og veiledende pris. Ta den med til trelasten.' },
  { ikon: 'faHammer', tittel: 'Montering trinn for trinn', tekst: 'Fra fundament til tak, i riktig rekkefølge.' },
] as const

const STEG = [
  { tittel: 'Velg en plan', tekst: 'Kjøp den som den er, eller tilpass mål og detaljer i 3D først – gratis.' },
  { tittel: 'Betal med kort', tekst: 'Visa, Mastercard, Apple Pay eller Google Pay. Trygt via Stripe, kvittering på e-post.' },
  { tittel: 'Last ned med én gang', tekst: 'PDF-en er klar på sekundet og ligger alltid under Min profil → Mine kjøp.' },
]

const SPORSMAL: { sp: string; svar: string }[] = [
  {
    sp: 'Kan jeg gi byggeplanen bort som gave?',
    svar: 'Ja. Du laster ned PDF-en og kan skrive den ut, legge den i en konvolutt eller sende den videre på e-post. Planen ligger også trygt under Min profil → Mine kjøp, så du kan laste den ned igjen når som helst. Usikker på hvilken plan eller hvilke mål? Gi et gavekort (minio.no/gavekort) – da velger mottakeren selv.',
  },
  {
    sp: 'Er materialer eller bygging med?',
    svar: 'Nei. Du kjøper en digital byggeplan. Du – eller snekkeren din – bygger etter planen, og materiallisten viser hva du må handle inn.',
  },
  {
    sp: 'Kan jeg endre mål før jeg kjøper?',
    svar: 'Ja. Trykk «Tilpass i 3D» på planen, endre mål og detaljer i designverktøyet, og kjøp planen for din versjon. Tegninger og lister regnes ut på nytt.',
  },
  {
    sp: 'Hvordan betaler jeg?',
    svar: 'Med kort, Apple Pay eller Google Pay via Stripe – eller mot faktura. Ved kortbetaling er planen klar med én gang.',
  },
  {
    sp: 'Kan jeg angre kjøpet?',
    svar: 'Byggeplanen er digitalt innhold som leveres med én gang. Når du ber om det og planen er levert, bortfaller angreretten. Se salgsbetingelsene for detaljer.',
  },
]

export default function FerdigeDesignPage() {
  const [params, setParams] = useSearchParams()
  const [liste, setListe] = useState<FerdigDesign[] | null>(null)
  const [feil, setFeil] = useState(false)
  const [sok, setSok] = useState('')
  const filter = params.get('modell') ?? 'alle'
  const sortering = (params.get('sorter') as Sortering) ?? 'anbefalt'
  const jul = dagerTilJul(naa(), params.get('jul') === '1')

  const { isAdmin } = useAuthContext()

  // Admin ser også utkast (skjulte design), merket «Utkast» – ellers blir et
  // skjult design umulig å finne igjen.
  useEffect(() => {
    ;(isAdmin ? hentAlleFerdigDesign() : hentPubliserteFerdigDesign())
      .then(setListe)
      .catch(() => { setFeil(true); setListe([]) })
  }, [isAdmin])

  // Strukturerte data settes først når lista er hentet – prerender venter på
  // JSON-LD-en, så den statiske HTML-en får med selve byggeplanene.
  const jsonLd = useMemo(() => (liste === null ? undefined : lagJsonLd(liste.filter((f) => f.publisert))), [liste])

  useSEO({
    title: 'Ferdige byggeplaner – tegninger og materialliste som PDF | Minio',
    description: 'Digitale byggeplaner (PDF) for carport, garasje, drivhus og mer: målsatte tegninger, kappliste og materialliste. Last ned med én gang – også en perfekt gave til hobbysnekkeren.',
    keywords: 'ferdig byggeplan, byggetegning carport, tegning garasje, drivhus tegning, byggeplan pdf, materialliste, kappliste, julegave hobbysnekker, gave til han som har alt',
    ogImageAlt: 'Ferdige byggeplaner fra Minio – tegninger og materialliste som PDF',
    jsonLd,
  })

  const sett = (nokkel: string, verdi: string, standard: string) => {
    const neste = new URLSearchParams(params)
    if (verdi === standard) neste.delete(nokkel)
    else neste.set(nokkel, verdi)
    setParams(neste, { replace: true, preventScrollReset: true })
  }

  const modeller = useMemo(() => [...new Set((liste ?? []).map((f) => f.templateId))], [liste])
  const synlige = useMemo(() => {
    const q = sok.trim().toLowerCase()
    const treff = (liste ?? []).filter(
      (f) =>
        (filter === 'alle' || f.templateId === filter) &&
        (!q || `${f.navn} ${f.kortBeskrivelse ?? ''} ${MODELLNAVN[f.templateId] ?? ''}`.toLowerCase().includes(q)),
    )
    if (sortering === 'nyest') return [...treff].sort((a, b) => tid(b) - tid(a))
    if (sortering === 'billigst') return [...treff].sort((a, b) => a.pris - b.pris)
    if (sortering === 'dyrest') return [...treff].sort((a, b) => b.pris - a.pris)
    // I romjula og januar står det som kan bygges inne, først.
    if (gjeldendeArsskifte()) {
      const inne = (f: FerdigDesign) => Number(INNEPROSJEKTER.includes(f.templateId))
      return [...treff].sort((a, b) => inne(b) - inne(a))
    }
    return treff
  }, [liste, filter, sok, sortering])
  const laveste = liste?.length ? Math.min(...liste.map((f) => f.pris)) : null
  const filtrert = filter !== 'alle' || sok.trim() !== ''
  const nullstill = () => { setSok(''); sett('modell', 'alle', 'alle') }

  const tilPlanene = () => document.getElementById('planer')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow={jul !== null ? <><Icon name="faGift" /> Julegave til hobbysnekkeren</> : 'Ferdige byggeplaner'}
            tittel={jul !== null ? 'Gi bort et byggeprosjekt.' : 'Planen er klar. Du bygger.'}
            ingress={
              jul !== null ? (
                <>En <strong>ferdig byggeplan (PDF)</strong> med tegninger, kappliste, materialliste og montering trinn for trinn. Til pappa, svigerfar, kjæresten – eller deg selv. Betal, last ned og legg den under treet: den kommer alltid fram i tide.</>
              ) : (
                <>Her kjøper du en <strong>digital byggeplan (PDF)</strong> – målsatte tegninger, kappliste, materialliste og montering trinn for trinn. Materialer, levering og bygging er ikke inkludert. Kjøp planen som den er, eller tilpass designet i 3D først.</>
              )
            }
            handlinger={
              <>
                <Handlingsknapp type="button" $variant="hvit" onClick={tilPlanene}>Se byggeplanene <Icon name="faArrowDown" /></Handlingsknapp>
                {jul !== null
                  ? <Knapp to="/gavekort" $variant="glass"><Icon name="faGift" /> Gi et gavekort</Knapp>
                  : <Knapp to="/designverktoy" $variant="glass">Design selv fra bunnen</Knapp>}
              </>
            }
          >
            {laveste !== null && (
              <Fakta>
                <li><strong>{liste?.length}</strong><span>{liste?.length === 1 ? 'byggeplan' : 'byggeplaner'}</span></li>
                <li><strong>fra {kr(laveste)}</strong><span>for byggeplanen</span></li>
                {jul !== null ? (
                  <li><strong>{jul === 0 ? 'I dag' : `${jul} ${jul === 1 ? 'dag' : 'dager'}`}</strong><span>{jul === 0 ? 'er det julaften – planen kommer på sekundet' : 'til julaften – planen kommer på sekundet'}</span></li>
                ) : (
                  <li><strong>PDF</strong><span>lastes ned med én gang</span></li>
                )}
              </Fakta>
            )}
          </SideHode>

          <ArsskifteFelt kompakt />

          {jul !== null && (
            <JuleBand aria-label="Byggeplan som julegave">
              <Wrap>
                <JuleGrid>
                  <JulePunkt>
                    <i><Icon name="faBolt" /></i>
                    <div><b>Fram i tide, garantert</b><span>Ingen frakt og ingen ventetid. Kjøp på lille julaften og ha den klar på julaften.</span></div>
                  </JulePunkt>
                  <JulePunkt>
                    <i><Icon name="faPrint" /></i>
                    <div><b>Skriv ut og pakk inn</b><span>Legg planen i en konvolutt – gjerne sammen med en tommestokk eller en eske skruer.</span></div>
                  </JulePunkt>
                  <JulePunkt>
                    <i><Icon name="faSliders" /></i>
                    <div><b>Tilpass før du gir</b><span>Endre mål og detaljer i 3D først, så passer prosjektet hagen og plassen.</span></div>
                  </JulePunkt>
                </JuleGrid>
              </Wrap>
            </JuleBand>
          )}

          <Seksjon id="planer" style={{ scrollMarginTop: '5rem', paddingTop: 'clamp(2.5rem, 5vw, 4rem)' }}>
            <Wrap>
              <Verktoy>
                <Sok>
                  <Icon name="faSearch" />
                  <input
                    type="search"
                    value={sok}
                    onChange={(e) => setSok(e.target.value)}
                    placeholder="Søk – f.eks. carport, drivhus, vedskjul"
                    aria-label="Søk i byggeplanene"
                  />
                  {sok && <button type="button" onClick={() => setSok('')} aria-label="Tøm søket"><Icon name="faXmark" /></button>}
                </Sok>
                <Sorter>
                  <span>Sorter</span>
                  <select value={sortering} onChange={(e) => sett('sorter', e.target.value, 'anbefalt')} aria-label="Sorter byggeplanene">
                    {SORTERING.map((s) => <option key={s.id} value={s.id}>{s.navn}</option>)}
                  </select>
                </Sorter>
              </Verktoy>

              {modeller.length > 1 && (
                <Filterrad role="group" aria-label="Filtrer på modell">
                  {['alle', ...modeller].map((m) => (
                    <FilterKnapp key={m} type="button" aria-pressed={filter === m} $aktiv={filter === m} onClick={() => sett('modell', m, 'alle')}>
                      {m === 'alle' ? 'Alle' : MODELLNAVN[m] ?? m}
                      <small>{m === 'alle' ? liste?.length : liste?.filter((f) => f.templateId === m).length}</small>
                    </FilterKnapp>
                  ))}
                </Filterrad>
              )}

              {liste === null && (
                <Henter role="status"><Icon name="faSpinner" spin /> Henter byggeplanene …</Henter>
              )}
              {liste !== null && liste.length > 0 && (
                <Antall aria-live="polite">
                  {synlige.length === liste.length ? `${liste.length} ${liste.length === 1 ? 'byggeplan' : 'byggeplaner'}` : `Viser ${synlige.length} av ${liste.length}`}
                  {filtrert && <button type="button" onClick={nullstill}>Nullstill</button>}
                </Antall>
              )}

              {liste === null ? (
                <Grid>{Array.from({ length: 6 }, (_, i) => <Skjelett key={i} aria-hidden="true"><i /><b /><span /><span /></Skjelett>)}</Grid>
              ) : synlige.length === 0 ? (
                <Tom>
                  {liste.length > 0 ? (
                    <>
                      <h3>Ingen treff</h3>
                      <p>Fant ingen byggeplan som passer søket. Prøv et annet ord – eller tegn akkurat det du vil ha selv.</p>
                      <Handlingsknapp type="button" onClick={nullstill}>Vis alle byggeplanene</Handlingsknapp>
                    </>
                  ) : (
                    <>
                      <h3>{feil ? 'Kunne ikke hente byggeplanene' : 'Ingen ferdige byggeplaner ennå'}</h3>
                      <p>{feil ? 'Prøv å laste siden på nytt.' : 'Vi legger ut de første snart. I mellomtiden kan du tegne ditt eget i designverktøyet – helt gratis.'}</p>
                      <Knapp to="/designverktoy">Til designverktøyet</Knapp>
                    </>
                  )}
                </Tom>
              ) : (
                <Grid>
                  {synlige.map((f, i) => (
                    <Fragment key={f.id}>
                      {/* Gavekortet står blant planene (ikke ved søk/filter): før jul som nr. 3, ellers sist. */}
                      {!filtrert && i === 2 && jul !== null && (
                        <Reveal forsinkelse={(i % 3) * 70}><GavekortProduktKort /></Reveal>
                      )}
                      <Reveal forsinkelse={(i % 3) * 70}>
                        <FerdigDesignKort f={f} />
                      </Reveal>
                    </Fragment>
                  ))}
                  {!filtrert && (jul === null || synlige.length <= 2) && (
                    <Reveal forsinkelse={(synlige.length % 3) * 70}><GavekortProduktKort /></Reveal>
                  )}
                </Grid>
              )}

              <Info>
                <InfoIkon><Icon name="faFilePdf" /></InfoIkon>
                <div>
                  <b>Du kjøper en byggeplan – ikke et ferdig produkt</b>
                  <span>Planen leveres digitalt som PDF. Ingen materialer, frakt eller montering er inkludert – du (eller snekkeren din) bygger etter planen, og materiallisten viser hva du må handle inn.</span>
                </div>
              </Info>

              <GaveBand to="/gavekort">
                <i><Icon name="faGift" /></i>
                <div>
                  <b>Usikker på hvilken plan som passer?</b>
                  <span>Gi et gavekort – mottakeren velger selv, eller designer sitt eget prosjekt i 3D. Klart på sekundet.</span>
                </div>
                <em>Lag gavekort <Icon name="faArrowRight" /></em>
              </GaveBand>
            </Wrap>
          </Seksjon>

          <Seksjon $flate="surface">
            <Wrap>
              <Eyebrow>Dette får du</Eyebrow>
              <Tittel>Alt som trengs for å bygge selv.</Tittel>
              <InnholdGrid>
                {INNHOLD.map((x, i) => (
                  <Reveal key={x.tittel} forsinkelse={i * 70}>
                    <InnholdKort>
                      <i><Icon name={x.ikon} /></i>
                      <h3>{x.tittel}</h3>
                      <p>{x.tekst}</p>
                    </InnholdKort>
                  </Reveal>
                ))}
              </InnholdGrid>

              <Steg>
                {STEG.map((s, i) => (
                  <li key={s.tittel}>
                    <span>{i + 1}</span>
                    <div><b>{s.tittel}</b><p>{s.tekst}</p></div>
                  </li>
                ))}
              </Steg>
            </Wrap>
          </Seksjon>

          <Seksjon>
            <Wrap>
              <SporsmalGrid>
                <div>
                  <Eyebrow>Spørsmål og svar</Eyebrow>
                  <Tittel>Lurer du på noe?</Tittel>
                  <SporsmalIngress>
                    Finner du ikke svaret, <Link to="/kontakt">send oss en melding</Link>. Vilkårene står i{' '}
                    <Link to="/salgsbetingelser">salgsbetingelsene</Link>.
                  </SporsmalIngress>
                </div>
                <Sporsmal>
                  {SPORSMAL.map((q) => (
                    <details key={q.sp}>
                      <summary>{q.sp}<Icon name="faChevronDown" /></summary>
                      <p>{q.svar}</p>
                    </details>
                  ))}
                </Sporsmal>
              </SporsmalGrid>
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
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: SPORSMAL.map((q) => ({
        '@type': 'Question',
        name: q.sp,
        acceptedAnswer: { '@type': 'Answer', text: q.svar },
      })),
    },
  ]
}

const GaveBand = styled(Link)`
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 1rem;
  padding: 1.1rem 1.25rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.deep};
  color: ${({ theme }) => theme.colors.inkInverted};
  text-decoration: none;
  transition: transform 0.2s;
  &:hover { transform: translateY(-1px); }
  &:hover em svg { transform: translateX(3px); }
  i {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 14px;
    background: rgba(224, 137, 95, 0.16);
    color: ${({ theme }) => theme.colors.accentLight};
  }
  div { flex: 1; display: flex; flex-direction: column; gap: 0.2rem; }
  b { font-weight: 600; }
  span { font-size: 0.92rem; color: ${({ theme }) => theme.colors.inkInvertedMuted}; }
  em {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    flex: none;
    font-style: normal;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accentLight};
    svg { font-size: 0.8em; transition: transform 0.2s; }
  }
  @media (max-width: 640px) {
    flex-wrap: wrap;
    em { width: 100%; padding-left: calc(44px + 1rem); }
  }
`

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
  margin-bottom: 1.25rem;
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
  padding-bottom: 1.5rem;
  border-radius: 24px;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 28px -10px rgba(16, 24, 40, 0.14);
  i, b, span {
    display: block;
    background: linear-gradient(90deg, #e3e6ea 0%, #f4f5f7 50%, #e3e6ea 100%);
    background-size: 200% 100%;
    animation: skimmer 1.4s linear infinite;
  }
  i { aspect-ratio: 4 / 3; }
  b, span { height: 0.8rem; margin: 0.7rem 1.25rem 0; border-radius: 6px; }
  b { width: 55%; height: 1.1rem; margin-top: 1.25rem; }
  span:last-child { width: 40%; }
  @keyframes skimmer { to { background-position: -200% 0; } }
`

const Henter = styled.p`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 1.25rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.inkMuted};
  svg { color: #bf4b1c; }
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
  margin-top: 2.5rem;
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

const JuleBand = styled.section`
  padding: 1.5rem 0;
  background: linear-gradient(180deg, #f3f5f7 0%, ${({ theme }) => theme.colors.paper} 100%);
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`

const JuleGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem 2rem;
  @media (max-width: 860px) { grid-template-columns: 1fr; }
`

const JulePunkt = styled.div`
  display: flex;
  gap: 0.85rem;
  align-items: flex-start;
  i {
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: #fdeee6;
    color: #bf4b1c;
    font-size: 0.95rem;
  }
  div { display: flex; flex-direction: column; gap: 0.15rem; }
  b { font-size: 0.98rem; font-weight: 600; }
  span { font-size: 0.88rem; line-height: 1.5; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Verktoy = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  margin-bottom: 1rem;
`

const Sok = styled.label`
  flex: 1 1 320px;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  height: 48px;
  padding: 0 0.5rem 0 1.1rem;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.inkSubtle};
  transition: box-shadow 0.2s;
  &:focus-within { box-shadow: inset 0 0 0 2px ${({ theme }) => theme.colors.accent}; }
  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    background: none;
    font: inherit;
    font-size: 1rem;
    color: ${({ theme }) => theme.colors.ink};
    outline: none;
  }
  input::-webkit-search-cancel-button { display: none; }
  button {
    width: 34px;
    height: 34px;
    border: 0;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.sunken};
    color: ${({ theme }) => theme.colors.inkMuted};
    cursor: pointer;
  }
`

const Sorter = styled.label`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 48px;
  padding: 0 0.6rem 0 1.1rem;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
  span { font-size: 0.85rem; color: ${({ theme }) => theme.colors.inkSubtle}; }
  select {
    border: 0;
    background: none;
    font: inherit;
    font-size: 0.95rem;
    font-weight: 500;
    color: ${({ theme }) => theme.colors.ink};
    cursor: pointer;
    outline: none;
  }
`

const Antall = styled.p`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0 0 1.25rem;
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.inkSubtle};
  button {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accent};
    cursor: pointer;
  }
`

const InnholdGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.25rem;
  margin-top: 2.5rem;
  @media (max-width: 960px) { grid-template-columns: 1fr 1fr; }
  @media (max-width: 560px) { grid-template-columns: 1fr; }
`

const InnholdKort = styled.div`
  height: 100%;
  padding: 1.5rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.paper};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
  i {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    margin-bottom: 1rem;
    border-radius: 14px;
    background: #fdeee6;
    color: #bf4b1c;
  }
  h3 { margin: 0 0 0.4rem; font-size: 1.05rem; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0; font-size: 0.92rem; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Steg = styled.ol`
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
  margin: 3rem 0 0;
  padding: 2rem 0 0;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  li { display: flex; gap: 0.9rem; align-items: flex-start; }
  li > span {
    flex-shrink: 0;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.ink};
    color: ${({ theme }) => theme.colors.inkInverted};
    font-size: 0.9rem;
    font-weight: 600;
  }
  b { display: block; margin-bottom: 0.2rem; font-weight: 600; }
  p { margin: 0; font-size: 0.92rem; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
  @media (max-width: 760px) { grid-template-columns: 1fr; }
`

const SporsmalGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
  gap: 2.5rem 4rem;
  align-items: start;
  @media (max-width: 860px) { grid-template-columns: 1fr; }
`

const SporsmalIngress = styled.p`
  margin: 1.25rem 0 0;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkMuted};
  a { color: ${({ theme }) => theme.colors.accent}; }
`

const Sporsmal = styled.div`
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  details { border-bottom: 1px solid ${({ theme }) => theme.colors.border}; }
  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.15rem 0;
    font-size: 1.02rem;
    font-weight: 600;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker { display: none; }
  summary svg { flex-shrink: 0; color: ${({ theme }) => theme.colors.inkSubtle}; transition: transform 0.25s; }
  details[open] summary svg { transform: rotate(180deg); }
  p { margin: -0.3rem 0 1.25rem; max-width: 60ch; line-height: 1.6; color: ${({ theme }) => theme.colors.inkMuted}; }
`
