/**
 * POST /api/del/kjop – starter kortbetaling for en slangeadapter.
 * Body: { deler: flate configer fra designeren, maalt: true, returnOrigin: string }
 * `config` (én del) er formen eldre, åpne sider sender.
 */
import { randomUUID } from 'node:crypto'
import { adapterLenke, DELER_LANSERT, fraFlat, prisFor, SLANGEADAPTER_STI, tilFlat, typeNavn, varenummer, type AdapterConfig } from '../../../../src/deler/slangeadapter'
import { bestillingsfeil, MAKS_TYPER, prisForAlle, samle } from '../../../../src/deler/bestilling'
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError, trygtOpphav } from '../_lib/http'
import { opprettCheckout, stripeAktiv } from '../_lib/stripe'
import { tilMetadata } from './ordre'

const varelinje = (c: AdapterConfig) => `Slangeadapter ${varenummer(c)} – ${typeNavn(c).toLowerCase()}${c.antall > 1 ? `, ${c.antall} stk` : ''}`

export default apenPostHandler(async (req: ApiRequest) => {
  if (!DELER_LANSERT) throw new HttpError(403, 'Slangeadapteren er ikke i salg ennå.')
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig akkurat nå.')
  const raa: unknown[] = Array.isArray(req.body?.deler) ? req.body.deler : [req.body?.config]
  if (raa.length === 0 || raa.length > 2 * MAKS_TYPER || raa.some((r) => !r || typeof r !== 'object')) throw new HttpError(400, 'Mangler målene på adapteren.')
  if (req.body?.maalt !== true) throw new HttpError(400, 'Bekreft at du har målt delene.')
  const deler = samle(raa.map((r) => fraFlat(r as Record<string, unknown>)))
  const feil = bestillingsfeil(deler)
  if (feil) throw new HttpError(400, feil)
  const metadata = tilMetadata(deler)
  if (!metadata) throw new HttpError(400, 'Bestillingen er for stor. Del den i to, eller ta kontakt.')
  const pris = prisForAlle(deler)
  const opphav = trygtOpphav(req.body?.returnOrigin)

  const session = await opprettCheckout({
    belopKr: pris.varer,
    beskrivelse: deler.length === 1 ? varelinje(deler[0]) : `Slangeadaptere, ${deler.length} typer`,
    successUrl: `${opphav}/deler/takk?session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${opphav}${deler.length === 1 ? adapterLenke(tilFlat(deler[0])) : `${SLANGEADAPTER_STI}?bestilling=1`}`,
    metadata,
    idemNokkel: `del-${randomUUID()}`,
    ekstra: {
      line_items: deler.map((c) => ({ quantity: 1, price_data: { currency: 'nok', unit_amount: prisFor(c).varer * 100, product_data: { name: varelinje(c) } } })),
      shipping_address_collection: { allowed_countries: ['NO'] },
      phone_number_collection: { enabled: true },
      shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: 'Posten', fixed_amount: { amount: pris.frakt * 100, currency: 'nok' } } }],
    },
  })
  if (!session.url) throw new HttpError(502, 'Stripe returnerte ingen betalingslenke.')
  return { redirectUrl: session.url }
})
