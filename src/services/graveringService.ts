import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Valg } from '../data/gravering'
import type { Oppfolging } from '../types/oppfolging'

/**
 * Graveringsbestillinger.
 *
 * MERK at innlogging kreves i praksis: skjemaet ligger bak `KreverInnlogging`,
 * fordi varen faktureres og vi må vite hvem kunden er. Firestore-reglene er
 * likevel skrevet slik at opprettelse er mulig uten pålogging – de validerer
 * feltene, ikke identiteten. Ikke les den åpenheten som at veien er åpen; det
 * er porten i brukergrensesnittet som gjelder, og /api/gravering/bestill
 * krever derfor også et gyldig ID-token.
 *
 * Dokumentet bærer hele produksjonsgrunnlaget: valgene kunden gjorde, og den
 * ferdige SVG-en med teksten konvertert til kurver. Da kan graveringen kjøres
 * uten å åpne konfiguratoren på nytt, og uten at riktig skrift er installert.
 * Reglene i firestore.rules låser lesing til admin.
 */

const COLLECTION = 'graveringBestillinger'

/**
 * `besvart` = tilbud og korrektur er sendt. `akseptert` = kunden har godtatt,
 * og jobben kan planlegges og graveres.
 */
export type GraveringStatus = 'ny' | 'besvart' | 'akseptert' | 'lukket'

export interface GraveringBestilling extends Oppfolging {
  id?: string
  /**
   * Felles id for varene i samme bestilling. Hver vare lagres som sitt eget
   * dokument – de har hver sin produksjonsfil – men hører sammen i admin.
   */
  ordreId: string
  /** Antall like eksemplarer av denne varen. */
  antall: number
  navn: string
  epost: string
  telefon: string
  /** Leveringsadresse – varen sendes i posten og faktureres ved utsending. */
  adresse: string
  postnr: string
  sted: string
  melding: string
  produktId: string
  produktNavn: string
  /** Lesbar spesifikasjon, samme tekst som e-postvarselet får. */
  sammendrag: string
  maal: string
  prisSum: number
  /** Hele konfigurasjonen, slik at motivet kan gjenskapes i konfiguratoren. */
  valg: Valg
  /** Produksjonsfila. Tekst er kurver – ingen skriftavhengighet. */
  svg: string
  filnavn: string
  status: GraveringStatus
  createdAt?: unknown
}

export const graveringStatusLabel: Record<GraveringStatus, string> = {
  ny: 'Ny',
  besvart: 'Besvart',
  akseptert: 'Akseptert',
  lukket: 'Lukket',
}

type NyBestilling = Omit<GraveringBestilling, 'id' | 'status' | 'createdAt'>

/**
 * Lagrer bestillingen med SVG-en. Returnerer dokument-id-en.
 *
 * En graveringsbestilling er akseptert fra start: kunden har sett ferdig
 * design og endelig pris i konfiguratoren, så det er ikke noe tilbud å vente
 * på. Den kan planlegges med én gang.
 *
 * Reglene i firestore.rules godtar `akseptert` ved opprettelse. Er de ikke
 * publisert ennå, avvises den – da lagres bestillingen som `ny` i stedet, så
 * ingen bestilling går tapt mens reglene og koden er i utakt.
 */
export async function lagreGravering(b: NyBestilling): Promise<string> {
  const lagre = (status: GraveringStatus) =>
    addDoc(collection(db, COLLECTION), { ...b, status, createdAt: serverTimestamp() })
  try {
    return (await lagre('akseptert')).id
  } catch (feil) {
    if ((feil as { code?: string })?.code !== 'permission-denied') throw feil
    return (await lagre('ny')).id
  }
}

/** Alle graveringsbestillinger (admin). Nyeste først. */
export async function getAlleGraveringer(): Promise<GraveringBestilling[]> {
  const snap = await getDocs(query(collection(db, COLLECTION), orderBy('createdAt', 'desc')))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as GraveringBestilling))
}

export async function oppdaterGraveringStatus(id: string, status: GraveringStatus): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { status })
}

/**
 * Setter «gjort»/«sendt»/«fakturert»-markørene (admin).
 *
 * Markeres per vare, ikke per ordre: hver vare har sin egen produksjonsfil og
 * kan graveres på hver sin dag. Hører flere varer til samme `ordreId`, hukes
 * de av hver for seg – fakturaen dekker dem likevel samlet.
 */
export async function oppdaterGraveringOppfolging(id: string, endring: Oppfolging): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { ...endring })
}

/**
 * Hvor mange graveringer som venter på faktura – til dashbordet.
 *
 * Teller på serveren i stedet for å hente dokumentene: hver gravering bærer
 * produksjons-SVG-en (opptil 400 kB), og dashbordet skal ikke laste ned alle
 * for å vise ett tall.
 *
 * Regnes som «alle minus fakturerte», ikke som et oppslag på fakturert ==
 * false: bestillinger fra før oppfølgingsfeltene fantes mangler feltet helt,
 * og et likhetsoppslag ville hoppet over nettopp dem.
 */
export async function antallUfakturerteGraveringer(): Promise<number> {
  const [alle, fakturerte] = await Promise.all([
    getCountFromServer(collection(db, COLLECTION)),
    getCountFromServer(query(collection(db, COLLECTION), where('fakturert', '==', true))),
  ])
  return alle.data().count - fakturerte.data().count
}
