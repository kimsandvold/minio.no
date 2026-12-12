import { SVGPathData } from 'svg-pathdata'
import type { EgetMotiv, Valg } from '../../../data/gravering'
import { designerSymbols } from '../../../data/designerSymbols'
import { aspekt, minneBane, minneTegning } from '../../../data/minneTegninger'

/**
 * Kundens eget motiv: en opplastet SVG gjort om til ett symbol.
 *
 * Laseren graverer i én tone, så alt som er fylt blir gravert. Fila leses
 * derfor ned til fylte flater, transformene regnes inn, og hele motivet
 * skaleres inn i det samme 100 × 100-rutenettet som de innebygde symbolene.
 * Da virker alle oppsett, forhåndsvisningen og produksjonsfila som før.
 *
 * Fila settes ALDRI inn i siden. Den leses med DOMParser, som ikke kjører
 * skript eller hendelser, og bare geometrien tas videre. En SVG fra nettet
 * kan inneholde hva som helst.
 */

export const EGET_SYMBOL = 'eget'

/** Største fil vi tar imot. En logo er sjelden over 200 kB. */
const MAKS_FILSTORRELSE = 2 * 1024 * 1024
/** Flere former enn dette er nesten alltid en vektorisert bilde-fil. */
const MAKS_FORMER = 5000
/**
 * Lengden på den ferdige path-en. Produksjonsfila må holde seg under
 * 400 000 tegn (firestore.rules), og et mønster gjentar symbolet.
 */
const MAKS_PATH = 120_000
/** Motivet fyller rutenettet, med litt luft så kantene ikke kuttes. */
const RUTE = 100
const LUFT = 2

export type Lesresultat =
  | { ok: true; motiv: EgetMotiv; merknader: string[] }
  | { ok: false; feil: string }

/** Symbolet et valg viser: innebygd, kundens eget eller ingen. */
/**
 * Et opplastet motiv er sentrert i et kvadrat. På minneskiltet skal det
 * oppføre seg som tegningene: beskåret tett og 100 bredt, med høyden det
 * faktisk har – ellers blir et bredt motiv lite, med luft over og under.
 */
const tette = new Map<string, { path: string; aspekt: number }>()
function tett(path: string): { path: string; aspekt: number } {
  const lagret = tette.get(path)
  if (lagret) return lagret
  const data = new SVGPathData(path)
  const { minX, maxX, minY, maxY } = data.getBounds()
  const w = maxX - minX
  const h = maxY - minY
  if (!(w > 0) || !(h > 0)) return { path, aspekt: 1 }
  // Svært høye motiver kappes ikke smalere enn kvadratet de kom i.
  const bredde = Math.max(w, h * 0.6)
  const skala = 100 / bredde
  const dx = (bredde - w) / 2 - minX
  const ut = {
    path: data.translate(dx, -minY).scale(skala, skala).round(10).encode(),
    aspekt: bredde / h,
  }
  tette.set(path, ut)
  return ut
}

export function symbolFor(valg: Pick<Valg, 'symbol' | 'egetMotiv'> & { oppsett?: Valg['oppsett'] }):
  | { path: string; rentFyll: boolean; evenodd: boolean; aspekt?: number }
  | undefined {
  if (!valg.symbol) return undefined
  // Strektegningene til minneskiltet: fylte konturer som overlapper, derfor nonzero.
  const tegning = minneTegning(valg.symbol)
  if (tegning) return { path: minneBane(tegning), rentFyll: true, evenodd: false, aspekt: aspekt(tegning) }
  if (valg.symbol === EGET_SYMBOL) {
    if (!valg.egetMotiv) return undefined
    if (valg.oppsett === 'minne') {
      const { path, aspekt } = tett(valg.egetMotiv.path)
      return { path, rentFyll: true, evenodd: valg.egetMotiv.evenodd, aspekt }
    }
    return { path: valg.egetMotiv.path, rentFyll: true, evenodd: valg.egetMotiv.evenodd }
  }
  const s = designerSymbols.find((x) => x.id === valg.symbol)
  return s ? { path: s.path, rentFyll: s.rentFyll ?? false, evenodd: true } : undefined
}

// --- Matriser -----------------------------------------------------------

type Matrise = [number, number, number, number, number, number]
const IDENTITET: Matrise = [1, 0, 0, 1, 0, 0]

