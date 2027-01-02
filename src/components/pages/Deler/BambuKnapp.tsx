import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { Sekundaer } from '../Admin/AdminKort'
import { UTSKRIFTSRAAD } from '../../../deler/utskrift'
import { behovFor, erLokk, type Linje } from '../../../deler/lager'
import { tilFlat, type AdapterConfig } from '../../../deler/slangeadapter'
import type { Utskriftsdel, Utskriftsfil } from '../../../deler/bambu'

/** På mobil og nettbrett kan fila også deles (AirDrop, andre apper), ikke bare lastes ned. */
const kanDele = () =>
  matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [new File([''], 'a.3mf', { type: 'model/3mf' })] }))

interface Props {
  deler: AdapterConfig[]
  /** Bare det som ikke fantes på lager. Uten den: alt i bestillingen. */
  skrivUt?: Linje[]
  /** Skiller filene fra hverandre når flere ordrer lastes ned. */
  merke?: string
}

/** Utskriftsfilene til Bambu Studio: alt det svarte i én fil, og alt det grønne i en annen. */
export default function BambuKnapp({ deler, skrivUt, merke }: Props) {
  const jobb = skrivUt ?? behovFor(deler)
  const antall = (lokk: boolean) => jobb.filter((l) => erLokk(l.nr) === lokk).reduce((n, l) => n + l.antall, 0)
  const svarte = antall(false)
  const gronne = antall(true)
  const stk = (n: number) => `${n} ${n === 1 ? 'del' : 'deler'}`
  if (!svarte && !gronne) return <Raad>Alt ligger på lager. Det er ingenting å skrive ut.</Raad>
  return (
    <>
      {svarte > 0 && <Filknapp deler={deler} jobb={jobb} merke={merke} hva="adapter" navn={`Last ned svart (${stk(svarte)})`} />}
      {gronne > 0 && <Filknapp deler={deler} jobb={jobb} merke={merke} hva="lokk" navn={`Last ned grønn (${stk(gronne)})`} />}
      <Raad>
        Innstillingene ligger i fila: {UTSKRIFTSRAAD} Velg «Åpne» i Bambu Studio. Importerer du
        fila i et åpent prosjekt, blir de borte.
      </Raad>
    </>
  )
}

/** 3D-motoren hentes først ved klikk. */
function Filknapp({ deler, jobb, hva, navn, merke }: { deler: AdapterConfig[]; jobb: Linje[]; hva: Utskriftsdel; navn: string; merke?: string }) {
  const [status, settStatus] = useState<'klar' | 'lager' | 'feil'>('klar')
  const [deling] = useState(kanDele)
  // Husker fila: nettleseren kan kreve et nytt trykk for å dele den.
  const [ferdig, settFerdig] = useState<(Utskriftsfil & { nokkel: string; venter: boolean }) | null>(null)
  const nokkel = JSON.stringify([deler.map(tilFlat), jobb])
  const laget = ferdig?.nokkel === nokkel ? ferdig : null

  const hent = async (del: boolean) => {
    settStatus('lager')
    try {
      const { lagBambuFil, lastNedFil } = await import('../../../deler/bambu')
      const f = laget ?? { ...(await lagBambuFil(deler, jobb, hva, merke)), nokkel, venter: false }
      settFerdig({ ...f, venter: false })
      if (!del) lastNedFil(f.fil)
      else {
        try {
          await navigator.share({ files: [f.fil] })
        } catch (e) {
          // Det tok for lang tid siden trykket. AbortError betyr bare at arket ble lukket.
          if ((e as Error).name === 'NotAllowedError') settFerdig({ ...f, venter: true })
          else if ((e as Error).name !== 'AbortError') throw e
        }
      }
      settStatus('klar')
    } catch (feil) {
      console.error('Kunne ikke lage utskriftsfila', feil)
      settStatus('feil')
    }
  }

  return (
    <>
      <Sekundaer as="button" type="button" onClick={() => hent(false)} disabled={status === 'lager'}>
        <Icon name={status === 'lager' ? 'faSpinner' : 'faDownload'} spin={status === 'lager'} />{' '}
        {status === 'feil' ? 'Prøv igjen' : navn}
      </Sekundaer>
      {deling && (
        <Sekundaer as="button" type="button" onClick={() => hent(true)} disabled={status === 'lager'}>
          {laget?.venter ? 'Fila er klar. Del den' : hva === 'lokk' ? 'Del grønn fil' : 'Del svart fil'}
        </Sekundaer>
      )}
      {laget && laget.plater > 1 && (
        <Raad role="status">
          <b>{hva === 'lokk' ? 'Den grønne' : 'Den svarte'} fila trenger {laget.plater} plater.</b> Trykk A i Bambu Studio når den er åpnet, så fordeles delene.
        </Raad>
      )}
    </>
  )
}

const Raad = styled.small`
  /* Under alle knappene i raden. */
  order: 1;
  flex-basis: 100%;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.inkMuted};
`
