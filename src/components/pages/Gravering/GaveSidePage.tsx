import { Link, Navigate, useParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { Eyebrow, Hode, Ingress, Knapp, PilLenke, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import { FRAKT, fraPris, produkt, synligeProdukter, type Valg } from '../../../data/gravering'
import { bestillInnen, datoTekst, periodeFor, tekstide, type GaveAnledning } from '../../../data/graveringKalender'
import { anledningFor, gaveSide, GAVESIDER_OPPDATERT, produkterISalg, type GaveSide } from '../../../data/gaveSider'
import { useSEO } from '../../../hooks/useSEO'
import GraveringPreview from './GraveringPreview'
import GaveAnledningLenker from './GaveAnledningLenker'

/**
 * Én anledningsside: /gravering/konfirmasjonsgave, /gravering/morsdagsgave …
 *
 * Innholdet står i src/data/gaveSider.ts; produkter og tekstideer kommer fra
 * gavekalenderen. Siden er prerendret, så teksten må tåle å bli lest på et
 * hvilket som helst tidspunkt – datoen for neste gang regnes ut i nettleseren.
 */

/** Anledninger med én fast gavedag – der kan vi vise neste dato og fristen. */
const FAST_DAG = new Set(['jul', 'morsdag', 'farsdag'])
const UKEDAG = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag']
const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

export default function GaveSidePage() {
  const { slug } = useParams()
  const side = gaveSide(slug)
  if (!side) return <Navigate to="/gravering" replace />
  return <Innhold key={side.slug} side={side} />
}

function Innhold({ side }: { side: GaveSide }) {
  const a = anledningFor(side)
  const produkter = produkterISalg(a)
  // Året for neste gang anledningen gjelder – «konfirmert 2027» i desember 2026.
  const ar = periodeFor(a, new Date()).start.getFullYear()
  const frist = nesteFrist(a)
  useSEO(seo(side))

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow={side.eyebrow}
            tittel={side.tittel}
            ingress={side.ingress}
            handlinger={
              <>
                {side.handling ? (
                  <>
                    <Knapp to={side.handling.til} $variant="hvit">
                      {side.handling.tekst}
                    </Knapp>
                    <Knapp to={`/gravering?produkt=${produkter[0].id}&anledning=${a.id}`} $variant="glass">
                      Design selv
                    </Knapp>
                  </>
                ) : (
                  <>
                    <Knapp to={`/gravering?produkt=${produkter[0].id}&anledning=${a.id}`} $variant="hvit">
                      Design gaven
                    </Knapp>
                    <Knapp to="/kontakt?subject=Gravering" $variant="glass">
                      Ta kontakt
                    </Knapp>
                  </>
                )}
              </>
            }
          >
            {frist && (
              <Fristlinje>
                <Icon name="faCalendarDays" />
                <span>{frist}</span>
              </Fristlinje>
            )}
          </SideHode>

          {side.bruk && (
            <Seksjon>
              <Wrap>
                <Reveal>
                  <Hode>
                    <div>
                      <Eyebrow>Bruksområder</Eyebrow>
                      <Tittel>Gaver som blir brukt – med logoen på.</Tittel>
                    </div>
                    <div>
                      <Ingress>
                        Vil dere heller snakke med oss først?{' '}
                        <PilLenke til={side.handling?.til ?? '/kontakt?subject=Gravering'}>Be om tilbud</PilLenke>
                      </Ingress>
                    </div>
                  </Hode>
                </Reveal>
                <Bruk>
                  {side.bruk.map((b, i) => (
                    <Reveal key={b.tittel} forsinkelse={(i % 4) * 70}>
                      <article>
                        <h3>{b.tittel}</h3>
                        <p>{b.tekst}</p>
                      </article>
                    </Reveal>
                  ))}
                </Bruk>
              </Wrap>
            </Seksjon>
          )}

          <Seksjon $flate="surface">
            <Wrap>
              <Reveal>
                <Hode>
                  <div>
                    <Eyebrow>Velg gaven</Eyebrow>
                    <Tittel>Skriv din egen tekst.</Tittel>
                  </div>
                  <div>
                    <Ingress>
                      Forslagene under er bare en start. I designverktøyet skriver du teksten, velger skrift og
                      motiv, og ser gaven i riktige mål før du bestiller.
                    </Ingress>
                  </div>
                </Hode>
              </Reveal>
              <Rad>
                {produkter.map((p, i) => {
                  const tekst = tekstide(a.tekstideer[i % a.tekstideer.length] ?? side.navn, ar)
                  const valg: Valg = { produkt: p.id, ...produkt(p.id).start, linjer: [tekst, '', ''] }
                  return (
                    <Reveal key={p.id} forsinkelse={i * 90}>
                      <Kort to={`/gravering?produkt=${p.id}&anledning=${a.id}`}>
                        <Rute>
                          <GraveringPreview dekorativ valg={valg} />
                        </Rute>
                        <Fot>
                          <div>
                            <span className="merkelapp">«{tekst}»</span>
                            <strong>{p.navn}</strong>
                          </div>
                          <span className="pris">fra {kr(fraPris(p))}</span>
                        </Fot>
                        <Handling aria-hidden="true">
                          Lag din egen <Icon name="faArrowRight" />
                        </Handling>
                      </Kort>
                    </Reveal>
                  )
                })}
              </Rad>
            </Wrap>
          </Seksjon>

          <Seksjon>
            <Wrap>
              <To>
                <Reveal>
                  <Eyebrow>Når bør du bestille?</Eyebrow>
                  <Tittel as="h2">Rekker den fram?</Tittel>
                  <Ingress>{side.nar}</Ingress>
                  <Fakta>
                    <li>Gravert på bestilling i verkstedet på Lillehammer</li>
                    <li>Du godkjenner korrektur før vi graverer</li>
                    <li>Frakt {kr(FRAKT)} · faktura følger med varen</li>
                  </Fakta>
                </Reveal>
                <Reveal forsinkelse={90}>
                  <Eyebrow>Tekstideer</Eyebrow>
                  <Ideer>
                    {a.tekstideer.map((t) => (
                      <li key={t}>«{tekstide(t, ar)}»</li>
                    ))}
                  </Ideer>
                </Reveal>
              </To>
            </Wrap>
          </Seksjon>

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
                      Finner du ikke svaret, <PilLenke til="/kontakt?subject=Gravering">spør oss</PilLenke>.
                    </Ingress>
                  </div>
                </Hode>
              </Reveal>
              <Sporsmal>
                {side.faq.map((f) => (
                  <Sporsmalskort key={f.sporsmal} open>
                    <summary>{f.sporsmal}</summary>
                    <p>{f.svar}</p>
                  </Sporsmalskort>
                ))}
              </Sporsmal>
            </Wrap>
          </Seksjon>

          <Seksjon>
            <Wrap>
              <Reveal>
                <Hode>
                  <div>
                    <Eyebrow>Flere anledninger</Eyebrow>
                    <Tittel>Gaver med navnet på, hele året.</Tittel>
                  </div>
                  <div>
                    <Ingress>
                      Eller se <PilLenke til="/gravering">alt vi graverer</PilLenke> – også på emner du sender inn
                      selv.
                    </Ingress>
                  </div>
                </Hode>
              </Reveal>
              <GaveAnledningLenker utenom={side.slug} />
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

/** «Morsdag er søndag 14. februar 2027 – bestill innen 31. januar.» Bare for anledninger med fast dag. */
function nesteFrist(a: GaveAnledning): string | null {
  if (!FAST_DAG.has(a.id)) return null
  const idag = new Date()
  let p = periodeFor(a, idag)
  if (!p.topp) return null
  let frist = bestillInnen(p)
  const navn = a.id === 'jul' ? 'Julaften' : a.id === 'morsdag' ? 'Morsdag' : 'Farsdag'
  if (frist && idag > new Date(frist.getFullYear(), frist.getMonth(), frist.getDate(), 23, 59)) {
    // Fristen er passert, men dagen er ikke kommet: gavekortet rekker alltid.
    if (idag <= new Date(p.topp.getFullYear(), p.topp.getMonth(), p.topp.getDate(), 23, 59)) {
      return `${navn} er ${UKEDAG[p.topp.getDay()]} ${datoTekst(p.topp)}. Rekker du ikke posten, gi gaven som gavekort – koden får du med en gang.`
    }
    p = a.periode(p.topp.getFullYear() + 1)
    frist = bestillInnen(p)
  }
  if (!p.topp || !frist) return null
  return `${navn} er ${UKEDAG[p.topp.getDay()]} ${datoTekst(p.topp)} ${p.topp.getFullYear()} – bestill innen ${datoTekst(frist)}, så rekker den fram.`
}

function seo(side: GaveSide) {
  const url = `https://minio.no/gravering/${side.slug}`
  return {
    title: side.title,
    description: side.description,
    keywords: anledningFor(side).sokeord.join(', '),
    ogImage: side.bilde ?? '/images/featured/gravering-deling-generell.webp',
    ogImageAlt: `${side.navn} med gravering fra Minio`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Hjem', item: 'https://minio.no/' },
          { '@type': 'ListItem', position: 2, name: 'Gravering', item: 'https://minio.no/gravering' },
          { '@type': 'ListItem', position: 3, name: side.navn, item: url },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': url,
        url,
        name: side.title,
        description: side.description,
        inLanguage: 'nb-NO',
        dateModified: GAVESIDER_OPPDATERT,
        isPartOf: { '@id': 'https://minio.no/#website' },
        about: { '@id': 'https://minio.no/gravering#service' },
        publisher: { '@id': 'https://minio.no/#business' },
      },
      ...(side.bedrift
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'Service',
              '@id': `${url}#service`,
              name: 'Bedriftsgaver og firmagaver med logo',
              serviceType: 'Bedriftsgaver med gravering',
              description: side.description,
              provider: { '@id': 'https://minio.no/#business' },
              areaServed: { '@type': 'Country', name: 'Norge' },
              audience: { '@type': 'BusinessAudience', name: 'Bedrifter, organisasjoner og lag' },
              offers: {
                '@type': 'AggregateOffer',
                priceCurrency: 'NOK',
                lowPrice: Math.min(...synligeProdukter.map(fraPris)),
                availability: 'https://schema.org/InStock',
              },
            },
          ]
        : []),
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: side.faq.map((f) => ({
          '@type': 'Question',
          name: f.sporsmal,
          acceptedAnswer: { '@type': 'Answer', text: f.svar },
        })),
      },
    ],
  }
}

