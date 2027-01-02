import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { endreLager, fjernVare, folgLager } from '../../../services/lagerService'
import { lesVare, type Linje } from '../../../deler/lager'
import { STANDARD, varenummer, SLANGEADAPTER_STI } from '../../../deler/slangeadapter'
import { AdminPageHead, Card, Empty, LasterListe } from './adminUi'
import { Primaer } from './AdminKort'
import LagerTeller from './LagerTeller'
import { bp, t } from './adminTokens'

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

/** Ferdig utskrevne deler på hylla. Nettsalg trekkes fra automatisk når kunden har betalt. */
export default function AdminLagerPage() {
  const [varer, settVarer] = useState<Linje[] | null>(null)
  const [feil, settFeil] = useState(false)
  useEffect(() => folgLager(settVarer, () => settFeil(true)), [])

  return (
    <>
      <AdminPageHead title="Lager" subtitle="Deler du har skrevet ut og har liggende. Når noen kjøper på nettet, trekkes de fra her." />
      {feil ? (
        <Melding role="alert"><Icon name="faExclamationTriangle" /> Kunne ikke hente lageret. Last siden på nytt.</Melding>
      ) : varer ? <Lagerliste varer={varer} /> : <LasterListe />}
    </>
  )
}

export function Lagerliste({ varer }: { varer: Linje[] }) {
  const [params] = useSearchParams()
  const [nr, settNr] = useState(params.get('nr') ?? '')
  const [antall, settAntall] = useState('1')
  const [svar, settSvar] = useState<{ ok: boolean; tekst: string } | null>(null)
  const [lagrer, settLagrer] = useState(false)
  const funnet = lesVare(nr)
  const n = Number(antall)

  const leggTil = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!funnet) return settSvar({ ok: false, tekst: `Finner ikke varenummeret. Det står på delen, og ser ut som ${varenummer(STANDARD)}.` })
    if (!Number.isInteger(n) || n < 1) return settSvar({ ok: false, tekst: 'Skriv hvor mange du legger på lager.' })
    settLagrer(true)
    try {
      await endreLager(funnet.nr, (naa) => naa + n)
      settSvar({ ok: true, tekst: `La til ${n} × ${funnet.nr}.` })
      settNr('')
      settAntall('1')
    } catch {
      settSvar({ ok: false, tekst: 'Ble ikke lagret. Prøv igjen.' })
    }
    settLagrer(false)
  }

  const verdi = varer.reduce((sum, v) => sum + v.antall * (lesVare(v.nr)?.kr ?? 0), 0)
  const stk = varer.reduce((sum, v) => sum + v.antall, 0)

  return (
    <>
      <Skjema as="form" onSubmit={leggTil} noValidate>
        <label>
          <span>Varenummer</span>
          <input value={nr} placeholder={varenummer(STANDARD)} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => { settNr(e.target.value); settSvar(null) }} />
        </label>
        <label>
          <span>Antall</span>
          <input inputMode="numeric" value={antall} onChange={(e) => { settAntall(e.target.value.replace(/\D/g, '')); settSvar(null) }} />
        </label>
        <Primaer as="button" type="submit" disabled={lagrer}><Icon name="faPlus" /> Legg på lager</Primaer>
        <p role="status" data-feil={svar?.ok === false}>{svar?.tekst ?? (funnet ? `${funnet.navn} · ${kr(funnet.kr)}` : '')}</p>
      </Skjema>

      {varer.length === 0 ? (
        <Empty>Ingenting på lager ennå. Skriv inn nummeret som er gravert på delen.</Empty>
      ) : (
        <>
          <Sum>{stk} {stk === 1 ? 'del' : 'deler'} på lager, verdt {kr(verdi)} til vanlig pris.</Sum>
          <Liste>
            {varer.map((v) => {
              const vare = lesVare(v.nr)
              return (
                <li key={v.nr} data-tom={v.antall === 0}>
                  <div>
                    {vare?.adapter ? <Link to={`${SLANGEADAPTER_STI}?nr=${v.nr}`}>{v.nr}</Link> : <b>{v.nr}</b>}
                    <span>{vare ? `${vare.navn} · ${kr(vare.kr)}` : 'Ukjent varenummer'}</span>
                  </div>
                  {v.antall === 0 && <Fjern type="button" onClick={() => void fjernVare(v.nr)}>Fjern fra lista</Fjern>}
                  <LagerTeller nr={v.nr} antall={v.antall} />
                </li>
              )
            })}
          </Liste>
        </>
      )}
    </>
  )
}

const Melding = styled(Card)`
  padding: 1rem 1.1rem;
  color: ${t.fare};
`

const Skjema = styled(Card)`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.9rem 1rem;
  padding: 1.1rem;
  margin-bottom: 1rem;

  label { display: grid; gap: 0.35rem; font-size: 0.82rem; font-weight: 600; color: ${t.dempet}; }
  label:first-child { flex: 1 1 240px; }
  input {
    box-sizing: border-box;
    width: 100%;
    height: 44px;
    padding: 0 0.75rem;
    border: 1px solid ${t.kant};
    border-radius: ${t.radiusLiten};
    background: ${t.flate};
    color: ${t.blekk};
    font: inherit;
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
  }
  label:nth-child(2) input { width: 90px; }
  input:focus-visible { outline: 2px solid ${t.aksent}; outline-offset: 1px; }
  p { flex-basis: 100%; min-height: 1.3em; margin: 0; font-size: 0.86rem; color: ${t.dempet}; }
  p[data-feil='true'] { color: ${t.fare}; }
`

const Sum = styled.p`
  margin: 0 0 0.6rem;
  font-size: 0.9rem;
  color: ${t.dempet};
`

const Liste = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  background: ${t.flate};
  border: 1px solid ${t.kant};
  border-radius: ${t.radius};

  li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; padding: 0.8rem 1.1rem; }
  li + li { border-top: 1px solid ${t.kantSvak}; }
  li > div:first-child { flex: 1 1 240px; display: grid; gap: 0.15rem; }
  a, b { font-size: 0.95rem; font-weight: 600; color: ${t.blekk}; overflow-wrap: anywhere; }
  span { font-size: 0.82rem; color: ${t.dempet}; }
  li[data-tom='true'] a, li[data-tom='true'] b { color: ${t.dempet}; }
`

const Fjern = styled.button`
  min-height: 40px;
  padding: 0 0.5rem;
  border: 0;
  background: none;
  color: ${t.dempet};
  font: inherit;
  font-size: 0.84rem;
  text-decoration: underline;
  cursor: pointer;
  @media (max-width: ${bp.smal}) { min-height: 44px; }
`
