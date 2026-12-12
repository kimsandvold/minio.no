/**
 * Strektegninger til minneskiltet – motoren.
 *
 * Tegningene lagres som MIDTLINJER med en strektykkelse, ikke som ferdige
 * konturer. Her gjøres hver strek om til en fylt flate som er tynnest i
 * endene, slik en penn- eller blekkstrek er. Resultatet er rene, fylte
 * former (fyll med `nonzero`, ingen strek), som er det laseren og
 * forhåndsvisningen vil ha – se `rentFyll` i designerSymbols.ts.
 *
 * Hvorfor ikke lagre konturene direkte: en detaljert tegning er 20–40 000
 * tegn som kontur, men et par tusen som midtlinjer. Konturene regnes ut én
 * gang når tegningen først brukes.
 *
 * Fila har ingen avhengigheter, så skriptet som lager kontaktarket
 * (scripts/minnetegninger-ark.mjs) kan kjøre den rett i Node.
 */

export type Dyregruppe =
  | 'katt'
  | 'hund'
  | 'kanin'
  | 'marsvin'
  | 'fugl'
  | 'smadyr'
  | 'hest'
  | 'annet'

/**
 * Én strek eller flate i tegningen.
 *
 * - `[bredde, d]`: en strek langs SVG-banen `d` (M, L, C, Q, S, T, H, V, Z –
 *   store og små bokstaver). Flere `M` i samme `d` blir flere streker.
 * - `[bredde, d, ender]`: som over, men med valgt tilspissing:
 *   `'begge'` (standard), `'start'`, `'slutt'` eller `'ingen'`.
 * - `['fyll', d]`: en lukket flate som fylles helt (nese, øyne, potetråkk).
 */
export type Del =
  | [number, string]
  | [number, string, Ender]
  | ['fyll', string]

export type Ender = 'begge' | 'start' | 'slutt' | 'ingen'

export interface Tegning {
  id: string
  navn: string
  dyr: Dyregruppe
  /** Tegneflaten er alltid 100 bred; høyden velges etter motivet (40–70). */
  hoyde: number
  deler: Del[]
}

type P = [number, number]

// --- Banetolking ----------------------------------------------------------

