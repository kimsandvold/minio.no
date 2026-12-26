import { useState } from 'react'
import Icon from '../../shared/Icon'
import { Box, Card, CardHead, Close, Feil, Hint, IconTop, KortInfo, Overlay, Primary, Row, Rows, Samtykke } from './modalStil'

interface Props {
  produktNavn: string
  designNavn: string
  maal: string
  prisKr: number
  onClose: () => void
  /** Sender kunden til Stripe. Returnerer en feilmelding hvis det ikke gikk. Mangler den, er kort av. */
  onKort?: () => Promise<string | void>
}

/** Kjøp av byggeplan med kort, rett fra butikksiden (/ferdige-design/<navn>). */
export default function KortKjopModal({ produktNavn, designNavn, maal, prisKr, onClose, onKort }: Props) {
  // Angreretten bortfaller bare med uttrykkelig samtykke FØR betalingen
  // (angrerettloven § 22 bokstav n).
  const [samtykke, setSamtykke] = useState(false)
  const [sender, setSender] = useState(false)
  const [feil, setFeil] = useState('')
  const pris = `${prisKr.toLocaleString('nb-NO')} kr`

  const betal = async () => {
    if (!onKort || sender) return
    setSender(true)
    setFeil('')
    // Ved suksess sendes kunden videre til Stripe – står vi her, gikk det galt.
    const melding = await onKort()
    setFeil(melding || '')
    setSender(false)
  }

  return (
    <Overlay onClick={onClose}>
      <Box role="dialog" aria-modal="true" aria-labelledby="kortkjop-tittel" onClick={(e) => e.stopPropagation()}>
        <Close onClick={onClose} aria-label="Lukk"><Icon name="faXmark" /></Close>
        <IconTop><Icon name="faFilePdf" /></IconTop>
        <h3 id="kortkjop-tittel">Kjøp byggeplan</h3>
        <p className="ingress">Betal med kort, så er planen klar til nedlasting så snart betalingen er godkjent.</p>

        <Card>
          <CardHead>
            <span>{produktNavn}</span>
            <b>{designNavn}</b>
          </CardHead>
          <Rows>
            {maal && <Row><em>Mål</em><span>{maal}</span></Row>}
            <Row><em>Pris</em><span>{pris}</span></Row>
          </Rows>
        </Card>

        {onKort ? (
          <>
            <Samtykke>
              <input id="samtykke-kortkjop" type="checkbox" checked={samtykke} onChange={(e) => setSamtykke(e.target.checked)} />
              <label htmlFor="samtykke-kortkjop">
                Jeg vil ha byggeplanen med én gang etter betaling, og vet at <strong>angreretten da bortfaller</strong>.
              </label>
            </Samtykke>
            <Primary onClick={() => void betal()} disabled={!samtykke || sender}>
              {sender
                ? <><Icon name="faSpinner" spin /> Sender deg til betaling …</>
                : <><Icon name="faLock" /> Betal med kort – {pris}</>}
            </Primary>
            <KortInfo>Kort, Apple Pay eller Google Pay via Stripe.</KortInfo>
          </>
        ) : (
          <Feil><Icon name="faTriangleExclamation" /> Betaling er ikke tilgjengelig akkurat nå. Prøv igjen litt senere.</Feil>
        )}
        {feil && <Feil role="alert"><Icon name="faTriangleExclamation" /> {feil}</Feil>}
        <Hint>Se <a href="/salgsbetingelser" target="_blank" rel="noopener noreferrer">salgsbetingelsene</a>.</Hint>
      </Box>
    </Overlay>
  )
}
