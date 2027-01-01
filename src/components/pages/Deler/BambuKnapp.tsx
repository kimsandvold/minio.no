import { useState } from 'react'
import Icon from '../../shared/Icon'
import { Sekundaer } from '../Admin/AdminKort'
import { fraFlat } from '../../../deler/slangeadapter'

/** På mobil og nettbrett kan fila også deles (AirDrop, andre apper), ikke bare lastes ned. */
const kanDele = () =>
  matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [new File([''], 'a.3mf', { type: 'model/3mf' })] }))

/** Utskriftsfila for en del, til Bambu Studio. 3D-motoren hentes først ved klikk. */
export default function BambuKnapp({ config }: { config: Record<string, unknown> }) {
  const [status, settStatus] = useState<'klar' | 'lager' | 'feil'>('klar')
  const [deling] = useState(kanDele)
  // Fila venter her når nettleseren krever et nytt trykk for å dele den.
  const [ferdig, settFerdig] = useState<{ nokkel: string; fil: File } | null>(null)
  const nokkel = JSON.stringify(config)
  const venter = ferdig?.nokkel === nokkel ? ferdig.fil : null

  const hent = async (del: boolean) => {
    settStatus('lager')
    try {
      const { lagBambuFil, lastNedFil } = await import('../../../deler/bambu')
      const fil = venter ?? (await lagBambuFil(fraFlat(config)))
      if (!del) lastNedFil(fil)
      else {
        try {
          await navigator.share({ files: [fil] })
          settFerdig(null)
        } catch (e) {
          // Det tok for lang tid siden trykket. AbortError betyr bare at arket ble lukket.
          if ((e as Error).name === 'NotAllowedError') settFerdig({ nokkel, fil })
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
        {status === 'feil' ? 'Prøv igjen' : 'Last ned til Bambu Studio'}
      </Sekundaer>
      {deling && (
        <Sekundaer as="button" type="button" onClick={() => hent(true)} disabled={status === 'lager'}>
          {venter ? 'Fila er klar. Del den' : 'Del fila'}
        </Sekundaer>
      )}
    </>
  )
}
