/**
 * Planpakker – flere byggeplaner til én pris (Hagepakken).
 *
 * Kunden betaler én gang og får én PLASS per møbel på kontoen sin. Hun
 * tilpasser hvert møbel i designverktøyet, og bruker plassen når designet er
 * som hun vil ha det – da låses og fryses planen akkurat som ved et vanlig kjøp.
 *
 *   pakkeKjop/{sessionId}          { uid, pakke, belopKr } – ett per betaling
 *   pakkeBruk/{sessionId}_{plass}  { uid, prosjektId } – lås: plassen er brukt
 *
 * Begge opprettes med create(), så en betaling aldri gir to pakker og en plass
 * aldri låser opp to design. Klienten kan verken lese eller skrive
 * samlingene (ingen regel i firestore.rules = nektet); alt går via /api/pakke/*.
 *
 * Innhold og pris speiles i src/data/hagepakke.ts (kun visning).
 */
import { FieldValue, type DocumentReference } from 'firebase-admin/firestore'
import { db } from './firebaseAdmin'
import { HttpError } from './http'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from './entitlements'
import type { CheckoutSession } from './stripe'
import { epostFor, fullforKjop, registrerPakkeSalg } from './salg'
import { sendPakkeKvittering } from './email'

const KJOP = 'pakkeKjop'
const BRUK = 'pakkeBruk'

interface Pakke {
  navn: string
  prisKr: number
  /** Plass → modellene den kan brukes på. */
  plasser: Record<string, string[]>
}

export const PAKKER: Record<string, Pakke> = {
  hagepakke: {
    navn: 'Hagepakken',
    prisKr: 499,
    plasser: { bord: ['hagebord'], benk: ['hagebenk'], sofa: ['hagesofa', 'hjornesofa'], kasse: ['putekasse'] },
  },
}

export interface KundePakke {
  id: string
  pakke: string
  navn: string
  /** Ledig plass = null, brukt plass = designet den låste opp. */
  plasser: Record<string, { prosjektId: string; templateId: string } | null>
}

const erFinnes = (e: unknown) => (e as { code?: number }).code === 6

/** Legger en BETALT pakke på kundens konto. Idempotent per betaling. */
export async function utstedPakke(s: CheckoutSession): Promise<boolean> {
  if (s.metadata?.type !== 'pakke' || s.payment_status !== 'paid') return false
  const { uid, pakke: id } = s.metadata
  const pakke = PAKKER[id]
  if (!uid || !pakke) throw new Error(`Stripe-økt ${s.id}: ukjent pakke eller mangler uid.`)
  const belopKr = typeof s.amount_total === 'number' ? s.amount_total / 100 : pakke.prisKr
  try {
    await db.collection(KJOP).doc(s.id).create({ uid, pakke: id, belopKr, createdAt: FieldValue.serverTimestamp() })
  } catch (e) {
    if (erFinnes(e)) return true
    throw e
  }
  const epost = (await epostFor(uid)) || s.customer_details?.email || undefined
  await registrerPakkeSalg({ pakke: id, navn: pakke.navn, belopKr, sessionId: s.id, uid, epost: epost ?? '' })
  if (epost) await sendPakkeKvittering({ til: epost, navn: pakke.navn, belopKr })
  return true
}

/** Pakkene på kontoen, med hvilke plasser som er brukt. */
export async function hentPakker(uid: string): Promise<KundePakke[]> {
  const snap = await db.collection(KJOP).where('uid', '==', uid).limit(20).get()
  return Promise.all(
    snap.docs
      .filter((d) => PAKKER[String(d.get('pakke'))])
      .map(async (d) => {
        const id = String(d.get('pakke'))
        const plasser = await Promise.all(
          Object.keys(PAKKER[id].plasser).map(async (plass) => {
            const b = await db.collection(BRUK).doc(`${d.id}_${plass}`).get()
            return [plass, b.exists ? { prosjektId: String(b.get('prosjektId')), templateId: String(b.get('templateId')) } : null] as const
          }),
        )
        return { id: d.id, pakke: id, navn: PAKKER[id].navn, plasser: Object.fromEntries(plasser) }
      }),
  )
}

/** Bruker en ledig plass på designet, og låser opp byggeplanen. */
export async function brukPakke(opts: { ref: DocumentReference; p: ProsjektDoc; prosjektId: string; uid: string }): Promise<{ tilgangskode: string }> {
  const { ref, p, prosjektId, uid } = opts
  if (alleredeKjopt(eideKjopt(p), 'plan')) return { tilgangskode: p.tilgangskode ?? '' }

  const kandidater = (await hentPakker(uid)).flatMap((k) =>
    Object.entries(PAKKER[k.pakke].plasser)
      .filter(([, modeller]) => modeller.includes(p.templateId))
      .map(([plass]) => ({ k, plass, brukt: k.plasser[plass] })),
  )
  const fullfor = (k: KundePakke, plass: string) =>
    fullforKjop({ ref, p, prosjektId, uid, vare: 'plan', belopKr: 0, leverandor: 'pakke', pakkeNavn: k.navn, referanse: `${k.id}_${plass}` })

  // Et forsøk som stoppet etter at plassen ble brukt: fullfør det, ikke bruk en ny.
  const paabegynt = kandidater.find((c) => c.brukt?.prosjektId === prosjektId)
  if (paabegynt) return fullfor(paabegynt.k, paabegynt.plass)

  for (const { k, plass, brukt } of kandidater) {
    if (brukt) continue
    const laas = db.collection(BRUK).doc(`${k.id}_${plass}`)
    try {
      await laas.create({ uid, prosjektId, templateId: p.templateId, createdAt: FieldValue.serverTimestamp() })
    } catch (e) {
      if (!erFinnes(e)) throw e
      // Dobbeltklikk på samme design er greit; et annet design tok plassen først.
      if ((await laas.get()).get('prosjektId') !== prosjektId) continue
    }
    return fullfor(k, plass)
  }
  throw new HttpError(409, 'Du har ingen ledig plass i pakken for dette møbelet.')
}
