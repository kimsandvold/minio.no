import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { ThemeProvider } from 'styled-components'
import theme from './styles/theme'
import GlobalStyles from './styles/GlobalStyles'
import { ModalProvider } from './context/ModalContext'
import { AuthProvider } from './context/AuthContext'
import { BasketProvider } from './context/BasketContext'

import { useHashNavigation } from './hooks/useHashNavigation'
import { useSEO } from './hooks/useSEO'
import { allProducts } from './data/products'
import SkipLink from './components/shared/SkipLink'
import Navbar from './components/layout/Navbar'
import HomeHero from './components/home/HomeHero'
import ArsskifteFelt from './components/shared/ArsskifteFelt'
import VeierSection from './components/home/VeierSection'
import ProdukterSection from './components/home/ProdukterSection'
import DesignerSection from './components/home/DesignerSection'
import KompassSection from './components/home/KompassSection'
import GuiderSection from './components/home/GuiderSection'
import AdapterSection from './components/home/AdapterSection'
import GraveringSection from './components/home/GraveringSection'
import SpillSection from './components/home/SpillSection'
import { gjeldendeSesong, sesongInnhold } from './data/sesong'
import { company } from './data/company'
import LeveringSection from './components/home/LeveringSection'
import Footer from './components/layout/Footer'
import ProductModal from './components/shared/ProductModal/ProductModal'
import NewsletterModal from './components/shared/NewsletterModal/NewsletterModal'
import NotFoundPage from './components/pages/NotFound/NotFoundPage'
import PageLoadingFallback from './components/shared/PageLoadingFallback'
import ContactBadge from './components/shared/ContactBadge'
import NyhetsbrevSporsmal from './components/shared/NyhetsbrevSporsmal'
import SamtykkeSporsmal from './components/shared/SamtykkeSporsmal'
import { LAZY_ROUTES } from './routes'
import { socialProfilUrls } from './data/socialLinks'

// Admin er bare for innlogget admin – holdes helt utenfor den offentlige bunten.
const AdminLayout = lazy(() => import('./components/pages/Admin/AdminLayout'))
const AdminDashboardPage = lazy(() => import('./components/pages/Admin/AdminDashboardPage'))
const AdminInnboksPage = lazy(() => import('./components/pages/Admin/AdminInnboksPage'))
const AdminKalenderPage = lazy(() => import('./components/pages/Admin/AdminKalenderPage'))
const AdminByggetidPage = lazy(() => import('./components/pages/Admin/AdminByggetidPage'))
const AdminPromoteringPage = lazy(() => import('./components/pages/Admin/AdminPromoteringPage'))
const AdminLagerPage = lazy(() => import('./components/pages/Admin/AdminLagerPage'))
const AdminSalgPage = lazy(() => import('./components/pages/Admin/AdminSalgPage'))
const AdminVurderingerPage = lazy(() => import('./components/pages/Admin/AdminVurderingerPage'))
const AdminPollsPage = lazy(() => import('./components/pages/Admin/AdminPollsPage'))
const AdminKontakterPage = lazy(() => import('./components/pages/Admin/AdminKontakterPage'))
const AdminInnloggingerPage = lazy(() => import('./components/pages/Admin/AdminInnloggingerPage'))
const AdminNyhetsbrevPage = lazy(() => import('./components/pages/Admin/AdminNyhetsbrevPage'))
const AdminNyhetsbrevEditor = lazy(() => import('./components/pages/Admin/AdminNyhetsbrevEditor'))

/**
 * Forsidens seksjoner. Sesongen bestemmer rekkefølgen, aldri hvilke som finnes
 * – se src/data/sesong.ts.
 */
const FORSIDESEKSJONER = {
  veier: VeierSection,
  gravering: GraveringSection,
  produkter: ProdukterSection,
  designer: DesignerSection,
  kompass: KompassSection,
  adapter: AdapterSection,
  guider: GuiderSection,
  spill: SpillSection,
  levering: LeveringSection,
} as const

/** Gammel adresse til minnesiden – beholder søkestrengen (gavekortkoden). */
/** /ferdige-design er flyttet til /produkter. Filteret (?modell=) følger med. */
function TilFerdigeDesign() {
  const { search } = useLocation()
  return <Navigate to={`/produkter${search}#ferdige-design`} replace />
}

function TilMinneskilt() {
  const { search } = useLocation()
  return <Navigate to={`/minneskilt-kjaeledyr${search}`} replace />
}

