/**
 * Kappeplan – hvilke standardlengder du bør kjøpe, og hva du kapper av hver.
 *
 * Norsk trelast selges i lengder med 30 cm sprang (typisk 2,4–5,4 m, enkelte
 * dimensjoner til 6,0 m). Delene pakkes med «best fit decreasing» og
 * sagsnitt-tillegg, og hver planke krympes til korteste lengde som rommer
 * kappene. Gir et konkret innkjøp med svinn, i stedet for bare løpemeter.
 */

export interface KappBehov {
  profil: string
  pos: string
  lengdeMm: number
  antall: number
}

export interface Planke {
  lager: number
  kutt: Array<{ pos: string; lengdeMm: number }>
  rest: number
}

export interface KappeplanProfil {
  profil: string
  /** Like planker slått sammen. */
  grupper: Array<{ lager: number; antall: number; kutt: Array<{ pos: string; lengdeMm: number }>; rest: number }>
  antallPlanker: number
  kjoptLm: number
  nettoLm: number
  svinnPst: number
  /** Deler lengre enn lengste lagerlengde (må skjøtes/bestilles). */
  forLange: Array<{ pos: string; lengdeMm: number; antall: number }>
}

export const LAGERLENGDER = [2400, 2700, 3000, 3300, 3600, 3900, 4200, 4500, 4800, 5100, 5400, 5700, 6000]
const SAGSNITT = 4
const ENDEKAPP = 10 // rett opp en ende før første kapp

export function normalProfil(p: string): string {
  const m = p.match(/(\d+(?:[.,]\d+)?)\s*[×xX]\s*(\d+(?:[.,]\d+)?)/)
  if (!m) return p.trim()
  const a = Number(m[1].replace(',', '.'))
  const b = Number(m[2].replace(',', '.'))
  return `${Math.min(a, b)}×${Math.max(a, b)}`
}

export function lagKappeplan(behov: KappBehov[], lagerlengder: number[] = LAGERLENGDER): KappeplanProfil[] {
  const perProfil = new Map<string, KappBehov[]>()
  for (const b of behov) {
    if (!(b.lengdeMm > 0) || !(b.antall > 0)) continue
    const k = normalProfil(b.profil)
    if (!/×/.test(k)) continue
    const l = perProfil.get(k) ?? []
    l.push(b)
    perProfil.set(k, l)
  }
  const maks = lagerlengder[lagerlengder.length - 1]
  const ut: KappeplanProfil[] = []
  for (const [profil, liste] of perProfil) {
    const stykker: Array<{ pos: string; lengdeMm: number }> = []
    const forLange: KappeplanProfil['forLange'] = []
    for (const b of liste) {
      if (b.lengdeMm + ENDEKAPP > maks) { forLange.push({ pos: b.pos, lengdeMm: b.lengdeMm, antall: b.antall }); continue }
      for (let i = 0; i < b.antall; i++) stykker.push({ pos: b.pos, lengdeMm: b.lengdeMm })
    }
    stykker.sort((a, b) => b.lengdeMm - a.lengdeMm)
    const planker: Planke[] = []
    for (const s of stykker) {
      const behovMm = s.lengdeMm + SAGSNITT
      // Best fit: planken med minst restplass som fortsatt rommer stykket.
      let best: Planke | null = null
      for (const p of planker) if (p.rest >= behovMm && (!best || p.rest < best.rest)) best = p
      if (best) {
        best.kutt.push(s)
        best.rest -= behovMm
      } else {
        planker.push({ lager: maks, kutt: [s], rest: maks - ENDEKAPP - behovMm })
      }
    }
    // Krymp hver planke til korteste lagerlengde som rommer kappene.
    for (const p of planker) {
      const brukt = maks - p.rest
      const L = lagerlengder.find((l) => l >= brukt) ?? maks
      p.rest = L - brukt
      p.lager = L
    }
    const grupper = new Map<string, KappeplanProfil['grupper'][number]>()
    for (const p of planker) {
      const k = `${p.lager}|${p.kutt.map((c) => `${c.pos}${c.lengdeMm}`).join(',')}`
      const g = grupper.get(k)
      if (g) g.antall++
      else grupper.set(k, { lager: p.lager, antall: 1, kutt: p.kutt, rest: p.rest })
    }
    const kjopt = planker.reduce((s, p) => s + p.lager, 0)
    const netto = stykker.reduce((s, p) => s + p.lengdeMm, 0)
    ut.push({
      profil,
      grupper: [...grupper.values()].sort((a, b) => b.lager - a.lager || b.antall - a.antall),
      antallPlanker: planker.length,
      kjoptLm: kjopt / 1000,
      nettoLm: netto / 1000,
      svinnPst: kjopt > 0 ? ((kjopt - netto) / kjopt) * 100 : 0,
      forLange,
    })
  }
  return ut.sort((a, b) => a.profil.localeCompare(b.profil, 'nb', { numeric: true }))
}

