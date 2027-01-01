/**
 * Stripe – klargjort, men av til nøklene finnes.
 *
 * Ingen SDK (vi installerer ikke pakker for dette): Stripe-REST-API-et kalles
 * direkte med fetch og form-koding, og webhook-signaturen verifiseres for hånd
 * (HMAC-SHA256 over `${t}.${rå body}`, slik Stripe dokumenterer).
 *
 * Miljø:
 *   STRIPE_SECRET_KEY      sk_test_… / sk_live_…
 *   STRIPE_WEBHOOK_SECRET  whsec_… (fra webhook-endepunktet i Stripe-dashbordet)
 * Mangler én av dem, er Stripe helt av (stripeAktiv() = false), og
 * /api/stripe/* svarer 503. Vipps fungerer som før.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

const API = 'https://api.stripe.com/v1'
/** Hvor gammel en webhook-signatur kan være (sek) – vern mot gjenspilling. */
const TOLERANSE_SEK = 300

export function stripeAktiv(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET)
}

/** Form-koder et nøstet objekt slik Stripe vil ha det: a[b][0][c]=v. */
function formKod(obj: Record<string, unknown>, prefiks = '', ut: string[] = []): string[] {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue
    const nokkel = prefiks ? `${prefiks}[${k}]` : k
    if (Array.isArray(v)) {
      v.forEach((el, i) => {
        if (el !== null && typeof el === 'object') formKod(el as Record<string, unknown>, `${nokkel}[${i}]`, ut)
        else ut.push(`${encodeURIComponent(`${nokkel}[${i}]`)}=${encodeURIComponent(String(el))}`)
      })
    } else if (typeof v === 'object') {
      formKod(v as Record<string, unknown>, nokkel, ut)
    } else {
      ut.push(`${encodeURIComponent(nokkel)}=${encodeURIComponent(String(v))}`)
    }
  }
  return ut
}

async function kall<T>(metode: 'GET' | 'POST', sti: string, body?: Record<string, unknown>, idemNokkel?: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY mangler.')
  const headers: Record<string, string> = { Authorization: `Bearer ${key}` }
  if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded'
  if (idemNokkel) headers['Idempotency-Key'] = idemNokkel
  const res = await fetch(`${API}${sti}`, { method: metode, headers, body: body ? formKod(body).join('&') : undefined })
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } }
  if (!res.ok) throw new Error(`Stripe ${res.status}: ${data.error?.message ?? 'ukjent feil'}`)
  return data
}

interface StripeAdresse { line1?: string | null; line2?: string | null; postal_code?: string | null; city?: string | null }
interface StripeLevering { name?: string | null; address?: StripeAdresse | null }

export interface CheckoutSession {
  id: string
  url: string | null
  status: 'open' | 'complete' | 'expired' | null
  payment_status: 'paid' | 'unpaid' | 'no_payment_required'
  amount_total: number | null
  currency: string | null
  payment_intent: string | null
  customer_email?: string | null
  customer_details?: { email?: string | null; name?: string | null; phone?: string | null; address?: StripeAdresse | null } | null
  /** Leveringsadresse. Nyere API-versjoner har den i collected_information. */
  shipping_details?: StripeLevering | null
  collected_information?: { shipping_details?: StripeLevering | null } | null
  /** Unix-sekunder. */
  created?: number
  metadata: Record<string, string>
}

export async function opprettCheckout(opts: {
  belopKr: number
  beskrivelse: string
  successUrl: string
  cancelUrl: string
  epost?: string
  metadata: Record<string, string>
  idemNokkel: string
  /** Sekunder til økten utløper (Stripe krever 30 min–24 t). Standard: Stripes 24 t. */
  utloperOm?: number
  /** Flere felter til økten, f.eks. leveringsadresse og frakt for fysiske varer. */
  ekstra?: Record<string, unknown>
}): Promise<CheckoutSession> {
  return kall<CheckoutSession>(
    'POST',
    '/checkout/sessions',
    {
      mode: 'payment',
      success_url: opts.successUrl,
      cancel_url: opts.cancelUrl,
      customer_email: opts.epost,
      locale: 'nb',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'nok',
            unit_amount: Math.round(opts.belopKr * 100),
            product_data: { name: opts.beskrivelse },
          },
        },
      ],
      metadata: opts.metadata,
      payment_intent_data: { metadata: opts.metadata, description: opts.beskrivelse },
      expires_at: opts.utloperOm ? Math.floor(Date.now() / 1000) + Math.max(1800, Math.min(86400, opts.utloperOm)) : undefined,
      ...opts.ekstra,
    },
    opts.idemNokkel,
  )
}

/**
 * Avslutter en åpen økt, så den ikke kan betales lenger. Brukes når en
 * reservert gavekortsaldo skal frigis før økten ville utløpt av seg selv.
 * En økt som allerede er betalt eller utløpt gir feil – den sluges.
 */
export async function avsluttCheckout(sessionId: string): Promise<CheckoutSession | null> {
  return kall<CheckoutSession>('POST', `/checkout/sessions/${encodeURIComponent(sessionId)}/expire`).catch(() => null)
}

export async function hentCheckout(sessionId: string): Promise<CheckoutSession> {
  return kall<CheckoutSession>('GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`)
}

/**
 * Verifiserer `Stripe-Signature`-headeren mot rå body. Returnerer det parsede
 * eventet, eller kaster ved ugyldig/utdatert signatur.
 */
export function verifiserWebhook(raa: string, signaturHeader: string, naa = Date.now()): { type: string; data: { object: CheckoutSession } } {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET mangler.')
  const deler = signaturHeader.split(',').map((d) => d.trim().split('='))
  const t = deler.find(([k]) => k === 't')?.[1]
  const v1 = deler.filter(([k]) => k === 'v1').map(([, v]) => v)
  if (!t || !v1.length) throw new Error('Mangler signatur.')
  if (Math.abs(naa / 1000 - Number(t)) > TOLERANSE_SEK) throw new Error('Utdatert signatur.')
  const forventet = createHmac('sha256', secret).update(`${t}.${raa}`, 'utf8').digest()
  const ok = v1.some((sig) => {
    const b = Buffer.from(sig, 'hex')
    return b.length === forventet.length && timingSafeEqual(b, forventet)
  })
  if (!ok) throw new Error('Ugyldig signatur.')
  return JSON.parse(raa)
}
