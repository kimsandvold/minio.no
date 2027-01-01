import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { COLLAGE } from '../../deler/adapterCollage'
import { adapterLenke, DELER_LANSERT, PRISLISTE, prisFor, SLANGEADAPTER_STI, tilFlat } from '../../deler/slangeadapter'
import { Eyebrow, Hode, Ingress, Knapp, Reveal, Seksjon, Tittel, Wrap } from '../editorial'

/** Bildene med mørk eller mettet bakgrunn får lys tekst. */
const LYS_TEKST = ['bend-45', 'bend-30']

/** Slangeadapteren på forsiden: en collage der hver rute åpner den adapteren i designeren. Tom til den er lansert. */
export default function AdapterSection() {
  if (!DELER_LANSERT) return null
  return (
    <Seksjon id="slangeadapter">
      <Wrap>
        <Reveal>
          <Hode>
            <div>
              <Eyebrow>Til verkstedet</Eyebrow>
              <Tittel>Få støvsugeren til å passe på sagen.</Tittel>
            </div>
            <div>
              <Ingress>
                Lag en slangeadapter etter dine mål og se den i 3D. Den kobler sammen Bosch, Makita, DeWalt,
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
        </Reveal>
      </Wrap>
    </Seksjon>
  )
}

const Handling = styled.div`
  margin-top: 1.75rem;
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
