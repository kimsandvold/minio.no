import type { Timestamp } from 'firebase/firestore'

/**
 * Et ferdigdesign i butikken: en forhåndsdesignet modell admin har laget i
 * designverktøyet og publisert for salg. Dokument-id = slug (brukes i URL-en
 * /ferdige-design/<slug>).
 *
 * Kjøp = kunden får sin egen kopi som et vanlig DesignerProsjekt med
 * `ferdigDesignId`, og betaler via den vanlige flyten. Serveren bruker `pris`
 * herfra så lenge kopien er identisk med ferdigdesignet (api/_lib/pricing.ts).
 */
export interface FerdigDesign {
  id: string
  templateId: string
  navn: string
  /** Én linje til kort og oversikt. */
  kortBeskrivelse: string
  /** Lengre tekst til produktsiden (avsnitt skilles med tom linje). */
  beskrivelse: string
  /** Pris for byggeplanen (kr). */
  pris: number
  config: Record<string, number | string | boolean>
  overrides?: Record<string, { treslag: string; farge: string }>
  /** Produktbilde (WebP data-URL, transparent bakgrunn) rendret fra 3D-modellen. */
  bilde?: string
  /** Satt på lister: bildet er ikke med og må hentes for seg (lagres ikke). */
  bildeSeparat?: boolean
  maalTekst?: string
  arealTekst?: string
  /** Veiledende materialkostnad da det ble publisert. */
  estimatKr?: number
  publisert: boolean
  /** Lavere tall vises først. */
  rekkefolge?: number
  createdAt?: Timestamp
  updatedAt?: Timestamp
}
