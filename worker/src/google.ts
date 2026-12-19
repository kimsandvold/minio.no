/**
 * Google-tilgang uten SDK, for Cloudflare Workers.
 *
 *  - tilgangstoken: service-kontoen signerer en JWT (RS256, WebCrypto) og
 *    bytter den mot et OAuth-token hos Google. Hurtiglagres til like før utløp.
 *  - verifiserIdToken: sjekker Firebase-innlogging (ID-token fra klienten) mot
 *    Googles offentlige nøkler, slik firebase-admin gjør.
 *
 * FIREBASE_SERVICE_ACCOUNT = hele service-account-JSON-en (Firebase Console →
 * Prosjektinnstillinger → Tjenestekontoer → Generer ny privat nøkkel), satt som
 * Worker-hemmelighet. Gratis – krever ikke Blaze.
 */

interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
}

let sa: ServiceAccount | null = null
export function serviceAccount(): ServiceAccount {
  if (sa) return sa
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT mangler i miljøet.')
  const p = JSON.parse(raw) as ServiceAccount
  p.private_key = p.private_key.replace(/\\n/g, '\n')
  sa = p
  return p
}

const enc = new TextEncoder()

function b64url(data: ArrayBuffer | Uint8Array | string): string {
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fraB64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

let signNokkel: CryptoKey | null = null
async function privatNokkel(): Promise<CryptoKey> {
  if (signNokkel) return signNokkel
  const pem = serviceAccount().private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0))
  signNokkel = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  return signNokkel
}

let token: { verdi: string; utloper: number } | null = null

/** OAuth-token for service-kontoen (Firestore + Identity Toolkit). */
export async function tilgangstoken(): Promise<string> {
  const naa = Math.floor(Date.now() / 1000)
  if (token && token.utloper - 60 > naa) return token.verdi
  const { client_email } = serviceAccount()
  const hode = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const krav = b64url(
    JSON.stringify({
      iss: client_email,
      scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit',
      aud: 'https://oauth2.googleapis.com/token',
      iat: naa,
      exp: naa + 3600,
    }),
  )
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await privatNokkel(), enc.encode(`${hode}.${krav}`))
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${hode}.${krav}.${b64url(sig)}`,
  })
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !data.access_token) throw new Error(`Google-token feilet: ${data.error_description ?? res.status}`)
  token = { verdi: data.access_token, utloper: naa + (data.expires_in ?? 3600) }
  return token.verdi
}

// --- Verifisering av Firebase ID-token -----------------------------------

const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
let jwks: { nokler: Map<string, CryptoKey>; utloper: number } | null = null

async function offentligNokkel(kid: string): Promise<CryptoKey | undefined> {
  if (!jwks || jwks.utloper < Date.now() || !jwks.nokler.has(kid)) {
    const res = await fetch(JWK_URL)
    const maxAge = Number(res.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] ?? 3600)
    const { keys } = (await res.json()) as { keys: Array<JsonWebKey & { kid: string }> }
    const nokler = new Map<string, CryptoKey>()
    for (const k of keys) {
      nokler.set(k.kid, await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']))
    }
    jwks = { nokler, utloper: Date.now() + maxAge * 1000 }
  }
  return jwks.nokler.get(kid)
}

/** Verifiserer et Firebase ID-token. Returnerer { uid } eller kaster. */
export async function verifiserIdToken(idToken: string): Promise<{ uid: string; email?: string }> {
  const [h, p, s] = idToken.split('.')
  if (!h || !p || !s) throw new Error('Ugyldig token.')
  const hode = JSON.parse(new TextDecoder().decode(fraB64url(h))) as { alg?: string; kid?: string }
  const krav = JSON.parse(new TextDecoder().decode(fraB64url(p))) as { aud?: string; iss?: string; exp?: number; iat?: number; sub?: string; email?: string }
  if (hode.alg !== 'RS256' || !hode.kid) throw new Error('Ugyldig token-algoritme.')
  const prosjekt = serviceAccount().project_id
  const naa = Date.now() / 1000
  if (krav.aud !== prosjekt || krav.iss !== `https://securetoken.google.com/${prosjekt}`) throw new Error('Token for feil prosjekt.')
  if (!krav.exp || krav.exp < naa || !krav.iat || krav.iat > naa + 300) throw new Error('Utløpt token.')
  if (!krav.sub) throw new Error('Token uten bruker.')
  const nokkel = await offentligNokkel(hode.kid)
  if (!nokkel) throw new Error('Ukjent nøkkel.')
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', nokkel, fraB64url(s), enc.encode(`${h}.${p}`))
  if (!ok) throw new Error('Ugyldig signatur.')
  return { uid: krav.sub, email: krav.email }
}

/** Slår opp en bruker (e-post) i Firebase Auth. */
export async function hentBruker(uid: string): Promise<{ uid: string; email?: string; emailVerified: boolean }> {
  const prosjekt = serviceAccount().project_id
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${prosjekt}/accounts:lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await tilgangstoken()}` },
    body: JSON.stringify({ localId: [uid] }),
  })
  const data = (await res.json()) as { users?: Array<{ localId: string; email?: string; emailVerified?: boolean }> }
  const u = data.users?.[0]
  if (!res.ok || !u) throw new Error('Fant ikke brukeren.')
  return { uid: u.localId, email: u.email, emailVerified: u.emailVerified === true }
}
