import type { Plukk } from '../deler/lager'
import type { Oppfolging } from './oppfolging'
import type { Byggekalkyle } from '../utils/byggekalkyle'

/**
 * Forespørsel fra designverktøyet. Kunden ber om å få designet bygget
 * («ferdig»), kappet som materialpakke («materialpakke») eller om å kjøpe
 * byggeplanen («byggeplan»).
 *
 * «byggeplan» kommer ikke lenger inn: planer kjøpes med kort. Typen står igjen
 * for gamle bestillinger mot faktura, som bærer tilgangskoden kunden fikk.
 * Koden ligger KUN på forespørselen (som bare admin kan lese).
 */
export type ForesporselType = 'ferdig' | 'materialpakke' | 'byggeplan'
/** `akseptert` = kunden har godtatt tilbudet, og jobben kan planlegges. */
export type ForesporselStatus = 'ny' | 'besvart' | 'akseptert' | 'lukket'

export interface DesignForesporsel extends Oppfolging {
  id?: string
  userId: string
  userEmail: string
  type: ForesporselType
  produktId: string
  produktNavn: string
  designNavn: string
  /** Kort teknisk sammendrag av designet (bom.sammendrag). */
  sammendrag: string
  /**
   * Alle valg kunden gjorde, én «Etikett: verdi» per linje (se
   * src/designer/konfigTekst.ts). Mangler på eldre forespørsler.
   */
  konfigurasjon?: string
  /** Rå config + maling, så designet kan gjenskapes nøyaktig. */
  config?: Record<string, number | string | boolean>
  /** 3D-printede deler: alle typene i bestillingen. Eldre ordrer har bare `config`. */
  deler?: Array<Record<string, number | string | boolean>>
  overrides?: Record<string, unknown>
  /** Ytre mål, f.eks. «300 × 250 cm». */
  maal: string
  /** Grunnflate i m² (null hvis ikke relevant). */
  arealM2: number | null
  /** Veiledende materialkostnad (kr). */
  estimatKr: number
  /** Veiledende pris for valgt leveranse (kr). */
  prisEstimatKr: number
  /** Kundens fritekst til admin. */
  melding: string
  /** Betalt med kort ved bestilling (3D-printede deler). Settes bare av serveren. */
  betalt?: boolean
  /** 3D-printede deler: hva som ble tatt fra lageret, og hva som må skrives ut. */
  plukk?: Plukk
  /** Designets Firestore-id. Settes på 'byggeplan'-forespørsler. */
  designId?: string
  /**
   * 6-sifret tilgangskode kunden får når betalingen er mottatt. Settes kun av
   * serveren, og feltet er ikke lesbart for kunden (se firestore.rules).
   */
  /** Fakturaopplysninger for byggeplan-bestillinger. Bare på eldre bestillinger (faktura er avviklet). */
  kunde?: { fulltNavn: string; epost: string; mobil: string; adresse: string; postnr: string; poststed: string }
  tilgangskode?: string
  /**
   * Gikk varsel-e-posten til admin ut? Bare på eldre bestillinger (faktura er avviklet). false =
   * e-posten feilet eller mangler konfigurasjon (RESEND_API_KEY / EPOST_FRA /
   * ADMIN_EPOST); forespørselen og koden ligger uansett her.
   */
  adminVarslet?: boolean
  /** Admins egen utregning av byggeprisen. Kunden kan ikke lese den. */
  kalkyle?: Byggekalkyle
  status: ForesporselStatus
  createdAt?: unknown
}

export const foresporselTypeLabel: Record<ForesporselType, string> = {
  ferdig: 'Ferdig bygget',
  materialpakke: 'Materialpakke',
  byggeplan: 'Byggeplan (kode)',
}

export const foresporselStatusLabel: Record<ForesporselStatus, string> = {
  ny: 'Ny',
  besvart: 'Besvart',
  akseptert: 'Akseptert',
  lukket: 'Lukket',
}
