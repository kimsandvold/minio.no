/**
 * POST /api/pakke/bruk – låser opp byggeplanen med en ledig plass i en pakke.
 *
 * Body: { prosjektId: string }
 */
import type { ApiRequest } from '../_lib/typer'
import { db } from '../_lib/firebaseAdmin'
import { HttpError, postHandler } from '../_lib/http'
import type { ProsjektDoc } from '../_lib/entitlements'
import { brukPakke } from '../_lib/pakke'

export default postHandler(async (req: ApiRequest, uid: string) => {
  const prosjektId = String(req.body?.prosjektId ?? '')
  if (!prosjektId || prosjektId.includes('/')) throw new HttpError(400, 'Mangler prosjektId.')
  const ref = db.collection('designerProsjekter').doc(prosjektId)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke designet.')
  const p = snap.data() as ProsjektDoc
  if (p.userId !== uid) throw new HttpError(403, 'Dette designet tilhører ikke deg.')
  return { ok: true, ...(await brukPakke({ ref, p, prosjektId, uid })) }
})
