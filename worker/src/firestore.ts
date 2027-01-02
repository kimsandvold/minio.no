/**
 * Firestore over REST – en liten erstatning for `firebase-admin/firestore`
 * som kjører i Cloudflare Workers (firebase-admin trenger gRPC og Node).
 *
 * Dekker nøyaktig det API-handlerne i functions/src/api bruker:
 *   db.collection(c).doc(id).get() / .update() / .set() / .create()
 *   db.collection(c).add(data)
 *   db.collection(c).where(f, '==', v)….limit(n).get()
 *   db.batch() → .create() / .update() / .set() … .commit() (atomisk)
 *   FieldValue.serverTimestamp() / FieldValue.increment(n)
 * Bygget (worker/build.mjs) peker importene av firebase-admin/firestore hit.
 *
 * Skriving går via :commit, så serverTimestamp/increment blir ekte
 * Firestore-transformer, og create() feiler med code 6 (ALREADY_EXISTS) slik
 * salg.ts forventer.
 */
import { serviceAccount, tilgangstoken } from './google'

// --- FieldValue -----------------------------------------------------------

class Sentinel {
  constructor(public readonly kind: 'serverTimestamp' | 'increment', public readonly n = 0) {}
}

export const FieldValue = {
  serverTimestamp: () => new Sentinel('serverTimestamp'),
  increment: (n: number) => new Sentinel('increment', n),
}

/** Tidsstempel som ligner firebase-admin sin Timestamp nok for lesing. */
export class Timestamp {
  constructor(public readonly seconds: number, public readonly nanoseconds: number) {}
  static fromIso(iso: string): Timestamp {
    const ms = Date.parse(iso)
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6)
  }
  toMillis(): number {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6)
  }
  toDate(): Date {
    return new Date(this.toMillis())
  }
}

// --- Verdikoding ------------------------------------------------------------

type FsVerdi = Record<string, unknown>

function kod(v: unknown): FsVerdi {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (typeof v === 'string') return { stringValue: v }
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  if (v instanceof Timestamp) return { timestampValue: v.toDate().toISOString() }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(kod) } }
  if (typeof v === 'object') return { mapValue: { fields: kodFelter(v as Record<string, unknown>) } }
  throw new Error(`Kan ikke lagre verdi av typen ${typeof v} i Firestore.`)
}

function kodFelter(o: Record<string, unknown>): Record<string, FsVerdi> {
  const ut: Record<string, FsVerdi> = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined && !(v instanceof Sentinel)) ut[k] = kod(v)
  return ut
}

function dekod(v: FsVerdi): unknown {
  if ('nullValue' in v) return null
  if ('booleanValue' in v) return v.booleanValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return Number(v.doubleValue)
  if ('stringValue' in v) return v.stringValue
  if ('timestampValue' in v) return Timestamp.fromIso(String(v.timestampValue))
  if ('referenceValue' in v) return v.referenceValue
  if ('arrayValue' in v) return ((v.arrayValue as { values?: FsVerdi[] }).values ?? []).map(dekod)
  if ('mapValue' in v) return dekodFelter((v.mapValue as { fields?: Record<string, FsVerdi> }).fields ?? {})
  return null
}

function dekodFelter(f: Record<string, FsVerdi>): Record<string, unknown> {
  const ut: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(f)) ut[k] = dekod(v)
  return ut
}

/** Feltsti for updateMask/transform: segmenter som ikke er enkle navn, i backticks. */
const sti = (deler: string[]) =>
  deler.map((d) => (/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(d) ? d : `\`${d.replace(/[`\\]/g, '\\$&')}\``)).join('.')

/** Finner FieldValue-sentinels (også nøstet) og gjør dem om til transformer. */
function transformer(o: Record<string, unknown>, prefiks: string[], ut: FsVerdi[]): FsVerdi[] {
  for (const [k, v] of Object.entries(o)) {
    const deler = [...prefiks, ...(prefiks.length ? [k] : k.split('.'))]
    if (v instanceof Sentinel) {
      ut.push(
        v.kind === 'serverTimestamp'
          ? { fieldPath: sti(deler), setToServerValue: 'REQUEST_TIME' }
          : { fieldPath: sti(deler), increment: kod(v.n) },
      )
    } else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof Timestamp)) {
      transformer(v as Record<string, unknown>, deler, ut)
    }
  }
  return ut
}

