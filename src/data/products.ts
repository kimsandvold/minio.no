import type { Product } from '../types/product'
import productsData from './products.json'

export const allProducts: Product[] = productsData as Product[]

/** Products shown in listings and carousels. Unlisted ones stay reachable by URL and via search. */
const listedProducts = allProducts.filter(p => !p.unlisted)

/**
 * Produkter som også kan tegnes i designverktøyet, med modellen de hører til.
 * De står i egen rad på /produkter, med lenke både til produktsiden og til 3D.
 */
export const I_DESIGNVERKTOYET: Record<string, { id: string; navn: string }> = {
  plantekasser: { id: 'plantekasse', navn: 'Plantekasse' },
  varmepumpehus: { id: 'varmepumpehus', navn: 'Varmepumpehus' },
  soppelboder: { id: 'soppelboder', navn: 'Søppelbod' },
  vedskjul: { id: 'vedskjul', navn: 'Vedskjul' },
  postkassestativer: { id: 'postkassestativer', navn: 'Postkassestativ' },
  levegger: { id: 'levegg', navn: 'Levegg' },
}

/** Synkrone oppslag – dataene er statisk JSON, så sidene kan rendre med en gang. */
export function getListedProducts(): Product[] {
  return listedProducts
}

export function getProductBySlug(slug: string): Product | undefined {
  return allProducts.find(p => p.slug === slug)
}

export function getFeaturedProducts(): Product[] {
  return allProducts.filter(p => p.isFeatured)
}

// Dataene er statisk JSON – en kunstig forsinkelse gir bare skjelett-blink over
// den prerendrede siden og senere LCP. 0 = svar i neste tick.
const SIMULATED_DELAY = 0

function simulateFetch<T>(data: T): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(data), SIMULATED_DELAY))
}

export function fetchAllProducts(): Promise<Product[]> {
  return simulateFetch(listedProducts)
}

const PINNED_FIRST_SLUG = 'pidestall-krakk'

export function fetchRandomProducts(count: number, excludeSlug?: string): Promise<Product[]> {
  const pool = listedProducts.filter(p => !p.isFeatured && p.slug !== excludeSlug)
  const pinned = pool.find(p => p.slug === PINNED_FIRST_SLUG)
  const rest = pool.filter(p => p.slug !== PINNED_FIRST_SLUG)
  const shuffled = [...rest].sort(() => Math.random() - 0.5)
  const result = pinned ? [pinned, ...shuffled].slice(0, count) : shuffled.slice(0, count)
  return simulateFetch(result)
}

export function fetchFeaturedProduct(): Promise<Product | undefined> {
  return simulateFetch(allProducts.find(p => p.isFeatured))
}

export function fetchFeaturedProducts(): Promise<Product[]> {
  return simulateFetch(allProducts.filter(p => p.isFeatured))
}

export function fetchProductBySlug(slug: string): Promise<Product | undefined> {
  return simulateFetch(allProducts.find(p => p.slug === slug))
}
