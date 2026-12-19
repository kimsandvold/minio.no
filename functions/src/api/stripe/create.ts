/**
 * POST /api/stripe/create
 *
 * Oppretter en Stripe Checkout-økt for et lagret design og returnerer url-en
 * kunden sendes til. Speiler api/vipps/create.ts (samme body, auth, eierskap
 * og pris – prisForProsjekt gir ferdigdesignets egen pris når det gjelder).
 * Av (503) til STRIPE_SECRET_KEY og STRIPE_WEBHOOK_SECRET er satt.
 *
 * Med `brukKreditt: true` trekkes kundens gavekortsaldo først:
 *  - dekker saldoen hele prisen, låses planen opp her og nå, uten Stripe
 *    ({ redirectUrl: null, alleredeBetalt: true, betaltMedKreditt: true })
 *  - ellers holdes saldoen av (reserveres), og kunden betaler resten med
 *    kort. Økten utløper etter 30 min; da frigis saldoen igjen.
 *
 * Body: { prosjektId: string, returnOrigin: string, vare: 'plan'|'soknad'|'cnc'|'bundle', brukKreditt?: boolean }
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import type { ApiRequest } from '../_lib/typer'
import { FieldValue } from 'firebase-admin/firestore'
import { db } from '../_lib/firebaseAdmin'
import { HttpError, postHandler } from '../_lib/http'
import { kanKjopes, normaliserVare, prisForProsjekt, type Vare } from '../_lib/pricing'
import { hentFerdigDesign } from '../_lib/ferdigDesign'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from '../_lib/entitlements'
import { opprettCheckout, stripeAktiv } from '../_lib/stripe'
import { epostFor } from '../_lib/salg'
import { frigiReservasjon, hentSaldo, knyttSession, reserver } from '../_lib/kreditt'
import { kjopMedKreditt } from '../_lib/kredittKjop'
import { ryddReservasjoner } from '../_lib/stripeKjop'

const COLLECTION = 'designerProsjekter'
/** Stripe tar ikke kortbeløp under 3 kr i NOK. Rester under dette dekkes ikke av saldoen. */
const MIN_KORT = 3

export default postHandler(async (req: ApiRequest, uid: string) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig ennå.')
  const prosjektId = String(req.body?.prosjektId ?? '')
  const returnOrigin = String(req.body?.returnOrigin ?? 'https://minio.no').replace(/\/$/, '')
  const vare = normaliserVare(req.body?.vare)
  const brukKreditt = req.body?.brukKreditt === true
  if (!prosjektId) throw new HttpError(400, 'Mangler prosjektId.')
  if (!kanKjopes(vare)) throw new HttpError(400, 'Byggesøknad-heftet er ikke til salgs for øyeblikket.')

  const ref = db.collection(COLLECTION).doc(prosjektId)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke designet.')
  const p = snap.data() as ProsjektDoc
  if (p.userId !== uid) throw new HttpError(403, 'Dette designet tilhører ikke deg.')

  if (alleredeKjopt(eideKjopt(p), vare)) return { redirectUrl: null, alleredeBetalt: true }

  const belopKr = await prisForProsjekt(p, vare, hentFerdigDesign)
  const beskrivelse: Record<Vare, string> = {
    plan: `Byggeplan – ${p.navn}`,
    soknad: `Søknadshefte – ${p.navn}`,
    cnc: `Maskinfiler (DXF/SVG) – ${p.navn}`,
    bundle: `Komplett pakke – ${p.navn}`,
  }
  const designer = `${returnOrigin}/designverktoy/${p.templateId}`

  // Gavekortsaldo: frigi gamle reservasjoner (også fra et avbrutt forsøk på
  // akkurat dette designet), og se hva som er igjen.
  let trekk = 0
  if (brukKreditt) {
    await ryddReservasjoner(uid, prosjektId)
    const { saldo } = await hentSaldo(uid)
    trekk = Math.min(saldo, belopKr)
    if (trekk >= belopKr) {
      const { tilgangskode } = await kjopMedKreditt({ ref, p, prosjektId, uid, vare, pris: belopKr, tekst: beskrivelse[vare] })
      return { redirectUrl: null, alleredeBetalt: true, betaltMedKreditt: true, tilgangskode }
    }
    if (belopKr - trekk < MIN_KORT) trekk = Math.max(0, belopKr - MIN_KORT)
  }

  const reservasjon = trekk > 0 ? await reserver(uid, trekk, { prosjektId, vare, tekst: beskrivelse[vare] }) : undefined
  const kortBelop = belopKr - trekk

  let session: Awaited<ReturnType<typeof opprettCheckout>>
  try {
    session = await opprettCheckout({
      belopKr: kortBelop,
      beskrivelse: trekk ? `${beskrivelse[vare]} (gavekort −${trekk} kr)` : beskrivelse[vare],
      // {CHECKOUT_SESSION_ID} fylles inn av Stripe.
      successUrl: `${designer}?stripe=${prosjektId}&session={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${designer}?design=${prosjektId}`,
      epost: await epostFor(uid),
      metadata: {
        prosjektId,
        vare,
        uid,
        ...(reservasjon ? { kredittLogg: reservasjon, kreditt: String(trekk) } : {}),
      },
      // Samme design + vare + pris innen samme minutt = samme økt (dobbeltklikk).
      // Med reservasjon er hver økt unik – den hører til sin egen reservasjon.
      idemNokkel: reservasjon
        ? `minio-${reservasjon}`
        : `minio-${prosjektId}-${vare}-${belopKr}-${Math.floor(Date.now() / 60000)}`,
      // Holdt saldo skal ikke stå fast et døgn hvis kunden går fra betalingen.
      utloperOm: reservasjon ? 1800 : undefined,
    })
  } catch (e) {
    if (reservasjon) await frigiReservasjon(reservasjon)
    throw e
  }
  if (!session.url) {
    if (reservasjon) await frigiReservasjon(reservasjon)
    throw new HttpError(502, 'Stripe returnerte ingen betalingslenke.')
  }
  if (reservasjon) await knyttSession(reservasjon, session.id)

  await ref.update({
    stripe: { status: 'initiated', sessionId: session.id, belop: kortBelop, vare, kreditt: trekk },
    updatedAt: FieldValue.serverTimestamp(),
  })

  return { redirectUrl: session.url, alleredeBetalt: false }
})
