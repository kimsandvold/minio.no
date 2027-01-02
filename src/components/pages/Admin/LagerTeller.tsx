import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { endreLager } from '../../../services/lagerService'
import { MAKS_LAGER } from '../../../deler/lager'
import { bp, t } from './adminTokens'

/** Antallet på hylla for ett varenummer: pluss og minus, eller skriv tallet. Lagres med en gang. */
export default function LagerTeller({ nr, antall }: { nr: string; antall: number }) {
  const [tekst, settTekst] = useState<string | null>(null)
  const [status, settStatus] = useState<'ro' | 'lagrer' | 'feil'>('ro')

  const lagre = async (ny: (naa: number) => number) => {
    settStatus('lagrer')
    try {
      await endreLager(nr, ny)
      settStatus('ro')
    } catch {
      settStatus('feil')
    }
    settTekst(null)
  }
  const ferdig = () => {
    if (tekst === null) return
    const n = Number(tekst)
    if (tekst.trim() === '' || !Number.isInteger(n) || n < 0 || n === antall) settTekst(null)
    else void lagre(() => n)
  }

  return (
    <Teller>
      <button type="button" aria-label={`Ta bort én ${nr}`} disabled={antall < 1 || status === 'lagrer'} onClick={() => lagre((n) => n - 1)}><Icon name="faMinus" /></button>
      <input
        inputMode="numeric"
        aria-label={`Antall på lager av ${nr}`}
        value={tekst ?? antall}
        maxLength={String(MAKS_LAGER).length}
        onFocus={(e) => e.target.select()}
        onChange={(e) => settTekst(e.target.value.replace(/\D/g, ''))}
        onBlur={ferdig}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
      />
      <button type="button" aria-label={`Legg til én ${nr}`} disabled={status === 'lagrer'} onClick={() => lagre((n) => n + 1)}><Icon name="faPlus" /></button>
      {status === 'feil' && <em role="alert">Ble ikke lagret. Prøv igjen.</em>}
    </Teller>
  )
}

const Teller = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;

  button,
  input {
    height: 40px;
    border: 1px solid ${t.kant};
    border-radius: ${t.radiusLiten};
    background: ${t.flate};
    color: ${t.blekk};
    font: inherit;
  }
  button { width: 40px; cursor: pointer; }
  button:disabled { opacity: 0.4; cursor: default; }
  input { width: 64px; text-align: center; font-size: 1rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  button:focus-visible, input:focus-visible { outline: 2px solid ${t.aksent}; outline-offset: 1px; }
  em { flex-basis: 100%; font-size: 0.8rem; font-style: normal; color: ${t.fare}; }
  @media (max-width: ${bp.smal}) { button, input { height: 44px; } button { width: 44px; } }
`
