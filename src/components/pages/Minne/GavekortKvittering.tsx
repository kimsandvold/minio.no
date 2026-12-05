import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { gavekortLenke, visKode } from '../../../services/gavekortService'
import { trackEvent } from '../../../utils/analytics'

interface Props {
  kode: string
  beskrivelse: string
  fra: string
  hilsen: string
}

/**
 * Det giveren ser rett etter bestillingen: selve gavekortet, klart til å gis
 * videre. Siden sender ingenting selv – giveren deler fra sin egen telefon,
 * kopierer lenken, eller skriver koden i et kort.
 */
export default function GavekortKvittering({ kode, beskrivelse, fra, hilsen }: Props) {
  const [kopiert, settKopiert] = useState(false)
  const lenke = gavekortLenke(kode)
  const melding = [
    hilsen || 'Tenker på deg.',
    '',
    `Du har fått et gavekort på ${beskrivelse.charAt(0).toLowerCase()}${beskrivelse.slice(1)} fra Minio. Her velger du navn og motiv:`,
    lenke,
    `Gavekode: ${visKode(kode)}`,
    '',
    `Hilsen ${fra}`,
  ].join('\n')

  const del = async () => {
    trackEvent('gavekort_deling', 'minne')
    if (navigator.share) {
      try {
        await navigator.share({ text: melding })
        return
      } catch (feil) {
        if ((feil as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(melding)
      settKopiert(true)
      setTimeout(() => settKopiert(false), 2500)
    } catch {
      /* e-postlenken står igjen */
    }
  }

  return (
    <>
      <Kort>
        <small>Gavekort · Minio</small>
        <strong>{beskrivelse}</strong>
        {hilsen && <em>«{hilsen}»</em>}
        <span>Fra {fra}</span>
        <Kode>{visKode(kode)}</Kode>
      </Kort>

      <Tekst>
        Gi gavekortet videre når det passer deg – på melding, e-post, eller skriv koden i et kort. Mottakeren
        åpner lenken eller skriver koden på minio.no, og velger navn, årstall og motiv selv. Fakturaen kommer
        til deg på e-post, og gavekortet blir aktivt når den er betalt.
      </Tekst>

      <Knapper>
        <Primaer type="button" onClick={del}>
          <Icon name={kopiert ? 'faCheck' : 'faShareNodes'} /> {kopiert ? 'Kopiert – lim inn i en melding' : 'Send gavekortet'}
        </Primaer>
        <Sekundaer href={`mailto:?subject=${encodeURIComponent('Et gavekort til deg')}&body=${encodeURIComponent(melding)}`}>
          <Icon name="faEnvelope" /> E-post
        </Sekundaer>
      </Knapper>
      <Lagre>Ta vare på koden. Mister du den, ta kontakt, så finner vi den igjen.</Lagre>
    </>
  )
}

const Kort = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-bottom: 1.25rem;
  padding: 1.6rem 1.5rem;
  border-radius: 20px;
  background:
    radial-gradient(120% 120% at 0% 0%, rgba(224, 137, 95, 0.35), transparent 60%),
    ${({ theme }) => theme.colors.deep};
  color: ${({ theme }) => theme.colors.inkInverted};
  text-align: left;

  small {
    font-size: ${({ theme }) => theme.fontSizes.xs};
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.accentLight};
  }

  strong {
    font-size: 1.3rem;
    line-height: 1.25;
    letter-spacing: -0.02em;
  }

  em,
  span {
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.inkInvertedMuted};
  }
`

const Kode = styled.p`
  margin: 0.75rem 0 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 1.5rem;
  letter-spacing: 0.12em;
  color: ${({ theme }) => theme.colors.inkInverted};
`

const Tekst = styled.p`
  text-align: left;
`

const Knapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 0.5rem;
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
  text-decoration: none;
  cursor: pointer;
`

const Primaer = styled.button`
  ${knapp}
  background: ${({ theme }) => theme.colors.ink};
  color: ${({ theme }) => theme.colors.inkInverted};

  &:hover {
    background: ${({ theme }) => theme.colors.accent};
  }
`

const Sekundaer = styled.a`
  ${knapp}
  background: ${({ theme }) => theme.colors.sunken};
  color: ${({ theme }) => theme.colors.ink};
`

const Lagre = styled.p`
  margin-top: 0.9rem !important;
  font-size: ${({ theme }) => theme.fontSizes.xs} !important;
  color: ${({ theme }) => theme.colors.inkSubtle};
  text-align: left;
`
