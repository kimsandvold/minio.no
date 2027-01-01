/** POST /api/del/status – kvitteringssiden. Body: { sessionId } */
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError } from '../_lib/http'
import { hentCheckout, stripeAktiv } from '../_lib/stripe'
import { kvittering, opprettDelOrdre } from './ordre'

export default apenPostHandler(async (req: ApiRequest) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig akkurat nå.')
  const sessionId = String(req.body?.sessionId ?? '')
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) throw new HttpError(400, 'Ugyldig betalingsreferanse.')
  const s = await hentCheckout(sessionId).catch(() => null)
  if (!s || s.metadata?.type !== 'del') throw new HttpError(404, 'Fant ikke bestillingen.')
  if (!(await opprettDelOrdre(s))) return { betalt: false }
  return { betalt: true, ordre: kvittering(s) }
})
