/**
 * Minio API på Cloudflare Workers (gratisplanen: 100 000 kall/døgn, krever
 * ikke kort, tillater kommersiell bruk).
 *
 * Kjører de SAMME handlerne som functions/src/api – bare Firestore og Auth er
 * byttet ut med REST-varianter (worker/src/firestore.ts, google.ts) i bygget.
 * Endepunktene er de samme som før: https://<worker>/api/<område>/<handling>.
 *
 * Hemmeligheter (npx wrangler secret put NAVN):
 *   FIREBASE_SERVICE_ACCOUNT, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
 *   RESEND_API_KEY (valgfri)
 * Vanlige innstillinger står i wrangler.toml under [vars].
 */
import { Buffer } from 'node:buffer'
import type { ApiRequest, ApiResponse } from '../../functions/src/api/_lib/typer'

import planBestill from '../../functions/src/api/plan/bestill'
import graveringBestill from '../../functions/src/api/gravering/bestill'
import vippsCreate from '../../functions/src/api/vipps/create'
import vippsStatus from '../../functions/src/api/vipps/status'
import vippsRedeem from '../../functions/src/api/vipps/redeem'
import stripeCreate from '../../functions/src/api/stripe/create'
import stripeStatus from '../../functions/src/api/stripe/status'
import stripeWebhook from '../../functions/src/api/stripe/webhook'
import gavekortKjop from '../../functions/src/api/gavekort/kjop'
import pakkeKjop from '../../functions/src/api/pakke/kjop'
import pakkeStatus from '../../functions/src/api/pakke/status'
import pakkeBruk from '../../functions/src/api/pakke/bruk'
import gavekortStatus from '../../functions/src/api/gavekort/status'
import gavekortVis from '../../functions/src/api/gavekort/vis'
import gavekortInnlos from '../../functions/src/api/gavekort/innlos'
import kredittStatus from '../../functions/src/api/kreditt/status'
import gavekortMine from '../../functions/src/api/gavekort/mine'
import gavekortSend from '../../functions/src/api/gavekort/send'
import delKjop from '../../functions/src/api/del/kjop'
import delStatus from '../../functions/src/api/del/status'
import { opprettDelOrdre } from '../../functions/src/api/del/ordre'
import { ekstraKjopstyper } from '../../functions/src/api/_lib/stripeKjop'

ekstraKjopstyper.del = opprettDelOrdre

type Handler = (req: ApiRequest, res: ApiResponse) => unknown

const RUTER: Record<string, Handler> = {
  'plan/bestill': planBestill,
  'gravering/bestill': graveringBestill,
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
  'del/kjop': delKjop,
  'del/status': delStatus,
}

/** Samler det handleren skriver (Express-stil) til en Response. */
class Svar implements ApiResponse {
  kode = 200
  hoder = new Headers()
  kropp: BodyInit | null = null
  status(code: number) {
    this.kode = code
    return this
  }
  setHeader(name: string, value: string) {
    this.hoder.set(name, value)
    return this
  }
  json(body: unknown) {
    this.hoder.set('Content-Type', 'application/json; charset=utf-8')
    this.kropp = JSON.stringify(body)
    return this
  }
  send(body?: unknown) {
    this.kropp = body == null ? null : typeof body === 'string' ? body : JSON.stringify(body)
    return this
  }
  end() {
    return this
  }
  tilResponse() {
    // 204/304 kan ikke ha kropp.
    return new Response(this.kode === 204 || this.kode === 304 ? null : this.kropp, { status: this.kode, headers: this.hoder })
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const sti = url.pathname.replace(/^\/+|\/+$/g, '').replace(/^api\//, '')
    // Forsiden: et vennlig livstegn, så adressen ikke ser ødelagt ut i nettleseren.
    if (sti === '' || sti === 'api') {
      return Response.json({ ok: true, tjeneste: 'Minio API', info: 'Ingen nettside her – endepunktene ligger under /api/.' })
    }
    const handler = RUTER[sti]
    if (!handler) return Response.json({ error: 'Ukjent endepunkt.' }, { status: 404 })

    const rawBody = Buffer.from(await request.arrayBuffer())
    const tekst = rawBody.toString('utf8')
    let body: unknown = {}
    if (tekst && (request.headers.get('content-type') ?? '').includes('json')) {
      try {
        body = JSON.parse(tekst)
      } catch {
        return Response.json({ error: 'Ugyldig JSON.' }, { status: 400 })
      }
    }

    const headers: Record<string, string> = {}
    request.headers.forEach((v, k) => (headers[k.toLowerCase()] = v))
    const req: ApiRequest = { method: request.method, path: url.pathname, headers, body, rawBody }

    const res = new Svar()
    try {
      await handler(req, res)
    } catch (e) {
      console.error('[api]', sti, e instanceof Error ? e.message : e)
      return Response.json({ error: 'Serverfeil.' }, { status: 500 })
    }
    return res.tilResponse()
  },
}