function gang(m: Matrise, n: Matrise): Matrise {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

const tall = (s: string | null | undefined, standard = 0) => {
  const v = parseFloat(s ?? '')
  return Number.isFinite(v) ? v : standard
}

/** `transform="translate(10 5) rotate(45) …"` som én matrise. */
function lesTransform(attr: string | null): Matrise {
  if (!attr) return IDENTITET
  let m = IDENTITET
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g
  let treff: RegExpExecArray | null
  while ((treff = re.exec(attr))) {
    const a = (treff[2].match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number)
    let n: Matrise = IDENTITET
    switch (treff[1]) {
      case 'matrix':
        if (a.length === 6) n = a as Matrise
        break
      case 'translate':
        n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0]
        break
      case 'scale':
        n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0]
        break
      case 'rotate': {
        const r = ((a[0] ?? 0) * Math.PI) / 180
        const cos = Math.cos(r)
        const sin = Math.sin(r)
        const [cx, cy] = [a[1] ?? 0, a[2] ?? 0]
        n = gang(gang([1, 0, 0, 1, cx, cy], [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -cx, -cy])
        break
      }
      case 'skewX':
        n = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0]
        break
      case 'skewY':
        n = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0]
        break
    }
    m = gang(m, n)
  }
  return m
}

// --- Stil -----------------------------------------------------------------

/** Egenskapene som avgjør om noe blir gravert. Alle arves. */
type Stil = {
  fill: string
  'fill-rule': string
  'fill-opacity': string
  stroke: string
  opacity: string
  display: string
  visibility: string
}

const ARVET: Array<keyof Stil> = ['fill', 'fill-rule', 'fill-opacity', 'stroke', 'visibility']
const STARTSTIL: Stil = {
  fill: '#000',
  'fill-rule': 'nonzero',
  'fill-opacity': '1',
  stroke: 'none',
  opacity: '1',
  display: 'inline',
  visibility: 'visible',
}

/**
 * Enkle CSS-regler fra `<style>` – Illustrator skriver `.st0{fill:#fff}`,
 * Figma og Inkscape bruker oftere attributter. Bare klasse-, id- og
 * elementvelgere støttes; det dekker det eksportverktøyene lager.
 */
