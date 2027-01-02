/**
 * Sesong – ett sted som bestemmer hva forsiden fremhever.
 *
 * Minio har to arbeidssesonger: verkstedet graverer om vinteren og bygger i tre
 * om sommeren. Sesongen styrer BARE rekkefølgen på forsiden og teksten i
 * gravering-seksjonen – aldri hva som finnes. Alle sider er tilgjengelige og indekserbare hele året,
 * ellers mister vi søkerangeringen i halve sesongen vi faktisk skal selge i.
 *
 * Helten på forsiden er bevisst holdt utenfor: bildene der er koblet til hver
 * sin modell i designverktøyet, og den koblingen skal stå hele året.
 *
 * Vil du bytte fokus tidlig (eller teste den andre sesongen), sett
 * `SESONG_OVERSTYRING` til 'vinter' eller 'sommer'. Null = følg kalenderen.
 */

import { naa } from '../utils/naa'
import { gjeldendeAnledning, KALENDER_TESTDATO, STANDARD } from './graveringKalender'

export type Sesong = 'vinter' | 'sommer'

/** Sett til 'vinter' eller 'sommer' for å overstyre kalenderen. */
export const SESONG_OVERSTYRING: Sesong | null = null

/** Oktober–mars er verkstedsesong (gravering), april–september er utesesong (tre). */
export function sesongFor(dato: Date): Sesong {
  const maned = dato.getMonth()
  return maned >= 9 || maned <= 2 ? 'vinter' : 'sommer'
}

export function gjeldendeSesong(dato: Date = naa()): Sesong {
  return SESONG_OVERSTYRING ?? sesongFor(dato)
}

/**
 * 15. oktober – 20. desember. Styrer «Julegave»-merket i menyen; etter 20.
 * desember rekker vi ikke å levere til jul, og da skal merket vekk.
 */
export function erJulegavesesong(dato: Date = naa()): boolean {
  const maned = dato.getMonth()
  const dag = dato.getDate()
  if (maned === 9) return dag >= 15
  if (maned === 10) return true
  if (maned === 11) return dag <= 20
  return false
}

/**
 * Grunning, maling og beis gjøres bare fra og med mai til og med september.
 * Fra oktober til april er valgene slått av på alle produkter.
 */
export function malingTilbys(dato: Date = naa()): boolean {
  const maned = dato.getMonth()
  return maned >= 4 && maned <= 8
}

interface SesongInnhold {
  /** Rekkefølgen på forsidens seksjoner. Alle vises – bare rekkefølgen endres. */
  forsideRekkefolge: Array<'veier' | 'gravering' | 'produkter' | 'designer' | 'kompass' | 'adapter' | 'guider' | 'spill' | 'levering'>
  /** Teksten på gravering-seksjonen når den står øverst vs. lenger ned. */
  gravering: {
    eyebrow: string
    tittel: string
    ingress: string
  }
}

/**
 * Gravering-teksten i julegavesesongen. November og desember er verkstedets
 * viktigste salgsperiode, så da overstyrer dette vintervarianten; resten av
 * vinteren står teksten i `sesongInnhold.vinter`.
 */
export const julegaveInnhold: SesongInnhold['gravering'] = {
  eyebrow: 'Gravering · julegaver',
  tittel: 'Julegaven med navnet på.',
  ingress:
    'Skjærefjøl i bøk, pregekjevle til pepperkakene eller drikkeflaske i stål – med navn, dato eller en hilsen. Du skriver teksten og ser gaven bli til med en gang. Vi graverer i verkstedet på Lillehammer og sender den hjem til deg.',
}

/**
 * Teksten gravering-seksjonen skal ha nå. Gavekalenderen
 * (src/data/graveringKalender.ts) styrer: er det en anledning – morsdag,
 * konfirmasjon, bryllup, jul … – står den. Ellers vinter- eller sommerteksten.
 */
export function graveringInnhold(dato: Date = KALENDER_TESTDATO ?? naa()): SesongInnhold['gravering'] {
  const a = gjeldendeAnledning(dato)
  if (a.id === 'jul') return julegaveInnhold
  if (a.id !== STANDARD.id) return a.forside ?? { eyebrow: a.eyebrow, tittel: a.tittel, ingress: a.ingress }
  return sesongInnhold[gjeldendeSesong(dato)].gravering
}

