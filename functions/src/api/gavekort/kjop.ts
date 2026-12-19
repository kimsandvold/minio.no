/**
 * POST /api/gavekort/kjop
 *
 * Starter kortbetaling for et gavekort. Krever IKKE innlogging – giveren skal
 * ikke måtte lage konto for å gi bort en gave. Ingenting lagres før
 * betalingen er bekreftet: kortet utstedes av webhooken eller
 * kvitteringssiden (api/gavekort/status.ts).
 *
 * Er giveren innlogget (Authorization-header), knyttes kortet til kontoen og
 * vises under Min profil. Innlogging er aldri et krav.
 *
 * Body: { belop: number, fra: string, til?: string, hilsen?: string, returnOrigin: string }
 */
import { randomUUID } from 'node:crypto'
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError, requireUid, trygtOpphav } from '../_lib/http'
import { lesGaveFelter } from '../_lib/gavekort'
import { opprettCheckout, stripeAktiv } from '../_lib/stripe'

export default apenPostHandler(async (req: ApiRequest) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig akkurat nå.')
  const g = lesGaveFelter(req.body)
  const opphav = trygtOpphav(req.body?.returnOrigin)
  // Valgfritt: en ugyldig/utløpt innlogging skal ikke stoppe en gave.
  const kjoperUid = req.headers.authorization ? await requireUid(req).catch(() => '') : ''

  const session = await opprettCheckout({
    belopKr: g.belop,
    beskrivelse: `Gavekort på byggeplaner – ${g.belop.toLocaleString('nb-NO')} kr${g.til ? ` til ${g.til}` : ''}`,
    successUrl: `${opphav}/gavekort/takk?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${opphav}/gavekort?avbrutt=1`,
    // Stripe-metadata tar bare tekst, maks 500 tegn per verdi (hilsen ≤ 300).
    metadata: { type: 'gavekort', belop: String(g.belop), fra: g.fra, til: g.til, hilsen: g.hilsen, ...(kjoperUid ? { kjoperUid } : {}) },
    idemNokkel: `gavekort-${randomUUID()}`,
  })
  if (!session.url) throw new HttpError(502, 'Stripe returnerte ingen betalingslenke.')
  return { redirectUrl: session.url }
})
