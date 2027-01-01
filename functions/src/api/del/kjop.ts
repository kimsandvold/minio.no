/**
 * POST /api/del/kjop – starter kortbetaling for en slangeadapter.
 * Body: { config: flat config fra designeren, maalt: true, returnOrigin: string }
 */
import { randomUUID } from 'node:crypto'
import { DELER_LANSERT, fraFlat, prisFor, tilFlat, typeNavn, varenummer } from '../../../../src/deler/slangeadapter'
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError, trygtOpphav } from '../_lib/http'
import { opprettCheckout, stripeAktiv } from '../_lib/stripe'
import { tilMetadata } from './ordre'

export default apenPostHandler(async (req: ApiRequest) => {
  if (!DELER_LANSERT) throw new HttpError(403, 'Slangeadapteren er ikke i salg ennå.')
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig akkurat nå.')
  const raa = req.body?.config
  if (!raa || typeof raa !== 'object') throw new HttpError(400, 'Mangler målene på adapteren.')
  if (req.body?.maalt !== true) throw new HttpError(400, 'Bekreft at du har målt delene.')
  const c = fraFlat(raa as Record<string, string | number | boolean>)
  const pris = prisFor(c)
  const opphav = trygtOpphav(req.body?.returnOrigin)
  const tilbake = new URLSearchParams(Object.entries(tilFlat(c)).map(([k, v]) => [k, String(v)]))

  const session = await opprettCheckout({
    belopKr: pris.varer,
    beskrivelse: `Slangeadapter ${varenummer(c)} – ${typeNavn(c).toLowerCase()}${c.antall > 1 ? `, ${c.antall} stk` : ''}`,
    successUrl: `${opphav}/deler/takk?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${opphav}/deler/slangeadapter?${tilbake}`,
    metadata: tilMetadata(c),
    idemNokkel: `del-${randomUUID()}`,
    ekstra: {
      shipping_address_collection: { allowed_countries: ['NO'] },
      phone_number_collection: { enabled: true },
      shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: 'Posten', fixed_amount: { amount: pris.frakt * 100, currency: 'nok' } } }],
    },
  })
  if (!session.url) throw new HttpError(502, 'Stripe returnerte ingen betalingslenke.')
  return { redirectUrl: session.url }
})