export const sesongInnhold: Record<Sesong, SesongInnhold> = {
  vinter: {
    // Slangeadapteren er nyheten nå, og står derfor foran gravering. Rekkefølgen
    // veksler også mellom hvite, lyse og mørke felt – se over forsiden hvis du bytter om.
    forsideRekkefolge: ['adapter', 'veier', 'gravering', 'designer', 'produkter', 'kompass', 'guider', 'spill', 'levering'],
    gravering: {
      eyebrow: 'Gravering',
      tittel: 'Tegn den ferdig før vi graverer.',
      ingress:
        'Skjærefjøl i bøk, pregekjevle til pepperkakene og drikkeflaske i stål. Velg produkt og motiv, skriv inn teksten, og se den bli til mens du skriver.',
    },
  },
  sommer: {
    forsideRekkefolge: ['veier', 'produkter', 'designer', 'kompass', 'gravering', 'adapter', 'guider', 'spill', 'levering'],
    gravering: {
      eyebrow: 'Gravering',
      tittel: 'Sett navnet på det du har bygget.',
      ingress:
        'Husnummer på boden, adresseskilt til postkassestativet, en gravert fjøl til kjøkkenet eller en pregekjevle til julebaksten. Samme verksted – bare med laser i stedet for sag.',
    },
  },
}

// --- Produktsesonger ------------------------------------------------------

/**
 * Når hvert produkt selger, måned for måned. Styrer bare REKKEFØLGEN og et
 * lite merke på produktkortene – aldri om produktet vises. Alt ligger ute hele
 * året, så sidene beholder plasseringen sin i søk.
 *
 * Måneder er 1–12 (januar = 1). Et produkt uten oppføring her har ingen
 * sesong og sorteres etter produkter i sesong, i vanlig rekkefølge.
 *
 * `prioritet`: hvis flere er i sesong samtidig, står lavest tall først.
 */
export interface ProduktSesong {
  maneder: number[]
  /** Teksten på merket, f.eks. «Vårsesong». */
  merke: string
  prioritet: number
}

export const produktSesonger: Record<string, ProduktSesong> = {
  // Etter jul: kalde netter, og katten eller hunden som er ute.
  kattehus: { maneder: [1, 2], merke: 'Vintersesong', prioritet: 1 },
  hundehus: { maneder: [1, 2], merke: 'Vintersesong', prioritet: 2 },
  // Våren: hagen og uteplassen gjøres klar.
  plantekasser: { maneder: [3, 4, 5, 6], merke: 'Vårsesong', prioritet: 1 },
  'pidestall-krakk': { maneder: [4, 5, 6], merke: 'Vårsesong', prioritet: 3 },
  robotklippergarasje: { maneder: [3, 4, 5], merke: 'Vårsesong', prioritet: 4 },
  levegger: { maneder: [4, 5, 6], merke: 'Vårsesong', prioritet: 5 },
  // Sommer og høst.
  soppelboder: { maneder: [5, 6, 7, 8], merke: 'Sommersesong', prioritet: 3 },
  vedskjul: { maneder: [8, 9, 10], merke: 'Høstsesong', prioritet: 1 },
  // Varmepumpehus lages mest mars–oktober. Høsten er høysesong for varmepumper,
  // og det er da varmepumpehuset trengs. Bestilling er åpen hele året;
  // leveringstid avtales med kunden.
  varmepumpehus: { maneder: [3, 4, 5, 6, 7, 8, 9, 10], merke: 'I sesong', prioritet: 2 },
}

/**
 * Sett en dato her for å se hvordan sorteringen blir en annen måned, f.eks.
 * `new Date('2027-03-15')`. Null = dagens dato.
 */
export const PRODUKTSESONG_TESTDATO: Date | null = null

function sesongdato(dato?: Date): Date {
  return dato ?? PRODUKTSESONG_TESTDATO ?? naa()
}

/** Sesongen produktet er i nå, eller null. */
export function produktISesong(slug: string, dato?: Date): ProduktSesong | null {
  const s = produktSesonger[slug]
  if (!s) return null
  return s.maneder.includes(sesongdato(dato).getMonth() + 1) ? s : null
}

/**
 * Sorterer produkter med dem som er i sesong først (etter prioritet). Resten
 * beholder rekkefølgen de hadde – sorteringen er stabil.
 */
export function sorterEtterSesong<T extends { slug: string }>(produkter: T[], dato?: Date): T[] {
  const rang = (p: T) => produktISesong(p.slug, dato)?.prioritet ?? Infinity
  return produkter
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rang(a.p) - rang(b.p) || a.i - b.i)
    .map(({ p }) => p)
}