const Fristlinje = styled.p`
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  padding: 0.8rem 1.2rem;
  border-radius: 999px;
  background: rgba(224, 137, 95, 0.14);
  box-shadow: inset 0 0 0 1px rgba(224, 137, 95, 0.3);
  color: ${({ theme }) => theme.colors.inkInverted};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.45;

  svg {
    flex: none;
    color: ${({ theme }) => theme.colors.accentLight};
  }
`

const Bruk = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  margin: 0;
  padding: 0;

  article {
    height: 100%;
    padding: 1.3rem 1.4rem;
    border-radius: 18px;
    background: ${({ theme }) => theme.colors.surface};
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
  }
  h3 {
    margin: 0 0 0.45rem;
    font-size: ${({ theme }) => theme.fontSizes.md};
    letter-spacing: -0.01em;
  }
  p {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.inkMuted};
  }

  @media (max-width: 960px) {
    grid-template-columns: repeat(2, 1fr);
  }
  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`

const Rad = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.25rem;

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
  }
`

const Kort = styled(Link)`
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.paper};
  color: inherit;
  text-decoration: none;
  overflow: hidden;
  transition:
    transform 0.25s ease,
    box-shadow 0.25s ease;

  &:hover,
  &:focus-visible {
    transform: translateY(-3px);
    box-shadow: ${({ theme }) => theme.shadows.lg};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.focus};
    outline-offset: 3px;
  }
`

