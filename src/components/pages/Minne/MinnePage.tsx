import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import { Eyebrow, Handlingsknapp, Hode, Ingress, Knapp, PilLenke, Reveal, Seksjon, SideHode, Tittel, Wrap } from '../../editorial'
import { fraPris, produkt } from '../../../data/gravering'
import { MINNE_LANSERT, MINNE_LEVERING } from '../../../data/minne'
import { useSEO } from '../../../hooks/useSEO'
import MinneKonfigurator from './MinneKonfigurator'
import MinneDeling from './MinneDeling'
import { hentGavekort, rensKode, type Gavekort } from '../../../services/gavekortService'

/**
 * /produkter/minne-kjaeledyr – kiste og minneskilt for kjæledyr.
 *
 * IKKE LANSERT ENNÅ: styres av `MINNE_LANSERT` i src/data/minne.ts. Så lenge
 * den er false, er siden `noindex` og utenfor søket. Sitemap og lenker fra
 * /produkter og /gravering legges inn for hånd ved lansering.
 *
 * Tonen er bevisst rolig. De som lander her har nettopp mistet et dyr, eller
 * vet at det snart skjer. Ingen kampanjer, ingen utropstegn – bare det de
 * trenger å vite, og en enkel vei til å bestille.
 */

const KISTE_FRA = fraPris(produkt('kiste'))
const SKILT_FRA = fraPris(produkt('minneskilt'))

