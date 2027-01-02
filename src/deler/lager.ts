import { ender, FARGE, fraVarenummer, lokkListe, mm, prisFor, PRIS, typeNavn, varenummer, type AdapterConfig } from './slangeadapter'

/**
 * Lageret av ferdig utskrevne deler, telt per varenummer (`lager/{varenr}` i Firestore).
 * Ren data: brukes både av admin og av serveren når en ordre betales.
 */
export const LAGER_COLLECTION = 'lager'
export const MAKS_LAGER = 9999

export interface Linje { nr: string; antall: number }
/** Hva som tas fra hylla, og hva som må skrives ut, for én ordre. */
export interface Plukk { fraLager: Linje[]; skrivUt: Linje[] }

/** Alle delene i en bestilling: adapteren, og blindlokkene for seg. */
export const behovFor = (c: AdapterConfig): Linje[] => [{ nr: varenummer(c), antall: c.antall }, ...lokkListe(c)]

/** Tar det som finnes på lager. Resten må skrives ut – beholdningen går aldri under null. */
export function plukk(behov: Linje[], beholdning: (nr: string) => number): Plukk {
  const ut: Plukk = { fraLager: [], skrivUt: [] }
  for (const { nr, antall } of behov) {
    const fra = Math.min(antall, Math.max(0, Math.floor(beholdning(nr)) || 0))
    if (fra > 0) ut.fraLager.push({ nr, antall: fra })
    if (antall > fra) ut.skrivUt.push({ nr, antall: antall - fra })
  }
  return ut
}

export const linjer = (l: Linje[]) => l.map((x) => `${x.antall} × ${x.nr}`).join(', ')

const LOKK = new RegExp(`^BL-([UI])(\\d+(?:\\.\\d)?)-([SNL])-${FARGE.tilbehor.kode}$`)

/** «50 → 35 mm», og «50 → 35 + 35 mm» for en fordeler. */
function maalTekst(c: AdapterConfig): string {
  const [a, ...ut] = ender(c).map((id) => String(c[id].d).replace('.', ','))
  return `${a}${ut.length ? ` → ${ut.join(' + ')}` : ''} mm`
}

/** Leser et varenummer slik det er skrevet eller gravert. Null = finnes ikke. */
export function lesVare(tekst: string): { nr: string; navn: string; kr: number; adapter: boolean } | null {
  const c = fraVarenummer(tekst)
  if (c) return { nr: varenummer(c), navn: `${typeNavn(c)}, ${maalTekst(c)}`, kr: prisFor(c).perStk, adapter: true }
  const nr = tekst.trim().toUpperCase().replace(/,/g, '.')
  const m = LOKK.exec(nr)
  return m ? { nr, navn: `Blindlokk til ${mm(Number(m[2]))}`, kr: PRIS.lokk, adapter: false } : null
}
