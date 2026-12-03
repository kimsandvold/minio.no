import type { Timestamp } from 'firebase/firestore'

/** Samlingene en bestilling kan komme fra – samme liste som på serveren. */
export type VurderingKilde = 'orders' | 'graveringBestillinger' | 'designForesporsler'

/** Liten status som serveren skriver på bestillingen (`<kilde>/{id}.vurdering`). */
export interface VurderingMerke {
  token?: string
  /** 'ÅÅÅÅ-MM-DD' for siste utsending. */
  sendtDato?: string
  /** Antall utsendinger (1 = første, 2+ = påminnelser). */
  antall?: number
  besvart?: boolean
  besvartDato?: string
  /** Snitt av produkt og kommunikasjon. */
  snitt?: number
}

/** Hele vurderingen – bare admin kan lese den (vurderinger/{token}). */
export interface Vurdering {
  id: string
  kilde: VurderingKilde
  kildeId: string
  kategori: string
  produkt: string
  navn: string
  epost: string
  sendt?: Timestamp
  antallSendt?: number
  besvart: boolean
  besvartDato?: string
  produktScore?: number
  kommunikasjonScore?: number
  tekst?: string
  visningsnavn?: string
  /** Kunden har sagt ja til at vurderingen vises på nettsiden. */
  samtykke?: boolean
  publisert: boolean
}

/** Den offentlige kopien (omtaler/{token}) – uten e-post. */
export interface Omtale {
  id: string
  navn: string
  produkt: string
  kategori: string
  produktScore: number
  kommunikasjonScore: number
  tekst: string
  /** 'ÅÅÅÅ-MM-DD' */
  dato: string
}

/** Kategori (= produktsidens slug) → lesbart navn. */
export const kategoriNavn: Record<string, string> = {
  hundehus: 'Hundehus', kattehus: 'Kattehus', plantekasser: 'Plantekasse', varmepumpehus: 'Varmepumpehus',
  soppelboder: 'Søppelbod', vedskjul: 'Vedskjul', postkassestativer: 'Postkassestativ',
  robotklippergarasje: 'Robotklippergarasje', levegger: 'Levegg', 'pidestall-krakk': 'Pidestall', gravering: 'Gravering',
  byggeplan: 'Byggeplan', annet: 'Annet',
}
