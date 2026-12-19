import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled, { createGlobalStyle } from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { useSEO } from '../../../hooks/useSEO'
import { trackEvent } from '../../../utils/analytics'
import { Seksjon, Wrap } from '../../editorial'
import { delingstekst, hentGavekortKvittering, innlosLenke, kr, visGavekode, type PlanGavekort } from '../../../services/planGavekortService'
import GavekortKortVisning from './GavekortKortVisning'
import { Flate, Hovedknapp, Melding, Sekundaerknapp } from './gavekortFelles'

/**
 * /gavekort/takk?session=… – giveren kommer hit fra Stripe.
 *
 * Kortet utstedes av webhooken eller her (den som kommer først), så siden
 * spør noen ganger før den gir opp. Når kortet er klart, er dette selve
 * gaven: skriv ut (bare kortet og en kort bruksanvisning kommer på arket),
 * del fra telefonen, eller kopier koden. Lenken står også i e-posten, så
 * giveren kan komme tilbake hit senere.
 */

type Tilstand = { t: 'laster' } | { t: 'klar'; kort: PlanGavekort } | { t: 'ubetalt' } | { t: 'feil'; melding: string }

export default function GavekortTakkPage() {
  const [params] = useSearchParams()
  const sessionId = params.get('session') ?? ''
  const [tilstand, setTilstand] = useState<Tilstand>(() =>
    sessionId ? { t: 'laster' } : { t: 'feil', melding: 'Lenken mangler betalingsreferansen. Bruk lenken i e-posten med gavekortet.' },
  )
  const [kopiert, setKopiert] = useState<'' | 'kode' | 'melding'>('')
  const startet = useRef(false)

  useSEO({
    title: 'Gavekortet er klart | Minio',
    description: 'Gavekortet på byggeplaner er klart til å skrives ut eller sendes.',
    noindex: true,
  })

  useEffect(() => {
    if (startet.current) return
    startet.current = true
    if (!sessionId) return
    ;(async () => {
      for (let forsok = 0; forsok < 8; forsok++) {
        try {
          const r = await hentGavekortKvittering(sessionId)
          if (r.betalt && r.kort) {
            sessionStorage.removeItem('minio-gavekort-skisse')
            if (!sessionStorage.getItem(`gk-sporet-${sessionId}`)) {
              sessionStorage.setItem(`gk-sporet-${sessionId}`, '1')
              trackEvent('gavekort_kjopt', 'gavekort', undefined, r.kort.belop)
            }
            setTilstand({ t: 'klar', kort: r.kort })
            return
          }
          if (r.state === 'expired') break
        } catch (e) {
          const status = (e as { status?: number }).status
          if (status === 400 || status === 404) {
            setTilstand({ t: 'feil', melding: e instanceof Error ? e.message : 'Fant ikke gavekortet.' })
            return
          }
        }
        await new Promise((r) => setTimeout(r, 1500))
      }
      setTilstand({ t: 'ubetalt' })
    })()
  }, [sessionId])

  const kopier = async (hva: 'kode' | 'melding', tekst: string) => {
    try {
      await navigator.clipboard.writeText(tekst)
      setKopiert(hva)
      setTimeout(() => setKopiert(''), 2500)
    } catch {
      /* koden står synlig på kortet */
    }
  }

  const del = async (kort: PlanGavekort) => {
    const tekst = delingstekst(kort)
    trackEvent('gavekort_deling', 'gavekort')
    if (navigator.share) {
      try {
        await navigator.share({ text: tekst })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    await kopier('melding', tekst)
  }

  return (
    <>
      <Utskrift />
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <Seksjon style={{ paddingTop: 'clamp(7.5rem, 12vw, 9.5rem)' }}>
            <Wrap>
              {tilstand.t === 'laster' && (
                <Sentrert role="status">
                  <Icon name="faSpinner" spin />
                  <h1>Gjør gavekortet klart …</h1>
                  <p>Vi bekrefter betalingen. Det tar bare et par sekunder.</p>
                </Sentrert>
              )}

              {tilstand.t === 'ubetalt' && (
                <Sentrert>
                  <h1>Vi ser ikke betalingen ennå</h1>
                  <p>
                    Gikk betalingen gjennom, kommer gavekortet på e-post i løpet av et par minutter – og du kan laste
                    denne siden på nytt. Ble den avbrutt, er ingenting trukket.
                  </p>
                  <Knapper>
                    <Sekundaerknapp type="button" onClick={() => window.location.reload()}><Icon name="faArrowsRotate" /> Last inn på nytt</Sekundaerknapp>
                    <Sekundaerknapp as={Link} to="/gavekort"><Icon name="faGift" /> Til gavekortet</Sekundaerknapp>
                  </Knapper>
                </Sentrert>
              )}

              {tilstand.t === 'feil' && (
                <Sentrert>
                  <h1>Noe stemmer ikke</h1>
                  <p>{tilstand.melding}</p>
                  <p>Har du betalt, men ikke fått gavekortet? <Link to="/kontakt">Ta kontakt</Link>, så ordner vi det.</p>
                </Sentrert>
              )}

              {tilstand.t === 'klar' && (
                <Oppsett>
                  <div data-print-gavekort>
                    <GavekortKortVisning {...tilstand.kort} />
                    <Bruksanvisning>
                      <b>Slik bruker du gavekortet</b>
                      <ol>
                        <li>Gå til <strong>minio.no/gavekort/los-inn</strong> og skriv inn koden <strong>{visGavekode(tilstand.kort.kode)}</strong>.</li>
                        <li>{kr(tilstand.kort.belop)} legges til på kontoen din.</li>
                        <li>Velg en ferdig byggeplan – eller design ditt eget prosjekt i 3D. Gavekortet trekkes automatisk, og resten blir stående.</li>
                      </ol>
                    </Bruksanvisning>
                  </div>

                  <Flate>
                    <Ferdig>
                      <Hake><Icon name="faCheck" /></Hake>
                      <h1>Gavekortet er klart{tilstand.kort.til ? ` – til ${tilstand.kort.til}` : ''}!</h1>
                      <p>Vi har også sendt det til e-posten du betalte med. Nå er det bare å gi det bort.</p>
                    </Ferdig>
                    <Handlinger>
                      <Hovedknapp type="button" onClick={() => { trackEvent('gavekort_skriv_ut', 'gavekort'); window.print() }}>
                        <Icon name="faPrint" /> Skriv ut gavekortet
                      </Hovedknapp>
                      <Sekundaerknapp type="button" onClick={() => del(tilstand.kort)}>
                        <Icon name={kopiert === 'melding' ? 'faCheck' : 'faShareNodes'} /> {kopiert === 'melding' ? 'Meldingen er kopiert' : 'Send på melding eller e-post'}
                      </Sekundaerknapp>
                      <Sekundaerknapp type="button" onClick={() => kopier('kode', visGavekode(tilstand.kort.kode))}>
                        <Icon name={kopiert === 'kode' ? 'faCheck' : 'faCopy'} /> {kopiert === 'kode' ? 'Koden er kopiert' : `Kopier koden ${visGavekode(tilstand.kort.kode)}`}
                      </Sekundaerknapp>
                    </Handlinger>
                    <Tips>
                      <Icon name="faLightbulb" />
                      <span>
                        <b>Tips:</b> Skriv ut kortet og legg det i en konvolutt – gjerne sammen med en tommestokk, en blyant eller en eske skruer.
                      </span>
                    </Tips>
                    <Melding $type="info">
                      <Icon name="faLock" />
                      <span>Koden er gavekortet – den som har den, kan løse det inn. Mottakeren bruker lenken <a href={innlosLenke(tilstand.kort.kode)}>minio.no/gavekort/los-inn</a>.</span>
                    </Melding>
                  </Flate>
                </Oppsett>
              )}
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

/** Ved utskrift: bare kortet og bruksanvisningen, midt på et A4-ark. */
const Utskrift = createGlobalStyle`
  @media print {
    @page { size: A4; margin: 18mm; }
    body * { visibility: hidden !important; }
    [data-print-gavekort], [data-print-gavekort] * { visibility: visible !important; }
    [data-print-gavekort] {
      position: absolute;
      inset: 0 0 auto 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10mm;
      padding-top: 20mm;
    }
    [data-print-gavekort] > article { max-width: 150mm; }
  }
`

const Sentrert = styled.div`
  max-width: 560px;
  margin: 0 auto;
  text-align: center;
  > svg { font-size: 1.6rem; color: ${({ theme }) => theme.colors.accent}; }
  h1 { margin: 1rem 0 0.5rem; font-size: clamp(1.6rem, 3vw, 2.1rem); letter-spacing: -0.03em; }
  p { margin: 0 0 1rem; line-height: 1.6; color: ${({ theme }) => theme.colors.inkMuted}; }
  a { color: ${({ theme }) => theme.colors.accent}; }
`

const Knapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
  margin-top: 1.5rem;
`

const Oppsett = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: clamp(1.5rem, 4vw, 3.5rem);
  align-items: start;
  @media (max-width: 960px) { grid-template-columns: 1fr; }
`

const Bruksanvisning = styled.div`
  max-width: 560px;
  margin-top: 1.5rem;
  font-size: 0.92rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  b { display: block; margin-bottom: 0.4rem; color: ${({ theme }) => theme.colors.ink}; }
  ol { margin: 0; padding-left: 1.2rem; line-height: 1.65; }
  strong { color: ${({ theme }) => theme.colors.ink}; }
  @media print { color: #333; font-size: 11pt; }
`

const Ferdig = styled.div`
  h1 { margin: 1rem 0 0.4rem; font-size: clamp(1.5rem, 2.6vw, 1.9rem); line-height: 1.15; letter-spacing: -0.03em; }
  p { margin: 0; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Hake = styled.span`
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.successSoft};
  color: ${({ theme }) => theme.colors.success};
  font-size: 1.2rem;
`

const Handlinger = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 1.5rem 0 1.25rem;
`

const Tips = styled.p`
  display: flex;
  gap: 0.6rem;
  margin: 0 0 1rem;
  font-size: 0.9rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.inkMuted};
  svg { margin-top: 0.2rem; color: ${({ theme }) => theme.colors.warning}; }
  b { color: ${({ theme }) => theme.colors.ink}; }
`
