import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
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
import { Knapp, Seksjon, Wrap } from '../../editorial'
import { datoTekst, innlosPlanGavekort, kr, rensGavekode, visGavekode, visPlanGavekort, type PlanGavekort } from '../../../services/planGavekortService'
import GavekortKortVisning from './GavekortKortVisning'
import { Flate, Hovedknapp, Melding } from './gavekortFelles'

/**
 * /gavekort/los-inn?kode=XXXX-XXXX – mottakeren løser inn gavekortet.
 *
 * Først vises kortet (med hilsenen fra giveren), så legges beløpet til på
 * kontoen. Innløsning krever innlogging – saldoen må ha en konto å stå på –
 * men kortet vises før det, så mottakeren ser hva hun har fått først.
 */

type Innlost = { belop: number; saldo: number; alleredeInnlost: boolean }

export default function GavekortInnlosPage() {
  const [params, setParams] = useSearchParams()
  const { isAuthenticated, loading, user } = useAuthContext()
  const [kodeFelt, setKodeFelt] = useState(() => visGavekode(rensGavekode(params.get('kode') ?? '')))
  const [kort, setKort] = useState<PlanGavekort | null>(null)
  const [slaarOpp, setSlaarOpp] = useState(false)
  const [losesInn, setLosesInn] = useState(false)
  const [feil, setFeil] = useState('')
  const [innlost, setInnlost] = useState<Innlost | null>(null)
  const autoStartet = useRef(false)

  useSEO({
    title: 'Løs inn gavekort | Minio',
    description: 'Har du fått et gavekort på byggeplaner fra Minio? Løs det inn her, og velg blant alle byggeplanene – eller design ditt eget prosjekt i 3D.',
  })

  const slaaOpp = useCallback(async (raa: string) => {
    const kode = rensGavekode(raa)
    setFeil('')
    setInnlost(null)
    if (kode.length !== 8) {
      setFeil('Gavekoden har 8 tegn, f.eks. K7Q2-M9XA.')
      return
    }
    setSlaarOpp(true)
    try {
      const { kort: k } = await visPlanGavekort(kode)
      setKort(k)
      setParams({ kode: visGavekode(kode) }, { replace: true })
    } catch (e) {
      setKort(null)
      setFeil(e instanceof Error ? e.message : 'Fant ikke gavekortet.')
    } finally {
      setSlaarOpp(false)
    }
  }, [setParams])

  // Kom hun fra en lenke med koden i, vises kortet med én gang.
  useEffect(() => {
    if (autoStartet.current) return
    autoStartet.current = true
    if (rensGavekode(params.get('kode') ?? '').length === 8) void slaaOpp(params.get('kode') ?? '')
  }, [params, slaaOpp])

  const sendKode = (e: FormEvent) => {
    e.preventDefault()
    void slaaOpp(kodeFelt)
  }

  const losInn = async () => {
    if (!kort) return
    setLosesInn(true)
    setFeil('')
    try {
      const r = await innlosPlanGavekort(kort.kode)
      setInnlost({ belop: r.belop, saldo: r.saldo, alleredeInnlost: r.alleredeInnlost })
      setKort(r.kort)
      if (!r.alleredeInnlost) trackEvent('gavekort_innlost', 'gavekort', undefined, r.belop)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke løse inn gavekortet. Prøv igjen.')
    } finally {
      setLosesInn(false)
    }
  }

  const stempel = innlost ? undefined : kort?.status === 'innlost' ? 'Innløst' : kort?.utlopt ? 'Utløpt' : undefined
  const kanLosesInn = kort && kort.status === 'aktiv' && !kort.utlopt

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <Seksjon style={{ paddingTop: 'clamp(7.5rem, 12vw, 9.5rem)' }}>
            <Wrap>
              <Oppsett>
                <Venstre>
                  <Eyebrow><Icon name="faGift" /> Gavekort</Eyebrow>
                  <h1>{innlost ? 'Gavekortet er ditt.' : kort ? 'Du har fått en gave!' : 'Løs inn gavekortet ditt.'}</h1>
                  {!kort && <Ingress>Skriv inn koden som står på gavekortet. Beløpet legges til på kontoen din, og trekkes automatisk når du kjøper en byggeplan.</Ingress>}

                  {!innlost && (
                    <KodeSkjema onSubmit={sendKode}>
                      <label htmlFor="gavekode">Gavekode</label>
                      <div>
                        <input
                          id="gavekode"
                          value={kodeFelt}
                          onChange={(e) => setKodeFelt(visGavekode(rensGavekode(e.target.value)))}
                          placeholder="XXXX-XXXX"
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          inputMode="text"
                          maxLength={9}
                          aria-invalid={!!feil && !kort}
                        />
                        <button type="submit" disabled={slaarOpp}>
                          {slaarOpp ? <Icon name="faSpinner" spin /> : kort ? 'Bytt kode' : 'Vis gavekortet'}
                        </button>
                      </div>
                    </KodeSkjema>
                  )}

                  {feil && <Melding $type="feil" role="alert"><Icon name="faTriangleExclamation" /> <span>{feil}</span></Melding>}

                  {kort && !innlost && (
                    <Flate>
                      {kort.status === 'innlost' ? (
                        <Tekst>
                          <b>Dette gavekortet er allerede løst inn.</b>
                          <p>Er det du som løste det inn, står beløpet på kontoen din – du ser saldoen under <Link to="/min-profil#kjop">Min profil</Link> og når du kjøper en byggeplan.</p>
                        </Tekst>
                      ) : kort.utlopt ? (
                        <Tekst>
                          <b>Gavekortet gikk ut {datoTekst(kort.gyldigTil)}.</b>
                          <p><Link to="/kontakt">Ta kontakt</Link>, så finner vi en løsning.</p>
                        </Tekst>
                      ) : loading ? (
                        <Tekst><Icon name="faSpinner" spin /> Sjekker innlogging …</Tekst>
                      ) : isAuthenticated ? (
                        <Tekst>
                          <Hovedknapp type="button" onClick={losInn} disabled={losesInn}>
                            {losesInn ? <><Icon name="faSpinner" spin /> Legger til …</> : <><Icon name="faPlus" /> Legg {kr(kort.belop)} til på kontoen min</>}
                          </Hovedknapp>
                          <Smaa>Legges til på kontoen {user?.email ? <b>{user.email}</b> : 'du er logget inn med'}. Gyldig til {datoTekst(kort.gyldigTil)}.</Smaa>
                        </Tekst>
                      ) : (
                        <Tekst>
                          <b>Logg inn for å løse inn</b>
                          <p>Beløpet trenger en konto å stå på. Lag en gratis konto med e-post, eller bruk Google – så samles byggeplanene dine på ett sted.</p>
                          <Innlogging kompakt />
                        </Tekst>
                      )}
                      {kanLosesInn && isAuthenticated && (
                        <Melding $type="info"><Icon name="faCircleInfo" /> <span>Gav du dette gavekortet til noen andre? Da skal du ikke løse det inn – send lenken videre til mottakeren.</span></Melding>
                      )}
                    </Flate>
                  )}

                  {innlost && (
                    <Flate>
                      <Tekst>
                        <Hake><Icon name="faCheck" /></Hake>
                        <b>{innlost.alleredeInnlost ? `${kr(innlost.belop)} står allerede på kontoen din.` : `${kr(innlost.belop)} er lagt til på kontoen din.`}</b>
                        <p>Du har <strong>{kr(innlost.saldo)}</strong> å bruke på byggeplaner. Saldoen trekkes automatisk når du kjøper – det som ikke brukes, blir stående til neste gang.</p>
                        <Valg>
                          <Knapp to="/produkter#ferdige-design" $variant="aksent">Se byggeplanene <Icon name="faArrowRight" /></Knapp>
                          <Knapp to="/designverktoy" $variant="mork">Design ditt eget</Knapp>
                        </Valg>
                      </Tekst>
                    </Flate>
                  )}
                </Venstre>

                <Hoyre>
                  {kort ? (
                    <GavekortKortVisning {...kort} stempel={stempel} />
                  ) : (
                    <Tom aria-hidden>
                      <GavekortKortVisning belop={null} fra="" />
                    </Tom>
                  )}
                </Hoyre>
              </Oppsett>

              <Kjop>
                Vil du gi bort et gavekort selv? <Link to="/gavekort">Lag et gavekort <Icon name="faArrowRight" /></Link>
              </Kjop>
            </Wrap>
          </Seksjon>
        </main>
      </PageTransition>
      <Footer />
    </>
  )
}

