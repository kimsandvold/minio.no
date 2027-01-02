import { jsPDF } from 'jspdf'
import { company } from '../data/company'
import { tegnBilder } from './adapterMesh'
import {
  ender, endeNavn, FARGE, lokkListe, mm, PASSFORM, retningFor, SIDEUTLOP, SLANGEADAPTER_STI, vinkelFor, stigningFor, STUSS, TETTHET, typeNavn, varenummer, VEGG,
  type AdapterConfig, type EndeId,
} from './slangeadapter'
import { byggAdapter, ferdigeMaal, PLATE, type AdapterModell, type Legeme } from './slangeadapterGeometri'
import { hentMotor } from './useAdapter'

/**
 * Produktarket: én A4-side per adapter med bilde, måltegning, mål, montering og bruk.
 * Alt regnes ut av valgene og modellen, så arket alltid stemmer med delen som lages.
 */

type Punkt = [number, number]
const BLEKK = '#1f2329', DUS = '#646b77', LINJE = '#d5d8de', AKSENT = '#bf4b1c'
const VENSTRE = 18, HOYRE = 192, BREDDE = HOYRE - VENSTRE

/** Snittet gjennom midten (y = 0) som lukkede omriss i x og z. */
export function snitt({ punkter: p, trekanter: t }: Legeme): Punkt[][] {
  // Bittelitt ved siden av midten: der ligger det hjørner, og de ville gitt tvetydige kutt.
  const Y = 0.013
  const antall = p.length / 3
  const kutt = new Map<number, Punkt>()
  const naboer = new Map<number, number[]>()
  for (let i = 0; i < t.length; i += 3) {
    const par: number[] = []
    for (let k = 0; k < 3; k++) {
      const a = Math.min(t[i + k], t[i + ((k + 1) % 3)]), b = Math.max(t[i + k], t[i + ((k + 1) % 3)])
      const ya = p[a * 3 + 1] - Y, yb = p[b * 3 + 1] - Y
      if (ya < 0 === yb < 0) continue
      const n = a * antall + b
      const u = ya / (ya - yb)
      kutt.set(n, [p[a * 3] + u * (p[b * 3] - p[a * 3]), p[a * 3 + 2] + u * (p[b * 3 + 2] - p[a * 3 + 2])])
      par.push(n)
    }
    if (par.length === 2) for (const [x, y] of [par, [par[1], par[0]]]) naboer.set(x, [...(naboer.get(x) ?? []), y])
  }
  const ut: Punkt[][] = []
  const brukt = new Set<number>()
  for (const start of kutt.keys()) {
    const ring: Punkt[] = []
    for (let n: number | undefined = start; n !== undefined && !brukt.has(n); n = naboer.get(n)?.find((m) => !brukt.has(m))) {
      brukt.add(n)
      ring.push(kutt.get(n)!)
    }
    if (ring.length > 2) ut.push(ring)
  }
  return ut
}

// Bare tegn som finnes i PDF-ens innebygde skrift. Navnene skriver kunden selv.
const ren = (s: string) => s.replace(/\u202f/g, '\u00a0').replace(/[^\u0020-\u00ff–—’…]/g, '?')
const tall = (n: number) => n.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const storForbokstav = (s: string) => s[0].toUpperCase() + s.slice(1)

const maalemaate = { utenpaa: 'utvendig', inni: 'innvendig', gjenger: 'utenpå rillene' } as const
/** Siden av adapteren som møter kundens del. */
const flate = (c: AdapterConfig, id: EndeId) => (c[id].side === 'inni' ? 'utvendig' : 'innvendig')

function ferdigTekst(c: AdapterConfig, id: EndeId): string {
  const { munn, rot } = ferdigeMaal(c, id)
  const [lav, hoy] = [munn, rot].sort((a, b) => a - b)
  const d = hoy - lav < 0.05 ? tall(hoy) : `${tall(lav)}–${tall(hoy)}`
  return `${storForbokstav(flate(c, id))} ${d} mm${c[id].side === 'gjenger' ? `, ${retningFor(c[id]) === 'venstre' ? 'venstre' : 'høyre'}gjenger ${mm(stigningFor(c[id]))}` : ''}`
}

