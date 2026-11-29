import fs from 'node:fs'
import path from 'node:path'
import { loadEnv, type Plugin } from 'vite'

/**
 * Kjører API-handlerne i functions/src/api i Vite-dev-serveren, så
 * `npm run dev` kan prøve hele bestillings- og kodeflyten uten å deploye.
 * /api/plan/bestill → functions/src/api/plan/bestill.ts.
 *
 * Bare i dev (`apply: 'serve'`). I produksjon kjører de som Firebase
 * Cloud Functions (functions/src/index.ts).
 */
export default function apiDev(): Plugin {
  return {
    name: 'minio-api-dev',
    apply: 'serve',

    /**
     * Vite eksponerer bare VITE_*-variabler, og bare til klienten – ikke i
     * process.env. Serverfunksjonene leser process.env (FIREBASE_SERVICE_ACCOUNT,
     * VIPPS_*, RESEND_API_KEY …), så .env må inn dit manuelt. Uten dette svarer
     * endepunktene «… mangler i miljøet» selv når verdien står i .env.
     */
    config(_, { mode }) {
      const env = loadEnv(mode, process.cwd(), '')
      for (const [nokkel, verdi] of Object.entries(env)) {
        if (process.env[nokkel] === undefined) process.env[nokkel] = verdi
      }
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()

        const pathname = req.url.split('?')[0]
        const apiRot = path.resolve(server.config.root, 'functions/src/api')
        const fil = path.resolve(apiRot, `${pathname.replace(/^\/api\//, '')}.ts`)
        if (!fil.startsWith(apiRot) || !fs.existsSync(fil)) {
          return next()
        }

        try {
          // Firebase parser JSON-kroppen og gir rawBody; Connect gjør ingen av delene.
          const biter: Buffer[] = []
          for await (const bit of req) biter.push(bit as Buffer)
          const rawBody = Buffer.concat(biter)
          const raw = rawBody.toString('utf8')

          const vreq = req as typeof req & { body?: unknown; path?: string; rawBody?: Buffer }
          vreq.body = raw ? JSON.parse(raw) : {}
          vreq.path = pathname
          vreq.rawBody = rawBody

          // Firebase (Express) sin res har .status()/.json()/.send(); Node sin har ikke.
          const vres = res as typeof res & {
            status: (kode: number) => typeof vres
            json: (data: unknown) => typeof vres
            send: (data: string) => typeof vres
          }
          vres.status = (kode) => { res.statusCode = kode; return vres }
          vres.json = (data) => {
            if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(data))
            return vres
          }
          vres.send = (data) => { res.end(data); return vres }

          const mod = await server.ssrLoadModule(fil)
          const handler = mod.default as (a: unknown, b: unknown) => Promise<void>
          if (typeof handler !== 'function') {
            throw new Error(`${pathname} har ingen default-eksportert handler.`)
          }
          await handler(vreq, vres)
        } catch (e) {
          const melding = e instanceof Error ? e.message : 'Ukjent feil'
          server.config.logger.error(`[api-dev] ${pathname}: ${melding}`)
          if (!res.headersSent) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
          }
          res.end(JSON.stringify({ error: melding }))
        }
      })
    },
  }
}
