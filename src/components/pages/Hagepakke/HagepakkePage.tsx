import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import Innlogging from '../../shared/Innlogging'
import { useSEO } from '../../../hooks/useSEO'
import { useAuthContext } from '../../../context/AuthContext'
import { trackEvent } from '../../../utils/analytics'
import { Eyebrow, Knapp, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import { stripeAktiv } from '../../../services/stripeService'
import { HAGEPAKKE, HAGEPAKKE_PRIS, SPAR_FRA, SPAR_TIL, hentPakker, kjopHagepakke, type KundePakke } from '../../../services/hagepakkeService'
import { Flate, Hovedknapp, Melding, Sporsmal, SporsmalGrid, SporsmalIngress } from '../Gavekort/gavekortFelles'

/**
 * /hagepakke – sofa, bord, benk og putekasse til én pris.
 *
 * Kunden kjøper fire plasser, ikke fire ferdige planer: hun tilpasser hvert
 * møbel i designverktøyet og låser opp planen når målene er riktige. Samme
 * side er kvittering (?session=… fra Stripe) og oversikt over ledige plasser.
 */

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

const STEG = [
  { tittel: 'Kjøp pakken', tekst: 'Betal én gang med kort. De fire planene legges på kontoen din.' },
  { tittel: 'Tilpass i 3D', tekst: 'Velg modell, mål og farge på hvert møbel. Ta ett nå og resten til våren.' },
  { tittel: 'Lås opp og bygg', tekst: 'Trykk «Last ned byggeplan» når målene er riktige, og bruk pakken. Heftet kommer som PDF.' },
]

const FAQ = [
  { q: 'Hva får jeg?', a: 'Fire byggeplaner som PDF, én for hvert møbel: sofa, bord, benk og putekasse. Hver plan har materialliste, kappliste, målsatte tegninger og montering steg for steg. Materialer og puter er ikke inkludert.' },
  { q: 'Kan jeg velge den dyreste modellen?', a: 'Ja. Alle modeller er med, også hjørnesofaen med fem plasser. Du velger én sofa: vanlig hagesofa eller hjørnesofa.' },
  { q: 'Må jeg bruke alle planene med en gang?', a: 'Nei. Planene blir liggende på kontoen til du trenger dem.' },
  { q: 'Kan jeg endre målene etterpå?', a: 'Du kan endre så mye du vil før du låser opp. Når planen er låst opp, gjelder den målene du valgte.' },
  { q: 'Kan jeg angre kjøpet?', a: 'Ja, innen 14 dager, så lenge du ikke har låst opp noen av planene.' },
  { q: 'Kan jeg betale med gavekort?', a: 'Ikke på pakken. Gavekort kan brukes når du kjøper planene hver for seg.' },
]

const JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: 'Hagepakken – fire byggeplaner (PDF)',
  description: 'Byggeplaner for hagesofa eller hjørnesofa, hagebord, hagebenk og putekasse i samme design. Tilpasses i 3D. Materialer og puter er ikke inkludert.',
  image: 'https://minio.no/images/products/hagepakke-3d.webp',
  brand: { '@type': 'Brand', name: 'Minio' },
  offers: { '@type': 'Offer', price: String(HAGEPAKKE_PRIS), priceCurrency: 'NOK', availability: 'https://schema.org/InStock', url: 'https://minio.no/hagepakke' },
}

