/**
 * Dagens dato for alt som følger kalenderen (jul, romjul, nyttår, gaver).
 *
 * - `?dato=2027-01-02` i adressen viser siden slik den blir den dagen.
 * - Prerenderingen kan sette en dato (PRERENDER_DATO), så sidene som bygges
 *   dagen før et skifte får riktig tekst.
 */
declare global {
  interface Window {
    __MINIO_PRERENDER?: { dato?: string }
  }
}

export const erPrerender = (): boolean => typeof window !== 'undefined' && !!window.__MINIO_PRERENDER

export function naa(): Date {
  if (typeof window === 'undefined') return new Date()
  const raa = window.__MINIO_PRERENDER?.dato ?? new URLSearchParams(window.location.search).get('dato')
  const m = raa ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(raa) : null
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : new Date()
}
