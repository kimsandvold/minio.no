import { auth } from '../lib/firebase'
import { API_BASE } from '../lib/api'

/**
 * Hagepakken – fire byggeplaner til én pris. Klientdel.
 *
 * Pris og innhold her er bare til visning og speiler PAKKER i
 * functions/src/api/_lib/pakke.ts. Serveren avgjør pris, hvilke plasser som er
 * ledige, og låser opp planene.
 */
export type Plass = 'bord' | 'benk' | 'sofa' | 'kasse'

export const HAGEPAKKE_PRIS = 499

/** `fra`/`til`: laveste og høyeste pris når planen kjøpes alene. */
export const HAGEPAKKE: Array<{ plass: Plass; navn: string; tekst: string; fra: number; til: number; modeller: Array<{ id: string; navn: string; bilde: string }> }> = [
  { plass: 'sofa', navn: 'Sofa', tekst: 'Loungestol, toseter, treseter eller hjørnesofa.', fra: 199, til: 399, modeller: [{ id: 'hagesofa', navn: 'Hagesofa', bilde: '/images/products/hagesofa-3d.webp' }, { id: 'hjornesofa', navn: 'Hjørnesofa', bilde: '/images/products/hjornesofa-3d.webp' }] },
  { plass: 'bord', navn: 'Bord', tekst: 'Spisebord eller lavt sofabord.', fra: 149, til: 199, modeller: [{ id: 'hagebord', navn: 'Hagebord', bilde: '/images/products/hagebord-3d.webp' }] },
  { plass: 'benk', navn: 'Benk', tekst: 'Med eller uten rygg og armlener.', fra: 149, til: 249, modeller: [{ id: 'hagebenk', navn: 'Hagebenk', bilde: '/images/products/hagebenk-3d.webp' }] },
  { plass: 'kasse', navn: 'Putekasse', tekst: 'Tett lokk og plass til sofaputene.', fra: 149, til: 199, modeller: [{ id: 'putekasse', navn: 'Putekasse', bilde: '/images/products/putekasse-3d.webp' }] },
]

export const SPAR_FRA = HAGEPAKKE.reduce((s, p) => s + p.fra, 0) - HAGEPAKKE_PRIS
export const SPAR_TIL = HAGEPAKKE.reduce((s, p) => s + p.til, 0) - HAGEPAKKE_PRIS

export const plassFor = (templateId: string): Plass | undefined => HAGEPAKKE.find((p) => p.modeller.some((m) => m.id === templateId))?.plass

export interface KundePakke {
  id: string
  pakke: string
  navn: string
  plasser: Partial<Record<Plass, { prosjektId: string; templateId: string } | null>>
}

/** Har kunden en ledig plass for dette møbelet? */
export const harLedig = (pakker: KundePakke[], templateId: string): boolean => {
  const plass = plassFor(templateId)
  return !!plass && pakker.some((p) => p.plasser[plass] === null)
}

async function kall<T>(sti: string, body: Record<string, unknown>): Promise<T> {
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Du må være innlogget.')
  const res = await fetch(`${API_BASE}/api/pakke/${sti}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `Noe gikk galt (${res.status}). Prøv igjen.`)
  return data
}

/** Starter kortbetaling. Svarer med Stripe-lenken kunden sendes til. */
export const kjopHagepakke = () => kall<{ redirectUrl: string }>('kjop', { pakke: 'hagepakke', returnOrigin: window.location.origin })

/** Pakkene på kontoen. Med sessionId (retur fra Stripe) sjekkes betalingen først. */
export const hentPakker = (sessionId?: string) => kall<{ betalt?: boolean; pakker: KundePakke[] }>('status', { sessionId })

/** Låser opp byggeplanen for et lagret design med en ledig plass. */
export const brukHagepakke = (prosjektId: string) => kall<{ ok: true; tilgangskode: string }>('bruk', { prosjektId })