export default function HagepakkePage() {
  const [params] = useSearchParams()
  const sessionId = params.get('session') ?? undefined
  const { isAuthenticated, loading, user } = useAuthContext()
  const [pakker, setPakker] = useState<KundePakke[]>([])
  const [sjekker, setSjekker] = useState(!!sessionId)
  const [starter, setStarter] = useState(false)
  const [feil, setFeil] = useState('')

  useSEO({
    title: 'Hagepakken – byggeplaner for sofa, bord, benk og putekasse | Minio',
    description: `Bygg hele uteplassen i samme stil. Fire byggeplaner for ${HAGEPAKKE_PRIS} kr: hagesofa, hagebord, hagebenk og putekasse. Tilpass målene i 3D.`,
    keywords: 'hagemøbler byggeplan, bygge hagemøbler selv, hagesofa tegning, hagebord tegning, putekasse, hagebenk, byggeplan pakke',
    ogImage: '/images/products/hagepakke-3d.webp',
    ogImageAlt: 'Hagesofa, hagebord, hagebenk og putekasse i samme design',
    jsonLd: JSONLD,
  })

  // Etter betaling kan kvitteringen komme noen sekunder etter kunden – spør noen ganger.
  useEffect(() => {
    if (!isAuthenticated) return
    let avbrutt = false
    const hent = async () => {
      for (let i = 0; i < (sessionId ? 6 : 1) && !avbrutt; i++) {
        try {
          const r = await hentPakker(sessionId)
          if (avbrutt) return
          setPakker(r.pakker)
          if (!sessionId || r.betalt) { setSjekker(false); return }
        } catch (e) {
          if (avbrutt) return
          if (sessionId) setFeil(e instanceof Error ? e.message : 'Kunne ikke hente kjøpet.')
          setSjekker(false)
          return
        }
        await new Promise((r) => window.setTimeout(r, 2000))
      }
      if (!avbrutt) { setSjekker(false); setFeil('Betalingen er ikke bekreftet ennå. Last siden på nytt om litt.') }
    }
    void hent()
    return () => { avbrutt = true }
  }, [isAuthenticated, sessionId])

  const kjop = async () => {
    setFeil('')
    setStarter(true)
    try {
      trackEvent('hagepakke_kjop', 'kjop')
      window.location.href = (await kjopHagepakke()).redirectUrl
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke starte betalingen.')
      setStarter(false)
    }
  }

  // Vis pakken med ledige plasser først.
  const min = pakker.find((p) => Object.values(p.plasser).some((v) => v === null)) ?? pakker[0]
  const alleBrukt = !!min && Object.values(min.plasser).every(Boolean)

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow="Hagepakken"
            tittel="Hele uteplassen i samme stil."
            ingress={<>Sofa, bord, benk og putekasse. Fire byggeplaner for {kr(HAGEPAKKE_PRIS)}, tilpasset dine mål. Du sparer {SPAR_FRA}–{SPAR_TIL} kr mot å kjøpe dem hver for seg.</>}
          />
          <Seksjon id="kjop">
            <Wrap>
              <Topp>
                <Bilde src="/images/products/hagepakke-3d.webp" alt="Hagesofa, sofabord, hagebenk og putekasse i samme design" width={1200} height={600} />
                <Flate>
                  <Stabel aria-live="polite">
                    {loading || (sjekker && isAuthenticated) ? (
                      <p><Icon name="faSpinner" spin /> {sessionId ? 'Bekrefter betalingen …' : 'Laster …'}</p>
                    ) : min && !alleBrukt ? (
                      <>
                        <h2>{sessionId ? 'Takk! Pakken er din.' : 'Du har Hagepakken.'}</h2>
                        <p>Velg et møbel under, tilpass det og trykk «Last ned byggeplan». Du kan ta dem når det passer.</p>
                        {user?.email && <Smaa>Ligger på kontoen {user.email}.</Smaa>}
                      </>
                    ) : (
                      <>
                        <div>
                          <Pris>{kr(HAGEPAKKE_PRIS)}</Pris>
                          <Smaa>Hver for seg: {kr(HAGEPAKKE_PRIS + SPAR_FRA)}–{kr(HAGEPAKKE_PRIS + SPAR_TIL)}</Smaa>
                        </div>
                        <Liste>
                          <li><Icon name="faCheck" /> Fire hefter med kappliste og montering</li>
                          <li><Icon name="faCheck" /> Alle modeller og mål er med</li>
                          <li><Icon name="faCheck" /> Vanlige dimensjoner fra byggevarehuset</li>
                        </Liste>
                        {!stripeAktiv() ? (
                          <Melding $type="info"><span>Kortbetaling er ikke tilgjengelig akkurat nå.</span></Melding>
                        ) : isAuthenticated ? (
                          <Hovedknapp type="button" onClick={() => void kjop()} disabled={starter}>
                            {starter ? <><Icon name="faSpinner" spin /> Sender deg til betaling …</> : <><Icon name="faLock" /> Kjøp Hagepakken</>}
                          </Hovedknapp>
                        ) : (
                          <>
                            <b>{sessionId ? 'Logg inn for å se pakken din' : 'Logg inn for å kjøpe'}</b>
                            <Smaa>Planene trenger en konto å ligge på. Den er gratis.</Smaa>
                            <Innlogging kompakt />
                          </>
                        )}
                        <Smaa>Materialer og puter er ikke inkludert. Du kan angre i 14 dager så lenge ingen plan er låst opp.</Smaa>
                      </>
                    )}
                    {feil && <Melding $type="feil" role="alert"><Icon name="faTriangleExclamation" /> <span>{feil}</span></Melding>}
                    {params.get('avbrutt') && !feil && !min && <Melding $type="info"><Icon name="faCircleInfo" /> <span>Betalingen ble avbrutt. Ingenting er trukket.</span></Melding>}
                  </Stabel>
                </Flate>
              </Topp>

              {!min && (
                <Valg>
                  <h2>Eller kjøp bare én.</h2>
                  <p>Velg møbelet du vil bygge. Prisen følger modellen.</p>
                </Valg>
              )}
              <Kort>
                {HAGEPAKKE.map((p, i) => {
                  const brukt = min?.plasser[p.plass]
                  return (
                    <Reveal key={p.plass} forsinkelse={i * 60}>
                      <Mobel>
                        <img src={p.modeller[0].bilde} alt={p.navn} loading="lazy" width={1000} height={700} />
                        <h3>{p.navn}</h3>
                        <p>{p.tekst}</p>
                        {!min && <Alene>Bare denne: {p.fra}–{p.til} kr</Alene>}
                        <Lenker>
                          {brukt ? (
                            <Link to={`/designverktoy/${brukt.templateId}?design=${brukt.prosjektId}`}><Icon name="faCheck" /> Åpne planen din</Link>
                          ) : p.modeller.map((m) => (
                            <Link key={m.id} to={`/designverktoy/${m.id}`}>{min ? `Tegn ${m.navn.toLowerCase()}` : m.navn} <Icon name="faArrowRight" /></Link>
                          ))}
                        </Lenker>
                      </Mobel>
                    </Reveal>
                  )
                })}
              </Kort>
            </Wrap>
          </Seksjon>

          <Seksjon $flate="surface">
            <Wrap>
              <Reveal>
                <Eyebrow>Slik fungerer det</Eyebrow>
                <Tittel>Én pakke, dine mål.</Tittel>
              </Reveal>
              <Steg>
                {STEG.map((s, i) => (
                  <li key={s.tittel}><span>{i + 1}</span><h3>{s.tittel}</h3><p>{s.tekst}</p></li>
                ))}
              </Steg>
            </Wrap>
          </Seksjon>

          <Seksjon>
            <Wrap>
              <SporsmalGrid>
                <div>
                  <Tittel>Spørsmål og svar</Tittel>
                  <SporsmalIngress>Trenger du bare ett av møblene? Du kan <Link to="/designverktoy">kjøpe planene hver for seg</Link>.</SporsmalIngress>
                </div>
                <Sporsmal>
                  {FAQ.map((f) => (
                    <details key={f.q}><summary>{f.q} <Icon name="faChevronDown" /></summary><p>{f.a}</p></details>
                  ))}
                </Sporsmal>
              </SporsmalGrid>
              {!min && <Bunn><Knapp to="#kjop" $variant="aksent" onClick={() => document.getElementById('kjop')?.scrollIntoView({ behavior: 'smooth' })}>Kjøp Hagepakken – {kr(HAGEPAKKE_PRIS)}</Knapp></Bunn>}
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

const Topp = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  gap: clamp(1.25rem, 3vw, 2.5rem);
  align-items: center;
  @media (max-width: 900px) { grid-template-columns: 1fr; }
`

const Bilde = styled.img`
  display: block;
  width: 100%;
  height: auto;
  border-radius: 24px;
`

const Stabel = styled.div`
  display: grid;
  gap: 1.1rem;
  h2 { margin: 0; font-size: clamp(1.5rem, 2.6vw, 2rem); font-weight: 600; letter-spacing: -0.03em; }
  p { margin: 0; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Pris = styled.strong`
  display: block;
  font-size: clamp(2.2rem, 4vw, 3rem);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.04em;
`

const Smaa = styled.small`
  font-size: 0.9rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.inkSubtle};
`

const Liste = styled.ul`
  display: grid;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
  li { display: flex; gap: 0.6rem; align-items: baseline; line-height: 1.45; }
  svg { flex-shrink: 0; color: ${({ theme }) => theme.colors.accent}; }
`

const Valg = styled.div`
  margin-top: clamp(2.5rem, 5vw, 4rem);
  h2 { margin: 0; font-size: clamp(1.6rem, 3vw, 2.3rem); font-weight: 600; letter-spacing: -0.035em; }
  p { margin: 0.5rem 0 0; color: ${({ theme }) => theme.colors.inkMuted}; }
  + div { margin-top: 1.5rem; }
`

const Alene = styled.strong`
  display: block;
  margin-top: 0.5rem;
  font-weight: 600;
`

const Kort = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.25rem;
  margin-top: clamp(2rem, 4vw, 3.5rem);
  @media (max-width: 1000px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  @media (max-width: 520px) { grid-template-columns: 1fr; }
`

const Mobel = styled.article`
  img { display: block; width: 100%; height: auto; border-radius: 18px; }
  h3 { margin: 1rem 0 0.25rem; font-size: 1.15rem; font-weight: 600; letter-spacing: -0.02em; }
  p { margin: 0; line-height: 1.5; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Lenker = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.1rem;
  margin-top: 0.4rem;
  a {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 44px;
    font-weight: 500;
    color: ${({ theme }) => theme.colors.accent};
    text-decoration: none;
    &:hover { text-decoration: underline; }
  }
`

const Steg = styled.ol`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(1.5rem, 4vw, 3rem);
  margin: clamp(2rem, 4vw, 3rem) 0 0;
  padding: 0;
  list-style: none;
  @media (max-width: 760px) { grid-template-columns: 1fr; }
  span { font-weight: 600; color: ${({ theme }) => theme.colors.accent}; }
  h3 { margin: 0.5rem 0 0.4rem; font-size: 1.2rem; font-weight: 600; letter-spacing: -0.02em; }
  p { margin: 0; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Bunn = styled.div`
  margin-top: clamp(2rem, 4vw, 3rem);
`
