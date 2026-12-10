import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'

/**
 * Arbeidsplanen i admin-kalenderen: hvilken dag en jobb skal gjøres.
 *
 * Datoen ligger på selve bestillingen (`planlagtDato`), ikke i en egen
 * kalendersamling – da følger planen bestillingen, og det finnes ingen
 * kalenderoppføringer som kan bli hengende igjen etter at jobben er borte.
 */
export type PlanSamling = 'orders' | 'graveringBestillinger' | 'designForesporsler'

export async function settPlanlagtDato(samling: PlanSamling, id: string, dato: string | null): Promise<void> {
  await updateDoc(doc(db, samling, id), { planlagtDato: dato })
}
