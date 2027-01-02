import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { folgVare } from '../../../../services/lagerService'
import { behovFor, erLokk, type Plukk } from '../../../../deler/lager'
import { iDag, SLANGEADAPTER_STI, type AdapterConfig } from '../../../../deler/slangeadapter'
import { Card } from '../adminUi'
import LagerTeller from '../LagerTeller'
import { t } from '../adminTokens'

/** Hva som ble tatt fra hylla, hva som må skrives ut, og en teller for ekstra deler du lager samtidig. */
export default function PlukkPanel({ plukk, deler }: { plukk?: Plukk; deler: AdapterConfig[] }) {
  return (
    <Panel>
      {behovFor(deler).map(({ nr, antall }) => {
        const fra = plukk?.fraLager.find((l) => iDag(l.nr) === nr)?.antall ?? 0
        const lag = plukk ? plukk.skrivUt.find((l) => iDag(l.nr) === nr)?.antall ?? 0 : antall
        return (
          <li key={nr}>
            <div>
              {erLokk(nr) ? <b>{nr}</b> : <Link to={`${SLANGEADAPTER_STI}?nr=${nr}`}>{nr}</Link>}
              <span>{[fra && `Ta ${fra} fra lager`, lag && `Skriv ut ${lag}`].filter(Boolean).join(' · ')}</span>
            </div>
            <Paa nr={nr} />
          </li>
        )
      })}
      <li><span>Lager du flere enn kunden skal ha, legger du bare de ekstra på lager her.</span></li>
    </Panel>
  )
}

function Paa({ nr }: { nr: string }) {
  const [antall, settAntall] = useState<number | null>(null)
  const [feil, settFeil] = useState(false)
  useEffect(() => folgVare(nr, settAntall, () => settFeil(true)), [nr])
  if (feil) return <span>Kunne ikke hente lageret</span>
  return antall === null ? null : <label><span>På lager nå</span><LagerTeller nr={nr} antall={antall} /></label>
}

const Panel = styled(Card).attrs({ as: 'ul' })`
  list-style: none;
  margin: 1rem 0;
  padding: 0.3rem 1rem;

  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; padding: 0.6rem 0; }
  li + li { border-top: 1px solid ${t.kantSvak}; }
  li > div:first-child { display: grid; gap: 0.1rem; }
  b, a { font-size: 0.92rem; font-weight: 600; color: ${t.blekk}; overflow-wrap: anywhere; }
  span { font-size: 0.84rem; color: ${t.dempet}; }
  label { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
`
