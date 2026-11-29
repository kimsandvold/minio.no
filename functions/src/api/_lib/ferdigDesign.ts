/**
 * Ferdigdesign (butikken): publiserte, forhåndsdesignede modeller admin har
 * laget i designverktøyet. Dokument-id = slug. Serveren leser dem for å finne
 * autoritativ pris (se prisForProsjekt i pricing.ts).
 */
import { db } from './firebaseAdmin'

export const FERDIG_COLLECTION = 'ferdigeDesign'

export async function hentFerdigDesign(id: string) {
  const snap = await db.collection(FERDIG_COLLECTION).doc(id).get()
  return snap.exists ? (snap.data() as { pris?: number; publisert?: boolean; templateId?: string; navn?: string; config?: Record<string, unknown>; overrides?: Record<string, unknown> }) : null
}
