/** Datohjelpere for innboksen og kalenderen. */

/** Lokal dato som 'ÅÅÅÅ-MM-DD' – ikke UTC, så kvelden ikke blir i morgen. */
export function iso(d: Date): string {
  const to = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${to(d.getMonth() + 1)}-${to(d.getDate())}`
}

export function fraIso(s: string): Date {
  return new Date(`${s}T12:00:00`)
}

export function plussDager(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** Mandagen i uka datoen ligger i. */
export function ukestart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
  return plussDager(x, -((x.getDay() + 6) % 7))
}

/** ISO-ukenummer. */
export function ukenummer(d: Date): number {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dag = x.getUTCDay() || 7
  x.setUTCDate(x.getUTCDate() + 4 - dag)
  const aarstart = new Date(Date.UTC(x.getUTCFullYear(), 0, 1))
  return Math.ceil(((x.getTime() - aarstart.getTime()) / 86_400_000 + 1) / 7)
}

/** «i dag», «i morgen», «fre. 12. des.» – slik man snakker om en plan. */
export function planTekst(dato: string): string {
  const i = iso(new Date())
  if (dato === i) return 'I dag'
  if (dato === iso(plussDager(new Date(), 1))) return 'I morgen'
  if (dato === iso(plussDager(new Date(), -1))) return 'I går'
  return fraIso(dato).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Klokkeslett i dag, ellers dato – som i en innboks. */
export function tidTekst(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  if (iso(d) === iso(new Date())) return d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })
  const iAar = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', ...(iAar ? {} : { year: 'numeric' }) })
}

export const kr = (n: number) => `${Math.round(n).toLocaleString('nb-NO')} kr`
