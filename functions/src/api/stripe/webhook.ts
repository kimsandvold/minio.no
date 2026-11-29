/**
 * POST /api/stripe/webhook
 *
 * Stripe kaller denne ved betaling. Signaturen verifiseres mot RÅ body –
 * Firebase Functions gir den uendret i `req.rawBody`. Ingen Firebase-
 * innlogging her – autentiseringen er signaturen.
 *
 * Håndterer checkout.session.completed og
 * checkout.session.async_payment_succeeded (betalt). Andre eventer kvitteres.
 *
 * Oppsett i Stripe-dashbordet: Developers → Webhooks → endpoint
 * https://europe-west1-minio-7738e.cloudfunctions.net/api/stripe/webhook med de to eventene over; kopier
 * signeringsnøkkelen til STRIPE_WEBHOOK_SECRET.
 */
import type { ApiRequest, ApiResponse } from '../_lib/typer'
import { stripeAktiv, verifiserWebhook } from '../_lib/stripe'
import { behandleStripeSession } from '../_lib/stripeKjop'

function raaBody(req: ApiRequest): string {
  return req.rawBody ? req.rawBody.toString('utf8') : ''
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Kun POST er støttet.' })
  if (!stripeAktiv()) return res.status(503).json({ error: 'Stripe er ikke aktivert.' })

  let event: ReturnType<typeof verifiserWebhook>
  try {
    event = verifiserWebhook(raaBody(req), String(req.headers['stripe-signature'] ?? ''))
  } catch (e) {
    console.warn('[stripe] Avvist webhook:', e instanceof Error ? e.message : e)
    return res.status(400).json({ error: 'Ugyldig signatur.' })
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    try {
      await behandleStripeSession(event.data.object)
    } catch (e) {
      // 500 → Stripe prøver igjen senere (behandlingen er idempotent).
      console.error('[stripe] Webhook-behandling feilet:', e instanceof Error ? e.message : e)
      return res.status(500).json({ error: 'Behandling feilet.' })
    }
  }
  return res.status(200).json({ received: true })
}
