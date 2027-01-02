import { useState } from 'react'
import Icon from '../../shared/Icon'
import { Sekundaer } from '../Admin/AdminKort'

interface Props {
  navn: string
  /** Lager fila. Tunge moduler hentes her, så de først lastes ved klikk. */
  lag: () => Promise<File>
  ikon?: 'faDownload' | 'faFilePdf'
  sperret?: boolean
}

/** Knapp som lager en fil i nettleseren og laster den ned. */
export default function FilKnapp({ navn, lag, ikon = 'faDownload', sperret }: Props) {
  const [status, settStatus] = useState<'klar' | 'lager' | 'feil'>('klar')
  const hent = async () => {
    settStatus('lager')
    try {
      const [fil, { lastNedFil }] = await Promise.all([lag(), import('../../../deler/bambu')])
      lastNedFil(fil)
      settStatus('klar')
    } catch (feil) {
      console.error(`Kunne ikke lage fila: ${navn}`, feil)
      settStatus('feil')
    }
  }
  return (
    <Sekundaer as="button" type="button" onClick={hent} disabled={sperret || status === 'lager'}>
      <Icon name={status === 'lager' ? 'faSpinner' : ikon} spin={status === 'lager'} />{' '}
      {status === 'feil' ? 'Det gikk ikke. Prøv igjen' : status === 'lager' ? 'Lager fila …' : navn}
    </Sekundaer>
  )
}
