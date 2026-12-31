/**
 * Priser og hvilke leveranser et kjøp låser opp. Serveren er autoritativ på
 * pris; klienten viser bare et estimat (se src/services/vippsService.ts).
 */

// Kjøpbare leveranser (SKU-er). Speiler `Vare` i src/types/designerProsjekt.ts,
// men `bundle` legges til som en «kjøpspakke».
export type Vare = 'plan' | 'soknad' | 'cnc' | 'bundle'

// Hvilke tilgangsflagg et kjøp låser opp. Byggeplan og byggesøknad-hefte selges
// hver for seg (byggesøknad er et betalt tillegg); `bundle` gir alt.
export const VARER_FOR_KJOP: Record<Vare, Array<'plan' | 'soknad' | 'cnc'>> = {
  plan: ['plan'],
  soknad: ['soknad'],
  cnc: ['cnc'],
  bundle: ['plan', 'soknad', 'cnc'],
}

// Pris (NOK) pr. leveranse pr. produkttype. Ytre nøkkel = templateId,
// indre = vare. Manglende verdi faller tilbake til DEFAULT_PRIS[vare].
const DEFAULT_PRIS: Record<Vare, number> = { plan: 299, soknad: 990, cnc: 399, bundle: 1490 }
// Byggeplan (`plan`) prises per produkt etter kompleksitet. Disse MÅ speile
// `fraPris` i hvert templat under src/designer/templates/ – det er beløpet
// kunden ser i designverktøyet. Nye templater uten oppføring her arver
// DEFAULT_PRIS.plan (299 kr).
const PRISER: Record<string, Partial<Record<Vare, number>>> = {
  // Enkel kasse er gratis (låses opp i klienten); avanserte varianter koster.
  plantekasse: { plan: 149 },
  pergola: { plan: 249 },
  terrasse: { plan: 349 },
  utekjokken: { plan: 349 },
  carport: { plan: 449 },
  garasje: { plan: 990 },
  varmepumpehus: { plan: 199 },
  soppelboder: { plan: 349 },
  vedskjul: { plan: 349 },
  postkassestativer: { plan: 249 },
  utedo: { plan: 349 },
  drivhus: { plan: 349 },
  fuglekasse: { plan: 149 },
  arbeidsbenk: { plan: 349 },
  badstue: { plan: 799 },
  hagebenk: { plan: 149 },
  hagebord: { plan: 149 },
  hagesofa: { plan: 199 },
  hjornesofa: { plan: 349 },
  putekasse: { plan: 149 },
  hagebod: { plan: 399 },
  lekehus: { plan: 299 },
  levegg: { plan: 149 },
  solseng: { plan: 149 },
  utedusj: { plan: 149 },
}

/**
 * Byggesøknad-heftet er tatt av salg inntil videre. Speiler VITE_SOKNAD_SALG i
 * klienten (src/components/pages/Designer/DesignerPage.tsx); sett SOKNAD_SALG=1
 * i functions/.env når heftet skal selges igjen. Så lenge det står av, avvises både
 * 'soknad' og 'bundle' (som inneholder heftet) i vipps/create.ts.
 */
const SOKNAD_SALG = process.env.SOKNAD_SALG === '1'

/** Kan denne varen kjøpes nå? */
export function kanKjopes(vare: Vare): boolean {
  return SOKNAD_SALG || (vare !== 'soknad' && vare !== 'bundle')
}

export function normaliserVare(v: unknown): Vare {
  return v === 'soknad' || v === 'cnc' || v === 'bundle' ? v : 'plan'
}

export function prisFor(templateId: string, vare: Vare): number {
  return PRISER[templateId]?.[vare] ?? DEFAULT_PRIS[vare]
}

/**
 * Byggeplaner som prises etter ett felt i config (speiler `planPris` i
 * templatene: src/designer/templates/fuglekasse.ts, arbeidsbenk.ts, badstue.ts, hagebenk.ts, hagebord.ts, hagesofa.ts, hjornesofa.ts, putekasse.ts, hagebod.ts, lekehus.ts, levegg.ts, solseng.ts og utedusj.ts).
 * Configen fryses ved kjøp, så pakke/nivå kan ikke byttes etterpå.
 */