// ── Plater (kryssfiner o.l.) ────────────────────────────────────────────

/** Er dette en platedel (kappes av hel plate, ikke av planke)? */
export const erPlate = (kvalitet: string | undefined, navn = '') => /kryssfiner|osb|mdf|sponplate|plate/i.test(`${kvalitet ?? ''} ${navn}`)

export interface PlateBehov {
  /** Tykkelse i mm. */
  tykk: number
  pos: string
  /** Bredde og lengde på delen (mm). */
  b: number
  l: number
  antall: number
}

export interface PlateBit { pos: string; x: number; y: number; w: number; h: number }
export interface Plate { biter: PlateBit[] }
export interface PlateplanTykkelse {
  tykk: number
  plater: Plate[]
  /** Deler som ikke får plass på én plate. */
  forStore: Array<{ pos: string; b: number; l: number; antall: number }>
  nettoM2: number
}

/** Standard plate 122 × 244 cm. */
export const PLATE_B = 1220
export const PLATE_L = 2440

/**
 * Enkel giljotin-pakking i hyller: delene sorteres etter høyde, og hver
 * hylle er et snitt på tvers av plata – lett å sage med sirkelsag og føring.
 */
export function lagPlateplan(behov: PlateBehov[]): PlateplanTykkelse[] {
  const perTykk = new Map<number, PlateBehov[]>()
  for (const b of behov) {
    if (!(b.antall > 0) || !(b.b > 0) || !(b.l > 0)) continue
    const l = perTykk.get(b.tykk) ?? []
    l.push(b)
    perTykk.set(b.tykk, l)
  }
  const ut: PlateplanTykkelse[] = []
  for (const [tykk, liste] of perTykk) {
    type Stk = { pos: string; w: number; h: number }
    const stykker: Stk[] = []
    const forStore: PlateplanTykkelse['forStore'] = []
    let netto = 0
    for (const b of liste) {
      const lang = Math.max(b.b, b.l)
      const kort = Math.min(b.b, b.l)
      // Langsiden på tvers av plata når den får plass, ellers på langs.
      let w = lang
      let h = kort
      if (w > PLATE_B) { w = kort; h = lang }
      if (w > PLATE_B || h > PLATE_L) { forStore.push({ pos: b.pos, b: b.b, l: b.l, antall: b.antall }); continue }
      for (let i = 0; i < b.antall; i++) { stykker.push({ pos: b.pos, w, h }); netto += w * h }
    }
    stykker.sort((a, b) => b.h - a.h || b.w - a.w)
    type Hylle = { y: number; h: number; x: number }
    const plater: Array<{ biter: PlateBit[]; hyller: Hylle[]; y: number }> = []
    for (const s of stykker) {
      let plassert = false
      for (const p of plater) {
        for (const hy of p.hyller) {
          if (s.h <= hy.h && hy.x + s.w <= PLATE_B) {
            p.biter.push({ pos: s.pos, x: hy.x, y: hy.y, w: s.w, h: s.h })
            hy.x += s.w + SAGSNITT
            plassert = true
            break
          }
        }
        if (plassert) break
        if (p.y + s.h <= PLATE_L) {
          p.hyller.push({ y: p.y, h: s.h, x: s.w + SAGSNITT })
          p.biter.push({ pos: s.pos, x: 0, y: p.y, w: s.w, h: s.h })
          p.y += s.h + SAGSNITT
          plassert = true
          break
        }
      }
      if (!plassert) {
        plater.push({ biter: [{ pos: s.pos, x: 0, y: 0, w: s.w, h: s.h }], hyller: [{ y: 0, h: s.h, x: s.w + SAGSNITT }], y: s.h + SAGSNITT })
      }
    }
    ut.push({ tykk, plater: plater.map((p) => ({ biter: p.biter })), forStore, nettoM2: netto / 1e6 })
  }
  return ut.sort((a, b) => b.tykk - a.tykk)
}

/** Tykkelse og bredde fra en profil som «12 × 404 mm». */
export function plateMaal(profil: string): { tykk: number; b: number } | null {
  const m = profil.match(/(\d+(?:[.,]\d+)?)\s*[×xX]\s*(\d+(?:[.,]\d+)?)/)
  if (!m) return null
  const a = Number(m[1].replace(',', '.'))
  const c = Number(m[2].replace(',', '.'))
  return { tykk: Math.min(a, c), b: Math.max(a, c) }
}
