import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled, { createGlobalStyle } from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { useSEO } from '../../../hooks/useSEO'
import { trackEvent } from '../../../utils/analytics'
import { Seksjon, Wrap } from '../../editorial'
import { useAuthContext } from '../../../context/AuthContext'
import { delingstekst, hentGavekortKvittering, sendGavekortEpost, innlosLenke, kr, visGavekode, type PlanGavekort } from '../../../services/planGavekortService'
import GavekortKortVisning from './GavekortKortVisning'
import { Flate, Hovedknapp, Melding, Sekundaerknapp } from './gavekortFelles'

/**
 * /gavekort/takk?session=… – giveren kommer hit fra Stripe.
 *
 * Kortet utstedes av webhooken eller her (den som kommer først), så siden
 * spør noen ganger før den gir opp. Når kortet er klart, er dette selve
 * gaven – og alt giveren trenger for å gi den bort ligger her: del (med
 * bildet av kortet), last ned som bilde, skriv ut, SMS, e-post, WhatsApp,
 * kopier melding eller kode.
 *
 * Giveren får også kortet på e-post (Resend). Lenken til denne siden viser
 * kortet igjen, og er giveren innlogget, ligger det også under Min profil.
 */

type Tilstand = { t: 'laster' } | { t: 'klar'; kort: PlanGavekort } | { t: 'ubetalt' } | { t: 'feil'; melding: string }