const PAKKE_PRIS: Record<string, { felt: string; priser: Record<string, number> }> = {
  fuglekasse: { felt: 'pakke', priser: { hobby: 149, kursleder: 249 } },
  arbeidsbenk: { felt: 'modell', priser: { enkel: 249, verksted: 349, snekker: 449 } },
  badstue: { felt: 'modell', priser: { terrasse: 599, hage: 799, tind: 799, utsyn: 799, veranda: 999, tun: 999 } },
  hagebenk: { felt: 'modell', priser: { apen: 149, rygg: 199, arm: 249 } },
  hagebord: { felt: 'modell', priser: { sofa: 149, spise: 199 } },
  hagesofa: { felt: 'modell', priser: { stol: 199, to: 249, tre: 299 } },
  hjornesofa: { felt: 'modell', priser: { fire: 349, fem: 399 } },
  putekasse: { felt: 'modell', priser: { lav: 149, hoy: 199 } },
  hagebod: { felt: 'modell', priser: { liten: 399, bod: 499, ved: 599 } },
  lekehus: { felt: 'modell', priser: { hytte: 299, butikk: 349, veranda: 399 } },
  levegg: { felt: 'modell', priser: { rett: 149, vinkel: 199, kasse: 249 } },
  solseng: { felt: 'modell', priser: { enkel: 149, dobbel: 199 } },
  utedusj: { felt: 'modell', priser: { apen: 149, vinkel: 199, skjermet: 249 } },
}

/**
 * Configen som skal fryses for et betalt plankjøp. Kunden kan endre pakken
 * (f.eks. til kursleder) i en annen fane mens betalingen pågår; da fryses den
 * dyreste pakken som faktisk er betalt for, ikke den som står i designet nå.
 */
export function configForBetalt(
  templateId: string,
  config: Record<string, unknown> | undefined,
  betaltKr: number,
): Record<string, unknown> | undefined {
  const pakker = PAKKE_PRIS[templateId]
  if (!pakker || planPrisFor(templateId, config) <= betaltKr) return config
  const beste = Object.entries(pakker.priser)
    .filter(([, pris]) => pris <= betaltKr)
    .sort((a, b) => b[1] - a[1])[0]
  return beste ? { ...(config ?? {}), [pakker.felt]: beste[0] } : config
}

/** Planprisen for et design (pakke/nivå fra config, ellers standardprisen). */
export function planPrisFor(templateId: string, config?: Record<string, unknown>): number {
  const p = PAKKE_PRIS[templateId]
  const verdi = p && typeof config?.[p.felt] === 'string' ? (config[p.felt] as string) : undefined
  return (verdi && p?.priser[verdi]) || prisFor(templateId, 'plan')
}

/** Stabil, nøkkelsortert serialisering – for å sammenligne config-objekter. */
function stabil(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null)
  if (Array.isArray(v)) return `[${v.map(stabil).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stabil(o[k])}`).join(',')}}`
}

/** Felter fra et design som avgjør prisen (delmengde av ProsjektDoc). */
export interface PrisGrunnlag {
  templateId: string
  ferdigDesignId?: string
  config?: Record<string, unknown>
  overrides?: Record<string, unknown>
}

/**
 * Autoritativ pris for et lagret design. Er designet kjøpt fra butikken
 * (ferdigDesignId) og fortsatt IDENTISK med det publiserte ferdigdesignet,
 * gjelder ferdigdesignets egen pris for byggeplanen. Har kunden tilpasset det,
 * er det et vanlig design og prises etter modellen – ellers kunne man kjøpt et
 * billig ferdigdesign og endret det til et dyrt.
 *
 * Brukes av alle betalingsveier (Vipps, Stripe, manuell bestilling).
 */
export async function prisForProsjekt(
  p: PrisGrunnlag,
  vare: Vare,
  hentFerdig: (id: string) => Promise<{ pris?: number; publisert?: boolean; templateId?: string; config?: Record<string, unknown>; overrides?: Record<string, unknown> } | null>,
): Promise<number> {
  const standard = vare === 'plan' ? planPrisFor(p.templateId, p.config) : prisFor(p.templateId, vare)
  if (vare !== 'plan' || !p.ferdigDesignId) return standard
  const f = await hentFerdig(p.ferdigDesignId).catch(() => null)
  if (!f || !f.publisert || f.templateId !== p.templateId || typeof f.pris !== 'number' || f.pris < 1) return standard
  const likConfig = stabil(f.config ?? {}) === stabil(p.config ?? {})
  const likeOverrides = stabil(f.overrides ?? {}) === stabil(p.overrides ?? {})
  return likConfig && likeOverrides ? Math.round(f.pris) : standard
}
