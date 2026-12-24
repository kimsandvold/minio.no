import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import type { FerdigDesign } from '../types/ferdigDesign'
import type { DesignerProsjekt } from '../types/designerProsjekt'
import { opprettProsjekt } from './designerService'

const COLLECTION = 'ferdigeDesign'

const sorter = (a: FerdigDesign, b: FerdigDesign) =>
  (a.rekkefolge ?? 100) - (b.rekkefolge ?? 100) || (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)

/**
 * Bildene ligger som data-URL i dokumentene (ca. 0,5 MB hver), og Firestore-SDK-en
 * kan bare hente hele dokumenter. Lista hentes derfor via REST uten bildefeltet,
 * og hvert kort henter sitt eget bilde etterpå (hentFerdigDesignBilde).
 */
const REST = `https://firestore.googleapis.com/v1/projects/${import.meta.env.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents`

const LISTEFELT = [
  'templateId', 'navn', 'kortBeskrivelse', 'beskrivelse', 'pris', 'config', 'overrides', 'maalTekst',
  'arealTekst', 'estimatKr', 'publisert', 'rekkefolge', 'createdAt', 'updatedAt',
] as const satisfies readonly (keyof FerdigDesign)[]

type RestVerdi = Record<string, unknown>

function fraRest(v: RestVerdi): unknown {
  if ('integerValue' in v) return Number(v.integerValue)
  if ('timestampValue' in v) return Timestamp.fromDate(new Date(v.timestampValue as string))
  if ('nullValue' in v) return null
  if ('mapValue' in v) return feltFraRest((v.mapValue as { fields?: Record<string, RestVerdi> }).fields)
  if ('arrayValue' in v) return ((v.arrayValue as { values?: RestVerdi[] }).values ?? []).map(fraRest)
  return Object.values(v)[0]
}

function feltFraRest(felt: Record<string, RestVerdi> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(felt).map(([k, v]) => [k, fraRest(v)]))
}

async function restHode(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function hentListe(kunPubliserte: boolean): Promise<FerdigDesign[]> {
  const svar = await fetch(`${REST}:runQuery`, {
    method: 'POST',
    headers: kunPubliserte ? {} : await restHode(),
    body: JSON.stringify({
      structuredQuery: {
        select: { fields: LISTEFELT.map((fieldPath) => ({ fieldPath })) },
        from: [{ collectionId: COLLECTION }],
        ...(kunPubliserte ? { where: { fieldFilter: { field: { fieldPath: 'publisert' }, op: 'EQUAL', value: { booleanValue: true } } } } : {}),
      },
    }),
  })
  if (!svar.ok) throw new Error(`Kunne ikke hente ferdigdesign (${svar.status})`)
  const rader = (await svar.json()) as { document?: { name: string; fields?: Record<string, RestVerdi> } }[]
  return rader
    .flatMap(({ document: d }) => (d ? [{ id: d.name.split('/').pop(), ...feltFraRest(d.fields), bildeSeparat: true } as FerdigDesign] : []))
    .sort(sorter)
}

const bilder = new Map<string, Promise<string | undefined>>()

/** Bildet til ett ferdigdesign. Huskes så lenge siden er åpen. */
export function hentFerdigDesignBilde(f: Pick<FerdigDesign, 'id' | 'updatedAt'>): Promise<string | undefined> {
  const nokkel = `${f.id}|${f.updatedAt?.toMillis?.() ?? 0}`
  const finnes = bilder.get(nokkel)
  if (finnes) return finnes
  const ny = (async () => {
    const svar = await fetch(`${REST}/${COLLECTION}/${encodeURIComponent(f.id)}?mask.fieldPaths=bilde`, { headers: await restHode() })
    if (!svar.ok) throw new Error(`Kunne ikke hente bildet (${svar.status})`)
    const d = (await svar.json()) as { fields?: { bilde?: { stringValue?: string } } }
    return d.fields?.bilde?.stringValue
  })()
  bilder.set(nokkel, ny)
  ny.catch(() => bilder.delete(nokkel))
  return ny
}

/** Publiserte ferdigdesign uten bilder (åpent for alle – se firestore.rules). */
export async function hentPubliserteFerdigDesign(): Promise<FerdigDesign[]> {
  const raskt = await hentListe(true).catch(() => null)
  if (raskt) return raskt
  const snap = await getDocs(query(collection(db, COLLECTION), where('publisert', '==', true)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FerdigDesign).sort(sorter)
}

/** Alle ferdigdesign, også upubliserte utkast (kun admin). */
export async function hentAlleFerdigDesign(): Promise<FerdigDesign[]> {
  const raskt = await hentListe(false).catch(() => null)
  if (raskt) return raskt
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
