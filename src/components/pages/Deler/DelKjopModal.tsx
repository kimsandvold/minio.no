import { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { useAuthContext } from '../../../context/AuthContext'
import { startDelKjop } from '../../../services/delService'
import { trackEvent } from '../../../utils/analytics'
import { antallDeler, bestillingsfeil, prisForAlle } from '../../../deler/bestilling'
import { DELER_LANSERT, MAKS_ANTALL, prisFor, spesifikasjon, typeNavn, varenummer, type AdapterConfig } from '../../../deler/slangeadapter'
import { Box, Close, Feil, Hint, Overlay, Primary, Row, Rows } from '../Designer/modalStil'
import BambuKnapp from './BambuKnapp'

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

/** Det kunden må kontrollere. Typen og antallet står allerede i raden. */
const maalene = (c: AdapterConfig) => spesifikasjon(c).split('\n').filter((l) => !/^(Varenr\.|Type|Antall|Materiale):/.test(l)).join('\n')

interface Props {
  deler: AdapterConfig[]
  onEndre: (deler: AdapterConfig[]) => void
  /** Åpner adapteren i designeren. */
  onRediger: (i: number) => void
  /** Adapteren i designeren er ikke med i bestillingen. */
  onTaMed?: () => void
  onFlere: () => void
  onClose: () => void
}

/** Bestillingen og siste sjekk før kortbetaling. Navn og adresse fylles ut hos Stripe, uten konto hos oss. */
export default function DelKjopModal({ deler, onEndre, onRediger, onTaMed, onFlere, onClose }: Props) {
  const { isAdmin } = useAuthContext()
  const [maalt, settMaalt] = useState(false)
  const [sender, settSender] = useState(false)
  const [feil, settFeil] = useState('')
  const boks = useRef<HTMLDivElement>(null)
  const pris = prisForAlle(deler)
  const stopp = bestillingsfeil(deler)
  const flere = antallDeler(deler) > 1

  useEffect(() => {
    const paaTast = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', paaTast)
    return () => document.removeEventListener('keydown', paaTast)
  }, [onClose])
  useEffect(() => boks.current?.focus(), [])

  const settAntall = (i: number, antall: number) => onEndre(deler.map((c, n) => (n === i ? { ...c, antall } : c)))

  const betal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sender || stopp) return
    settSender(true)
    settFeil('')
    try {
      const { redirectUrl } = await startDelKjop(deler)
      trackEvent('del_kjop_start', 'deler', deler.map(varenummer).join(' '))
      window.location.href = redirectUrl
    } catch (err) {
      settFeil(err instanceof Error ? err.message : 'Noe gikk galt. Prøv igjen.')
      settSender(false)
    }
  }

  return (
    <Overlay onClick={onClose}>
      <Box ref={boks} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="del-tittel" style={{ outline: 'none' }} onClick={(e) => e.stopPropagation()}>
        <Close type="button" onClick={onClose} aria-label="Lukk"><Icon name="faXmark" /></Close>
        <h3 id="del-tittel">Stemmer målene?</h3>
        <p className="ingress">Vi lager {flere ? 'delene' : 'adapteren'} akkurat slik det står her.</p>
        <Liste>
          {deler.map((c, i) => (
            <li key={`${varenummer(c)}-${i}`}>
              <div><b>{typeNavn(c)}</b><b>{kr(prisFor(c).varer)}</b></div>
              <small>{varenummer(c)}</small>
              <p>{maalene(c)}</p>
              <div>
                <Antall role="group" aria-label={`Antall av ${typeNavn(c)}`}>
                  <button type="button" aria-label="Færre" disabled={c.antall <= 1} onClick={() => settAntall(i, c.antall - 1)}><Icon name="faMinus" /></button>
                  <output aria-live="polite">{c.antall}</output>
                  <button type="button" aria-label="Flere" disabled={c.antall >= MAKS_ANTALL} onClick={() => settAntall(i, c.antall + 1)}><Icon name="faPlus" /></button>
                </Antall>
                <span>
                  <Tekstknapp type="button" onClick={() => onRediger(i)}>Endre mål</Tekstknapp>
                  {deler.length > 1 && <Tekstknapp type="button" onClick={() => onEndre(deler.filter((_, n) => n !== i))}>Fjern</Tekstknapp>}
                </span>
              </div>
            </li>
          ))}
        </Liste>
        {onTaMed
          ? <Mangler>Adapteren du har på skjermen er ikke med. <Tekstknapp type="button" onClick={onTaMed}>Ta den med</Tekstknapp></Mangler>
          : <Flere type="button" onClick={onFlere}><Icon name="faPlus" /> Legg til en annen type <span>Samme frakt så lenge pakken rommer det</span></Flere>}
        <Rows>
          <Row><em>Varer</em><span>{kr(pris.varer)}</span></Row>
          <Row><em>Frakt med Posten, samlet</em><span>{kr(pris.frakt)}</span></Row>
          <Row><em>Totalt</em><span>{kr(pris.total)}</span></Row>
        </Rows>
        {isAdmin && <Verksted><BambuKnapp deler={deler} /></Verksted>}
        <form onSubmit={betal}>
          <Kryss>
            <input type="checkbox" required checked={maalt} onChange={(e) => settMaalt(e.target.checked)} />
            <span>Jeg har målt selv. {flere ? 'Delene' : 'Adapteren'} lages etter mine mål, så jeg kan ikke angre kjøpet.</span>
          </Kryss>
          {(feil || stopp) && <Feil role="alert"><Icon name="faTriangleExclamation" /> {stopp ?? feil}</Feil>}
          <Primary type="submit" disabled={sender || Boolean(stopp) || !DELER_LANSERT}>
            {sender ? <><Icon name="faSpinner" spin /> Åpner betaling …</> : DELER_LANSERT ? <>Betal {kr(pris.total)}</> : 'Ikke i salg ennå'}
          </Primary>
          <Hint>Kort, Apple Pay eller Google Pay. Vi sender bare i Norge. Se <a href="/salgsbetingelser" target="_blank" rel="noopener noreferrer">salgsbetingelsene</a>.</Hint>
        </form>
      </Box>
    </Overlay>
  )
}

