import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { ALLE, endeNavn, ender, MIN_UTLOP, PLASS, SIDEUTLOP, vinkelFor, type AdapterConfig, type Ende, type EndeId } from '../../../deler/slangeadapter'

interface Props {
  config: AdapterConfig
  onEndre: (e: Partial<AdapterConfig>) => void
  onVelg: (id: EndeId) => void
}

/** Plasseringen i rutenettet, sett rett ovenfra. Side B er nærmest den som ser på 3D-modellen. */
const RUTE: Record<string, string> = { b: '2 / 2', c: '2 / 3', d: '3 / 2', e: '2 / 1', f: '1 / 2' }
const RETNINGER = [[0, 'Fremover'], [45, 'På skrå'], [90, 'Rett ut']] as const

/** Hvor på fordeleren utløpene skal stå, og hvor de peker. */
export default function Utlopsvelger({ config, onEndre, onVelg }: Props) {
  const antall = ender(config).length - 1
  const sider = SIDEUTLOP.filter((id) => config[id].paa)
  const felles = sider.every((id) => vinkelFor(config[id]) === vinkelFor(config[sider[0]])) ? vinkelFor(config[sider[0]] ?? config.c) : null
  const alle = (e: Partial<Ende>) => Object.fromEntries(SIDEUTLOP.map((id) => [id, { ...config[id], ...e }]))
  return (
    <>
      <Kart role="group" aria-label="Utløp, sett ovenfra">
        <i aria-hidden="true" />
        {ALLE.filter((id) => id !== 'a').map((id) => {
          const paa = Boolean(config[id].paa)
          return (
            <button
              key={id}
              type="button"
              aria-pressed={paa}
              aria-label={endeNavn(config, id)}
              disabled={paa && antall <= MIN_UTLOP}
              style={{ gridArea: RUTE[id] }}
              onClick={() => { onEndre({ [id]: { ...config[id], paa: !paa } }); if (!paa) onVelg(id) }}
            >
              {paa ? PLASS[id as 'b'].navn.replace('Side ', '') : <Icon name="faPlus" />}
            </button>
          )
        })}
      </Kart>
      <Tekst>Sett ovenfra. Trykk for å legge til eller fjerne et utløp: ett på toppen og opptil fire rundt siden.</Tekst>
      {sider.length > 0 && (
        <Retninger role="group" aria-label="Retning på alle sideutløpene">
          {RETNINGER.map(([v, navn]) => (
            <button key={v} type="button" aria-pressed={felles === v} onClick={() => onEndre(alle({ vinkel: v }))}>
              {/* Innløpet kommer nedenfra, og utløpet svinger dit det skal. */}
              <svg viewBox="0 0 48 40" width="48" height="40" aria-hidden="true">
                <path d="M14 38V6" stroke="var(--d-faint)" strokeWidth="7" fill="none" />
                <path d={v === 0 ? 'M14 30L24 20Q30 14 30 4' : v === 45 ? 'M14 30L36 8' : 'M14 30L20 24Q26 18 44 18'} stroke="var(--d-accent)" strokeWidth="5" fill="none" />
              </svg>
              {navn}
            </button>
          ))}
        </Retninger>
      )}
    </>
  )
}

const Kart = styled.div`
  position: relative;
  display: grid;
  grid-template: repeat(3, 56px) / repeat(3, 56px);
  justify-content: center;
  gap: 6px;
  margin-top: 1rem;
  /* Innløpet, under utløpene. */
  i { grid-area: 1 / 1 / 4 / 4; place-self: center; width: 108px; height: 108px; border-radius: 50%; background: var(--d-sunken); }
  button {
    z-index: 1;
    border: 1px dashed var(--d-line-strong);
    border-radius: 50%;
    background: var(--d-surface);
    color: var(--d-muted);
    font-size: 0.82rem;
    font-weight: 600;
  }
  button[aria-pressed='true'] { border: 2px solid var(--d-accent); background: var(--d-accent-soft); color: var(--d-accent-ink); }
`

const Tekst = styled.p`
  margin: 0.7rem 0 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--d-muted);
`

const Retninger = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin-top: 0.8rem;
  button {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    padding: 0.7rem 0.4rem;
    border: 1px solid var(--d-line-strong);
    border-radius: 16px;
    background: var(--d-surface);
    font-size: 0.86rem;
    font-weight: 600;
  }
  button[aria-pressed='true'] { border-color: var(--d-accent); background: var(--d-accent-soft); }
`
