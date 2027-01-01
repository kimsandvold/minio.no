import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../Icon'
import { STUDIO_SMAL } from './ProduktStudio'

interface Props {
  /** Ferdig formatert, f.eks. «6 350,-». */
  pris: string
  etikett?: string
  /** Kort tillegg under prisen, f.eks. «inkl. levering 1 020,-». */
  detalj?: string
  onLeggTil: () => void
}

/**
 * Pris og knapp som alltid er synlig mens man velger. Linja er sticky nederst i
 * panelet, så den følger med til valgene er slutt og blir liggende der.
 */
export default function BestillLinje({ pris, etikett = 'Estimert pris', detalj, onLeggTil }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [nettoppLagt, setNettoppLagt] = useState(false)
  const [harLagt, setHarLagt] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  // «Ta kontakt»-merket ligger nede til høyre og ville dekket knappen.
  // Det skjules (ContactBadge) så lenge linja er på skjermen.
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const rot = document.documentElement
    const obs = new IntersectionObserver(([e]) => {
      rot.toggleAttribute('data-bestill-linje', e.isIntersecting)
    })
    obs.observe(el)
    return () => {
      obs.disconnect()
      rot.removeAttribute('data-bestill-linje')
    }
  }, [])

  const leggTil = () => {
    onLeggTil()
    setHarLagt(true)
    setNettoppLagt(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setNettoppLagt(false), 2200)
  }

  return (
    <Linje ref={ref}>
      <Pris>
        <span>{etikett}</span>
        <strong>{pris}</strong>
        {detalj && <small>{detalj}</small>}
      </Pris>
      <Handling>
        <Knapp type="button" onClick={leggTil}>
          <Icon name={nettoppLagt ? 'faCheck' : 'faPaperPlane'} />
          {nettoppLagt ? 'Lagt til' : 'Legg i forespørsel'}
        </Knapp>
        {harLagt && <SeKurv to="/handlekurv">Se forespørselen</SeKurv>}
      </Handling>
      <Status role="status">{nettoppLagt ? 'Lagt til i forespørselen' : ''}</Status>
    </Linje>
  )
}

const Linje = styled.div`
  position: sticky;
  bottom: 0.75rem;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1.5rem;
  padding: 0.8rem 0.8rem 0.8rem 1.1rem;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 16px;
  box-shadow: 0 12px 32px -12px rgba(60, 42, 28, 0.35);

  @media (max-width: ${STUDIO_SMAL}) {
    bottom: 0;
    margin-left: -1rem;
    margin-right: -1rem;
    padding: 0.7rem 1rem calc(0.7rem + env(safe-area-inset-bottom, 0px));
    border-width: 1px 0 0;
    border-radius: 0;
    box-shadow: 0 -10px 24px -16px rgba(60, 42, 28, 0.4);
  }
`

const Pris = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.25;

  span, small {
    font-size: 0.75rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
  strong {
    font-size: 1.4rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    color: ${({ theme }) => theme.colors.textDark};
  }
`

const Handling = styled.div`
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
`

const Knapp = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: 11.5rem;
  min-height: 48px;
  padding: 0 1.1rem;
  border: 0;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.accent};
  color: #fff;
  font-family: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover { background: ${({ theme }) => theme.colors.accentHover}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
  svg { font-size: 0.85rem; }

  @media (max-width: 380px) {
    min-width: 0;
  }
`

const SeKurv = styled(Link)`
  font-size: 0.82rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accent};
`

const Status = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
`
