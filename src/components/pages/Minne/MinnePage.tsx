import { useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { Eyebrow, Handlingsknapp, Hode, Ingress, Knapp, PilLenke, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import { fraPris, produkt } from '../../../data/gravering'
import { MINNE_LANSERT } from '../../../data/minne'
import { felleSporsmal, MINNESIDER_OPPDATERT, minneSide, minneSider, minneSti, type MinneSide } from '../../../data/minneSider'
import { useSEO } from '../../../hooks/useSEO'
import MinneKonfigurator from './MinneKonfigurator'
import MinneDeling from './MinneDeling'
import { hentGavekort, rensKode, type Gavekort } from '../../../services/gavekortService'

/**
 * /minneskilt-kjaeledyr – minneskilt for kjæledyr, med egne sider per dyr
 * (/minneskilt-kjaeledyr/katt …) og en gaveside. Innholdet per side ligger i
 * src/data/minneSider.ts; denne fila er rammen.
 *
 * Vi starter med minneskiltet alene. Kista er bygget, men skjult – se
 * `KISTE_I_SALG` i src/data/minne.ts.
 *
 * IKKE LANSERT ENNÅ: styres av `MINNE_LANSERT` i src/data/minne.ts. Så lenge
 * den er false, er sidene `noindex`, utenfor søket og sitemap, og ikke lenket
 * fra forsiden eller /gravering. Lanseringen er å sette den til true.
 *
 * Tonen er bevisst rolig. De som lander her har nettopp mistet et dyr, eller
 * vet at det snart skjer. Ingen kampanjer, ingen utropstegn – bare det de
 * trenger å vite, og en enkel vei til å bestille.
 */

const SKILT_FRA = fraPris(produkt('minneskilt'))

function tilKonfigurator() {
  document.getElementById('lag')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const LOFTER = [
  { ikon: 'faPenNib', tittel: 'Tegnet for ditt dyr', tekst: 'Ti katter, ti hunder og mange andre dyr å velge mellom. Eller last opp din egen tegning.' },
  { ikon: 'faTree', tittel: 'Massivt tre', tekst: 'Eik eller bøk, håndpusset og oljet. Skiltet står i en fot av samme treslag.' },
  { ikon: 'faEye', tittel: 'Du ser det før vi lager det', tekst: 'Navn, datoer og tegning vises mens du skriver. Vi sender korrektur før laseren starter.' },
]

const SIDE = 'https://minio.no'

/** Pris fra–til: minste skilt i bøk til største i eik. */
function prisSpenn() {
  const p = produkt('minneskilt')
  const priser = p.varianter.map((v) => v.pris)
  const tillegg = Math.max(0, ...p.flater.map((f) => f.tillegg))
  return { lav: Math.min(...priser), hoy: Math.max(...priser) + tillegg, antall: p.varianter.length * p.flater.length }
}

/**
 * Strukturerte data: brødsmulesti, produktet med pris, og spørsmålene.
 * Produktet er laget på bestilling – derfor `MadeToOrder`.
 */
function strukturerteData(side: MinneSide, sporsmal: { sporsmal: string; svar: string }[]) {
  const url = SIDE + minneSti(side)
  const { lav, hoy, antall } = prisSpenn()
  const hoved = minneSider[0]
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SIDE}/` },
        { '@type': 'ListItem', position: 2, name: 'Gravering', item: `${SIDE}/gravering` },
        { '@type': 'ListItem', position: 3, name: hoved.navn, item: SIDE + minneSti(hoved) },
        ...(side.slug ? [{ '@type': 'ListItem', position: 4, name: side.navn, item: url }] : []),
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': `${url}#produkt`,
      name: side.dyr ? `Minneskilt til ${side.navn.toLowerCase()}` : 'Minneskilt til kjæledyr',
      description: side.beskrivelse,
      url,
      brand: { '@type': 'Brand', name: 'Minio' },
      category: 'Minneskilt',
      material: 'Massiv eik eller bøk',
      size: '15 × 10 cm eller 20 × 15 cm',
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'NOK',
        lowPrice: lav,
        highPrice: hoy,
        offerCount: antall,
        availability: 'https://schema.org/MadeToOrder',
        seller: { '@id': `${SIDE}/#business` },
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${url}#sporsmal`,
      inLanguage: 'nb-NO',
      dateModified: MINNESIDER_OPPDATERT,
      mainEntity: sporsmal.map((f) => ({
        '@type': 'Question',
        name: f.sporsmal,
        acceptedAnswer: { '@type': 'Answer', text: f.svar },
      })),
    },
  ]
}

