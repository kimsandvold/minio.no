import { STANDARD, type AdapterConfig, type Side } from './slangeadapter'

/**
 * Adapterne i collagen på forsiden. Samme liste brukes av siden og av
 * `video/lag-adapterbilder.mjs`, så bildet, målene, prisen og lenken alltid hører
 * sammen. Endrer du mål eller farge her: kjør skriptet på nytt.
 */
export interface CollageDel {
  id: string
  navn: string
  config: AdapterConfig
}

const del = (type: 'rett' | 'bend', farge: string, a: [number, Side], b: [number, Side], vinkel: 30 | 45 | 90 = 90): AdapterConfig => ({
  ...STANDARD,
  type,
  farge,
  vinkel,
  a: { ...STANDARD.a, d: a[0], side: a[1] },
  b: { ...STANDARD.b, d: b[0], side: b[1] },
})

export const COLLAGE: CollageDel[] = [
  { id: 'bend-90', navn: 'Bend 90°', config: del('bend', 'graa', [50, 'utenpaa'], [35, 'inni'], 90) },
  { id: 'rett', navn: 'Rett', config: del('rett', 'svart', [50, 'utenpaa'], [35, 'inni']) },
  { id: 'bend-45', navn: 'Bend 45°', config: del('bend', 'graa', [60, 'utenpaa'], [50, 'inni'], 45) },
  { id: 'bend-30', navn: 'Bend 30°', config: del('bend', 'svart', [40, 'utenpaa'], [32, 'inni'], 30) },
  { id: 'rett-stor', navn: 'Rett, stor overgang', config: del('rett', 'graa', [100, 'utenpaa'], [50, 'inni']) },
]
