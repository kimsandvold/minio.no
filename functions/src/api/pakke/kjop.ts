/**
 * POST /api/pakke/kjop – starter kortbetaling for en planpakke.
 *
 * Krever innlogging: plassene legges på kontoen når betalingen er bekreftet
 * (webhooken eller api/pakke/status.ts, den som kommer først).
 *
 * Body: { pakke: string, returnOrigin: string }
 */
import type { ApiRequest } from '../_lib/typer'
import { HttpError, postHandler, trygtOpphav } from '../_lib/http'
import { PAKKER } from '../_lib/pakke'
import { epostFor } from '../_lib/salg'
import { opprettCheckout, stripeAktiv } from '../_lib/stripe'

export default postHandler(async (req: ApiRequest, uid: string) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig akkurat nå.')
  const id = String(req.body?.pakke ?? '')
  const pakke = Object.hasOwn(PAKKER, id) ? PAKKER[id] : null
  if (!pakke) throw new HttpError(400, 'Ukjent pakke.')
  const side = `${trygtOpphav(req.body?.returnOrigin)}/${id}`

  const session = await opprettCheckout({
    belopKr: pakke.prisKr,
    beskrivelse: `${pakke.navn} – ${Object.keys(pakke.plasser).length} byggeplaner`,
    successUrl: `${side}?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${side}?avbrutt=1`,
    epost: await epostFor(uid),
    metadata: { type: 'pakke', pakke: id, uid },
    // Dobbeltklikk innen samme minutt gir samme økt.
    idemNokkel: `minio-pakke-${id}-${uid}-${pakke.prisKr}-${Math.floor(Date.now() / 60000)}`,
  })
  if (!session.url) throw new HttpError(502, 'Stripe returnerte ingen betalingslenke.')
  return { redirectUrl: session.url }
})
