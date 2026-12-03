import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import styled, { keyframes } from 'styled-components'
import { useSEO } from '../../../hooks/useSEO'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { hentVurdering, svarVurdering, type VurderingSkjema } from '../../../services/vurderingService'

/**
 * Kundens vurdering – åpnes fra lenken i vurderingseposten, uten innlogging.
 * Lenken (token) er tilgangen. Karakteren fra stjernen kunden trykket i
 * e-posten (?p=1–5) er forhåndsvalgt, så det korteste svaret er ett trykk på
 * «Send».
 *
 * Publisering er et eget, aktivt valg (avkrysningsboksen er ikke huket av):
 * uten det vises svaret aldri på nettsiden.
 */

const ETIKETT = ['', 'Dårlig', 'Ikke helt bra', 'Greit', 'Veldig bra', 'Fantastisk']

export default function VurderingPage() {
  const { token = '' } = useParams()
  const [params] = useSearchParams()
  const [skjema, setSkjema] = useState<VurderingSkjema | null>(null)
  const [last, setLast] = useState<'laster' | 'klar' | 'ukjent' | 'feil'>('laster')
  const forvalg = Number(params.get('p'))
  const [produkt, setProdukt] = useState(forvalg >= 1 && forvalg <= 5 ? forvalg : 0)
  const [kommunikasjon, setKommunikasjon] = useState(0)
  const [tekst, setTekst] = useState('')
  const [navn, setNavn] = useState('')
  const [samtykke, setSamtykke] = useState(false)
  const [sender, setSender] = useState(false)
  const [feil, setFeil] = useState('')
  const [ferdig, setFerdig] = useState(false)
  const toppRef = useRef<HTMLDivElement>(null)

  useSEO({ title: 'Gi din vurdering – Minio', description: 'Fortell oss hvordan du er fornøyd med produktet og oppfølgingen.', noindex: true })

  useEffect(() => {
    let aktiv = true
    hentVurdering(token)
      .then((s) => {
        if (!aktiv) return
        setSkjema(s)
        setNavn(s.visningsnavn)
        setLast('klar')
      })
      .catch((e: { status?: number }) => aktiv && setLast(e.status === 404 ? 'ukjent' : 'feil'))
    return () => { aktiv = false }
  }, [token])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setFeil('')
    if (!produkt || !kommunikasjon) { setFeil('Gi stjerner på begge spørsmålene.'); return }
    if (samtykke && navn.trim().length < 2) { setFeil('Skriv navnet som skal vises sammen med vurderingen.'); return }
    setSender(true)
    try {
      await svarVurdering(token, { produktScore: produkt, kommunikasjonScore: kommunikasjon, tekst, visningsnavn: navn.trim(), samtykke }, skjema ? { fornavn: skjema.fornavn, produkt: skjema.produkt } : undefined)
      setFerdig(true)
      toppRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (er) {
      const status = (er as { status?: number }).status
      if (status === 409) setFerdig(true)
      else setFeil(er instanceof Error ? er.message : 'Noe gikk galt. Prøv igjen.')
    }
    setSender(false)
  }

  const allerede = skjema?.besvart && !ferdig

  return (
    <>
      <Navbar />
      <PageTransition>
        <main>
          <Flate>
            <Kort ref={toppRef}>
              {last === 'laster' && <Laster><Icon name="faSpinner" spin /> Henter …</Laster>}

              {(last === 'ukjent' || last === 'feil') && (
                <Midt>
                  <Merke><Icon name="faCircleInfo" /></Merke>
                  <h1>{last === 'ukjent' ? 'Fant ikke vurderingen' : 'Noe gikk galt'}</h1>
                  <p>{last === 'ukjent' ? 'Lenken kan være skrevet av feil. Bruk lenken i e-posten du fikk fra oss.' : 'Vi fikk ikke kontakt akkurat nå. Prøv igjen om litt.'}</p>
                  <Knapp as={Link} to="/">Til forsiden</Knapp>
                </Midt>
              )}

              {last === 'klar' && (ferdig || allerede) && (
                <Midt>
                  <Merke $ok><Icon name="faCheck" /></Merke>
                  <h1>Tusen takk{skjema?.fornavn ? `, ${skjema.fornavn}` : ''}!</h1>
                  <p>{allerede ? 'Vi har allerede fått vurderingen din.' : 'Vurderingen din er sendt. Den hjelper oss å bli bedre – og hjelper andre som vurderer å handle hos oss.'}</p>
                  {(ferdig ? produkt : skjema?.produktScore) ? (
                    <Oppsummering aria-label={`${ferdig ? produkt : skjema?.produktScore} av 5 stjerner`}>
                      {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="faStar" className={n <= (ferdig ? produkt : skjema?.produktScore ?? 0) ? 'pa' : ''} />)}
                    </Oppsummering>
                  ) : null}
                  <Knapp as={Link} to="/produkter">Se produktene våre</Knapp>
                </Midt>
              )}

              {last === 'klar' && !ferdig && !allerede && skjema && (
                <form onSubmit={send} noValidate>
                  <Topp>
                    <Eyebrow>Din vurdering</Eyebrow>
                    <h1>Hei{skjema.fornavn ? ` ${skjema.fornavn}` : ''}! Hvordan ble bestillingen?</h1>
                    {skjema.produkt && <Produktmerke><Icon name="faBoxOpen" /> {skjema.produkt}</Produktmerke>}
                    <p>To raske spørsmål og en kommentar hvis du vil. Det tar under ett minutt.</p>
                  </Topp>

                  <Stjernevalg id="produkt" sporsmal="Hvor fornøyd er du med produktet?" verdi={produkt} onVelg={setProdukt} />
                  <Stjernevalg id="kommunikasjon" sporsmal="Hvordan var kommunikasjonen og oppfølgingen?" verdi={kommunikasjon} onVelg={setKommunikasjon} />

                  <Felt>
                    <label htmlFor="v-tekst">Fortell gjerne mer <em>(valgfritt)</em></label>
                    <textarea
                      id="v-tekst"
                      rows={4}
                      maxLength={2000}
                      value={tekst}
                      onChange={(e) => setTekst(e.target.value)}
                      placeholder="Hva var bra? Noe vi kan gjøre bedre?"
                    />
                    <Teller>{tekst.length} / 2000</Teller>
                  </Felt>

                  <Samtykke>
                    <input id="v-samtykke" type="checkbox" checked={samtykke} onChange={(e) => setSamtykke(e.target.checked)} />
                    <label htmlFor="v-samtykke">
                      <b>Minio kan vise vurderingen min på nettsiden</b>
                      <span>Med stjernene, kommentaren og navnet under. E-postadressen din vises aldri. Du kan be oss fjerne den når som helst.</span>
                    </label>
                  </Samtykke>

                  {samtykke && (
                    <Felt>
                      <label htmlFor="v-navn">Navn som vises</label>
                      <input id="v-navn" type="text" maxLength={40} autoComplete="name" value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="F.eks. Kari N." />
                    </Felt>
                  )}

                  {feil && <Feil role="alert"><Icon name="faExclamationTriangle" /> {feil}</Feil>}

                  <SendKnapp type="submit" disabled={sender}>
                    {sender ? <><Icon name="faSpinner" spin /> Sender …</> : <><Icon name="faPaperPlane" /> Send vurdering</>}
                  </SendKnapp>
                  <Liten>Spørsmål om bestillingen? <Link to="/kontakt">Kontakt oss</Link>.</Liten>
                </form>
              )}
            </Kort>
          </Flate>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

/** Fem stjerner som en radiogruppe: klikk/trykk, piltaster, Hjem/Slutt. */
function Stjernevalg({ id, sporsmal, verdi, onVelg }: { id: string; sporsmal: string; verdi: number; onVelg: (n: number) => void }) {
  const [hover, setHover] = useState(0)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const vist = hover || verdi

  const tast = (e: KeyboardEvent, n: number) => {
    let ny = n
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') ny = Math.min(5, n + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') ny = Math.max(1, n - 1)
    else if (e.key === 'Home') ny = 1
    else if (e.key === 'End') ny = 5
    else return
    e.preventDefault()
    onVelg(ny)
    refs.current[ny - 1]?.focus()
  }

  return (
    <Gruppe>
      <div className="sp" id={`${id}-sp`}>{sporsmal}</div>
      <Stjerner role="radiogroup" aria-labelledby={`${id}-sp`} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Stjerne
            key={n}
            ref={(el) => { refs.current[n - 1] = el }}
            type="button"
            role="radio"
            aria-checked={verdi === n}
            aria-label={`${n} av 5 – ${ETIKETT[n]}`}
            tabIndex={verdi === n || (!verdi && n === 1) ? 0 : -1}
            $pa={n <= vist}
            onClick={() => onVelg(n)}
            onMouseEnter={() => setHover(n)}
            onKeyDown={(e) => tast(e, n)}
          >
            <Icon name="faStar" />
          </Stjerne>
        ))}
      </Stjerner>
      <div className="et" aria-live="polite">{vist ? ETIKETT[vist] : ' '}</div>
    </Gruppe>
  )
}

