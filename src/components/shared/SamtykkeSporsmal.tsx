import { useEffect, useState } from 'react'
import styled from 'styled-components'
import { Link, useLocation } from 'react-router-dom'
import { APNE_SAMTYKKE, prerendres, settStatistikkSvar, statistikkSvar } from '../../utils/samtykke'

/**
 * Spør om lov til besøksstatistikk (Google Analytics). Ingenting lastes fra
 * Google før svaret er ja (public/analyse.js). «Ja» og «Nei» er like lette å
 * velge, og svaret kan endres fra «Informasjonskapsler» i bunnen av siden.
 */
export default function SamtykkeSporsmal() {
  const { pathname } = useLocation()
  const [apen, settApen] = useState(() => !prerendres() && statistikkSvar() === null)
  // Bedt om selv (bunnlenken): vises uansett hvilken side man står på.
  const [bedtOm, settBedtOm] = useState(false)

  useEffect(() => {
    const apne = () => { settBedtOm(true); settApen(true) }
    window.addEventListener(APNE_SAMTYKKE, apne)
    return () => window.removeEventListener(APNE_SAMTYKKE, apne)
  }, [])

  // Ikke oppå selve designverktøyet eller i admin.
  const stille = /^\/(admin|designverktoy\/.+|design\/.+|deler\/.+)/.test(pathname)
  if (!apen || (stille && !bedtOm)) return null

  const svar = (s: 'ja' | 'nei') => {
    settStatistikkSvar(s)
    settApen(false)
    settBedtOm(false)
  }

  return (
    <Kort role="region" aria-label="Informasjonskapsler">
      <strong>Kan vi telle besøket ditt?</strong>
      <p>
        Vi bruker Google Analytics for å se hvilke sider som er nyttige. Det setter informasjonskapsler, og skjer
        bare hvis du sier ja. <Link to="/personvern#informasjonskapsler">Les mer</Link>
      </p>
      <Knapper>
        <button type="button" onClick={() => svar('nei')}>Nei takk</button>
        <button type="button" onClick={() => svar('ja')}>Ja, det er greit</button>
      </Knapper>
    </Kort>
  )
}

const Kort = styled.div`
  position: fixed;
  /* Til høyre, over «Ta kontakt»: til venstre dekket den hovedknappen på forsiden. */
  right: 1rem;
  bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
  z-index: 950;
  width: min(360px, calc(100vw - 2rem));

  /* Produktsidene har pris og knapp fast nede til høyre (BestillLinje). */
  [data-bestill-linje] & {
    bottom: calc(6.5rem + env(safe-area-inset-bottom, 0px));
    @media (min-width: 901px) { right: auto; left: 1rem; bottom: 1rem; }
  }
  padding: 1rem 1.1rem;
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.ink};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 14px;
  box-shadow: 0 10px 30px -12px rgba(28, 26, 24, 0.35);

  strong { display: block; font-size: 0.98rem; }
  p {
    margin: 0.35rem 0 0.85rem;
    font-size: 0.85rem;
    line-height: 1.45;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  a { color: inherit; }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    left: 0.75rem;
    right: 0.75rem;
    width: auto;
    bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px));
  }
`

/* Knappene er bevisst like: et samtykke der «ja» er framhevet, er ikke fritt. */
const Knapper = styled.div`
  display: flex;
  gap: 0.5rem;

  button {
    flex: 1;
    min-height: 44px;
    border: 1px solid ${({ theme }) => theme.colors.borderStrong};
    border-radius: 999px;
    background: ${({ theme }) => theme.colors.sunken};
    color: ${({ theme }) => theme.colors.ink};
    font-family: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;

    &:hover { background: ${({ theme }) => theme.colors.border}; }
  }
`
