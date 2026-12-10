import { useEffect, useRef, type ReactNode } from 'react'
import styled, { keyframes } from 'styled-components'
import Icon from '../../../shared/Icon'
import GraveringPreview from '../../Gravering/GraveringPreview'
import type { GraveringBestilling } from '../../../../services/graveringService'
import { bp, t } from '../adminTokens'
import { TYPER, type Element, type Tone } from './data'
import { iso, plussDager } from './tid'

// --- Miniatyr ----------------------------------------------------------------------

/**
 * Bildet først i raden. En gravering viser selve motivet på produktet, en
 * nettbutikkordre kundens skisse – det er raskere å kjenne igjen enn et navn.
 * Resten får typeikonet.
 */
export function Miniatyr({
  el,
  gravering,
  skisse,
  storrelse = 44,
}: {
  el: Element
  gravering?: GraveringBestilling
  skisse?: string
  storrelse?: number
}) {
  return (
    <MiniBoks $s={storrelse} $type={el.type} aria-hidden="true">
      {gravering ? (
        <GraveringPreview dekorativ valg={gravering.valg} />
      ) : skisse ? (
        <img src={skisse} alt="" loading="lazy" />
      ) : (
        <Icon name={TYPER[el.type].ikon} />
      )}
    </MiniBoks>
  )
}

const MiniBoks = styled.span<{ $s: number; $type: Element['type'] }>`
  flex-shrink: 0;
  width: ${({ $s }) => $s}px;
  height: ${({ $s }) => $s}px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: ${({ $s }) => Math.round($s * 0.27)}px;
  background: linear-gradient(160deg, #f6f7f9, #eceef2);
  box-shadow: inset 0 0 0 1px rgba(17, 24, 39, 0.06);
  color: ${t.dempet};
  font-size: ${({ $s }) => Math.round($s * 0.36)}px;

  svg:not([data-icon]),
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    padding: 3px;
  }
`

// --- Status --------------------------------------------------------------------------

export const Statuspille = styled.span<{ $tone: Tone }>`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.22rem 0.6rem;
  border-radius: ${t.radiusRund};
  font-size: 0.73rem;
  font-weight: 650;
  white-space: nowrap;
  color: ${({ $tone }) => ($tone === 'ny' ? t.ny : $tone === 'venter' ? t.venter : t.dempet)};
  background: ${({ $tone }) => ($tone === 'ny' ? t.nySvak : $tone === 'venter' ? t.venterSvak : t.senket)};

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    opacity: ${({ $tone }) => ($tone === 'ferdig' ? 0.45 : 1)};
  }
`

/**
 * Gjort · sendt · fakturert som tre små streker. Man ser med ett blikk hvor
 * langt en jobb har kommet, uten å lese tre merkelapper.
 */
export function Fremdrift({ el }: { el: Element }) {
  const o = el.oppfolging
  if (!o) return null
  const steg: Array<[boolean | undefined, string]> = [
    [o.gjort, 'Gjort'],
    [o.sendt, 'Sendt'],
    [o.fakturert, 'Fakturert'],
  ]
  const tekst = steg.map(([v, n]) => `${n}: ${v ? 'ja' : 'nei'}`).join(', ')
  return (
    <FremdriftBoks title={tekst} aria-label={tekst}>
      {steg.map(([v, n]) => (
        <i key={n} data-pa={v ? '' : undefined} />
      ))}
    </FremdriftBoks>
  )
}

const FremdriftBoks = styled.span`
  display: inline-flex;
  gap: 3px;

  i {
    width: 12px;
    height: 4px;
    border-radius: 2px;
    background: ${t.kant};
  }
  i[data-pa] {
    background: ${t.ny};
  }
`

// --- Planvelger ---------------------------------------------------------------------

