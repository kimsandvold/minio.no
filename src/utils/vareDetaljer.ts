import type { BasketItem } from '../types/product'

/**
 * Én felles, lesbar beskrivelse av en vare i handlekurven – brukes både i
 * e-posten fra kassen og på bestillingen i /admin, så begge alltid sier det
 * samme. Målene skrives alltid med navn («Bredde 100 × Dybde 70 × Høyde 70»),
 * aldri som en anonym «100×70×70», der ingen vet hvilken side som er hva.
 */

type Vare = Omit<BasketItem, 'id'> & { id?: number }

/** Dyrehus oppgis i innvendige mål (konfiguratoren sier det samme). */
const erDyrehus = (v: Vare) => /hundehus|kattehus/i.test(v.type)

/** Merknad til målene, f.eks. «innvendige mål» – tom når ingen trengs. */
export function maalMerknad(v: Vare): string {
  return v.maalMerknad ?? (erDyrehus(v) ? 'innvendige mål' : '')
}

/** Målene som én eller flere linjer med navngitte sider. */
export function vareMaal(v: Vare): string[] {
  if (v.slotDimensions && v.slotDimensions.length > 0) {
    return v.slotDimensions.map((s, idx) => {
      const typePrefix = s.type ? `${s.type} – ` : ''
      // Dybde 0 = flatt produkt (levegg) – «Dybde 0» er bare støy.
      const dims = s.widthB
        ? `Side A ${s.width} + Side B ${s.widthB} × Høyde ${s.height} cm`
        : s.depth
          ? `Bredde ${s.width} × Dybde ${s.depth} × Høyde ${s.height} cm`
          : `Bredde ${s.width} × Høyde ${s.height} cm`
      let linje = `#${idx + 1}: ${typePrefix}${dims}`
      if (s.orientation) linje += ` · ${s.orientation}`
      if (s.unitPrice) linje += ` – ${s.unitPrice}`
      return linje
    })
  }
  const d = v.dimensions
  if (v.armThickness !== undefined) {
    return [`A ${d.width} × B ${d.depth} × Dybde ${v.armThickness} × Høyde ${d.height} cm`]
  }
  if (!d.width && !d.height && !d.depth) return []
  return [d.depth ? `Bredde ${d.width} × Dybde ${d.depth} × Høyde ${d.height} cm` : `Bredde ${d.width} × Høyde ${d.height} cm`]
}

/** Alle valg kunden har gjort, som [etikett, verdi] i fast rekkefølge. */
export function vareValg(v: Vare): Array<[string, string]> {
  const valg: Array<[string, string | undefined | false]> = [
    ['Form', v.shape],
    ['Konstruksjon', v.mounting],
    [erDyrehus(v) ? 'Takvinkel' : 'Vinkel', v.angle && `${v.angle}°`],
    ['Inngang', v.aapning],
    ['Størrelse', v.size],
    ['Tilvalg', v.complexity],
    ['Spilretning', v.orientation],
    ['Overflatebehandling', v.finish],
    ['Kvalitet', v.quality],
    ['Tak', v.roof],
    ['Belysning', v.lighting],
    ['Espalier', v.espalier],
    ['Skilt', v.signRequested && `Ja (${v.signWidthCm}×${v.signHeightCm} cm) – pris kommer separat`],
    ['Levering', v.delivery],
    ['Montering', v.installation],
    ['Rabatt', v.discount],
  ]
  return valg.filter((r): r is [string, string] => typeof r[1] === 'string' && r[1].trim() !== '')
}
