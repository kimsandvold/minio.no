import {
  collection, doc, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, deleteDoc, where, writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Omtale, Vurdering, VurderingKilde, VurderingMerke } from '../types/vurdering'
import type { Order } from '../types/order'
import type { GraveringBestilling } from './graveringService'
import type { DesignForesporsel as Foresporsel } from '../types/foresporsel'

/**
 * Kundevurderinger – helt uten server (gratis Firebase + Formspree).
 *
 * 1. Admin trykker «Send vurderingsepost»: vi lager vurderingen i Firestore og
 *    åpner admins eget e-postprogram med ferdig tekst og lenke.
 * 2. Kunden svarer på /vurdering/:token. Svaret skrives rett i Firestore;
 *    reglene sørger for at det bare kan skje én gang, med gyldige verdier.
 * 3. Formspree varsler admin. Admin publiserer i /admin/vurderinger.
 *
 * Se firestore.rules for vurderinger, vurderingLenker, vurderingSvar og omtaler.
 */

const FORMSPREE = 'https://formspree.io/f/mwpwragr'
const SITE = 'https://minio.no'

// --- Hjelpere ---------------------------------------------------------------

/** Langt, tilfeldig og URL-trygt – kan ikke gjettes. */
function nyttToken(): string {
  const b = new Uint8Array(18)
  crypto.getRandomValues(b)
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function idag(): string {
  const d = new Date()
  const to = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${to(d.getMonth() + 1)}-${to(d.getDate())}`
}

const fornavn = (navn: string) => navn.trim().split(/\s+/)[0] ?? ''

/** «Kari Nordmann» → «Kari N.» – forslag til visningsnavn. */
function visningsnavnForslag(navn: string): string {
  const d = navn.trim().split(/\s+/).filter(Boolean)
  if (d.length === 0) return ''
  return d.length === 1 ? d[0] : `${d[0]} ${d[d.length - 1][0].toUpperCase()}.`
}

/** Produktnavn midt i en setning: «Hundehus, Plantekasse» → «hundehus, plantekasse». */
function naturligProdukt(navn: string): string {
  return navn.split(', ').map((d) => (/^[A-ZÆØÅ][a-zæøå]/.test(d) ? d[0].toLowerCase() + d.slice(1) : d)).join(', ')
}

/** Produktkategori = slug for produktsiden omtalen vises på. */
function kategoriFra(navn: string): string {
  const n = navn.toLowerCase()
  const kart: Array<[RegExp, string]> = [
    [/hundehus/, 'hundehus'], [/kattehus/, 'kattehus'], [/plantekasse|blomsterkasse/, 'plantekasser'],
    [/varmepumpe/, 'varmepumpehus'], [/søppel|soppel/, 'soppelboder'], [/vedskjul/, 'vedskjul'],
    [/postkasse/, 'postkassestativer'], [/robotklipper/, 'robotklippergarasje'], [/levegg/, 'levegger'],
    [/pidestall|krakk/, 'pidestall-krakk'], [/graver|skjærefjøl|kjevle|skilt/, 'gravering'],
  ]
  for (const [re, slug] of kart) if (re.test(n)) return slug
  return 'annet'
}

// --- Hva en bestilling gjelder ---------------------------------------------

export interface VurderingKildeInfo {
  kilde: VurderingKilde
  id: string
  navn: string
  epost: string
  produkt: string
  kategori: string
}

export function kildeFraOrder(o: Order): VurderingKildeInfo {
  const typer = [...new Set(o.items.map((v) => String(v.type ?? '').trim()).filter(Boolean))]
  return {
    kilde: 'orders', id: o.id, navn: o.customerName || o.userName || '', epost: o.customerEmail || o.userEmail || '',
    produkt: typer.join(', ') || 'bestillingen din', kategori: kategoriFra(typer[0] ?? ''),
  }
}

export function kildeFraGravering(b: GraveringBestilling): VurderingKildeInfo {
  return { kilde: 'graveringBestillinger', id: b.id ?? '', navn: b.navn, epost: b.epost, produkt: b.produktNavn || 'graveringen din', kategori: 'gravering' }
}

export function kildeFraForesporsel(f: Foresporsel): VurderingKildeInfo {
  const typeNavn: Record<string, string> = { byggeplan: 'byggeplan', ferdig: 'ferdig bygg', materialpakke: 'materialpakke' }
  const kategori = kategoriFra(`${f.produktId ?? ''} ${f.produktNavn ?? ''}`)
  return {
    kilde: 'designForesporsler', id: String(f.id ?? ''), navn: f.kunde?.fulltNavn || '', epost: f.kunde?.epost || f.userEmail || '',
    produkt: [f.produktNavn, typeNavn[f.type]].filter(Boolean).join(' – ') || 'bestillingen din',
    kategori: kategori === 'annet' ? 'byggeplan' : kategori,
  }
}

// --- E-posten ---------------------------------------------------------------

/**
 * Teksten admin sender fra sitt eget e-postprogram. Personlig og nøktern:
 * ingen reklamespråk, én lenke, og en linje om hvorfor de får den.
 */
export function vurderingEpost(o: { navn: string; produkt: string; url: string; paaminnelse: boolean }) {
  const fn = fornavn(o.navn)
  const produkt = naturligProdukt(o.produkt)
  const emne = o.paaminnelse ? 'Hvordan gikk det med bestillingen din?' : 'Et kort spørsmål om bestillingen din'
  const innledning = o.paaminnelse
    ? `For en stund siden ba jeg om en kort vurdering av bestillingen din (${produkt}). Jeg tar sjansen på å spørre én gang til – for en liten bedrift som Minio betyr hvert svar mye.`
    : `Takk for at du bestilte ${produkt} hos Minio. Nå som bestillingen er levert, er jeg spent på hva du synes.`
  const tekst = [
    fn ? `Hei ${fn},` : 'Hei,',
    '',
    innledning,
    '',
    'Har du ett minutt til å gi en kort vurdering av produktet og av hvordan vi fulgte deg opp? Det hjelper meg å bli bedre, og det hjelper andre som vurderer å handle hos oss.',
    '',
    `Gi vurdering her: ${o.url}`,
    '',
    'Svaret ditt vises bare på minio.no hvis du selv krysser av for det.',
    '',
    'Vennlig hilsen',
    'Kim Sandvold',
    'Minio – minio.no',
  ].join('\n')
  return { emne, tekst }
}

// --- Admin: send ------------------------------------------------------------

/**
 * Lager (eller gjenbruker) vurderingen og returnerer en mailto-lenke med
 * ferdig e-post. Påminnelser bruker samme lenke, så kunden aldri får to skjemaer.
 */
export async function forberedVurdering(k: VurderingKildeInfo, merke?: VurderingMerke): Promise<{ mailto: string; merke: VurderingMerke }> {
  if (!k.epost) throw new Error('Bestillingen mangler e-postadresse.')
  const token = merke?.token || nyttToken()
  const paaminnelse = Boolean(merke?.token)
  const batch = writeBatch(db)
  batch.set(doc(db, 'vurderinger', token), {
    kilde: k.kilde, kildeId: k.id, kategori: k.kategori, produkt: k.produkt, navn: k.navn, epost: k.epost,
    sendt: serverTimestamp(), antallSendt: increment(1),
    ...(paaminnelse ? {} : { publisert: false, opprettet: serverTimestamp() }),
  }, { merge: true })
  batch.set(doc(db, 'vurderingLenker', token), { fornavn: fornavn(k.navn), visningsnavn: visningsnavnForslag(k.navn), produkt: k.produkt })
  const nytt: VurderingMerke = { token, sendtDato: idag(), antall: (merke?.antall ?? 0) + 1 }
  batch.update(doc(db, k.kilde, k.id), { 'vurdering.token': token, 'vurdering.sendtDato': nytt.sendtDato, 'vurdering.antall': nytt.antall })
  await batch.commit()

  const { emne, tekst } = vurderingEpost({ navn: k.navn, produkt: k.produkt, url: `${SITE}/vurdering/${token}`, paaminnelse })
  const mailto = `mailto:${encodeURIComponent(k.epost)}?subject=${encodeURIComponent(emne)}&body=${encodeURIComponent(tekst)}`
  return { mailto, merke: nytt }
}

/** Admin: har kunden svart? (for statusen på bestillingen) */
export async function hentSvarStatus(token: string): Promise<{ besvart: boolean; snitt?: number; dato?: string }> {
  const s = await getDoc(doc(db, 'vurderingSvar', token))
  if (!s.exists()) return { besvart: false }
  const d = s.data()
  const dato = d.opprettet?.toDate?.() as Date | undefined
  return { besvart: true, snitt: (d.produktScore + d.kommunikasjonScore) / 2, dato: dato ? dato.toISOString().slice(0, 10) : undefined }
}

// --- Kunden -----------------------------------------------------------------

export interface VurderingSkjema {
  fornavn: string
  visningsnavn: string
  produkt: string
  besvart: boolean
  produktScore?: number
  kommunikasjonScore?: number
}

const feilMedStatus = (melding: string, status: number) => Object.assign(new Error(melding), { status })

export async function hentVurdering(token: string): Promise<VurderingSkjema> {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw feilMedStatus('Fant ikke vurderingen.', 404)
  const lenke = await getDoc(doc(db, 'vurderingLenker', token))
  if (!lenke.exists()) throw feilMedStatus('Fant ikke vurderingen.', 404)
  const svar = await getDoc(doc(db, 'vurderingSvar', token))
  const l = lenke.data()
  return {
    fornavn: l.fornavn ?? '', visningsnavn: l.visningsnavn ?? '', produkt: l.produkt ?? '',
    besvart: svar.exists(),
    ...(svar.exists() ? { produktScore: svar.data().produktScore, kommunikasjonScore: svar.data().kommunikasjonScore } : {}),
  }
}

/**
 * Lagrer svaret (én gang – reglene avviser en ny skriving) og varsler admin
 * via Formspree. Varselet skal aldri hindre at svaret blir lagret.
 */
export async function svarVurdering(
  token: string,
  svar: { produktScore: number; kommunikasjonScore: number; tekst: string; visningsnavn: string; samtykke: boolean },
  kontekst?: { fornavn: string; produkt: string },
): Promise<void> {
  try {
    await setDoc(doc(db, 'vurderingSvar', token), {
      produktScore: svar.produktScore,
      kommunikasjonScore: svar.kommunikasjonScore,
      tekst: svar.tekst.trim().slice(0, 2000),
      visningsnavn: svar.visningsnavn.trim().slice(0, 40),
      samtykke: svar.samtykke,
      opprettet: serverTimestamp(),
    })
  } catch (e) {
    // Finnes svaret allerede, blir skrivingen en oppdatering – og den er ikke tillatt.
    if ((e as { code?: string }).code === 'permission-denied') {
      const finnes = await getDoc(doc(db, 'vurderingSvar', token)).then((s) => s.exists()).catch(() => false)
      if (finnes) throw feilMedStatus('Du har allerede sendt inn vurderingen – takk!', 409)
    }
    throw feilMedStatus('Fikk ikke lagret vurderingen. Prøv igjen.', 500)
  }

  const s = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)
  const fd = new FormData()
  fd.append('_subject', `Ny vurdering ${s(svar.produktScore)} – ${kontekst?.produkt ?? ''}`)
  fd.append('Kunde', kontekst?.fornavn || '(ukjent)')
  fd.append('Produkt', kontekst?.produkt ?? '')
  fd.append('Produktet', `${s(svar.produktScore)} (${svar.produktScore}/5)`)
  fd.append('Kommunikasjonen', `${s(svar.kommunikasjonScore)} (${svar.kommunikasjonScore}/5)`)
  fd.append('Kommentar', svar.tekst.trim() || '(ingen)')
  fd.append('Publisering', svar.samtykke ? `Ja – som «${svar.visningsnavn.trim()}»` : 'Nei')
  fd.append('Se og publiser', `${SITE}/admin/vurderinger`)
  fetch(FORMSPREE, { method: 'POST', body: fd, headers: { Accept: 'application/json' } }).catch(() => { /* varselet er ikke kritisk */ })
}

// --- Admin: liste og publisering -------------------------------------------

export async function getAlleVurderinger(): Promise<Vurdering[]> {
  const [v, s] = await Promise.all([
    getDocs(query(collection(db, 'vurderinger'), orderBy('sendt', 'desc'))),
    getDocs(collection(db, 'vurderingSvar')),
  ])
  const svar = new Map(s.docs.map((d) => [d.id, d.data()]))
  return v.docs.map((d) => {
    const data = d.data()
    const sv = svar.get(d.id)
    const dato = sv?.opprettet?.toDate?.() as Date | undefined
    return {
      id: d.id, ...data,
      besvart: Boolean(sv),
      ...(sv ? {
        produktScore: sv.produktScore, kommunikasjonScore: sv.kommunikasjonScore, tekst: sv.tekst,
        visningsnavn: sv.visningsnavn, samtykke: sv.samtykke, besvartDato: dato ? dato.toISOString().slice(0, 10) : undefined,
      } : {}),
      publisert: Boolean(data.publisert),
    } as Vurdering
  })
}

/** Vis/skjul på nettsiden. Den offentlige kopien har aldri e-post. */
export async function settPublisert(v: Vurdering, publisert: boolean): Promise<void> {
  const omtaleRef = doc(db, 'omtaler', v.id)
  if (publisert) {
    if (!v.samtykke) throw new Error('Kunden har ikke sagt ja til publisering.')
    await setDoc(omtaleRef, {
      navn: v.visningsnavn || 'Kunde', produkt: v.produkt, kategori: v.kategori,
      produktScore: v.produktScore ?? 5, kommunikasjonScore: v.kommunikasjonScore ?? 5,
      tekst: v.tekst ?? '', dato: v.besvartDato ?? '',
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
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Omtale).sort((a, b) => (a.dato < b.dato ? 1 : -1))
}
