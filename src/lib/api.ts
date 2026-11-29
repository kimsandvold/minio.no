/**
 * Adressen til Minio-API-et (Firebase Cloud Functions). Nettsiden ligger som
 * statiske filer på webhotellet, så i produksjon går API-kall alltid hit –
 * aldri til /api på samme domene. Kan overstyres ved bygg med VITE_API_URL
 * (VITE_VIPPS_API_URL er det gamle navnet og støttes fortsatt).
 *
 * I dev (`npm run dev`) er standarden samme origin: scripts/vite-api-dev.ts
 * kjører funksjonene i functions/src/api lokalt.
 */
const FUNKSJONER = 'https://europe-west1-minio-7738e.cloudfunctions.net'

// `||`, ikke `??`: en tom linje i .env (VITE_API_URL=) skal gi standarden.
export const API_BASE = (import.meta.env.VITE_API_URL || import.meta.env.VITE_VIPPS_API_URL || (import.meta.env.DEV ? '' : FUNKSJONER)).replace(/\/$/, '')
