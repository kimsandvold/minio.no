import { TEMPLATES } from '../src/designer/registry'
for (const id of ['utedo', 'vedskjul', 'soppelboder', 'drivhus', 'badstue']) {
  const t = TEMPLATES.find((x) => x.id === id)!
  const c = { ...t.defaultConfig } as any
  const b = t.beregn(c)
  console.log(id, b.estimatKr, (t as any).monteringPlan(c).length, 'steg')
}
