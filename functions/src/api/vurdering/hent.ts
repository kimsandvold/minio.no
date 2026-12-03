/**
 * POST /api/vurdering/hent – siden kunden lander på henter det den trenger for
 * å vise skjemaet: fornavn, hva som ble kjøpt, og om det allerede er svart.
 * E-postadressen sendes aldri ut.
 */
import { HttpError } from '../_lib/http'
import { fornavn, gyldigToken, offentligPost, visningsnavnForslag, vurderingRef } from '../_lib/vurdering'

export default offentligPost(async (req) => {
  const token = req.body?.token
  if (!gyldigToken(token)) throw new HttpError(404, 'Fant ikke vurderingen.')
  const snap = await vurderingRef(token).get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke vurderingen.')
  const d = snap.data() as Record<string, unknown>
  const navn = String(d.navn ?? '')
  return {
    fornavn: fornavn(navn),
    visningsnavn: visningsnavnForslag(navn),
    produkt: String(d.produkt ?? ''),
    besvart: Boolean(d.besvart),
    ...(d.besvart ? { produktScore: d.produktScore, kommunikasjonScore: d.kommunikasjonScore } : {}),
  }
})
