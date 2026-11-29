/**
 * Minimale forespørsels-/svartyper for endepunktene. Firebase Functions (v2,
 * `onRequest`) gir Express-objekter, som oppfyller disse – handlerne er dermed
 * ikke bundet til noen bestemt plattform.
 */
export interface ApiRequest {
  method?: string
  path?: string
  headers: Record<string, string | string[] | undefined>
  // Kroppen er allerede JSON-parset av plattformen; handlerne validerer selv.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body?: any
  /** Uendret kropp – Stripe-signaturen må verifiseres mot denne. */
  rawBody?: Buffer
}

export interface ApiResponse {
  status(code: number): ApiResponse
  json(body: unknown): unknown
  send(body?: unknown): unknown
  end(): unknown
  setHeader(name: string, value: string): unknown
}
