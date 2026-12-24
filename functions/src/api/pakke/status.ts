/**
 * POST /api/pakke/status – pakkene på kundens konto og hvilke plasser som er ledige.
 *
 * Med sessionId (retur fra Stripe) legges pakken på kontoen hvis den er
 * betalt, i tilfelle webhooken ikke har rukket det.
 *
 * Body: { sessionId?: string }
 */
import type { ApiRequest } from '../_lib/typer'
import { HttpError, postHandler } from '../_lib/http'
import { hentPakker, utstedPakke } from '../_lib/pakke'
import { hentCheckout, stripeAktiv } from '../_lib/stripe'

export default postHandler(async (req: ApiRequest, uid: string) => {
  const sessionId = String(req.body?.sessionId ?? '')
  let betalt: boolean | undefined
  if (sessionId && stripeAktiv()) {
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) throw new HttpError(400, 'Ugyldig betalingsreferanse.')
    const s = await hentCheckout(sessionId).catch(() => null)
    if (!s || s.metadata?.type !== 'pakke' || s.metadata.uid !== uid) throw new HttpError(404, 'Fant ikke kjøpet på denne kontoen.')
    betalt = await utstedPakke(s)
  }
  return { betalt, pakker: await hentPakker(uid) }
})
