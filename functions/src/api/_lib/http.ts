/**
 * Felles HTTP-hjelpere for Vipps-endepunktene: CORS, metode-sjekk og
 * verifisering av Firebase-innlogging (ID-token i Authorization-headeren).
 */
import type { ApiRequest, ApiResponse } from './typer'
import { adminAuth } from './firebaseAdmin'

// Tillatte opphav for CORS: nettsiden (webhotellet) og lokal utvikling. API-et
// kjører på cloudfunctions.net, så nettleseren krever CORS for alle kall.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://minio.no,https://www.minio.no,http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export function applyCors(res: ApiResponse, req?: ApiRequest): void {
  const origin = String(req?.headers.origin ?? '')
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0])
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

/** Verifiserer ID-tokenet og returnerer uid. Kaster HttpError(401) ellers. */
export async function requireUid(req: ApiRequest): Promise<string> {
  const header = String(req.headers.authorization ?? '')
  const match = header.match(/^Bearer (.+)$/)
  if (!match) throw new HttpError(401, 'Du må være innlogget.')
  try {
    const decoded = await adminAuth.verifyIdToken(match[1])
    return decoded.uid
  } catch {
    throw new HttpError(401, 'Ugyldig eller utløpt innlogging.')
  }
}

/**
 * Kjører en POST-handler med CORS, OPTIONS-preflight, metode-sjekk og felles
 * feilhåndtering. Handleren returnerer et objekt som sendes som JSON.
 */
export function postHandler(
  fn: (req: ApiRequest, uid: string) => Promise<unknown>,
) {
  return async (req: ApiRequest, res: ApiResponse) => {
    applyCors(res, req)
    if (req.method === 'OPTIONS') return res.status(204).end()
    if (req.method !== 'POST') return res.status(405).json({ error: 'Kun POST er støttet.' })
    try {
      const uid = await requireUid(req)
      const data = await fn(req, uid)
      return res.status(200).json(data)
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500
      const message = e instanceof Error ? e.message : 'Ukjent feil'
      if (status >= 500) console.error('[vipps]', message)
      return res.status(status).json({ error: message })
    }
  }
}

/**
 * Som postHandler, men UTEN innlogging – for gavekortkjøp, der giveren ikke
 * skal måtte lage konto for å gi bort en gave. Handleren får ingen uid, og må
 * selv sørge for at den ikke gir fra seg noe den som spør ikke har krav på.
 */
export function apenPostHandler(fn: (req: ApiRequest) => Promise<unknown>) {
  return async (req: ApiRequest, res: ApiResponse) => {
    applyCors(res, req)
    if (req.method === 'OPTIONS') return res.status(204).end()
    if (req.method !== 'POST') return res.status(405).json({ error: 'Kun POST er støttet.' })
    try {
      return res.status(200).json(await fn(req))
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500
      const message = e instanceof Error ? e.message : 'Ukjent feil'
      if (status >= 500) console.error('[api]', message)
      return res.status(status).json({ error: status >= 500 ? 'Noe gikk galt hos oss. Prøv igjen om litt.' : message })
    }
  }
}

/** Opphavet kunden kom fra, hvis det er et av våre – ellers nettstedet. */
export function trygtOpphav(raa: unknown): string {
  const o = String(raa ?? '').replace(/\/$/, '')
  return ALLOWED_ORIGINS.includes(o) ? o : (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')
}
