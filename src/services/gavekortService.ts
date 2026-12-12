import { collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { MINNE_STI } from '../data/minneSider'
import { db } from '../lib/firebase'

/**
 * Gavekort på kiste og minneskilt.
 *
 * Et gavekort gjelder ett bestemt produkt («Minneskilt 20 × 27 cm i eik»),
 * ikke et beløp – da blir det aldri mellomlegg eller restbeløp.
 *
 * Gangen:
 * 1. Giveren bestiller gavekortet og får kode og lenke på skjermen. Hun gir det
 *    videre selv – på melding, e-post eller i et kort. Siden sender ingenting.
 * 2. Giveren faktureres. Når fakturaen er betalt, aktiverer admin kortet.
 * 3. Mottakeren åpner lenken (eller taster koden), lager minnet og sender inn.
 *    Kortet markeres som innløst.
 *
 * Dokument-id-en ER koden. Reglene tillater å slå opp én kode, aldri å liste
 * dem, så koden må være umulig å gjette – derfor 8 tegn fra et alfabet på 31
 * (≈ 850 milliarder kombinasjoner). Dokumentet inneholder ingenting om giveren
 * ut over navnet hun selv vil ha på kortet.
 */

const COLLECTION = 'gavekort'

export type GavekortStatus = 'venter' | 'aktiv' | 'innlost'

export interface Gavekort {
  /** Koden, uten bindestrek. Samme som dokument-id-en. */
  kode: string
  produktId: 'kiste' | 'minneskilt'
  variant: string
  flate: string
  /** «Minneskilt 20 × 27 cm i eik» – slik det står på kortet. */
  beskrivelse: string
  /** Navnet giveren vil ha på kortet. */
  fra: string
  hilsen: string
  /** Hva giveren betaler: produkt og frakt. */
  verdi: number
  status: GavekortStatus
  createdAt?: unknown
  innlostTid?: unknown
}

export const gavekortStatusNavn: Record<GavekortStatus, string> = {
  venter: 'Venter på betaling',
  aktiv: 'Aktiv',
  innlost: 'Innløst',
}

/** Uten 0/O, 1/I/L – tegn som forveksles når koden leses fra et kort. */
const ALFABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

export function nyKode(): string {
  const tall = crypto.getRandomValues(new Uint32Array(8))
  return Array.from(tall, (n) => ALFABET[n % ALFABET.length]).join('')
}

/** «K7Q2M9XA» → «K7Q2-M9XA». */
export function visKode(kode: string): string {
  return `${kode.slice(0, 4)}-${kode.slice(4)}`
}

/** Det kunden skriver – små bokstaver, mellomrom, bindestrek – til en ren kode. */
export function rensKode(raa: string): string {
  return raa.toUpperCase().replace(/[^0-9A-Z]/g, '')
}

export function gavekortLenke(kode: string): string {
  return `${window.location.origin}${MINNE_STI}?gavekort=${kode}`
}

export async function opprettGavekort(k: Omit<Gavekort, 'status' | 'createdAt' | 'innlostTid'>): Promise<void> {
  const { kode, ...resten } = k
  await setDoc(doc(db, COLLECTION, kode), { ...resten, status: 'venter', createdAt: serverTimestamp() })
}

/** Slår opp én kode. Null hvis den ikke finnes. */
export async function hentGavekort(kode: string): Promise<Gavekort | null> {
  const ren = rensKode(kode)
  if (ren.length !== 8) return null
  const snap = await getDoc(doc(db, COLLECTION, ren))
  return snap.exists() ? ({ kode: ren, ...snap.data() } as Gavekort) : null
}

/** Mottakeren har sendt inn – reglene tillater bare aktiv → innløst. */
export async function innlosGavekort(kode: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, kode), { status: 'innlost', innlostTid: serverTimestamp() })
}

/** Alle gavekort (admin), nyeste først. */
export async function getAlleGavekort(): Promise<Gavekort[]> {
  const snap = await getDocs(query(collection(db, COLLECTION), orderBy('createdAt', 'desc')))
  return snap.docs.map((d) => ({ kode: d.id, ...d.data() } as Gavekort))
}

export async function settGavekortStatus(kode: string, status: GavekortStatus): Promise<void> {
  await updateDoc(doc(db, COLLECTION, kode), { status })
}
