/**
 * POST /api/vurdering/send – admin sender (eller purrer på) en vurderingsepost.
 * Kropp: { kilde: 'orders' | 'graveringBestillinger' | 'designForesporsler', id }
 *
 * Samme lenke brukes ved påminnelse, så kunden aldri får to ulike skjemaer.
 * Er vurderingen allerede besvart, sendes ingenting.
 */
import { FieldValue } from 'firebase-admin/firestore'
import type { ApiRequest, ApiResponse } from '../_lib/typer'
import { applyCors, HttpError } from '../_lib/http'
import { db } from '../_lib/firebaseAdmin'
import { sendVurderingsforesporsel } from '../_lib/email'
import { KILDER, type Kilde, idagNorsk, lesKilde, nyttToken, requireAdmin, vurderingRef } from '../_lib/vurdering'

const SITE = (process.env.SITE_URL || 'https://minio.no').replace(/\/$/, '')

export default async function handler(req: ApiRequest, res: ApiResponse) {
  applyCors(res, req)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Kun POST er støttet.' })
  try {
    await requireAdmin(req)
    const kilde = req.body?.kilde as Kilde
    const id = String(req.body?.id ?? '')
    if (!KILDER.includes(kilde) || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new HttpError(400, 'Ugyldig bestilling.')

    const k = await lesKilde(kilde, id)
    if (!k.epost || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k.epost)) throw new HttpError(400, 'Bestillingen mangler en gyldig e-postadresse.')
    if (k.vurdering?.besvart) throw new HttpError(409, 'Kunden har allerede svart.')

    const token = k.vurdering?.token || nyttToken()
    const paaminnelse = Boolean(k.vurdering?.token)
    const ref = vurderingRef(token)

    // Lenken må virke før e-posten går ut.
    await ref.set(
      {
        kilde, kildeId: id, kategori: k.kategori, produkt: k.produkt, navn: k.navn, epost: k.epost,
        sendt: FieldValue.serverTimestamp(),
        antallSendt: FieldValue.increment(1),
        ...(paaminnelse ? {} : { besvart: false, publisert: false, opprettet: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    )

    const ok = await sendVurderingsforesporsel({ til: k.epost, navn: k.navn, produkt: k.produkt, url: `${SITE}/vurdering/${token}`, paaminnelse })
    if (!ok) throw new HttpError(502, 'E-posten ble ikke sendt. Sjekk at Resend er satt opp (RESEND_API_KEY).')

    const sendtDato = idagNorsk()
    const antall = (k.vurdering?.antall ?? 0) + 1
    await db.collection(kilde).doc(id).update({
      'vurdering.token': token,
      'vurdering.sendtDato': sendtDato,
      'vurdering.antall': antall,
      'vurdering.besvart': false,
    })
    return res.status(200).json({ ok: true, token, sendtDato, antall })
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    const message = e instanceof Error ? e.message : 'Ukjent feil'
    if (status >= 500) console.error('[vurdering/send]', message)
    return res.status(status).json({ error: message })
  }
}
