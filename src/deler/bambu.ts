import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { FARGE, lokkVarenummer, varenummer, type AdapterConfig } from './slangeadapter'
import { innstillingerFor, UTSKRIFT, utskriftsraad } from './utskrift'
import type { AdapterModell, Legeme } from './slangeadapterGeometri'

/**
 * Utskriftsfil til Bambu Studio: 3MF etter kjernespesifikasjonen.
 *
 * 3MF og ikke STL fordi fila sier at målene er i millimeter, og fordi flere deler
 * kan ligge i samme fil, med varenummer og riktig antall. Skriveren tar én farge om
 * gangen, så svart adapter og grønne blindlokk får hver sin fil.
 * Skriver og filament velges i Bambu Studio. Resten av det delen trenger, ligger i
 * fila per del (`UTSKRIFT`). Bambu Studio bruker det når fila åpnes; importeres den
 * inn i et åpent prosjekt, nullstilles det.
 */

/** Byggeplata på P1S, og luft mellom delene. */
const PLATE = 256
const LUFT = 8
/** Kanter rundt et rør i utskriftsfila. Avviket fra en ekte sirkel er under 0,01 mm. */
export const SEGMENTER_UTSKRIFT = 192

interface Del { nr: string; legeme: Legeme; antall: number; innstillinger: Record<string, string> }

/** Snur en rett adapter eller et bend så den største enden står ned: støere, og mindre overheng. */
function storstNed({ kropp, munninger }: AdapterModell): Legeme {
  const [a, b] = munninger
  if (munninger.length !== 2 || b.radius <= a.radius + 0.5) return kropp
  // Dreier i xz-planet så retningen ut av ende 2 peker rett ned.
  const [rx, , rz] = b.retning
  const punkter = new Float32Array(kropp.punkter.length)
  let bunn = Infinity
  for (let i = 0; i < punkter.length; i += 3) {
    const x = kropp.punkter[i] - b.pos[0], z = kropp.punkter[i + 2] - b.pos[2]
    punkter[i] = -rz * x + rx * z
    punkter[i + 1] = kropp.punkter[i + 1]
    punkter[i + 2] = -rx * x - rz * z
    bunn = Math.min(bunn, punkter[i + 2])
  }
  return { punkter, trekanter: kropp.trekanter, bunn }
}

const innstillingsfil = (deler: Del[]) => [
  '<?xml version="1.0" encoding="UTF-8"?><config>',
  ...deler.map((d, i) => {
    const navn = `<metadata key="name" value="${d.nr}"/>`
    const valg = Object.entries(d.innstillinger).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join('')
    return `<object id="${i + 1}">${navn}${valg}<part id="${i + 1}" subtype="normal_part">${navn}</part></object>`
  }),
  '</config>',
].join('\n')

function grenser({ punkter }: Legeme) {
  const min = [Infinity, Infinity, Infinity]
  const maks = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < punkter.length; i++) {
    const k = i % 3
    min[k] = Math.min(min[k], punkter[i])
    maks[k] = Math.max(maks[k], punkter[i])
  }
  return { min, maks }
}

const tall = (n: number) => String(Number(n.toFixed(5)))

function objekt(id: number, { nr, legeme: { punkter: p, trekanter: t } }: Del): string {
  const ut: string[] = [`<object id="${id}" type="model" name="${nr}" partnumber="${nr}"><mesh><vertices>`]
  for (let i = 0; i < p.length; i += 3) ut.push(`<vertex x="${tall(p[i])}" y="${tall(p[i + 1])}" z="${tall(p[i + 2])}"/>`)
  ut.push('</vertices><triangles>')
  for (let i = 0; i < t.length; i += 3) ut.push(`<triangle v1="${t[i]}" v2="${t[i + 1]}" v3="${t[i + 2]}"/>`)
  ut.push('</triangles></mesh></object>')
  return ut.join('')
}

