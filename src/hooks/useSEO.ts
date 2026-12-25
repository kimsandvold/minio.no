import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { company } from '../data/company'
import { socialProfilUrls } from '../data/socialLinks'

const SITE_URL = 'https://minio.no'
// Raster-bilde – sosiale plattformer (Facebook/X) viser ikke SVG som og:image.
const DEFAULT_OG_IMAGE = '/images/hero/forside_8.webp'

type JsonLdValue = Record<string, unknown>

interface SEOOptions {
  title: string
  description: string
  ogImage?: string
  ogImageAlt?: string
  noindex?: boolean
  keywords?: string
  jsonLd?: JsonLdValue | JsonLdValue[]
}

const JSONLD_ID = 'seo-jsonld'

/**
 * Hvem som står bak nettstedet – sendes med på ALLE indekserbare sider, så
 * `publisher`/`isPartOf`-referansene (`#business`, `#website`) som sidene
 * bruker alltid peker på en node i samme dokument. Forsiden har en fyldigere
 * LocalBusiness med samme @id; da droppes denne korte varianten der.
 */
const NETTSTED_JSONLD: JsonLdValue[] = [
  {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${SITE_URL}/#business`,
    name: company.brand,
    legalName: company.legalName,
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/images/branding/logo_dark.svg`,
    description:
      'Norsk nettsted for uteprosjekter i tre: gratis 3D-designverktøy med materialliste og prisestimat, digitale byggeplaner (PDF), byggeguider og lasergravering. Mindre treprodukter lages på bestilling i Lillehammer.',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Lillehammer',
      postalCode: company.postal.split(' ')[0],
      addressRegion: 'Innlandet',
      addressCountry: 'NO',
    },
    sameAs: socialProfilUrls,
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: company.brand,
    inLanguage: 'nb-NO',
    publisher: { '@id': `${SITE_URL}/#business` },
  },
]

/** Sidens egen JSON-LD + nettstedsnodene den ikke allerede har selv. */
function medNettsted(value: JsonLdValue | JsonLdValue[] | undefined): JsonLdValue[] {
  const egne = value ? (Array.isArray(value) ? value : [value]) : []
  const ider = new Set(egne.map((item) => item['@id']).filter(Boolean))
  return [...NETTSTED_JSONLD.filter((node) => !ider.has(node['@id'])), ...egne]
}

function setJsonLd(value: JsonLdValue | JsonLdValue[] | undefined) {
  document.querySelectorAll(`script[data-managed="${JSONLD_ID}"]`).forEach((el) => el.remove())
  if (!value) return
  const items = Array.isArray(value) ? value : [value]
  items.forEach((item) => {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.dataset.managed = JSONLD_ID
    script.text = JSON.stringify(item)
    document.head.appendChild(script)
  })
}

function setMeta(name: string, content: string, attribute = 'name') {
  let el = document.querySelector(`meta[${attribute}="${name}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attribute, name)
    document.head.appendChild(el)
  }
  el.content = content
}

function setLink(rel: string, href: string) {
  let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

export function useSEO({ title, description, ogImage, ogImageAlt, noindex, keywords, jsonLd }: SEOOptions): void {
  const { pathname, search } = useLocation()
  const fullUrl = `${SITE_URL}${pathname}${search}`
  // Kanonisk URL skal ikke inneholde spørrestreng (?utm=…) – unngår duplikat-kanoniske.
  // Apache sender /kontakt → /kontakt/ (prerendret mappe); kanonisk skal likevel
  // være uten avsluttende skråstrek, som i sitemap og prerendret HTML.
  const canonicalUrl = `${SITE_URL}${pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname}`
  const imageUrl = `${SITE_URL}${ogImage || DEFAULT_OG_IMAGE}`
  const jsonLdKey = jsonLd ? JSON.stringify(jsonLd) : ''
  const stableJsonLd = useMemo(() => jsonLd, [jsonLdKey])

  // Bare når siden byttes – ikke når et filter i adressen eller sene data endrer
  // metadataene, for da mister den besøkende plassen sin.
  useEffect(() => {
    // 'instant': en animert rulling ville fortsatt etterpå og opphevet hopp til #anker.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])

  useEffect(() => {
    document.title = title

    setMeta('description', description)
    if (keywords) setMeta('keywords', keywords)
    setMeta('og:title', title, 'property')
    setMeta('og:description', description, 'property')
    setMeta('og:url', canonicalUrl, 'property')
    setMeta('og:image', imageUrl, 'property')
    setMeta('twitter:title', title, 'name')
    setMeta('twitter:description', description, 'name')
    setMeta('twitter:image', imageUrl, 'name')
    if (ogImageAlt) {
      setMeta('og:image:alt', ogImageAlt, 'property')
      setMeta('twitter:image:alt', ogImageAlt, 'name')
    }
    setLink('canonical', canonicalUrl)

    if (noindex) {
      setMeta('robots', 'noindex, nofollow')
    } else {
      const robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null
      if (robotsMeta) robotsMeta.remove()
    }

    // Sider som ikke skal indekseres (admin, konto, 404) trenger ingen strukturerte data.
    setJsonLd(noindex ? stableJsonLd : medNettsted(stableJsonLd))

    return () => {
      setJsonLd(undefined)
    }
  }, [title, description, canonicalUrl, imageUrl, ogImageAlt, noindex, keywords, stableJsonLd])

  // GA4 SPA page view. Egen effekt, så sene JSON-LD-data ikke teller som en ny visning.
  useEffect(() => {
    if (window.gtag) {
      window.gtag('event', 'page_view', {
        page_title: title,
        page_location: fullUrl,
        page_path: pathname,
      })
    }
  }, [title, fullUrl, pathname])
}
