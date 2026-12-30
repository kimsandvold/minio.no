import { useMemo, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../../shared/Icon'
import type { DesignConfig } from '../../../../designer/types'
import {
  FELT,
  FLOY_BRUK_NAVN,
  FLOY_TAK_NAVN,
  floyNavn,
  antallOverlapp,
  floyEndringOk,
  formFraFloyer,
  gjeldendeFloyer,
  kanIntegreres,
  nyId,
  skrivListe,
  takForDeler,
} from '../../../../designer/templates/garasje-modell'
import type { FloyBruk, FloySpec, FloyTak, HovedVegg } from '../../../../designer/templates/garasje-modell'
import { FARGER } from '../../../../designer/materials'

/**
 * «Fløyer og tilbygg» – her bestemmer kunden grunnformen i detalj.
 *
 * Formknappene over (Rektangel / L / T / U) setter bare opp et utgangspunkt;
 * så snart kunden rører dette panelet, materialiseres lista og hen står fritt
 * til å flytte, forlenge, legge til og fjerne fløyer. Det er dette som gjør
 * «eller annet» mulig uten at vi må definere hver tenkelig form på forhånd.
 */

const SIDER: Array<{ id: HovedVegg; navn: string }> = [
  { id: 'venstre', navn: 'Venstre' },
  { id: 'hoyre', navn: 'Høyre' },
  { id: 'bak', navn: 'Bak' },
  { id: 'front', navn: 'Front' },
]

const BRUK: FloyBruk[] = ['bod', 'skibod', 'rom', 'carport']
const TAK: FloyTak[] = ['pult', 'flatt']

/** Kledning per fløy. Tom verdi = som hovedbygget. */
const KLEDNING: Array<{ id: string; navn: string }> = [
  { id: '', navn: 'Som garasjen' },
  { id: '19x148', navn: '19×148' },
  { id: '19x98', navn: '19×98' },
  { id: 'lekt', navn: 'Spiler' },
]

/** Beis per fløy. Tom verdi = som hovedbygget. */
const FARGEVALG = ['', 'ubehandlet', 'hvit', 'lysgra', 'morkegra', 'sort', 'brun', 'gronn']

const cm = (mm: number) => Math.round(mm / 10)

interface Props {
  config: DesignConfig
  patch: (p: Partial<DesignConfig>) => void
  disabled?: boolean
  valgtElement?: string | null
}

export default function FloyPanel({ config, patch, disabled, valgtElement }: Props) {
  const B = Number(config.bredde ?? 360) * 10
  const D = Number(config.dybde ?? 600) * 10
  const floyer = useMemo(() => gjeldendeFloyer(config, B, D), [config, B, D])
  const [egetValg, setEgetValg] = useState<string | null>(null)
  // Klikker man på fløyen i 3D, er det den som skal stå åpen her.
  const [sisteKlikk, setSisteKlikk] = useState<string | null>(null)
  if (valgtElement && valgtElement !== sisteKlikk) {
    setSisteKlikk(valgtElement)
    setEgetValg(valgtElement)
  }
  const valgt = egetValg
  const setValgt = setEgetValg

  // Formknappene over skal speile det som faktisk står der, ikke hva man
  // startet fra – derfor oppdateres `form` sammen med fløylista.
  // To rom kan ikke stå oppå hverandre, så en slik endring tas ikke imot.
  const skriv = (liste: FloySpec[]) => { if (floyEndringOk(floyer, liste, B, D)) patch({ ...skrivListe(FELT.floyer, liste), form: formFraFloyer(liste, B, D), ...(liste.some((f) => f.integrert) ? takForDeler(config) : {}) }) }
  const endre = (id: string, felt: Partial<FloySpec>) => skriv(floyer.map((f) => (f.id === id ? { ...f, ...felt } : f)))
  const slett = (id: string) => {
    skriv(floyer.filter((f) => f.id !== id))
    if (valgt === id) setValgt(null)
  }

  const leggTil = () => {
    // Velg en side som ikke er i bruk, så den nye fløyen ikke havner oppå en annen.
    const lag = (side: HovedVegg): FloySpec => ({
      id: nyId('f', floyer),
      side,
      utstikk: Math.round(Math.min(3000, Math.max(1800, B * 0.6))),
      lengde: Math.round((side === 'venstre' || side === 'hoyre' ? D : B) * 0.5),
      forskyvning: 0,
      hoyde: 2200,
      festehoyde: 0,
      bruk: 'bod',
      tak: 'pult',
      terrasse: false,
    })
    const side = SIDER.find((s) => !floyer.some((f) => f.side === s.id) && antallOverlapp([...floyer, lag(s.id)], B, D) === antallOverlapp(floyer, B, D))?.id
    if (!side) return
    const ny = lag(side)
    skriv([...floyer, ny])
    setValgt(ny.id)
  }

  return (
    <Wrap>
      <Hjelp>En <b>del av bygget</b> har felles gulv, vegger og tak med resten. Et <b>tilbygg</b> er et eget volum som står inntil, med eget tak.</Hjelp>

      <LeggBtn type="button" onClick={leggTil} disabled={disabled}>
        <Icon name="faPlus" /> Legg til tilbygg
      </LeggBtn>

      {floyer.length === 0 && <Tom>Ingen – bygget er et rektangel.</Tom>}

      <Liste>
        {floyer.map((f, i) => {
          const apen = valgt === f.id
          const langsZ = f.side === 'venstre' || f.side === 'hoyre'
          const langsMaks = langsZ ? D : B
          const halv = Math.max(0, (langsMaks - f.lengde) / 2)
          return (
            <Rad key={f.id} $apen={apen}>
              <Hode type="button" onClick={() => setValgt(apen ? null : f.id)} disabled={disabled}>
                <Merke><Icon name="faLayerGroup" /></Merke>
                <Navn>
                  <b>{floyNavn(f, i + 1)} · {cm(f.lengde)} × {cm(f.utstikk)} cm</b>
                  <em>{SIDER.find((s) => s.id === f.side)?.navn} · {f.integrert ? 'del av bygget' : `tilbygg · ${FLOY_TAK_NAVN[f.tak]}`}{!f.integrert && f.terrasse ? ' · takterrasse' : ''}</em>
                </Navn>
                <Chevron $apen={apen}><Icon name="faChevronDown" /></Chevron>
              </Hode>
              {apen && (
                <Krop>
                  <Segment $n={2}>
                    <SegBtn type="button" $aktiv={Boolean(f.integrert)} onClick={() => endre(f.id, { integrert: true })} disabled={disabled || !kanIntegreres(f.side, floyer.filter((x) => x.id !== f.id))}>Del av bygget</SegBtn>
                    <SegBtn type="button" $aktiv={!f.integrert} onClick={() => endre(f.id, { integrert: undefined })} disabled={disabled}>Eget tilbygg</SegBtn>
                  </Segment>

                  {!f.integrert && <>
                  <Lbl>Side</Lbl>
                  <Segment $n={4}>
                    {SIDER.map((s) => (
                      <SegBtn key={s.id} type="button" $aktiv={f.side === s.id} onClick={() => endre(f.id, { side: s.id, forskyvning: 0 })} disabled={disabled}>
                        {s.navn}
                      </SegBtn>
                    ))}
                  </Segment>
                  </>}

                  <Lbl htmlFor={`floynavn-${f.id}`}>Navn</Lbl>
                  <Navnefelt
                    id={`floynavn-${f.id}`}
                    value={f.navn ?? ''}
                    placeholder={floyNavn({ ...f, navn: undefined }, i + 1)}
                    disabled={disabled}
                    onChange={(e) => endre(f.id, { navn: e.target.value || undefined })}
                  />

                  {!f.integrert && <>
                  <Lbl>Bruk</Lbl>
                  <Segment $n={4}>
                    {BRUK.map((bv) => (
                      <SegBtn key={bv} type="button" $aktiv={f.bruk === bv} onClick={() => endre(f.id, { bruk: bv })} disabled={disabled}>
                        {FLOY_BRUK_NAVN[bv]}
                      </SegBtn>
                    ))}
                  </Segment>

                  <Lbl>Tak</Lbl>
                  <Segment $n={2}>
                    {TAK.map((tv) => (
                      <SegBtn key={tv} type="button" $aktiv={f.tak === tv} onClick={() => endre(f.id, { tak: tv })} disabled={disabled}>
                        {FLOY_TAK_NAVN[tv]}
                      </SegBtn>
                    ))}
                  </Segment>

                  <Lbl>Kledning</Lbl>
                  <Segment $n={4}>
                    {KLEDNING.map((kv) => (
                      <SegBtn key={kv.id || 'arv'} type="button" $aktiv={(f.kledningsbord ?? '') === kv.id} onClick={() => endre(f.id, { kledningsbord: kv.id || undefined })} disabled={disabled}>
                        {kv.navn}
                      </SegBtn>
                    ))}
                  </Segment>

                  <Lbl>Beis</Lbl>
                  <Fargerad>
                    {FARGEVALG.map((fv) => {
                      const aktiv = (f.farge ?? '') === fv
                      const sw = fv ? FARGER[fv]?.swatch ?? `#${(FARGER[fv]?.hex ?? 0).toString(16).padStart(6, '0')}` : 'transparent'
                      return (
                        <Fargeprove
                          key={fv || 'arv'}
                          type="button"
                          $aktiv={aktiv}
                          $arv={!fv}
                          style={fv ? { background: sw } : undefined}
                          title={fv ? FARGER[fv]?.label ?? fv : 'Som garasjen'}
                          aria-label={fv ? FARGER[fv]?.label ?? fv : 'Som garasjen'}
                          onClick={() => endre(f.id, { farge: fv || undefined })}
                          disabled={disabled}
                        >
                          {!fv && 'A'}
                        </Fargeprove>
                      )
                    })}
                  </Fargerad>
                  </>}

                  <Tall label="Lengde langs garasjen" verdi={f.lengde} min={1200} maks={langsMaks} steg={100} disabled={disabled} onChange={(v) => endre(f.id, { lengde: v })} />
                  <Tall label="Utstikk fra veggen" verdi={f.utstikk} min={1200} maks={6000} steg={100} disabled={disabled} onChange={(v) => endre(f.id, { utstikk: v })} />
                  {!f.integrert && <>
                  <Tall label="Vegghøyde ytterst" verdi={f.hoyde} min={1900} maks={2800} steg={50} disabled={disabled} onChange={(v) => endre(f.id, { hoyde: v })} />
                  <Tall label="Taket møter garasjen (over gulv)" verdi={f.festehoyde || Number(config.hoyde ?? 250) * 10 - 60} min={Math.max(2000, f.hoyde + 100)} maks={Number(config.hoyde ?? 250) * 10 - 60} steg={50} disabled={disabled} onChange={(v) => endre(f.id, { festehoyde: v })} />
                  </>}
                  <Tall label="Plassering langs veggen" verdi={f.forskyvning} min={-halv} maks={halv} steg={100} midt disabled={disabled} onChange={(v) => endre(f.id, { forskyvning: v })} />

                  {!f.integrert && <Bryter type="button" onClick={() => endre(f.id, { terrasse: !f.terrasse })} disabled={disabled}>
                    <span>Takterrasse med rekkverk</span>
                    <Spor $on={f.terrasse}><Knott $on={f.terrasse} /></Spor>
                  </Bryter>}

                  <Slett type="button" onClick={() => slett(f.id)} disabled={disabled}>
                    <Icon name="faTrash" /> Fjern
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
      <input type="range" min={lav} max={hoy} step={steg} value={v} disabled={disabled || hoy - lav < steg} onChange={(e) => onChange(Number(e.target.value))} />
    </Felt>
  )
}

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
`
const Hjelp = styled.p`
  margin: 0;
  font-size: 0.74rem;
  color: var(--d-muted);
`
const LeggBtn = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.5rem;
  border-radius: 0.5rem;
  border: 1px solid var(--d-line-strong);
  background: var(--d-sunken);
  color: var(--d-ink);
  font-size: 0.78rem;
  cursor: pointer;
  &:hover:not(:disabled) { border-color: var(--d-ink); }
  &:disabled { opacity: 0.5; cursor: default; }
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
  gap: 0.5rem;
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
const Segment = styled.div<{ $n: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $n }) => $n}, 1fr);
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
const Bryter = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.35rem 0;
  border: none;
  background: none;
  color: var(--d-ink);
  font-size: 0.75rem;
  cursor: pointer;
  &:disabled { opacity: 0.5; cursor: default; }
`
const Spor = styled.span<{ $on: boolean }>`
  width: 2rem;
  height: 1.1rem;
  border-radius: 1rem;
  flex: none;
  background: ${({ $on }) => ($on ? 'var(--d-ink)' : 'var(--d-line-strong)')};
  position: relative;
  transition: background 0.15s;
`
const Knott = styled.span<{ $on: boolean }>`
  position: absolute;
  top: 0.15rem;
  left: ${({ $on }) => ($on ? '1.05rem' : '0.15rem')};
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 50%;
  background: var(--d-surface);
  transition: left 0.15s;
`
const Navnefelt = styled.input`
  width: 100%;
  padding: 0.35rem 0.5rem;
  border-radius: 0.4rem;
  border: 1px solid var(--d-line-strong);
  background: var(--d-surface);
  color: var(--d-ink);
  font-size: 0.78rem;
  &:focus { outline: none; border-color: var(--d-ink); }
  &::placeholder { color: var(--d-faint); }
`
const Fargerad = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
`
const Fargeprove = styled.button<{ $aktiv: boolean; $arv: boolean }>`
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 0.35rem;
  cursor: pointer;
  font-size: 0.6rem;
  color: var(--d-muted);
  background: ${({ $arv }) => ($arv ? 'var(--d-surface)' : undefined)};
  border: 2px solid ${({ $aktiv }) => ($aktiv ? 'var(--d-ink)' : 'var(--d-line-strong)')};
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
