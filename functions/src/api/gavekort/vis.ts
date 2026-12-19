/**
 * POST /api/gavekort/vis
 *
 * Slår opp ett gavekort på koden – det mottakeren ser før hun løser det inn.
 * Koden ER gavekortet, så den som har den, får se beløp, hilsen og status.
 * Aldri kjøperens e-post eller hvem som har løst det inn.
 *
 * Body: { kode: string }
 */
import type { ApiRequest } from '../_lib/typer'
import { apenPostHandler, HttpError } from '../_lib/http'
import { hentGavekort, offentlig, rensGavekode } from '../_lib/gavekort'

export default apenPostHandler(async (req: ApiRequest) => {
  const kode = rensGavekode(req.body?.kode)
  if (kode.length !== 8) throw new HttpError(400, 'Gavekoden har 8 tegn, f.eks. K7Q2-M9XA.')
  const kort = await hentGavekort(kode)
  if (!kort) throw new HttpError(404, 'Fant ikke gavekortet. Sjekk at koden er skrevet riktig.')
  return { kort: offentlig(kort) }
})
