import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import type { PlanArgs } from '../../../designer/pdf'
import { usePlanSider } from './usePlanSider'

/**
 * 2D-tegningene – nøyaktig de samme tegningsarkene som i byggeplanen
 * (plan, oppriss, snitt og detaljer i ekte målestokk, med tegningshode).
 * Før kjøp er alle måltall skjult; geometrien vises.
 */

interface Props {
  lagArgs: () => PlanArgs | null
  nokkel: string
  unlocked: boolean
  onExportPdf: () => void
  onExportPrint: () => void
}

export default function Tegning2DView({ lagArgs, nokkel, unlocked, onExportPdf, onExportPrint }: Props) {
  const { sider, laster, feil } = usePlanSider(lagArgs, nokkel, !unlocked, true, (s) => s.type === 'ark')
  const [valgt, setValgt] = useState(0)
  const [zoom, setZoom] = useState(1)
  const side = sider[Math.min(valgt, Math.max(0, sider.length - 1))]

  return (
    <Wrap>
      <Bar>
        <Tabs role="tablist" aria-label="Tegningsark">
          {sider.map((s, i) => {
            const [nr, ...rest] = s.navn.split(' ')
            return (
              <Tab key={s.url} role="tab" aria-selected={i === valgt} $aktiv={i === valgt} onClick={() => { setValgt(i); setZoom(1) }} title={s.navn}>
                <b>{nr}</b><span>{rest.join(' ')}</span>
              </Tab>
            )
          })}
          {laster && !sider.length && <TabSkel>Tegner …</TabSkel>}
        </Tabs>
        <BarActions>
          <BarBtn onClick={() => setZoom((z) => (z >= 2 ? 1 : z + 0.5))} title="Zoom" aria-label="Zoom"><Icon name={zoom >= 2 ? 'faMinus' : 'faPlus'} /></BarBtn>
          <BarBtn onClick={onExportPdf}><Icon name={unlocked ? 'faDownload' : 'faLock'} /> PDF</BarBtn>
          <BarBtn onClick={onExportPrint} className="print"><Icon name={unlocked ? 'faPrint' : 'faLock'} /> Skriv ut</BarBtn>
        </BarActions>
      </Bar>

      <SheetScroll>
        {feil && <Melding>Kunne ikke tegne arkene.</Melding>}
        {!side && !feil && <Melding><Icon name="faSpinner" spin /> Tegner arkene …</Melding>}
        {side && (
          <Sheet style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? 1100 : 'none' }}>
            <img src={side.url} alt={side.navn} />
            {laster && <Oppdaterer><Icon name="faSpinner" spin /></Oppdaterer>}
          </Sheet>
        )}
      </SheetScroll>
      {!unlocked && side && (
        <LaastNote>
          <Icon name="faLock" /> Måltallene vises i den kjøpte byggeplanen
        </LaastNote>
      )}
    </Wrap>
  )
}

const Wrap = styled.div`
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #f8f9fb 0%, #eceef2 100%);
`
const Bar = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 4.6rem 1rem 0.5rem;
  color: var(--d-ink, #1f2329);
  @media (max-width: 900px) { padding: 3.6rem 0.75rem 0.4rem; flex-wrap: wrap; }
`
const Tabs = styled.div`
  display: flex;
  gap: 3px;
  min-width: 0;
  padding: 3px;
  border-radius: 13px;
  background: var(--d-sunken, #f1f2f5);
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`
const Tab = styled.button<{ $aktiv: boolean }>`
  flex-shrink: 0;
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  max-width: 240px;
  height: 34px;
  align-items: center;
  padding: 0 0.75rem;
  border-radius: 10px;
  border: none;
  background: ${({ $aktiv }) => ($aktiv ? '#fff' : 'transparent')};
  box-shadow: ${({ $aktiv }) => ($aktiv ? '0 1px 2px rgba(40,28,16,0.1), 0 2px 6px rgba(40,28,16,0.06)' : 'none')};
  color: ${({ $aktiv }) => ($aktiv ? '#1f2329' : '#6b7280')};
  cursor: pointer;
  font-size: 0.8rem;
  transition: background 0.15s, color 0.15s;
  &:hover { color: #1f2329; }
  b { font-weight: 600; white-space: nowrap; }
  span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`
const TabSkel = styled.span`
  font-size: 0.8rem;
  color: #9ca3af;
  padding: 0 0.75rem;
`
const BarActions = styled.div`
  display: flex;
  gap: 0.4rem;
  flex-shrink: 0;
  @media (max-width: 900px) { .print { display: none; } }
`
const BarBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 40px;
  padding: 0 0.95rem;
  border: 1px solid rgba(20, 24, 32, 0.12);
  border-radius: 12px;
  background: #fff;
  color: #1f2329;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
  &:hover { background: #f1f2f5; }
`
const SheetScroll = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 1rem;
`
/* A4 liggende (297 × 210 mm). */
const Sheet = styled.div`
  position: relative;
  flex-shrink: 0;
  aspect-ratio: 297 / 210;
  background: #fff;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 2px 6px rgba(16, 24, 40, 0.06), 0 24px 60px -16px rgba(16, 24, 40, 0.3);
  img { width: 100%; height: 100%; display: block; }
`
const Oppdaterer = styled.div`
  position: absolute;
  right: 10px;
  top: 10px;
  color: #6b6f76;
`
const Melding = styled.p`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #6b7280;
  font-size: 0.9rem;
`
const LaastNote = styled.div`
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.45rem 0.85rem;
  border-radius: 999px;
  background: rgba(20, 24, 32, 0.88);
  backdrop-filter: blur(12px);
  color: #fff;
  font-size: 0.8rem;
  font-weight: 500;
  white-space: nowrap;
`
