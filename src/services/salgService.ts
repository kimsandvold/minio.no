import { collection, getDocs, limit, orderBy, query, type Timestamp } from 'firebase/firestore'
import { db } from '../lib/firebase'

/**
 * Salgsreskontroen (`salg`) – skrives bare av serveren (api/_lib/salg.ts) og
 * leses bare av admin (firestore.rules).
 */
export type SalgLeverandor = 'vipps' | 'stripe' | 'manuell' | 'kreditt'

export interface Salg {
  id: string
  leverandor: SalgLeverandor
  referanse: string
  /** Penger inn. Gavekortsaldo brukt i kjøpet står i kredittKr. */
  belopKr: number
  kredittKr?: number
  vare: 'plan' | 'soknad' | 'cnc' | 'bundle' | 'gavekort' | 'pakke' | 'del'
  prosjektId: string
  templateId: string
  designNavn: string
  ferdigDesignId: string | null
  ferdigNavn: string | null
  uid: string
  epost: string
  createdAt?: Timestamp
}

export async function hentSalg(maks = 2000): Promise<Salg[]> {
  const snap = await getDocs(query(collection(db, 'salg'), orderBy('createdAt', 'desc'), limit(maks)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Salg)
}

/**
 * Visningsnavn per modell. Holdt her (ikke via designer-registeret) så
 * admin-bunten slipper å dra med seg three.js og alle templatene.
 */
const PRODUKTNAVN: Record<string, string> = {
  plantekasse: 'Plantekasse',
  varmepumpehus: 'Varmepumpehus',
  fuglekasse: 'Fuglekasse',
  arbeidsbenk: 'Arbeidsbenk',
  badstue: 'Badstue',
  hagebenk: 'Hagebenk',
  hagebord: 'Hagebord',
  hagesofa: 'Hagesofa',
  hjornesofa: 'Hjørnesofa',
  putekasse: 'Putekasse',
  hagebod: 'Hagebod',
  lekehus: 'Lekehus',
  levegg: 'Levegg',
  solseng: 'Solseng',
  utedusj: 'Utedusj',
  hagepakke: 'Hagepakken',
  carport: 'Carport',
  terrasse: 'Terrasse',
  pergola: 'Pergola',
  utekjokken: 'Utekjøkken',
  soppelboder: 'Søppelbod',
  vedskjul: 'Vedskjul',
  postkassestativer: 'Postkassestativ',
  utedo: 'Utedo',
  garasje: 'Garasje',
  drivhus: 'Drivhus',
  gavekort: 'Gavekort',
}

export const produktNavn = (id: string): string =>
  PRODUKTNAVN[id] ?? (id ? id.charAt(0).toUpperCase() + id.slice(1) : 'Ukjent')

export const VARE_NAVN: Record<Salg['vare'], string> = {
  plan: 'Byggeplan',
  soknad: 'Søknadshefte',
  cnc: 'Maskinfiler',
  bundle: 'Komplett pakke',
  gavekort: 'Gavekort',
  pakke: 'Planpakke',
  del: '3D-printet del',
}

export const LEVERANDOR_NAVN: Record<SalgLeverandor, string> = {
  vipps: 'Vipps',
  stripe: 'Kort (Stripe)',
  manuell: 'Manuell / faktura',
  kreditt: 'Gavekortsaldo',
}
