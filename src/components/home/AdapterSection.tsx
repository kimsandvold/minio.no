import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { DELER_LANSERT, PRISLISTE, SLANGEADAPTER_STI } from '../../deler/slangeadapter'
import { Eyebrow, Ingress, Knapp, Reveal, Seksjon, Tittel, Wrap } from '../editorial'

/** Slangeadapteren på forsiden. Tom til den er lansert. */
export default function AdapterSection() {
  if (!DELER_LANSERT) return null
  return (
    <Seksjon id="slangeadapter">
      <Wrap>
        <Grid>
          <Reveal>
            <Eyebrow>Til verkstedet</Eyebrow>
            <Tittel>Få støvsugeren til å passe på sagen.</Tittel>
            <Ingress>
              Lag en slangeadapter etter dine mål og se den i 3D. Den kobler sammen Bosch, Makita, DeWalt,
              Festool, Kärcher og andre merker. Fra {PRISLISTE[0].priser[0]} kr pluss frakt, sendt i hele Norge.
            </Ingress>
            <Handling>
              <Knapp to={SLANGEADAPTER_STI} $variant="mork">Lag din adapter</Knapp>
            </Handling>
          </Reveal>
          <Reveal forsinkelse={120}>
            <Bilde to={SLANGEADAPTER_STI} aria-label="Lag din slangeadapter">
              <img src="/images/products/slangeadapter.webp" alt="Grå fordeler med tre utløp, to av dem med oransje blindlokk" loading="lazy" width={663} height={613} />
            </Bilde>
          </Reveal>
        </Grid>
      </Wrap>
    </Seksjon>
  )
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: clamp(2rem, 5vw, 4.5rem);
  align-items: center;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`

const Handling = styled.div`
  margin-top: 1.75rem;
`

const Bilde = styled(Link)`
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 24px;
  background: #fff;
  box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.border};

  img {
    width: min(100%, 440px);
    height: auto;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.focus};
    outline-offset: 3px;
  }
`
