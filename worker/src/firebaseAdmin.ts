/**
 * Erstatter functions/src/api/_lib/firebaseAdmin.ts i Worker-bygget
 * (se worker/build.mjs): samme eksporter, men over REST i stedet for
 * firebase-admin.
 */
import { hentBruker, verifiserIdToken } from './google'

export { db } from './firestore'

export const adminAuth = {
  verifyIdToken: (token: string) => verifiserIdToken(token),
  getUser: (uid: string) => hentBruker(uid),
}
