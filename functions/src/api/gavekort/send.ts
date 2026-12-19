/**
 * POST /api/gavekort/send
 *
 * Sender gavekortet på nytt til e-posten det ble betalt med – knappen
 * «Send til e-posten min» på kvitteringssiden. Økt-id-en er nøkkelen (som på
 * /gavekort/status), og e-posten går bare til kjøperen, aldri til en adresse
 * fra forespørselen. Maks én utsending per 2 minutter per kort.
 *
 * Body: { sessionId: string } → { sendtTil: "k•••@gmail.com" }
 */
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError } from '../_lib/http'
import { db } from '../_lib/firebaseAdmin'
import { sendGavekort } from '../_lib/email'
import { GAVEKORT, GAVEKORT_KJOP, innlosUrl, offentlig, type GavekortDoc } from '../_lib/gavekort'

const SITE_URL = process.env.SITE_URL || 'https://minio.no'
const PAUSE_MS = 2 * 60_000

const skjul = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, '$1•••$2')

export default apenPostHandler(async (req: ApiRequest) => {
  const sessionId = String(req.body?.sessionId ?? '')
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) throw new HttpError(400, 'Ugyldig betalingsreferanse.')

  const kjop = await db.collection(GAVEKORT_KJOP).doc(sessionId).get()
  const kode = kjop.exists ? (kjop.data() as { kode?: string }).kode : undefined
  if (!kode) throw new HttpError(404, 'Fant ikke gavekortet.')
  const ref = db.collection(GAVEKORT).doc(kode)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke gavekortet.')
  const kort = snap.data() as GavekortDoc & { epostSendtMs?: number }
  if (!kort.kjoperEpost) throw new HttpError(400, 'Vi har ingen e-post for dette kjøpet.')
  if (kort.epostSendtMs && Date.now() - kort.epostSendtMs < PAUSE_MS) {
    throw new HttpError(429, 'Gavekortet ble nettopp sendt – sjekk innboksen og søppelpost.')
  }

  await ref.update({ epostSendtMs: Date.now() })
  const ok = await sendGavekort({
    til: kort.kjoperEpost,
    kort: offentlig(kort),
    kortUrl: `${SITE_URL}/gavekort/takk?session=${encodeURIComponent(sessionId)}`,
    innlosUrl: innlosUrl(kort.kode),
  })
  if (!ok) throw new HttpError(502, 'Kunne ikke sende e-posten akkurat nå. Prøv igjen om litt.')
  return { sendtTil: skjul(kort.kjoperEpost) }
})
