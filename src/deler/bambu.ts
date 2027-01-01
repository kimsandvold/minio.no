import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { lokkVarenummer, varenummer, type AdapterConfig } from './slangeadapter'
import type { AdapterModell, Legeme } from './slangeadapterGeometri'

/**
 * Utskriftsfil til Bambu Studio: 3MF etter kjernespesifikasjonen.
 *
 * 3MF og ikke STL fordi fila sier at målene er i millimeter, og fordi alle
 * delene i bestillingen kan ligge i samme fil, med varenummer og riktig antall.
 * Innstillinger for skriver og filament er ikke med – de velges i Bambu Studio.
 */

/** Byggeplata på P1S, og luft mellom delene. */
const PLATE = 256
const LUFT = 8
/** Kanter rundt et rør i utskriftsfila. Avviket fra en ekte sirkel er under 0,01 mm. */
export const SEGMENTER_UTSKRIFT = 192

interface Del { nr: string; legeme: Legeme; antall: number }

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

export function til3mf(c: AdapterConfig, modell: AdapterModell): Uint8Array {
  // Like lokk er samme vare og telles sammen.
  const deler: Del[] = [{ nr: varenummer(c), legeme: modell.kropp, antall: c.antall }]
  for (const l of modell.lokk) {
    const nr = lokkVarenummer(c, l.id)
    const fins = deler.find((d) => d.nr === nr)
    if (fins) fins.antall += c.antall
    else deler.push({ nr, legeme: l.legeme, antall: c.antall })
  }
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="nb-NO" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `<metadata name="Title">${varenummer(c)}</metadata><metadata name="Designer">Minio</metadata>`,
    '<resources>',
    // Ett objekt per eksemplar: Bambu Studio gir ellers kopiene filnavnet i stedet for varenummeret.
    ...deler.flatMap((d) => Array.from({ length: d.antall }, () => d)).map((d, i) => objekt(i + 1, d)),
    '</resources><build>',
    ...plasser(deler).map((p) => `<item objectid="${p.id}" transform="1 0 0 0 1 0 0 0 1 ${tall(p.x)} ${tall(p.y)} ${tall(p.z)}"/>`),
    '</build></model>',
  ].join('\n')
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(xml),
  })
}

/** Bygger delene på nytt i full oppløsning. */
export async function lagBambuFil(c: AdapterConfig): Promise<File> {
  const [{ hentMotor }, { byggAdapter }] = await Promise.all([import('./useAdapter'), import('./slangeadapterGeometri')])
  const modell = byggAdapter(await hentMotor(), c, { segmenter: SEGMENTER_UTSKRIFT })
  const navn = `${varenummer(c)}${c.antall > 1 ? `_x${c.antall}` : ''}.3mf`
  return new File([til3mf(c, modell) as Uint8Array<ArrayBuffer>], navn, { type: 'model/3mf' })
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
