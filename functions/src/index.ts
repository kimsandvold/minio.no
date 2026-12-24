/**
 * Minio API – Firebase Cloud Functions (2. gen).
 *
 * Én HTTPS-funksjon, `api`, med samme endepunkter som før:
 *   https://europe-west1-minio-7738e.cloudfunctions.net/api/<område>/<handling>
 * Klienten bygger URL-ene som `${VITE_API_URL}/api/...`, med VITE_API_URL satt
 * til domenet over.
 *
 * Kostnad: maks 3 samtidige instanser og 256 MiB holder bruken godt innenfor
 * Firebase sin gratiskvote (2 mill. kall/mnd).
 */
import { onRequest } from 'firebase-functions/v2/https'
import { defineSecret } from 'firebase-functions/params'
import type { ApiRequest, ApiResponse } from './api/_lib/typer'

import planBestill from './api/plan/bestill'
import graveringBestill from './api/gravering/bestill'
import vippsCreate from './api/vipps/create'
import vippsStatus from './api/vipps/status'
import vippsRedeem from './api/vipps/redeem'
import stripeCreate from './api/stripe/create'
import stripeStatus from './api/stripe/status'
import stripeWebhook from './api/stripe/webhook'
import gavekortKjop from './api/gavekort/kjop'
import pakkeKjop from './api/pakke/kjop'
import pakkeStatus from './api/pakke/status'
import pakkeBruk from './api/pakke/bruk'
import gavekortStatus from './api/gavekort/status'
import gavekortVis from './api/gavekort/vis'
import gavekortInnlos from './api/gavekort/innlos'
import kredittStatus from './api/kreditt/status'
import gavekortMine from './api/gavekort/mine'
import gavekortSend from './api/gavekort/send'

/** E-post via Resend. Settes med: firebase functions:secrets:set RESEND_API_KEY */
const RESEND_API_KEY = defineSecret('RESEND_API_KEY')

type Handler = (req: ApiRequest, res: ApiResponse) => unknown

const RUTER: Record<string, Handler> = {
  'plan/bestill': planBestill,
  'gravering/bestill': graveringBestill,
  // Navnet er historisk: innløsning av tilgangskode (alle salgsveier).
  'vipps/redeem': vippsRedeem,
  'vipps/create': vippsCreate,
  'vipps/status': vippsStatus,
  'stripe/create': stripeCreate,
  'stripe/status': stripeStatus,
  'stripe/webhook': stripeWebhook,
  'gavekort/kjop': gavekortKjop,
  'pakke/kjop': pakkeKjop,
  'pakke/status': pakkeStatus,
  'pakke/bruk': pakkeBruk,
  'gavekort/status': gavekortStatus,
  'gavekort/vis': gavekortVis,
  'gavekort/innlos': gavekortInnlos,
  'kreditt/status': kredittStatus,
  'gavekort/mine': gavekortMine,
  'gavekort/send': gavekortSend,
}

export const api = onRequest(
  { region: 'europe-west1', memory: '256MiB', timeoutSeconds: 30, maxInstances: 3, secrets: [RESEND_API_KEY] },
  async (req, res) => {
    // /api/plan/bestill og /plan/bestill gir samme rute.
    const sti = req.path.replace(/^\/+|\/+$/g, '').replace(/^api\//, '')
    const handler = RUTER[sti]
    if (!handler) {
      res.status(404).json({ error: 'Ukjent endepunkt.' })
      return
    }
    await handler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  },
)
