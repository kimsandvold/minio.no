import type { Product } from '../types/product'

const SITE_URL = 'https://minio.no'

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Valgfrie tillegg som gir søkemotorer og AI-assistenter flere fakta å hente fra. */
export interface ProduktEkstra {
  /** Andre navn folk søker på, f.eks. «hundebu», «hundehytte». */
  alternativeNavn?: string[]
  /** Høyeste pris i konfiguratoren (uten levering), for AggregateOffer.highPrice. */
  hoyestePris?: number
  kategori?: string
  /** Egenskaper som [navn, verdi], f.eks. ['Innvendig bredde', '40–120 cm']. */
  egenskaper?: Array<[string, string]>
}

export function productJsonLd(product: Product, path: string, ekstra: ProduktEkstra = {}): Record<string, unknown>[] {
  const url = `${SITE_URL}${path}`
  const images = product.images.map((img) => `${SITE_URL}${img.src}`)
  const description = stripHtml(product.shortDescription || product.detailsHtml || product.title)

  const offers = product.basePrice
    ? {
        '@type': 'AggregateOffer',
        priceCurrency: 'NOK',
        lowPrice: product.basePrice,
        ...(ekstra.hoyestePris ? { highPrice: ekstra.hoyestePris } : {}),
        availability: 'https://schema.org/InStock',
        url,
        seller: { '@type': 'Organization', name: 'Minio' },
      }
    : undefined

  const productSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    // Samme @id brukes av KundeOmtaler, så omtalene slås sammen med dette produktet.
    '@id': `${url}#produkt`,
    name: product.title,
    description,
    image: images,
    sku: product.id,
    brand: { '@type': 'Brand', name: 'Minio' },
    url,
  }
  if (offers) productSchema.offers = offers
  if (ekstra.alternativeNavn?.length) productSchema.alternateName = ekstra.alternativeNavn
  if (ekstra.kategori) productSchema.category = ekstra.kategori
  if (ekstra.egenskaper?.length) {
    productSchema.additionalProperty = ekstra.egenskaper.map(([name, value]) => ({ '@type': 'PropertyValue', name, value }))
  }

  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Produkter', item: `${SITE_URL}/produkter` },
      { '@type': 'ListItem', position: 3, name: product.title, item: url },
    ],
  }

  return [productSchema, breadcrumb]
}
