import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { TEMPLATES } from '../../../designer/registry'
import { hentByggeInnstillinger, lagreByggeInnstillinger } from '../../../services/byggeinnstillingerService'
import { kanVisePris, rabattFor, regnPris, standardFor, viserPris, type ByggeInnstillinger } from '../../../utils/byggekalkyle'
import { AdminPageHead, Card, LasterListe } from './adminUi'
import { Primaer } from './AdminKort'
import { bp, t } from './adminTokens'

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
const tall = (s: string) => {
  const n = Number(s.replace(',', '.'))
  return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null
}

const BYGGBARE = TEMPLATES.filter((m) => (m.leveranser ?? ['ferdig', 'plan']).includes('ferdig'))

/**
 * Byggetid per modell. Tallene brukes av kalkylen i hver byggeforespørsel i
 * innboksen. Kunden ser byggeprisen bare for modeller der «Vis pris» er på.
 */
export default function AdminByggetidPage() {
  const [start, settStart] = useState<ByggeInnstillinger | null>(null)
  const [feil, settFeil] = useState(false)

  useEffect(() => {
    hentByggeInnstillinger().then(settStart).catch(() => settFeil(true))
  }, [])

  return (
    <>
      <AdminPageHead
        title="Byggetid"
        subtitle="Hvor lang tid du bruker på standardstørrelsen av hver modell, om kunden skal se byggeprisen, og om den er på kampanje."
      />
      {feil ? (
        <Melding role="alert"><Icon name="faExclamationTriangle" /> Kunne ikke hente byggetidene. Last siden på nytt.</Melding>
      ) : start ? (
        <ByggetidSkjema start={start} onLagre={(i) => lagreByggeInnstillinger(i, BYGGBARE)} />
      ) : (
        <LasterListe />
      )}
    </>
  )
}

