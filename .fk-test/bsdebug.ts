import { badstue as T, tilInn } from '../src/designer/templates/badstue'
import { modellFor } from '../src/designer/templates/smahus/plan'
for (const id of ['hage', 'veranda']) {
  const pr = T.presets!.find((p) => p.id === id)!
  const c = { ...T.defaultConfig, ...pr.config } as any
  const m = modellFor(tilInn(c))
  console.log(id, m.apninger.map((o: any) => `${o.side} ${o.x0.toFixed(0)}-${o.x1.toFixed(0)} y${o.bunnAbs.toFixed(0)}-${o.toppAbs.toFixed(0)} ${o.blad}`).join(' | '))
  const sp = m.deler.filter((d) => /^Sperre/.test(d.navn)).map((d) => { const xs = (d.geo as any).a.map((p: number[]) => p[0]); return `${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)}` })
  console.log(' sperrer x:', sp.join(' '), ' pipe:', JSON.stringify(m.badstue?.pipe), 'navn:', [...new Set(m.deler.filter(d=>d.gruppe==='tak').map(d=>d.navn))].join(','))
}
