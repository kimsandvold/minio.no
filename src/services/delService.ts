import { API_BASE } from '../lib/api'
import type { DesignConfig } from '../designer/types'
import { tilFlat, type AdapterConfig } from '../deler/slangeadapter'

/** Kjøp av 3D-printede deler – klientdel. Prisen settes av serveren (functions/src/api/del). */
export interface DelOrdre {
  antall: number
  spesifikasjon: string
  totalKr: number
  epost: string
  deler?: DesignConfig[]
}

async function kall<T>(sti: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API_BASE}/api/del/${sti}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || 'Noe gikk galt. Prøv igjen.')
  return data
}

export const startDelKjop = (deler: AdapterConfig[]) =>
  kall<{ redirectUrl: string }>('kjop', { deler: deler.map(tilFlat), maalt: true, returnOrigin: window.location.origin })

export const hentDelOrdre = (sessionId: string) => kall<{ betalt: boolean; ordre?: DelOrdre }>('status', { sessionId })
