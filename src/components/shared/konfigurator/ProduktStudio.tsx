import type { ReactNode } from 'react'
import styled from 'styled-components'
import Icon from '../Icon'

/**
 * Felles oppsett for produktsidene med konfigurator.
 *
 * Før lå modell, valg og pris i en sticky sidekolonne ved siden av artikkelen.
 * Kolonnen var høyere enn vinduet, så pris og knapp kom ikke fram før hele
 * artikkelen var scrollet forbi. Nå får konfiguratoren sin egen del øverst:
 * modellen står i ro, valgene scroller med siden (aldri en egen rullefelt), og
 * BestillLinje ligger fast nederst. Artikkelen kommer under, i full bredde.
 */

/** Under denne bredden legges modellen over valgene. */
export const STUDIO_SMAL = '900px'

interface Props {
  tittel: string
  /** 3D-visningen. */
  visning: ReactNode
  /** Valg, pris og knapp. */
  children: ReactNode
  /** Tekst på snarveien ned til artikkelen (id="om-produktet"). */
  lesMer?: string
}

export default function ProduktStudio({ tittel, visning, children, lesMer = 'Mål, tips og spørsmål' }: Props) {
  return (
    <Seksjon aria-label={tittel}>
      <Rutenett>
        <Visning>{visning}</Visning>
        <Panel>
          <Topp>
            <h2>{tittel}</h2>
            <a href="#om-produktet">{lesMer} <Icon name="faArrowDown" /></a>
          </Topp>
          {children}
        </Panel>
      </Rutenett>
    </Seksjon>
  )
}

/** Lesebredde for teksten under konfiguratoren. */
export const ProduktTekst = styled.div.attrs({ id: 'om-produktet' })`
  max-width: 760px;
  margin: 0 auto;
`

const Seksjon = styled.section`
  position: relative;
  z-index: 10;
  padding: 1.5rem 2rem 3.5rem;
  background: ${({ theme }) => theme.colors.paper};
  /* clip, ikke hidden: hidden lager en egen rullebeholder og slår av sticky. */
  overflow: clip;

  @media (max-width: ${STUDIO_SMAL}) {
    padding: 0 1rem 2.5rem;
  }
`

const Rutenett = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(340px, 420px);
  gap: 2.5rem;
  align-items: start;

  @media (max-width: ${STUDIO_SMAL}) {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
  }
`

const Visning = styled.div`
  position: sticky;
  top: 6.25rem;
  /* Over panelet: fullskjerm åpnes herfra og skal dekke bestillingslinja. */
  z-index: 6;
  height: clamp(280px, calc(100vh - 7.5rem), 560px);
  border-radius: 20px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: radial-gradient(120% 90% at 50% 30%, #ffffff 0%, #f3efe9 100%);

  /* 3D-visningene er 4:3 ellers – her fyller de rammen. */
  --visning-hoyde: 100%;
  --visning-forhold: auto;
  --visning-marg: 0;

  @media (max-width: ${STUDIO_SMAL}) {
    top: 4.5rem;
    height: clamp(200px, 36svh, 340px);
    margin: 0 -1rem;
    border-radius: 0;
    border-width: 0 0 1px;
    box-shadow: 0 10px 18px -16px rgba(60, 42, 28, 0.45);

    /* Skjuler valgene som ellers ville dukket opp mellom modellen og menyen. */
    &::before {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 100%;
      height: 4.5rem;
      background: #fff;
    }
  }
`

const Panel = styled.div`
  min-width: 0;
`

const Topp = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  margin: 0 0 1.25rem;

  h2 {
    margin: 0;
    font-size: 1.45rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
    color: ${({ theme }) => theme.colors.textDark};
  }

  a {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.35rem 0;
    font-size: 0.85rem;
    font-weight: 500;
    color: ${({ theme }) => theme.colors.accent};
    text-decoration: none;

    &:hover { text-decoration: underline; }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; border-radius: 4px; }
    svg { font-size: 0.7rem; }
  }
`
