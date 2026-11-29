/**
 * Felles behandling av en betalt Stripe Checkout-økt – brukt av både
 * webhooken (api/stripe/webhook.ts) og klientens polling (api/stripe/status.ts),
 * så det ikke spiller noen rolle hvem som kommer først. Idempotent.
 */
import { db } from './firebaseAdmin'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from './entitlements'
import { normaliserVare, type Vare } from './pricing'
import { fullforKjop } from './salg'
import type { CheckoutSession } from './stripe'

const COLLECTION = 'designerProsjekter'

export async function behandleStripeSession(
  s: CheckoutSession,
): Promise<{ betalt: boolean; tilgangskode?: string; vare?: Vare }> {
  const prosjektId = s.metadata?.prosjektId
  if (!prosjektId) return { betalt: false }
  if (s.payment_status !== 'paid') return { betalt: false }

  const ref = db.collection(COLLECTION).doc(prosjektId)
  const snap = await ref.get()
  if (!snap.exists) throw new Error(`Fant ikke design ${prosjektId} for Stripe-økt ${s.id}.`)
  const p = snap.data() as ProsjektDoc
  const vare = normaliserVare(s.metadata?.vare ?? p.stripe?.vare)
  const uid = s.metadata?.uid || p.userId
  // Økten må tilhøre designets eier – ellers kunne en økt låse opp et annet design.
  if (uid !== p.userId) throw new Error(`Stripe-økt ${s.id}: uid matcher ikke designets eier.`)

  if (alleredeKjopt(eideKjopt(p), vare)) return { betalt: true, tilgangskode: p.tilgangskode ?? '', vare }

  // Beløpet som faktisk ble betalt er fasit for reskontroen.
  const belopKr = typeof s.amount_total === 'number' ? s.amount_total / 100 : (p.stripe?.belop ?? 0)
  const { tilgangskode } = await fullforKjop({ ref, p, prosjektId, uid, vare, belopKr, leverandor: 'stripe', referanse: s.id })
  return { betalt: true, tilgangskode, vare }
}
