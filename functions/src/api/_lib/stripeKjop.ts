/**
 * Felles behandling av en betalt Stripe Checkout-økt – brukt av både
 * webhooken (api/stripe/webhook.ts) og klientens polling (api/stripe/status.ts,
 * api/gavekort/status.ts), så det ikke spiller noen rolle hvem som kommer
 * først. Idempotent.
 *
 * Tre slags økter:
 *  - byggeplan (metadata.prosjektId): låser opp designet. Ble deler av prisen
 *    dekket av gavekortsaldo, ligger reservasjonen i metadata.kredittLogg.
 *  - gavekort (metadata.type = 'gavekort'): utsteder kortet.
 *  - planpakke (metadata.type = 'pakke'): legger plassene på kontoen.
 */
import { db } from './firebaseAdmin'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from './entitlements'
import { normaliserVare, type Vare } from './pricing'
import { fullforKjop } from './salg'
import { avsluttCheckout, hentCheckout, type CheckoutSession } from './stripe'
import { utstedGavekort } from './gavekort'
import { utstedPakke } from './pakke'
import { aktiveReservasjoner, brukReservasjon, frigiReservasjon } from './kreditt'

const COLLECTION = 'designerProsjekter'

/**
 * Kjøpstyper (metadata.type) som registreres utenfra. 3D-printede deler bruker
 * kode fra nettsiden og finnes bare i Workeren (se api/del/ordre.ts).
 */
export const ekstraKjopstyper: Record<string, (s: CheckoutSession) => Promise<boolean>> = {}

export async function behandleStripeSession(
  s: CheckoutSession,
): Promise<{ betalt: boolean; tilgangskode?: string; vare?: Vare }> {
  if (s.metadata?.type === 'gavekort') {
    const kort = await utstedGavekort(s)
    return { betalt: !!kort }
  }

  if (s.metadata?.type === 'pakke') return { betalt: await utstedPakke(s) }

  const ekstra = ekstraKjopstyper[s.metadata?.type ?? '']
  if (ekstra) return { betalt: await ekstra(s) }

  const prosjektId = s.metadata?.prosjektId
  if (!prosjektId) return { betalt: false }
  if (s.payment_status !== 'paid') return { betalt: false }

  const ref = db.collection(COLLECTION).doc(prosjektId)
  const snap = await ref.get()
  if (!snap.exists) throw new Error(`Fant ikke design ${prosjektId} for Stripe-økt ${s.id}.`)
  const p = snap.data() as ProsjektDoc
  const vare = normaliserVare(s.metadata?.vare ?? p.stripe?.vare)
  const uid = s.metadata?.uid || p.userId
  // Økten må tilhøre designets eier – ellers kunne en økt låse opp et annet design.
  if (uid !== p.userId) throw new Error(`Stripe-økt ${s.id}: uid matcher ikke designets eier.`)

  // Gavekortsaldoen som var holdt av, er nå brukt for godt.
  if (s.metadata?.kredittLogg) await brukReservasjon(s.metadata.kredittLogg)

  if (alleredeKjopt(eideKjopt(p), vare)) return { betalt: true, tilgangskode: p.tilgangskode ?? '', vare }

  // Beløpet som faktisk ble betalt er fasit for reskontroen.
  const belopKr = typeof s.amount_total === 'number' ? s.amount_total / 100 : (p.stripe?.belop ?? 0)
  const kredittKr = Number(s.metadata?.kreditt) || 0
  const { tilgangskode } = await fullforKjop({ ref, p, prosjektId, uid, vare, belopKr, kredittKr, leverandor: 'stripe', referanse: s.id, epostFallback: s.customer_details?.email })
  return { betalt: true, tilgangskode, vare }
}

/**
 * Rydder i brukerens holdte gavekortsaldo, så den aldri blir hengende:
 *  - økten ble betalt (webhooken uteble): behandles som et vanlig kjøp
 *  - økten er utløpt, eller ble aldri opprettet: saldoen frigis
 *  - `avbrytForProsjekt`: kunden starter en ny betaling for samme design –
 *    den gamle økten avsluttes og saldoen frigis, så den kan brukes på nytt
 */
export async function ryddReservasjoner(uid: string, avbrytForProsjekt?: string): Promise<void> {
  const reservasjoner = await aktiveReservasjoner(uid)
  for (const r of reservasjoner) {
    try {
      if (!r.sessionId) {
        // Reservert, men økten ble aldri laget (feil underveis). Gi den litt tid.
        if (Date.now() - r.opprettetMs > 5 * 60_000) await frigiReservasjon(r.id)
        continue
      }
      let s = await hentCheckout(r.sessionId)
      if (s.status === 'open' && avbrytForProsjekt && r.prosjektId === avbrytForProsjekt) {
        s = (await avsluttCheckout(r.sessionId)) ?? (await hentCheckout(r.sessionId))
      }
      if (s.payment_status === 'paid') await behandleStripeSession(s)
      else if (s.status === 'expired') await frigiReservasjon(r.id)
    } catch (e) {
      console.error('[kreditt] Kunne ikke rydde reservasjon', r.id, e instanceof Error ? e.message : e)
    }
  }
}
