import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { erLokk, type Linje } from './lager'
import { ender, endekode, FARGE, iDag, lokkListe, lokkVarenummer, varenummer, type AdapterConfig } from './slangeadapter'
import { innstillingerFor, lesMateriale, UTSKRIFT, UTSKRIFTSRAAD, type Materiale } from './utskrift'
import prosjekt from './bambuProsjekt.json'
import type { AdapterModell, Legeme } from './slangeadapterGeometri'

/**
 * Utskriftsfil til Bambu Studio: 3MF etter kjernespesifikasjonen.
 *
 * 3MF og ikke STL fordi fila sier at målene er i millimeter, og fordi flere deler
 * kan ligge i samme fil, med varenummer og riktig antall. Skriveren tar én farge om
 * gangen, så svart adapter og grønne blindlokk får hver sin fil.
 * Det delen trenger, ligger i fila per del (`UTSKRIFT`). Bambu Studio forkaster det
 * hvis fila mangler et fullstendig oppsett for skriver og filament, også når den åpnes
 * som prosjekt. Derfor følger P1S-oppsettet med (`bambuProsjekt.json`, hentet fra Bambu
 * Studios egne profiler). Importeres fila inn i et åpent prosjekt, nullstilles alt likevel.
 */

/** Byggeplata på P1S. */
const PLATE = 256
/** Mellom delene: kanten på 8 mm rundt hver av dem, og litt til, så de kommer løse fra hverandre. */
const MELLOM = 18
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

const innstillingsfil = (deler: Del[], plassering: Plass[]) => [
  '<?xml version="1.0" encoding="UTF-8"?><config>',
  ...deler.map((d, i) => {
    const navn = `<metadata key="name" value="${d.nr}"/>`
    const valg = Object.entries(d.innstillinger).map(([k, v]) => `<metadata key="${k}" value="${v}"/>`).join('')
    return `<object id="${i + 1}">${navn}${valg}<part id="${i + 1}" subtype="normal_part">${navn}</part></object>`
  }),
  ...Array.from({ length: antallPlater(plassering) }, (_, plate) => {
    const paa = plassering.map((p, i) => (p.plate === plate
      ? `<model_instance><metadata key="object_id" value="${i + 1}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${i + 1}"/></model_instance>` : '')).join('')
    return `<plate><metadata key="plater_id" value="${plate + 1}"/><metadata key="plater_name" value=""/><metadata key="locked" value="false"/>${paa}</plate>`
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

/** Skriveren kan ikke bruke hjørnet foran til venstre (18 × 28 mm), så radene holder seg unna sidene. */
const RADBREDDE = 204
const RADHOYDE = 236

interface Plass { x: number; y: number; z: number; plate: number }
const antallPlater = (p: Plass[]) => Math.max(...p.map((q) => q.plate)) + 1

/**
 * Delene i rader, midt på plata. Får ikke alt plass, går resten på flere plater. De
 * ligger der Bambu Studio selv legger dem: i et rutenett, med 20 % luft mellom.
 */
function plasser(eksemplarer: Del[]): Plass[] {
  type Rad = { deler: Array<{ i: number; min: number[]; b: number }>; bredde: number; dybde: number }
  const plater: Rad[][] = [[]]
  const hoyde = (rader: Rad[]) => rader.reduce((h, r) => h + r.dybde + MELLOM, -MELLOM)
  // De dypeste først: da blir radene jevne og det går flere på plata.
  const maal = eksemplarer
    .map((d, i) => { const { min, maks } = grenser(d.legeme); return { i, min, b: maks[0] - min[0], dybde: maks[1] - min[1] } })
    .sort((p, q) => q.dybde - p.dybde || q.b - p.b || p.i - q.i)
  for (const m of maal) {
    const ledig = plater.flat().find((r) => r.bredde + MELLOM + m.b <= RADBREDDE && m.dybde <= r.dybde)
    if (ledig) { ledig.deler.push(m); ledig.bredde += MELLOM + m.b; continue }
    const rad: Rad = { deler: [m], bredde: m.b, dybde: m.dybde }
    const plate = plater.find((p) => p.length === 0 || hoyde([...p, rad]) <= RADHOYDE)
    if (plate) plate.push(rad)
    else plater.push([rad])
  }
  const ut: Plass[] = []
  const kolonner = Math.ceil(Math.sqrt(plater.length))
  plater.forEach((rader, plate) => {
    let y = (PLATE - hoyde(rader)) / 2 - Math.floor(plate / kolonner) * PLATE * 1.2
    for (const r of rader) {
      let x = (plate % kolonner) * PLATE * 1.2 + (PLATE - r.bredde) / 2
      for (const { i, min, b } of r.deler) {
        ut[i] = { x: x - min[0], y: y - min[1], z: -min[2], plate }
        x += b + MELLOM
      }
      y += r.dybde + MELLOM
    }
  })
  return ut
}

/** `deler` har ett innslag per varenummer. Alle har samme farge. */
export function til3mf(deler: Del[], farge: string, materiale: Materiale): { data: Uint8Array; plater: number } {
  // Ett objekt per eksemplar: Bambu Studio gir ellers kopiene filnavnet i stedet for varenummeret.
  const eksemplarer = deler.flatMap((d) => Array.from({ length: d.antall }, () => d))
  const plassering = plasser(eksemplarer)
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="nb-NO" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">',
    // Uten denne leser ikke Bambu Studio oppsettet i fila.
    `<metadata name="Application">BambuStudio-${prosjekt.felles.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata>`,
    `<metadata name="Title">${deler.map((d) => d.nr).join(', ')}</metadata><metadata name="Designer">Minio</metadata><metadata name="Description">Farge: ${farge}. ${UTSKRIFTSRAAD}</metadata>`,
    '<resources>',
    ...eksemplarer.map((d, i) => objekt(i + 1, d)),
    '</resources><build>',
    ...plassering.map((p, i) => `<item objectid="${i + 1}" transform="1 0 0 0 1 0 0 0 1 ${tall(p.x)} ${tall(p.y)} ${tall(p.z)}"/>`),
    '</build></model>',
  ].join('\n')
  const data = zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(xml),
    'Metadata/project_settings.config': strToU8(JSON.stringify({ ...prosjekt.felles, ...prosjekt[materiale], filament_colour: [farge === FARGE.adapter.navn ? '#1F1F1F' : '#00AE42'] })),
    'Metadata/model_settings.config': strToU8(innstillingsfil(eksemplarer, plassering)),
  })
  return { data, plater: antallPlater(plassering) }
}

