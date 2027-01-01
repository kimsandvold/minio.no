import type { Vec3 } from 'manifold-3d'

/**
 * Varenummeret gravert i selve delen.
 *
 * Strekfont i stedet for en vanlig skrift: hver strek er en rett rille med fast
 * bredde, så den alltid er bred nok for en 0,4 mm dyse. Bare tegnene som finnes i
 * et varenummer er tegnet. Koordinatene går fra 0 til 1, med y opp.
 */
type Strek = Array<[number, number]>

const SEKS: Strek = [[0.85, 1], [0.3, 0.8], [0, 0.42], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.2], [1, 0.38], [0.75, 0.57], [0.25, 0.57], [0, 0.42]]

const TEGN: Record<string, Strek[]> = {
  '0': [[[0.25, 0], [0.75, 0], [1, 0.2], [1, 0.8], [0.75, 1], [0.25, 1], [0, 0.8], [0, 0.2], [0.25, 0]]],
  '1': [[[0.15, 0.78], [0.55, 1], [0.55, 0]], [[0.15, 0], [0.95, 0]]],
  '2': [[[0, 0.8], [0.25, 1], [0.75, 1], [1, 0.8], [1, 0.6], [0, 0], [1, 0]]],
  '3': [[[0, 1], [1, 1], [0.45, 0.58], [0.75, 0.58], [1, 0.4], [1, 0.2], [0.75, 0], [0.25, 0], [0, 0.18]]],
  '4': [[[0.75, 0], [0.75, 1], [0, 0.3], [1, 0.3]]],
  '5': [[[1, 1], [0.05, 1], [0, 0.56], [0.7, 0.6], [1, 0.42], [1, 0.2], [0.75, 0], [0.25, 0], [0, 0.16]]],
  '6': [SEKS],
  '7': [[[0, 1], [1, 1], [0.35, 0]]],
  '8': [[[0.25, 0.53], [0.05, 0.7], [0.05, 0.85], [0.25, 1], [0.75, 1], [0.95, 0.85], [0.95, 0.7], [0.75, 0.53], [0.25, 0.53], [0, 0.36], [0, 0.18], [0.25, 0], [0.75, 0], [1, 0.18], [1, 0.36], [0.75, 0.53]]],
  '9': [SEKS.map(([x, y]) => [1 - x, 1 - y])],
  A: [[[0, 0], [0, 0.65], [0.5, 1], [1, 0.65], [1, 0]], [[0, 0.38], [1, 0.38]]],
  B: [[[0, 0], [0, 1], [0.7, 1], [0.95, 0.85], [0.95, 0.68], [0.7, 0.53], [1, 0.36], [1, 0.17], [0.72, 0], [0, 0]], [[0, 0.53], [0.7, 0.53]]],
  F: [[[1, 1], [0, 1], [0, 0]], [[0, 0.52], [0.8, 0.52]]],
  G: [[[1, 0.82], [0.75, 1], [0.25, 1], [0, 0.8], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.2], [1, 0.48], [0.55, 0.48]]],
  I: [[[0.5, 0], [0.5, 1]], [[0.1, 0], [0.9, 0]], [[0.1, 1], [0.9, 1]]],
  L: [[[0, 1], [0, 0], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  R: [[[0, 0], [0, 1], [0.75, 1], [1, 0.85], [1, 0.65], [0.75, 0.48], [0, 0.48]], [[0.5, 0.48], [1, 0]]],
  S: [[[1, 0.82], [0.75, 1], [0.25, 1], [0, 0.82], [0, 0.65], [1, 0.35], [1, 0.18], [0.75, 0], [0.25, 0], [0, 0.18]]],
  U: [[[0, 1], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.2], [1, 1]]],
  V: [[[0, 1], [0.5, 0], [1, 1]]],
  '-': [[[0.15, 0.5], [0.85, 0.5]]],
  '.': [[[0.5, 0.02], [0.5, 0.05]]],
}

/** Rilledybde. Veggen er 2,4 mm, så det er godt med gods igjen. */
const DYBDE = 0.5
const BREDDE = 0.6
/** Halv strekbredde. Minst 0,54 mm rille, så dysa får den med. */
const halvStrek = (h: number) => Math.max(0.27, h * 0.08)
/**
 * Fra ett tegn til det neste. 0,7 mm gods mellom tegnene: nok til å skrives ut,
 * og til at rillene ikke møtes under overflaten på de smaleste rørene.
 */
const steg = (h: number) => BREDDE * h + 2 * halvStrek(h) + 0.7
export const LINJE = 1.42

/** Lengden på en linje, målt fra ytterkant til ytterkant. */
export const linjelengde = (tegn: number, h: number) => (tegn - 1) * steg(h) + BREDDE * h + 2 * halvStrek(h)

/** Deler nummeret ved bindestrek, med høyst `maks` tegn per linje. Null = et ledd er for langt. */
export function delOpp(nr: string, maks: number): string[] | null {
  const linjer: string[] = []
  for (const ledd of nr.split(/(?<=-)/)) {
    const siste = linjer[linjer.length - 1]
    if (siste !== undefined && siste.length + ledd.length <= maks) linjer[linjer.length - 1] = siste + ledd
    else if (ledd.length > maks) return null
    else linjer.push(ledd)
  }
  return linjer
}

const kryss = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export interface Flate {
  /** Midt i teksten: på aksen for en sylinder, på flaten for en plan side. */
  midt: Vec3
  opp: Vec3
  /** Ut mot den som leser. */
  ut: Vec3
  /** Sylinderens radius. 0 = plan flate. */
  radius: number
}

/**
 * Rillene som åtte hjørnepunkter hver, klare for `Manifold.hull`. På en sylinder
 * står hvert tegn plant mot flaten; tegnene er så smale at krumningen ikke synes.
 */
export function riller(linjer: string[], h: number, f: Flate): Vec3[][] {
  const halv = halvStrek(h)
  const ut: Vec3[][] = []
  linjer.forEach((linje, rad) => {
    const y0 = ((linjer.length - 1) / 2 - rad) * LINJE * h - h / 2
    ;[...linje].forEach((tegn, i) => {
      const senter = (i - (linje.length - 1) / 2) * steg(h)
      const v = f.radius ? senter / f.radius : 0
      const side0 = kryss(f.opp, f.ut)
      const n = f.ut.map((u, k) => u * Math.cos(v) + side0[k] * Math.sin(v)) as Vec3
      const side = kryss(f.opp, n)
      const x0 = (f.radius ? 0 : senter) - (BREDDE * h) / 2
      const punkt = (x: number, y: number, d: number) =>
        f.midt.map((m, k) => m + f.opp[k] * y + side[k] * x + n[k] * (f.radius + d)) as Vec3
      for (const strek of TEGN[tegn] ?? []) {
        for (let s = 1; s < strek.length; s++) {
          const [ax, ay] = [x0 + strek[s - 1][0] * BREDDE * h, y0 + strek[s - 1][1] * h]
          const [bx, by] = [x0 + strek[s][0] * BREDDE * h, y0 + strek[s][1] * h]
          const len = Math.hypot(bx - ax, by - ay)
          const [dx, dy] = [((bx - ax) / len) * halv, ((by - ay) / len) * halv]
          ut.push([-DYBDE, 1].flatMap((d) => [
            punkt(ax - dx - dy, ay - dy + dx, d),
            punkt(ax - dx + dy, ay - dy - dx, d),
            punkt(bx + dx - dy, by + dy + dx, d),
            punkt(bx + dx + dy, by + dy - dx, d),
          ]))
        }
      }
    })
  })
  return ut
}