const KOMMANDO = /([MmLlHhVvCcSsQqTtZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g

function tokens(d: string): (string | number)[] {
  const ut: (string | number)[] = []
  for (const m of d.matchAll(KOMMANDO)) ut.push(m[1] ?? Number(m[2]))
  return ut
}

/**
 * Gjør en bane om til lister med punkter – én liste per delbane. Kurvene
 * deles opp etter lengde, så tettheten blir lik uansett hvordan de er tegnet.
 */
export function flatUt(d: string, steg = 0.5): { punkter: P[]; lukket: boolean }[] {
  const t = tokens(d)
  const baner: { punkter: P[]; lukket: boolean }[] = []
  let gjeldende: P[] = []
  let pos: P = [0, 0]
  let start: P = [0, 0]
  let forrigeKontroll: P | null = null
  let forrigeType = ''
  let i = 0
  let cmd = ''

  const tall = () => t[i++] as number
  const avslutt = (lukket: boolean) => {
    if (gjeldende.length > 1) baner.push({ punkter: gjeldende, lukket })
    gjeldende = []
  }
  const kubisk = (a: P, b: P, c: P, e: P) => {
    const lengde = avstand(a, b) + avstand(b, c) + avstand(c, e)
    const n = Math.max(2, Math.ceil(lengde / steg))
    for (let k = 1; k <= n; k++) {
      const u = k / n
      const v = 1 - u
      gjeldende.push([
        v * v * v * a[0] + 3 * v * v * u * b[0] + 3 * v * u * u * c[0] + u * u * u * e[0],
        v * v * v * a[1] + 3 * v * v * u * b[1] + 3 * v * u * u * c[1] + u * u * u * e[1],
      ])
    }
  }
  const kvadratisk = (a: P, b: P, e: P) => {
    const lengde = avstand(a, b) + avstand(b, e)
    const n = Math.max(2, Math.ceil(lengde / steg))
    for (let k = 1; k <= n; k++) {
      const u = k / n
      const v = 1 - u
      gjeldende.push([v * v * a[0] + 2 * v * u * b[0] + u * u * e[0], v * v * a[1] + 2 * v * u * b[1] + u * u * e[1]])
    }
  }
  const linje = (e: P) => {
    const n = Math.max(1, Math.ceil(avstand(pos, e) / steg))
    for (let k = 1; k <= n; k++) {
      const u = k / n
      gjeldende.push([pos[0] + (e[0] - pos[0]) * u, pos[1] + (e[1] - pos[1]) * u])
    }
  }

  while (i < t.length) {
    if (typeof t[i] === 'string') cmd = t[i++] as string
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    const ox = rel ? pos[0] : 0
    const oy = rel ? pos[1] : 0

    if (C === 'M') {
      avslutt(false)
      pos = [ox + tall(), oy + tall()]
      start = pos
      gjeldende = [pos]
      // Påfølgende tallpar etter M er linjer.
      cmd = rel ? 'l' : 'L'
      forrigeType = 'M'
      continue
    }
    if (C === 'Z') {
      if (avstand(pos, start) > 1e-6) linje(start)
      pos = start
      avslutt(true)
      gjeldende = [pos]
      forrigeType = 'Z'
      continue
    }
    if (C === 'L') {
      const e: P = [ox + tall(), oy + tall()]
      linje(e)
      pos = e
    } else if (C === 'H') {
      const e: P = [ox + tall(), pos[1]]
      linje(e)
      pos = e
    } else if (C === 'V') {
      const e: P = [pos[0], oy + tall()]
      linje(e)
      pos = e
    } else if (C === 'C' || C === 'S') {
      let b: P
      if (C === 'C') b = [ox + tall(), oy + tall()]
      else
        b =
          forrigeKontroll && (forrigeType === 'C' || forrigeType === 'S')
            ? [2 * pos[0] - forrigeKontroll[0], 2 * pos[1] - forrigeKontroll[1]]
            : pos
      const c: P = [ox + tall(), oy + tall()]
      const e: P = [ox + tall(), oy + tall()]
      kubisk(pos, b, c, e)
      forrigeKontroll = c
      pos = e
      forrigeType = C
      continue
    } else if (C === 'Q' || C === 'T') {
      let b: P
      if (C === 'Q') b = [ox + tall(), oy + tall()]
      else
        b =
          forrigeKontroll && (forrigeType === 'Q' || forrigeType === 'T')
            ? [2 * pos[0] - forrigeKontroll[0], 2 * pos[1] - forrigeKontroll[1]]
            : pos
      const e: P = [ox + tall(), oy + tall()]
      kvadratisk(pos, b, e)
      forrigeKontroll = b
      pos = e
      forrigeType = C
      continue
    } else {
      // Ukjent kommando (A er ikke støttet): hopp over tallet.
      i++
    }
    forrigeType = C
    forrigeKontroll = null
  }
  avslutt(false)
  return baner
}

// --- Geometri -------------------------------------------------------------

function avstand(a: P, b: P): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

function areal(pts: P[]): number {
  let s = 0
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k]
    const b = pts[(k + 1) % pts.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

/** Fjerner punkter som ligger nesten oppå hverandre. */
function tynn(pts: P[], min = 0.05): P[] {
  const ut: P[] = [pts[0]]
  for (let k = 1; k < pts.length; k++) if (avstand(ut[ut.length - 1], pts[k]) > min) ut.push(pts[k])
  return ut
}

/**
 * Bredden langs streken. Endene spisses mykt over de første og siste ~30 %
 * av lengden (høyst 4 enheter), ned til en tredjedel av full bredde – nok til
 * at streken ser tegnet ut, uten at endene forsvinner i graveringen.
 */
function profil(s: number, lengde: number, ender: Ender): number {
  const sone = Math.min(4, lengde * 0.3)
  const minst = 0.32
  const myk = (x: number) => minst + (1 - minst) * Math.sin((Math.min(1, x) * Math.PI) / 2)
  let f = 1
  if ((ender === 'begge' || ender === 'start') && s < sone) f = Math.min(f, myk(s / sone))
  if ((ender === 'begge' || ender === 'slutt') && lengde - s < sone) f = Math.min(f, myk((lengde - s) / sone))
  return f
}

/** Halvsirkel rundt et endepunkt, fra retning `fra` (radianer) og 180° rundt. */
function bue(c: P, r: number, fra: number): P[] {
  const ut: P[] = []
  const n = Math.max(4, Math.ceil(r * 6))
  for (let k = 1; k < n; k++) {
    const v = fra + (Math.PI * k) / n
    ut.push([c[0] + Math.cos(v) * r, c[1] + Math.sin(v) * r])
  }
  return ut
}

/** Én strek som lukket flate: venstre side fram, rund ende, høyre side tilbake. */
function bånd(pts: P[], bredde: number, ender: Ender, lukket: boolean): P[] {
  pts = tynn(pts)
  if (lukket && pts.length > 2 && avstand(pts[0], pts[pts.length - 1]) < 0.1) pts = pts.slice(0, -1)
  if (pts.length < 2) return []

  const lengder: number[] = [0]
  for (let k = 1; k < pts.length; k++) lengder.push(lengder[k - 1] + avstand(pts[k - 1], pts[k]))
  const total = lengder[lengder.length - 1] + (lukket ? avstand(pts[pts.length - 1], pts[0]) : 0)

  const venstre: P[] = []
  const hoyre: P[] = []
  const n = pts.length
  for (let k = 0; k < n; k++) {
    const forr = lukket ? pts[(k - 1 + n) % n] : pts[Math.max(0, k - 1)]
    const neste = lukket ? pts[(k + 1) % n] : pts[Math.min(n - 1, k + 1)]
    let dx = neste[0] - forr[0]
    let dy = neste[1] - forr[1]
    const l = Math.hypot(dx, dy) || 1
    dx /= l
    dy /= l
    const w = (bredde / 2) * (lukket ? 1 : profil(lengder[k], total, ender))
    venstre.push([pts[k][0] - dy * w, pts[k][1] + dx * w])
    hoyre.push([pts[k][0] + dy * w, pts[k][1] - dx * w])
  }

  if (lukket) {
    // En lukket strek er en ring: ytre og indre kant med motsatt retning,
    // så den indre kanten blir et hull også med nonzero.
    return [...venstre, venstre[0], ...hoyre.reverse(), hoyre[0]]
  }

  // Runde ender, så strekene møtes pent der de krysser hverandre.
  const rEnde = avstand(venstre[n - 1], hoyre[n - 1]) / 2
  const rStart = avstand(venstre[0], hoyre[0]) / 2
  const vinkel = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0])
  const sluttBue = bue(pts[n - 1], rEnde, vinkel(pts[n - 1], venstre[n - 1]) + Math.PI).reverse()
  const startBue = bue(pts[0], rStart, vinkel(pts[0], hoyre[0]) + Math.PI).reverse()
  return [...venstre, ...sluttBue, ...hoyre.reverse(), ...startBue]
}

const r2 = (x: number) => Math.round(x * 100) / 100

function tilBane(pts: P[]): string {
  if (pts.length < 3) return ''
  return 'M' + pts.map((p) => `${r2(p[0])} ${r2(p[1])}`).join('L') + 'Z'
}

/**
 * Hele tegningen som én bane med fylte flater, i 100 × `hoyde`-rutenettet.
 * Alle flatene går samme vei rundt, så overlapp smelter sammen med `nonzero`.
 * Unntaket er ringene fra lukkede streker, som har hullet sitt med vilje.
 */
export function tegningTilBane(t: Pick<Tegning, 'deler'>): string {
  const deler: string[] = []
  for (const del of t.deler) {
    if (del[0] === 'fyll') {
      for (const { punkter } of flatUt(del[1], 0.4)) {
        let pts = tynn(punkter)
        if (areal(pts) < 0) pts = pts.reverse()
        deler.push(tilBane(pts))
      }
      continue
    }
    const [bredde, d, ender = 'begge'] = del
    for (const { punkter, lukket } of flatUt(d)) {
      const flate = bånd(punkter, bredde, ender, lukket)
      if (!flate.length) continue
      // For en ring er arealet ytre minus indre, med fortegnet til den ytre
      // kanten. Snus den positiv, går den indre kanten motsatt og blir hull.
      deler.push(tilBane(areal(flate) < 0 ? flate.reverse() : flate))
    }
  }
  return deler.join('')
}