const inn = keyframes`from { transform: scale(.6); opacity: 0 } to { transform: none; opacity: 1 }`

const Flate = styled.section`
  display: grid;
  place-items: start center;
  min-height: 70vh;
  padding: 7.5rem 1.25rem 4rem;
  background: ${({ theme }) => theme.colors.paper};

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 6.75rem 1rem 3rem;
  }
`

const Kort = styled.div`
  width: 100%;
  max-width: 560px;
  padding: 2.2rem 2rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: 0 18px 50px -30px rgba(60, 42, 28, 0.35);
  scroll-margin-top: 90px;

  h1 {
    margin: 0.4rem 0 0.5rem;
    font-size: clamp(1.45rem, 4.5vw, 1.8rem);
    line-height: 1.2;
    letter-spacing: -0.01em;
    color: ${({ theme }) => theme.colors.ink};
  }
  p { margin: 0; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 1.6rem 1.15rem;
    border-radius: 16px;
  }
`

const Topp = styled.div`margin-bottom: 1.6rem;`

const Eyebrow = styled.div`
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.accent};
`

const Produktmerke = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0.2rem 0 0.8rem;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accentInk};
  background: ${({ theme }) => theme.colors.accentSoft};
  svg { font-size: 0.8rem; }
`

const Gruppe = styled.div`
  padding: 1.1rem 1rem 0.9rem;
  margin-bottom: 0.9rem;
  border-radius: 14px;
  background: ${({ theme }) => theme.colors.paper};
  border: 1px solid ${({ theme }) => theme.colors.border};
  text-align: center;

  .sp { font-weight: 650; color: ${({ theme }) => theme.colors.ink}; margin-bottom: 0.5rem; }
  .et { font-size: 0.85rem; color: ${({ theme }) => theme.colors.inkMuted}; min-height: 1.2em; margin-top: 0.2rem; }
