/**
 * POST /api/vurdering/svar – kunden sender inn vurderingen. Kan bare gjøres én
 * gang per lenke (transaksjon), og validerer alt på serveren.
 *
 * Kropp: { token, produktScore 1–5, kommunikasjonScore 1–5, tekst?, visningsnavn?, samtykke }
 */
import { FieldValue } from 'firebase-admin/firestore'
import { HttpError } from '../_lib/http'
import { db } from '../_lib/firebaseAdmin'
import { varsleOmVurdering } from '../_lib/email'
import { gyldigToken, idagNorsk, offentligPost, vurderingRef } from '../_lib/vurdering'

const SITE = (process.env.SITE_URL || 'https://minio.no').replace(/\/$/, '')
const karakter = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : null)
// Fjerner usynlige kontrolltegn, men beholder linjeskift og tabulator.
const rens = (v: unknown, maks: number) =>
  [...String(v ?? '').replace(/\r\n/g, '\n')]
    .filter((c) => c === '\n' || c === '\t' || c.charCodeAt(0) >= 32)
    .join('')
    .trim()
    .slice(0, maks)

export default offentligPost(async (req) => {
  const b = req.body ?? {}
  if (!gyldigToken(b.token)) throw new HttpError(404, 'Fant ikke vurderingen.')
  const produktScore = karakter(b.produktScore)
  const kommunikasjonScore = karakter(b.kommunikasjonScore)
  if (!produktScore || !kommunikasjonScore) throw new HttpError(400, 'Gi en karakter fra 1 til 5 på begge.')
  const tekst = rens(b.tekst, 2000)
  const visningsnavn = rens(b.visningsnavn, 40)
  const samtykke = b.samtykke === true
  if (samtykke && visningsnavn.length < 2) throw new HttpError(400, 'Skriv navnet som skal vises sammen med vurderingen.')

  const ref = vurderingRef(b.token)
  const data = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpError(404, 'Fant ikke vurderingen.')
    const d = snap.data() as Record<string, unknown>
    if (d.besvart) throw new HttpError(409, 'Du har allerede sendt inn vurderingen – takk!')
    tx.update(ref, {
      besvart: true, besvartTid: FieldValue.serverTimestamp(), besvartDato: idagNorsk(),
      produktScore, kommunikasjonScore, tekst, visningsnavn, samtykke,
    })
    // Statusen på bestillingen, så admin ser svaret der også.
    tx.update(db.collection(String(d.kilde)).doc(String(d.kildeId)), {
      'vurdering.besvart': true,
      'vurdering.besvartDato': idagNorsk(),
      'vurdering.snitt': (produktScore + kommunikasjonScore) / 2,
    })
    return d
  })

  // Varselet skal aldri velte et svar som er lagret.
  try {
    await varsleOmVurdering({
      navn: String(data.navn ?? ''), epost: String(data.epost ?? ''), produkt: String(data.produkt ?? ''),
      produktScore, kommunikasjonScore, tekst, samtykke, adminUrl: `${SITE}/admin/vurderinger`,
    })
  } catch (e) {
    console.error('[vurdering/svar] varsel feilet', e instanceof Error ? e.message : e)
  }
  return { ok: true }
})