export default function MinnePage() {
  const { dyr: slug } = useParams()
  const side = minneSide(slug)
  if (!side) return <Navigate to={minneSti(minneSider[0])} replace />
  return <Minneside key={side.slug} side={side} />
}

function Minneside({ side }: { side: MinneSide }) {
  const sporsmal = [...side.faq, ...felleSporsmal]
  const andre = minneSider.filter((s) => s.slug !== side.slug)
  // «Gi et minneskilt i gave» i delingsboksen slår på gavevalget i konfiguratoren.
  const [gaveSignal, settGaveSignal] = useState(0)

  /**
   * Gavekort: mottakeren kommer via lenken (?gavekort=KODE) eller skriver
   * koden selv. Kortet låser produktet i konfiguratoren.
   */
  const [sokeparametre, settSokeparametre] = useSearchParams()
  const kodeIUrl = rensKode(sokeparametre.get('gavekort') ?? '')
  const [gavekort, settGavekort] = useState<Gavekort | null>(null)
  const [kodeFelt, settKodeFelt] = useState('')
  const [kodeStatus, settKodeStatus] = useState<'idle' | 'sjekker' | 'ukjent' | 'feil'>('idle')

  useEffect(() => {
    if (!kodeIUrl) return
    let aktiv = true
    hentGavekort(kodeIUrl)
      .then((kort) => {
        if (!aktiv) return
        settGavekort(kort)
        settKodeStatus(kort ? 'idle' : 'ukjent')
        if (kort) requestAnimationFrame(tilKonfigurator)
      })
      .catch(() => aktiv && settKodeStatus('feil'))
    return () => {
      aktiv = false
    }
  }, [kodeIUrl])

  const losInn = (e: React.FormEvent) => {
    e.preventDefault()
    const ren = rensKode(kodeFelt)
    if (ren.length !== 8) {
      settKodeStatus('ukjent')
      return
    }
    settKodeStatus('sjekker')
    // Koden legges i adressen, så effekten over henter den – og lenken kan deles.
    settSokeparametre({ gavekort: ren }, { replace: true })
  }
  useSEO({
    title: side.seoTittel,
    description: `${side.beskrivelse} Fra ${SKILT_FRA} kr.`,
    keywords: side.nokkelord,
    // Ikke lansert ennå – se `MINNE_LANSERT` i src/data/minne.ts.
    noindex: !MINNE_LANSERT,
    jsonLd: strukturerteData(side, sporsmal),
  })

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow={side.eyebrow}
            tittel={side.tittel}
            ingress={
              <>
                {side.ingress} Fra {SKILT_FRA} kr.
              </>
            }
            handlinger={
              <>
                <Handlingsknapp type="button" $variant="hvit" onClick={tilKonfigurator}>
                  {side.gave ? 'Lag gaven' : 'Lag minnet'}
                </Handlingsknapp>
                <Knapp to="/kontakt?subject=Minneskilt%20til%20kj%C3%A6ledyr" $variant="glass">
                  Ta kontakt
                </Knapp>
              </>
            }
          />

          <Lofterad>
            <Wrap>
              <Lofter>
                {LOFTER.map((l) => (
                  <li key={l.tittel}>
                    <Icon name={l.ikon} />
                    <div>
                      <strong>{l.tittel}</strong>
                      <span>{l.tekst}</span>
                    </div>
                  </li>
                ))}
              </Lofter>
            </Wrap>
          </Lofterad>

          <Konfigseksjon id="lag">
            <Wrap>
              {!gavekort && (
                <Kodelinje onSubmit={losInn}>
                  <label htmlFor="gavekode">
                    <Icon name="faGift" /> Har du fått et gavekort?
                  </label>
                  <input
                    id="gavekode"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="XXXX-XXXX"
                    maxLength={12}
                    value={kodeFelt}
                    onChange={(e) => settKodeFelt(e.target.value)}
                  />
                  <button type="submit" disabled={kodeStatus === 'sjekker'}>
                    {kodeStatus === 'sjekker' ? 'Sjekker …' : 'Løs inn'}
                  </button>
                  {kodeStatus === 'ukjent' && <span role="alert">Vi finner ikke den koden. Sjekk at den er skrevet riktig.</span>}
                  {kodeStatus === 'feil' && <span role="alert">Noe gikk galt. Prøv igjen, eller ta kontakt.</span>}
                </Kodelinje>
              )}
              <MinneKonfigurator gaveSignal={gaveSignal} gavekort={gavekort} startDyr={side.dyr} startGave={side.gave} />
            </Wrap>
          </Konfigseksjon>

          <Seksjon $flate="surface">
            <Wrap>
              <Reveal>
                <Hode>
                  <div>
                    <Eyebrow>Spørsmål og svar</Eyebrow>
                    <Tittel>Det folk lurer på.</Tittel>
                  </div>
                  <div>
                    <Ingress>
                      Finner du ikke svaret,{' '}
                      <PilLenke til="/kontakt?subject=Minneskilt%20til%20kj%C3%A6ledyr">skriv til oss</PilLenke>. Vi
                      svarer samme dag.
                    </Ingress>
                  </div>
                </Hode>
              </Reveal>
              <Sporsmal>
                {sporsmal.map((f) => (
                  <Sporsmalskort key={f.sporsmal}>
                    <summary>{f.sporsmal}</summary>
                    <p>{f.svar}</p>
                  </Sporsmalskort>
                ))}
              </Sporsmal>
              {/* Lenkene mellom sidene: til dyrene og gavesiden. */}
              <Andre aria-label="Minneskilt til andre dyr">
                <span>Minneskilt til</span>
                {andre.map((s) => (
                  <Link key={s.slug} to={minneSti(s)}>
                    {s.slug === '' ? 'alle dyr' : s.gave ? 'gave til noen som har mistet et dyr' : s.navn.toLowerCase()}
                  </Link>
                ))}
              </Andre>
            </Wrap>
          </Seksjon>

          <Seksjon>
            <Wrap>
              <Reveal>
                <MinneDeling onGave={() => settGaveSignal((n) => n + 1)} />
              </Reveal>
            </Wrap>
          </Seksjon>

          <Seksjon $flate="deep">
            <Wrap>
              <Reveal>
                <Avslutning>
                  <div>
                    <Eyebrow $lys>Finner du ikke dyret ditt?</Eyebrow>
                    <Tittel>Last opp din egen tegning.</Tittel>
                    <Ingress $lys>
                      Har du en tegning av dyret i SVG, kan du laste den opp i konfiguratoren over. Har du bare et
                      bilde, eller er du usikker, så ta kontakt.
                    </Ingress>
                  </div>
                  <Knapp to="/kontakt?subject=Minneskilt%20med%20egen%20tegning" $variant="hvit">
                    Ta kontakt
                  </Knapp>
                </Avslutning>
              </Reveal>
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

const Lofterad = styled.div`
  padding: 1.5rem 0;
  background: ${({ theme }) => theme.colors.surface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`

const Lofter = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    gap: 0.8rem;
    align-items: flex-start;
  }

  svg {
    flex: none;
    margin-top: 0.2rem;
    color: ${({ theme }) => theme.colors.accent};
  }

  strong {
    display: block;
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }

  span {
    display: block;
    margin-top: 0.15rem;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    line-height: 1.5;
    color: ${({ theme }) => theme.colors.inkMuted};
  }

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
    gap: 1rem;
  }