function lesStilark(doc: Document): Array<{ velger: string; deklarasjoner: Partial<Stil> }> {
  const regler: Array<{ velger: string; deklarasjoner: Partial<Stil> }> = []
  for (const el of Array.from(doc.getElementsByTagNameNS('*', 'style'))) {
    const css = (el.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
    const re = /([^{}]+)\{([^}]*)\}/g
    let treff: RegExpExecArray | null
    while ((treff = re.exec(css))) {
      const deklarasjoner = lesDeklarasjoner(treff[2])
      for (const velger of treff[1].split(',')) {
        const v = velger.trim()
        if (/^[.#]?[\w-]+$/.test(v)) regler.push({ velger: v, deklarasjoner })
      }
    }
  }
  return regler
}

function lesDeklarasjoner(tekst: string): Partial<Stil> {
  const ut: Partial<Stil> = {}
  for (const del of tekst.split(';')) {
    const i = del.indexOf(':')
    if (i < 0) continue
    const navn = del.slice(0, i).trim() as keyof Stil
    if (navn in STARTSTIL) ut[navn] = del.slice(i + 1).replace(/!important/, '').trim()
  }
  return ut
}

function stilFor(el: Element, arvet: Stil, stilark: ReturnType<typeof lesStilark>): Stil {
  const s: Stil = { ...STARTSTIL }
  for (const k of ARVET) s[k] = arvet[k]
  // Rekkefølgen følger CSS-presedensen: attributt < stilark < style="".
  for (const k of Object.keys(STARTSTIL) as Array<keyof Stil>) {
    const v = el.getAttribute(k)
    if (v != null && v !== 'inherit') s[k] = v.trim()
  }
  const klasser = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)
  const id = el.getAttribute('id')
  for (const r of stilark) {
    const passer =
      (r.velger.startsWith('.') && klasser.includes(r.velger.slice(1))) ||
      (r.velger.startsWith('#') && r.velger.slice(1) === id) ||
      r.velger === el.localName
    if (passer) Object.assign(s, r.deklarasjoner)
  }
  Object.assign(s, lesDeklarasjoner(el.getAttribute('style') ?? ''))
  return s
}

/** Lyshet 0–1, eller null for farger vi ikke kan lese (gradienter, currentColor). */
function lyshet(farge: string): number | null {
  const f = farge.trim().toLowerCase()
  const navngitt: Record<string, string> = { white: '#fff', black: '#000' }
  const hex = (navngitt[f] ?? f).match(/^#([0-9a-f]{3,8})$/)
  let rgb: number[] | null = null
  if (hex) {
    const h = hex[1]
    rgb =
      h.length <= 4
        ? [0, 1, 2].map((i) => parseInt(h[i] + h[i], 16))
        : [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
  } else {
    const m = f.match(/^rgba?\(([^)]+)\)/)
    if (m) rgb = m[1].split(/[\s,/]+/).slice(0, 3).map((v) => (v.endsWith('%') ? tall(v) * 2.55 : tall(v)))
  }
  if (!rgb || rgb.some((v) => !Number.isFinite(v))) return null
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
}

// --- Geometri -------------------------------------------------------------

/** Grunnformene som path-data, i elementets eget koordinatsystem. */
function formTilD(el: Element): string | null {
  const a = (n: string) => tall(el.getAttribute(n))
  switch (el.localName) {
    case 'path':
      return el.getAttribute('d')
    case 'rect': {
      const [x, y, w, h] = [a('x'), a('y'), a('width'), a('height')]
      if (w <= 0 || h <= 0) return null
      let rx = el.hasAttribute('rx') ? a('rx') : a('ry')
      let ry = el.hasAttribute('ry') ? a('ry') : rx
      rx = Math.min(Math.max(rx, 0), w / 2)
      ry = Math.min(Math.max(ry, 0), h / 2)
      if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`
      return (
        `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}` +
        `A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}` +
        `V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
      )
    }
    case 'circle':
    case 'ellipse': {
      const [cx, cy] = [a('cx'), a('cy')]
      const rx = el.localName === 'circle' ? a('r') : a('rx')
      const ry = el.localName === 'circle' ? a('r') : a('ry')
      if (rx <= 0 || ry <= 0) return null
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
    }
    case 'polygon':
    case 'polyline': {
      const p = (el.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number)
      if (p.length < 6 || p.some((v) => !Number.isFinite(v))) return null
      let d = `M${p[0]} ${p[1]}`
      for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`
      return d + 'Z'
    }
    default:
      return null
  }
}

interface Del {
  d: string
  minX: number
  minY: number
  maxX: number
  maxY: number
  hvit: boolean
  evenodd: boolean
  rektangel: boolean
}

/** Elementer som aldri tegnes direkte, eller bare via `<use>`. */
const HOPP_OVER = new Set([
  'defs', 'clipPath', 'mask', 'symbol', 'pattern', 'marker', 'metadata', 'title', 'desc', 'style',
  'linearGradient', 'radialGradient', 'filter', 'script', 'foreignObject', 'namedview',
])
const FORMER = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line'])

/**
 * Leser en opplastet SVG. Returnerer motivet og merknadene kunden bør se,
 * eller en feil som forklarer hva som må gjøres med fila.
 */
export async function lesEgetMotiv(fil: File): Promise<Lesresultat> {
  if (fil.size > MAKS_FILSTORRELSE) {
    return { ok: false, feil: 'Fila er større enn 2 MB. En logo eller tegning i SVG er vanligvis langt mindre – er det et bilde som er lagret som SVG?' }
  }
  const tekst = await fil.text()
  return lesSvgTekst(tekst, fil.name)
}

export function lesSvgTekst(tekst: string, filnavn: string): Lesresultat {
  if (!/<svg[\s>]/i.test(tekst)) {
    return { ok: false, feil: 'Dette ser ikke ut som en SVG-fil. Lagre eller eksporter motivet som SVG og prøv igjen.' }
  }
  const doc = new DOMParser().parseFromString(tekst, 'image/svg+xml')
  const rot = doc.documentElement
  if (doc.getElementsByTagName('parsererror').length || rot.localName !== 'svg') {
    return { ok: false, feil: 'Fila kunne ikke leses som SVG. Prøv å eksportere den på nytt fra tegneprogrammet.' }
  }
  if (doc.getElementsByTagNameNS('*', 'image').length) {
    return {
      ok: false,
      feil:
        'Fila inneholder et bilde (piksler), ikke en vektortegning – det er et bilde pakket inn i SVG. ' +
        'Laseren trenger linjer og flater. Bruk originalfila til logoen, eller vektoriser bildet først (f.eks. «Image Trace» i Illustrator eller «Trace Bitmap» i Inkscape).',
    }
  }

  const stilark = lesStilark(doc)
  const deler: Del[] = []
  const flagg = {
    tekst: false,
    strek: false,
    gradient: false,
    gjennomsiktig: false,
    klipp: false,
    farger: new Set<string>(),
    former: 0,
  }

  const besok = (el: Element, arvet: Stil, m: Matrise, dybde: number) => {
    if (dybde > 40 || flagg.former > MAKS_FORMER) return
    const navn = el.localName
    if (HOPP_OVER.has(navn)) return
    const stil = stilFor(el, arvet, stilark)
    if (stil.display === 'none') return
    if (el.hasAttribute('clip-path') || el.hasAttribute('mask')) flagg.klipp = true
    if (tall(stil.opacity, 1) < 0.99) flagg.gjennomsiktig = true

    let lokal = gang(m, lesTransform(el.getAttribute('transform')))

    if (navn === 'text') {
      flagg.tekst = true
      return
    }

    if (navn === 'use') {
      const ref = (el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '').replace(/^#/, '')
      const mal = ref ? doc.getElementById(ref) : null
      if (!mal || mal === el) return
      lokal = gang(lokal, [1, 0, 0, 1, tall(el.getAttribute('x')), tall(el.getAttribute('y'))])
      if (mal.localName === 'symbol') {
        for (const barn of Array.from(mal.children)) besok(barn, stil, lokal, dybde + 1)
      } else {
        besok(mal, stil, lokal, dybde + 1)
      }
      return
    }

    if (navn === 'svg' && el !== rot) {
      lokal = gang(lokal, [1, 0, 0, 1, tall(el.getAttribute('x')), tall(el.getAttribute('y'))])
    }

    if (FORMER.has(navn)) {
      flagg.former++
      if (stil.visibility === 'hidden') return
      const fill = stil.fill.toLowerCase()
      const fylt = fill !== 'none' && fill !== 'transparent' && navn !== 'line'
      if (!fylt) {
        if (stil.stroke !== 'none') flagg.strek = true
        return
      }
      if (fill.startsWith('url(')) flagg.gradient = true
      if (tall(stil['fill-opacity'], 1) < 0.99) flagg.gjennomsiktig = true
      const d = formTilD(el)
      if (!d) return
      let sti: SVGPathData
      try {
        sti = new SVGPathData(d)
          .toAbs()
          .normalizeHVZ(false, true, true)
          .normalizeST()
          .qtToC()
          .aToC()
          .matrix(...lokal)
      } catch {
        return
      }
      if (!sti.commands.length) return
      const b = sti.getBounds()
      if (![b.minX, b.minY, b.maxX, b.maxY].every(Number.isFinite)) return
      const l = lyshet(fill)
      const hvit = l !== null && l > 0.92
      // Fargen telles på lysheten, så «#000» og «black» er samme farge.
      if (!hvit && !fill.startsWith('url(')) flagg.farger.add(l === null ? fill : l.toFixed(3))
      deler.push({
        d: sti.encode(),
        minX: b.minX,
        minY: b.minY,
        maxX: b.maxX,
        maxY: b.maxY,
        hvit,
        evenodd: stil['fill-rule'] === 'evenodd',
        rektangel: navn === 'rect',
      })
      return
    }

    for (const barn of Array.from(el.children)) besok(barn, stil, lokal, dybde + 1)
  }

  besok(rot, STARTSTIL, IDENTITET, 0)

  if (flagg.former > MAKS_FORMER) {
    return {
      ok: false,
      feil: `Fila har over ${MAKS_FORMER.toLocaleString('nb-NO')} former – det er typisk et foto som er gjort om til vektor. Forenkle motivet og prøv igjen.`,
    }
  }

  const morke = deler.filter((d) => !d.hvit)
  if (!morke.length) {
    const grunn = flagg.tekst
      ? 'Teksten i fila er ikke gjort om til kurver. Marker teksten og velg «Create Outlines» (Illustrator) eller «Object to Path» (Inkscape), og lagre på nytt.'
      : flagg.strek
        ? 'Motivet består bare av streker uten fyll. Gjør strekene om til flater – «Outline Stroke» i Illustrator, «Stroke to Path» i Inkscape – og lagre på nytt.'
        : deler.length
          ? 'Alt i fila er hvitt. Laseren graverer det som har farge – gi motivet en mørk farge og lagre på nytt.'
          : 'Fant ingen flater å gravere i fila.'
    return { ok: false, feil: grunn }
  }

  /*
   * Hvite felt. Ligger et hvitt felt inne i en mørk flate, er det et «hull»
   * tegnet med hvit maling – typisk hvit tekst på et merke. Med evenodd-fyll
   * blir det et ekte hull i graveringen. Hvite felt utenfor de mørke (en hvit
   * bakgrunn) er usynlige og kastes.
   */
  const inni = (h: Del) =>
    morke.some((m) => h.minX >= m.minX - 0.01 && h.maxX <= m.maxX + 0.01 && h.minY >= m.minY - 0.01 && h.maxY <= m.maxY + 0.01)
  const hull = deler.filter((d) => d.hvit && inni(d))
  const kastet = deler.filter((d) => d.hvit && !inni(d)).length
  const brukt = deler.filter((d) => !d.hvit || hull.includes(d))
  const evenodd = hull.length > 0 || brukt.some((d) => d.evenodd)

  const minX = Math.min(...morke.map((d) => d.minX))
  const minY = Math.min(...morke.map((d) => d.minY))
  const maxX = Math.max(...morke.map((d) => d.maxX))
  const maxY = Math.max(...morke.map((d) => d.maxY))
  const w = maxX - minX
  const h = maxY - minY
  if (!(w > 0 && h > 0)) return { ok: false, feil: 'Motivet har ingen utstrekning – er fila tom?' }

  // Heldekkende mørk firkant bak resten: hele flaten blir gravert.
  const forste = morke[0]
  const bakgrunn =
    morke.length + hull.length > 1 &&
    forste.rektangel &&
    forste.maxX - forste.minX >= w * 0.97 &&
    forste.maxY - forste.minY >= h * 0.97

  const skala = (RUTE - 2 * LUFT) / Math.max(w, h)
  const dx = LUFT + (RUTE - 2 * LUFT - w * skala) / 2 - minX * skala
  const dy = LUFT + (RUTE - 2 * LUFT - h * skala) / 2 - minY * skala

  // Én desimal i et 100-rutenett er 1/1000 av motivet – under laserens punkt.
  const path = new SVGPathData(brukt.map((d) => d.d).join(' '))
    .matrix(skala, 0, 0, skala, dx, dy)
    .round(10)
    .encode()

  if (path.length > MAKS_PATH) {
    return {
      ok: false,
      feil: 'Motivet er for detaljert for nettleseren. Forenkle det (f.eks. «Simplify» i Illustrator eller «Forenkle» i Inkscape), eller send oss fila i meldingsfeltet når du bestiller.',
    }
  }

  const merknader: string[] = []
  if (bakgrunn)
    merknader.push('Motivet har en heldekkende bakgrunn, så hele flaten blir gravert. Er det ikke meningen, fjern bakgrunnen og last opp på nytt.')
  if (hull.length) merknader.push('Hvite felt inne i motivet er gjort om til hull – der blir det ikke gravert.')
  if (kastet) merknader.push('Hvit bakgrunn og hvite felt utenfor motivet er fjernet.')
  if (flagg.farger.size > 1) merknader.push('Fila har flere farger. Laseren graverer i én tone, så alle fargene blir like.')
  if (flagg.gradient) merknader.push('Fargeoverganger blir gravert som helt fylte flater.')
  if (flagg.gjennomsiktig) merknader.push('Halvgjennomsiktige felt blir gravert som helt fylte.')
  if (flagg.tekst) merknader.push('Tekst som ikke er gjort om til kurver er utelatt. Skriv den heller i Tekst-fanen, eller gjør den om til kurver i fila.')
  if (flagg.strek) merknader.push('Streker uten fyll er utelatt. Gjør dem om til flater i tegneprogrammet hvis de skal med.')
  if (flagg.klipp) merknader.push('Fila bruker maske eller beskjæring, som vi ikke tar med. Sjekk at motivet ser riktig ut.')

  return { ok: true, motiv: { navn: filnavn.slice(0, 120), path, evenodd }, merknader }
}
