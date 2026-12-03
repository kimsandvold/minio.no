import { collection, deleteDoc, doc, getDocs, orderBy, query, setDoc, updateDoc, where, limit } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { API_BASE } from '../lib/api'
import type { Omtale, Vurdering, VurderingKilde } from '../types/vurdering'

/**
 * Kundevurderinger. Utsending og kundens svar går via API-et (Cloud
 * Functions) – bare serveren kan lage og besvare en vurdering. Admin leser
 * svarene og publiserer direkte i Firestore (se firestore.rules).
 */

async function post<T>(sti: string, body: unknown, medInnlogging = false): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (medInnlogging) {
    const token = await auth.currentUser?.getIdToken()
    if (!token) throw new Error('Du må være innlogget.')
    headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch(`${API_BASE}/api/${sti}`, { method: 'POST', headers, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || 'Noe gikk galt.'), { status: res.status })
  return data as T
}

/** Admin: send vurderingsepost (eller påminnelse) for en bestilling. */
export function sendVurdering(kilde: VurderingKilde, id: string) {
  return post<{ ok: true; token: string; sendtDato: string; antall: number }>('vurdering/send', { kilde, id }, true)
}

export interface VurderingSkjema {
  fornavn: string
  visningsnavn: string
  produkt: string
  besvart: boolean
  produktScore?: number
  kommunikasjonScore?: number
}

/** Kunden: hent det skjemaet trenger. */
export function hentVurdering(token: string) {
  return post<VurderingSkjema>('vurdering/hent', { token })
}

/** Kunden: send inn vurderingen. */
export function svarVurdering(token: string, svar: { produktScore: number; kommunikasjonScore: number; tekst: string; visningsnavn: string; samtykke: boolean }) {
  return post<{ ok: true }>('vurdering/svar', { token, ...svar })
}

/** Admin: alle vurderinger, nyeste først. */
export async function getAlleVurderinger(): Promise<Vurdering[]> {
  const snap = await getDocs(query(collection(db, 'vurderinger'), orderBy('sendt', 'desc')))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Vurdering)
}

/**
 * Admin: vis/skjul på nettsiden. Den offentlige kopien får bare det kunden
 * har sagt ja til å vise – aldri e-post.
 */
export async function settPublisert(v: Vurdering, publisert: boolean): Promise<void> {
  const omtaleRef = doc(db, 'omtaler', v.id)
  if (publisert) {
    if (!v.samtykke) throw new Error('Kunden har ikke sagt ja til publisering.')
    await setDoc(omtaleRef, {
      navn: v.visningsnavn || 'Kunde',
      produkt: v.produkt,
      kategori: v.kategori,
      produktScore: v.produktScore ?? 5,
      kommunikasjonScore: v.kommunikasjonScore ?? 5,
      tekst: v.tekst ?? '',
      dato: v.besvartDato ?? '',
    })
  } else {
    await deleteDoc(omtaleRef)
  }
  await updateDoc(doc(db, 'vurderinger', v.id), { publisert })
}

/** Offentlig: publiserte omtaler, valgfritt for én produktkategori. */
export async function hentOmtaler(kategori?: string, maks = 30): Promise<Omtale[]> {
  const q = kategori
    ? query(collection(db, 'omtaler'), where('kategori', '==', kategori), limit(maks))
    : query(collection(db, 'omtaler'), limit(maks))
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Omtale)
    .sort((a, b) => (a.dato < b.dato ? 1 : -1))
}
