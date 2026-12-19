/**
 * Gavekort på byggeplaner – server-autoritativt.
 *
 * Giveren velger et beløp og betaler med kort (Stripe), uten å lage konto.
 * Kortet utstedes først når betalingen er bekreftet – av webhooken eller av
 * kvitteringssiden, den som kommer først – og koden lages her, aldri i
 * nettleseren. Mottakeren løser kortet inn på sin konto, og beløpet blir
 * saldo som trekkes ved kjøp av byggeplaner (se kreditt.ts).
 *
 *   planGavekort/{kode}           selve kortet (beløp, til/fra/hilsen, status)
 *   planGavekortKjop/{sessionId}  { kode } – gjør utstedelsen idempotent
 *   planGavekortInnlost/{kode}    lås: et kort kan bare løses inn én gang
 *
 * Ingen av samlingene kan leses av klienten (firestore.rules). Den som har
 * koden, kan se kortet via /api/gavekort/vis – koden ER gavekortet.
 */
import { randomInt } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { db } from './firebaseAdmin'
import { HttpError } from './http'
import type { CheckoutSession } from './stripe'
import { registrerGavekortSalg } from './salg'
import { sendGavekort, varsleAdmin } from './email'

export const GAVEKORT = 'planGavekort'
export const GAVEKORT_KJOP = 'planGavekortKjop'
export const GAVEKORT_INNLOST = 'planGavekortInnlost'

export const BELOP_MIN = 100
export const BELOP_MAX = 5000
/** Gyldighet. Et gavekort er et pengekrav – tre år er foreldelsesfristen. */
export const GYLDIG_AAR = 3

