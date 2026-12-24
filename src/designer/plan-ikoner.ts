/**
 * Enkle strek-piktogrammer for verktøy og verneutstyr i monteringsheftet.
 * Tegnes i en kvadratisk boks (x, y, s mm), i et 10 × 10-rutenett.
 */
import type { Flate } from './plan-flate'

type P = [number, number]
const MORK = '#1b1d21'

export type IkonNavn =
  | 'sag' | 'drill' | 'hullsag' | 'vinkelhake' | 'tommestokk' | 'blyant' | 'tvinge' | 'lim' | 'sandpapir'
  | 'hovel' | 'hammer' | 'pensel' | 'blikksaks' | 'stemjern' | 'skrutrekker' | 'stige' | 'fil'
  | 'vernebriller' | 'horselvern' | 'stovmaske' | 'hansker' | 'skrue' | 'spiker' | 'stift'
  | 'bor' | 'fastnokkel' | 'rettholt' | 'kloss' | 'spade' | 'botte' | 'kniv' | 'stiftepistol'

/** Finner ikonet for en verktøytekst («Fintannet sag eller kappsag» → sag). */
export function ikonFor(tekst: string): IkonNavn | null {
  const t = tekst.toLowerCase()
  const regler: Array<[RegExp, IkonNavn]> = [
    [/^spade/, 'spade'],
    [/^bøtte/, 'botte'],
    [/^kniv/, 'kniv'],
    [/^stiftepistol/, 'stiftepistol'],
    [/hullsag|kunstbor|forstnerbor/, 'hullsag'],
    [/drill|skrumaskin|borr?maskin/, 'drill'],
    [/fastnøkkel|skiftenøkkel|pipenøkkel|nøkkel/, 'fastnokkel'],
    [/rettholt|retteskinne|vater/, 'rettholt'],
    [/avstandskloss|klosser/, 'kloss'],
    [/^bor\b|bor ø|boreføring|forsenker/, 'bor'],
    [/blikksaks|saks/, 'blikksaks'],
    [/sag/, 'sag'],
    [/vinkelhake|vinkel/, 'vinkelhake'],
    [/tommestokk|målebånd|linjal/, 'tommestokk'],
    [/blyant/, 'blyant'],
    [/tving/, 'tvinge'],
    [/lim/, 'lim'],
    [/sandpapir|slipekloss|puss/, 'sandpapir'],
    [/høvel/, 'hovel'],
    [/hammer|klubbe/, 'hammer'],
    [/pensel|maling|beis|olje/, 'pensel'],
    [/stemjern/, 'stemjern'],
    [/bits|skrutrekker/, 'skrutrekker'],
    [/stige/, 'stige'],
    [/fil|rasp/, 'fil'],
    [/dykkert|stifter/, 'stift'],
    [/platebukker|trekloss/, 'hammer'],
  ]
  for (const [re, n] of regler) if (re.test(t)) return n
  return null
}

