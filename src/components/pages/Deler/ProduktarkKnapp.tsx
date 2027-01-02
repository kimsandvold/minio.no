import FilKnapp from './FilKnapp'
import { trackEvent } from '../../../utils/analytics'
import { varenummer, type AdapterConfig } from '../../../deler/slangeadapter'

/** Laster ned produktarket: én side per adapter. */
export default function ProduktarkKnapp({ deler, sperret }: { deler: AdapterConfig[]; sperret?: boolean }) {
  const lag = async () => {
    const fil = await (await import('../../../deler/produktark')).lagProduktark(deler)
    trackEvent('del_produktark', 'deler', deler.map(varenummer).join(' '))
    return fil
  }
  return <FilKnapp navn="Last ned produktark (PDF)" ikon="faFilePdf" lag={lag} sperret={sperret} />
}
