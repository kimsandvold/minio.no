import { allProducts } from './products'
import { guideTopics, guideProjects, guideHref, projectHref } from './byggeguider'
import { MINNE_LANSERT } from './minne'
import { DELER_LANSERT, SLANGEADAPTER_STI } from '../deler/slangeadapter'

export type SearchGroup = 'Produkter' | 'Design selv' | 'Byggeguider' | 'Planleggere' | 'Sider'

export interface SearchItem {
  /** Stable id for keys and selection. */
  id: string
  group: SearchGroup
  title: string
  /** Short human-readable description shown under the title. */
  description: string
  href: string
  /** Optional image (used for products). */
  image?: string
  /** FontAwesome icon name (used when there is no image). */
  icon: string
  /** Extra search terms / synonyms so matches work beyond title + description. */
  keywords: string[]
}

/**
 * Modellene i designverktøyet (/designverktoy/:id).
 *
 * MERK: skrevet inn for hånd, ikke lest fra src/designer/registry.ts – malene
 * drar med seg three.js, og søket lastes på hver side. Legger du til en modell
 * i registeret, legg den inn her også (id = malens `id`).
 */
const designerModeller: Array<{ id: string; navn: string; tekst: string; ord: string[] }> = [
  { id: 'plantekasse', navn: 'Plantekasse', tekst: 'Tegn plantekassen i 3D med egne mål.', ord: ['plantekasse', 'blomsterkasse', 'høybed', 'pallekarm', 'espalier'] },
  { id: 'varmepumpehus', navn: 'Varmepumpehus', tekst: 'Tegn varmepumpekassen i 3D – størrelse, tak og spjeld.', ord: ['varmepumpe', 'varmepumpekasse', 'luft til luft', 'utedel'] },
  { id: 'carport', navn: 'Carport', tekst: 'Tegn carporten i 3D, dimensjonert for snølast.', ord: ['carport', 'bil', 'parkering', 'snølast', 'tak'] },
  { id: 'terrasse', navn: 'Terrasse', tekst: 'Tegn terrassen i 3D med bjelkelag, rekkverk og trapp.', ord: ['terrasse', 'platting', 'bjelkelag', 'rekkverk', 'trapp', 'veranda'] },
  { id: 'pergola', navn: 'Pergola', tekst: 'Tegn pergolaen i 3D – lekter, lameller eller tett tak.', ord: ['pergola', 'overbygg', 'solskjerming', 'lameller'] },
  { id: 'utekjokken', navn: 'Utekjøkken', tekst: 'Tegn utekjøkkenet i 3D – benk, vask, skap og tak.', ord: ['utekjøkken', 'grill', 'benk', 'kjøkken ute', 'grillstasjon'] },
  { id: 'soppelboder', navn: 'Søppelbod', tekst: 'Tegn søppelboden i 3D med plass til dunkene.', ord: ['søppelbod', 'søppelskur', 'dunker', 'avfall'] },
  { id: 'vedskjul', navn: 'Vedskjul', tekst: 'Tegn vedskjulet i 3D med luftet kledning.', ord: ['vedskjul', 'ved', 'vedbod', 'vedlager'] },
  { id: 'postkassestativer', navn: 'Postkassestativ', tekst: 'Tegn postkassestativet med tak i 3D.', ord: ['postkasse', 'postkassestativ', 'pakkehylle'] },
  { id: 'utedo', navn: 'Utedo', tekst: 'Tegn utedoen i 3D – benk, sete og lufting.', ord: ['utedo', 'do', 'toalett', 'hytte'] },
  { id: 'garasje', navn: 'Garasje', tekst: 'Tegn garasjen i 3D – enkel eller dobbel.', ord: ['garasje', 'bil', 'port', 'bod'] },
  { id: 'drivhus', navn: 'Drivhus', tekst: 'Tegn drivhuset rundt vinduene du har.', ord: ['drivhus', 'veksthus', 'gamle vinduer', 'brukte vinduer'] },
]