const Liste = styled.ul`
  display: grid;
  gap: 0.6rem;
  margin: 0 0 0.6rem;
  padding: 0;
  list-style: none;
  li { padding: 0.9rem 1rem 0.7rem; border-radius: 16px; background: #f5f6f8; }
  li > div { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  b { font-size: 0.98rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  small { font-size: 0.78rem; color: #646b77; overflow-wrap: anywhere; }
  p { margin: 0.45rem 0 0.6rem; font-size: 0.82rem; line-height: 1.55; white-space: pre-line; color: #3a3f47; }
`

const Antall = styled.div`
  display: flex;
  align-items: center;
  button { width: 40px; height: 40px; border: none; border-radius: 12px; background: #fff; color: #1f2329; font-size: 0.72rem; cursor: pointer; }
  button:disabled { opacity: 0.4; cursor: default; }
  output { min-width: 40px; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
`

const Tekstknapp = styled.button`
  min-height: 40px;
  padding: 0 0.5rem;
  border: none;
  background: none;
  color: #a23f17;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  &:hover { text-decoration: underline; }
`

const Flere = styled.button`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.15rem 0.5rem;
  width: 100%;
  min-height: 48px;
  margin-bottom: 1.1rem;
  padding: 0.6rem 1rem;
  border: 1px dashed rgba(20, 24, 32, 0.25);
  border-radius: 16px;
  background: none;
  color: #1f2329;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  span { font-size: 0.78rem; font-weight: 400; color: #646b77; }
  &:hover { border-color: #bf4b1c; }
`

const Mangler = styled.p`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  line-height: 1.4;
  button { flex-shrink: 0; }
  margin: 0 0 1.1rem;
  padding: 0.45rem 1rem;
  border-radius: 12px;
  background: #fbf0d9;
  color: #7a4e05;
  font-size: 0.86rem;
`

const Verksted = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
  padding: 0.9rem 1rem;
  border-radius: 16px;
  background: #f1f2f5;
`

const Kryss = styled.label`
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  margin: 1rem 0;
  font-size: 0.88rem;
  line-height: 1.45;
  color: #3a3f47;
  cursor: pointer;
  input { width: 18px; height: 18px; margin: 0.1rem 0 0; accent-color: #bf4b1c; flex-shrink: 0; }
`
