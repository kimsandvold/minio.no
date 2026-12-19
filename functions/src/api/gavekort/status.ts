/**
 * POST /api/gavekort/status
 *
 * Kvitteringssiden etter betaling (/gavekort/takk?session=…). Henter økten
 * hos Stripe, utsteder kortet hvis det er betalt (idempotent – webhooken kan
 * ha gjort det allerede), og returnerer kortet. Økt-id-en er lang og
 * tilfeldig, og den som har den, er den som betalte.
 *
 * Body: { sessionId: string }
 */
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError } from '../_lib/http'
import { hentCheckout, stripeAktiv } from '../_lib/stripe'
import { innlosUrl, offentlig, utstedGavekort } from '../_lib/gavekort'

export default apenPostHandler(async (req: ApiRequest) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig akkurat nå.')
  const sessionId = String(req.body?.sessionId ?? '')
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) throw new HttpError(400, 'Ugyldig betalingsreferanse.')

  const s = await hentCheckout(sessionId).catch(() => null)
  if (!s || s.metadata?.type !== 'gavekort') throw new HttpError(404, 'Fant ikke gavekortkjøpet.')
  if (s.payment_status !== 'paid') return { betalt: false, state: s.status ?? 'open' }

  const kort = await utstedGavekort(s)
  if (!kort) return { betalt: false, state: s.status ?? 'open' }
  return { betalt: true, kort: offentlig(kort), innlosUrl: innlosUrl(kort.kode) }
})
