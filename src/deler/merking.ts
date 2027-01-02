import type { Vec3 } from 'manifold-3d'

/**
 * Logoen, minio.no og varenummeret gravert i selve delen.
 *
 * Strekfont i stedet for en vanlig skrift: hver strek er en rett rille med fast
 * bredde, så den alltid er bred nok for en 0,4 mm dyse. Bare tegnene som finnes i
 * et varenummer og i «minio.no» er tegnet. Koordinatene går fra 0 til 1, med y opp.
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
  C: [[[1, 0.82], [0.75, 1], [0.25, 1], [0, 0.8], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.18]]],
  D: [[[0, 0], [0, 1], [0.65, 1], [1, 0.75], [1, 0.25], [0.65, 0], [0, 0]]],
  F: [[[1, 1], [0, 1], [0, 0]], [[0, 0.52], [0.8, 0.52]]],
  G: [[[1, 0.82], [0.75, 1], [0.25, 1], [0, 0.8], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.2], [1, 0.48], [0.55, 0.48]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.52], [1, 0.52]]],
  P: [[[0, 0], [0, 1], [0.75, 1], [1, 0.85], [1, 0.62], [0.75, 0.46], [0, 0.46]]],
  I: [[[0.5, 0], [0.5, 1]], [[0.1, 0], [0.9, 0]], [[0.1, 1], [0.9, 1]]],
  L: [[[0, 1], [0, 0], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  R: [[[0, 0], [0, 1], [0.75, 1], [1, 0.85], [1, 0.65], [0.75, 0.48], [0, 0.48]], [[0.5, 0.48], [1, 0]]],
  S: [[[1, 0.82], [0.75, 1], [0.25, 1], [0, 0.82], [0, 0.65], [1, 0.35], [1, 0.18], [0.75, 0], [0.25, 0], [0, 0.18]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.2], [1, 1]]],
  V: [[[0, 1], [0.5, 0], [1, 1]]],
  '-': [[[0.15, 0.5], [0.85, 0.5]]],
  '.': [[[0.5, 0], [0.5, 0.04]]],
  m: [[[0, 0], [0, 0.68]], [[0, 0.5], [0.15, 0.68], [0.35, 0.68], [0.5, 0.5], [0.5, 0]], [[0.5, 0.5], [0.65, 0.68], [0.85, 0.68], [1, 0.5], [1, 0]]],
  i: [[[0.5, 0], [0.5, 0.64]], [[0.5, 1], [0.5, 1.02]]],
  n: [[[0, 0], [0, 0.68]], [[0, 0.5], [0.3, 0.68], [0.7, 0.68], [1, 0.5], [1, 0]]],
  o: [[[0.3, 0], [0.7, 0], [1, 0.2], [1, 0.48], [0.7, 0.68], [0.3, 0.68], [0, 0.48], [0, 0.2], [0.3, 0]]],
}
export const ADRESSE = 'minio.no'

/** Logoen, med kurvene fra public/favicon.svg. Hver kurve: startpunkt, så tre punkter per bezier. */
const LOGO: number[][] = [
  [92.5, 186, 114.5, 175, 123.5, 162.5, 135.9, 148.6, 149.1, 133.6, 155.7, 132.4, 168.5, 123, 182.3, 112.9, 186, 94, 186, 85.5],
  [4.5, 105, 11.8, 97.3, 30.5, 78.5, 55.5, 75, 84.8, 70.9, 95.1, 87.5, 131, 85, 159.7, 83, 186, 59, 186, 46],
  [36, 182.5, 44.7, 175.8, 45, 172.5, 65.7, 165.5, 82, 160, 97.5, 157.5, 116.8, 137.6, 138.8, 115.1, 137, 112, 148.2, 94.6, 159.4, 77.2, 173.5, 68, 186, 54.5],
  [4.1, 124.4, 18, 121.5, 19, 123, 35.5, 115.5, 52, 108, 57, 99.8, 81.7, 103.5, 102.6, 106.6, 98.6, 126.7, 85, 135.5, 71.4, 144.3, 56, 145.3, 42, 150, 27, 155, 20.6, 166.4, 18, 169.5],
  [5, 73, 16.8, 63.8, 35.5, 39, 59.5, 39, 89, 39, 92.9, 52.6, 121.5, 52, 144.4, 51.5, 169.2, 35.6, 181.5, 27.5],
  // Rammen: fire rette sider og fire hjørner.
  [52.2, 4, 25.6, 4, 4, 25.6, 4, 52.3, 4, 52.3, 4, 138, 4, 138, 4, 164.7, 25.6, 186.3, 52.2, 186.3, 52.2, 186.3, 138, 186.3, 138, 186.3, 164.6, 186.3, 186.2, 164.7, 186.2, 138, 186.2, 138, 186.2, 52.3, 186.2, 52.3, 186.2, 25.6, 164.6, 4, 138, 4, 138, 4, 52.2, 4, 52.2, 4],
]
const LOGO_MAAL = 182.2
const LOGO_DELER = 5

