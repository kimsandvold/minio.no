import { useEffect, useState } from 'react'
import { hentOffentligeByggepriser } from '../services/byggeinnstillingerService'
import type { OffentligByggepris } from '../utils/byggekalkyle'
import { erPrerender } from '../utils/naa'

/**
 * Byggepriser og kampanjer fra /admin/byggetid. `null` mens de hentes – da
 * skal ingen byggepris vises. Feiler hentingen, gjelder malenes eget oppsett.
 * Hentes ikke under prerender: en kampanje skal ikke fryses i statisk HTML.
 */
export function useByggepriser(): Record<string, OffentligByggepris> | null {
  const [priser, settPriser] = useState<Record<string, OffentligByggepris> | null>(null)
  useEffect(() => {
    if (erPrerender()) return
    let aktiv = true
    hentOffentligeByggepriser().catch(() => ({})).then((p) => { if (aktiv) settPriser(p) })
    return () => { aktiv = false }
  }, [])
  return priser
}
