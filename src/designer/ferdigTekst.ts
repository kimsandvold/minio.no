import type { Bom, DesignConfig, ProductTemplate } from './types'
import { konfigTekst } from './konfigTekst'

/**
 * Tekstforslag til et ferdigdesign i butikken (navn, kort beskrivelse og
 * beskrivelse), laget av designet selv: modell, mål, taktype, treslag og
 * sammendraget fra materiallisten. Bare forslag – admin redigerer fritt.
 */
export interface FerdigTekstForslag {
  navn: string
  kortBeskrivelse: string
  beskrivelse: string
}

const smaa = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** «600 cm» → 6, «120 cm» → 1,2 (meter, norsk komma). */
const meter = (cm: number) => (cm / 100).toLocaleString('nb-NO', { maximumFractionDigits: 1 })

export function lagFerdigTekst(template: ProductTemplate, cfg: DesignConfig, overrides: Record<string, { treslag: string; farge: string }>, bom: Bom): FerdigTekstForslag {
  // konfigTekst gir «Etikett: verdi»-linjer – slå dem opp på etikett.
  const felt = new Map<string, string>()
  for (const linje of konfigTekst(template, cfg, overrides).split('\n')) {
    const i = linje.indexOf(':')
    if (i > 0) felt.set(linje.slice(0, i).trim().toLowerCase(), linje.slice(i + 1).trim())
  }
  /** Eksakt etikett først, så «starter med» (f.eks. «treslag» → «Treslag»). */
  const finn = (...navn: string[]) => {
    for (const n of navn) if (felt.has(n)) return felt.get(n)
    for (const n of navn) for (const [k, v] of felt) if (k.startsWith(n) && !k.startsWith('takvinkel') && !k.startsWith('takutstikk')) return v
    return undefined
  }

  const b = Number(cfg.bredde)
  const d = Number(cfg.dybde ?? cfg.lengde ?? (cfg.shape === 'square' ? cfg.bredde : NaN))
  const maalM = Number.isFinite(b) && Number.isFinite(d) ? `${meter(b)} × ${meter(d)} m` : bom.maal ?? ''
  const taktype = finn('taktype')
  const form = finn('form')
  const treslag = finn('treslag')
  const farge = finn('farge')
  const taktekke = finn('taktekke') ?? felt.get('tak')

  // Navn: modell + det mest særpregede valget + mål («Carport med saltak – 6 × 6 m»).
  const takOrd = taktype ? (/tak$/i.test(taktype) ? smaa(taktype) : `${smaa(taktype)}-tak`) : undefined
  const saerpreg = takOrd ? `med ${takOrd}` : form && !/rektangel|kvadrat/i.test(form) ? `– ${smaa(form)}` : ''
  const navn = [template.navn, saerpreg].filter(Boolean).join(' ') + (maalM ? ` – ${maalM}` : '')

  // Kort: de tre første leddene i materiallistens sammendrag.
  const kortBeskrivelse = (bom.sammendrag ?? '').split(' · ').slice(0, 3).join(' · ')

  const valg = [
    takOrd && taktekke && taktekke !== taktype ? `${takOrd} med ${smaa(taktekke)}` : takOrd,
    treslag && smaa(treslag),
    farge && !/ubehandlet/i.test(farge) ? `${smaa(farge)} farge` : undefined,
  ].filter(Boolean)
  const areal = typeof bom.arealM2 === 'number' && bom.arealM2 > 0 ? ` (${bom.arealM2.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} m²)` : ''
  // Resten av sammendraget (dimensjoner på bærende deler o.l.) som én setning.
  // Hopper over ledd som alt er nevnt (treslag o.l.) og korte ord uten innhold («Standard»).
  const nevnt = valg.join(' ').toLowerCase()
  const detaljer = (bom.sammendrag ?? '')
    .split(' · ')
    .slice(3)
    .filter((ledd) => ledd.length > 10 && !nevnt.includes(ledd.toLowerCase()) && !nevnt.includes(ledd.split(' ')[0].toLowerCase()))
    .join(', ')
  const avsnitt1 = `${template.navn} på ${bom.maal ?? maalM}${areal}${valg.length ? `, ${valg.join(', ')}` : ''}.${detaljer ? ` ${detaljer.charAt(0).toUpperCase()}${detaljer.slice(1)}.` : ''}`
  // Eurokode nevnes bare når modellen faktisk har en statisk beregning.
  const harStatikk = typeof (template as unknown as { beregningsgrunnlag?: unknown }).beregningsgrunnlag === 'function'
  const kr = typeof bom.estimatKr === 'number' ? `${(Math.round(bom.estimatKr / 100) * 100).toLocaleString('nb-NO')} kr` : ''
  const avsnitt2 = [
    'Byggeplanen er laget for nøyaktig dette designet: målsatte tegninger, kappliste med lengder og vinkler, materialliste og montering trinn for trinn.',
    harStatikk ? 'Bærende deler er kontrollert etter Eurokode 5 (NS-EN 1995).' : '',
    kr ? `Materialene koster ca. ${kr}.` : '',
  ].filter(Boolean).join(' ')
  const avsnitt3 = 'Vil du ha det litt annerledes? Åpne designet i designverktøyet og tilpass mål, tak og materialer før du kjøper.'

  return { navn, kortBeskrivelse, beskrivelse: [avsnitt1, avsnitt2, avsnitt3].join('\n\n') }
}