const Rute = styled.div`
  display: grid;
  place-items: center;
  flex: 1;
  padding: clamp(1.25rem, 3vw, 2.25rem) clamp(1.25rem, 3vw, 2.25rem) 0.75rem;

  svg {
    width: 100%;
    max-height: 240px;
    overflow: visible;
  }
`

const Fot = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  padding: 0 clamp(1.25rem, 3vw, 2.25rem);

  .merkelapp {
    display: block;
    font-size: ${({ theme }) => theme.fontSizes.xs};
    color: ${({ theme }) => theme.colors.inkSubtle};
  }
  strong {
    font-size: ${({ theme }) => theme.fontSizes.md};
    font-weight: 600;
  }
  .pris {
    flex: none;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.inkMuted};
    font-variant-numeric: tabular-nums;
  }
`

const Handling = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.9rem clamp(1.25rem, 3vw, 2.25rem) 1.15rem;
  color: ${({ theme }) => theme.colors.accent};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 500;

  svg {
    transition: transform 0.25s ease;
  }
  ${Kort}:hover & svg {
    transform: translateX(3px);
  }
`

const To = styled.div`
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: clamp(2rem, 5vw, 4rem);
  align-items: start;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
  }
`

const Fakta = styled.ul`
  display: grid;
  gap: 0.5rem;
  margin: 1.4rem 0 0;
  padding: 0;
  list-style: none;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.inkMuted};

  li::before {
    content: '✓';
    margin-right: 0.6rem;
    color: ${({ theme }) => theme.colors.accent};
    font-weight: 700;
  }
`

const Ideer = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0.6rem 0 0;
  padding: 0;
  list-style: none;

  li {
    padding: 0.55rem 0.95rem;
    border-radius: 999px;
    background: ${({ theme }) => theme.colors.surface};
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }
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
  background: ${({ theme }) => theme.colors.paper};

  summary {
    font-size: ${({ theme }) => theme.fontSizes.base};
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
