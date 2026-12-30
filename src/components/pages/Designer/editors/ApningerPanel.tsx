import { useMemo, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../../shared/Icon'
import type { DesignConfig } from '../../../../designer/types'
import { garasjeApninger, garasjePlan, garasjeVegghoyde, garasjeVeggrom } from '../../../../designer/templates/garasje'
import {
  DOR_BREDDE,
  DOR_HOYDE,
  FELT,
  PORT_BREDDER,
  VINDU_BREDDE,
  VINDU_BRYSTNING,
  VINDU_HOYDE,
  gjeldendeFloyer,
  nyId,
  skrivListe,
  veggNavn,
} from '../../../../designer/templates/garasje-modell'
import type { ApningSpec, ApningType, VeggId } from '../../../../designer/templates/garasje-modell'

/**
 * «Åpninger» – kunden plasserer selv porter, dører og vinduer på hvilken som
 * helst vegg. Panelet skriver hele lista til config-feltet `apninger` som JSON,
 * så angre/gjenta, lagring og deling virker som for alle andre valg.
 *
 * Første gang kunden rører panelet, materialiseres standardportene modellen
 * ellers avleder (`garasjeApninger`), slik at porten ikke forsvinner idet det
 * første vinduet legges til.
 */

const TYPE: Record<ApningType, { navn: string; ikon: string }> = {
  port: { navn: 'Port', ikon: 'faWarehouse' },
  dor: { navn: 'Dør', ikon: 'faDoorOpen' },
  vindu: { navn: 'Vindu', ikon: 'faWindowMaximize' },
}

/** Mål i cm for visning. */
const cm = (mm: number) => Math.round(mm / 10)

interface Props {
  config: DesignConfig
  patch: (p: Partial<DesignConfig>) => void
  disabled?: boolean
  valgtElement?: string | null
}

export default function ApningerPanel({ config, patch, disabled, valgtElement }: Props) {
  const apninger = useMemo(() => garasjeApninger(config), [config])
  const rom = useMemo(() => garasjeVeggrom(config), [config])
  const maksHoyde = useMemo(() => garasjeVegghoyde(config), [config])
  const floyer = useMemo(() => gjeldendeFloyer(config, Number(config.bredde ?? 360) * 10, Number(config.dybde ?? 600) * 10), [config])
  // Bare vegger som faktisk vender ut – også på bygningsdelene i en L, T eller U.
  const vegger = useMemo(() => [...new Set(garasjePlan(config).vegger.map((v) => v.id))], [config])
  const [egetValg, setEgetValg] = useState<string | null>(null)
  // Klikker man på porten, døra eller vinduet i 3D, åpnes den raden her.
  const [sisteKlikk, setSisteKlikk] = useState<string | null>(null)
  if (valgtElement && valgtElement !== sisteKlikk) {
    setSisteKlikk(valgtElement)
    setEgetValg(valgtElement)
  }
  const valgt = egetValg
  const setValgt = setEgetValg

  const skriv = (liste: ApningSpec[]) => patch(skrivListe(FELT.apninger, liste))
  const endre = (id: string, felt: Partial<ApningSpec>) => skriv(apninger.map((a) => (a.id === id ? { ...a, ...felt } : a)))
  const slett = (id: string) => {
    skriv(apninger.filter((a) => a.id !== id))
    if (valgt === id) setValgt(null)
  }

  /** Finn en ledig plass på veggen, så nye åpninger ikke lander oppå hverandre. */
  const finnLedig = (vegg: VeggId, bredde: number): number => {
    const halv = rom[vegg]?.halv ?? 0
    const andre = apninger.filter((a) => a.vegg === vegg)
    const fri = (c: number) => andre.every((a) => Math.abs(a.senter - c) > (a.bredde + bredde) / 2 + 300)
    const grense = Math.max(0, halv - bredde / 2)
    if (fri(0)) return 0
    for (let d = 200; d <= grense; d += 100) {
      if (fri(-d)) return -d
      if (fri(d)) return d
    }
    return 0
  }

  const leggTil = (type: ApningType) => {
    const vegg: VeggId = type === 'port' ? 'front' : 'venstre'
    const plass = rom[vegg]?.maksBredde ?? 3000
    const bredde = Math.min(type === 'port' ? PORT_BREDDER[PORT_BREDDER.length - 1] : type === 'dor' ? DOR_BREDDE : VINDU_BREDDE, plass)
    const hoyde = Math.min(type === 'port' ? 2100 : type === 'dor' ? DOR_HOYDE : VINDU_HOYDE, maksHoyde - (type === 'vindu' ? VINDU_BRYSTNING : 0))
    const ny: ApningSpec = {
      id: nyId(type, apninger),
      vegg,
      senter: finnLedig(vegg, bredde),
      bredde,
      hoyde: Math.max(400, hoyde),
      brystning: type === 'vindu' ? VINDU_BRYSTNING : 0,
      type,
      etasje: 0,
    }
    skriv([...apninger, ny])
    setValgt(ny.id)
  }

  return (
    <Wrap>
      <Legg>
        {(Object.keys(TYPE) as ApningType[]).map((t) => (
          <LeggBtn key={t} type="button" onClick={() => leggTil(t)} disabled={disabled}>
            <Icon name={TYPE[t].ikon} />
            <span>{TYPE[t].navn}</span>
            <Pluss><Icon name="faPlus" /></Pluss>
          </LeggBtn>
        ))}
      </Legg>

      {apninger.length === 0 && <Tom>Ingen åpninger. Legg til en port, dør eller vindu over.</Tom>}

      <Liste>
        {apninger.map((a) => {
          const apen = valgt === a.id
          const plass = rom[a.vegg] ?? { halv: 0, maksBredde: 3000 }
          const halv = Math.max(0, plass.halv - a.bredde / 2)
          const takHoyde = maksHoyde - (a.type === 'vindu' ? a.brystning : 0)
          return (
            <Rad key={a.id} $apen={apen}>
              <Hode type="button" onClick={() => setValgt(apen ? null : a.id)} disabled={disabled}>
                <Merke><Icon name={TYPE[a.type].ikon} /></Merke>
                <Navn>
                  <b>{TYPE[a.type].navn} {cm(a.bredde)} × {cm(a.hoyde)}</b>
                  <em>{veggNavn(a.vegg, floyer)}</em>
                </Navn>
                <Chevron $apen={apen}><Icon name="faChevronDown" /></Chevron>
              </Hode>
              {apen && (
                <Krop>
                  <Lbl>Vegg</Lbl>
                  <Segment>
                    {vegger.map((v) => (
                      <SegBtn
                        key={v}
                        type="button"
                        $aktiv={a.vegg === v}
                        onClick={() => endre(a.id, { vegg: v, senter: finnLedig(v, a.bredde) })}
                        disabled={disabled}
                      >
                        {v.startsWith('f') && v !== 'front' ? veggNavn(v, floyer) : veggNavn(v).split(' ')[0]}
                      </SegBtn>
                    ))}
                  </Segment>

                  <Tall
                    label="Bredde"
                    verdi={a.bredde}
                    min={400}
                    maks={Math.max(400, plass.maksBredde)}
                    steg={50}
                    disabled={disabled}
                    onChange={(v) => endre(a.id, { bredde: v })}
                  />
                  <Tall
                    label="Høyde"
                    verdi={a.hoyde}
                    min={400}
                    maks={Math.max(400, takHoyde)}
                    steg={50}
                    disabled={disabled}
                    onChange={(v) => endre(a.id, { hoyde: v })}
                  />
                  {a.type === 'vindu' && (
                    <Tall
                      label="Brystning (underkant)"
                      verdi={a.brystning}
                      min={0}
                      maks={Math.max(0, maksHoyde - a.hoyde)}
                      steg={50}
                      disabled={disabled}
                      onChange={(v) => endre(a.id, { brystning: v })}
                    />
                  )}
                  <Tall
                    label="Plassering på veggen"
                    verdi={a.senter}
                    min={-halv}
                    maks={halv}
                    steg={50}
                    midt
                    disabled={disabled}
                    onChange={(v) => endre(a.id, { senter: v })}
                  />

                  <Slett type="button" onClick={() => slett(a.id)} disabled={disabled}>
                    <Icon name="faTrash" /> Fjern {TYPE[a.type].navn.toLowerCase()}
                  </Slett>
                </Krop>
              )}
            </Rad>
          )
        })}
      </Liste>
    </Wrap>
  )
}

/** Tallfelt med slider – verdier i mm, vist i cm. */
function Tall({ label, verdi, min, maks, steg, onChange, disabled, midt }: { label: string; verdi: number; min: number; maks: number; steg: number; onChange: (v: number) => void; disabled?: boolean; midt?: boolean }) {
  const lav = Math.min(min, maks)
  const hoy = Math.max(min, maks)
  const v = Math.max(lav, Math.min(hoy, verdi))
  return (
    <Felt>
      <Lbl>
        {label}
        <Verdi>{midt && v > 0 ? '+' : ''}{cm(v)} cm</Verdi>
      </Lbl>
      <input
        type="range"
        min={lav}
        max={hoy}
        step={steg}
        value={v}
        disabled={disabled || hoy - lav < steg}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </Felt>
  )
}

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
`
const Legg = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4rem;
`
const LeggBtn = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  padding: 0.5rem 0.3rem;
  border-radius: 0.5rem;
  border: 1px solid var(--d-line-strong);
  background: var(--d-sunken);
  color: var(--d-ink);
  font-size: 0.78rem;
  cursor: pointer;
  &:hover:not(:disabled) { border-color: var(--d-ink); }
  &:disabled { opacity: 0.5; cursor: default; }
  svg { font-size: 0.8rem; }
  span { white-space: nowrap; }
`
const Pluss = styled.span`
  color: var(--d-muted);
  font-size: 0.65rem;
`
const Tom = styled.p`
  margin: 0;
  font-size: 0.78rem;
  color: var(--d-muted);
`
const Liste = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
`
const Rad = styled.div<{ $apen: boolean }>`
  border: 1px solid ${({ $apen }) => ($apen ? 'var(--d-ink)' : 'var(--d-line-strong)')};
  border-radius: 0.55rem;
  background: var(--d-sunken);
  overflow: hidden;
`
const Hode = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.5rem 0.6rem;
  border: none;
  background: none;
  color: var(--d-ink);
  cursor: pointer;
  text-align: left;
  &:disabled { cursor: default; }
`
const Merke = styled.span`
  display: grid;
  place-items: center;
  width: 1.6rem;
  height: 1.6rem;
  border-radius: 0.4rem;
  background: var(--d-surface);
  color: var(--d-muted);
  font-size: 0.75rem;
  flex: none;
`
const Navn = styled.span`
  flex: 1;
  display: flex;
  flex-direction: column;
  b { font-size: 0.8rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.7rem; color: var(--d-muted); }
`
const Chevron = styled.span<{ $apen: boolean }>`
  color: var(--d-muted);
  font-size: 0.7rem;
  transform: rotate(${({ $apen }) => ($apen ? '180deg' : '0deg')});
  transition: transform 0.15s;
`
const Krop = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.1rem 0.6rem 0.65rem;
`
const Lbl = styled.label`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 0.72rem;
  color: var(--d-muted);
`
const Verdi = styled.span`
  color: var(--d-ink);
  font-variant-numeric: tabular-nums;
`
const Felt = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  input[type='range'] { width: 100%; }
`
const Segment = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.25rem;
`
const SegBtn = styled.button<{ $aktiv: boolean }>`
  padding: 0.35rem 0.2rem;
  font-size: 0.7rem;
  border-radius: 0.4rem;
  cursor: pointer;
  border: 1px solid ${({ $aktiv }) => ($aktiv ? 'var(--d-ink)' : 'var(--d-line-strong)')};
  background: ${({ $aktiv }) => ($aktiv ? 'var(--d-ink)' : 'var(--d-surface)')};
  color: ${({ $aktiv }) => ($aktiv ? 'var(--d-surface)' : 'var(--d-muted)')};
  &:disabled { opacity: 0.5; cursor: default; }
`
const Slett = styled.button`
  align-self: flex-start;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.1rem;
  padding: 0.3rem 0.5rem;
  border-radius: 0.4rem;
  border: 1px solid var(--d-line-strong);
  background: none;
  color: var(--d-muted);
  font-size: 0.72rem;
  cursor: pointer;
  &:hover:not(:disabled) { color: var(--d-ink); border-color: var(--d-ink); }
  &:disabled { opacity: 0.5; cursor: default; }
`