function tilKonfigurator() {
  document.getElementById('lag')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const LOFTER = [
  { ikon: 'faClock', tittel: 'Raskt fram når det haster', tekst: MINNE_LEVERING.kort + ' etter godkjent korrektur. Kister går foran alt annet i verkstedet.' },
  { ikon: 'faTree', tittel: 'Tilbake til jorda', tekst: 'Kista er i ubehandlet furu, uten olje, lakk eller beis, og brytes ned naturlig.' },
  { ikon: 'faPenNib', tittel: 'Du ser den før vi lager den', tekst: 'Navn, årstall og motiv tegnes opp mens du skriver. Vi sender korrektur før laseren starter.' },
]

const I_HAGEN = [
  {
    tittel: 'Dybde',
    tekst: 'Grav så dypt at det blir minst en halv meter jord over kista. Da får dyret ligge i fred for rev og andre dyr.',
  },
  {
    tittel: 'Plassering',
    tekst: 'Velg et sted på egen eiendom, godt unna brønner, bekker og drikkevann. Leier du, eller bor i borettslag eller sameie, må du spørre eieren eller styret først.',
  },
  {
    tittel: 'I kista',
    tekst: 'Legg gjerne dyret på et teppe eller et håndkle det kjente, med favorittleken ved siden av. Velg ting i naturmaterialer som brytes ned.',
  },
  {
    tittel: 'Merk stedet',
    tekst: 'Et minneskilt i eik ved graven gjør det lett å finne tilbake, og tåler å stå ute år etter år.',
  },
]

const FAQ = [
  {
    sporsmal: 'Er det lov å begrave kjæledyr i hagen?',
    svar: 'Ja. Etter animaliebiproduktforskriften § 19 kan døde kjæledyr graves ned på egen eiendom, eller på et godkjent område som en dyregravplass, så lenge det er gjort det som trengs for å unngå smitte. Graven må heller ikke forurense eller være til ulempe for andre. Du trenger ikke melde fra til noen. Døde dyret av en smittsom sykdom, spør veterinæren først.',
  },
  {
    sporsmal: 'Hvor dypt bør jeg begrave et kjæledyr?',
    svar: 'Regelverket sier ikke noe tall, men graven skal være så dyp at rev og andre dyr ikke graver den opp. En god tommelfingerregel er minst en halv meter jord over kista. Hold god avstand til brønner, bekker og drikkevann, og spør kommunen hvis du bor i et område der drikkevannet er særskilt vernet.',
  },
  {
    sporsmal: 'Hva om jeg ikke eier tomta?',
    svar: 'Regelen gjelder egen eiendom. Leier du, eller bor i borettslag eller sameie, må du ha lov av eieren eller styret. Et alternativ er en dyregravplass eller kremering hos veterinæren, og et minneskilt hjemme.',
  },
  {
    sporsmal: 'Hva gjør jeg når bakken er frossen?',
    svar: 'Mange oppbevarer dyret kjølig, pakket inn i fryseren, til telen går ut av bakken om våren. Andre velger kremering hos veterinæren og setter opp et minneskilt i stedet. Kista kan bestilles nå og stå klar til våren.',
  },
  {
    sporsmal: 'Hvilken størrelse trenger jeg?',
    svar: 'Velg dyret i steg to, så foreslår vi størrelsen som passer et voksent dyr av den typen. Innvendige mål står på hver størrelse. Er du i tvil, mål dyret liggende fra snute til halerot og legg til noen centimeter. Trenger du andre mål, skriv dem i meldingen når du sender inn.',
  },
  {
    sporsmal: 'Hvor raskt får jeg kista?',
    svar: MINNE_LEVERING.lang,
  },
  {
    sporsmal: 'Kan minneskiltet stå ute?',
    svar: 'Ja, velg eik. Den er behandlet med utendørsolje og tåler vær og vind, men gråner med årene slik tre gjør ute. Bøk er til å henge inne, på veggen eller i en hylle.',
  },
  {
    sporsmal: 'Når betaler jeg?',
    svar: 'Du betaler ingenting når du sender inn. Du får korrektur og pris på e-post først, og faktura kommer når varen er sendt. Prisen er endelig – vi beregner ikke merverdiavgift.',
  },
]

export default function MinnePage() {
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
    title: 'Kiste og minneskilt til kjæledyr – med navn | Minio',
    description: `Håndlaget kiste i ubehandlet furu til katt, hund, kanin og smådyr, med navnet gravert i lokket. Minneskilt i tre til veggen eller graven. Fra ${KISTE_FRA} kr.`,
    keywords: 'kiste til katt, kiste til hund, kiste kjæledyr, begrave katt i hagen, minneskilt kjæledyr, minneplate hund, gravert minneskilt, kiste marsvin, kiste kanin',
    // Ikke lansert ennå – se `MINNE_LANSERT` i src/data/minne.ts.
    noindex: !MINNE_LANSERT,
  })

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <SideHode
            eyebrow="Minne · kjæledyr"
            tittel="En siste hilsen til en god venn."
            ingress={
              <>
                En håndlaget kiste i tre med navnet gravert i lokket, til å begrave i hagen. Eller et
                minneskilt til veggen, hylla eller graven. Hver enkelt lages for hånd i verkstedet, én om
                gangen. Kister fra {KISTE_FRA} kr, minneskilt fra {SKILT_FRA} kr.
              </>
            }
            handlinger={
              <>
                <Handlingsknapp type="button" $variant="hvit" onClick={tilKonfigurator}>
                  Lag minnet
                </Handlingsknapp>
                <Knapp to="/kontakt?subject=Kiste%20til%20kj%C3%A6ledyr" $variant="glass">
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
              <MinneKonfigurator gaveSignal={gaveSignal} gavekort={gavekort} />
            </Wrap>
          </Konfigseksjon>

          <Seksjon $flate="surface">
            <Wrap>
              <Reveal>
                <Hode>
                  <div>
                    <Eyebrow>I hagen</Eyebrow>
                    <Tittel>Det du bør vite før du graver.</Tittel>
                  </div>
                  <div>
                    <Ingress>
                      Kjæledyr kan begraves på egen eiendom uten å melde fra til noen, så lenge graven ikke
                      sprer smitte eller forurenser. Det viktigste er dybden og at den ligger trygt unna vann.
                    </Ingress>
                  </div>
                </Hode>
              </Reveal>
              <Hagerad>
                {I_HAGEN.map((h, i) => (
                  <Reveal key={h.tittel} forsinkelse={i * 70}>
                    <Hagekort>
                      <span>{String(i + 1).padStart(2, '0')}</span>
                      <h3>{h.tittel}</h3>
                      <p>{h.tekst}</p>
                    </Hagekort>
                  </Reveal>
                ))}
              </Hagerad>
              <Vinter>
                <Icon name="faSnowflake" />
                <p>
                  <strong>Frossen bakke?</strong> Fra desember til april er jorda ofte for hard til å grave. Kista
                  kan bestilles nå og stå klar til våren, og et minneskilt kan henge inne i mellomtiden.
                </p>
              </Vinter>
            </Wrap>
          </Seksjon>

          <Seksjon>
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
                      <PilLenke til="/kontakt?subject=Kiste%20til%20kj%C3%A6ledyr">skriv til oss</PilLenke>. Vi
                      svarer samme dag.
                    </Ingress>
                  </div>
                </Hode>
              </Reveal>
              <Sporsmal>
                {FAQ.map((f) => (
                  <Sporsmalskort key={f.sporsmal}>
                    <summary>{f.sporsmal}</summary>
                    <p>{f.svar}</p>
                  </Sporsmalskort>
                ))}
              </Sporsmal>
            </Wrap>
          </Seksjon>

          <Seksjon $flate="surface">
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
                    <Eyebrow $lys>Trenger du andre mål?</Eyebrow>
                    <Tittel>Vi lager kista etter dyret ditt.</Tittel>
                    <Ingress $lys>
                      Større hunder, eller et dyr som ikke passer i størrelsene over: send oss mål og vekt, så
                      lager vi kista på mål.
                    </Ingress>
                  </div>
                  <Knapp to="/kontakt?subject=Kiste%20p%C3%A5%20m%C3%A5l" $variant="hvit">
                    Send oss målene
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

const Hagerad = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1.25rem;

  @media (max-width: 960px) {
    grid-template-columns: repeat(2, 1fr);
  }

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`

const Hagekort = styled.div`
  height: 100%;
  padding: 1.5rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.paper};

  span {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSizes.xs};
    color: ${({ theme }) => theme.colors.accent};
  }

  h3 {
    margin: 0.5rem 0 0.4rem;
    font-size: 1.15rem;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    line-height: 1.65;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Vinter = styled.div`
  display: flex;
  gap: 0.9rem;
  align-items: flex-start;
  max-width: 68ch;
  margin-top: 2rem;
  padding: 1.25rem 1.5rem;
  border-radius: 18px;
  background: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.accentInk};

  svg {
    flex: none;
    margin-top: 0.2rem;
  }

  p {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    line-height: 1.65;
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
