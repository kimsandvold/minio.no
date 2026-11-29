/**
 * POST /api/stripe/status
 *
 * Klientens sjekk etter retur fra Stripe (?stripe=<prosjektId>&session=…).
 * Henter økten hos Stripe og låser opp hvis den er betalt – reserve for
 * webhooken, så kunden får planen med én gang selv om webhooken er treg.
 * Idempotent (se behandleStripeSession).
 *
 * Body: { prosjektId: string, sessionId?: string }
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import type { VercelRequest } from '@vercel/node'
import { db } from '../_lib/firebaseAdmin'
import { HttpError, postHandler } from '../_lib/http'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from '../_lib/entitlements'
import { normaliserVare } from '../_lib/pricing'
import { hentCheckout, stripeAktiv } from '../_lib/stripe'
import { behandleStripeSession } from '../_lib/stripeKjop'

export default postHandler(async (req: VercelRequest, uid: string) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig ennå.')
  const prosjektId = String(req.body?.prosjektId ?? '')
  if (!prosjektId) throw new HttpError(400, 'Mangler prosjektId.')

  const snap = await db.collection('designerProsjekter').doc(prosjektId).get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke designet.')
  const p = snap.data() as ProsjektDoc
  if (p.userId !== uid) throw new HttpError(403, 'Dette designet tilhører ikke deg.')

  const vare = normaliserVare(p.stripe?.vare)
  if (alleredeKjopt(eideKjopt(p), vare)) {
    return { betalt: true, state: 'complete', tilgangskode: p.tilgangskode ?? '', vare }
  }

  // Bare økten serveren selv lagret på designet godtas – ikke en vilkårlig id fra klienten.
  const sessionId = p.stripe?.sessionId
  if (!sessionId) return { betalt: false, state: 'none' }
  const session = await hentCheckout(sessionId)
  if (session.metadata?.prosjektId !== prosjektId) throw new HttpError(400, 'Betalingen hører ikke til dette designet.')

  const r = await behandleStripeSession(session)
  return { betalt: r.betalt, state: session.status ?? 'open', tilgangskode: r.tilgangskode, vare: r.vare ?? vare }
})