export function ByggetidSkjema({ start, onLagre }: { start: ByggeInnstillinger; onLagre: (i: ByggeInnstillinger) => Promise<void> }) {
  const [timepris, settTimepris] = useState(String(start.timepris))
  const [paaslag, settPaaslag] = useState(String(start.paaslagProsent))
  const [timer, settTimer] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(start.timer).map(([id, n]) => [id, String(n).replace('.', ',')])),
  )
  const [visPris, settVisPris] = useState(start.visPris)
  const [kampanje, settKampanje] = useState<Record<string, { aktiv: boolean; prosent: string }>>(() =>
    Object.fromEntries(Object.entries(start.kampanje).map(([id, k]) => [id, { aktiv: k.aktiv, prosent: String(k.prosent).replace('.', ',') }])),
  )
  const [status, settStatus] = useState<'ro' | 'endret' | 'lagrer' | 'lagret' | 'feil'>('ro')

  const modeller = useMemo(
    () => BYGGBARE.map((m) => ({ m, std: standardFor(m) })),
    [],
  )
  const tp = tall(timepris)
  const pp = tall(paaslag)
  const prosentOk = (v: string) => { const n = tall(v); return n !== null && n > 0 && n < 100 }
  const feilRabatt = Object.values(kampanje).some((k) => k.aktiv && !prosentOk(k.prosent))
  const feilTall = tp === null || pp === null || Object.values(timer).some((v) => v.trim() !== '' && !tall(v))
  const ugyldig = feilTall || feilRabatt
  const kampanjer = Object.fromEntries(
    Object.entries(kampanje).flatMap(([id, k]) => (prosentOk(k.prosent) ? [[id, { aktiv: k.aktiv, prosent: tall(k.prosent) as number }]] : [])),
  )

  const lagre = async () => {
    if (tp === null || pp === null || ugyldig) return
    settStatus('lagrer')
    try {
      await onLagre({
        timepris: tp,
        paaslagProsent: pp,
        timer: Object.fromEntries(Object.entries(timer).flatMap(([id, v]) => (tall(v) ? [[id, tall(v) as number]] : []))),
        visPris,
        kampanje: kampanjer,
      })
      settStatus('lagret')
    } catch {
      settStatus('feil')
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void lagre() }}>
      <Satser>
        <label>
          <span>Timepris (kr)</span>
          <input inputMode="decimal" value={timepris} onChange={(e) => { settTimepris(e.target.value); settStatus('endret') }} />
        </label>
        <label>
          <span>Påslag på materialer (%)</span>
          <input inputMode="decimal" value={paaslag} onChange={(e) => { settPaaslag(e.target.value); settStatus('endret') }} />
        </label>
        <p>Tomt timefelt betyr at anslaget fra byggeplanen brukes. Det er regnet for en hobbysnekker, så du er trolig raskere. Setter du en modell på kampanje, må førprisen være den laveste prisen du har hatt de siste 30 dagene.</p>
      </Satser>

      <Liste>
        {modeller.map(({ m, std }) => {
          const egne = tall(timer[m.id] ?? '')
          const vises = viserPris({ visPris }, m, egne || undefined)
          const k = kampanje[m.id] ?? { aktiv: false, prosent: '' }
          const rabatt = m.ferdigPris ? 0 : rabattFor({ kampanje: kampanjer }, m.id)
          const regnet = regnPris({ timer: egne || std.forslag, timepris: tp ?? 0, materialKr: std.materialKr, paaslagProsent: pp ?? 0, annetKr: 0, rabattProsent: rabatt })
          const pris = m.ferdigPris ? m.ferdigPris(m.defaultConfig) : regnet.pris
          return (
            <li key={m.id}>
              <div>
                <b>{m.navn}</b>
                <span>{[std.maal, `materialer ca. ${kr(std.materialKr)}`].filter(Boolean).join(' · ')}</span>
                {!kanVisePris(m, egne || undefined) && <span>Mangler anslag. Sett timer før du viser prisen.</span>}
                {m.ferdigPris && <span>Prisen følger kalkulatoren på produktsiden, så timer og kampanje endrer den ikke.</span>}
              </div>
              <Timer>
                <input
                  inputMode="decimal"
                  aria-label={`Timer for ${m.navn}`}
                  placeholder={std.harAnslag ? String(std.forslag).replace('.', ',') : '–'}
                  value={timer[m.id] ?? ''}
                  onChange={(e) => { settTimer({ ...timer, [m.id]: e.target.value }); settStatus('endret') }}
                />
                <span>timer</span>
              </Timer>
              <Valg>
                <label>
                  <input type="checkbox" checked={vises} disabled={!kanVisePris(m, egne || undefined)} onChange={(e) => { settVisPris({ ...visPris, [m.id]: e.target.checked }); settStatus('endret') }} />
                  Vis pris
                </label>
                {!m.ferdigPris && (
                  <label>
                    <input type="checkbox" checked={k.aktiv} onChange={(e) => { settKampanje({ ...kampanje, [m.id]: { ...k, aktiv: e.target.checked } }); settStatus('endret') }} />
                    Kampanje
                  </label>
                )}
                {k.aktiv && !m.ferdigPris && (
                  <Rabatt>
                    <input
                      inputMode="decimal"
                      aria-label={`Rabatt i prosent for ${m.navn}`}
                      aria-invalid={!prosentOk(k.prosent)}
                      value={k.prosent}
                      onChange={(e) => { settKampanje({ ...kampanje, [m.id]: { ...k, prosent: e.target.value } }); settStatus('endret') }}
                    />
                    % rabatt
                  </Rabatt>
                )}
              </Valg>
              <Pris $forslag={!egne && !m.ferdigPris}>
                {rabatt > 0 && <s>{kr(regnet.forpris)}</s>}
                <b>{kanVisePris(m, egne || undefined) ? kr(pris) : '–'}</b>
                <span>{m.ferdigPris ? 'fast formel' : egne ? 'din tid' : 'anslag'}</span>
              </Pris>
            </li>
          )
        })}
      </Liste>

      <Bunn>
        <span role="status">
          {feilRabatt ? 'Fyll ut rabatten (1–99 %) for modellene på kampanje.'
            : ugyldig ? 'Timer må være tall over 0, og satsene må være fylt ut.'
            : status === 'lagret' ? 'Lagret.'
            : status === 'feil' ? 'Kunne ikke lagre. Prøv igjen.'
            : status === 'endret' ? 'Du har endringer som ikke er lagret.' : ''}
        </span>
        <Primaer as="button" type="submit" disabled={ugyldig || status === 'lagrer'}>
          <Icon name="faCheck" /> {status === 'lagrer' ? 'Lagrer …' : 'Lagre'}
        </Primaer>
      </Bunn>
    </form>
  )
}