const SITE_URL = (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')

/** Uten 0/O og 1/I/L – tegn som forveksles når koden leses av et papirkort. */
const ALFABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

/** 8 tegn fra 31 ≈ 850 milliarder kombinasjoner – ikke til å gjette. */
export function nyGavekode(): string {
  return Array.from({ length: 8 }, () => ALFABET[randomInt(0, ALFABET.length)]).join('')
}

/** Det kunden skriver – små bokstaver, mellomrom, bindestrek – til en ren kode. */
export function rensGavekode(raa: unknown): string {
  return String(raa ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')
}

export const visGavekode = (k: string) => `${k.slice(0, 4)}-${k.slice(4)}`

export type GavekortStatus = 'aktiv' | 'innlost'

export interface GavekortDoc {
  kode: string
  belop: number
  fra: string
  til: string
  hilsen: string
  status: GavekortStatus
  /** ÅÅÅÅ-MM-DD, siste gyldige dag. */
  gyldigTil: string
  kjoperEpost: string
  /** Innlogget giver – da vises kortet under Min profil. Tom ellers. */
  kjoperUid: string
  sessionId: string
  innlostAv?: string
}

/** Det som vises for den som har koden – aldri kjøperens e-post eller uid. */
export interface OffentligGavekort {
  kode: string
  belop: number
  fra: string
  til: string
  hilsen: string
  status: GavekortStatus
  gyldigTil: string
  utlopt: boolean
}

export function offentlig(k: GavekortDoc): OffentligGavekort {
  return {
    kode: k.kode,
    belop: k.belop,
    fra: k.fra,
    til: k.til,
    hilsen: k.hilsen,
    status: k.status,
    gyldigTil: k.gyldigTil,
    utlopt: erUtlopt(k),
  }
}

export const erUtlopt = (k: Pick<GavekortDoc, 'gyldigTil'>, naa = new Date()) => naa.toISOString().slice(0, 10) > k.gyldigTil

export interface GaveFelter {
  belop: number
  fra: string
  til: string
  hilsen: string
}

/** Validerer det giveren fyller ut. Kaster HttpError(400) med en forklaring. */
export function lesGaveFelter(body: Record<string, unknown> | undefined): GaveFelter {
  const belop = Number(body?.belop)
  if (!Number.isInteger(belop) || belop < BELOP_MIN || belop > BELOP_MAX) {
    throw new HttpError(400, `Velg et beløp mellom ${BELOP_MIN} og ${BELOP_MAX.toLocaleString('nb-NO')} kr.`)
  }
  const tekst = (v: unknown, maks: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, maks)
  // Hilsenen får beholde linjeskift – den skrives som et kort.
  const hilsen = String(body?.hilsen ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 300)
  const fra = tekst(body?.fra, 60)
  if (!fra) throw new HttpError(400, 'Skriv hvem gavekortet er fra.')
  return { belop, fra, til: tekst(body?.til, 60), hilsen }
}

function gyldigTil(fra = new Date()): string {
  const d = new Date(Date.UTC(fra.getUTCFullYear() + GYLDIG_AAR, fra.getUTCMonth(), fra.getUTCDate()))
  return d.toISOString().slice(0, 10)
}

export async function hentGavekort(kode: string): Promise<GavekortDoc | null> {
  if (kode.length !== 8) return null
  const snap = await db.collection(GAVEKORT).doc(kode).get()
  return snap.exists ? (snap.data() as GavekortDoc) : null
}

/**
 * Utsteder gavekortet for en BETALT Checkout-økt. Idempotent: samme økt gir
 * alltid samme kort, uansett hvor mange ganger webhook og kvitteringsside
 * kaller. Bare den som faktisk utsteder kortet, fører salget og sender e-post.
 */
export async function utstedGavekort(s: CheckoutSession): Promise<GavekortDoc | null> {
  if (s.metadata?.type !== 'gavekort' || s.payment_status !== 'paid') return null
  const kjopRef = db.collection(GAVEKORT_KJOP).doc(s.id)

  const fraFor = async () => {
    const snap = await kjopRef.get()
    return snap.exists ? hentGavekort(String(snap.get('kode'))) : null
  }
  const finnes = await fraFor()
  if (finnes) return finnes

  // Beløpet som faktisk ble betalt er fasit – ikke det som står i metadata.
  const belop = typeof s.amount_total === 'number' ? Math.round(s.amount_total / 100) : Number(s.metadata.belop)
  const kort: GavekortDoc = {
    kode: nyGavekode(),
    belop,
    fra: s.metadata.fra ?? '',
    til: s.metadata.til ?? '',
    hilsen: s.metadata.hilsen ?? '',
    status: 'aktiv',
    gyldigTil: gyldigTil(),
    kjoperEpost: (s.customer_details?.email ?? s.customer_email ?? '').trim().toLowerCase(),
    kjoperUid: s.metadata.kjoperUid ?? '',
    sessionId: s.id,
  }

  try {
    const b = db.batch()
    b.create(kjopRef, { kode: kort.kode, createdAt: FieldValue.serverTimestamp() })
    b.create(db.collection(GAVEKORT).doc(kort.kode), { ...kort, createdAt: FieldValue.serverTimestamp() })
    await b.commit()
  } catch (e) {
    // Noen andre (webhook/kvitteringsside) rakk det først.
    if ((e as { code?: number }).code === 6) return fraFor()
    throw e
  }

  await registrerGavekortSalg({ kode: kort.kode, belopKr: belop, sessionId: s.id, epost: kort.kjoperEpost })
  // Til admin (Resend, ellers Formspree): har giveren mistet koden, finnes den her.
  const varsel = [
    `Nytt gavekort solgt: ${belop.toLocaleString('nb-NO')} kr`,
    `Kode: ${visGavekode(kort.kode)}`,
    `Til: ${kort.til || '–'} · Fra: ${kort.fra}`,
    `Kjøper: ${kort.kjoperEpost || 'ukjent e-post'}${kort.kjoperUid ? ' (innlogget)' : ''}`,
    `Gyldig til: ${kort.gyldigTil}`,
    `Kortet: ${SITE_URL}/gavekort/takk?session=${s.id}`,
  ].join('\n')
  await varsleAdmin({
    til: process.env.ADMIN_EPOST || undefined,
    emne: `Gavekort solgt – ${belop.toLocaleString('nb-NO')} kr`,
    tekst: varsel,
    html: `<pre style="font-family:system-ui,sans-serif">${varsel.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string)}</pre>`,
    svarTil: kort.kjoperEpost || undefined,
  }).catch(() => false)
  if (kort.kjoperEpost) {
    await sendGavekort({
      til: kort.kjoperEpost,
      kort: offentlig(kort),
      kortUrl: `${SITE_URL}/gavekort/takk?session=${encodeURIComponent(s.id)}`,
      innlosUrl: innlosUrl(kort.kode),
    })
  }
  return kort
}

export const innlosUrl = (kode: string) => `${SITE_URL}/gavekort/los-inn?kode=${visGavekode(kode)}`