export type Utskriftsdel = 'adapter' | 'lokk'
export interface Utskriftsfil { fil: File; plater: number }

/**
 * Én fil med alt i samme farge. `jobb` sier hvor mange av hvert varenummer som skal
 * skrives ut; `deler` er adapterne de hører til. Alt bygges på nytt i full oppløsning.
 */
export async function lagBambuFil(deler: AdapterConfig[], jobb: Linje[], hva: Utskriftsdel, merke = ''): Promise<Utskriftsfil> {
  const [{ hentMotor }, { byggAdapter }] = await Promise.all([import('./useAdapter'), import('./slangeadapterGeometri')])
  const motor = await hentMotor()
  const ut = samleDeler(deler, jobb, hva, (c) => byggAdapter(motor, c, { segmenter: SEGMENTER_UTSKRIFT, rens: true }))
  const sum = ut.reduce((n, d) => n + d.antall, 0)
  const farge = FARGE[hva === 'lokk' ? 'tilbehor' : 'adapter'].navn
  const navn = ut.length === 1 ? `${ut[0].nr}${sum > 1 ? `_x${sum}` : ''}` : `Minio_${farge.replace('ø', 'o')}_${sum}-deler${merke && `_${merke}`}`
  const { data, plater } = til3mf(ut, farge, lesMateriale())
  return { fil: new File([data as Uint8Array<ArrayBuffer>], `${navn}.3mf`, { type: 'model/3mf' }), plater }
}

/** Tre korte ringer per mål: stram, normal og løs. Går fort å skrive ut, og viser hvilken passform som er riktig. */
export async function lagPassprove(c: AdapterConfig): Promise<File> {
  const [{ hentMotor }, { byggPassprover }] = await Promise.all([import('./useAdapter'), import('./slangeadapterGeometri')])
  const motor = await hentMotor()
  const maal = [...new Map(ender(c).map((id) => [endekode(c[id]), c[id]]))]
  const deler = maal.flatMap(([, e]) => byggPassprover(motor, e, SEGMENTER_UTSKRIFT).map((p): Del => ({ ...p, antall: 1, innstillinger: UTSKRIFT })))
  const { data } = til3mf(deler, FARGE.adapter.navn, lesMateriale())
  return new File([data as Uint8Array<ArrayBuffer>], `Passprove_${maal.map(([k]) => k).join('_')}.3mf`, { type: 'model/3mf' })
}

/** Finner formen til hvert varenummer i jobben, og bygger hver adapter bare én gang. */
export function samleDeler(deler: AdapterConfig[], jobb: Linje[], hva: Utskriftsdel, bygg: (c: AdapterConfig) => AdapterModell): Del[] {
  const igjen = new Map(jobb.filter((l) => erLokk(l.nr) === (hva === 'lokk')).map((l) => [iDag(l.nr), l.antall])) // en eldre ordre skrives ut med dagens passform
  const ut: Del[] = []
  const ta = (nr: string, lag: () => Omit<Del, 'nr' | 'antall'>) => {
    const antall = igjen.get(nr)
    if (!antall) return
    igjen.delete(nr)
    ut.push({ nr, antall, ...lag() })
  }
  for (const c of deler) {
    if (hva === 'adapter') ta(varenummer(c), () => ({ legeme: storstNed(bygg(c)), innstillinger: innstillingerFor(c) }))
    else if (lokkListe(c).some((l) => igjen.has(l.nr))) for (const l of bygg(c).lokk) ta(lokkVarenummer(c, l.id), () => ({ legeme: l.legeme, innstillinger: UTSKRIFT }))
  }
  if (igjen.size) throw new Error(`Mangler formen til ${[...igjen.keys()].join(', ')}`)
  return ut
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
