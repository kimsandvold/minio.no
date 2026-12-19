/**
 * POST /api/kreditt/status
 *
 * Kundens gavekortsaldo. Rydder først i holdt saldo fra avbrutte
 * kortbetalinger, så tallet kunden ser alltid er det hun kan bruke.
 *
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import { postHandler } from '../_lib/http'
import { hentSaldo } from '../_lib/kreditt'
import { ryddReservasjoner } from '../_lib/stripeKjop'
import { stripeAktiv } from '../_lib/stripe'

export default postHandler(async (_req, uid: string) => {
  if (stripeAktiv()) await ryddReservasjoner(uid)
  const { saldo } = await hentSaldo(uid)
  return { saldo }
})
