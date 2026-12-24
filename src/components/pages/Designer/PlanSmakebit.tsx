import styled, { keyframes } from 'styled-components'
import type { PlanArgs } from '../../../designer/pdf'
import { erPrerender } from '../../../utils/naa'
import { usePlanSider, utvalgteSider, type Utvalg } from './usePlanSider'

/**
 * Smakebit av byggeplanen ved kjøpsknappen: fire ekte sider fra kundens eget
 * design, tegnet av samme kode som PDF-en. Før kjøp er målene byttet ut med
 * prikker. Klikk åpner siden i forhåndsvisningen.
 */
interface Props {
  lagArgs: () => PlanArgs | null
  nokkel: string
  laast: boolean
  onApne: (side: Utvalg) => void
}

const PLASSER: Utvalg[] = ['forside', 'tegning', 'montering', 'kappliste']

export default function PlanSmakebit({ lagArgs, nokkel, laast, onApne }: Props) {
  // Sidene er blob-adresser og kan ikke ligge i prerendret HTML – der står plassen tom.
  const { sider, feil } = usePlanSider(lagArgs, nokkel, laast, !erPrerender())
  if (feil) return null
  const utvalg = utvalgteSider(sider)

  return (
    <Rad role="group" aria-label="Sider fra byggeplanen">
      {utvalg.length
        ? utvalg.map((u) => {
            const s = sider[u.indeks]
            return (
              <Side key={u.id} type="button" $liggende={s.liggende} onClick={() => onApne(u.id)} aria-label={`Se siden: ${u.tittel}`}>
                <i><img src={s.url} alt="" /></i>
                <span>{u.tittel}</span>
              </Side>
            )
          })
        : PLASSER.map((p) => <Side key={p} as="div" $liggende={p === 'tegning'} aria-hidden><Tom /><span>&nbsp;</span></Side>)}
    </Rad>
  )
}

const puls = keyframes`0%, 100% { opacity: 0.5; } 50% { opacity: 1; }`

const Rad = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  width: 100%;
`

// Bredden følger arkets forhold, så stående og liggende A4 blir like høye.
const Side = styled.button<{ $liggende: boolean }>`
  flex: ${({ $liggende }) => ($liggende ? '2 1 0' : '1 1 0')};
  min-width: 0;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  cursor: pointer;

  i {
    display: block;
    aspect-ratio: ${({ $liggende }) => ($liggende ? '297 / 210' : '210 / 297')};
    border-radius: 5px;
    overflow: hidden;
    background: #fff;
    box-shadow: 0 0 0 1px rgba(16, 24, 40, 0.09), 0 6px 16px -6px rgba(16, 24, 40, 0.28);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
  }
  img { display: block; width: 100%; height: 100%; }
  span {
    display: block;
    margin-top: 0.4rem;
    font-size: 0.72rem;
    line-height: 1.2;
    text-align: center;
    color: #6b7280;
  }
  &:hover i { transform: translateY(-3px); box-shadow: 0 0 0 1px rgba(191, 75, 28, 0.45), 0 12px 22px -8px rgba(16, 24, 40, 0.35); }
  &:focus-visible { outline: 2px solid #bf4b1c; outline-offset: 3px; border-radius: 5px; }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
`

const Tom = styled.i`
  animation: ${puls} 1.2s ease-in-out infinite;
  && { background: #eceef2; box-shadow: none; }
`