/** Logoen som streker fra -0,5 til 0,5, med y opp. */
const LOGOSTREKER: Strek[] = LOGO.map((k) => {
  const strek: Strek = []
  const til = (x: number, y: number) => strek.push([(x - 95.1) / LOGO_MAAL, (95.1 - y) / LOGO_MAAL])
  til(k[0], k[1])
  for (let i = 0; i + 7 < k.length; i += 6) {
    const rett = k[i] === k[i + 2] && k[i + 1] === k[i + 3]
    for (let j = 1; j <= LOGO_DELER; j++) {
      const t = j / LOGO_DELER
      const b = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
      const punkt = (d: number) => rett ? k[i + d] + (k[i + 6 + d] - k[i + d]) * t : b.reduce((sum, v, n) => sum + v * k[i + n * 2 + d], 0)
      til(punkt(0), punkt(1))
    }
  }
  return strek
})

/** Rilledybde. Veggen er 2,4 mm, så det er godt med gods igjen. */
const DYBDE = 0.5
/** Tegnbredde i forhold til høyden. */
const bredde = (tegn: string) => ({ i: 0, '.': 0, m: 0.9, n: 0.5, o: 0.55 })[tegn] ?? 0.6
/** Halv strekbredde. Minst 0,54 mm rille, så dysa får den med. */
const halvStrek = (h: number) => Math.max(0.27, h * 0.08)
/**
 * Gods mellom tegnene: nok til å skrives ut, og til at rillene ikke møtes under
 * overflaten på de smaleste rørene.
 * De større bokstavene i adressen får litt mer.
 */
const luftMellom = (h: number) => (h >= 4 ? 0.95 : 0.7)
const LINJE = 1.42

/** Lengden på en linje, målt fra ytterkant til ytterkant. */
const linjelengde = (linje: string, h: number) =>
  [...linje].reduce((sum, t) => sum + bredde(t) * h + 2 * halvStrek(h) + luftMellom(h), -luftMellom(h))