const Oppsett = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(1.75rem, 4vw, 4rem);
  align-items: start;
  @media (max-width: 960px) {
    grid-template-columns: 1fr;
    & > :last-child { order: -1; }
  }
`

const Venstre = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  h1 { margin: 0; font-size: clamp(2rem, 4.4vw, 3.2rem); line-height: 1.04; letter-spacing: -0.04em; }
`

const Hoyre = styled.div`
  position: sticky;
  top: 6rem;
  @media (max-width: 960px) { position: static; }
`

const Tom = styled.div`
  opacity: 0.55;
  filter: saturate(0.6);
`

const Eyebrow = styled.p`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.accent};
`

const Ingress = styled.p`
  margin: 0;
  max-width: 48ch;
  font-size: ${({ theme }) => theme.fontSizes.lg};
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
`

const KodeSkjema = styled.form`
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  label { font-size: 0.9rem; font-weight: 600; }
  > div {
    display: flex;
    gap: 0.5rem;
    padding: 0.35rem;
    border: 1.5px solid ${({ theme }) => theme.colors.borderStrong};
    border-radius: 18px;
    background: ${({ theme }) => theme.colors.surface};
    transition: border-color 0.2s, box-shadow 0.2s;
    &:focus-within { border-color: ${({ theme }) => theme.colors.accent}; box-shadow: 0 0 0 3px ${({ theme }) => theme.colors.accentSoft}; }
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 0.55rem 0.75rem;
    border: 0;
    background: transparent;
    color: ${({ theme }) => theme.colors.ink};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 1.35rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    &:focus { outline: none; }
    &::placeholder { color: ${({ theme }) => theme.colors.neutral[300]}; }
  }
  button {
    flex: none;
    min-width: 120px;
    padding: 0 1.1rem;
    border: 0;
    border-radius: 13px;
    background: ${({ theme }) => theme.colors.ink};
    color: ${({ theme }) => theme.colors.inkInverted};
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    &:hover:not(:disabled) { background: ${({ theme }) => theme.colors.neutral[700]}; }
    &:disabled { opacity: 0.6; }
  }
`

const Tekst = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  b { font-size: 1.1rem; font-weight: 650; letter-spacing: -0.01em; }
  p { margin: 0; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
  p a { color: ${({ theme }) => theme.colors.accent}; }
  & + p { margin-top: 1rem; }
`

const Smaa = styled.small`
  font-size: 0.84rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.inkSubtle};
  b { font-size: inherit; font-weight: 600; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Hake = styled.span`
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: 0.4rem;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.successSoft};
  color: ${({ theme }) => theme.colors.success};
  font-size: 1.2rem;
`

const Valg = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 0.75rem;
`

const Kjop = styled.p`
  margin: clamp(3rem, 6vw, 4.5rem) 0 0;
  text-align: center;
  color: ${({ theme }) => theme.colors.inkMuted};
  a {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accent};
    text-decoration: none;
    svg { font-size: 0.8em; }
  }
`
