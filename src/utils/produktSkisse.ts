/**
 * Bilde av 3D-modellen i produktkonfiguratoren, tatt i det kunden legger
 * varen i handlekurven. Lagres på varen (BasketItem.skisse) og følger med
 * bestillingen, så admin ser nøyaktig hva kunden tegnet.
 *
 * Visualiseringene merker lerretet sitt med `data-produkt-skisse` og rendrer
 * med `preserveDrawingBuffer`, ellers er lerretet tomt når vi leser det.
 */

/** Maks bredde på bildet. Holder bestillingen godt under Firestores 1 MB. */
const MAKS_BREDDE = 640
/** Over dette (tegn i data-URL-en) droppes bildet heller enn å velte bestillingen. */
const MAKS_LENGDE = 250_000

export function taProduktSkisse(): string | undefined {
  try {
    const kilde = [...document.querySelectorAll<HTMLCanvasElement>('canvas[data-produkt-skisse]')].find(
      (c) => c.width > 0 && c.height > 0 && c.getBoundingClientRect().width > 0,
    )
    if (!kilde) return undefined
    const skala = Math.min(1, MAKS_BREDDE / kilde.width)
    const ut = document.createElement('canvas')
    ut.width = Math.round(kilde.width * skala)
    ut.height = Math.round(kilde.height * skala)
    const ctx = ut.getContext('2d')
    if (!ctx) return undefined
    // Lerretet er gjennomsiktig – gi bildet en lys bakgrunn så det leses overalt.
    ctx.fillStyle = '#f4f2ee'
    ctx.fillRect(0, 0, ut.width, ut.height)
    ctx.drawImage(kilde, 0, 0, ut.width, ut.height)
    let data = ut.toDataURL('image/webp', 0.8)
    // Safari < 17 kan ikke lage WebP og gir PNG i stedet – bruk JPEG da.
    if (!data.startsWith('data:image/webp')) data = ut.toDataURL('image/jpeg', 0.82)
    return data.length <= MAKS_LENGDE ? data : undefined
  } catch {
    return undefined
  }
}