/** Static pages and planners worth surfacing in search. */
const staticItems: SearchItem[] = [
  {
    id: 'page-designverktoy',
    group: 'Design selv',
    title: 'Designverktøy',
    description: 'Tegn uteprosjektet i 3D med dine mål, og få byggeplan og materialliste.',
    href: '/designverktoy',
    icon: 'faCube',
    keywords: ['designer', 'design selv', '3d', 'tegn selv', 'byggeplan', 'materialliste', 'kappliste', 'tegning'],
  },
  ...designerModeller.map<SearchItem>((m) => ({
    id: `designer-${m.id}`,
    group: 'Design selv',
    title: `${m.navn} i 3D`,
    description: m.tekst,
    href: `/designverktoy/${m.id}`,
    icon: 'faCube',
    keywords: [...m.ord, 'designer', 'design selv', '3d', 'byggeplan', 'materialliste', 'tegning'],
  })),
  ...(DELER_LANSERT
    ? [{
        id: 'page-slangeadapter',
        group: 'Design selv' as const,
        title: 'Slangeadapter til støvavsug',
        description: 'Koble støvsugeren til sagen eller fresen, etter dine mål.',
        href: SLANGEADAPTER_STI,
        icon: 'faCube',
        keywords: [
          'slangeadapter', 'adapter', 'overgang', 'støvsuger', 'støvavsug', 'sponavsug', 'avsug', 'slange', 'bend', 'fordeler', 'blindlokk', 'skjøtestykke', 'skjøt', 'flens',
          'bordsag', 'gjærsag', 'kappsag', 'båndsag', 'overfres', '3d-print', 'bosch', 'makita', 'festool', 'dewalt', 'milwaukee', 'metabo', 'nilfisk', 'kärcher',
        ],
      }]
    : []),
  {
    id: 'page-ferdige-design',
    group: 'Design selv',
    title: 'Ferdige byggeplaner',
    description: 'Tegninger og materialliste som PDF – klare til å bygge etter.',
    href: '/produkter#ferdige-design',
    icon: 'faFilePdf',
    keywords: ['byggeplan', 'byggeplaner', 'ferdige design', 'tegning', 'pdf', 'materialliste', 'bygg selv'],
  },
  {
    id: 'page-utekjokken',
    group: 'Planleggere',
    title: 'Utekjøkkenplanlegger',
    description: 'Planlegg utekjøkkenet med tak, benk og vask.',
    href: '/planleggere/utekjokken',
    icon: 'faRulerCombined',
    keywords: ['utekjøkken', 'planlegger', 'grill', 'benk', 'vask', 'tak'],
  },
  {
    id: 'page-planleggere',
    group: 'Planleggere',
    title: 'Terrasseplanlegger',
    description: 'Tegn terrassen i 3D og få materialliste og prisoverslag.',
    href: '/planleggere/terrasse',
    icon: 'faRulerCombined',
    keywords: ['terrasse', 'planlegger', '3d', 'materialliste', 'pris', 'gulv', 'platting'],
  },
  {
    id: 'page-pergola',
    group: 'Planleggere',
    title: 'Pergolaplanlegger',
    description: 'Design pergolaen i 3D med mål, materialliste og pris.',
    href: '/planleggere/pergola',
    icon: 'faRulerCombined',
    keywords: ['pergola', 'planlegger', '3d', 'solskjerming', 'tak', 'hage'],
  },
  {
    id: 'page-carport',
    group: 'Planleggere',
    title: 'Carportplanlegger',
    description: 'Planlegg carporten i 3D med snølast, materialliste og pris.',
    href: '/planleggere/carport',
    icon: 'faRulerCombined',
    keywords: ['carport', 'planlegger', '3d', 'bil', 'snølast', 'tak', 'parkering'],
  },
  {
    id: 'page-planleggere-hub',
    group: 'Planleggere',
    title: 'Alle planleggere',
    description: 'Oversikt over alle 3D-planleggerne våre.',
    href: '/planleggere',
    icon: 'faRulerCombined',
    keywords: ['planleggere', 'verktøy', '3d', 'oversikt'],
  },
  {
    id: 'page-byggeguider',
    group: 'Sider',
    title: 'Byggeguider',
    description: 'Steg-for-steg-guider fra idé til ferdig prosjekt.',
    href: '/byggeguider',
    icon: 'faTools',
    keywords: ['byggeguider', 'guide', 'diy', 'gjør det selv', 'tips'],
  },
  {
    id: 'page-produkter',
    group: 'Sider',
    title: 'Produkter',
    description: 'Se alle hage- og utendørsprodukter i tre.',
    href: '/produkter',
    icon: 'faBriefcase',
    keywords: ['produkter', 'butikk', 'utvalg', 'sortiment'],
  },
  {
    id: 'page-slik-jobber-vi',
    group: 'Sider',
    title: 'Slik jobber vi',
    description: 'Fra idé til ferdig produkt – slik er prosessen vår.',
    href: '/slik-jobber-vi',
    icon: 'faGears',
    keywords: ['prosess', 'slik jobber vi', 'bestilling', 'fremgangsmåte'],
  },
  {
    id: 'page-gravering',
    group: 'Sider',
    title: 'Gravering',
    description: 'Personlige gaver gravert i bøk og stål: skjærefjøl, pregekjevle og drikkeflaske.',
    href: '/gravering',
    icon: 'faPencilRuler',
    keywords: [
      'gravering',
      'julegave',
      'personlig gave',
      'skjærefjøl',
      'fjøl',
      'kjevle',
      'pepperkaker',
      'drikkeflaske',
      'flaske',
      'navn',
      'monogram',
      'konfirmasjon',
      'bedriftsgave',
      'skilt',
      'navneskilt',
    ],
  },
  {
    id: 'page-tjenester',
    group: 'Sider',
    title: 'Tjenester',
    description: 'Byggehjelp, 3D-design, prosjekthjelp og gravering.',
    href: '/tjenester',
    icon: 'faHammer',
    keywords: ['tjenester', 'hjelp', 'snekker', 'tilbud', 'rådgivning'],
  },
  {
    id: 'page-prosjekthjelp',
    group: 'Sider',
    title: 'Prosjekthjelp',
    description: 'Få et prisanslag på uteprosjektet ditt på tre trykk.',
    href: '/prosjekthjelp',
    icon: 'faLightbulb',
    keywords: ['prosjekthjelp', 'pris', 'prisanslag', 'hva koster', 'idé', 'tilbud'],
  },
  {
    id: 'page-byggehjelp',
    group: 'Sider',
    title: 'Byggehjelp og rådgivning',
    description: 'Leie en byggekyndig på timen – råd før og under byggingen.',
    href: '/byggehjelp',
    icon: 'faTools',
    keywords: ['byggehjelp', 'rådgivning', 'snekker', 'hjelp', 'befaring', 'time'],
  },
  {
    id: 'page-3d-design',
    group: 'Sider',
    title: '3D-design',
    description: 'Se prosjektet i 3D før du bygger – vi tegner det for deg.',
    href: '/3d-design',
    icon: 'faCube',
    keywords: ['3d', 'design', 'tegning', 'visualisering', 'tegne'],
  },
  {
    id: 'page-handlaget',
    group: 'Sider',
    title: 'Håndlaget i tre',
    description: 'Uteprodukter laget etter mål – om håndverket og materialene.',
    href: '/handlaget-i-tre',
    icon: 'faTree',
    keywords: ['håndlaget', 'håndverk', 'tre', 'etter mål', 'materialer'],
  },
  {
    id: 'page-underholdning',
    group: 'Sider',
    title: 'Håndverkerspill',
    description: 'Gratis verktøyspill i nettleseren.',
    href: '/underholdning',
    icon: 'faTrophy',
    keywords: ['spill', 'underholdning', 'moro', 'barn', 'gratis', 'leke'],
  },
  {
    id: 'page-salgsbetingelser',
    group: 'Sider',
    title: 'Salgsbetingelser',
    description: 'Bestilling, betaling, levering, angrerett og reklamasjon.',
    href: '/salgsbetingelser',
    icon: 'faFileInvoice',
    keywords: ['salgsbetingelser', 'vilkår', 'angrerett', 'reklamasjon', 'levering', 'betaling', 'faktura', 'retur'],
  },
  {
    id: 'page-personvern',
    group: 'Sider',
    title: 'Personvern',
    description: 'Hvordan vi behandler personopplysninger og informasjonskapsler.',
    href: '/personvern',
    icon: 'faLock',
    keywords: ['personvern', 'cookies', 'informasjonskapsler', 'gdpr', 'personopplysninger'],
  },
  // Minneskilt – med først når siden er lansert (`MINNE_LANSERT`).
  ...(MINNE_LANSERT
    ? [
        {
          id: 'page-minne',
          group: 'Produkter' as const,
          title: 'Minneskilt til kjæledyr',
          description: 'Minneskilt i tre på fot, med tegning av dyret, navn og datoer.',
          href: '/minneskilt-kjaeledyr',
          image: undefined,
          icon: 'faHeart',
          keywords: [
            'kjæledyr', 'minne', 'minneskilt', 'minneplate', 'minnegave',
            'minnesmerke', 'katt', 'hund', 'kanin', 'marsvin', 'hamster', 'undulat', 'fugl',
            'død', 'avliving', 'regnbuebroen', 'urne',
          ],
        },
      ]
    : []),
  {
    id: 'page-kontakt',
    group: 'Sider',
    title: 'Kontakt',
    description: 'Ta kontakt for et uforpliktende tilbud.',
    href: '/kontakt',
    icon: 'faEnvelope',
    keywords: ['kontakt', 'tilbud', 'e-post', 'telefon', 'henvendelse'],
  },
]

