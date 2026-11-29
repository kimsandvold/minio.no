import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { hentSalg, LEVERANDOR_NAVN, produktNavn, VARE_NAVN, type Salg, type SalgLeverandor } from '../../../services/salgService'
import { AdminPageHead, Card, Empty, LasterListe, Stat, StatGrid, Tab, Tabs } from './adminUi'
import { bp, t } from './adminTokens'

/**
 * Salg av digitale produkter (byggeplaner, søknadshefter, ferdigdesign) på
 * tvers av betalingsveier. Leser `salg`-reskontroen serveren fører ved hvert
 * gjennomførte kjøp – se api/_lib/salg.ts for når noe regnes som et salg.
 */

const kr = (n: number) => `${Math.round(n).toLocaleString('nb-NO')} kr`
const DAG = 86_400_000
const dato = (s: Salg) => s.createdAt?.toDate?.() ?? null
const dagStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

type Periode = '30' | '90' | '365' | 'alle'
const PERIODER: Array<{ id: Periode; navn: string }> = [
  { id: '30', navn: '30 dager' },
  { id: '90', navn: '90 dager' },
  { id: '365', navn: '12 mnd' },
  { id: 'alle', navn: 'Alt' },
]

export default function AdminSalgPage() {
  const [salg, setSalg] = useState<Salg[]>([])
  const [laster, setLaster] = useState(true)
  const [feil, setFeil] = useState('')
  const [periode, setPeriode] = useState<Periode>('30')
  const [leverandor, setLeverandor] = useState<SalgLeverandor | 'alle'>('alle')
  const [produkt, setProdukt] = useState('alle')
  const [sok, setSok] = useState('')

  useEffect(() => {
    hentSalg()
      .then(setSalg)
      .catch((e) => setFeil(e instanceof Error ? e.message : 'Kunne ikke hente salg'))
      .finally(() => setLaster(false))
  }, [])

  // Fast «nå» for denne visningen (ren render – ikke Date.now() hver gang).
  const [naa] = useState(() => Date.now())
  const iDag = dagStart(new Date(naa))

  const kpi = useMemo(() => {
    const sum = (l: Salg[]) => l.reduce((a, s) => a + (s.belopKr || 0), 0)
    const siden = (ms: number) => salg.filter((s) => (dato(s)?.getTime() ?? 0) >= ms)
    const d30 = siden(naa - 30 * DAG)
    return {
      iDag: sum(siden(iDag)),
      antallIDag: siden(iDag).length,
      d30: sum(d30),
      antall30: d30.length,
      totalt: sum(salg),
      antall: salg.length,
      snitt: salg.length ? sum(salg) / salg.length : 0,
    }
  }, [salg, naa, iDag])

  // Omsetning per dag, siste 30 dager (eldst til venstre).
  const dager = useMemo(() => {
    const liste = Array.from({ length: 30 }, (_, i) => ({ t: iDag - (29 - i) * DAG, kr: 0, n: 0 }))
    for (const s of salg) {
      const d = dato(s)
      if (!d) continue
      const idx = 29 - Math.round((iDag - dagStart(d)) / DAG)
      if (idx >= 0 && idx < 30) {
        liste[idx].kr += s.belopKr || 0
        liste[idx].n += 1
      }
    }
    return liste
  }, [salg, iDag])

  const filtrert = useMemo(() => {
    const fra = periode === 'alle' ? 0 : naa - Number(periode) * DAG
    const q = sok.trim().toLowerCase()
    return salg.filter((s) => {
      if ((dato(s)?.getTime() ?? 0) < fra) return false
      if (leverandor !== 'alle' && s.leverandor !== leverandor) return false
      if (produkt !== 'alle' && s.templateId !== produkt) return false
      if (q && !`${s.designNavn} ${s.epost} ${s.ferdigNavn ?? ''} ${produktNavn(s.templateId)}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [salg, periode, leverandor, produkt, sok, naa])

  const gruppert = (nokkel: (s: Salg) => string | null) => {
    const m = new Map<string, { kr: number; n: number }>()
    for (const s of filtrert) {
      const k = nokkel(s)
      if (!k) continue
      const v = m.get(k) ?? { kr: 0, n: 0 }
      v.kr += s.belopKr || 0
      v.n += 1
      m.set(k, v)
    }
    return [...m.entries()].sort((a, b) => b[1].kr - a[1].kr)
  }
  const perProdukt = gruppert((s) => produktNavn(s.templateId))
  const perLeverandor = gruppert((s) => LEVERANDOR_NAVN[s.leverandor] ?? s.leverandor)
  const perFerdig = gruppert((s) => s.ferdigNavn ?? s.ferdigDesignId)
  const produkter = [...new Set(salg.map((s) => s.templateId))].sort()

  const eksporterCsv = () => {
    const rader = [
      ['Dato', 'Produkt', 'Design', 'Ferdigdesign', 'Vare', 'Beløp (kr)', 'Leverandør', 'Referanse', 'Kunde-e-post', 'Prosjekt-id'],
      ...filtrert.map((s) => [
        dato(s)?.toISOString() ?? '',
        produktNavn(s.templateId),
        s.designNavn,
        s.ferdigNavn ?? '',
        VARE_NAVN[s.vare] ?? s.vare,
        String(s.belopKr),
        LEVERANDOR_NAVN[s.leverandor] ?? s.leverandor,
        s.referanse,
        s.epost,
        s.prosjektId,
      ]),
    ]
    const csv = rader.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `minio-salg-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <AdminPageHead
        title="Salg"
        subtitle="Digitale produkter – byggeplaner, søknadshefter og ferdigdesign – på tvers av Vipps, kort og manuelle salg."
        actions={
          <CsvKnapp type="button" onClick={eksporterCsv} disabled={!filtrert.length}>
            <Icon name="faDownload" /> Eksporter CSV
          </CsvKnapp>
        }
      />

      {laster ? (
        <LasterListe antall={4} />
      ) : feil ? (
        <Empty>
          <h2>Kunne ikke hente salg</h2>
          <p>{feil}. Sjekk at Firestore-reglene for «salg» er publisert.</p>
        </Empty>
      ) : (
        <>
          <StatGrid>
            <Stat label="Omsetning i dag" value={kr(kpi.iDag)} under={`${kpi.antallIDag} salg`} />
            <Stat label="Siste 30 dager" value={kr(kpi.d30)} under={`${kpi.antall30} salg`} />
            <Stat label="Totalt" value={kr(kpi.totalt)} under={`${kpi.antall} salg`} />
            <Stat label="Snittordre" value={kr(kpi.snitt)} />
          </StatGrid>

          <Panel>
            <PanelHead><h2>Omsetning per dag</h2><span>Siste 30 dager</span></PanelHead>
            <Diagram dager={dager} />
          </Panel>

          <Tre>
            <Fordeling tittel="Per produkt" rader={perProdukt} />
            <Fordeling tittel="Per betalingsvei" rader={perLeverandor} />
            <Fordeling tittel="Topp ferdigdesign" rader={perFerdig.slice(0, 8)} tom="Ingen ferdigdesign solgt i perioden." />
          </Tre>

          <Tabs>
            {PERIODER.map((p) => (
              <Tab key={p.id} $active={periode === p.id} onClick={() => setPeriode(p.id)}>{p.navn}</Tab>
            ))}
          </Tabs>
          <Filtre>
            <select value={leverandor} onChange={(e) => setLeverandor(e.target.value as SalgLeverandor | 'alle')} aria-label="Betalingsvei">
              <option value="alle">Alle betalingsveier</option>
              {(Object.keys(LEVERANDOR_NAVN) as SalgLeverandor[]).map((l) => <option key={l} value={l}>{LEVERANDOR_NAVN[l]}</option>)}
            </select>
            <select value={produkt} onChange={(e) => setProdukt(e.target.value)} aria-label="Produkt">
              <option value="alle">Alle produkter</option>
              {produkter.map((p) => <option key={p} value={p}>{produktNavn(p)}</option>)}
            </select>
            <input type="search" placeholder="Søk design eller e-post …" value={sok} onChange={(e) => setSok(e.target.value)} />
            <Sum>{filtrert.length} salg · <b>{kr(filtrert.reduce((a, s) => a + (s.belopKr || 0), 0))}</b></Sum>
          </Filtre>

          {filtrert.length === 0 ? (
            <Empty>
              <h2>Ingen salg her ennå</h2>
              <p>Salg dukker opp automatisk når en betaling er gjennomført eller en manuell kode løses inn.</p>
            </Empty>
          ) : (
            <Tabell>
              <table>
                <thead>
                  <tr><th>Dato</th><th>Produkt</th><th>Design</th><th>Vare</th><th className="h">Beløp</th><th>Betaling</th><th>Kunde</th></tr>
                </thead>
                <tbody>
                  {filtrert.map((s) => (
                    <tr key={s.id}>
                      <td className="d">{dato(s)?.toLocaleString('nb-NO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) ?? '–'}</td>
                      <td>{produktNavn(s.templateId)}</td>
                      <td>
                        <strong>{s.designNavn || '–'}</strong>
                        {s.ferdigNavn && <Merke>Ferdigdesign: {s.ferdigNavn}</Merke>}
                      </td>
                      <td>{VARE_NAVN[s.vare] ?? s.vare}</td>
                      <td className="h"><b>{kr(s.belopKr)}</b></td>
                      <td><Lev $l={s.leverandor}>{LEVERANDOR_NAVN[s.leverandor] ?? s.leverandor}</Lev></td>
                      <td className="e">{s.epost ? <a href={`mailto:${s.epost}`}>{s.epost}</a> : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Tabell>
          )}
        </>
      )}
    </>
  )
}

function Diagram({ dager }: { dager: Array<{ t: number; kr: number; n: number }> }) {
  const maks = Math.max(1, ...dager.map((d) => d.kr))
  const B = 600
  const H = 150
  const bw = B / dager.length
  return (
    <DiagramBoks>
      <svg viewBox={`0 0 ${B} ${H + 18}`} role="img" aria-label="Omsetning per dag siste 30 dager" preserveAspectRatio="none">
        <line x1="0" y1={H} x2={B} y2={H} stroke={t.kant} />
        {dager.map((d, i) => {
          const h = (d.kr / maks) * (H - 8)
          return (
            <g key={d.t}>
              <rect x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={Math.max(h, d.kr ? 2 : 0)} rx="2" fill={t.aksent} opacity={d.kr ? 0.9 : 0}>
                <title>{`${new Date(d.t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })}: ${kr(d.kr)} (${d.n} salg)`}</title>
              </rect>
              {i % 5 === 0 && (
                <text x={i * bw + bw / 2} y={H + 14} textAnchor="middle" fontSize="10" fill={t.svak}>
                  {new Date(d.t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <Topp>Maks {kr(maks)}/dag</Topp>
    </DiagramBoks>
  )
}

function Fordeling({ tittel, rader, tom = 'Ingen salg i perioden.' }: { tittel: string; rader: Array<[string, { kr: number; n: number }]>; tom?: string }) {
  const maks = Math.max(1, ...rader.map(([, v]) => v.kr))
  return (
    <Panel>
      <PanelHead><h2>{tittel}</h2></PanelHead>
      {rader.length === 0 ? (
        <Tom>{tom}</Tom>
      ) : (
        <Bars>
          {rader.map(([navn, v]) => (
            <li key={navn}>
              <div><span>{navn}</span><b>{kr(v.kr)}</b></div>
              <i><em style={{ width: `${(v.kr / maks) * 100}%` }} /></i>
              <small>{v.n} salg</small>
            </li>
          ))}
        </Bars>
      )}
    </Panel>
  )
}

const CsvKnapp = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.95rem;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusLiten};
  background: ${t.flate};
  color: ${t.blekk};
  font-family: inherit;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
  &:hover:not(:disabled) { border-color: ${t.blekk}; }
  &:disabled { opacity: 0.5; cursor: default; }
`

const Panel = styled(Card)`
  padding: 1rem 1.1rem 1.1rem;
  margin-bottom: 1rem;
`

const PanelHead = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.8rem;
  h2 { margin: 0; font-size: 0.98rem; font-weight: 700; color: ${t.blekk}; }
  span { font-size: 0.8rem; color: ${t.svak}; }
`

const DiagramBoks = styled.div`
  position: relative;
  svg { display: block; width: 100%; height: 180px; }
`

const Topp = styled.span`
  position: absolute;
  top: 0;
  right: 0;
  font-size: 0.74rem;
  color: ${t.svak};
`

const Tre = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  @media (max-width: ${bp.mobil}) { grid-template-columns: 1fr; gap: 0; }
`

const Bars = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  li > div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.85rem; color: ${t.blekk}; }
  li span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  i { display: block; height: 6px; margin: 0.3rem 0 0.15rem; border-radius: 999px; background: ${t.senket}; overflow: hidden; }
  em { display: block; height: 100%; border-radius: 999px; background: ${t.aksent}; }
  small { font-size: 0.74rem; color: ${t.svak}; }
`

const Tom = styled.p`
  margin: 0;
  font-size: 0.85rem;
  color: ${t.svak};
`

const Filtre = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.9rem;
  select, input {
    height: 38px;
    padding: 0 0.7rem;
    border: 1px solid ${t.kant};
    border-radius: ${t.radiusLiten};
    background: ${t.flate};
    color: ${t.blekk};
    font-family: inherit;
    font-size: 0.85rem;
  }
  input { flex: 1; min-width: 180px; }
`

const Sum = styled.span`
  margin-left: auto;
  font-size: 0.85rem;
  color: ${t.dempet};
  b { color: ${t.blekk}; }
`

const Tabell = styled(Card)`
  overflow-x: auto;
  table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  th { text-align: left; padding: 0.7rem 0.9rem; font-size: 0.74rem; font-weight: 600; color: ${t.dempet}; border-bottom: 1px solid ${t.kant}; white-space: nowrap; }
  td { padding: 0.7rem 0.9rem; border-bottom: 1px solid ${t.kantSvak}; color: ${t.blekk}; vertical-align: top; }
  tr:last-child td { border-bottom: none; }
  .h { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .d { white-space: nowrap; color: ${t.dempet}; }
  .e a { color: ${t.blekk}; }
  strong { font-weight: 600; }
`

const Merke = styled.span`
  display: block;
  margin-top: 0.15rem;
  font-size: 0.74rem;
  color: ${t.aksent};
`

const Lev = styled.span<{ $l: SalgLeverandor }>`
  display: inline-block;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
  color: ${({ $l }) => ($l === 'manuell' ? t.venter : $l === 'stripe' ? t.blekk : t.aksent)};
  background: ${({ $l }) => ($l === 'manuell' ? t.venterSvak : $l === 'stripe' ? t.senket : t.aksentSvak)};
`
