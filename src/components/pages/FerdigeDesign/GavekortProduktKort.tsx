import styled from 'styled-components'
import { Link } from 'react-router-dom'
import { trackEvent } from '../../../utils/analytics'

/**
 * Gavekortet som et produkt i rutenettet på /ferdige-design – samme form som
 * FerdigDesignKort, så det står side om side med planene. Bildeflaten er et
 * lite gavekort i samme uttrykk som GavekortKortVisning (grafitt med
 * blåkopi-rutenett og strektegning av en bod).
 */
export default function GavekortProduktKort({ fraPris = 100 }: { fraPris?: number }) {
  return (
    <Kort to="/gavekort" onClick={() => trackEvent('gavekort_produktkort', 'gavekort')}>
      <Bilde>
        <Mini aria-hidden>
          <svg viewBox="0 0 220 170" fill="none">
            <path d="M40 150 V78 L110 30 L180 78 V150 Z" />
            <path d="M30 85 L110 26 L190 85" />
            <rect x="62" y="98" width="34" height="52" />
            <rect x="124" y="96" width="34" height="26" />
            <path d="M141 96 v26 M124 109 h34" />
            <path className="maal" d="M40 162 H180 M40 158 v8 M180 158 v8" />
          </svg>
          <span className="topp"><b>Minio</b><em>Gavekort · byggeplaner</em></span>
          <strong>499 kr</strong>
          <span className="til">Til deg som skal bygge</span>
          <span className="kode">K7Q2-M9XA</span>
        </Mini>
        <Merke>Gavekort</Merke>
        <Gave>Gave</Gave>
      </Bilde>
      <Tekst>
        <Navn>Gavekort på byggeplaner</Navn>
        <p>Mottakeren velger planen selv – eller designer sitt eget prosjekt i 3D. Klart på sekundet, gyldig i 3 år.</p>
        <Bunn>
          <span>Skriv ut eller send på SMS</span>
          <b><small>Velg beløp</small>fra {fraPris} kr</b>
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
  &:hover > div:first-child > div { transform: rotate(-1deg) scale(1.03); }
`

const Bilde = styled.div`
  position: relative;
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  background: radial-gradient(80% 75% at 50% 42%, #f6efe8 0%, #e9e2da 100%);
  overflow: hidden;
`

const Mini = styled.div`
  position: relative;
  overflow: hidden;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 74%;
  aspect-ratio: 1.6;
  padding: 5% 6%;
  border-radius: 14px;
  color: #f5f1ea;
  background-color: #211f1c;
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgba(168, 81, 44, 0.34), transparent 58%),
    linear-gradient(rgba(255, 246, 238, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 246, 238, 0.05) 1px, transparent 1px);
  background-size: 100% 100%, 14px 14px, 14px 14px;
  box-shadow: 0 24px 40px -18px rgba(28, 26, 24, 0.55), 0 8px 16px -10px rgba(28, 26, 24, 0.4);
  transform: rotate(-3deg);
  transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);

  svg {
    position: absolute;
    z-index: -1;
    right: 2%;
    top: 22%;
    width: 42%;
    stroke: rgba(245, 241, 234, 0.2);
    stroke-width: 1.4;
    stroke-linejoin: round;
    .maal { stroke: rgba(224, 137, 95, 0.55); }
  }
  .topp { display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; }
  .topp b { font-size: 0.8rem; font-weight: 700; }
  .topp em { font-style: normal; font-size: 0.5rem; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: #e0895f; }
  strong { margin-top: auto; font-size: clamp(1.5rem, 3.4vw, 2rem); font-weight: 650; line-height: 1; letter-spacing: -0.045em; }
  .til { margin-top: 0.3rem; font-size: 0.68rem; color: rgba(245, 241, 234, 0.75); }
  .kode {
    margin-top: auto;
    padding-top: 0.4rem;
    border-top: 1px solid rgba(255, 246, 238, 0.14);
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 0.68rem;
    letter-spacing: 0.12em;
  }
`

const Merke = styled.span`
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

const Gave = styled.span`
  position: absolute;
  top: 14px;
  right: 14px;
  padding: 0.3rem 0.65rem;
  border-radius: 999px;
  background: #bf4b1c;
  color: #fff;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.03em;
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
  span { font-size: 0.82rem; color: ${({ theme }) => theme.colors.inkSubtle}; }
  b { display: flex; flex-direction: column; align-items: flex-end; font-size: 1.05rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  small { font-size: 0.72rem; font-weight: 500; color: ${({ theme }) => theme.colors.inkSubtle}; }
`
