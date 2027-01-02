import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { Sekundaer } from '../Admin/AdminKort'
import { utskriftsraad } from '../../../deler/utskrift'
import { fraFlat, lokkListe } from '../../../deler/slangeadapter'
import type { Utskriftsdel } from '../../../deler/bambu'

/** På mobil og nettbrett kan fila også deles (AirDrop, andre apper), ikke bare lastes ned. */
const kanDele = () =>
  matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [new File([''], 'a.3mf', { type: 'model/3mf' })] }))

/** Utskriftsfilene for en del, til Bambu Studio: svart adapter, og grønne blindlokk i egen fil. */
export default function BambuKnapp({ config }: { config: Record<string, unknown> }) {
  const c = fraFlat(config)
  const medLokk = lokkListe(c).length > 0
  return (
    <>
      <Filknapp config={config} hva="adapter" navn={medLokk ? 'Last ned adapteren (svart)' : 'Last ned til Bambu Studio'} />
      {medLokk && <Filknapp config={config} hva="lokk" navn="Last ned lokkene (grønn)" />}
      <Raad>
        Innstillingene ligger i fila: {utskriftsraad(c)} Velg «Åpne» i Bambu Studio. Importerer du
        fila i et åpent prosjekt, blir de borte.
      </Raad>
    </>
  )
}

/** 3D-motoren hentes først ved klikk. */
function Filknapp({ config, hva, navn }: { config: Record<string, unknown>; hva: Utskriftsdel; navn: string }) {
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
      const fil = venter ?? (await lagBambuFil(fraFlat(config), hva))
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
        {status === 'feil' ? 'Prøv igjen' : navn}
      </Sekundaer>
      {deling && (
        <Sekundaer as="button" type="button" onClick={() => hent(true)} disabled={status === 'lager'}>
          {venter ? 'Fila er klar. Del den' : 'Del fila'}
        </Sekundaer>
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
