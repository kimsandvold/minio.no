/**
 * POST /api/stripe/create
 *
 * Oppretter en Stripe Checkout-økt for et lagret design og returnerer url-en
 * kunden sendes til. Speiler api/vipps/create.ts (samme body, auth, eierskap
 * og pris – prisForProsjekt gir ferdigdesignets egen pris når det gjelder).
 * Av (503) til STRIPE_SECRET_KEY og STRIPE_WEBHOOK_SECRET er satt.
 *
 * Body: { prosjektId: string, returnOrigin: string, vare: 'plan'|'soknad'|'cnc'|'bundle' }
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import type { VercelRequest } from '@vercel/node'
import { FieldValue } from 'firebase-admin/firestore'
import { db } from '../_lib/firebaseAdmin'
import { HttpError, postHandler } from '../_lib/http'
import { kanKjopes, normaliserVare, prisForProsjekt, type Vare } from '../_lib/pricing'
import { hentFerdigDesign } from '../_lib/ferdigDesign'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from '../_lib/entitlements'
import { opprettCheckout, stripeAktiv } from '../_lib/stripe'
import { epostFor } from '../_lib/salg'

const COLLECTION = 'designerProsjekter'

export default postHandler(async (req: VercelRequest, uid: string) => {
  if (!stripeAktiv()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig ennå.')
  const prosjektId = String(req.body?.prosjektId ?? '')
  const returnOrigin = String(req.body?.returnOrigin ?? 'https://minio.no').replace(/\/$/, '')
  const vare = normaliserVare(req.body?.vare)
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
  const session = await opprettCheckout({
    belopKr,
    beskrivelse: beskrivelse[vare],
    // {CHECKOUT_SESSION_ID} fylles inn av Stripe.
    successUrl: `${designer}?stripe=${prosjektId}&session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${designer}?design=${prosjektId}`,
    epost: await epostFor(uid),
    metadata: { prosjektId, vare, uid },
    // Samme design + vare + pris innen samme minutt = samme økt (dobbeltklikk).
    idemNokkel: `minio-${prosjektId}-${vare}-${belopKr}-${Math.floor(Date.now() / 60000)}`,
  })
  if (!session.url) throw new HttpError(502, 'Stripe returnerte ingen betalingslenke.')

  await ref.update({
    stripe: { status: 'initiated', sessionId: session.id, belop: belopKr, vare },
    updatedAt: FieldValue.serverTimestamp(),
  })

  return { redirectUrl: session.url, alleredeBetalt: false }
})