/** Når skal jobben gjøres? Dato, eller to raske knapper. */
export function PlanVelger({ dato, onEndre }: { dato: string | null; onEndre: (d: string | null) => void }) {
  const i = iso(new Date())
  const imorgen = iso(plussDager(new Date(), 1))
  return (
    <PlanBoks>
      <span className="etikett">
        <Icon name="faClock" /> Planlagt
      </span>
      <input
        type="date"
        value={dato ?? ''}
        onChange={(e) => onEndre(e.target.value || null)}
        aria-label="Planlagt dato"
      />
      <PlanKnapp type="button" $pa={dato === i} onClick={() => onEndre(i)}>
        I dag
      </PlanKnapp>
      <PlanKnapp type="button" $pa={dato === imorgen} onClick={() => onEndre(imorgen)}>
        I morgen
      </PlanKnapp>
      {dato && (
        <PlanKnapp type="button" onClick={() => onEndre(null)} aria-label="Fjern planen">
          <Icon name="faXmark" />
        </PlanKnapp>
      )}
    </PlanBoks>
  )
}

const PlanBoks = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.65rem;
  border-radius: ${t.radiusLiten};
  background: ${t.flate};
  border: 1px solid ${t.kant};

  .etikett {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin-right: 0.2rem;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.svak};
  }
  input {
    padding: 0.38rem 0.55rem;
    border: 1px solid ${t.kant};
    border-radius: 8px;
    background: ${t.senket};
    color: ${t.blekk};
    font-family: inherit;
    font-size: 0.84rem;
    font-weight: 600;
  }
`

const PlanKnapp = styled.button<{ $pa?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.38rem 0.7rem;
  border: 1px solid ${({ $pa }) => ($pa ? t.blekk : t.kant)};
  border-radius: ${t.radiusRund};
  background: ${({ $pa }) => ($pa ? t.blekk : t.flate)};
  color: ${({ $pa }) => ($pa ? '#fff' : t.dempet)};
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    color: ${({ $pa }) => ($pa ? '#fff' : t.blekk)};
  }
`

// --- Skuff ---------------------------------------------------------------------------

/**
 * Detaljer i en skuff fra høyre. Kalenderen beholder oversikten bak, i
 * stedet for at man hopper til en annen side og mister uka man så på.
 */
export function Skuff({ apen, onLukk, tittel, under, children }: {
  apen: boolean
  onLukk: () => void
  tittel: ReactNode
  under?: ReactNode
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!apen) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onLukk()
    document.addEventListener('keydown', esc)
    panel.current?.focus()
    return () => document.removeEventListener('keydown', esc)
  }, [apen, onLukk])

  if (!apen) return null
  return (
    <Bakteppe onClick={onLukk}>
      <Panel ref={panel} tabIndex={-1} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <PanelTopp>
          <div>{tittel}</div>
          <LukkKnapp type="button" onClick={onLukk} aria-label="Lukk">
            <Icon name="faXmark" />
          </LukkKnapp>
        </PanelTopp>
        {under}
        <PanelInnhold>{children}</PanelInnhold>
      </Panel>
    </Bakteppe>
  )
}

const tone = keyframes`from { opacity: 0 } to { opacity: 1 }`
const gli = keyframes`from { transform: translateX(24px); opacity: 0 } to { transform: none; opacity: 1 }`

const Bakteppe = styled.div`
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  justify-content: flex-end;
  background: rgba(17, 24, 39, 0.28);
  backdrop-filter: blur(3px);
  animation: ${tone} 0.16s ease-out;
`

const Panel = styled.div`
  width: min(720px, 100%);
  height: 100%;
  display: flex;
  flex-direction: column;
  background: ${t.bunn};
  box-shadow: -24px 0 60px -30px rgba(17, 24, 39, 0.45);
  outline: none;
  animation: ${gli} 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
`

const PanelTopp = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.1rem 1.3rem 0.9rem;
  background: ${t.flate};
  border-bottom: 1px solid ${t.kant};
`

const PanelInnhold = styled.div`
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 1.2rem 1.3rem 2.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;

  @media (max-width: ${bp.smal}) {
    padding: 1rem 1rem 2rem;
  }
`

const LukkKnapp = styled.button`
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid ${t.kant};
  border-radius: 50%;
  background: ${t.flate};
  color: ${t.dempet};
  cursor: pointer;

  &:hover {
    color: ${t.blekk};
  }
`

// --- Typebrikke --------------------------------------------------------------------

export const Typemerke = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.72rem;
  font-weight: 600;
  color: ${t.dempet};
  white-space: nowrap;

  svg {
    font-size: 0.68rem;
    color: ${t.svak};
  }
`