function HomePage() {
  const { forsideRekkefolge } = sesongInnhold[gjeldendeSesong()]

  useHashNavigation()
  useSEO({
    title: 'Minio – uteprosjekter i tre, designet i 3D med materialliste',
    description: 'Tegn carport, terrasse, pergola, drivhus og mer i 3D – gratis. Få materialliste, prisestimat og byggeplan som PDF. Pluss 3D-printede slangeadaptere og gravering.',
    ogImage: '/images/hero/carport-elbil-forside.webp',
    ogImageAlt: 'Skreddersydd carport i tre med elbil parkert under',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        '@id': 'https://minio.no/#business',
        name: 'Minio',
        url: 'https://minio.no/',
        logo: 'https://minio.no/images/branding/logo_dark.svg',
        image: 'https://minio.no/images/hero/carport-elbil-forside.webp',
        description:
          'Norsk nettsted for uteprosjekter i tre. Gratis 3D-designverktøy for carport, terrasse, pergola, utekjøkken, garasje, drivhus og mindre uteprodukter, med materialliste, prisestimat og digitale byggeplaner (PDF). Byggeguider for norsk klima, lasergravering, og mindre treprodukter som plantekasser og varmepumpehus laget på bestilling i Lillehammer.',
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Lillehammer',
          addressRegion: 'Innlandet',
          addressCountry: 'NO',
        },
        areaServed: {
          '@type': 'GeoCircle',
          geoMidpoint: {
            '@type': 'GeoCoordinates',
            latitude: 61.1153,
            longitude: 10.4663,
          },
          geoRadius: 200000,
        },
        sameAs: socialProfilUrls,
        // Hvem som står bak, og hva verkstedet faktisk kan. `knowsAbout` er den
        // direkte måten å erklære temaautoritet på, og en navngitt innehaver
        // knytter guidene til en person i stedet for bare et foretaksnavn.
        founder: {
          '@type': 'Person',
          name: company.founder,
          jobTitle: company.founderTitle,
          url: 'https://minio.no/handlaget-i-tre',
        },
        knowsAbout: company.knowsAbout,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': 'https://minio.no/#website',
        url: 'https://minio.no/',
        name: 'Minio',
        inLanguage: 'nb-NO',
        publisher: { '@id': 'https://minio.no/#business' },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        '@id': 'https://minio.no/#products',
        name: 'Hage- og utendørsprodukter fra Minio',
        itemListElement: allProducts
          .filter(p => p.showOnFrontPage)
          .map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `https://minio.no/produkter/${p.slug}`,
            name: p.title,
          })),
      },
    ],
  })

  return (
    <>
      <SkipLink />
      <Navbar />
      <main id="main-content">
        <HomeHero />
        <ArsskifteFelt />
        {forsideRekkefolge.map((navn) => {
          const Seksjon = FORSIDESEKSJONER[navn]
          return <Seksjon key={navn} />
        })}
      </main>
      <Footer />
      <ProductModal />
      <NewsletterModal />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider theme={theme}>
        <GlobalStyles />
        <AuthProvider>
          <BasketProvider>
            <ModalProvider>
              <Routes>
                <Route path="/" element={<HomePage />} />
                {LAZY_ROUTES.map(({ path, Page }) => (
                  <Route key={path} path={path} element={<Suspense fallback={<PageLoadingFallback />}><Page /></Suspense>} />
                ))}
                {/* Gamle adresser – behold lenker som folk allerede har */}
                <Route path="/terrasseplanlegger" element={<Navigate to="/planleggere/terrasse" replace />} />
                <Route path="/pergolaplanlegger" element={<Navigate to="/planleggere/pergola" replace />} />
                <Route path="/carportplanlegger" element={<Navigate to="/planleggere/carport" replace />} />
                {/* Gammel URL – beholdes som omdirigering så innkommende lenker og indekserte treff ikke dør. */}
                <Route path="/skilt-og-gravering" element={<Navigate to="/gravering" replace />} />
                <Route path="/diy-guider" element={<Navigate to="/byggeguider" replace />} />
                {/* Minnesiden lå her før den fikk egen adresse. Gavekortlenker har ?gavekort= – den må følge med. */}
                <Route path="/produkter/minne-kjaeledyr" element={<TilMinneskilt />} />
                <Route path="/ferdige-design" element={<TilFerdigeDesign />} />
                <Route path="/admin" element={<Suspense fallback={null}><AdminLayout /></Suspense>}>
                  <Route index element={<Suspense fallback={null}><AdminDashboardPage /></Suspense>} />
                  <Route path="innboks" element={<Suspense fallback={null}><AdminInnboksPage /></Suspense>} />
                  <Route path="kalender" element={<Suspense fallback={null}><AdminKalenderPage /></Suspense>} />
                  <Route path="byggetid" element={<Suspense fallback={null}><AdminByggetidPage /></Suspense>} />
                  <Route path="promotering" element={<Suspense fallback={null}><AdminPromoteringPage /></Suspense>} />
                  <Route path="salg" element={<Suspense fallback={null}><AdminSalgPage /></Suspense>} />
                  <Route path="lager" element={<Suspense fallback={null}><AdminLagerPage /></Suspense>} />
                  <Route path="vurderinger" element={<Suspense fallback={null}><AdminVurderingerPage /></Suspense>} />
                  {/* De gamle enkeltsidene er samlet i innboksen. Adressene lever videre – også i e-postvarslene. */}
                  <Route path="bestillinger" element={<Navigate to="/admin/innboks?type=bestilling" replace />} />
                  <Route path="graveringer" element={<Navigate to="/admin/innboks?type=gravering" replace />} />
                  <Route path="foresporsler" element={<Navigate to="/admin/innboks?type=foresporsel" replace />} />
                  <Route path="henvendelser" element={<Navigate to="/admin/innboks?type=henvendelse" replace />} />
                  <Route path="prosjektideer" element={<Navigate to="/admin/innboks?type=prosjektide" replace />} />
                  <Route path="gavekort" element={<Navigate to="/admin/innboks?type=gavekort" replace />} />
                  <Route path="kontakter" element={<Suspense fallback={null}><AdminKontakterPage /></Suspense>} />
                  <Route path="kontakter/innlogginger" element={<Suspense fallback={null}><AdminInnloggingerPage /></Suspense>} />
                  <Route path="kontakter/nyhetsbrev" element={<Suspense fallback={null}><AdminNyhetsbrevPage /></Suspense>} />
                  <Route path="kontakter/nyhetsbrev/:id" element={<Suspense fallback={null}><AdminNyhetsbrevEditor /></Suspense>} />
                  <Route path="avstemninger" element={<Suspense fallback={null}><AdminPollsPage /></Suspense>} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
              <ContactBadge />
              <NyhetsbrevSporsmal />
              <SamtykkeSporsmal />
            </ModalProvider>
          </BasketProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
