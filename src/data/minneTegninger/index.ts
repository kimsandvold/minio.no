/**
 * Strektegningene til minneskiltet (og kistelokket): katter, hunder og andre
 * kjæledyr. Kildene er midtlinjer – se strek.ts – og gjøres om til fylte
 * konturer første gang en tegning brukes.
 *
 * Se alle på ett ark: `node scripts/minnetegninger-ark.mjs ark.png [filter]`.
 */
import type { DyrId } from '../minne'
import { tegningTilBane, type Dyregruppe, type Tegning } from './strek.ts'
import { katter } from './katter.ts'
import { hunder } from './hunder.ts'
import { andre } from './andre.ts'

export type { Tegning, Dyregruppe }

export const minneTegninger: Tegning[] = [...katter, ...hunder, ...andre]

export function minneTegning(id: string | null | undefined): Tegning | undefined {
  return id ? minneTegninger.find((t) => t.id === id) : undefined
}

const baner = new Map<string, string>()

/** Den fylte banen, i 100 × `hoyde`-rutenettet. Regnes ut én gang per tegning. */
export function minneBane(t: Tegning): string {
  let d = baner.get(t.id)
  if (!d) {
    d = tegningTilBane(t)
    baner.set(t.id, d)
  }
  return d
}

/** Bredde delt på høyde. */
export const aspekt = (t: Tegning) => 100 / t.hoyde

/** Gruppene som vises for hvert dyr i konfiguratoren, i rekkefølge. */
const GRUPPER: Record<DyrId, Dyregruppe[]> = {
  katt: ['katt'],
  hund: ['hund'],
  kanin: ['kanin'],
  marsvin: ['marsvin'],
  fugl: ['fugl'],
  smadyr: ['smadyr'],
  hest: ['hest'],
  annet: ['annet', 'smadyr', 'fugl', 'kanin', 'marsvin', 'hest'],
}

/** Tegningene som passer dyret. Det nøytrale potetråkket står sist hos alle. */
export function tegningerFor(dyr: DyrId): Tegning[] {
  const grupper = GRUPPER[dyr]
  const egne = grupper.flatMap((g) => minneTegninger.filter((t) => t.dyr === g && t.id !== 'pote-hjerte'))
  const pote = minneTegning('pote-hjerte')
  return pote ? [...egne, pote] : egne
}

/**
 * Hjertet midt i skillelinja under navnet. Tegnet med samme motor, så det får
 * samme strek som tegningen over. 100 × 90-rutenett.
 */
export const SKILLEHJERTE = tegningTilBane({
  deler: [[9, 'M50 82 C30 66 8 52 8 30 C8 16 18 8 29 8 C39 8 46 14 50 22 C54 14 61 8 71 8 C82 8 92 16 92 30 C92 52 70 66 50 82 Z']],
})
