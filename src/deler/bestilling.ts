import { fraktFor, lokkListe, MAKS_ANTALL, prisFor, varenummer, type AdapterConfig } from './slangeadapter'

/** Flere typer i samme bestilling. Ren data: samme regler i designeren og på serveren. */
export const MAKS_TYPER = 20
/** Det som går i én pakke og kan skrives ut uten avtale. */
export const MAKS_DELER = 30

/** To adaptere med samme nøkkel er samme vare, også når den ene er snudd. */
export const nokkel = (c: AdapterConfig) => [varenummer(c), ...lokkListe({ ...c, antall: 1 }).map((l) => `${l.antall}${l.nr}`).sort()].join('+')

export const antallDeler = (deler: AdapterConfig[]) => deler.reduce((n, c) => n + c.antall, 0)

/** Legger like deler sammen, så rabatten fra nummer to alltid gjelder. Mer enn `MAKS_ANTALL` blir en ny linje. */
export function samle(deler: AdapterConfig[]): AdapterConfig[] {
  const ut: AdapterConfig[] = []
  for (const c of deler) {
    const i = ut.findIndex((u) => nokkel(u) === nokkel(c) && u.antall + c.antall <= MAKS_ANTALL)
    if (i < 0) ut.push(c)
    else ut[i] = { ...ut[i], antall: ut[i].antall + c.antall }
  }
  return ut
}

/** Hvorfor bestillingen ikke kan sendes, eller null. */
export const bestillingsfeil = (deler: AdapterConfig[]): string | null =>
  deler.length > MAKS_TYPER ? `Du kan bestille opptil ${MAKS_TYPER} typer om gangen.`
    : antallDeler(deler) > MAKS_DELER ? `Du kan bestille opptil ${MAKS_DELER} deler om gangen. Ta kontakt hvis du trenger flere.`
      : null

/** Varene hver for seg, og én frakt for alt. */
export function prisForAlle(deler: AdapterConfig[]): { varer: number; frakt: number; total: number } {
  const varer = deler.reduce((sum, c) => sum + prisFor(c).varer, 0)
  const frakt = fraktFor(deler)
  return { varer, frakt, total: varer + frakt }
}
