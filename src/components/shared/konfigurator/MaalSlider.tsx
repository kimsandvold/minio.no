import { useState } from 'react'
import styled from 'styled-components'

interface Props {
  navn: string
  verdi: number
  min: number
  max: number
  steg?: number
  enhet?: string
  onEndre: (verdi: number) => void
}

/**
 * Ett mål: glider for å prøve seg fram, og felt med − / + for å treffe nøyaktig.
 * Tallet kan skrives rett inn; det rettes til nærmeste lovlige verdi når man er
 * ferdig (Enter eller ut av feltet).
 */
export default function MaalSlider({ navn, verdi, min, max, steg = 1, enhet = 'cm', onEndre }: Props) {
  /** Det som skrives akkurat nå – null når feltet bare viser verdien. */
  const [utkast, setUtkast] = useState<string | null>(null)

  const sett = (v: number) => {
    const paaSteg = min + Math.round((v - min) / steg) * steg
    onEndre(Math.min(max, Math.max(min, paaSteg)))
  }
  const ferdig = () => {
    if (utkast !== null && utkast.trim() !== '') {
      const tall = Number(utkast.replace(',', '.'))
      if (Number.isFinite(tall)) sett(tall)
    }
    setUtkast(null)
  }
  const andel = max > min ? ((verdi - min) / (max - min)) * 100 : 0

  return (
    <Gruppe role="group" aria-label={navn}>
      <Rad>
        <Navn>{navn}</Navn>
        <Teller>
          <button type="button" aria-label={`Mindre ${navn.toLowerCase()}`} disabled={verdi <= min}
            onClick={() => sett(verdi - steg)}>&minus;</button>
          <label>
            <input type="text" inputMode="numeric" aria-label={`${navn} i ${enhet === '°' ? 'grader' : enhet}`}
              value={utkast ?? String(verdi)}
              onFocus={(e) => { setUtkast(String(verdi)); e.target.select() }}
              onChange={(e) => setUtkast(e.target.value)}
              onBlur={ferdig}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
            <span aria-hidden="true">{enhet}</span>
          </label>
          <button type="button" aria-label={`Mer ${navn.toLowerCase()}`} disabled={verdi >= max}
            onClick={() => sett(verdi + steg)}>+</button>
        </Teller>
      </Rad>
      <Glider type="range" aria-label={navn} min={min} max={max} step={steg} value={verdi}
        style={{ '--andel': `${andel}%` } as React.CSSProperties}
        onChange={(e) => onEndre(Number(e.target.value))} />
    </Gruppe>
  )
}

const Gruppe = styled.div`
  margin-bottom: 0.9rem;
`

const Rad = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
`

const Navn = styled.span`
  font-size: 0.92rem;
  color: ${({ theme }) => theme.colors.textDark};
`

const Teller = styled.div`
  display: flex;
  align-items: center;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 10px;
  background: #fff;
  color: ${({ theme }) => theme.colors.textDark};

  &:focus-within { border-color: ${({ theme }) => theme.colors.accent}; }

  button {
    width: 38px;
    height: 38px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: inherit;
    font-size: 1.15rem;
    line-height: 1;
    cursor: pointer;

    &:hover:not(:disabled) { background: ${({ theme }) => theme.colors.sunken}; }
    &:disabled { opacity: 0.3; cursor: default; }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: -2px; }
  }

  label {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 0.2rem;
    min-width: 3.9rem;
    cursor: text;
  }

  /* 16 px: mindre skrift får iOS til å zoome inn på feltet. */
  input {
    width: 2rem;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: inherit;
    font-family: inherit;
    font-size: 16px;
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  span { font-size: 0.82rem; color: ${({ theme }) => theme.colors.inkMuted}; }

  @media (pointer: coarse) {
    button { width: 44px; height: 44px; }
  }
`

const Glider = styled.input`
  display: block;
  width: 100%;
  height: 32px;
  margin: 0;
  background: transparent;
  appearance: none;
  cursor: pointer;
  /* Loddrette sveip går til siden, så man ikke endrer mål når man vil scrolle. */
  touch-action: pan-y;

  &::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 3px;
    background: linear-gradient(to right,
      ${({ theme }) => theme.colors.accent} var(--andel), ${({ theme }) => theme.colors.border} var(--andel));
  }
  &::-moz-range-track { height: 6px; border-radius: 3px; background: ${({ theme }) => theme.colors.border}; }
  &::-moz-range-progress { height: 6px; border-radius: 3px; background: ${({ theme }) => theme.colors.accent}; }

  &::-webkit-slider-thumb {
    appearance: none;
    width: 24px;
    height: 24px;
    margin-top: -9px;
    border-radius: 50%;
    background: #fff;
    border: 1px solid rgba(60, 42, 28, 0.12);
    box-shadow: 0 1px 5px rgba(60, 42, 28, 0.35);
  }
  &::-moz-range-thumb {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #fff;
    border: 1px solid rgba(60, 42, 28, 0.12);
    box-shadow: 0 1px 5px rgba(60, 42, 28, 0.35);
  }

  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; border-radius: 6px; }
`