export function tegnIkon(f: Flate, navn: IkonNavn, x: number, y: number, s: number, farge = MORK) {
  const k = s / 10
  const p = (a: number, b: number): P => [x + a * k, y + b * k]
  const L = (pts: Array<[number, number]>, lukket = false, fyll: string | null = null, b = 0.28) =>
    f.poly(pts.map(([a, c]) => p(a, c)), lukket, { strek: farge, bredde: b * Math.max(0.6, k), fyll, ende: 'round' })
  const S = (a: number, b: number, c: number, d: number, br = 0.28) => f.strek(...p(a, b), ...p(c, d), { strek: farge, bredde: br * Math.max(0.6, k), ende: 'round' })
  const O = (a: number, b: number, r: number, fyll: string | null = null) => f.sirkel(...p(a, b), r * k, { strek: farge, bredde: 0.28 * Math.max(0.6, k), fyll })
  switch (navn) {
    case 'sag':
      L([[1, 6.2], [7.4, 3.2], [7.4, 6.2]], true)
      for (let i = 0; i < 6; i++) S(1.6 + i * 1.0, 6.2, 2.0 + i * 1.0, 6.8, 0.2)
      L([[7.4, 2.6], [9.4, 2.6], [9.4, 6.8], [7.4, 6.8]], true, '#ffffff')
      O(8.4, 4.7, 0.7)
      break
    case 'drill':
      L([[2, 2.4], [7.2, 2.4], [7.2, 5.2], [2, 5.2]], true)
      L([[3.4, 5.2], [5.6, 5.2], [5.2, 9], [3.2, 9]], true)
      L([[7.2, 3.0], [8.4, 3.0], [8.4, 4.6], [7.2, 4.6]], true)
      S(8.4, 3.8, 9.8, 3.8, 0.35)
      S(3.0, 9, 5.8, 9, 0.4)
      break
    case 'hullsag':
      O(4.4, 5.2, 3.2)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        S(4.4 + Math.cos(a) * 3.2, 5.2 + Math.sin(a) * 3.2, 4.4 + Math.cos(a) * 3.8, 5.2 + Math.sin(a) * 3.8, 0.2)
      }
      O(4.4, 5.2, 0.5, MORK)
      S(4.4, 5.2, 9.6, 1.2, 0.35)
      break
    case 'vinkelhake':
      L([[1.5, 1.5], [3.2, 1.5], [3.2, 6.8], [8.8, 6.8], [8.8, 8.5], [1.5, 8.5]], true)
      for (let i = 0; i < 4; i++) S(4.4 + i * 1.2, 6.8, 4.4 + i * 1.2, 7.6, 0.18)
      break
    case 'tommestokk':
      L([[0.8, 4], [9.2, 4], [9.2, 6], [0.8, 6]], true)
      for (let i = 1; i < 12; i++) S(0.8 + i * 0.7, 4, 0.8 + i * 0.7, i % 2 ? 4.6 : 5.0, 0.16)
      S(5, 4, 5, 6, 0.24)
      break
    case 'blyant':
      L([[1.2, 8.8], [2.0, 6.6], [7.8, 0.8], [9.2, 2.2], [3.4, 8.0]], true)
      S(2.0, 6.6, 3.4, 8.0, 0.2)
      L([[1.2, 8.8], [1.6, 7.7], [2.3, 8.4]], true, MORK)
      break
    case 'tvinge':
      L([[2, 1.4], [3.4, 1.4], [3.4, 8.6], [2, 8.6]], true)
      L([[3.4, 1.4], [8.4, 1.4], [8.4, 2.8], [3.4, 2.8]], true)
      L([[3.4, 7.2], [7, 7.2], [7, 8.6], [3.4, 8.6]], true)
      S(5.6, 2.8, 5.6, 5.4, 0.35)
      L([[4.6, 5.4], [6.6, 5.4], [6.6, 6.0], [4.6, 6.0]], true)
      break
    case 'spade':
      S(3.6, 0.9, 6.4, 0.9, 0.4)
      S(5, 0.9, 5, 5.2, 0.45)
      L([[3.2, 5.2], [6.8, 5.2], [6.8, 7.6], [5, 9.4], [3.2, 7.6]], true)
      break
    case 'botte':
      L([[2, 3.6], [8, 3.6], [7.2, 9.2], [2.8, 9.2]], true)
      L([[2, 3.6], [3, 1.4], [7, 1.4], [8, 3.6]])
      S(2.4, 5.4, 7.6, 5.4, 0.18)
      break
    case 'kniv':
      L([[1, 7.4], [5.4, 3.0], [7.0, 4.6], [2.6, 9.0]], true)
      L([[5.4, 3.0], [8.6, 0.9], [7.0, 4.6]], true)
      break
    case 'stiftepistol':
      L([[1.4, 3], [8.4, 3], [8.4, 5], [1.4, 5]], true)
      L([[1.4, 2.6], [8.6, 1.2]])
      L([[2.2, 5], [4.4, 5], [4, 9], [2, 9]], true)
      S(8.0, 5, 8.0, 6.4, 0.35)
      break
    case 'lim':
      L([[3, 3.6], [7, 3.6], [7.4, 9], [2.6, 9]], true)
      L([[4.2, 3.6], [4.6, 2.2], [5.4, 2.2], [5.8, 3.6]], true)
      S(5, 2.2, 5, 0.8, 0.35)
      S(3.6, 6.4, 6.4, 6.4, 0.18)
      break
    case 'sandpapir':
      L([[1.4, 4], [8.6, 4], [8.6, 7.4], [1.4, 7.4]], true)
      L([[1.4, 7.4], [8.6, 7.4], [8.6, 8.4], [1.4, 8.4]], true, '#d9d4c8')
      L([[3, 4], [3.6, 2.4], [6.4, 2.4], [7, 4]], true)
      break
    case 'hovel':
      L([[1, 7], [9, 7], [8.4, 5], [1.6, 5]], true)
      L([[3, 5], [4.2, 2.2], [5.8, 2.2], [6.4, 5]], true)
      O(7.6, 3.6, 0.9)
      S(4.6, 7, 6, 5, 0.2)
      break
    case 'hammer':
      L([[2.4, 1.6], [7.8, 1.6], [7.8, 3.6], [2.4, 3.6]], true)
      L([[4.4, 3.6], [5.8, 3.6], [5.6, 9.2], [4.6, 9.2]], true)
      break
    case 'pensel':
      L([[4, 0.8], [6, 0.8], [6, 4.4], [4, 4.4]], true)
      L([[3.6, 4.4], [6.4, 4.4], [6.4, 6], [3.6, 6]], true)
      L([[3.6, 6], [6.4, 6], [6.8, 9.2], [3.2, 9.2]], true, '#d9d4c8')
      break
    case 'blikksaks':
      S(2.4, 1, 6, 5.6, 0.35)
      S(6, 1, 2.4, 5.6, 0.35)
      O(3.2, 7.6, 1.6)
      O(6.8, 7.6, 1.6)
      S(2.4, 5.6, 2.6, 6.2)
      S(6, 5.6, 6.6, 6.1)
      break
    case 'stemjern':
      L([[4.2, 0.8], [5.8, 0.8], [5.8, 4.6], [4.2, 4.6]], true)
      L([[4.4, 4.6], [5.6, 4.6], [5.6, 8.4], [5, 9.4], [4.4, 8.4]], true)
      break
    case 'skrutrekker':
      L([[3.8, 0.8], [6.2, 0.8], [6.2, 4.6], [3.8, 4.6]], true)
      S(5, 4.6, 5, 8.6, 0.45)
      L([[4.4, 8.6], [5.6, 8.6], [5, 9.6]], true, MORK)
      break
    case 'stige':
      S(3, 0.8, 2.2, 9.4, 0.35)
      S(7, 0.8, 7.8, 9.4, 0.35)
      for (let i = 0; i < 4; i++) S(2.9 - i * 0.2, 2.4 + i * 2, 7.1 + i * 0.2, 2.4 + i * 2, 0.25)
      break
    case 'fil':
      L([[4.2, 0.8], [5.8, 0.8], [5.8, 6.2], [4.2, 6.2]], true)
      for (let i = 0; i < 5; i++) S(4.2, 1.6 + i, 5.8, 1.2 + i, 0.15)
      L([[4.4, 6.2], [5.6, 6.2], [5.4, 9.4], [4.6, 9.4]], true, MORK)
      break
    case 'vernebriller':
      L([[0.8, 4], [4.4, 4], [4.4, 6.6], [3, 7.2], [0.8, 6.6]], true)
      L([[5.6, 4], [9.2, 4], [9.2, 6.6], [7, 7.2], [5.6, 6.6]], true)
      S(4.4, 4.6, 5.6, 4.6)
      S(0.8, 4.4, 0.2, 3.4)
      S(9.2, 4.4, 9.8, 3.4)
      break
    case 'horselvern':
      L([[1.8, 7], [1.8, 4.2], [2.6, 2], [5, 1], [7.4, 2], [8.2, 4.2], [8.2, 7]], false)
      L([[0.8, 5], [3, 5], [3, 8.6], [0.8, 8.6]], true, '#ffffff')
      L([[7, 5], [9.2, 5], [9.2, 8.6], [7, 8.6]], true, '#ffffff')
      break
    case 'stovmaske':
      L([[2, 4], [5, 2.6], [8, 4], [7.4, 7.2], [5, 8.4], [2.6, 7.2]], true)
      S(2, 4.4, 0.6, 3.6)
      S(8, 4.4, 9.4, 3.6)
      O(5, 5.6, 1)
      break
    case 'hansker':
      L([[3, 9.2], [3, 5], [2, 3.8], [2.6, 3.2], [3.6, 4.2], [3.6, 1.6], [4.4, 1.2], [5, 1.8], [5.2, 1.2], [6, 1.4], [6.2, 2.2], [6.9, 2], [7.4, 2.6], [7.4, 6], [6.6, 9.2]], true)
      S(3, 7.6, 6.9, 7.6, 0.2)
      break
    case 'skrue':
      L([[3, 1.4], [7, 1.4], [6.4, 2.8], [3.6, 2.8]], true)
      L([[4.3, 2.8], [5.7, 2.8], [5.7, 7.8], [5, 9.4], [4.3, 7.8]], true)
      for (let i = 0; i < 5; i++) S(4.3, 3.6 + i, 5.7, 3.2 + i, 0.18)
      S(4.2, 2.1, 5.8, 2.1, 0.18)
      break
    case 'spiker':
      L([[3, 1.4], [7, 1.4], [7, 2.2], [3, 2.2]], true)
      L([[4.6, 2.2], [5.4, 2.2], [5.4, 8.2], [5, 9.4], [4.6, 8.2]], true)
      break
    case 'stift':
      L([[3.6, 2.4], [6.4, 2.4], [6.4, 3], [3.6, 3]], true)
      L([[4.7, 3], [5.3, 3], [5.3, 7.2], [5, 8], [4.7, 7.2]], true)
      break
    case 'bor':
      // Spiralbor: glatt skaft oppe, spiral nede og spiss.
      L([[4.4, 0.8], [5.6, 0.8], [5.6, 3.6], [4.4, 3.6]], true)
      L([[4.4, 3.6], [5.6, 3.6], [5.6, 8.4], [5, 9.6], [4.4, 8.4]], true)
      for (let i = 0; i < 4; i++) S(4.4, 4.4 + i * 1.1, 5.6, 5.0 + i * 1.1, 0.2)
      break
    case 'fastnokkel':
      // Fastnøkkel på skrå: skaft med åpen kjeft i hver ende.
      S(3, 7, 7, 3, 0.9)
      L([[1.2, 7.0], [2.2, 6.0], [3.6, 6.4], [4.0, 7.8], [3.0, 8.8], [2.4, 8.2], [3.0, 7.6], [2.4, 7.0], [1.8, 7.6]], true)
      L([[8.8, 3.0], [7.8, 4.0], [6.4, 3.6], [6.0, 2.2], [7.0, 1.2], [7.6, 1.8], [7.0, 2.4], [7.6, 3.0], [8.2, 2.4]], true)
      break
    case 'rettholt':
      // Rettholt på kant med siktelinje.
      L([[0.6, 4.6], [9.4, 4.6], [9.4, 6.0], [0.6, 6.0]], true)
      S(0.6, 3.4, 9.4, 3.4, 0.16)
      S(0.6, 3.0, 0.6, 3.8, 0.2)
      S(9.4, 3.0, 9.4, 3.8, 0.2)
      break
    case 'kloss':
      L([[1.5, 4.5], [4.5, 4.5], [4.5, 8], [1.5, 8]], true)
      L([[5.5, 4.5], [8.5, 4.5], [8.5, 8], [5.5, 8]], true)
      S(4.5, 3.2, 5.5, 3.2, 0.2)
      S(4.5, 2.6, 4.5, 3.8, 0.18)
      S(5.5, 2.6, 5.5, 3.8, 0.18)
      break
  }
}
