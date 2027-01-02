import { SIDEUTLOP, vinkelFor, type AdapterConfig } from './slangeadapter'

/**
 * Innstillinger per del, med Bambu Studios egne navn. Standardprofilene gir to
 * vegglinjer og glissent fyll inni veggen på 2,4 mm. Her blir den massiv.
 */
export const UTSKRIFT = {
  layer_height: '0.2',
  wall_loops: '6',
  // Tilpasser linjebredden til veggen, så den fylles uten små, hakkete reststreker.
  wall_generator: 'arachne',
  // Lukker hårfine sprekker i graveringen, som ellers gir varsel om løse områder.
  slice_closing_radius: '0.1',
  sparse_infill_density: '100%',
  sparse_infill_pattern: 'zig-zag',
  // Delene er høye og står på en ring på 2,4 mm. Kant både utenpå og inni holder dem på plata.
  brim_type: 'outer_and_inner',
  brim_width: '8',
}
/** Enden på et krapt bend, eller på et utløp rett ut til siden, ligger nesten vannrett og kan ikke skrives ut i løse lufta. */
const STOTTE = {
  enable_support: '1',
  support_type: 'tree(auto)',
  support_on_build_plate_only: '1',
}
const trengerStotte = (c: AdapterConfig) =>
  c.type === 'bend' ? c.vinkel > 50 : c.type === 'fordeler' && SIDEUTLOP.some((id) => c[id].paa && vinkelFor(c[id]) > 50)

/** Filamentet fila er satt opp for. PETG til det som selges, PLA til prøver. Huskes på enheten. */
export type Materiale = 'PLA' | 'PETG'
export const MATERIALER: Materiale[] = ['PLA', 'PETG']
const LAGRET = 'minio-materiale'
export const lesMateriale = (): Materiale => {
  try { return localStorage.getItem(LAGRET) === 'PETG' ? 'PETG' : 'PLA' } catch { return 'PLA' }
}
export const lagreMateriale = (m: Materiale) => {
  try { localStorage.setItem(LAGRET, m) } catch { /* privat modus: valget gjelder til siden lastes på nytt */ }
}

/** Rådene i klartekst, til knappen og til beskrivelsen i fila. */
export const UTSKRIFTSRAAD = '0,2 mm lag, 6 vegger, 100 % fyll og 8 mm kant utenpå og inni. Bend og sideutløp over 50° har trestøtte. PETG til salg, PLA til prøver.'

export const innstillingerFor = (c: AdapterConfig): Record<string, string> => (trengerStotte(c) ? { ...UTSKRIFT, ...STOTTE } : UTSKRIFT)
