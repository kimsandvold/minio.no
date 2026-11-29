import { useState } from 'react'
import styled from 'styled-components'
import LinjeIkon from './LinjeIkon'
import { lagrePreset, nyPresetId, slettPreset, tilbakestillPreset, type Preset, type PresetConfig } from '../../../services/presetService'

/**
 * Admin: lagre designet som et «Ferdig oppsett», eller endre/slette et
 * eksisterende. Innebygde presets (fra koden) skjules ved sletting og kan
 * tilbakestilles; egne presets slettes helt.
 */
interface Props {
  templateId: string
  /** Presetet som redigeres – null = nytt fra nåværende design. */
  preset: Preset | null
  config: PresetConfig
  overrides: Record<string, { treslag: string; farge: string }>
  /** Høyeste rekkefølge i lista (nye legges sist). */
  sisteRekkefolge: number
  onClose: () => void
  onEndret: (melding: string) => void
}

export default function PresetModal({ templateId, preset, config, overrides, sisteRekkefolge, onClose, onEndret }: Props) {
  const nytt = !preset
  const [navn, setNavn] = useState(preset?.navn ?? '')
  const [beskrivelse, setBeskrivelse] = useState(preset?.beskrivelse ?? '')
  const [rekkefolge, setRekkefolge] = useState<number>(preset?.rekkefolge ?? sisteRekkefolge + 10)
  const [brukDesign, setBrukDesign] = useState(nytt)
  const [busy, setBusy] = useState(false)
  const [feil, setFeil] = useState('')

  const kjor = async (fn: () => Promise<void>, melding: string) => {
    setBusy(true)
    setFeil('')
    try {
      await fn()
      onEndret(melding)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Noe gikk galt.')
      setBusy(false)
    }
  }

  const lagre = () => {
    if (!navn.trim()) return setFeil('Gi oppsettet et navn.')
    const tomOverrides = Object.keys(overrides).length === 0
    return kjor(
      () =>
        lagrePreset(templateId, {
          presetId: preset?.id ?? nyPresetId(),
          navn: navn.trim(),
          beskrivelse: beskrivelse.trim(),
          rekkefolge,
          config: brukDesign ? config : preset!.config,
          ...(brukDesign ? (tomOverrides ? {} : { overrides }) : preset?.overrides ? { overrides: preset.overrides } : {}),
          egen: !preset?.innebygd,
        }),
      nytt ? `«${navn.trim()}» lagt til i Ferdige oppsett` : `«${navn.trim()}» oppdatert`,
    )
  }

  const slett = () => {
    if (!preset) return
    const tekst = preset.innebygd
      ? `Skjule «${preset.navn}»? Det er et innebygd oppsett og kan gjenopprettes senere.`
      : `Slette «${preset.navn}» for godt?`
    if (!window.confirm(tekst)) return
    return kjor(() => slettPreset(templateId, preset), preset.innebygd ? `«${preset.navn}» er skjult` : `«${preset.navn}» er slettet`)
  }

  const tilbakestill = () => {
    if (!preset) return
    return kjor(() => tilbakestillPreset(templateId, preset.id), `«${preset.navn}» er tilbakestilt`)
  }

  return (
    <Overlay onClick={onClose}>
      <Box onClick={(e) => e.stopPropagation()} role="dialog" aria-label={nytt ? 'Nytt ferdig oppsett' : 'Rediger ferdig oppsett'}>
        <Lukk type="button" onClick={onClose} aria-label="Lukk"><LinjeIkon navn="x" /></Lukk>
        <h3>{nytt ? 'Lagre som ferdig oppsett' : 'Rediger oppsett'}</h3>
        <p className="ingress">
          {nytt
            ? 'Designet slik det står nå blir et oppsett kundene kan starte fra i «Ferdige oppsett».'
            : preset?.innebygd
              ? 'Dette er et innebygd oppsett. Endringene dine lagres oppå – du kan alltid tilbakestille.'
              : 'Et oppsett du har lagret selv.'}
        </p>

        <Felt>
          <label htmlFor="ps-navn">Navn</label>
          <input id="ps-navn" value={navn} maxLength={40} autoFocus placeholder="F.eks. «Dobbel carport»" onChange={(e) => setNavn(e.target.value)} />
        </Felt>
        <Felt>
          <label htmlFor="ps-besk">Kort beskrivelse</label>
          <input id="ps-besk" value={beskrivelse} maxLength={60} placeholder="F.eks. «To biler · saltak 22°»" onChange={(e) => setBeskrivelse(e.target.value)} />
        </Felt>
        <Felt>
          <label htmlFor="ps-rekke">Rekkefølge</label>
          <input id="ps-rekke" type="number" step={1} value={rekkefolge} onChange={(e) => setRekkefolge(Number(e.target.value))} />
        </Felt>

        {!nytt && (
          <Valg type="button" $on={brukDesign} onClick={() => setBrukDesign((v) => !v)}>
            <span>Bruk designet slik det står nå<em>Erstatter målene og materialene i oppsettet</em></span>
            <i><b /></i>
          </Valg>
        )}

        {feil && <Feil>{feil}</Feil>}

        <Handlinger>
          {!nytt && (
            <Fare type="button" onClick={slett} disabled={busy}>
              {preset?.innebygd ? 'Skjul' : 'Slett'}
            </Fare>
          )}
          {preset?.innebygd && preset.endret && (
            <Sekundar type="button" onClick={tilbakestill} disabled={busy}>Tilbakestill</Sekundar>
          )}
          <Primar type="button" onClick={lagre} disabled={busy}>{busy ? 'Lagrer …' : nytt ? 'Lagre oppsett' : 'Lagre endringer'}</Primar>
        </Handlinger>
      </Box>
    </Overlay>
  )
}

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2300;
  display: grid;
  place-items: center;
  padding: 1.25rem;
  background: rgba(20, 24, 32, 0.38);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