/** Deler nummeret ved bindestrek, med høyst `maks` tegn per linje. Null = et ledd er for langt. */
function delOpp(nr: string, maks: number): string[] | null {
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

/** Én ting i merket: logoen eller en tekstlinje. `y` er midten, `b` og `h` er målene. */
interface Blokk { tekst?: string; y: number; b: number; h: number }

/** Høyden på logoen, adressen og nummeret, i den rekkefølgen vi helst vil ha dem. 0 = utelatt. */
const OPPSETT: Array<[number, number, number]> = [
  [20, 6, 3.5], [14, 5, 3.5], [12, 4.5, 3.5], [12, 4, 3], [10, 4, 3], [10, 3.5, 3],
  [0, 5, 3.5], [0, 3.5, 3],
  [0, 0, 3.5], [0, 0, 3],
]
const MELLOMROM = 2

export interface Merke { blokker: Blokk[]; logo: boolean; adresse: boolean }

/** Største oppsett som får plass. Nummeret er alltid med; logo og adresse viker på de minste delene. */
export function lagMerke(nr: string, faarPlass: (b: Blokk[]) => boolean): Merke | null {
  for (const [logo, adresse, h] of OPPSETT) {
    let forrige = ''
    let funnet: { blokker: Blokk[]; linjer: number } | null = null
    for (let maks = nr.length; maks > 0; maks--) {
      const linjer = delOpp(nr, maks)
      // Like mange linjer, men kortere: jevnere delt, så siste ledd ikke blir stående alene.
      if (!linjer || (funnet && linjer.length > funnet.linjer)) break
      if (linjer.join() === forrige) continue
      forrige = linjer.join()
      const rader: Array<Omit<Blokk, 'y'> & { luft: number }> = [
        ...(logo ? [{ b: logo, h: logo, luft: MELLOMROM }] : []),
        ...(adresse ? [{ tekst: ADRESSE, b: linjelengde(ADRESSE, adresse), h: adresse, luft: MELLOMROM }] : []),
        ...linjer.map((tekst) => ({ tekst, b: linjelengde(tekst, h), h, luft: (LINJE - 1) * h })),
      ]
      const hoyde = rader.reduce((sum, r) => sum + r.h + r.luft, 0) - rader[rader.length - 1].luft
      let topp = hoyde / 2
      const blokker = rader.map(({ luft, ...r }): Blokk => {
        const y = topp - r.h / 2
        topp -= r.h + luft
        return { ...r, y }
      })
      if (faarPlass(blokker)) funnet = { blokker, linjer: linjer.length }
    }
    if (funnet) return { blokker: funnet.blokker, logo: logo > 0, adresse: adresse > 0 }
  }
  return null
}

/**
 * Rillene som åtte hjørnepunkter hver, klare for `Manifold.hull`. På en sylinder
 * legges hvert punkt rundt flaten, så også logoen følger krumningen.
 */
export function riller(blokker: Blokk[], f: Flate): Vec3[][] {
  const ut: Vec3[][] = []
  const side0 = kryss(f.opp, f.ut)
  const punkt = (x: number, y: number, d: number): Vec3 => {
    if (!f.radius) return f.midt.map((m, k) => m + f.opp[k] * y + side0[k] * x + f.ut[k] * d) as Vec3
    const v = x / f.radius
    return f.midt.map((m, k) => m + f.opp[k] * y + (f.ut[k] * Math.cos(v) + side0[k] * Math.sin(v)) * (f.radius + d)) as Vec3
  }
  const tegn = (strek: Strek, x0: number, y0: number, bx: number, hy: number, halv: number) => {
    for (let s = 1; s < strek.length; s++) {
      const [ax, ay] = [x0 + strek[s - 1][0] * bx, y0 + strek[s - 1][1] * hy]
      const [cx, cy] = [x0 + strek[s][0] * bx, y0 + strek[s][1] * hy]
      const len = Math.hypot(cx - ax, cy - ay)
      if (len < 1e-6) continue
      // Lange streker rundt et rør deles, ellers går rilla som en korde gjennom godset.
      const n = f.radius ? Math.max(1, Math.ceil(Math.abs(cx - ax) / (f.radius * 0.2))) : 1
      const [dx, dy] = [((cx - ax) / len) * halv, ((cy - ay) / len) * halv]
      for (let i = 0; i < n; i++) {
        const [px, py] = [ax + ((cx - ax) * i) / n, ay + ((cy - ay) * i) / n]
        const [qx, qy] = [ax + ((cx - ax) * (i + 1)) / n, ay + ((cy - ay) * (i + 1)) / n]
        ut.push([-DYBDE, 1].flatMap((d) => [
          punkt(px - dx - dy, py - dy + dx, d),
          punkt(px - dx + dy, py - dy - dx, d),
          punkt(qx + dx - dy, qy + dy + dx, d),
          punkt(qx + dx + dy, qy + dy - dx, d),
        ]))
      }
    }
  }
  for (const b of blokker) {
    if (b.tekst === undefined) {
      const halv = halvStrek(3)
      for (const strek of LOGOSTREKER) tegn(strek, 0, b.y, b.h - 2 * halv, b.h - 2 * halv, halv)
      continue
    }
    const halv = halvStrek(b.h)
    let x = -b.b / 2 + halv
    for (const t of b.tekst) {
      const w = bredde(t) * b.h
      for (const strek of TEGN[t] ?? []) tegn(strek, w ? x : x - 0.5, b.y - b.h / 2, w || 1, b.h, halv)
      x += w + 2 * halv + luftMellom(b.h)
    }
  }
  return ut
}
