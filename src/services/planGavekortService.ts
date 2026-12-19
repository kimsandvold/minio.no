import { auth } from '../lib/firebase'
import { API_BASE } from '../lib/api'

/**
 * Gavekort på byggeplaner og gavekortsaldo – klientdel.
 *
 * Alt avgjøres på serveren (functions/src/api/gavekort/*, kreditt/*): koden
 * lages der, kortet utstedes først når betalingen er bekreftet, og saldoen
 * kan bare brukes gjennom kjøpsflyten. Nettleseren ser aldri mer enn kortet
 * den har koden til.
 *
 * Ikke det samme som gavekortet på minneskilt (gavekortService.ts), som
 * gjelder ett bestemt fysisk produkt og faktureres.
 */

export interface PlanGavekort {
  kode: string
  belop: number
  fra: string
  til: string
  hilsen: string
  status: 'aktiv' | 'innlost'
  /** ÅÅÅÅ-MM-DD */
  gyldigTil: string
  utlopt: boolean
}

/** Beløpene giveren kan velge med ett trykk. Eget beløp: 100–5 000 kr. */
export const GAVE_BELOP = [349, 499, 990] as const
export const BELOP_MIN = 100
export const BELOP_MAX = 5000

/** innlogget: true = krever innlogging, 'hvis' = sender den bare hvis brukeren er logget inn. */
async function kall<T>(sti: string, body: Record<string, unknown>, innlogget: boolean | 'hvis' = false): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (innlogget) {
    const token = await auth.currentUser?.getIdToken().catch(() => undefined)
    if (!token && innlogget === true) throw new Error('Du må være innlogget.')
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(`${API_BASE}/api/${sti}`, { method: 'POST', headers, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw Object.assign(new Error(data.error || `Noe gikk galt (${res.status}). Prøv igjen.`), { status: res.status })
  return data
}

/** Starter kortbetaling. Svarer med Stripe-lenken giveren sendes til. */
export function startGavekortKjop(g: { belop: number; fra: string; til: string; hilsen: string }) {
  // Innlogget giver: kortet lagres også under Min profil.
  return kall<{ redirectUrl: string }>('gavekort/kjop', { ...g, returnOrigin: window.location.origin }, 'hvis')
}

/** Sender gavekortet på nytt til e-posten det ble betalt med. */
export async function sendGavekortEpost(sessionId: string): Promise<string> {
  const r = await kall<{ sendtTil: string }>('gavekort/send', { sessionId })
  return r.sendtTil
}

export interface MittGavekort extends PlanGavekort {
  sessionId: string
  kjoptMs: number
}

/** Gavekort den innloggede brukeren har kjøpt (gitt bort). */
export async function hentMineGavekort(): Promise<MittGavekort[]> {
  const r = await kall<{ kort: MittGavekort[] }>('gavekort/mine', {}, true)
  return r.kort
}

export function hentGavekortKvittering(sessionId: string) {
  return kall<{ betalt: boolean; state?: string; kort?: PlanGavekort; innlosUrl?: string }>('gavekort/status', { sessionId })
}

export function visPlanGavekort(kode: string) {
  return kall<{ kort: PlanGavekort }>('gavekort/vis', { kode })
}

export function innlosPlanGavekort(kode: string) {
  return kall<{ ok: true; alleredeInnlost: boolean; belop: number; saldo: number; kort: PlanGavekort }>('gavekort/innlos', { kode }, true)
}

export async function hentKreditt(): Promise<number> {
  const r = await kall<{ saldo: number }>('kreditt/status', {}, true)
  return r.saldo
}

/** Uten 0/O og 1/I/L – samme alfabet som serveren bruker. */
export const rensGavekode = (raa: string) => raa.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8)
export const visGavekode = (k: string) => (k.length > 4 ? `${k.slice(0, 4)}-${k.slice(4)}` : k)
export const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
export const datoTekst = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })

export const innlosLenke = (kode: string) => `${window.location.origin}/gavekort/los-inn?kode=${visGavekode(kode)}`

/** Melding giveren kan sende fra sin egen telefon – siden sender ingenting selv. */
export function delingstekst(k: Pick<PlanGavekort, 'kode' | 'belop' | 'til' | 'fra' | 'hilsen'>): string {
  return [
    k.til ? `Hei ${k.til}!` : 'Hei!',
    '',
    k.hilsen || `Du har fått et gavekort på ${kr(k.belop)} til byggeplaner hos Minio.`,
    '',
    `Gavekort: ${kr(k.belop)} til byggeplaner på minio.no`,
    `Løs det inn her: ${innlosLenke(k.kode)}`,
    `Gavekode: ${visGavekode(k.kode)}`,
    '',
    `Hilsen ${k.fra}`,
  ].join('\n')
}