/** Delene i rader, midt på plata. Får ikke alt plass, blir resten liggende utenfor. */
function plasser(deler: Del[]): Array<{ id: number; x: number; y: number; z: number }> {
  const ut: Array<{ id: number; x: number; y: number; z: number }> = []
  let x = 0, y = 0, rad = 0, bredde = 0
  let id = 1
  deler.forEach((d) => {
    const { min, maks } = grenser(d.legeme)
    const b = maks[0] - min[0]
    const dybde = maks[1] - min[1]
    for (let n = 0; n < d.antall; n++) {
      if (x > 0 && x + b > PLATE - 2 * LUFT) { x = 0; y += rad + LUFT; rad = 0 }
      ut.push({ id: id++, x: x - min[0], y: y - min[1], z: -min[2] })
      x += b + LUFT
      bredde = Math.max(bredde, x - LUFT)
      rad = Math.max(rad, dybde)
    }
  })
  const flyttY = Math.max(LUFT, (PLATE - y - rad) / 2)
  return ut.map((p) => ({ ...p, x: p.x + (PLATE - bredde) / 2, y: p.y + flyttY }))
}

function adapterDeler(c: AdapterConfig, modell: AdapterModell): Del[] {
  return [{
    nr: varenummer(c),
    legeme: storstNed(modell),
    antall: c.antall,
    innstillinger: innstillingerFor(c),
  }]
}

/** Like lokk er samme vare og telles sammen. */
function lokkDeler(c: AdapterConfig, modell: AdapterModell): Del[] {
  const deler: Del[] = []
  for (const l of modell.lokk) {
    const nr = lokkVarenummer(c, l.id)
    const fins = deler.find((d) => d.nr === nr)
    if (fins) fins.antall += c.antall
    else deler.push({ nr, legeme: l.legeme, antall: c.antall, innstillinger: UTSKRIFT })
  }
  return deler
}

export type Utskriftsdel = 'adapter' | 'lokk'

export function til3mf(c: AdapterConfig, modell: AdapterModell, hva: Utskriftsdel = 'adapter'): Uint8Array {
  const deler = hva === 'lokk' ? lokkDeler(c, modell) : adapterDeler(c, modell)
  // Ett objekt per eksemplar: Bambu Studio gir ellers kopiene filnavnet i stedet for varenummeret.
  const eksemplarer = deler.flatMap((d) => Array.from({ length: d.antall }, () => d))
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="nb-NO" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `<metadata name="Title">${deler[0].nr}</metadata><metadata name="Designer">Minio</metadata><metadata name="Description">Farge: ${FARGE[hva === 'lokk' ? 'tilbehor' : 'adapter'].navn}. ${utskriftsraad(c)}</metadata>`,
    '<resources>',
    ...eksemplarer.map((d, i) => objekt(i + 1, d)),
    '</resources><build>',
    ...plasser(deler).map((p) => `<item objectid="${p.id}" transform="1 0 0 0 1 0 0 0 1 ${tall(p.x)} ${tall(p.y)} ${tall(p.z)}"/>`),
    '</build></model>',
  ].join('\n')
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(xml),
    'Metadata/model_settings.config': strToU8(innstillingsfil(eksemplarer)),
  })
}

/** Bygger delene på nytt i full oppløsning. */
export async function lagBambuFil(c: AdapterConfig, hva: Utskriftsdel = 'adapter'): Promise<File> {
  const [{ hentMotor }, { byggAdapter }] = await Promise.all([import('./useAdapter'), import('./slangeadapterGeometri')])
  const modell = byggAdapter(await hentMotor(), c, { segmenter: SEGMENTER_UTSKRIFT, rens: true })
  const navn = `${varenummer(c)}${hva === 'lokk' ? '_lokk-GN' : ''}${c.antall > 1 ? `_x${c.antall}` : ''}.3mf`
  return new File([til3mf(c, modell, hva) as Uint8Array<ArrayBuffer>], navn, { type: 'model/3mf' })
}

export function lastNedFil(fil: File): void {
  const url = URL.createObjectURL(fil)
  const a = document.createElement('a')
  a.href = url
  a.download = fil.name
  a.click()
  // iPhone spør først om fila skal lastes ned, så lenken må leve en stund.
  setTimeout(() => URL.revokeObjectURL(url), 120_000)
}
