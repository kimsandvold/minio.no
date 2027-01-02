import { ender, FARGE, erGammel, fraVarenummer, lokkListe, mm, prisFor, PRIS, typeNavn, varenummer, type AdapterConfig } from './slangeadapter'

/**
 * Lageret av ferdig utskrevne deler, telt per varenummer (`lager/{varenr}` i Firestore).
 * Ren data: brukes både av admin og av serveren når en ordre betales.
 */
export const LAGER_COLLECTION = 'lager'
export const MAKS_LAGER = 9999

export interface Linje { nr: string; antall: number }
/** Hva som tas fra hylla, og hva som må skrives ut, for én ordre. */
export interface Plukk { fraLager: Linje[]; skrivUt: Linje[] }

/** Alle delene i en bestilling, én linje per varenummer: adapterne først, så blindlokkene. */
export function behovFor(deler: AdapterConfig[]): Linje[] {
  const ut = new Map<string, number>()
  for (const { nr, antall } of [...deler.map((c) => ({ nr: varenummer(c), antall: c.antall })), ...deler.flatMap(lokkListe)]) ut.set(nr, (ut.get(nr) ?? 0) + antall)
  return [...ut].map(([nr, antall]) => ({ nr, antall }))
}

/** Lokkene er grønne og skrives ut for seg. Alt annet er svart. */
export const erLokk = (nr: string) => nr.startsWith('BL-')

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

const LOKK = new RegExp(`^BL-([UI])(\\d+(?:\\.\\d)?)-([SNL])-${FARGE.tilbehor.kode}(?:-V\\d+)?$`)

/** «50 → 35 mm», og «50 → 35 + 35 mm» for en fordeler. */
function maalTekst(c: AdapterConfig): string {
  const [a, ...ut] = ender(c).map((id) => String(c[id].d).replace('.', ','))
  return `${a}${ut.length ? ` → ${ut.join(' + ')}` : ''} mm`
}

/** Leser et varenummer slik det er skrevet eller gravert. Null = finnes ikke. */
export function lesVare(tekst: string): { nr: string; navn: string; kr: number; adapter: boolean } | null {
  const c = fraVarenummer(tekst)
  const nr = tekst.trim().toUpperCase().replace(/,/g, '.')
  // Deler fra før en endring ligger på lager under sitt eget nummer, og skal ikke blandes med de nye.
  const gammel = erGammel(nr) ? ' (gammel passform)' : ''
  if (c) return { nr: gammel ? nr : varenummer(c), navn: `${typeNavn(c)}, ${maalTekst(c)}${gammel}`, kr: prisFor(c).perStk, adapter: true }
  const m = LOKK.exec(nr)
  return m ? { nr, navn: `Blindlokk til ${mm(Number(m[2]))}${gammel}`, kr: PRIS.lokk, adapter: false } : null
}
