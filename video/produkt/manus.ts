/**
 * Manus for produkt-Shorts (plantekasser, varmepumpehus …). Alt som står i
 * videoen ligger her. Lag en ny variant ved å legge til en nøkkel i `PRODUKTER`
 * og rendre med `node lag-produkt.mjs <nøkkel>`.
 *
 * EVIGGRØNNE: ingen datoer, frister, kampanjer eller priser i selve videoen –
 * de skal kunne ligge ute en hel sesong. Priser hører hjemme i beskrivelsen,
 * som kan endres etterpå. Påstander skal stå på produktsiden (detailsHtml i
 * src/data/products.json).
 *
 * `*ord*` i en overskrift får aksentfarge og kursiv.
 */

export interface Klipp {
  /** Bilde under public/, f.eks. /images/products/varm_hus.webp */
  bilde: string
  /** Kort fordel, én linje. */
  tekst: string
  /** Hvor i bildet kameraet sikter (0–1), så produktet ikke kuttes. */
  fokus?: [number, number]
}

export interface ProduktManus {
  krok: { eyebrow: string; tittel: string; bilde: string; fokus?: [number, number] }
  klipp: [Klipp, Klipp, Klipp]
  avslutning: { navn: string; under: string; url: string }
}

export const PRODUKTER: Record<string, ProduktManus> = {
  varmepumpehus: {
    krok: {
      eyebrow: 'Varmepumpehus · Minio',
      tittel: 'Snø og is på\n*varmepumpa*?',
      bilde: '/images/products/varm_hus_v3.webp',
      fokus: [0.5, 0.62],
    },
    klipp: [
      { bilde: '/images/products/varm_hus.webp', tekst: 'Skjermer mot snø, is og regn', fokus: [0.45, 0.6] },
      { bilde: '/images/products/minio_vps.webp', tekst: 'Holder løv og rusk unna ventilene', fokus: [0.5, 0.55] },
      { bilde: '/images/products/heating-housing-top.webp', tekst: 'Laget etter dine mål og din farge', fokus: [0.55, 0.45] },
    ],
    avslutning: {
      navn: 'Varmepumpehus i tre',
      under: 'Laget på bestilling i Lillehammer',
      url: 'minio.no/produkter/varmepumpehus',
    },
  },
  plantekasser: {
    krok: {
      eyebrow: 'Plantekasser · Minio',
      tittel: 'Gi uteplassen\net *grønt* løft.',
      bilde: '/images/products/plantekasser_1.webp',
      fokus: [0.4, 0.6],
    },
    klipp: [
      { bilde: '/images/products/plantekasser_4.webp', tekst: 'Laget etter nøyaktig dine mål', fokus: [0.55, 0.6] },
      { bilde: '/images/products/plantekasser_2.webp', tekst: 'Solid konstruksjon i holdbart treverk', fokus: [0.45, 0.6] },
      { bilde: '/images/products/plantekasser_3.webp', tekst: 'Ubehandlet, grunnet eller ferdig malt', fokus: [0.5, 0.62] },
    ],
    avslutning: {
      navn: 'Plantekasse i tre',
      under: 'Laget på bestilling i Lillehammer',
      url: 'minio.no/produkter/plantekasser',
    },
  },
}

// --- Tidslinje (sekunder) – lyddesign.mjs --tidslinje produkt speiler disse ---
export const KROK = 3.6
export const KLIPP = 4.0
export const KLIPP_START = [KROK, KROK + KLIPP, KROK + KLIPP * 2] // 3.6, 7.6, 11.6
export const CTA = KROK + KLIPP * 3 // 15.6
export const DURATION = CTA + 6.4 // 22.0
