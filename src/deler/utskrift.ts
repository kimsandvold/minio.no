import type { AdapterConfig } from './slangeadapter'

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
  // Delene står på en smal ring, så de trenger en kant for å sitte på plata.
  brim_type: 'outer_only',
  brim_width: '5',
}
/** Den øvre enden på et 90°-bend ligger vannrett og kan ikke skrives ut i løse lufta. */
const STOTTE = {
  enable_support: '1',
  support_type: 'tree(auto)',
  support_on_build_plate_only: '1',
}
const trengerStotte = (c: AdapterConfig) => c.type === 'bend' && c.vinkel > 60

/** Rådene i klartekst, til knappen og til beskrivelsen i fila. */
export const utskriftsraad = (c: AdapterConfig) =>
  `0,2 mm lag, 6 vegger, 100 % fyll og 5 mm kant${trengerStotte(c) ? ', med trestøtte fra plata' : ''}. PETG til salg, PLA til prøver.`

export const innstillingerFor = (c: AdapterConfig): Record<string, string> => (trengerStotte(c) ? { ...UTSKRIFT, ...STOTTE } : UTSKRIFT)