`

const Stjerner = styled.div`
  display: inline-flex;
  gap: 0.15rem;
`

const Stjerne = styled.button<{ $pa: boolean }>`
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
  font-size: 1.9rem;
  color: ${({ $pa }) => ($pa ? '#f2a541' : '#d9d2c7')};
  transition: transform 0.12s ease, color 0.12s ease;

  &:hover { transform: scale(1.12); }
  &:active { transform: scale(0.95); }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 1px; }

  @media (max-width: 380px) { width: 46px; height: 46px; font-size: 1.7rem; }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover, &:active { transform: none; } }
`

const Felt = styled.div`
  display: grid;
  gap: 0.4rem;
  margin: 1.1rem 0 0;

  label { font-weight: 650; font-size: 0.95rem; color: ${({ theme }) => theme.colors.ink}; }
  label em { font-style: normal; font-weight: 400; color: ${({ theme }) => theme.colors.inkMuted}; }
  textarea, input {
    width: 100%;
    box-sizing: border-box;
    padding: 0.75rem 0.85rem;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 12px;
    font: inherit;
    font-size: 1rem;
    color: ${({ theme }) => theme.colors.ink};
    background: #fff;
    resize: vertical;
  }
  textarea:focus, input:focus { outline: none; border-color: ${({ theme }) => theme.colors.accent}; box-shadow: 0 0 0 3px ${({ theme }) => theme.colors.accentSoft}; }
`

const Teller = styled.span`
  justify-self: end;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`

const Samtykke = styled.div`
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  margin-top: 1.2rem;
  padding: 0.9rem 1rem;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.paper};
  border: 1px solid ${({ theme }) => theme.colors.border};

  input { width: 20px; height: 20px; margin: 0.1rem 0 0; flex: none; accent-color: ${({ theme }) => theme.colors.accent}; cursor: pointer; }
  label { display: grid; gap: 0.2rem; cursor: pointer; }
  b { font-weight: 650; color: ${({ theme }) => theme.colors.ink}; }
  span { font-size: 0.85rem; line-height: 1.45; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Feil = styled.p`
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin: 1rem 0 0 !important;
  color: ${({ theme }) => theme.colors.error} !important;
  font-weight: 600;
  font-size: 0.92rem;
`

const SendKnapp = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  width: 100%;
  min-height: 52px;
  margin-top: 1.4rem;
  border: 0;
  border-radius: 14px;
  background: ${({ theme }) => theme.colors.accent};
  color: #fff;
  font: inherit;
  font-size: 1.02rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease;

  &:hover:not(:disabled) { background: ${({ theme }) => theme.colors.accentHover}; }
  &:active:not(:disabled) { transform: translateY(1px); }
  &:disabled { opacity: 0.7; cursor: default; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

const Liten = styled.p`
  margin-top: 1rem !important;
  text-align: center;
  font-size: 0.85rem;
  a { color: ${({ theme }) => theme.colors.accent}; }
`

const Midt = styled.div`
  text-align: center;
  p { margin: 0 auto 1.4rem; max-width: 40ch; }
`

const Merke = styled.div<{ $ok?: boolean }>`
  display: inline-grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  font-size: 1.4rem;
  color: ${({ $ok, theme }) => ($ok ? theme.colors.success : theme.colors.accent)};
  background: ${({ $ok, theme }) => ($ok ? theme.colors.successSoft : theme.colors.accentSoft)};
  animation: ${inn} 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  @media (prefers-reduced-motion: reduce) { animation: none; }
`

const Oppsummering = styled.div`
  display: flex;
  justify-content: center;
  gap: 0.2rem;
  margin: -0.4rem 0 1.4rem;
  font-size: 1.5rem;
  color: #d9d2c7;
  .pa { color: #f2a541; }
`

const Knapp = styled.a`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  padding: 0 1.3rem;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.ink};
  color: #fff;
  font-weight: 650;
  text-decoration: none;
`

const Laster = styled.div`
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem 0;
  color: ${({ theme }) => theme.colors.inkMuted};
`
