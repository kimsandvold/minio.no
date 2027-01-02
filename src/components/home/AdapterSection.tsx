import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { COLLAGE } from '../../deler/adapterCollage'
import { adapterLenke, DELER_LANSERT, PRISLISTE, prisFor, SLANGEADAPTER_STI, STANDARD, tilFlat, type AdapterConfig } from '../../deler/slangeadapter'
import { gjeldendeSesong } from '../../data/sesong'
import { Eyebrow, Hode, Ingress, Knapp, Reveal, Seksjon, Tittel, Wrap } from '../editorial'

/** Bildene med mettet bakgrunn får lys tekst. */
const LYS_TEKST = ['bend-30']

/** Typene som ikke er i collagen. */
const FLERE: Array<{ navn: string; config: AdapterConfig }> = [
  { navn: 'Skjøt to slanger', config: { ...STANDARD, type: 'rett', a: { ...STANDARD.a, side: 'inni' }, b: { ...STANDARD.b, d: STANDARD.a.d, side: 'inni' } } },
  { navn: 'Flens til fresebord', config: { ...STANDARD, type: 'flens' } },
  { navn: 'Fordeler med 2–5 utløp', config: { ...STANDARD, type: 'fordeler' } },
]

/** Slangeadapteren på forsiden: en collage der hver rute åpner den adapteren i designeren. Tom til den er lansert. */
export default function AdapterSection() {
  if (!DELER_LANSERT) return null
  return (
    // Hvit om vinteren, der den står mellom to lyse felt; om sommeren er naboene hvite.
    <Seksjon id="slangeadapter" $flate={gjeldendeSesong() === 'vinter' ? 'surface' : 'paper'}>
      <Wrap>
        <Reveal>
          <Hode>
            <div>
              <Eyebrow>Nyhet · 3D-printet etter dine mål</Eyebrow>
              <Tittel>Få støvsugeren til å passe på sagen.</Tittel>
            </div>
            <div>
              <Ingress>
                Skriv inn målene og se slangeadapteren i 3D, så printer vi den. Den kobler sammen Bosch, Makita, DeWalt,
                Festool, Kärcher og andre merker. Fra {PRISLISTE[0].priser[0]} kr pluss frakt, sendt i hele Norge.
              </Ingress>
              <Handling>
                <Knapp to={SLANGEADAPTER_STI} $variant="mork">Lag din adapter</Knapp>
              </Handling>
            </div>
          </Hode>
        </Reveal>

        <Reveal forsinkelse={120}>
          <Collage>
            {COLLAGE.map(({ id, navn, config }, i) => (
              <Rute key={id} to={adapterLenke(tilFlat(config))} $lys={LYS_TEKST.includes(id)}>
                <img src={`/images/adapter/${id}.webp`} alt="" loading="lazy" width={i ? 800 : 1200} height={i ? 800 : 1200} />
                <Tekst>
                  <strong>{navn}</strong>
                  <span>{config.a.d} → {config.b.d} mm</span>
                  <span className="pris">{prisFor(config).perStk} kr</span>
                </Tekst>
              </Rute>
            ))}
          </Collage>
          <Bunn>
            <ul>
              {FLERE.map(({ navn, config }) => (
                <li key={navn}><Link to={adapterLenke(tilFlat(config))}>{navn}</Link></li>
              ))}
            </ul>
            <small>Stemmer den ikke med målene du oppga, lager vi en ny uten kostnad.</small>
          </Bunn>
        </Reveal>
      </Wrap>
    </Seksjon>
  )
}

const Handling = styled.div`
  margin-top: 1.75rem;
`

const Bunn = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 1.5rem;
  margin-top: 1.5rem;

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 1.1rem;
    border-radius: 999px;
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.borderStrong};
    font-size: ${({ theme }) => theme.fontSizes.sm};
    font-weight: 500;
    color: ${({ theme }) => theme.colors.ink};
    text-decoration: none;

    &:hover { box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.ink}; }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
  }

  small {
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

/** Første rute er stor; de fire andre fyller to rader ved siden av. */
const Collage = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;

  > :first-child {
    grid-column: span 2;
    grid-row: span 2;
  }

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;

    > :first-child {
      grid-row: auto;
    }
  }
`

const Rute = styled(Link)<{ $lys: boolean }>`
  position: relative;
  display: block;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 22px;
  color: ${({ theme, $lys }) => ($lys ? '#fff' : theme.colors.ink)};
  text-decoration: none;
  /* Uten eget lag stikker bildet ut av de runde hjørnene mens det vokser i Safari. */
  isolation: isolate;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.7s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  &:hover img,
  &:focus-visible img {
    transform: scale(1.045);
  }

  @media (max-width: 900px) {
    aspect-ratio: auto;
    border-radius: 0;
    color: ${({ theme }) => theme.colors.ink};

    img {
      height: auto;
      aspect-ratio: 1;
      border-radius: 18px;
    }

    &:hover img,
    &:focus-visible img {
      transform: none;
    }
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.focus};
    outline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    img {
      transition: none;
    }

    &:hover img,
    &:focus-visible img {
      transform: none;
    }
  }
`

const Tekst = styled.span`
  position: absolute;
  inset: auto 0 0;
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.1rem 0.75rem;
  padding: 1rem 1.15rem;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.35;
  font-variant-numeric: tabular-nums;

  strong {
    grid-column: 1 / -1;
    font-weight: 600;
  }

  ${Collage} > :first-child & {
    padding: 1.5rem 1.75rem;
    font-size: ${({ theme }) => theme.fontSizes.md};
  }

  /* Smale ruter har ikke plass til teksten oppå bildet. */
  @media (max-width: 900px) {
    &&& {
      position: static;
      padding: 0.6rem 0.25rem 0.5rem;
      font-size: ${({ theme }) => theme.fontSizes.sm};
    }
  }
`
