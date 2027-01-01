import { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { startDelKjop } from '../../../services/delService'
import { trackEvent } from '../../../utils/analytics'
import { DELER_LANSERT, spesifikasjon, typeNavn, varenummer, type AdapterConfig, type Pris } from '../../../deler/slangeadapter'
import { Box, Card, CardHead, Close, Feil, Hint, Overlay, Primary, Row, Rows } from '../Designer/modalStil'

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

/** Siste sjekk før kortbetaling. Navn og adresse fylles ut hos Stripe, uten konto hos oss. */
export default function DelKjopModal({ config, pris, onClose }: { config: AdapterConfig; pris: Pris; onClose: () => void }) {
  const [maalt, settMaalt] = useState(false)
  const [sender, settSender] = useState(false)
  const [feil, settFeil] = useState('')
  const boks = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const paaTast = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', paaTast)
    boks.current?.focus()
    return () => document.removeEventListener('keydown', paaTast)
  }, [onClose])

  const betal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sender) return
    settSender(true)
    settFeil('')
    try {
      const { redirectUrl } = await startDelKjop(config)
      trackEvent('del_kjop_start', 'deler', varenummer(config))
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
        <p className="ingress">Vi lager adapteren akkurat slik det står her.</p>
        <Card>
          <CardHead><span>Slangeadapter</span><b>{typeNavn(config)}</b></CardHead>
          <Spek>{spesifikasjon(config)}</Spek>
          <Rows>
            <Row><em>Varer</em><span>{kr(pris.varer)}</span></Row>
            <Row><em>Frakt med Posten</em><span>{kr(pris.frakt)}</span></Row>
            <Row><em>Totalt</em><span>{kr(pris.total)}</span></Row>
          </Rows>
        </Card>
        <form onSubmit={betal}>
          <Kryss>
            <input type="checkbox" required checked={maalt} onChange={(e) => settMaalt(e.target.checked)} />
            <span>Jeg har målt delene selv. Adapteren lages etter mine mål, så jeg kan ikke angre kjøpet.</span>
          </Kryss>
          {feil && <Feil role="alert"><Icon name="faTriangleExclamation" /> {feil}</Feil>}
          <Primary type="submit" disabled={sender || !DELER_LANSERT}>
            {sender ? <><Icon name="faSpinner" spin /> Åpner betaling …</> : DELER_LANSERT ? <>Betal {kr(pris.total)}</> : 'Ikke i salg ennå'}
          </Primary>
          <Hint>Kort, Apple Pay eller Google Pay. Vi sender bare i Norge. Se <a href="/salgsbetingelser" target="_blank" rel="noopener noreferrer">salgsbetingelsene</a>.</Hint>
        </form>
      </Box>
    </Overlay>
  )
}

const Spek = styled.div`
  white-space: pre-line;
  font-size: 0.8rem;
  line-height: 1.6;
  color: #3a3f47;
  margin-bottom: 0.7rem;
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
