import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { MINNE_STI } from '../../../data/minneSider'
import { trackEvent } from '../../../utils/analytics'

const STI = MINNE_STI

/**
 * «Kjenner du noen som har mistet et dyr?»
 *
 * Bevisst vinklet som omtanke for en venn, ikke som deling av en butikkside:
 * den som deler skal sende en hilsen, ikke reklame. Teksten er ferdig skrevet,
 * men kan endres før den sendes.
 *
 * På mobil åpner knappen telefonens egen delingsmeny (SMS, Messenger, WhatsApp).
 * Der den ikke finnes – typisk på PC – kopieres teksten med lenken, og e-post
 * står som alternativ. Alt skjer i nettleseren; ingen server er involvert.
 */
export default function MinneDeling({ onGave }: { onGave: () => void }) {
  const [tekst, settTekst] = useState(
    'Tenker på deg. Her kan du lage et minneskilt med navnet, hvis du vil.',
  )
  const [kopiert, settKopiert] = useState(false)

  const url = `${window.location.origin}${STI}`
  const melding = `${tekst.trim()}\n${url}`

  const del = async () => {
    trackEvent('minne_deling', 'minne', 'del')
    if (navigator.share) {
      try {
        await navigator.share({ text: tekst.trim(), url })
        return
      } catch (feil) {
        // Avbrutt av brukeren: ikke fall over til kopiering.
        if ((feil as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(melding)
      settKopiert(true)
      setTimeout(() => settKopiert(false), 2500)
    } catch {
      // Uten utklippstavle (gamle nettlesere, ikke-sikker side) står e-post igjen.
    }
  }

  const gi = () => {
    trackEvent('minne_deling', 'minne', 'gave')
    onGave()
    document.getElementById('lag')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <Boks>
      <div>
        <Ikon>
          <Icon name="faHeart" />
        </Ikon>
        <h2>Kjenner du noen som har mistet et dyr?</h2>
        <p>
          Et minneskilt med navnet er en stille måte å vise at du tenker på dem. Send siden til dem, eller gi
          skiltet i gave. Da sender vi det rett hjem til dem med et kort fra deg.
        </p>
      </div>

      <Handling>
        <label htmlFor="minne-deletekst">Din hilsen</label>
        <textarea id="minne-deletekst" rows={3} maxLength={400} value={tekst} onChange={(e) => settTekst(e.target.value)} />
        <Knapper>
          <Primaer type="button" onClick={del}>
            <Icon name={kopiert ? 'faCheck' : 'faShareNodes'} /> {kopiert ? 'Kopiert – lim inn i en melding' : 'Send siden til dem'}
          </Primaer>
          <Sekundaer type="button" onClick={gi}>
            <Icon name="faGift" /> Gi et minneskilt i gave
          </Sekundaer>
        </Knapper>
        <Epost href={`mailto:?subject=${encodeURIComponent('Tenker på deg')}&body=${encodeURIComponent(melding)}`}>
          eller send på e-post
        </Epost>
      </Handling>
    </Boks>
  )
}

const Boks = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: clamp(1.5rem, 4vw, 3.5rem);
  align-items: center;
  padding: clamp(1.75rem, 4vw, 3rem);
  border-radius: 28px;
  background: ${({ theme }) => theme.colors.accentSoft};

  h2 {
    margin: 1rem 0 0.6rem;
    font-size: clamp(1.6rem, 3vw, 2.2rem);
    line-height: 1.1;
    letter-spacing: -0.035em;
    color: ${({ theme }) => theme.colors.accentInk};
  }

  p {
    margin: 0;
    max-width: 46ch;
    line-height: 1.65;
    color: ${({ theme }) => theme.colors.accentInk};
  }

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
  }
`

const Ikon = styled.span`
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 14px;
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.accent};
`

const Handling = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;

  label {
    font-size: ${({ theme }) => theme.fontSizes.sm};
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accentInk};
  }

  textarea {
    width: 100%;
    padding: 0.85rem 1rem;
    border: 0;
    border-radius: 14px;
    background: ${({ theme }) => theme.colors.surface};
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;
    line-height: 1.55;
    resize: vertical;

    &:focus {
      outline: 2px solid ${({ theme }) => theme.colors.accent};
    }
  }
`

const Knapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 0.25rem;
`

const knapp = `
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.85rem 1.2rem;
  border: 0;
  border-radius: 999px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease;

  &:active {
    transform: scale(0.98);
  }
`

const Primaer = styled.button`
  ${knapp}
  background: ${({ theme }) => theme.colors.ink};
  color: ${({ theme }) => theme.colors.inkInverted};

  &:hover {
    background: ${({ theme }) => theme.colors.accent};
  }
`

const Sekundaer = styled.button`
  ${knapp}
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.ink};

  &:hover {
    background: #fff;
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.accent};
  }
`

const Epost = styled.a`
  align-self: flex-start;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.accentInk};
`
