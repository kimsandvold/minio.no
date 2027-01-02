import { useCallback, useState } from 'react'
import { samle } from './bestilling'
import { fraFlat, tilFlat, type AdapterConfig } from './slangeadapter'

const NOKKEL = 'minio-deler'

function les(): AdapterConfig[] {
  try {
    const raa: unknown = JSON.parse(localStorage.getItem(NOKKEL) ?? '[]')
    return Array.isArray(raa) ? raa.filter((r) => r && typeof r === 'object').map((r) => fraFlat(r as Record<string, unknown>)) : []
  } catch {
    return []
  }
}

/** Privat modus og full lagring skal ikke stoppe kjøpet; da lever lista bare til siden lukkes. */
function skriv(deler: AdapterConfig[]): void {
  try {
    if (deler.length) localStorage.setItem(NOKKEL, JSON.stringify(deler.map(tilFlat)))
    else localStorage.removeItem(NOKKEL)
  } catch { /* se over */ }
}

/** Etter betaling. */
export const tomBestilling = () => skriv([])

/** Adapterne kunden har lagt til. Ligger i nettleseren til de er betalt. */
export function useBestilling() {
  const [deler, settDeler] = useState(les)
  const endre = useCallback((nye: AdapterConfig[]) => {
    const samlet = samle(nye)
    skriv(samlet)
    settDeler(samlet)
  }, [])
  return [deler, endre] as const
}