`

const Konfigseksjon = styled(Seksjon)`
  padding-top: clamp(2.5rem, 5vw, 4rem);
`

const Sporsmal = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
  }
`

const Sporsmalskort = styled.details`
  height: 100%;
  padding: 1.1rem 1.25rem;
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};

  summary {
    font-weight: 600;
    letter-spacing: -0.01em;
    cursor: pointer;
  }

  p {
    margin: 0.7rem 0 0;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    line-height: 1.7;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Avslutning = styled.div`
  display: grid;
  grid-template-columns: 1.3fr auto;
  gap: 2rem;
  align-items: end;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
    align-items: start;
  }
`

/** «Har du fått et gavekort?» – én linje over konfiguratoren. */
const Kodelinje = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 0.9rem;
  margin-bottom: clamp(1.5rem, 3vw, 2.25rem);
  padding: 0.9rem 1.1rem;
  border-radius: 18px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};

  label {
    font-weight: 600;

    svg {
      margin-right: 0.4rem;
      color: ${({ theme }) => theme.colors.accent};
    }
  }

  input {
    width: 11rem;
    padding: 0.6rem 0.85rem;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 10px;
    font-family: ${({ theme }) => theme.fonts.mono};
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  button {
    padding: 0.6rem 1.1rem;
    border: 0;
    border-radius: 999px;
    background: ${({ theme }) => theme.colors.ink};
    color: ${({ theme }) => theme.colors.inkInverted};
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  span {
    flex-basis: 100%;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.error};
  }
`

const Andre = styled.nav`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem 1.1rem;
  margin-top: 2.25rem;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.inkMuted};

  a {
    color: ${({ theme }) => theme.colors.ink};
    text-decoration: underline;
    text-decoration-color: ${({ theme }) => theme.colors.border};
    text-underline-offset: 0.2em;

    &:hover {
      text-decoration-color: currentColor;
    }
  }
`
