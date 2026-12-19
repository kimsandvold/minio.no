/**
 * POST /api/gavekort/mine
 *
 * Gavekortene den innloggede brukeren har kjøpt (som giver), nyeste først –
 * til «Gavekort du har gitt» på Min profil. Både kort kjøpt innlogget
 * (kjoperUid) og kort betalt med kontoens e-post uten å være logget inn –
 * det siste bare når e-posten er verifisert, ellers kunne hvem som helst lage
 * en konto med en annens e-post og se kodene. Med lenke tilbake til kortet
 * (kvitteringssiden), så det kan skrives ut eller deles på nytt.
 *
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import { postHandler } from '../_lib/http'
import { adminAuth, db } from '../_lib/firebaseAdmin'
import { GAVEKORT, offentlig, type GavekortDoc } from '../_lib/gavekort'

export default postHandler(async (_req, uid: string) => {
  const bruker = await Promise.resolve().then(() => adminAuth.getUser(uid)).catch(() => null)
  const epost = bruker?.emailVerified ? bruker.email?.trim() : undefined
  const sok = [db.collection(GAVEKORT).where('kjoperUid', '==', uid).limit(50).get()]
  if (epost) {
    // Stripe lagrer e-posten slik kunden skrev den; prøv både som den er og med små bokstaver.
    for (const e of new Set([epost, epost.toLowerCase()])) sok.push(db.collection(GAVEKORT).where('kjoperEpost', '==', e).limit(50).get())
  }
  const docs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>()
  for (const snap of await Promise.all(sok)) for (const d of snap.docs) docs.set(d.id, d)
  const kort = [...docs.values()]
    .map((d) => {
      const k = d.data() as GavekortDoc & { createdAt?: { toMillis?: () => number } }
      return { ...offentlig(k), sessionId: k.sessionId, kjoptMs: k.createdAt?.toMillis?.() ?? 0 }
    })
    .sort((a, b) => b.kjoptMs - a.kjoptMs)
  return { kort }
})
