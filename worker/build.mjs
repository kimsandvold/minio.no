/**
 * Bygger Workeren: pakker handlerne i functions/src/api sammen med
 * REST-erstatningene for firebase-admin, til dist/index.js.
 *
 *   firebase-admin/firestore         → src/firestore.ts
 *   functions/src/api/_lib/firebaseAdmin → src/firebaseAdmin.ts
 *
 * Alt annet fra firebase-admin/-functions stoppes, så en ny avhengighet i
 * handlerne gir byggefeil her i stedet for en død Worker.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const her = path.dirname(fileURLToPath(import.meta.url))
const ADMIN_FIL = path.resolve(her, '../functions/src/api/_lib/firebaseAdmin')

const erstatt = {
  name: 'minio-erstatt-firebase-admin',
  setup(b) {
    b.onResolve({ filter: /^firebase-admin\/firestore$/ }, () => ({ path: path.resolve(her, 'src/firestore.ts') }))
    b.onResolve({ filter: /^firebase-(admin|functions)/ }, (a) => ({
      errors: [{ text: `${a.path} finnes ikke i Workeren – legg til en erstatning i worker/src (importert fra ${a.importer}).` }],
    }))
    b.onResolve({ filter: /firebaseAdmin$/ }, (a) => {
      const mal = path.resolve(a.resolveDir, a.path)
      return mal === ADMIN_FIL ? { path: path.resolve(her, 'src/firebaseAdmin.ts') } : undefined
    })
  },
}

await esbuild.build({
  entryPoints: [path.resolve(her, 'src/index.ts')],
  outfile: path.resolve(her, 'dist/index.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['node:*'],
  plugins: [erstatt],
  logLevel: 'info',
})
