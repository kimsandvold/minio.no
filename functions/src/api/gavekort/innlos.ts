/**
 * POST /api/gavekort/innlos
 *
 * Løser inn et gavekort på den innloggede kontoen: hele beløpet blir
 * gavekortsaldo (se _lib/kreditt.ts). Kortet merkes innløst i SAMME atomiske
 * batch som saldoen økes, og låsen planGavekortInnlost/{kode} sørger for at to
 * samtidige forsøk aldri gir saldo to ganger.
 *
 * Body: { kode: string }
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import { FieldValue } from 'firebase-admin/firestore'
import type { ApiRequest } from '../_lib/typer'
import { db } from '../_lib/firebaseAdmin'
import { HttpError, postHandler } from '../_lib/http'
import { erUtlopt, GAVEKORT, GAVEKORT_INNLOST, hentGavekort, offentlig, rensGavekode, visGavekode } from '../_lib/gavekort'
import { endreKreditt, hentSaldo, LaasFeil } from '../_lib/kreditt'

export default postHandler(async (req: ApiRequest, uid: string) => {
  const kode = rensGavekode(req.body?.kode)
  if (kode.length !== 8) throw new HttpError(400, 'Gavekoden har 8 tegn, f.eks. K7Q2-M9XA.')
  const kort = await hentGavekort(kode)
  if (!kort) throw new HttpError(404, 'Fant ikke gavekortet. Sjekk at koden er skrevet riktig.')

  const alleredeHer = async () => ({ ok: true, alleredeInnlost: true, belop: kort.belop, saldo: (await hentSaldo(uid)).saldo, kort: offentlig({ ...kort, status: 'innlost' }) })

  if (kort.status === 'innlost') {
    if (kort.innlostAv === uid) return alleredeHer()
    throw new HttpError(409, 'Dette gavekortet er allerede løst inn.')
  }
  if (erUtlopt(kort)) throw new HttpError(410, 'Gavekortet er utløpt. Ta kontakt, så finner vi en løsning.')

  try {
    const { saldo } = await endreKreditt(uid, kort.belop, { type: 'gavekort', tekst: `Gavekort ${visGavekode(kode)}${kort.fra ? ` fra ${kort.fra}` : ''}`, kode }, (b) => {
      b.create(db.collection(GAVEKORT_INNLOST).doc(kode), { uid, createdAt: FieldValue.serverTimestamp() })
      b.update(db.collection(GAVEKORT).doc(kode), { status: 'innlost', innlostAv: uid, innlostAt: FieldValue.serverTimestamp() })
    })
    return { ok: true, alleredeInnlost: false, belop: kort.belop, saldo, kort: offentlig({ ...kort, status: 'innlost' }) }
  } catch (e) {
    if (!(e instanceof LaasFeil)) throw e
    // Noen rakk det samtidig – var det oss selv (dobbeltklikk), er alt i orden.
    const naa = await hentGavekort(kode)
    if (naa?.innlostAv === uid) return alleredeHer()
    throw new HttpError(409, 'Dette gavekortet er allerede løst inn.')
  }
})
