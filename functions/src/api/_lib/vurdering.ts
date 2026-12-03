/**
 * Felles for kundevurderinger (vurdering/send, vurdering/hent, vurdering/svar).
 *
 * Flyt: admin trykker «Send vurderingsepost» på en bestilling → vi lager en
 * hemmelig lenke (token) og sender den til kunden → kunden gir stjerner og
 * fritekst uten å logge inn → admin velger om svaret publiseres på nettsiden.
 *
 * Data:
 *  - vurderinger/{token}  – hele svaret, med kundens navn og e-post. Bare admin
 *                           kan lese (firestore.rules); kun serveren skriver.
 *  - <kilde>/{id}.vurdering – liten status på bestillingen, vises i admin.
 *  - omtaler/{token}      – den offentlige kopien når admin publiserer. Ingen
 *                           e-post; kun det kunden har sagt ja til å vise.
 */
import { randomBytes } from 'node:crypto'
import type { ApiRequest, ApiResponse } from './typer'
import { adminAuth, db } from './firebaseAdmin'
import { applyCors, HttpError } from './http'

/** Samlingene en bestilling kan komme fra. */
export const KILDER = ['orders', 'graveringBestillinger', 'designForesporsler'] as const
export type Kilde = (typeof KILDER)[number]

/** Samme admin som i firestore.rules (erAdmin): bekreftet Google-konto. */
const ADMIN_EPOST = 'kimsandvold@gmail.com'

/** Verifiserer at kallet kommer fra admin. Kaster 401/403 ellers. */
export async function requireAdmin(req: ApiRequest): Promise<void> {
  const header = String(req.headers.authorization ?? '')
  const match = header.match(/^Bearer (.+)$/)
  if (!match) throw new HttpError(401, 'Du må være innlogget.')
  let decoded
  try {
    decoded = await adminAuth.verifyIdToken(match[1])
  } catch {
    throw new HttpError(401, 'Ugyldig eller utløpt innlogging.')
  }
  if (decoded.email !== ADMIN_EPOST || decoded.email_verified !== true) {
    throw new HttpError(403, 'Kun for admin.')
  }
}

/**
 * POST-handler uten innlogging, for kunden som svarer via lenken. Tokenet i
 * kroppen er selve tilgangen – det er langt og tilfeldig, og gir bare tilgang
 * til én vurdering.
 */
export function offentligPost(fn: (req: ApiRequest) => Promise<unknown>) {
  return async (req: ApiRequest, res: ApiResponse) => {
    applyCors(res, req)
    if (req.method === 'OPTIONS') return res.status(204).end()
    if (req.method !== 'POST') return res.status(405).json({ error: 'Kun POST er støttet.' })
    try {
      return res.status(200).json(await fn(req))
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500
      const message = e instanceof Error ? e.message : 'Ukjent feil'
      if (status >= 500) console.error('[vurdering]', message)
      return res.status(status).json({ error: message })
    }
  }
}

/** Langt, tilfeldig og URL-trygt – kan ikke gjettes. */
export function nyttToken(): string {
  return randomBytes(18).toString('base64url')
}

export function gyldigToken(t: unknown): t is string {
  return typeof t === 'string' && /^[A-Za-z0-9_-]{20,40}$/.test(t)
}

/** Dagens dato 'ÅÅÅÅ-MM-DD' i norsk tid – samme format som oppfølgingsdatoene. */
export function idagNorsk(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Oslo' }).format(new Date())
}

/**
 * Produktkategori = slug for produktsiden omtalen vises på. Matcher på navnet,
 * så nye varianter («Plantekasse – hjørne») havner riktig uten ny kode.
 */
export function kategoriFra(navn: string): string {
  const n = navn.toLowerCase()
  const kart: Array<[RegExp, string]> = [
    [/hundehus/, 'hundehus'],
    [/kattehus/, 'kattehus'],
    [/plantekasse|blomsterkasse/, 'plantekasser'],
    [/varmepumpe/, 'varmepumpehus'],
    [/søppel|soppel/, 'soppelboder'],
    [/vedskjul/, 'vedskjul'],
    [/postkasse/, 'postkassestativer'],
    [/robotklipper/, 'robotklippergarasje'],
    [/levegg/, 'levegger'],
    [/pidestall|krakk/, 'pidestall-krakk'],
    [/graver|skjærefjøl|skjaerefjol|kjevle|skilt/, 'gravering'],
  ]
  for (const [re, slug] of kart) if (re.test(n)) return slug
  return 'annet'
}

export interface KildeData {
  navn: string
  epost: string
  produkt: string
  kategori: string
  /** Status som allerede står på bestillingen. */
  vurdering?: { token?: string; besvart?: boolean; antall?: number }
}

/** Leser bestillingen og henter ut navn, e-post og hva som ble kjøpt. */
export async function lesKilde(kilde: Kilde, id: string): Promise<KildeData> {
  const snap = await db.collection(kilde).doc(id).get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke bestillingen.')
  const d = snap.data() as Record<string, unknown>
  const vurdering = d.vurdering as KildeData['vurdering']

  if (kilde === 'orders') {
    const varer = (d.items as Array<{ type?: string }> | undefined) ?? []
    const typer = [...new Set(varer.map((v) => String(v.type ?? '').trim()).filter(Boolean))]
    const produkt = typer.length ? typer.join(', ') : 'bestillingen din'
    return {
      navn: String(d.customerName ?? d.userName ?? ''),
      epost: String(d.customerEmail ?? d.userEmail ?? ''),
      produkt,
      kategori: kategoriFra(typer[0] ?? ''),
      vurdering,
    }
  }
  if (kilde === 'graveringBestillinger') {
    const produkt = String(d.produktNavn ?? 'graveringen din')
    return { navn: String(d.navn ?? ''), epost: String(d.epost ?? ''), produkt, kategori: 'gravering', vurdering }
  }
  // designForesporsler – byggeplan, ferdig bygg eller materialpakke
  const kunde = (d.kunde as { fulltNavn?: string; epost?: string } | undefined) ?? {}
  const produktNavn = String(d.produktNavn ?? '')
  const typeNavn: Record<string, string> = { byggeplan: 'byggeplan', ferdig: 'ferdig bygg', materialpakke: 'materialpakke' }
  const produkt = [produktNavn, typeNavn[String(d.type)]].filter(Boolean).join(' – ') || 'bestillingen din'
  const kategori = kategoriFra(`${d.produktId ?? ''} ${produktNavn}`)
  return {
    navn: String(kunde.fulltNavn ?? d.userName ?? ''),
    epost: String(kunde.epost ?? d.userEmail ?? ''),
    produkt,
    kategori: kategori === 'annet' ? 'byggeplan' : kategori,
    vurdering,
  }
}

export function fornavn(navn: string): string {
  return navn.trim().split(/\s+/)[0] ?? ''
}

/** «Kari Nordmann» → «Kari N.» – forslag til visningsnavn ved publisering. */
export function visningsnavnForslag(navn: string): string {
  const deler = navn.trim().split(/\s+/).filter(Boolean)
  if (deler.length === 0) return ''
  if (deler.length === 1) return deler[0]
  return `${deler[0]} ${deler[deler.length - 1][0].toUpperCase()}.`
}

export function vurderingRef(token: string) {
  return db.collection('vurderinger').doc(token)
}
