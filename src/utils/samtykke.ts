/** Samtykke til besøksstatistikk. Selve lagringen og lastingen ligger i public/analyse.js. */
type Svar = 'ja' | 'nei'

declare global {
  interface Window {
    minioAnalyse?: { svar: () => Svar | null; settSvar: (svar: Svar) => void }
  }
}

export const APNE_SAMTYKKE = 'minio:apne-samtykke'

/** Siden bygges til statisk HTML – da skal spørsmålet ikke bli med i fila. */
export const prerendres = (): boolean => '__MINIO_PRERENDER' in window

/** 'nei' når analyse.js er blokkert: da lastes heller ingen statistikk. */
export const statistikkSvar = (): Svar | null => (window.minioAnalyse ? window.minioAnalyse.svar() : 'nei')

export const settStatistikkSvar = (svar: Svar): void => window.minioAnalyse?.settSvar(svar)

export const apneSamtykke = (): void => { window.dispatchEvent(new Event(APNE_SAMTYKKE)) }