function montering(c: AdapterConfig): string[] {
  const sider = ender(c).map((id) => c[id])
  const ut: string[] = []
  if (c.type === 'flens') {
    ut.push(
      `Lag et hull på ${Math.ceil(ferdigeMaal(c, 'a').lop)} mm i bordet eller kassen.`,
      `Skru plata fast med fire senkeskruer på 4 mm. Hullene er ${mm(PLATE.skrue * 2)} og forsenket.`,
    )
  }
  if (sider.some((e) => e.side !== 'gjenger')) ut.push(`Skyv delene sammen med en liten vridning til de sitter, høyst ${STUSS}\u00a0mm. Stussen er svakt konisk og strammer underveis.`)
  const skrus = ender(c).filter((id) => c[id].side === 'gjenger')
  const retninger = [...new Set(skrus.map((id) => retningFor(c[id])))]
  for (const r of retninger) {
    const hvor = retninger.length > 1 ? `${skrus.filter((id) => retningFor(c[id]) === r).map((id) => endeNavn(c, id)).join(' og ')}: skru` : 'Skru'
    ut.push(`${hvor} slangen inn ${r === 'venstre' ? 'mot' : 'med'} klokka til den stopper.`)
  }
  if (c.type === 'fordeler') ut.push(lokkListe(c).length ? 'Sett blindlokk på utløpene du ikke bruker, så beholder du suget.' : 'Steng utløpene du ikke bruker, så beholder du suget.')
  ut.push('Start støvsugeren først, og kjenn etter at det ikke lekker i skjøtene.')
  return ut
}

const BRUK = [
  'For spon og støv fra trearbeid.',
  'Ikke til gnister, varm aske, væske eller trykkluft.',
  'Plasten er ikke antistatisk.',
  'Trekk ut støpselet eller ta ut batteriet før du setter på eller tar av adapteren.',
  'Hold den unna sterk varme, som ovner og varmepistol.',
  'Bytt den hvis den sprekker.',
]

/** Største tekststørrelse som får plass på bredden. */
function tilpass(d: jsPDF, tekst: string, bredde: number, str: number) {
  d.setFontSize(str)
  const b = d.getTextWidth(tekst)
  if (b > bredde) d.setFontSize((str * bredde * 0.98) / b)
}

function tegning(d: jsPDF, c: AdapterConfig, modell: AdapterModell, x0: number, y0: number, b: number, h: number) {
  const ringer = snitt(modell.kropp)
  const alle = ringer.flat()
  const xs = alle.map((p) => p[0]), zs = alle.map((p) => p[1])
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  // Plass til måltallene rundt.
  const MARG = 15
  const maalestokk = [1, 1.5, 2, 2.5, 3, 4, 5].find((m) => (maxX - minX) / m <= b - 2 * MARG && (maxZ - minZ) / m <= h - 2 * MARG) ?? 6
  const s = 1 / maalestokk
  const px = (x: number) => x0 + b / 2 + (x - (minX + maxX) / 2) * s
  const py = (z: number) => y0 + h / 2 - (z - (minZ + maxZ) / 2) * s
  d.setLineWidth(0.2).setDrawColor(BLEKK).setFillColor('#c9cdd4')
  for (const r of ringer) {
    r.forEach(([x, z], i) => (i ? d.lineTo(px(x), py(z)) : d.moveTo(px(x), py(z))))
    d.close()
  }
  d.fillStrokeEvenOdd()

  d.setFont('helvetica', 'normal').setFontSize(7.5)
  // Utløpene som peker mot eller fra den som ser, er ikke med i snittet. Målene deres står i tabellen.
  for (const m of modell.munninger.filter((x) => Math.abs(x.pos[1]) < 0.01)) {
    const r = ferdigeMaal(c, m.id).munn / 2
    const [ux, uz] = [m.retning[0], m.retning[2]]
    const AVST = 5
    // Hjelpelinjer ut fra munningen, og mållinja mellom dem.
    const punkt = (side: number, ut: number): Punkt => [px(m.pos[0] + uz * r * side) + ux * ut, py(m.pos[2] - ux * r * side) - uz * ut]
    d.setLineWidth(0.12).setDrawColor(AKSENT)
    for (const side of [-1, 1]) d.line(...punkt(side, 0.8), ...punkt(side, AVST + 1.2))
    const [a, e] = [punkt(-1, AVST), punkt(1, AVST)]
    d.line(...a, ...e)
    d.setFillColor(AKSENT)
    const len = Math.hypot(e[0] - a[0], e[1] - a[1]), lx = (e[0] - a[0]) / len, ly = (e[1] - a[1]) / len
    for (const [q, f] of [[a, 1], [e, -1]] as const) d.triangle(q[0], q[1], q[0] + f * lx * 1.8 - ly * 0.55, q[1] + f * ly * 1.8 + lx * 0.55, q[0] + f * lx * 1.8 + ly * 0.55, q[1] + f * ly * 1.8 - lx * 0.55, 'F')
    const t = punkt(0, AVST + 2)
    // Teksten står vannrett, så på skrå og sideveis må den skyves lenger ut.
    const tekst = ren(`Ø ${tall(r * 2)}`)
    const bt = d.getTextWidth(tekst)
    d.setTextColor(BLEKK)
    d.text(tekst, Math.min(x0 + b - bt, Math.max(x0, t[0] + ux * (bt / 2) - bt / 2)), t[1] + 0.95 - uz * 1.2)
    d.setTextColor(DUS)
    const navn = ren(endeNavn(c, m.id))
    const bn = d.getTextWidth(navn)
    d.text(navn, Math.min(x0 + b - bn, Math.max(x0, t[0] + ux * (bn / 2) - bn / 2)), t[1] + 0.95 - uz * 1.2 + (uz > 0.1 ? -3.3 : 3.3))
  }
  d.setTextColor(DUS).setFontSize(7.5)
  const utenfor = [c.d.paa && 'Side B peker mot deg', c.f.paa && 'side D peker bort'].filter(Boolean).join(', ')
  if (c.type === 'fordeler' && utenfor) d.text(ren(`${storForbokstav(utenfor)}. De er ikke med i snittet.`.replace(/^([^,]*)\. De er/, '$1. Den er')), x0 + b / 2, y0 + h + 6.2, { align: 'center' })
  d.text(ren(`Snitt gjennom midten. Målestokk 1:${String(maalestokk).replace('.', ',')} på A4. Mål ytterst i åpningen.`), x0 + b / 2, y0 + h + 3, { align: 'center' })
}

