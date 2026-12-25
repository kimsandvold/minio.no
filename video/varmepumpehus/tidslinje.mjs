/**
 * Én tidslinje for bilde, lyd og undertekster: alt regnes ut fra tale.json
 * (luft = pause før segmentet) og ordtidene i tale/ord.json.
 */
const HALE = { bred: 7.5, reel: 3.2 }

/** Uttalen i talen → det som skal stå på skjermen. */
const skriv = (s) => s.replace(/tre-D/g, '3D').replace(/minio punkt no/g, 'minio.no')
const rens = (s) => s.toLowerCase().replace(/[^a-zæøå0-9]/g, '')

export function lagTidslinje(fmt, tale, ordfil) {
  const S = {}
  const ordTid = []
  let t = 0
  for (const seg of tale[fmt]) {
    const data = ordfil[`${fmt}-${seg.id}`]
    if (!data) continue
    const start = t + seg.luft
    const ord = data.ord.map(([o, a, b]) => ({ o: rens(o), a: start + a, b: start + b }))
    S[seg.id] = { tale: start, start: Math.max(0, start - Math.min(seg.luft * 0.55, 1.3)), slutt: ord[ord.length - 1].b, ord }
    ordTid.push([seg, start, ord])
    t = ord[ord.length - 1].b
  }
  const ider = tale[fmt].map((s) => s.id).filter((i) => S[i])
  ider.forEach((id, i) => (S[id].neste = i + 1 < ider.length ? S[ider[i + 1]].start : t + HALE[fmt]))
  const DURATION = Math.round((t + HALE[fmt]) * 30) / 30

  /** Når ordet (starten av det) sies i segmentet. */
  const ord = (id, o, nr = 0) => {
    const treff = S[id].ord.filter((x) => x.o.startsWith(rens(o)))
    if (!treff[nr]) throw new Error(`Fant ikke «${o}» i ${id}: ${S[id].ord.map((x) => x.o)}`)
    return treff[nr].a
  }

  // Undertekster: del på tegnsetting, og på midten hvis linja blir for lang.
  const maks = fmt === 'reel' ? 62 : 74
  const under = []
  for (const [seg, , ord] of ordTid) {
    const biter = seg.tale.split(/\s+/).filter((w) => rens(w))
    // Tankestreker hører til ordet foran.
    const ekte = seg.tale.replace(/ – /g, '\u00a0– ').split(' ')
    let k = 0
    const ordliste = ekte.map((w) => {
      const a = ord[Math.min(k, ord.length - 1)].a
      let igjen = rens(w)
      let b = a
      while (igjen && k < ord.length) {
        b = ord[k].b
        const o = ord[k].o
        k++
        igjen = igjen.startsWith(o) ? igjen.slice(o.length) : ''
      }
      return { w, a, b }
    })
    void biter
    let linje = []
    const ferdig = () => {
      if (linje.length) under.push([linje[0].a, linje[linje.length - 1].b, skriv(linje.map((x) => x.w).join(' ')).replace(/\u00a0/g, ' ')])
      linje = []
    }
    ordliste.forEach((x, i) => {
      linje.push(x)
      const tekst = linje.map((y) => y.w).join(' ')
      const rest = ordliste.slice(i + 1).map((y) => y.w).join(' ')
      if (/[.?!]$/.test(x.w) || (/[,–:]$/.test(x.w) && tekst.length > maks * 0.5) || tekst.length + (ordliste[i + 1]?.w.length ?? 0) > maks) {
        if (rest.length > 7 || !rest) ferdig()
      }
    })
    ferdig()
  }
  under.forEach((u, i) => (u[1] = Math.min(u[1] + 0.35, i + 1 < under.length ? under[i + 1][0] - 0.02 : DURATION)))
  return { S, ider, DURATION, ord, under }
}

export const srt = (under) => {
  const f = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',')
  return under.map(([a, b, s], i) => `${i + 1}\n${f(a)} --> ${f(b)}\n${s}\n`).join('\n')
}
