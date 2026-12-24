import { useEffect, useRef, useState } from 'react'
import styled, { keyframes } from 'styled-components'
import { Link } from 'react-router-dom'
import Icon from '../../shared/Icon'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import { MODELLNAVN, kr } from './ferdigDesignTekst'
import { hentFerdigDesignBilde } from '../../../services/ferdigDesignService'

/** Kort for ett ferdigdesign – brukt i butikken og på /designverktoy. */
const NY_DAGER = 14

export default function FerdigDesignKort({ f }: { f: FerdigDesign }) {
  const lagt = f.createdAt?.toMillis?.()
  // eslint-disable-next-line react-hooks/purity -- «ny» trenger bare dagens dato ved visning
  const ny = !!lagt && Date.now() - lagt < NY_DAGER * 86_400_000
  const flate = useRef<HTMLDivElement>(null)
  const [hentet, setHentet] = useState<string | null>(null)
  const [ferdig, setFerdig] = useState(!f.bildeSeparat)
  const bilde = f.bilde ?? hentet

  // Bildet er tungt og hentes først når kortet nærmer seg skjermen.
  useEffect(() => {
    const el = flate.current
    if (!f.bildeSeparat || !el) return
    let avbrutt = false
    const vakt = new IntersectionObserver((treff) => {
      if (!treff.some((t) => t.isIntersecting)) return
      vakt.disconnect()
      hentFerdigDesignBilde(f)
        .then((b) => { if (!avbrutt) setHentet(b ?? null) })
        .catch(() => {})
        .finally(() => { if (!avbrutt) setFerdig(true) })
    }, { rootMargin: '400px' })
    vakt.observe(el)
    return () => { avbrutt = true; vakt.disconnect() }
  }, [f])

  return (
    <Kort to={`/ferdige-design/${f.id}`}>
      <Bilde ref={flate}>
        {bilde ? <img src={bilde} alt={`${f.navn} – ferdig design`} /> : ferdig ? <Icon name="faCube" /> : <Venter aria-hidden="true"><Icon name="faSpinner" spin /></Venter>}
        <Modell>{MODELLNAVN[f.templateId] ?? f.templateId}</Modell>
        {!f.publisert ? <Ny $utkast>Utkast</Ny> : ny && <Ny>Ny</Ny>}
      </Bilde>
      <Tekst>
        <Navn>{f.navn}</Navn>
        {f.kortBeskrivelse && <p>{f.kortBeskrivelse}</p>}
        {f.estimatKr ? <Materialer>Materialer ca. {kr(Math.round(f.estimatKr / 100) * 100)} · ikke inkludert</Materialer> : null}
        <Bunn>
          {f.maalTekst && <span>{f.maalTekst}</span>}
          <b><small>Byggeplan (PDF)</small>{kr(f.pris)}</b>
        </Bunn>
      </Tekst>
    </Kort>
  )
}

const Kort = styled(Link)`
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: 24px;
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.ink};
  text-decoration: none;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 28px -10px rgba(16, 24, 40, 0.14);
  transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.35s;
  &:hover { transform: translateY(-4px); box-shadow: 0 2px 6px rgba(16, 24, 40, 0.05), 0 24px 50px -16px rgba(16, 24, 40, 0.24); }
  &:hover img { transform: scale(1.04); }
`

const inn = keyframes`from { opacity: 0; } to { opacity: 1; }`

const Venter = styled.span`
  font-size: 1.5rem;
  color: #bf4b1c;
`

const Bilde = styled.div`
  position: relative;
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  background: radial-gradient(80% 75% at 50% 42%, #ffffff 0%, #eef0f3 100%);
  color: #9ca3af;
  font-size: 2rem;
  overflow: hidden;
  img { width: 100%; height: 100%; object-fit: contain; animation: ${inn} 0.35s ease-out; transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1); }
`

const Modell = styled.span`
  position: absolute;
  top: 14px;
  left: 14px;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(10px);
  font-size: 0.74rem;
  font-weight: 600;
  color: #3a3f47;
`

const Tekst = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 1.1rem 1.25rem 1.25rem;
  p { margin: 0; font-size: 0.9rem; line-height: 1.5; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Navn = styled.h3`
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
  letter-spacing: -0.015em;
`

const Bunn = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: auto;
  padding-top: 0.75rem;
  span { font-size: 0.82rem; color: ${({ theme }) => theme.colors.inkSubtle}; font-variant-numeric: tabular-nums; }
  b { display: flex; flex-direction: column; align-items: flex-end; font-size: 1.05rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  small { font-size: 0.72rem; font-weight: 500; color: ${({ theme }) => theme.colors.inkSubtle}; }
`

const Ny = styled.span<{ $utkast?: boolean }>`
  position: absolute;
  top: 14px;
  right: 14px;
  padding: 0.3rem 0.65rem;
  border-radius: 999px;
  background: ${({ $utkast }) => ($utkast ? '#3a3f47' : '#bf4b1c')};
  color: #fff;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.03em;
`

const Materialer = styled.small`
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.inkSubtle};
`
