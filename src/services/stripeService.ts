import { auth } from '../lib/firebase'
import { API_BASE } from '../lib/api'
import type { DesignerProsjekt, Vare } from '../types/designerProsjekt'

/**
 * Stripe (kortbetaling) – klientdel. Klargjort, men av til VITE_STRIPE_ENABLED=1
 * (og STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET på serveren). Speiler
 * vippsService: serveren oppretter Checkout-økten, vi sender kunden dit, og
 * ved retur (?stripe=<prosjektId>&session=…) sjekkes status.
 */


export type Betalingsleverandor = 'vipps' | 'stripe'

/**
 * Hvilke betalingsveier som er påslått i denne bunten. Vipps er alltid med
 * (lanseringsmodus styres som før i DesignerPage); Stripe kun når flagget er satt.
 */
export function betalingsleverandorer(): Betalingsleverandor[] {
  return import.meta.env.VITE_STRIPE_ENABLED === '1' ? ['vipps', 'stripe'] : ['vipps']
}

export const stripeAktiv = (): boolean => betalingsleverandorer().includes('stripe')

async function kall<T>(sti: string, body: Record<string, unknown>): Promise<T> {
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Du må være innlogget.')
  const res = await fetch(`${API_BASE}/api/stripe/${sti}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `Serverfeil (${res.status})`)
  return data
}

export interface StripeResultat {
  ok: boolean
  redirectUrl?: string
  message: string
  /** Gavekortsaldoen dekket hele prisen – planen er låst opp uten kortbetaling. */
  betaltMedKreditt?: boolean
  tilgangskode?: string
}

/**
 * Starter kortbetaling. Ved suksess: window.location.href = redirectUrl.
 * Med `brukKreditt` trekkes gavekortsaldoen først; dekker den alt, kommer
 * svaret tilbake som betaltMedKreditt uten noen redirect.
 */
export async function startStripeBetaling(prosjekt: DesignerProsjekt, vare: Vare | 'bundle' = 'plan', brukKreditt = false): Promise<StripeResultat> {
  try {
    const data = await kall<{ redirectUrl: string | null; alleredeBetalt: boolean; betaltMedKreditt?: boolean; tilgangskode?: string }>('create', {
      prosjektId: prosjekt.id,
      returnOrigin: window.location.origin,
      vare,
      brukKreditt,
    })
    if (data.betaltMedKreditt) return { ok: true, betaltMedKreditt: true, tilgangskode: data.tilgangskode, message: 'Betalt med gavekort – byggeplanen er låst opp!' }
    if (data.alleredeBetalt) return { ok: true, message: 'Denne leveransen er allerede betalt.' }
    if (!data.redirectUrl) return { ok: false, message: 'Kunne ikke starte betaling. Prøv igjen.' }
    return { ok: true, redirectUrl: data.redirectUrl, message: 'Sender deg til betaling …' }
  } catch (e) {
    return { ok: false, message: `Kortbetaling feilet: ${e instanceof Error ? e.message : 'Ukjent feil'}` }
  }
}

export interface StripeStatus {
  betalt: boolean
  state: string
  tilgangskode?: string
  vare?: Vare
}

/** Sjekker status etter retur fra Stripe. Låser opp server-side når betalt. */
export async function sjekkStripeStatus(prosjektId: string, sessionId?: string): Promise<StripeStatus> {
  try {
    return await kall<StripeStatus>('status', { prosjektId, sessionId })
  } catch {
    return { betalt: false, state: 'error' }
  }
}
