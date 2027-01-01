import { useState } from 'react'
import styled from 'styled-components'
import { MAKS_NAVN, mm, type Ende } from '../../../deler/slangeadapter'
import { finnKjent, fulltNavn, SLAG, SLANGER, VERKTOY, type Aapning, type Verktoyslag } from '../../../deler/verktoymaal'

interface Props {
  /** Det som er valgt for denne enden. */
  navn: string
  onVelg: (e: Partial<Ende>) => void
}

type Hva = '' | 'slange' | Verktoyslag
const ANNET = '__annet'

const MERKER = [...new Set(VERKTOY.map((v) => v.merke))].sort((a, b) => a.localeCompare(b, 'nb'))
const aapningTekst = (a: Aapning) => `${a.side === 'utenpaa' ? 'utvendig' : 'innvendig'} ${mm(a.d)}`

/** Valgene i menyene ut fra navnet, så de står riktig når man bytter ende eller åpner en lenke. */
function start(navn: string): { hva: Hva; merke: string; modell: string } {
  const v = finnKjent(navn)?.verktoy
  if (v) return { hva: v.slag, merke: v.merke, modell: v.modell }
  if (SLANGER.some((s) => s.navn === navn)) return { hva: 'slange', merke: '', modell: navn }
  return { hva: '', merke: '', modell: '' }
}

/**
 * Hva skal kobles til denne enden? Et verktøy, en slange, eller bare et mål.
 * Kjente mål fylles inn som utgangspunkt; modeller vi ikke har, kan skrives inn.
 */
export default function VerktoyVelger({ navn, onVelg }: Props) {
  const [valg, settValg] = useState(() => start(navn))
  const { hva, merke, modell } = valg
  const kjent = finnKjent(navn)
  const iMerke = VERKTOY.filter((v) => v.slag === hva && v.merke === merke)
  const fri = modell === ANNET || merke === ANNET
  const ukjentNavn = navn && !kjent

  const sett = (e: Partial<typeof valg>, nyttNavn: string) => {
    settValg({ ...valg, ...e })
    onVelg({ navn: nyttNavn, ...finnKjent(nyttNavn)?.aapninger[0] })
  }

  return (
    <Boks>
      <select aria-label="Hva skal kobles til?" value={hva} onChange={(e) => sett({ hva: e.target.value as Hva, merke: '', modell: '' }, '')}>
        <option value="">Bare et mål</option>
        <option value="slange">Slange eller støvsuger</option>
        {(Object.keys(SLAG) as Verktoyslag[]).map((s) => <option key={s} value={s}>{SLAG[s]}</option>)}
      </select>

      {hva === 'slange' && (
        <select aria-label="Slange" value={modell} onChange={(e) => sett({ modell: e.target.value }, e.target.value === ANNET ? '' : e.target.value)}>
          <option value="">Velg slange</option>
          {SLANGER.map((s) => <option key={s.navn}>{s.navn}</option>)}
          <option value={ANNET}>En annen slange</option>
        </select>
      )}
      {hva && hva !== 'slange' && (
        <Par>
          <select aria-label="Merke" value={merke} onChange={(e) => sett({ merke: e.target.value, modell: '' }, '')}>
            <option value="">Merke</option>
            {MERKER.map((m) => <option key={m}>{m}</option>)}
            <option value={ANNET}>Et annet merke</option>
          </select>
          {merke !== ANNET && (
            <select
              aria-label="Modell"
              value={modell}
              disabled={!merke}
              onChange={(e) => sett({ modell: e.target.value }, e.target.value === ANNET ? merke : fulltNavn({ merke, modell: e.target.value } as (typeof VERKTOY)[number]))}
            >
              <option value="">Modell</option>
              {iMerke.map((v) => <option key={v.modell}>{v.modell}</option>)}
              <option value={ANNET}>En annen modell</option>
            </select>
          )}
        </Par>
      )}
      {(fri || ukjentNavn) && (
        <input
          aria-label="Merke og modellnummer"
          placeholder="Merke og modellnummer, f.eks. Makita DLS600"
          maxLength={MAKS_NAVN}
          value={navn}
          onChange={(e) => onVelg({ navn: e.target.value })}
        />
      )}

      {kjent ? (
        <p role="status">
          {kjent.aapninger.length > 0 && (
            <>Oppgitt mål: {kjent.aapninger.map(aapningTekst).join(', ')}{kjent.verktoy?.kilde === 'produsent' ? ' (fra produsenten)' : ' (ikke bekreftet av produsenten)'}. </>
          )}
          {kjent.merknad && <>{kjent.merknad} </>}
          {kjent.verktoy?.manual && <>Bruksanvisningen oppgir {kjent.verktoy.manual}. </>}
          <b>{kjent.aapninger.length > 0 ? 'Mål din egen før du bestiller.' : 'Vi har ikke målet på selve enden. Mål den og skriv det inn under.'}</b>
        </p>
      ) : (fri || ukjentNavn) ? (
        <p role="status"><b>Vi har ikke målene på denne. Mål den og skriv det inn under.</b></p>
      ) : null}
    </Boks>
  )
}

const Boks = styled.div`
  display: grid;
  gap: 0.5rem;
  margin-bottom: 0.7rem;
  select, input {
    width: 100%;
    min-width: 0;
    height: 46px;
    padding: 0 0.8rem;
    border: 1px solid var(--d-line-strong);
    border-radius: 12px;
    background: var(--d-surface);
    color: var(--d-ink);
    font: inherit;
    font-size: 0.92rem;
  }
  select:disabled { opacity: 0.5; }
  p { margin: 0.1rem 0 0; font-size: 0.82rem; line-height: 1.5; color: var(--d-ink-2); }
  b { font-weight: 600; }
  @media (max-width: 900px) { input { font-size: 1rem; } }
`

const Par = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  grid-auto-flow: column;
  gap: 0.5rem;
`
