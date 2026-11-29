import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { FerdigDesign } from '../types/ferdigDesign'
import type { DesignerProsjekt } from '../types/designerProsjekt'
import { opprettProsjekt } from './designerService'

const COLLECTION = 'ferdigeDesign'

const sorter = (a: FerdigDesign, b: FerdigDesign) =>
  (a.rekkefolge ?? 100) - (b.rekkefolge ?? 100) || (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)

/** Publiserte ferdigdesign (åpent for alle – se firestore.rules). */
export async function hentPubliserteFerdigDesign(): Promise<FerdigDesign[]> {
  const snap = await getDocs(query(collection(db, COLLECTION), where('publisert', '==', true)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FerdigDesign).sort(sorter)
}

/** Alle ferdigdesign, også upubliserte utkast (kun admin). */
export async function hentAlleFerdigDesign(): Promise<FerdigDesign[]> {
  const snap = await getDocs(collection(db, COLLECTION))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FerdigDesign).sort(sorter)
}

export async function hentFerdigDesign(id: string): Promise<FerdigDesign | null> {
  const snap = await getDoc(doc(db, COLLECTION, id)).catch(() => null)
  return snap?.exists() ? ({ id: snap.id, ...snap.data() } as FerdigDesign) : null
}

/** Opprett eller oppdater (kun admin). `nytt` setter createdAt. */
export async function lagreFerdigDesign(f: FerdigDesign, nytt: boolean): Promise<void> {
  const { id, createdAt: _c, updatedAt: _u, ...data } = f
  void _c
  void _u
  await setDoc(
    doc(db, COLLECTION, id),
    { ...data, updatedAt: serverTimestamp(), ...(nytt ? { createdAt: serverTimestamp() } : {}) },
    { merge: true },
  )
}

export async function slettFerdigDesign(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, id))
}

/** «Carport med bod – 6 × 6 m» → «carport-med-bod-6-x-6-m». */
export function lagSlug(navn: string): string {
  return navn
    .toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
}

/** Stabil sammenligning av config/overrides (speiler serverens prisregel). */
function stabil(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null)
  if (Array.isArray(v)) return `[${v.map(stabil).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stabil(o[k])}`).join(',')}}`
}

/** Er designet fortsatt identisk med ferdigdesignet (og får dermed dets pris)? */
export function erUendret(f: Pick<FerdigDesign, 'config' | 'overrides'>, config: unknown, overrides: unknown): boolean {
  return stabil(f.config ?? {}) === stabil(config ?? {}) && stabil(f.overrides ?? {}) === stabil(overrides ?? {})
}

/**
 * Kjøp starter med at kunden får sin egen kopi av ferdigdesignet under «Mine
 * design». Betalingen skjer deretter i designverktøyet med den vanlige flyten.
 */
export async function kopierTilMineDesign(uid: string, f: FerdigDesign): Promise<DesignerProsjekt> {
  return opprettProsjekt({
    userId: uid,
    templateId: f.templateId,
    navn: f.navn,
    config: f.config,
    overrides: f.overrides ?? {},
    ferdigDesignId: f.id,
  })
}