function side(d: jsPDF, c: AdapterConfig, modell: AdapterModell, bilde: string | null, logo: { data: string; forhold: number } | null) {
  const nr = varenummer(c)
  const id = ender(c)
  const tekst = (t: string, x: number, y: number, str = 9.5, farge = BLEKK, fet = false) => d.setFont('helvetica', fet ? 'bold' : 'normal').setFontSize(str).setTextColor(farge).text(ren(t), x, y)
  /** Flere linjer. Gir y under teksten. */
  const avsnitt = (t: string, x: number, y: number, b: number, str = 9, farge = BLEKK) => {
    d.setFont('helvetica', 'normal').setFontSize(str).setTextColor(farge)
    const l = d.splitTextToSize(ren(t), b) as string[]
    const hoyde = str * 0.47
    l.forEach((rad, i) => d.text(rad, x, y + i * hoyde))
    return y + l.length * hoyde
  }
  const strek = (y: number) => d.setDrawColor(LINJE).setLineWidth(0.2).line(VENSTRE, y, HOYRE, y)

  // Topp
  if (logo) d.addImage(logo.data, 'PNG', VENSTRE, 13.5, 30, 30 / logo.forhold, 'logo')
  else tekst('Minio', VENSTRE, 19, 15, BLEKK, true)
  d.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(DUS).text('Produktark', HOYRE, 18.5, { align: 'right' })
  strek(25)

  const [inn, ...ut] = id.map((e) => tall(c[e].d).replace(',0', ''))
  const tittel = ren(`${typeNavn(c)}, ${inn}${ut.length ? ` til ${ut.join(' + ')}` : ''} mm`)
  d.setFont('helvetica', 'bold')
  tilpass(d, tittel, BREDDE, 20)
  d.setTextColor(BLEKK).text(tittel, VENSTRE, 37)
  tekst(`Varenr. ${nr}`, VENSTRE, 44, 11, AKSENT, true)
  const navn = [...new Set(id.map((e) => c[e].navn).filter(Boolean))].join(' – ')
  if (navn) {
    d.setFont('helvetica', 'normal')
    tilpass(d, ren(`Til ${navn}`), BREDDE, 10)
    d.setTextColor(DUS).text(ren(`Til ${navn}`), VENSTRE, 50)
  }

  // Bilde og tegning
  const Y = 53, H = 77 - Math.max(0, id.length - 4) * 6.2, HALV = BREDDE / 2 - 3
  if (bilde) d.addImage(bilde, 'JPEG', VENSTRE + (HALV - (H * 1000) / 917) / 2, Y, (H * 1000) / 917, H)
  tegning(d, c, modell, bilde ? VENSTRE + HALV + 6 : VENSTRE, Y, bilde ? HALV : BREDDE, H)

  // Endene
  let y = Y + H + 10
  const kol = [VENSTRE, 42, 101, 129]
  const rad = (celler: string[], hode = false) => {
    celler.forEach((t, i) => {
      d.setFont('helvetica', hode || i === 0 ? 'bold' : 'normal')
      tilpass(d, ren(t), (kol[i + 1] ?? HOYRE) - kol[i] - 2, hode ? 8 : 9)
      d.setTextColor(hode ? DUS : BLEKK).text(ren(t), kol[i], y)
    })
    strek(y + 2)
    y += 6.2
  }
  rad(['Ende', 'Ditt mål', 'Kobles', 'Ferdig mål på adapteren'], true)
  for (const e of id) rad([`${endeNavn(c, e)}${c.type === 'fordeler' && SIDEUTLOP.includes(e) ? `, ${vinkelFor(c[e])}°` : ''}`, `${mm(c[e].d)} ${maalemaate[c[e].side]}`, { utenpaa: 'Går utenpå', inni: 'Går inni', gjenger: 'Skrus på slange' }[c[e].side], ferdigTekst(c, e)])

  // Fakta
  const lokk = lokkListe({ ...c, antall: 1 })
  const fakta: Array<[string, string]> = [
    ['Ytre mål', `${modell.maal.map((n) => Math.ceil(n)).join(' × ')} mm`],
    ['Trangeste løp', `Ø ${mm(Math.round(Math.min(...id.map((e) => ferdigeMaal(c, e).lop)) * 10) / 10)}`],
    ['Veggtykkelse', mm(VEGG)],
    ['Passform', PASSFORM[c.passform].navn],
    ['Materiale', `PETG, ${FARGE.adapter.navn}`],
    ['Vekt', `ca. ${Math.round((modell.volum / 1000) * TETTHET)} g${lokk.length ? ' med lokk' : ''}`],
  ]
  y += 2
  fakta.forEach(([n, v], i) => {
    const x = VENSTRE + (i % 3) * (BREDDE / 3), yy = y + Math.floor(i / 3) * 10
    tekst(n, x, yy, 8, DUS)
    tekst(v, x, yy + 4.3, 9.5)
  })
  y += 21
  if (lokk.length) {
    y = avsnitt(`Blindlokk i grønt: ${lokk.map((l) => `${l.antall} × ${l.nr}`).join(', ')}`, VENSTRE, y, BREDDE) + 2
  }
  strek(y - 1)
  y += 6

  // Montering og bruk
  const spalte = (tittel: string, punkter: string[], x: number, nummer: boolean) => {
    tekst(tittel, x, y, 11, BLEKK, true)
    let yy = y + 6
    punkter.forEach((p, i) => {
      tekst(nummer ? `${i + 1}.` : '–', x, yy, 9, AKSENT, nummer)
      yy = avsnitt(p, x + 5, yy, BREDDE / 2 - 10) + 1.3
    })
    return yy
  }
  const slutt = Math.max(spalte('Slik setter du den på', montering(c), VENSTRE, true), spalte('Bruk og sikkerhet', BRUK, VENSTRE + BREDDE / 2 + 3, false))

  // Bestille flere. Lenken bygges av varenummeret, så den virker uansett hvem som får arket.
  y = Math.max(slutt + 2, 256)
  d.setFillColor('#f3f4f6').roundedRect(VENSTRE, y, BREDDE, 17, 3, 3, 'F')
  tekst('Trenger du flere?', VENSTRE + 5, y + 6.5, 10, BLEKK, true)
  const lenke = `${company.site}${SLANGEADAPTER_STI}?nr=${nr}`
  d.setFont('helvetica', 'normal')
  tilpass(d, lenke, BREDDE - 10, 9)
  d.setTextColor(AKSENT).textWithLink(lenke, VENSTRE + 5, y + 12, { url: `https://${lenke}` })

  avsnitt('Stemmer ikke adapteren med målene på dette arket, lager vi en ny uten kostnad.', VENSTRE, 280, BREDDE, 8.5)
  avsnitt(`Produsert av ${company.legalName}, org.nr. ${company.orgNr}, ${company.address}, ${company.postal}. ${company.emailUser}@${company.emailDomain}`, VENSTRE, 285, BREDDE, 8, DUS)
}

async function hentLogo(): Promise<{ data: string; forhold: number } | null> {
  try {
    const { hentLogo } = await import('../designer/pdf')
    return await hentLogo()
  } catch {
    return null
  }
}

/** Én side per type adapter. Antallet er ikke med: arket beskriver varen, ikke ordren. */
export async function lagProduktark(deler: AdapterConfig[]): Promise<File> {
  const [motor, logo] = await Promise.all([hentMotor(), hentLogo()])
  const modeller = deler.map((c) => byggAdapter(motor, c))
  const bilder = tegnBilder(modeller, 1000, 917)
  const d = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  deler.forEach((c, i) => {
    if (i) d.addPage()
    side(d, c, modeller[i], bilder[i], logo)
  })
  const nr = deler.map(varenummer)
  d.setProperties({ title: `Produktark ${nr.join(', ')}`, subject: 'Slangeadapter til støvavsug', author: company.brand, creator: company.site })
  d.setLanguage('nb-NO' as Parameters<typeof d.setLanguage>[0])
  return new File([d.output('blob')], deler.length === 1 ? `Produktark_${nr[0]}.pdf` : `Produktark_${deler.length}-adaptere.pdf`, { type: 'application/pdf' })
}
