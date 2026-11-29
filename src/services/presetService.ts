import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { db } from '../lib/firebase'

/**
 * «Ferdige oppsett» (presets) som admin styrer fra designverktøyet.
 *
 * Innebygde presets ligger i templatene (kode). Firestore-dokumentet
 * `designerPresets/<templateId>__<presetId>` kan
 *  - redigere et innebygd preset (samme presetId som i koden),
 *  - skjule det (`slettet: true` – kan gjenopprettes ved å slette dokumentet),
 *  - eller være et helt nytt preset admin har lagret (`egen: true`).
 *
 * Lesbart for alle (presets vises for alle kunder), skrivbart kun for admin.
 */

const COLLECTION = 'designerPresets'

export type PresetConfig = Record<string, number | string | boolean>

export interface PresetDoc {
  templateId: string
  presetId: string
  navn?: string
  beskrivelse?: string
  config?: PresetConfig
  overrides?: Record<string, { treslag: string; farge: string }>
  rekkefolge?: number
  /** Skjuler presetet (brukes for innebygde – egne slettes helt). */
  slettet?: boolean
  /** Lagret av admin (finnes ikke i koden). */
  egen?: boolean
}

/** Et preset slik det vises i panelet etter at Firestore-endringer er lagt på. */
export interface Preset {
  id: string
  navn: string
  beskrivelse?: string
  config: PresetConfig
  overrides?: Record<string, { treslag: string; farge: string }>
  rekkefolge: number
  innebygd: boolean
  /** Innebygd preset som admin har endret (kan tilbakestilles). */
  endret: boolean
}

const docId = (templateId: string, presetId: string) => `${templateId}__${presetId}`

export async function hentPresetDocs(templateId: string): Promise<PresetDoc[]> {
  const snap = await getDocs(query(collection(db, COLLECTION), where('templateId', '==', templateId)))
  return snap.docs.map((d) => d.data() as PresetDoc)
}

/** Slår sammen innebygde presets med admin-endringene. */
export function slaSammen(
  innebygde: Array<{ id: string; navn: string; beskrivelse?: string; config: Record<string, unknown> }>,
  docs: PresetDoc[],
): Preset[] {
  const perId = new Map(docs.map((d) => [d.presetId, d]))
  const liste: Preset[] = []
  innebygde.forEach((p, i) => {
    const d = perId.get(p.id)
    if (d?.slettet) return
    liste.push({
      id: p.id,
      navn: d?.navn ?? p.navn,
      beskrivelse: d?.beskrivelse ?? p.beskrivelse,
      config: (d?.config ?? p.config) as PresetConfig,
      overrides: d?.overrides,
      rekkefolge: d?.rekkefolge ?? (i + 1) * 10,
      innebygd: true,
      endret: !!d,
    })
  })
  for (const d of docs) {
    if (!d.egen || d.slettet || !d.config) continue
    liste.push({
      id: d.presetId,
      navn: d.navn ?? 'Uten navn',
      beskrivelse: d.beskrivelse,
      config: d.config,
      overrides: d.overrides,
      rekkefolge: d.rekkefolge ?? 1000,
      innebygd: false,
      endret: false,
    })
  }
  return liste.sort((a, b) => a.rekkefolge - b.rekkefolge)
}

/** Lagre (nytt eller endret) preset. */
export async function lagrePreset(templateId: string, p: Omit<PresetDoc, 'templateId'>): Promise<void> {
  await setDoc(doc(db, COLLECTION, docId(templateId, p.presetId)), { ...p, templateId, updatedAt: serverTimestamp() }, { merge: false })
}

/** Slett: egne fjernes helt, innebygde skjules. */
export async function slettPreset(templateId: string, p: Preset): Promise<void> {
  if (p.innebygd) {
    await setDoc(doc(db, COLLECTION, docId(templateId, p.id)), { templateId, presetId: p.id, slettet: true, updatedAt: serverTimestamp() })
  } else {
    await deleteDoc(doc(db, COLLECTION, docId(templateId, p.id)))
  }
}

/** Tilbakestill et innebygd preset (fjerner endring/skjuling). */
export async function tilbakestillPreset(templateId: string, presetId: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, docId(templateId, presetId)))
}

export const nyPresetId = () => `egen-${Date.now().toString(36)}`