/** Strip HTML tags so product detail text can feed keyword matching. */
const stripHtml = (html: string): string => html.replace(/<[^>]+>/g, ' ')

/**
 * Everything searchable on the site, assembled once from the same static data
 * the pages render from. Products, build guides, projects, planners and key pages.
 */
export const searchIndex: SearchItem[] = [
  ...allProducts.map<SearchItem>((p) => ({
    id: `product-${p.slug}`,
    group: 'Produkter',
    title: p.title,
    description: p.shortDescription,
    href: `/produkter/${p.slug}`,
    image: p.images[0]?.src,
    icon: 'faBriefcase',
    keywords: [p.slug, p.price, stripHtml(p.detailsHtml)],
  })),
  ...guideTopics.map<SearchItem>((t) => ({
    id: `guide-${t.slug}`,
    group: 'Byggeguider',
    title: t.title,
    description: t.teaser,
    href: guideHref(t),
    icon: 'faTools',
    keywords: t.keywords,
  })),
  ...guideProjects.map<SearchItem>((proj) => ({
    id: `project-${proj.slug}`,
    group: 'Byggeguider',
    title: proj.title,
    description: proj.teaser,
    href: projectHref(proj),
    image: proj.image ?? undefined,
    icon: 'faHammer',
    keywords: ['prosjekt', proj.difficulty, proj.slug],
  })),
  ...staticItems,
]