const felt = `
  height: 44px;
  padding: 0 0.75rem;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusLiten};
  background: ${t.flate};
  color: ${t.blekk};
  font: inherit;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;

  &:focus-visible {
    outline: 2px solid ${t.aksent};
    outline-offset: 1px;
  }
`

const Melding = styled(Card)`
  padding: 1rem 1.1rem;
  color: ${t.fare};
`

const Satser = styled(Card)`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 1rem 1.25rem;
  padding: 1.1rem;
  margin-bottom: 1rem;

  label {
    display: grid;
    gap: 0.35rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: ${t.dempet};
  }
  input {
    ${felt}
    width: 170px;
  }
  p {
    flex: 1 1 260px;
    margin: 0;
    font-size: 0.84rem;
    line-height: 1.5;
    color: ${t.dempet};
  }
  @media (max-width: ${bp.smal}) {
    label { flex: 1 1 130px; }
    input { width: 100%; }
  }
`

const Liste = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  background: ${t.flate};
  border: 1px solid ${t.kant};
  border-radius: ${t.radius};

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 150px 110px;
    align-items: center;
    gap: 0.75rem 1.5rem;
    padding: 0.8rem 1.1rem;
  }
  li + li {
    border-top: 1px solid ${t.kantSvak};
  }
  li > div:first-child {
    display: grid;
    gap: 0.15rem;
    b { font-size: 0.95rem; color: ${t.blekk}; }
    span { font-size: 0.8rem; color: ${t.dempet}; }
  }
  @media (max-width: ${bp.smal}) {
    li { grid-template-columns: 1fr auto; }
    li > div:first-child { grid-column: 1 / -1; }
    li > div:nth-child(3) { grid-column: 1 / -1; grid-row: 3; }
  }
`

const Timer = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.85rem;
  color: ${t.dempet};

  input {
    ${felt}
    width: 84px;
    text-align: right;
  }
  input::placeholder {
    color: ${t.dempet};
    opacity: 0.75;
  }
`

const Valg = styled.div`
  display: grid;
  gap: 0.1rem;
  font-size: 0.86rem;
  color: ${t.blekk};

  > label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 32px;
    cursor: pointer;
  }
  input[type='checkbox'] {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: ${t.aksent};
  }
  @media (max-width: ${bp.smal}) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 1.25rem;
    > label { min-height: 44px; }
  }
`

const Rabatt = styled.label`
  display: flex;
  align-items: center;
  gap: 0.45rem;

  input {
    ${felt}
    width: 64px;
    text-align: right;
  }
  input[aria-invalid='true'] {
    border-color: ${t.fare};
  }
`

const Pris = styled.div<{ $forslag: boolean }>`
  display: grid;
  text-align: right;
  font-variant-numeric: tabular-nums;

  b { color: ${({ $forslag }) => ($forslag ? t.dempet : t.blekk)}; }
  span, s { font-size: 0.76rem; color: ${t.dempet}; }
`

const Bunn = styled.div`
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1rem;
  padding: 0.9rem 0;
  background: ${t.bunn};
  font-size: 0.85rem;
  color: ${t.dempet};

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
`
