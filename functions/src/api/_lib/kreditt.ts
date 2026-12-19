/**
 * Gavekortsaldo på kontoen («kreditt») – server-autoritativt.
 *
 * Et innløst gavekort blir saldo på mottakerens konto, og saldoen trekkes
 * automatisk når hun kjøper en byggeplan. Dekker den ikke hele prisen, betaler
 * hun resten med kort.
 *
 *   kreditt/{uid}                   { saldo, versjon, updatedAt }
 *   kredittLogg/{uid}-{versjon}     én post per endring (hovedbok)
 *
 * Ingen saldo kan brukes to ganger, selv med to faner som kjøper samtidig:
 * hver endring skriver loggposten for NESTE versjon med create() i samme
 * atomiske batch som den nye saldoen. To samtidige endringer leser samme
 * versjon, prøver å opprette samme loggpost, og bare én av dem går gjennom –
 * den andre leser på nytt og prøver igjen (eller får «ikke nok saldo»).
 *
 * Klienten kan verken lese eller skrive disse samlingene (firestore.rules);
 * saldoen hentes via /api/kreditt/status.
 */
import { FieldValue, type WriteBatch } from 'firebase-admin/firestore'
import { db } from './firebaseAdmin'
import { HttpError } from './http'

export const KREDITT = 'kreditt'
export const KREDITT_LOGG = 'kredittLogg'
/** Lås som hindrer at samme reservasjon frigis (krediteres tilbake) to ganger. */
const FRIGITT = 'kredittFrigitt'

export type KredittType = 'gavekort' | 'kjop' | 'reservert' | 'frigitt'
export type Reservasjon = 'aktiv' | 'brukt' | 'frigitt'

export interface KredittPost {
  uid: string
  /** Positiv = inn på kontoen, negativ = brukt/reservert. */
  endring: number
  saldoEtter: number
  type: KredittType
  /** Slik posten vises for kunden: «Gavekort K7Q2-M9XA», «Byggeplan – Carport». */
  tekst: string
  kode?: string
  prosjektId?: string
  vare?: string
  sessionId?: string
  reservasjon?: Reservasjon
  /** Reservasjonen en «frigitt»-post betaler tilbake. */
  gjelder?: string
}

/** Kastes når en ekstra lås i batchen (ikke versjonen) allerede finnes. */
export class LaasFeil extends Error {}

const erFinnes = (e: unknown) => (e as { code?: number }).code === 6

export async function hentSaldo(uid: string): Promise<{ saldo: number; versjon: number }> {
  const snap = await db.collection(KREDITT).doc(uid).get()
  const d = snap.exists ? (snap.data() as { saldo?: number; versjon?: number }) : {}
  return { saldo: Math.max(0, Math.round(d.saldo ?? 0)), versjon: d.versjon ?? 0 }
}

/**
 * Endrer saldoen atomisk og fører en loggpost. `ekstra` legger flere skriv i
 * samme batch – en create() der er en lås: finnes dokumentet, skjer ingenting
 * (LaasFeil), og saldoen er urørt.
 */
export async function endreKreditt(
  uid: string,
  endring: number,
  post: Omit<KredittPost, 'uid' | 'endring' | 'saldoEtter'>,
  ekstra?: (b: WriteBatch, loggId: string) => void,
): Promise<{ loggId: string; saldo: number }> {
  if (!Number.isInteger(endring) || endring === 0) throw new Error(`Ugyldig kredittendring: ${endring}`)
  for (let forsok = 0; forsok < 5; forsok++) {
    const { saldo, versjon } = await hentSaldo(uid)
    const ny = saldo + endring
    if (ny < 0) throw new HttpError(409, 'Gavekortsaldoen er ikke stor nok lenger. Last siden på nytt.')
    const loggId = `${uid}-${versjon + 1}`
    const b = db.batch()
    b.create(db.collection(KREDITT_LOGG).doc(loggId), {
      ...rens(post),
      uid,
      endring,
      saldoEtter: ny,
      createdAt: FieldValue.serverTimestamp(),
    })
    b.set(db.collection(KREDITT).doc(uid), { saldo: ny, versjon: versjon + 1, updatedAt: FieldValue.serverTimestamp() })
    ekstra?.(b, loggId)
    try {
      await b.commit()
      return { loggId, saldo: ny }
    } catch (e) {
      if (!erFinnes(e)) throw e
      // Var det versjonen (noen andre rakk det først) eller en av låsene?
      const naa = await hentSaldo(uid)
      if (naa.versjon === versjon) throw new LaasFeil('Allerede gjennomført.')
    }
  }
  throw new HttpError(503, 'Saldoen ble endret samtidig flere ganger. Prøv igjen.')
}

/** Holder av saldo til en kortbetaling for resten er gjennomført. */
export async function reserver(uid: string, belop: number, info: { prosjektId: string; vare: string; tekst: string }): Promise<string> {
  const { loggId } = await endreKreditt(uid, -belop, { type: 'reservert', reservasjon: 'aktiv', ...info })
  return loggId
}

export async function knyttSession(loggId: string, sessionId: string): Promise<void> {
  await db.collection(KREDITT_LOGG).doc(loggId).update({ sessionId })
}

/** Kortbetalingen gikk gjennom: reservasjonen er brukt for godt. */
export async function brukReservasjon(loggId: string): Promise<void> {
  const ref = db.collection(KREDITT_LOGG).doc(loggId)
  const snap = await ref.get()
  if (!snap.exists) return
  const r = snap.get('reservasjon')
  if (r === 'aktiv') await ref.update({ reservasjon: 'brukt' })
  // Skal ikke kunne skje: økten frigis bare når den er utløpt, og en utløpt
  // økt kan ikke betales. Logges, så det blir sett.
  else if (r === 'frigitt') console.error(`[kreditt] Reservasjon ${loggId} var frigitt, men betalingen gikk gjennom.`)
}

/** Betaler en reservasjon tilbake til saldoen. Trygg å kalle flere ganger. */
export async function frigiReservasjon(loggId: string): Promise<void> {
  const ref = db.collection(KREDITT_LOGG).doc(loggId)
  const snap = await ref.get()
  if (!snap.exists || snap.get('reservasjon') !== 'aktiv') return
  const p = snap.data() as KredittPost
  try {
    await endreKreditt(p.uid, -p.endring, { type: 'frigitt', tekst: 'Betaling avbrutt – saldo tilbake', gjelder: loggId, prosjektId: p.prosjektId }, (b) => {
      b.create(db.collection(FRIGITT).doc(loggId), { createdAt: FieldValue.serverTimestamp() })
      b.update(ref, { reservasjon: 'frigitt' })
    })
  } catch (e) {
    if (!(e instanceof LaasFeil)) throw e
  }
}

/** Aktive reservasjoner for en bruker (med id). */
export async function aktiveReservasjoner(uid: string): Promise<Array<KredittPost & { id: string; opprettetMs: number }>> {
  const snap = await db.collection(KREDITT_LOGG).where('uid', '==', uid).where('reservasjon', '==', 'aktiv').limit(20).get()
  return snap.docs.map((d) => {
    const data = d.data() as KredittPost & { createdAt?: { toMillis?: () => number } }
    return { ...data, id: d.id, opprettetMs: data.createdAt?.toMillis?.() ?? 0 }
  })
}

/** Firestore tar ikke undefined – fjern tomme felt. */
function rens<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}