`

const Box = styled.div`
  position: relative;
  width: 100%;
  max-width: 440px;
  max-height: 92vh;
  overflow-y: auto;
  padding: 2rem 1.75rem 1.5rem;
  background: #fff;
  color: #1f2329;
  border-radius: 26px;
  box-shadow: 0 2px 6px rgba(16, 24, 40, 0.05), 0 40px 90px -20px rgba(16, 24, 40, 0.4);
  h3 { margin: 0 0 0.4rem; font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; }
  .ingress { margin: 0 0 1.25rem; font-size: 0.86rem; color: #6b7280; line-height: 1.55; }
`

const Lukk = styled.button`
  position: absolute;
  top: 0.9rem;
  right: 0.9rem;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: #f1f2f5;
  color: #3a3f47;
  font-size: 1.05rem;
  cursor: pointer;
  &:hover { background: #e5e7eb; }
`

const Felt = styled.div`
  margin-bottom: 0.85rem;
  label { display: block; margin-bottom: 0.35rem; font-size: 0.8rem; font-weight: 600; }
  input {
    width: 100%;
    height: 44px;
    padding: 0 0.85rem;
    border-radius: 12px;
    border: 1px solid rgba(20, 24, 32, 0.14);
    background: #fff;
    color: #1f2329;
    font: inherit;
    font-size: 0.9rem;
    outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
    &:focus { border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.2); }
  }
`

const Valg = styled.button<{ $on: boolean }>`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.8rem 0.9rem;
  border: none;
  border-radius: 14px;
  background: #f5f6f8;
  color: #1f2329;
  text-align: left;
  cursor: pointer;
  span { display: flex; flex-direction: column; gap: 0.1rem; font-size: 0.88rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.76rem; font-weight: 400; color: #6b7280; }
  i { position: relative; flex-shrink: 0; width: 44px; height: 26px; border-radius: 999px; background: ${({ $on }) => ($on ? '#bf4b1c' : '#dcdfe5')}; transition: background 0.2s; }
  b { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.2); transform: translateX(${({ $on }) => ($on ? '18px' : '0')}); transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1); }
`

const Feil = styled.p`
  margin: 0.8rem 0 0;
  font-size: 0.8rem;
  color: #c0392b;
`

const Handlinger = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1.25rem;
`

const Fare = styled.button`
  margin-right: auto;
  height: 44px;
  padding: 0 1rem;
  border: none;
  border-radius: 13px;
  background: transparent;
  color: #c0392b;
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #fbecea; }
`

const Sekundar = styled.button`
  height: 44px;
  padding: 0 1rem;
  border: none;
  border-radius: 13px;
  background: #f1f2f5;
  color: #1f2329;
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #e5e7eb; }
`

const Primar = styled.button`
  height: 44px;
  padding: 0 1.2rem;
  border: none;
  border-radius: 13px;
  background: #bf4b1c;
  color: #fff;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px -8px rgba(191, 75, 28, 0.7);
  &:hover:not(:disabled) { background: #a23f17; }
  &:disabled { opacity: 0.6; cursor: default; }
`