// --- REST -------------------------------------------------------------------

class FirestoreFeil extends Error {
  constructor(message: string, public readonly code: number) {
    super(message)
  }
}

// gRPC-kodene firebase-admin bruker (salg.ts sjekker code === 6).
const GRPC: Record<string, number> = { NOT_FOUND: 5, ALREADY_EXISTS: 6, FAILED_PRECONDITION: 9, PERMISSION_DENIED: 7, ABORTED: 10 }

const rot = () => `projects/${serviceAccount().project_id}/databases/(default)/documents`
const URL_ROT = 'https://firestore.googleapis.com/v1/'

async function kall<T>(metode: string, url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(URL_ROT + url, {
    method: metode,
    headers: { Authorization: `Bearer ${await tilgangstoken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } }
  // Et manglende dokument ved lesing er ikke en feil – get() gir exists: false.
  if (res.status === 404 && metode === 'GET') return { status: 404, data }
  if (!res.ok) {
    const status = data.error?.status ?? ''
    throw new FirestoreFeil(`Firestore ${res.status} ${status}: ${data.error?.message ?? ''}`, GRPC[status] ?? 13)
  }
  return { status: res.status, data }
}

async function commit(...writes: FsVerdi[]): Promise<void> {
  await kall('POST', `${rot()}:commit`, { writes })
}

// --- Skriveoperasjoner (én per dokument; commit tar én eller flere) ---------

function updateWrite(navn: string, patch: Record<string, unknown>, sist?: unknown): FsVerdi {
  const fields: Record<string, FsVerdi> = {}
  const maske: string[] = []
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    const deler = k.split('.')
    if (!(v instanceof Sentinel)) {
      maske.push(sti(deler))
      let mal = fields
      for (const d of deler.slice(0, -1)) {
        mal[d] ??= { mapValue: { fields: {} } }
        mal = (mal[d].mapValue as { fields: Record<string, FsVerdi> }).fields
      }
      mal[deler[deler.length - 1]] = kod(v)
    }
  }
  return {
    update: { name: navn, fields },
    updateMask: { fieldPaths: maske },
    updateTransforms: transformer(patch, [], []),
    currentDocument: sist ? { updateTime: sist } : { exists: true },
  }
}

function setWrite(navn: string, data: Record<string, unknown>, opts?: { merge?: boolean }): FsVerdi {
  if (opts?.merge) {
    return {
      update: { name: navn, fields: kodFelter(data) },
      updateMask: { fieldPaths: Object.keys(data).filter((k) => !(data[k] instanceof Sentinel)).map((k) => sti([k])) },
      updateTransforms: transformer(data, [], []),
    }
  }
  return { update: { name: navn, fields: kodFelter(data) }, updateTransforms: transformer(data, [], []) }
}

function createWrite(navn: string, data: Record<string, unknown>): FsVerdi {
  return {
    update: { name: navn, fields: kodFelter(data) },
    updateTransforms: transformer(data, [], []),
    currentDocument: { exists: false },
  }
}

/**
 * Atomisk samling av skriv (som firebase-admin sin WriteBatch): enten går alle
 * gjennom, eller ingen. En create() på et dokument som finnes velter hele
 * batchen med code 6 – det brukes som lås (se functions/src/api/_lib/kreditt.ts).
 */
export class WriteBatch {
  private writes: FsVerdi[] = []
  create(ref: DocumentReference, data: Record<string, unknown>): this {
    this.writes.push(createWrite(ref.fullNavn, data))
    return this
  }
  /** Med `lastUpdateTime` feiler hele batchen (code 9) hvis dokumentet er endret siden det ble lest. */
  update(ref: DocumentReference, patch: Record<string, unknown>, krav?: { lastUpdateTime?: unknown }): this {
    this.writes.push(updateWrite(ref.fullNavn, patch, krav?.lastUpdateTime))
    return this
  }
  set(ref: DocumentReference, data: Record<string, unknown>, opts?: { merge?: boolean }): this {
    this.writes.push(setWrite(ref.fullNavn, data, opts))
    return this
  }
  async commit(): Promise<void> {
    if (this.writes.length) await commit(...this.writes)
  }
}

// --- Dokumenter og samlinger ------------------------------------------------

export class DocumentSnapshot {
  constructor(public readonly ref: DocumentReference, private readonly felter: Record<string, unknown> | null, public readonly updateTime?: string) {}
  get id() {
    return this.ref.id
  }
  get exists() {
    return this.felter !== null
  }
  data(): Record<string, unknown> | undefined {
    return this.felter ?? undefined
  }
  get(felt: string): unknown {
    let v: unknown = this.felter
    for (const d of felt.split('.')) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[d] : undefined
    return v
  }
}

export class DocumentReference {
  constructor(public readonly path: string) {}
  get id() {
    return this.path.split('/').pop()!
  }
  private get navn() {
    return `${rot()}/${this.path}`
  }
  /** Fullt ressursnavn – brukes av WriteBatch. */
  get fullNavn() {
    return this.navn
  }

  async get(): Promise<DocumentSnapshot> {
    const { status, data } = await kall<{ fields?: Record<string, FsVerdi>; updateTime?: string }>('GET', this.navn)
    return new DocumentSnapshot(this, status === 404 ? null : dekodFelter(data.fields ?? {}), data.updateTime)
  }

  /** Delvis oppdatering; nøkler kan være prikk-stier («frosset.kjopt»). Dokumentet må finnes. */
  async update(patch: Record<string, unknown>): Promise<void> {
    await commit(updateWrite(this.navn, patch))
  }

  /** Overskriver hele dokumentet (eller fletter med { merge: true }). */
  async set(data: Record<string, unknown>, opts?: { merge?: boolean }): Promise<void> {
    await commit(setWrite(this.navn, data, opts))
  }

  /** Oppretter dokumentet; feiler med code 6 (ALREADY_EXISTS) hvis det finnes. */
  async create(data: Record<string, unknown>): Promise<void> {
    await commit(createWrite(this.navn, data))
  }
}

interface Filter {
  felt: string
  verdi: unknown
}

export class Query {
  constructor(protected readonly samling: string, private readonly filtre: Filter[] = [], private readonly maks?: number) {}

  where(felt: string, op: string, verdi: unknown): Query {
    if (op !== '==') throw new Error(`Firestore-erstatningen støtter bare '==' (fikk '${op}').`)
    return new Query(this.samling, [...this.filtre, { felt, verdi }], this.maks)
  }

  limit(n: number): Query {
    return new Query(this.samling, this.filtre, n)
  }

  async get(): Promise<{ empty: boolean; size: number; docs: DocumentSnapshot[] }> {
    const filtre = this.filtre.map((f) => ({ fieldFilter: { field: { fieldPath: sti(f.felt.split('.')) }, op: 'EQUAL', value: kod(f.verdi) } }))
    const structuredQuery: FsVerdi = { from: [{ collectionId: this.samling }] }
    if (filtre.length === 1) structuredQuery.where = filtre[0]
    if (filtre.length > 1) structuredQuery.where = { compositeFilter: { op: 'AND', filters: filtre } }
    if (this.maks) structuredQuery.limit = this.maks
    const { data } = await kall<Array<{ document?: { name: string; fields?: Record<string, FsVerdi> } }>>('POST', `${rot()}:runQuery`, { structuredQuery })
    const prefiks = `${rot()}/`
    const docs = data
      .filter((r) => r.document)
      .map((r) => new DocumentSnapshot(new DocumentReference(r.document!.name.slice(prefiks.length)), dekodFelter(r.document!.fields ?? {})))
    return { empty: docs.length === 0, size: docs.length, docs }
  }
}

export class CollectionReference extends Query {
  doc(id?: string): DocumentReference {
    return new DocumentReference(`${this.samling}/${id ?? nyId()}`)
  }
  async add(data: Record<string, unknown>): Promise<DocumentReference> {
    const ref = this.doc()
    await ref.create(data)
    return ref
  }
}

function nyId(): string {
  const tegn = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const tilfeldig = crypto.getRandomValues(new Uint8Array(20))
  return Array.from(tilfeldig, (b) => tegn[b % tegn.length]).join('')
}

export const db = {
  collection: (navn: string) => new CollectionReference(navn),
  batch: () => new WriteBatch(),
}
