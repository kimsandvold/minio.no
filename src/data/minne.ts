/**
 * Minne for kjæledyr – kiste og minneskilt (/minneskilt-kjaeledyr).
 *
 * Kunden velger DYRET først, ikke størrelsen. Folk vet hva slags dyr de har
 * mistet, men ikke hvor mange centimeter et marsvin trenger – og midt i sorgen
 * skal de slippe å måle. Dyret bestemmer hvilke størrelser som vises, hvilken
 * som er forhåndsvalgt, og hvilke motiver som står først i graveringen.
 *
 * Produktene, prisene og flatene ligger i gravering.ts (`kiste`, `minneskilt`),
 * slik at forhåndsvisningen, produksjonsfila og bestillingen er de samme som
 * på /gravering.
 */

/**
 * Én bryter for lanseringen. Står den på false, er siden `noindex` og vises
 * ikke i søket på nettstedet. Ved lansering: sett true, legg ruta i
 * public/sitemap.xml og lenk den fra /produkter.
 */
export const MINNE_LANSERT = true

/**
 * Kista er bygget ferdig, men vi starter med minneskiltet alene. Står denne
 * på false, viser konfiguratoren bare skiltet. Slås den på, må teksten på
 * MinnePage også få kista tilbake (råd om å begrave i hagen, FAQ og frakt).
 */
export const KISTE_I_SALG = false

export type DyrId = 'katt' | 'hund' | 'kanin' | 'marsvin' | 'fugl' | 'smadyr' | 'hest' | 'annet'

/** Størrelses-id-ene til kista – samme som `varianter[].id` på produktet. */
export type KisteStorrelse = 's' | 'm' | 'l' | 'xl'

export interface Dyr {
  id: DyrId
  /** Det som står på knappen. */
  navn: string
  /** Hjelpetekst under navnet – hvilke dyr som hører hjemme her. */
  undertekst?: string
  /** Symbolet på knappen: id i designerSymbols, eller en strektegning (minneTegninger). */
  ikon: string
  /** Motivene som passer, i den rekkefølgen de vises. */
  motiver: string[]
  /** Kistestørrelsene som gir mening for dyret. */
  storrelser: KisteStorrelse[]
  /** Den vi foreslår – den vanligste for et voksent dyr. */
  anbefalt: KisteStorrelse
  /** Eksempelnavnet i forhåndsvisningen før kunden har skrevet noe. */
  eksempelnavn: string
  /** Vises under størrelsene når dyret kan være større enn det vi har. */
  storreNote?: string
}

const FELLES = ['minne-potehjerte', 'heart', 'minne-regnbue', 'star', 'feather']

export const dyreliste: Dyr[] = [
  {
    id: 'katt',
    navn: 'Katt',
    ikon: 'minne-katt',
    motiver: ['minne-katt', 'paw', ...FELLES],
    storrelser: ['m', 'l', 'xl'],
    anbefalt: 'l',
    eksempelnavn: 'Pusur',
    storreNote: 'Ekstra stor passer store raser som maine coon og norsk skogkatt.',
  },
  {
    id: 'hund',
    navn: 'Hund',
    ikon: 'minne-hund',
    motiver: ['minne-hund', 'paw', ...FELLES],
    storrelser: ['m', 'l', 'xl'],
    anbefalt: 'l',
    eksempelnavn: 'Bamse',
    storreNote:
      'Stor passer små hunder opptil rundt 10 kg, ekstra stor mellomstore. Er hunden større, lager vi kista på mål. Skriv mål og vekt i meldingen.',
  },
  {
    id: 'kanin',
    navn: 'Kanin',
    ikon: 'minne-kanin',
    motiver: ['minne-kanin', 'paw', ...FELLES],
    storrelser: ['m', 'l'],
    anbefalt: 'm',
    eksempelnavn: 'Snøball',
    storreNote: 'Velg stor til store raser som belgisk kjempe og fransk vedder.',
  },
  {
    id: 'marsvin',
    navn: 'Marsvin',
    ikon: 'minne-marsvin',
    motiver: ['minne-marsvin', 'paw', ...FELLES],
    storrelser: ['s', 'm'],
    anbefalt: 'm',
    eksempelnavn: 'Nøtti',
  },
  {
    id: 'fugl',
    navn: 'Fugl',
    undertekst: 'Undulat, kanari, papegøye',
    ikon: 'minne-undulat',
    motiver: ['minne-undulat', 'bird', ...FELLES],
    storrelser: ['s', 'm'],
    anbefalt: 's',
    eksempelnavn: 'Pippi',
    storreNote: 'Medium passer større fugler som kakadue og gråpapegøye.',
  },
  {
    id: 'smadyr',
    navn: 'Smådyr',
    undertekst: 'Hamster, mus, rotte, ilder',
    ikon: 'minne-hamster',
    motiver: ['minne-hamster', 'paw', ...FELLES],
    storrelser: ['s', 'm'],
    anbefalt: 's',
    eksempelnavn: 'Nugatti',
    storreNote: 'Medium passer ilder og større rotter.',
  },
  {
    // Bare minneskiltet – kistestørrelsene er ikke laget for hest.
    id: 'hest',
    navn: 'Hest',
    undertekst: 'Hest og ponni',
    ikon: 'hest-hode',
    motiver: [...FELLES],
    storrelser: ['xl'],
    anbefalt: 'xl',
    eksempelnavn: 'Stjerna',
  },
  {
    id: 'annet',
    navn: 'Annet dyr',
    undertekst: 'Skilpadde, øgle, fisk …',
    ikon: 'minne-potehjerte',
    motiver: [...FELLES, 'paw', 'butterfly', 'fish'],
    storrelser: ['s', 'm', 'l', 'xl'],
    anbefalt: 'm',
    eksempelnavn: 'Navnet',
  },
]

export function dyr(id: DyrId): Dyr {
  return dyreliste.find((d) => d.id === id) ?? dyreliste[0]
}

/** Hvem størrelsen passer for – vises på størrelseskortene. */
export const passerFor: Record<KisteStorrelse, string> = {
  s: 'Undulat, hamster, mus',
  m: 'Marsvin, kanin, liten katt',
  l: 'Katt, liten hund',
  xl: 'Mellomstor hund, stor katt',
}

/**
 * Forslag til den siste linja. Korte, så de får plass i en rolig skrift, og
 * uten noe religiøst eller sentimentalt ut over det folk selv skriver.
 */
export const hilsenforslag = [
  'Alltid i hjertet',
  'Takk for alle årene',
  'Vår beste venn',
  'Savnet og elsket',
  'Hvil i fred',
  'Til vi ses igjen',
]

/** Skriftene som passer et minne – rolige, ingen tusj eller plakatskrift. */
export const minneFonter = [
  { id: 'Cormorant Garamond', navn: 'Klassisk' },
  { id: 'Lora', navn: 'Rolig' },
  { id: 'Great Vibes', navn: 'Håndskrevet' },
  { id: 'Montserrat', navn: 'Moderne' },
]

/**
 * Leveringsløftet på siden. En kiste kan ikke vente to uker, så den går foran
 * i køen. Endre her hvis kapasiteten endrer seg – teksten brukes flere steder.
 */
export const MINNE_LEVERING = {
  kort: 'Sendes innen 1–2 virkedager',
  lang:
    'Kister går foran alt annet i verkstedet. Du får korrekturen samme dag, og kista sendes innen 1–2 virkedager etter at du har godkjent den. Bor du i nærheten av Lillehammer, kan du hente den.',
}
