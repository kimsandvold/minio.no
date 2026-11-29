/**
 * POST /api/stripe/webhook
 *
 * Stripe kaller denne ved betaling. Signaturen verifiseres mot RÅ body, derfor
 * er Vercels body-parser slått av og strømmen leses selv. Ingen Firebase-
 * innlogging her – autentiseringen er signaturen.
 *
 * Håndterer checkout.session.completed og
 * checkout.session.async_payment_succeeded (betalt). Andre eventer kvitteres.
 *
 * Oppsett i Stripe-dashbordet: Developers → Webhooks → endpoint
 * https://minio.no/api/stripe/webhook med de to eventene over; kopier
 * signeringsnøkkelen til STRIPE_WEBHOOK_SECRET.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { stripeAktiv, verifiserWebhook } from '../_lib/stripe'
import { behandleStripeSession } from '../_lib/stripeKjop'

export const config = { api: { bodyParser: false } }

async function raaBody(req: VercelRequest): Promise<string> {
  const biter: Buffer[] = []
  for await (const bit of req) biter.push(typeof bit === 'string' ? Buffer.from(bit) : (bit as Buffer))
  return Buffer.concat(biter).toString('utf8')
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Kun POST er støttet.' })
  if (!stripeAktiv()) return res.status(503).json({ error: 'Stripe er ikke aktivert.' })

  let event: ReturnType<typeof verifiserWebhook>
  try {
    event = verifiserWebhook(await raaBody(req), String(req.headers['stripe-signature'] ?? ''))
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
