import { badstue as T } from '../src/designer/templates/badstue'
import { modellFor } from '../src/designer/templates/smahus/plan'
import { tilInn } from '../src/designer/templates/badstue'
const id = process.argv[2] ?? 'hage'
const pr = T.presets!.find((p) => p.id === id)!
const c = { ...T.defaultConfig, ...pr.config } as any
const bom = T.beregn(c)
console.log('### ' + pr.navn + ' — ' + bom.sammendrag + ' — est ' + bom.estimatKr)
for (const l of bom.linjer) console.log(`BOM ${l.kategori} | ${l.navn} | ${l.spesifikasjon ?? ''} | ${l.antall} ${l.enhet} | ${l.prisKr} kr | ${l.kommentar ?? ''}`)
for (const k of T.kappliste!(c)) console.log(`KAPP ${k.kategori} | ${k.antall}× ${k.navn} ${k.profil} ${k.lengdeCm} cm | ${k.merknad ?? ''}`)
for (const s of (T as any).monteringPlan(c)) console.log(`STEG [${s.trinn}] ${s.tittel}: ${s.tekst}${s.advarsel ? ' ⚠ ' + s.advarsel : ''}`)
for (const r of T.raad!(c)) console.log('RAAD ' + r)
const m = modellFor(tilInn(c))
console.log('ADV', JSON.stringify(m.advarsler), 'MERK', JSON.stringify(m.merknader))
console.log('BS', JSON.stringify(m.badstue))
const bg = (T as any).beregningsgrunnlag(c)
console.log('BG', JSON.stringify(bg).slice(0, 4000))