export default function GavekortTakkPage() {
  const [params] = useSearchParams()
  const sessionId = params.get('session') ?? ''
  const [tilstand, setTilstand] = useState<Tilstand>(() =>
    sessionId ? { t: 'laster' } : { t: 'feil', melding: 'Lenken mangler betalingsreferansen.' },
  )
  const [kopiert, setKopiert] = useState<'' | 'kode' | 'melding' | 'lenke'>('')
  const [lagerBilde, setLagerBilde] = useState(false)
  const [epost, setEpost] = useState<{ t: 'klar' } | { t: 'sender' } | { t: 'sendt'; til: string } | { t: 'feil'; melding: string }>({ t: 'klar' })

  const sendEpostIgjen = async () => {
    setEpost({ t: 'sender' })
    try {
      setEpost({ t: 'sendt', til: await sendGavekortEpost(sessionId) })
    } catch (e) {
      setEpost({ t: 'feil', melding: e instanceof Error ? e.message : 'Kunne ikke sende e-posten.' })
    }
  }
  const startet = useRef(false)
  const kortRef = useRef<HTMLDivElement>(null)
  const { isAuthenticated } = useAuthContext()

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

  const kopier = async (hva: 'kode' | 'melding' | 'lenke', tekst: string) => {
    try {
      await navigator.clipboard.writeText(tekst)
      setKopiert(hva)
      setTimeout(() => setKopiert(''), 2500)
    } catch {
      /* koden står synlig på kortet */
    }
  }

  /** Kortet som PNG – til deling på telefonen og «Last ned som bilde». */
  const kortSomBilde = async (kort: PlanGavekort): Promise<File | null> => {
    const el = kortRef.current?.querySelector('article')
    if (!el) return null
    const { default: html2canvas } = await import('html2canvas')
    const lerret = await html2canvas(el as HTMLElement, { scale: 2, backgroundColor: null, logging: false })
    const blob = await new Promise<Blob | null>((r) => lerret.toBlob(r, 'image/png'))
    return blob ? new File([blob], `gavekort-minio-${visGavekode(kort.kode)}.png`, { type: 'image/png' }) : null
  }

  const lastNedBilde = async (kort: PlanGavekort) => {
    trackEvent('gavekort_bilde', 'gavekort')
    setLagerBilde(true)
    try {
      const fil = await kortSomBilde(kort)
      if (!fil) return
      const url = URL.createObjectURL(fil)
      const a = document.createElement('a')
      a.href = url
      a.download = fil.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } finally {
      setLagerBilde(false)
    }
  }

  /** Delingsarket på telefonen – med bildet av kortet når det støttes. */
  const del = async (kort: PlanGavekort) => {
    const tekst = delingstekst(kort)
    trackEvent('gavekort_deling', 'gavekort', 'del')
    if (navigator.share) {
      setLagerBilde(true)
      try {
        const fil = await kortSomBilde(kort).catch(() => null)
        const medBilde = fil && navigator.canShare?.({ files: [fil] })
        await navigator.share(medBilde ? { text: tekst, files: [fil] } : { text: tekst })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      } finally {
        setLagerBilde(false)
      }
    }
    await kopier('melding', tekst)
  }

  const kanDele = typeof navigator !== 'undefined' && !!navigator.share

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
                    Gikk betalingen gjennom, er gavekortet klart om et øyeblikk – last siden på nytt om litt.
                    Ble betalingen avbrutt, er ingenting trukket.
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
                  <div data-print-gavekort ref={kortRef}>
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
                      <p>Velg hvordan du vil gi det bort. Du kan gjøre flere – skriv det ut til pakken og send bildet i dag.</p>
                    </Ferdig>

                    <Hovedknapp type="button" onClick={() => (kanDele ? del(tilstand.kort) : lastNedBilde(tilstand.kort))} disabled={lagerBilde}>
                      {lagerBilde
                        ? <><Icon name="faSpinner" spin /> Gjør klart …</>
                        : kanDele
                          ? <><Icon name="faShareNodes" /> Del gavekortet</>
                          : <><Icon name="faDownload" /> Last ned gavekortet som bilde</>}
                    </Hovedknapp>

                    <Valg>
                      <Valgknapp ikon="faPrint" tekst="Skriv ut" onClick={() => { trackEvent('gavekort_skriv_ut', 'gavekort'); window.print() }} />
                      {kanDele
                        ? <Valgknapp ikon="faImage" tekst="Last ned bilde" onClick={() => lastNedBilde(tilstand.kort)} />
                        : <Valgknapp ikon={kopiert === 'melding' ? 'faCheck' : 'faCopy'} tekst={kopiert === 'melding' ? 'Kopiert!' : 'Kopier melding'} onClick={() => kopier('melding', delingstekst(tilstand.kort))} />}
                      <Valgknapp
                        ikon="faMobileAlt"
                        tekst="SMS"
                        href={`sms:?&body=${encodeURIComponent(delingstekst(tilstand.kort))}`}
                        onClick={() => trackEvent('gavekort_deling', 'gavekort', 'sms')}
                      />
                      <Valgknapp
                        ikon="faEnvelope"
                        tekst="E-post"
                        href={`mailto:?subject=${encodeURIComponent(`Gavekort til deg${tilstand.kort.til ? `, ${tilstand.kort.til}` : ''} 🎁`)}&body=${encodeURIComponent(delingstekst(tilstand.kort))}`}
                        onClick={() => trackEvent('gavekort_deling', 'gavekort', 'epost')}
                      />
                      <Valgknapp
                        ikon="faComments"
                        tekst="WhatsApp"
                        href={`https://wa.me/?text=${encodeURIComponent(delingstekst(tilstand.kort))}`}
                        ny
                        onClick={() => trackEvent('gavekort_deling', 'gavekort', 'whatsapp')}
                      />
                      <Valgknapp ikon={kopiert === 'kode' ? 'faCheck' : 'faTag'} tekst={kopiert === 'kode' ? 'Kopiert!' : 'Kopier kode'} onClick={() => kopier('kode', visGavekode(tilstand.kort.kode))} />
                    </Valg>

                    <Lagre>
                      <b><Icon name="faEnvelope" /> En kopi er på vei til e-posten din</b>
                      <p>
                        Vi sender gavekortet til e-posten du betalte med – sjekk søppelpost om det ikke dukker opp. {isAuthenticated
                          ? <>Det ligger også under <Link to="/min-profil">Min profil</Link>, og lenken til denne siden viser det igjen.</>
                          : <>Lagre bildet, skriv det ut – eller ta vare på lenken til denne siden, som viser kortet igjen.</>}
                      </p>
                      <LenkeRad>
                        <LenkeKnapp type="button" onClick={sendEpostIgjen} disabled={epost.t === 'sender' || epost.t === 'sendt'}>
                          <Icon name={epost.t === 'sendt' ? 'faCheck' : epost.t === 'sender' ? 'faSpinner' : 'faEnvelope'} spin={epost.t === 'sender'} />{' '}
                          {epost.t === 'sendt' ? `Sendt til ${epost.til}` : 'Send til e-posten min igjen'}
                        </LenkeKnapp>
                        <LenkeKnapp type="button" onClick={() => kopier('lenke', window.location.href)}>
                          <Icon name={kopiert === 'lenke' ? 'faCheck' : 'faLink'} /> {kopiert === 'lenke' ? 'Lenken er kopiert' : 'Kopier lenken til denne siden'}
                        </LenkeKnapp>
                      </LenkeRad>
                      {epost.t === 'feil' && <EpostFeil role="alert">{epost.melding}</EpostFeil>}
                    </Lagre>

                    <Tips>
                      <Icon name="faLightbulb" />
                      <span>
                        <b>Tips:</b> Legg det utskrevne kortet i en konvolutt – gjerne sammen med en tommestokk, en blyant eller en eske skruer.
                      </span>
                    </Tips>
                    <Melding $type="info">
                      <Icon name="faLock" />
                      <span>Koden er gavekortet – den som har den, kan løse det inn på <a href={innlosLenke(tilstand.kort.kode)}>minio.no/gavekort/los-inn</a>.</span>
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
  margin-bottom: 1.4rem;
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

function Valgknapp({ ikon, tekst, onClick, href, ny }: { ikon: string; tekst: ReactNode; onClick?: () => void; href?: string; ny?: boolean }) {
  const innhold = <><Icon name={ikon} /><span>{tekst}</span></>
  return href
    ? <ValgElement as="a" href={href} onClick={onClick} {...(ny ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{innhold}</ValgElement>
    : <ValgElement as="button" type="button" onClick={onClick}>{innhold}</ValgElement>
}

const Valg = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin: 0.75rem 0 1.25rem;
`

const ValgElement = styled.button`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 74px;
  padding: 0.6rem 0.4rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.paper};
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  font-size: 0.84rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s, transform 0.15s;
  svg { font-size: 1.05rem; color: ${({ theme }) => theme.colors.accent}; }
  &:hover { border-color: ${({ theme }) => theme.colors.accent}; background: ${({ theme }) => theme.colors.surface}; }
  &:active { transform: scale(0.97); }
  &:focus-visible { outline: 3px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

const Lagre = styled.div`
  margin: 0 0 1.1rem;
  padding: 1rem 1.1rem;
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.surface};
  b { display: flex; align-items: center; gap: 0.5rem; font-size: 0.95rem; }
  b svg { color: ${({ theme }) => theme.colors.accent}; }
  p { margin: 0.35rem 0 0.6rem; font-size: 0.9rem; line-height: 1.5; color: ${({ theme }) => theme.colors.inkMuted}; }
  p a { color: ${({ theme }) => theme.colors.accent}; }
`

const LenkeRad = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
`

const EpostFeil = styled.p`
  margin: 0.5rem 0 0 !important;
  color: ${({ theme }) => theme.colors.error} !important;
`

const LenkeKnapp = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0;
  border: 0;
  background: none;
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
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
