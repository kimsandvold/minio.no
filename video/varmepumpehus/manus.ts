/**
 * Tekstene på skjermen i varmepumpehus-filmen (talen ligger i tale.json).
 * Klart språk: overskriften skal kunne forstås uten lyd.
 *
 * PÅSTANDER må stå på produktsiden (VarmepumpehusPage.tsx). Ingen priser, datoer
 * eller tilbud i videoen – den skal kunne ligge ute i årevis. Huset er IKKE en
 * lyddemper, og bare vegghengte hus tilbys.
 */
export type Tekst = { tittel: string; under?: string }

export const TEKST: Record<'bred' | 'reel', Record<string, Tekst>> = {
  bred: {
    krok: { tittel: 'Snø og is på varmepumpa?' },
    uten: { tittel: 'Uten beskyttelse' },
    hva: { tittel: 'Dette er et varmepumpehus', under: 'Et lite hus i tre som festes på veggen rundt utedelen.' },
    virker: { tittel: 'Slik virker det' },
    pent: { tittel: 'Penere på veggen', under: 'Noe som passer til huset – i stedet for en hvit boks.' },
    ditt: { tittel: 'Du bestemmer hvordan det blir' },
    maal: { tittel: 'Velg størrelse' },
    vinkel: { tittel: 'Velg takvinkel' },
    taktype: { tittel: 'Velg tak' },
    farge: { tittel: 'Velg overflate' },
    onsker: { tittel: 'Egne ønsker' },
    hand: { tittel: 'Laget for hånd i Lillehammer' },
    bestill: { tittel: 'Slik får du ditt' },
    slutt: { tittel: 'Et hus som passer din varmepumpe' },
  },
  reel: {
    krok: { tittel: 'Snø og is på varmepumpa?' },
    med: { tittel: 'Et varmepumpehus tar støyten' },
    tak: { tittel: 'Taket tar imot snø og is' },
    spjeld: { tittel: 'Spjeldene slipper lufta gjennom' },
    ditt: { tittel: 'Du bestemmer hvordan det blir' },
    maal: { tittel: 'Velg størrelse' },
    vinkel: { tittel: 'Velg takvinkel' },
    farge: { tittel: 'Velg farge' },
    hand: { tittel: 'Laget for hånd i Lillehammer' },
    slutt: { tittel: 'Se ditt i 3D, og prisen med en gang' },
  },
}

export const VALG = [
  { id: 'maal', navn: 'Størrelse' },
  { id: 'vinkel', navn: 'Takvinkel' },
  { id: 'taktype', navn: 'Type tak' },
  { id: 'farge', navn: 'Overflate og farge' },
  { id: 'onsker', navn: 'Egne ønsker' },
]
export const TAKTYPER = [
  { id: 'faspanel', navn: 'Faspanel' },
  { id: 'takpapp', navn: 'Takpapp' },
  { id: 'overunder', navn: 'Over-/underligger' },
] as const
export const ONSKER = ['Kledning som matcher huset', 'Utsparing til rør og nedløp', 'Luke for service']
/** Ekte kundeomtale fra produktsiden (én hel setning, uten navn). */
export const OMTALE = { tekst: 'Det var akkurat som bestilt og veldig enkelt å montere på veggen.', hvem: 'Kunde fra Hamar' }
export const URL_LANG = 'minio.no/produkter/varmepumpehus'
export const URL_KORT = 'minio.no'