/** Order groups appear in the results list. */
export const groupOrder: SearchGroup[] = ['Produkter', 'Design selv', 'Byggeguider', 'Planleggere', 'Sider']

/**
 * Gjør tekst sammenlignbar: små bokstaver, æ/ø/å brettet til ae/o/a og
 * aksenter fjernet. Da finner «søppelboder» sluggen «soppelboder», og den
 * som skriver «soppelbod» på et engelsk tastatur får treff likevel.
 */
function normaliser(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Varianter av et søkeord uten norske bøyningsendelser, lengste først:
 * «plantekassene» → «plantekasse», «hundehusene» → «hundehus». Bare for ord
 * på minst fem tegn, så korte ord som «bod» ikke krymper til ingenting.
 */
function stammer(term: string): string[] {
  if (term.length < 5) return [term]
  const ut = [term]
  for (const endelse of ['ene', 'ane', 'en', 'er', 'et', 'ar', 'e', 'a', 'r']) {
    if (term.endsWith(endelse) && term.length - endelse.length >= 4) ut.push(term.slice(0, -endelse.length))
  }
  return ut
}

/** Normaliserte felter per element – regnes ut én gang, ikke per tastetrykk. */
const felter = new Map<SearchItem, { title: string; description: string; keywords: string }>()
function normaliserteFelter(item: SearchItem) {
  let f = felter.get(item)
  if (!f) {
    f = {
      title: normaliser(item.title),
      description: normaliser(item.description),
      keywords: normaliser(item.keywords.join(' ')),
    }
    felter.set(item, f)
  }
  return f
}

/** Poeng for ett søkeord mot ett element, eller 0. */
function termPoeng(f: { title: string; description: string; keywords: string }, term: string): number {
  if (f.title.startsWith(term)) return 100
  if (f.title.includes(term)) return 50
  if (f.description.includes(term)) return 15
  if (f.keywords.includes(term)) return 8
  return 0
}

/**
 * Score an item against a query. Returns 0 for no match, higher is more relevant.
 * Every whitespace-separated term must match somewhere; title hits weigh most.
 * Et ord som bare treffer uten bøyningsendelsen teller litt mindre.
 */
function scoreItem(item: SearchItem, terms: string[]): number {
  const f = normaliserteFelter(item)

  let score = 0
  for (const term of terms) {
    let best = 0
    stammer(term).forEach((variant, i) => {
      const p = termPoeng(f, variant) * (i === 0 ? 1 : 0.8)
      if (p > best) best = p
    })
    if (!best) return 0 // a term that matches nothing disqualifies the item
    score += best
  }
  return score
}

/** Search the whole site. Empty query returns []. Results are sorted by relevance. */
export function searchAll(query: string, limit = 12): SearchItem[] {
  const terms = normaliser(query.trim()).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []

  return searchIndex
    .map((item) => ({ item, score: scoreItem(item, terms) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.item)
}
