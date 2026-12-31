import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { useSEO } from '../../../hooks/useSEO'
import { useAuthContext } from '../../../context/AuthContext'
import { trackEvent } from '../../../utils/analytics'
import { Eyebrow, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import { hentPubliserteFerdigDesign } from '../../../services/ferdigDesignService'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import FerdigDesignKort from '../FerdigeDesign/FerdigDesignKort'
import { BELOP_MAX, BELOP_MIN, GAVE_BELOP, kr, startGavekortKjop } from '../../../services/planGavekortService'
import GavekortKortVisning from './GavekortKortVisning'
import { Felt, Flate, Hovedknapp, Melding, Sporsmal, SporsmalGrid, SporsmalIngress } from './gavekortFelles'

/**
 * /gavekort – gavekort på byggeplaner.
 *
 * Svaret på gavegiverens største problem: hun vet ikke hvilket prosjekt
 * mottakeren drømmer om, eller hvilke mål som passer hagen. Med gavekortet
 * velger mottakeren selv – en ferdig plan eller sitt eget design i 3D.
 *
 * Giveren trenger ingen konto. Hun ser kortet mens hun skriver, betaler med
 * kort, og får gavekortet på skjermen med én gang – klart til å
 * skrives ut eller sendes. Siden sender ingenting til mottakeren selv.
 */

const SKISSE_NOKKEL = 'minio-gavekort-skisse'

const HILSEN_FORSLAG = [
  'God jul! I år blir det endelig bygget noe.',
  'Gratulerer med dagen – nå er det bare å sette i gang!',
  'Til drømmeprosjektet. Jeg holder gjerne i den andre enden av planken.',
]

/** Kampanjelenker fra SoMe: /gavekort?gave=<id> – egen boks, ferdig hilsen og forslag til beløp. */
const KAMPANJER: Record<string, { tittel: string; tekst: string; lenke: string; lenkeTekst: string; etter: string; hilsen: string; belop?: number }> = {
  snekkerbenk: {
    tittel: 'Gi en snekkerbenk:',
    tekst: '499 kr dekker monteringsheftet til snekkerbenken (profesjonell, 449 kr). Mottakeren tegner benken med egne mål i',
    lenke: '/designverktoy/arbeidsbenk',
    lenkeTekst: 'designverktøyet',
    etter: 'og løser inn koden når heftet lastes ned.',
    hilsen: 'Nå blir det endelig bygget en ordentlig benk. God bygging!',
  },
  badstue: {
    tittel: 'Gi en badstue:',
    tekst: '999 kr dekker byggeplanen til hvilken som helst av de seks badstuene – fra Glød (599 kr) til Lysning og Tun med veranda (999 kr). Mottakeren tegner badstuen med egne mål i',
    lenke: '/designverktoy/badstue',
    lenkeTekst: 'designverktøyet',
    etter: 'og løser inn koden når planen lastes ned.',
    hilsen: 'Til varme kvelder i egen badstue. God bygging!',
    belop: 999,
  },
}

const STEG = [
  { ikon: 'faPen', tittel: 'Lag kortet', tekst: 'Velg beløp og skriv en hilsen. Du ser kortet mens du skriver.' },
  { ikon: 'faBolt', tittel: 'Klart på sekundet', tekst: 'Betal med kort. Gavekortet er klart med én gang – skriv det ut, last det ned som bilde eller send det på SMS, e-post eller WhatsApp.' },
  { ikon: 'faWandMagicSparkles', tittel: 'Mottakeren velger', tekst: 'Koden løses inn på minio.no. Beløpet trekkes automatisk når de kjøper en byggeplan.' },
] as const

const SPORSMAL: { sp: string; svar: string }[] = [
  {
    sp: 'Hva kan gavekortet brukes på?',
    svar: 'Alle byggeplaner på minio.no: de ferdige planene i butikken, og planer for prosjekter mottakeren tegner selv i designverktøyet – med egne mål. En byggeplan er en PDF med målsatte tegninger, kappliste, materialliste og montering trinn for trinn. Materialer og bygging er ikke inkludert.',
  },
  {
    sp: 'Hva om planen koster mer enn gavekortet?',
    svar: 'Da trekkes gavekortet først, og mottakeren betaler resten med kort. Koster planen mindre, blir resten stående på kontoen til neste gang.',
  },
  {
    sp: 'Hvor lenge gjelder det?',
    svar: 'I tre år fra kjøpsdatoen. Datoen står på kortet.',
  },
  {
    sp: 'Hvordan gir jeg det bort?',
    svar: 'Rett etter betalingen får du gavekortet på skjermen, og en kopi på e-post. Skriv det ut og legg det i en konvolutt, last det ned som bilde, eller send det på SMS, e-post eller WhatsApp. Vi sender ingenting til mottakeren – du bestemmer når gaven gis.',
  },
  {
    sp: 'Trenger jeg en konto for å kjøpe?',
    svar: 'Nei. Du betaler med kort, Apple Pay eller Google Pay, og får gavekortet med én gang. Er du logget inn, lagres det også under Min profil, så du finner det igjen. Mottakeren lager en gratis konto når gavekortet løses inn, så planene samles på ett sted.',
  },
  {
    sp: 'Kan gavekortet brukes på graverte gaver?',
    svar: 'Nei, dette gavekortet gjelder byggeplaner. Vil du gi en gravert skjærefjøl, et pregekjevle eller en drikkeflaske, har graveringen sitt eget gavekort på minio.no/gravering – der velger mottakeren navn og motiv selv.',
  },
  {
    sp: 'Kan jeg angre kjøpet?',
    svar: 'Ja. Et gavekort som ikke er løst inn, kan angres innen 14 dager – send oss en melding via kontaktskjemaet med gavekoden, så får du pengene tilbake.',
  },
]

interface Skisse {
  belop: number
  egetBelop: string
  til: string
  fra: string
  hilsen: string
}

function lesSkisse(): Skisse | null {
  try {
    const raa = sessionStorage.getItem(SKISSE_NOKKEL)
    return raa ? (JSON.parse(raa) as Skisse) : null
  } catch {
    return null
  }
}

export default function GavekortPage() {
  const [params, setParams] = useSearchParams()
  const avbrutt = params.get('avbrutt') === '1'
  /** Kampanjelenke fra SoMe: /gavekort?gave=snekkerbenk | badstue */
  const kampanje = KAMPANJER[params.get('gave') ?? '']
  const hilsenForslag = kampanje ? [kampanje.hilsen, ...HILSEN_FORSLAG] : HILSEN_FORSLAG
  const start = useMemo(() => (avbrutt ? lesSkisse() : null), [avbrutt])

  const [belop, setBelop] = useState<number>(start?.belop ?? 499)
  const [egetBelop, setEgetBelop] = useState(start?.egetBelop ?? (kampanje?.belop ? String(kampanje.belop) : ''))
  const [til, setTil] = useState(start?.til ?? '')
  const [fra, setFra] = useState(start?.fra ?? '')
  const [hilsen, setHilsen] = useState(start?.hilsen ?? '')
  const [sender, setSender] = useState(false)
  const [feil, setFeil] = useState('')
  const [planer, setPlaner] = useState<FerdigDesign[] | null>(null)
  const { isAuthenticated } = useAuthContext()

  useEffect(() => {
    hentPubliserteFerdigDesign().then(setPlaner).catch(() => setPlaner([]))
  }, [])

  const egen = egetBelop !== ''
  const egetTall = Number(egetBelop)
  const valgt = egen ? egetTall : belop
  const gyldigBelop = Number.isInteger(valgt) && valgt >= BELOP_MIN && valgt <= BELOP_MAX

  /** «Dekker 9 av 12 ferdige byggeplaner» – regnet fra de faktiske prisene. */
  const dekning = (b: number) => {
    if (!planer?.length) return null
    const n = planer.filter((p) => p.pris <= b).length
    if (n === planer.length) return 'Dekker alle de ferdige planene'
    if (n === 0) return 'Et godt bidrag – resten betales med kort'
    return `Dekker ${n} av ${planer.length} ferdige planer`
  }

  useSEO({
    title: 'Gavekort på byggeplaner – gi bort et byggeprosjekt | Minio',
    description:
      'Gi bort et gavekort på byggeplaner: mottakeren velger selv blant carport, bod, drivhus, vedskjul og mer – eller designer sitt eget prosjekt i 3D. Klart på sekundet, til å skrive ut eller sende.',
    keywords: 'gavekort byggeplan, gavekort hobbysnekker, julegave hobbysnekker, gave til han som har alt, gavekort bygg selv, gavekort carport, gavekort drivhus',
    ogImageAlt: 'Gavekort på byggeplaner fra Minio',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Gavekort på byggeplaner',
        description: 'Digitalt gavekort som kan brukes på alle byggeplaner (PDF) på minio.no. Gyldig i tre år.',
        brand: { '@type': 'Brand', name: 'Minio' },
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'NOK',
          lowPrice: BELOP_MIN,
          highPrice: BELOP_MAX,
          availability: 'https://schema.org/InStock',
          url: 'https://minio.no/gavekort',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: SPORSMAL.map((q) => ({ '@type': 'Question', name: q.sp, acceptedAnswer: { '@type': 'Answer', text: q.svar } })),
      },
    ],
  })

  const betal = async (e?: { preventDefault(): void }) => {
    e?.preventDefault()
    setFeil('')
    if (!gyldigBelop) return setFeil(`Velg et beløp mellom ${BELOP_MIN} og ${kr(BELOP_MAX)}.`)
    if (!fra.trim()) return setFeil('Skriv hvem gavekortet er fra.')
    setSender(true)
    try {
      // Avbryter hun betalingen, står kortet hennes klart når hun kommer tilbake.
      sessionStorage.setItem(SKISSE_NOKKEL, JSON.stringify({ belop, egetBelop, til, fra, hilsen } satisfies Skisse))
      trackEvent('gavekort_betal', 'gavekort', egen ? 'eget' : String(belop), valgt)
      const { redirectUrl } = await startGavekortKjop({ belop: valgt, fra: fra.trim(), til: til.trim(), hilsen: hilsen.trim() })
      window.location.href = redirectUrl
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Kunne ikke starte betalingen. Prøv igjen.')
      setSender(false)
    }
  }

  const lukkAvbrutt = () => {
    const neste = new URLSearchParams(params)
    neste.delete('avbrutt')
    setParams(neste, { replace: true })
  }

  const utvalg = useMemo(() => (planer ?? []).slice(0, 3), [planer])

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow={<><Icon name="faGift" /> Gavekort på byggeplaner</>}
            tittel="Gi bort et byggeprosjekt. De velger selv."
            ingress={
              <>
                Usikker på hvilket prosjekt – eller hvilke mål som passer? Med et gavekort velger mottakeren selv
                blant alle byggeplanene, eller designer sitt eget i 3D. <strong>Klart på sekundet</strong>, til å
                skrive ut eller sende.
              </>
            }
          />

          <Seksjon id="lag" style={{ paddingTop: 'clamp(2.5rem, 5vw, 4rem)' }}>
            <Wrap>
              <Oppsett>
                <Flate as="form" onSubmit={betal} noValidate>
                  <Skjema>
                    {avbrutt && (
                      <Melding $type="info" role="status">
                        <Icon name="faCircleInfo" />
                        <span>
                          Betalingen ble avbrutt, og ingenting er trukket. Gavekortet ditt står klart under.{' '}
                          <LenkeKnapp type="button" onClick={lukkAvbrutt}>Skjul</LenkeKnapp>
                        </span>
                      </Melding>
                    )}

                    {kampanje && (
                      <Melding $type="info" role="note">
                        <Icon name="faGift" />
                        <span>
                          <b>{kampanje.tittel}</b> {kampanje.tekst}{' '}
                          <Link to={kampanje.lenke}>{kampanje.lenkeTekst}</Link> {kampanje.etter}
                        </span>
                      </Melding>
                    )}

                    <fieldset>
                      <legend>1. Velg beløp</legend>
                      <Belopvalg>
                        {GAVE_BELOP.map((b) => {
                          const aktiv = !egen && belop === b
                          return (
                            <BelopKnapp key={b} type="button" aria-pressed={aktiv} $aktiv={aktiv} onClick={() => { setBelop(b); setEgetBelop('') }}>
                              <b>{kr(b)}</b>
                              <small>{dekning(b) ?? '\u00a0'}</small>
                            </BelopKnapp>
                          )
                        })}
                      </Belopvalg>
                      <EgetBelop $aktiv={egen}>
                        <span>Eget beløp</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={BELOP_MIN}
                          max={BELOP_MAX}
                          step={1}
                          placeholder={`${BELOP_MIN}–${BELOP_MAX.toLocaleString('nb-NO')}`}
                          value={egetBelop}
                          onChange={(e) => setEgetBelop(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                          aria-label="Eget beløp i kroner"
                          aria-invalid={egen && !gyldigBelop}
                        />
                        <span>kr</span>
                      </EgetBelop>
                      {egen && (
                        <Hint $feil={!gyldigBelop}>
                          {gyldigBelop ? dekning(egetTall) ?? '' : `Mellom ${BELOP_MIN} og ${kr(BELOP_MAX)}.`}
                        </Hint>
                      )}
                    </fieldset>

                    <fieldset>
                      <legend>2. Skriv kortet</legend>
                      <ToKol>
                        <Felt>
                          <span>Til <span className="hjelp">(valgfritt)</span></span>
                          <input value={til} onChange={(e) => setTil(e.target.value.slice(0, 60))} placeholder="F.eks. Pappa" autoComplete="off" />
                        </Felt>
                        <Felt>
                          <span>Fra</span>
                          <input value={fra} onChange={(e) => setFra(e.target.value.slice(0, 60))} placeholder="F.eks. Kari og ungene" autoComplete="name" required />
                        </Felt>
                      </ToKol>
                      <Felt>
                        <span>Hilsen <span className="hjelp">(valgfritt · {300 - hilsen.length} tegn igjen)</span></span>
                        <textarea value={hilsen} onChange={(e) => setHilsen(e.target.value.slice(0, 300))} placeholder="Skriv noe personlig – eller velg et forslag under." rows={3} />
                      </Felt>
                      <Forslag>
                        {hilsenForslag.map((h) => (
                          <button key={h} type="button" onClick={() => setHilsen(h)}>{h}</button>
                        ))}
                      </Forslag>
                    </fieldset>
                  </Skjema>
                </Flate>

                <Side>
                  <Klistre>
                    <ForhandsTittel><Icon name="faEye" /> Slik ser kortet ut</ForhandsTittel>
                    <GavekortKortVisning belop={gyldigBelop ? valgt : null} til={til.trim()} fra={fra.trim() || 'deg'} hilsen={hilsen.trim()} />
                    <Kasse>
                      {feil && <Melding $type="feil" role="alert"><Icon name="faTriangleExclamation" /> {feil}</Melding>}
                      <Hovedknapp type="button" onClick={betal} disabled={sender}>
                        {sender ? <><Icon name="faSpinner" spin /> Sender deg til betaling …</> : <><Icon name="faLock" /> Betal {gyldigBelop ? kr(valgt) : ''} med kort</>}
                      </Hovedknapp>
                      <Trygt>
                        <span><Icon name="faCheck" /> Kort, Apple Pay eller Google Pay via Stripe</span>
                        <span><Icon name="faCheck" /> Klart på skjermen med én gang, kopi på e-post</span>
                        <span><Icon name="faCheck" /> {isAuthenticated ? 'Lagres også under Min profil' : 'Ingen konto nødvendig – logget inn lagres det under Min profil'}</span>
                        <span><Icon name="faCheck" /> Gyldig i 3 år · ubrukt kort kan angres i 14 dager</span>
                      </Trygt>
                    </Kasse>
                  </Klistre>
                </Side>
              </Oppsett>

              <Innlos>
                <Icon name="faGift" />
                <span>Har du fått et gavekort?</span>
                <Link to="/gavekort/los-inn">Løs det inn her <Icon name="faArrowRight" /></Link>
              </Innlos>
            </Wrap>
          </Seksjon>

          <Seksjon $flate="surface">
            <Wrap>
              <Eyebrow>Slik fungerer det</Eyebrow>
              <Tittel>Gaven som blir til noe.</Tittel>
              <Stegliste>
                {STEG.map((s, i) => (
                  <Reveal key={s.tittel} forsinkelse={i * 80}>
                    <li>
                      <i><Icon name={s.ikon} /></i>
                      <b>{s.tittel}</b>
                      <p>{s.tekst}</p>
                    </li>
                  </Reveal>
                ))}
              </Stegliste>
            </Wrap>
          </Seksjon>

          {utvalg.length > 0 && (
            <Seksjon>
              <Wrap>
                <Hode>
                  <div>
                    <Eyebrow>Dette kan de velge mellom</Eyebrow>
                    <Tittel>Fra plantekasse til garasje.</Tittel>
                  </div>
                  <Link to="/produkter#ferdige-design">Se alle byggeplanene <Icon name="faArrowRight" /></Link>
                </Hode>
                <Planer>
                  {utvalg.map((f, i) => (
                    <Reveal key={f.id} forsinkelse={i * 70}>
                      <FerdigDesignKort f={f} />
                    </Reveal>
                  ))}
                </Planer>
                <Fotnote>
                  … eller et prosjekt de tegner selv i <Link to="/designverktoy">designverktøyet</Link>, med akkurat de målene som passer.
                </Fotnote>
              </Wrap>
            </Seksjon>
          )}

          <Seksjon $flate={utvalg.length > 0 ? 'surface' : 'paper'}>
            <Wrap>
              <SporsmalGrid>
                <div>
                  <Eyebrow>Spørsmål og svar</Eyebrow>
                  <Tittel>Godt å vite.</Tittel>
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

const Oppsett = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(1.5rem, 4vw, 3.5rem);
  align-items: start;

  /* På mobil: skjemaet først, så kortet slik det blir – og betalingen sist. */
  @media (max-width: 960px) { grid-template-columns: 1fr; }
`

const Skjema = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.75rem;

  fieldset {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    margin-bottom: 1rem;
    padding: 0;
    font-size: 1.05rem;
    font-weight: 650;
    letter-spacing: -0.01em;
  }
`

const Belopvalg = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
  @media (max-width: 480px) { grid-template-columns: 1fr; }
`

const BelopKnapp = styled.button<{ $aktiv: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.3rem;
  padding: 0.9rem 1rem;
  border-radius: 16px;
  border: 1.5px solid ${({ theme, $aktiv }) => ($aktiv ? theme.colors.accent : theme.colors.border)};
  background: ${({ theme, $aktiv }) => ($aktiv ? theme.colors.accentSoft : theme.colors.paper)};
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s, transform 0.15s;
  b { font-size: 1.2rem; font-weight: 650; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  small { font-size: 0.78rem; line-height: 1.35; color: ${({ theme, $aktiv }) => ($aktiv ? theme.colors.accentInk : theme.colors.inkSubtle)}; }
  &:hover { border-color: ${({ theme }) => theme.colors.accent}; }
  &:active { transform: scale(0.98); }
  &:focus-visible { outline: 3px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

const EgetBelop = styled.label<{ $aktiv: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.35rem 1rem;
  border-radius: 16px;
  border: 1.5px solid ${({ theme, $aktiv }) => ($aktiv ? theme.colors.accent : theme.colors.border)};
  background: ${({ theme, $aktiv }) => ($aktiv ? theme.colors.accentSoft : theme.colors.paper)};
  font-size: 0.95rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  transition: border-color 0.2s, background 0.2s;
  &:focus-within { border-color: ${({ theme }) => theme.colors.accent}; }

  input {
    flex: 1;
    min-width: 0;
    padding: 0.55rem 0;
    border: 0;
    background: transparent;
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;
    font-size: 1.1rem;
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums;
    -moz-appearance: textfield;
    &::-webkit-outer-spin-button, &::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    &:focus { outline: none; }
  }
`

const Hint = styled.p<{ $feil?: boolean }>`
  margin: -0.4rem 0 0;
  font-size: 0.84rem;
  color: ${({ theme, $feil }) => ($feil ? theme.colors.error : theme.colors.inkSubtle)};
`

const ToKol = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
  @media (max-width: 480px) { grid-template-columns: 1fr; }
`

const Forslag = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: -0.25rem;

  button {
    padding: 0.45rem 0.8rem;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 999px;
    background: transparent;
    color: ${({ theme }) => theme.colors.inkMuted};
    font: inherit;
    font-size: 0.8rem;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.2s, color 0.2s;
    &:hover { border-color: ${({ theme }) => theme.colors.accent}; color: ${({ theme }) => theme.colors.ink}; }
  }
`

const Side = styled.div`
  height: 100%;
`

const Klistre = styled.div`
  position: sticky;
  top: 6rem;
  @media (max-width: 960px) { position: static; }
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
`

const ForhandsTittel = styled.p`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.85rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.inkSubtle};
`

const Kasse = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  max-width: 560px;
`

const Trygt = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.84rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  span { display: flex; align-items: center; gap: 0.5rem; }
  svg { color: ${({ theme }) => theme.colors.success}; font-size: 0.8em; }
`

const LenkeKnapp = styled.button`
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
`

const Innlos = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin: clamp(2.5rem, 5vw, 3.5rem) 0 0;
  font-size: 0.95rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  > svg { color: ${({ theme }) => theme.colors.accent}; }
  a {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accent};
    text-decoration: none;
    svg { font-size: 0.8em; transition: transform 0.2s; }
    &:hover svg { transform: translateX(3px); }
  }
`

const Stegliste = styled.ol`
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.25rem;
  margin: clamp(2rem, 4vw, 3rem) 0 0;
  padding: 0;
  @media (max-width: 860px) { grid-template-columns: 1fr; }

  li {
    height: 100%;
    padding: 1.6rem;
    border-radius: 22px;
    background: ${({ theme }) => theme.colors.paper};
  }
  i {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin-bottom: 1.1rem;
    border-radius: 14px;
    background: ${({ theme }) => theme.colors.accentSoft};
    color: ${({ theme }) => theme.colors.accent};
  }
  b { display: block; font-size: 1.1rem; font-weight: 650; letter-spacing: -0.01em; }
  p { margin: 0.45rem 0 0; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Hode = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: clamp(2rem, 4vw, 3rem);
  > a {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    flex: none;
    font-weight: 500;
    color: ${({ theme }) => theme.colors.ink};
    text-decoration: none;
    svg { font-size: 0.8em; transition: transform 0.2s; }
    &:hover svg { transform: translateX(4px); }
  }
  @media (max-width: 760px) { flex-direction: column; align-items: flex-start; }
`

const Planer = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.25rem;
  @media (max-width: 960px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  @media (max-width: 600px) { grid-template-columns: 1fr; }
`

const Fotnote = styled.p`
  margin: 1.75rem 0 0;
  color: ${({ theme }) => theme.colors.inkMuted};
  a { color: ${({ theme }) => theme.colors.accent}; }
`
