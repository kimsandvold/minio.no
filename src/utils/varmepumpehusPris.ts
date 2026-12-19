/**
 * Pris for et ferdig, håndlaget varmepumpehus – én kilde for priskalkulatoren
 * på produktsiden og «Forespør om bygging» i designverktøyet, så samme hus
 * aldri får to priser.
 *
 * Grunnlag: ca. 6 timers arbeid + materialer for minste hus (70 × 50 × 40 cm
 * innvendig, vegghengt) = grunnprisen. Større hus prises etter flaten som kles
 * (front + to sider + tak): 1 000 kr per ekstra m². Minio er ikke
 * mva-registrert, så prisene er endelige.
 */

export const VPH_GRUNNPRIS = 3590
/** kr per m² flate (front + sider + tak) over minste størrelse. */
const PRIS_PER_EKSTRA_M2 = 1000
/** Frittstående har spjeld også bak. */
const FRITTSTAENDE_FAKTOR = 1.25
/** Forsterket: kraftigere lekt (36×48) i hele huset. */
const FORSTERKET_FAKTOR = 0.13
export const VPH_MONTERING = 1000

/** Innvendige mål for minste hus (cm). */
export const VPH_MINSTE = { bredde: 70, hoyde: 50, dybde: 40 } as const

export type VphTak = 'faspanel' | 'takpapp' | 'overunder'
export type VphOverflate = 'ubehandlet' | 'grunnet' | 'malt'

export const VPH_TAK: Record<VphTak, { navn: string; tillegg: number }> = {
  faspanel: { navn: 'Faspanel', tillegg: 0 },
  takpapp: { navn: 'Takpapp', tillegg: 300 },
  overunder: { navn: 'Over-/underligger', tillegg: 500 },
}

/*
 * Grunning og maling følger flaten som behandles: prisen for minste hus +
 * et tillegg per ekstra m². Frittstående får baksiden med.
 */
const OVERFLATE: Record<Exclude<VphOverflate, 'ubehandlet'>, { minste: number; perEkstraM2: number }> = {
  grunnet: { minste: 800, perEkstraM2: 350 },
  malt: { minste: 1500, perEkstraM2: 650 },
}

export const VPH_OVERFLATE_NAVN: Record<VphOverflate, string> = {
  ubehandlet: 'Ubehandlet',
  grunnet: 'Grunnet',
  malt: 'Grunnet og malt',
}

export interface VphValg {
  /** Innvendige mål i cm. */
  bredde: number
  hoyde: number
  dybde: number
  frittstaende: boolean
  forsterket: boolean
  tak: VphTak
  overflate: VphOverflate
}

/** Flaten som kles: front + to sider + tak (m²). */
export function vphFlateM2(bredde: number, hoyde: number, dybde: number): number {
  return (bredde * hoyde + 2 * dybde * hoyde + bredde * dybde) / 10000
}

const MINSTE_FLATE = vphFlateM2(VPH_MINSTE.bredde, VPH_MINSTE.hoyde, VPH_MINSTE.dybde)

/** Tillegget for grunning/maling for gitte mål. */
export function vphOverflatePris(v: VphValg, overflate: VphOverflate = v.overflate): number {
  if (overflate === 'ubehandlet') return 0
  const o = OVERFLATE[overflate]
  const behandlet = vphFlateM2(v.bredde, v.hoyde, v.dybde) + (v.frittstaende ? (v.bredde * v.hoyde) / 10000 : 0)
  return Math.round(o.minste + Math.max(0, behandlet - MINSTE_FLATE) * o.perEkstraM2)
}

/** Pris for et ferdig hus, uten levering og montering. */
export function vphPris(v: VphValg, grunnpris = VPH_GRUNNPRIS): number {
  let hus = grunnpris + Math.max(0, vphFlateM2(v.bredde, v.hoyde, v.dybde) - MINSTE_FLATE) * PRIS_PER_EKSTRA_M2
  if (v.frittstaende) hus *= FRITTSTAENDE_FAKTOR
  const kvalitet = v.forsterket ? Math.round(hus * FORSTERKET_FAKTOR) : 0
  return Math.round(hus + vphOverflatePris(v) + VPH_TAK[v.tak].tillegg + kvalitet)
}
