/**
 * POST /api/plan/bestill – avviklet.
 *
 * Her kunne byggeplanen bestilles mot faktura, og den ble låst opp før noe var
 * betalt. Byggeplaner selges nå bare med kort (stripe/create) eller
 * gavekortsaldo. Endepunktet står igjen for nettlesere med en gammel versjon av
 * siden åpen, så de får en forklaring. Koder som alt er sendt ut, virker
 * fortsatt via /api/vipps/redeem.
 */
import { HttpError, postHandler } from '../_lib/http'

export default postHandler(async () => {
  throw new HttpError(410, 'Byggeplaner betales nå med kort. Last siden på nytt, så får du opp kortbetalingen.')
})
