import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { ProductTemplate } from '../designer/types'
import { offentligUtdrag, STANDARD_BYGGEINNSTILLINGER, type ByggeInnstillinger, type OffentligByggepris } from '../utils/byggekalkyle'

/** Alt, med timer og satser. Bare admin (se firestore.rules → adminInnstillinger). */
const privat = () => doc(db, 'adminInnstillinger', 'byggepris')
/** Utdraget kunden ser. Lesbart for alle. */
const offentlig = () => doc(db, 'byggepriser', 'offentlig')

export async function hentByggeInnstillinger(): Promise<ByggeInnstillinger> {
  const d = (await getDoc(privat())).data() as Partial<ByggeInnstillinger> | undefined
  const std = STANDARD_BYGGEINNSTILLINGER
  return {
    timepris: d?.timepris ?? std.timepris,
    paaslagProsent: d?.paaslagProsent ?? std.paaslagProsent,
    timer: d?.timer ?? {},
    visPris: d?.visPris ?? {},
    kampanje: d?.kampanje ?? {},
  }
}

/** Begge dokumentene i samme skriving, så kunden aldri ser gamle priser. */
export async function lagreByggeInnstillinger(i: ByggeInnstillinger, maler: ProductTemplate[]): Promise<void> {
  const b = writeBatch(db)
  b.set(privat(), { ...i, oppdatert: serverTimestamp() })
  b.set(offentlig(), { modeller: offentligUtdrag(i, maler) })
  await b.commit()
}

export async function hentOffentligeByggepriser(): Promise<Record<string, OffentligByggepris>> {
  return ((await getDoc(offentlig())).data()?.modeller ?? {}) as Record<string, OffentligByggepris>
}
