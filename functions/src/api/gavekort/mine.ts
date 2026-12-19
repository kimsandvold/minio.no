/**
 * POST /api/gavekort/mine
 *
 * Gavekortene den innloggede brukeren har kjøpt (som giver), nyeste først –
 * til «Gavekort du har gitt» på Min profil. Med lenke tilbake til kortet
 * (kvitteringssiden), så det kan skrives ut eller deles på nytt.
 *
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import { postHandler } from '../_lib/http'
import { db } from '../_lib/firebaseAdmin'
import { GAVEKORT, offentlig, type GavekortDoc } from '../_lib/gavekort'

export default postHandler(async (_req, uid: string) => {
  const snap = await db.collection(GAVEKORT).where('kjoperUid', '==', uid).limit(50).get()
  const kort = snap.docs
    .map((d) => {
      const k = d.data() as GavekortDoc & { createdAt?: { toMillis?: () => number } }
      return { ...offentlig(k), sessionId: k.sessionId, kjoptMs: k.createdAt?.toMillis?.() ?? 0 }
    })
    .sort((a, b) => b.kjoptMs - a.kjoptMs)
  return { kort }
})
