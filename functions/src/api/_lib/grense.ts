import { FieldValue } from 'firebase-admin/firestore'
import { db } from './firebaseAdmin'
import { HttpError } from './http'

/**
 * Teller et kall for brukeren og stopper ved mer enn `maks` per døgn (UTC).
 * Telleren økes FØR den leses, så samtidige kall ikke slipper forbi.
 * `epostGrense` er ikke nevnt i firestore.rules, og er dermed stengt for klienter.
 */
export async function krevDognGrense(navn: string, uid: string, maks: number): Promise<void> {
  const dag = new Date().toISOString().slice(0, 10)
  const ref = db.collection('epostGrense').doc(`${navn}_${uid}_${dag}`)
  await ref.set({ navn, uid, dag, antall: FieldValue.increment(1) }, { merge: true })
  const antall = Number((await ref.get()).get('antall')) || 0
  if (antall > maks) throw new HttpError(429, 'Du har sendt mange bestillinger i dag. Ta kontakt via minio.no/kontakt, så hjelper vi deg.')
}
