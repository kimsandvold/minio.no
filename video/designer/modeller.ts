/**
 * Manus for designer-reels per modell. Rendres med
 *   node render.mjs http://localhost:5199/video/designer-modell.html <id> …
 *
 * FAKTA: kulepunktene er hentet fra `beskrivelse` i src/designer/templates/<id>.ts
 * – endres malen, skal manuset følge. Ingen priser eller datoer (eviggrønt).
 * `idebilde: true` setter «Idébilde»-merket på fotoet (større prosjekter Minio
 * ikke bygger selv – se minnet «minio-no-large-builds»).
 *
 * Kroken er et PROBLEM seeren kjenner seg igjen i, ikke en drøm eller et
 * produkt: i des. 2026 sveipet 88 % bort Shorts som åpnet med produkt, mens
 * «Snø og is på varmepumpa?» var den eneste som fikk rekkevidde.
 */

export interface ModellManus {
  /** Mal-id i designverktøyet → minio.no/designverktoy/<id> */
  id: string
  /** Ubestemt form med artikkel, brukes i «Drømmer du om ny …?» */
  ny: string
  /** Bestemt form: «Tegn carporten din …» */
  bestemt: string
  krok: { bilde: string; idebilde?: boolean; fokus?: [number, number]; tittel: string }
  modell3d: string
  /** Tre fakta fra malbeskrivelsen. */
  fakta: [string, string, string]
}

export const MODELLER: Record<string, ModellManus> = {
  carport: {
    id: 'carport',
    ny: 'ny *carport*',
    bestemt: 'carporten',
    krok: { bilde: '/images/planleggere/carport-foto.webp', idebilde: true, fokus: [0.4, 0.55], tittel: 'Snø på bilen\nhver *morgen*?' },
    modell3d: '/images/products/carport-3d.webp',
    fakta: ['Frittstående eller inntil huset', 'Flatt tak, pulttak eller saltak', 'Dimensjonert for snølasten der du bor'],
  },
  garasje: {
    id: 'garasje',
    ny: 'ny *garasje*',
    bestemt: 'garasjen',
    krok: { bilde: '/images/products/garasje-3d.webp', fokus: [0.5, 0.5], tittel: 'Hvor mye snø\ntåler *garasjen*?' },
    modell3d: '/images/products/garasje-3d.webp',
    fakta: ['Enkel eller dobbel garasje', 'Takstoler og beregnet portbjelke', 'Dimensjonert for snølasten der du bor'],
  },
  vedskjul: {
    id: 'vedskjul',
    ny: 'nytt *vedskjul*',
    bestemt: 'vedskjulet',
    krok: { bilde: '/images/products/fire_wood_shed_1.webp', fokus: [0.35, 0.55], tittel: 'Våt ved som\nikke vil *brenne*?' },
    modell3d: '/images/products/vedskjul-3d.webp',
    fakta: ['Luftet spaltekledning', 'Dører og skillevegger', 'Dimensjonert for snølast og full vedstabel'],
  },
  soppelboder: {
    id: 'soppelboder',
    ny: 'ny *søppelbod*',
    bestemt: 'søppelboden',
    krok: { bilde: '/images/products/garbage_house_1.webp', fokus: [0.45, 0.55], tittel: 'Dunkene midt i\n*innkjørselen*?' },
    modell3d: '/images/products/soppelbod-3d.webp',
    fakta: ['Åpen front for dunkene', 'Luftet kledning', 'Tak dimensjonert for snølasten der du bor'],
  },
  terrasse: {
    id: 'terrasse',
    ny: 'ny *terrasse*',
    bestemt: 'terrassen',
    krok: { bilde: '/images/planleggere/terrasse-inspirasjon.webp', idebilde: true, fokus: [0.45, 0.55], tittel: 'Hva trenger du\nav *materialer*\ntil terrassen?' },
    modell3d: '/images/products/terrasse-3d.webp',
    fakta: ['Rektangel, hjørne eller U-form', 'Bjelkelag og fundamenter etter Eurokode', 'Rekkverk og trapp etter TEK17'],
  },
  pergola: {
    id: 'pergola',
    ny: 'ny *pergola*',
    bestemt: 'pergolaen',
    krok: { bilde: '/images/planleggere/pergola-inspirasjon.webp', idebilde: true, fokus: [0.5, 0.5], tittel: 'Vil du sitte ute\n*lenger* om kvelden?' },
    modell3d: '/images/products/pergola-3d.webp',
    fakta: ['Frittstående eller mot husveggen', 'Lekter, lameller eller tett tak', 'Dimensjonert for snø og vind'],
  },
  utekjokken: {
    id: 'utekjokken',
    ny: 'nytt *utekjøkken*',
    bestemt: 'utekjøkkenet',
    krok: { bilde: '/images/planleggere/utekjokken-foto.webp', idebilde: true, fokus: [0.55, 0.55], tittel: 'Løper du inn og\nut ved *grillen*?' },
    modell3d: '/images/products/utekjokken-3d.webp',
    fakta: ['Rett eller L-form', 'Benkeplate, vask, skap og hyller', 'Taket dimensjoneres for snø'],
  },
  drivhus: {
    id: 'drivhus',
    ny: 'nytt *drivhus*',
    bestemt: 'drivhuset',
    krok: { bilde: '/images/products/drivhus-3d.webp', fokus: [0.5, 0.5], tittel: 'Gamle vinduer\ni *garasjen*?' },
    modell3d: '/images/products/drivhus-3d.webp',
    fakta: ['Tegnes rundt dine brukte vinduer', 'Glasstak og lufting gavl til gavl', 'Enkelt å bygge selv'],
  },
}

// --- Tidslinje (sekunder) – lyddesign.mjs --tidslinje modell speiler disse ---
export const KROK = 3.6
export const TEGN = KROK // 3.6 → 9.2
export const FAKTA = TEGN + 5.6 // 9.2 → 14.0
export const PLAN = FAKTA + 4.8 // 14.0 → 18.4
export const CTA = PLAN + 4.4 // 18.4
export const DURATION = CTA + 6.0 // 24.4
