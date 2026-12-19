/**
 * Kjøp betalt i sin helhet med gavekortsaldo – uten kortbetaling.
 *
 * Låsen kredittKjop/{prosjektId}-{vare} opprettes i samme batch som saldoen
 * trekkes, så samme leveranse aldri kan trekkes to ganger. Stopper noe
 * mellom trekket og opplåsingen, fullfører et nytt forsøk opplåsingen uten å
 * trekke på nytt.
 */
import { FieldValue, type DocumentReference } from 'firebase-admin/firestore'
import { db } from './firebaseAdmin'
import type { ProsjektDoc } from './entitlements'
import type { Vare } from './pricing'
import { fullforKjop } from './salg'
import { endreKreditt, LaasFeil } from './kreditt'

const LAAS = 'kredittKjop'

export async function kjopMedKreditt(opts: {
  ref: DocumentReference
  p: ProsjektDoc
  prosjektId: string
  uid: string
  vare: Vare
  pris: number
  tekst: string
}): Promise<{ tilgangskode: string }> {
  const { ref, p, prosjektId, uid, vare, pris, tekst } = opts
  const laas = db.collection(LAAS).doc(`${prosjektId}-${vare}`)
  if (!(await laas.get()).exists) {
    try {
      await endreKreditt(uid, -pris, { type: 'kjop', tekst, prosjektId, vare }, (b, loggId) => {
        b.create(laas, { uid, belop: pris, loggId, createdAt: FieldValue.serverTimestamp() })
      })
    } catch (e) {
      // Et parallelt forsøk trakk allerede – gå videre til opplåsingen.
      if (!(e instanceof LaasFeil)) throw e
    }
  }
  return fullforKjop({ ref, p, prosjektId, uid, vare, belopKr: 0, kredittKr: pris, leverandor: 'kreditt', referanse: laas.id })
}
