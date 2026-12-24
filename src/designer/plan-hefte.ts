/**
 * Monteringshefte for små prosjekter (fuglekasser, sløyd, hobby) – byggeplanen
 * som et illustrert hefte i IKEA-ånd, laget fra den samme 3D-modellen:
 *
 *   Forside · 1 Før du starter (verktøy, verneutstyr, festemidler, råd)
 *   2 Materialliste · 3 Delene · 4 Kappliste · 5 Maler i full størrelse
 *   Tegninger (mål) · 6 Montering steg for steg · 7 Ferdig – stell
 *   Kursleder: kursopplegg, klassesett, HMS, elevark og kursbevis
 *
 * Illustrasjonene er vektortegninger (plan-iso.ts) – skarpe på papir og like
 * i PDF og forhåndsvisning.
 */
import type { Dok, Flate } from './plan-flate'
import { brytTekst } from './plan-flate'
import type { Del3D } from './plan-modell'
import { byggModellTegninger } from './plan-modell'
import type { BomLinePlan, HefteInfo, MonteringSteg } from './plan-typer'
import { beskjaerMal, boble, flaterFor, kamera, malFor, tegnIso, tilpass, uttrekk, type IsoDel, type MalOmriss } from './plan-iso'
import { ikonFor, tegnIkon, type IkonNavn } from './plan-ikoner'
import { normalProfil } from './plan-kapp'
import { mm } from './plan-tegning'
import {
  BREDDE, BUNN, C, SL, SR, Skriver, TOPP, arbeidstimer, byggPosisjoner, desimal, kappliste, materialliste,
  planleggArk, tabell, tegnArk, tegnLogo, type Ark, type PlanInn, type PlanResultat, type PosRad, type Sidetall,
} from './plan-ark'

const W = 210

// ── Hjelpere ────────────────────────────────────────────────────────────

const passer = (d: Del3D, m: string[]) => m.some((x) => (x.endsWith('*') ? (d.pid ?? '').startsWith(x.slice(0, -1)) : d.pid === x))

function grupperPaaMerke(deler: Del3D[], merkeFor: (d: Del3D) => string | undefined): Map<string, Del3D[]> {
  const g = new Map<string, Del3D[]>()
  for (const d of deler) {
    const m = merkeFor(d)
    if (!m) continue
    const l = g.get(m) ?? []
    l.push(d)
    g.set(m, l)
  }
  return g
}

function nivaaPrikker(f: Flate, x: number, y: number, n: number, r = 1.6) {
  for (let i = 0; i < 5; i++) f.sirkel(x + r + i * (r * 2 + 1.2), y, r, { strek: i < n ? null : C.linje, bredde: 0.3, fyll: i < n ? C.aksent : '#ffffff' })
}

function hake(f: Flate, x: number, y: number, ok: boolean, r = 3.4) {
  f.sirkel(x, y, r, { strek: null, fyll: ok ? '#2f7d4f' : '#b23b32' })
  if (ok) f.poly([[x - r * 0.45, y + 0.05], [x - r * 0.1, y + r * 0.4], [x + r * 0.5, y - r * 0.38]], false, { strek: '#ffffff', bredde: 0.6, ende: 'round' })
  else {
    f.strek(x - r * 0.38, y - r * 0.38, x + r * 0.38, y + r * 0.38, { strek: '#ffffff', bredde: 0.6, ende: 'round' })
    f.strek(x - r * 0.38, y + r * 0.38, x + r * 0.38, y - r * 0.38, { strek: '#ffffff', bredde: 0.6, ende: 'round' })
  }
}

function avkryss(f: Flate, x: number, y: number, s = 3.4) {
  f.rekt(x, y, s, s, { strek: C.tekst, bredde: 0.3, fyll: '#ffffff' })
}

function festeIkon(navn: string): IkonNavn {
  const t = navn.toLowerCase()
  if (/skrue/.test(t)) return 'skrue'
  if (/spiker/.test(t)) return 'spiker'
  if (/stift|dykkert/.test(t)) return 'stift'
  if (/lim/.test(t)) return 'lim'
  if (/maling|beis|olje|lakk/.test(t)) return 'pensel'
  if (/sandpapir/.test(t)) return 'sandpapir'
  return ikonFor(t) ?? 'skrue'
}

function verktoyListe(steg: MonteringSteg[]): Array<{ navn: string; ikon: IkonNavn | null }> {
  const sett = new Map<string, { navn: string; ikon: IkonNavn | null }>()
  for (const st of steg) for (const v of st.verktoy ?? []) {
    const ikon = ikonFor(v)
    const k = ikon ?? v.toLowerCase()
    if (!sett.has(k)) sett.set(k, { navn: v, ikon })
  }
  return [...sett.values()]
}

function ikonCelle(f: Flate, x: number, y: number, w: number, ikon: IkonNavn | null, navn: string) {
  f.rekt(x + 1, y, w - 2, 26, { strek: null, fyll: C.lys })
  if (ikon) tegnIkon(f, ikon, x + w / 2 - 6.5, y + 2, 13)
  brytTekst(f, navn, w - 4, 6.6).slice(0, 2).forEach((l, i) => f.tekst(l, x + w / 2, y + 19 + i * 2.9, { str: 6.6, juster: 'center', farge: C.tekst }))
}

// ── Omslag og innhold ───────────────────────────────────────────────────

/** Omslaget – som forsiden på en bok eller et produkt: illustrasjon, stor tittel og nøkkeltall. */
function omslag(f: Flate, inn: PlanInn, h: HefteInfo, deler: Del3D[], antallSteg: number, harMaler: boolean) {
  const BG = '#f2f1ee'
  const MORK = '#1b1d21'
  f.rekt(0, 0, W, 297, { strek: null, fyll: BG })

  tegnLogo(f, inn, SL, 15, 7)
  f.tekst('MONTERINGSHEFTE', W - SR, 20, { str: 7.5, vekt: 'bold', farge: C.dempet, juster: 'right', sperring: 1.2 })

  // Tittelblokk.
  const nivaaTekst = `NIVÅ ${h.nivaa} · ${h.nivaaNavn.toUpperCase()}`
  nivaaPrikker(f, SL, 40.4, h.nivaa, 1.25)
  f.tekst(nivaaTekst, SL + 21, 41.6, { str: 7.2, vekt: 'bold', farge: C.aksent, sperring: 0.6 })
  f.tekst(inn.tittel, SL - 1, 62, { str: 52, vekt: 'bold', farge: MORK })
  if (h.undertittel) f.tekst(h.undertittel, SL, 75, { str: 22, farge: C.dempet })
  if (h.ingress) brytTekst(f, h.ingress, 120, 10).slice(0, 2).forEach((l, i) => f.tekst(l, SL, 84 + i * 4.6, { str: 10, farge: C.tekst }))

  // Illustrasjonen – fargebildet fra designet, ellers strektegning.
  const iy = 96
  const iw = W - 14
  const ih = iw / 1.53
  if (inn.bilder.forside) f.bilde(inn.bilder.forside, 7, iy, iw, ih)
  else tegnIso(f, deler.map((d) => ({ d, stil: 'normal' as const })), { x: 30, y: iy + 6, w: W - 60, h: ih - 12 })

  // Mørkt bånd nederst med nøkkeltall.
  const by = 240
  f.rekt(0, by, W, 297 - by, { strek: null, fyll: MORK })
  const timer = arbeidstimer(inn)
  const tall: Array<[string, string]> = [
    ['Byggetid ca.', `${desimal(timer, timer % 1 ? 1 : 0)} timer`],
    ['Monteringssteg', `${antallSteg}`],
    ['Tredeler', `${deler.filter((d) => d.tre).length}`],
  ]
  const kw = (W - SL - SR - 52) / 3
  tall.forEach(([l, v], i) => {
    const x = SL + i * kw
    f.tekst(l.toUpperCase(), x, by + 14, { str: 6.6, vekt: 'bold', farge: '#9aa0a8', sperring: 0.4 })
    f.tekst(v, x, by + 23, { str: 15, vekt: 'bold', farge: '#ffffff' })
  })
  const pk = h.pakke.toUpperCase()
  const pw = Math.max(46, f.maal(pk, 7.4, 'bold') + 10)
  f.rekt(W - SR - pw, by + 11, pw, 14, { strek: null, fyll: C.aksent })
  f.tekst((h.pakkeEtikett ?? 'Pakke').toUpperCase(), W - SR - pw / 2, by + 16.2, { str: 5.6, vekt: 'bold', farge: '#f6d9c9', juster: 'center', sperring: 0.6 })
  f.tekst(pk, W - SR - pw / 2, by + 21.6, { str: 7.4, vekt: 'bold', farge: '#ffffff', juster: 'center', sperring: 0.3 })
  f.strek(SL, by + 36, W - SR, by + 36, { bredde: 0.2, strek: '#3a3d42' })
  f.tekst(harMaler ? 'Deloversikt · kappliste · maler i full størrelse · illustrerte monteringssteg' : 'Materialliste · deloversikt · kappliste · tegninger med mål · illustrerte monteringssteg', SL, by + 44, { str: 7.6, farge: '#c9ccd1' })
  f.tekst('minio.no', W - SR, by + 44, { str: 7.6, vekt: 'bold', farge: '#ffffff', juster: 'right' })
  f.tekst(`Plan-ID ${inn.planId} · ${inn.dato}`, SL, by + 50.5, { str: 6, farge: '#7d838b' })
}

/** Side 2: innhold og hvordan heftet brukes. */
function innholdSide(f: Flate, inn: PlanInn, h: HefteInfo, innhold: Array<[string, string]>, harMaler: boolean) {
  f.tekst('Innhold', SL, 40, { str: 26, vekt: 'bold' })
  f.rekt(SL, 44, 14, 0.9, { strek: null, fyll: C.aksent })
  let y = 58
  innhold.forEach(([side, t], i) => {
    f.tekst(String(i + 1).padStart(2, '0'), SL, y, { str: 11, vekt: 'bold', farge: C.aksent })
    f.tekst(t, SL + 12, y, { str: 11 })
    f.tekst(side, W - SR, y, { str: 11, vekt: 'bold', juster: 'right' })
    f.strek(SL + 13 + f.maal(t, 11), y, W - SR - f.maal(side, 11, 'bold') - 2, y, { bredde: 0.2, strek: C.linje, stiplet: [0.4, 1.2] })
    y += 9
  })
  y += 8
  f.tekst('SLIK BRUKER DU HEFTET', SL, y, { str: 7.5, vekt: 'bold', farge: C.dempet, sperring: 0.4 })
  f.strek(SL, y + 2, W - SR, y + 2, { bredde: 0.2, strek: C.linje })
  y += 10
  const punkter: Array<[string, string]> = [
    ['Handle', 'Materiallista viser alt du trenger. Mengdene har litt ekstra til kapp.'],
    ['Kapp', harMaler ? 'Kapplista og malene i full størrelse gir hver del en bokstav – skriv den på delen.' : 'Kapplista gir hver del en bokstav og lengde – skriv bokstaven på delen.'],
    ['Bygg', 'Følg monteringsstegene i rekkefølge. Nye deler er uthevet, pilene viser hvor de skal.'],
  ]
  const kw = (W - SL - SR - 12) / 3
  punkter.forEach(([t, tekst], i) => {
    const x = SL + i * (kw + 6)
    f.sirkel(x + 5, y + 4, 5, { strek: null, fyll: C.aksentLys })
    f.tekst(String(i + 1), x + 5, y + 4.2, { str: 11, vekt: 'bold', farge: C.aksent, juster: 'center', grunnlinje: 'middle' })
    f.tekst(t, x, y + 16, { str: 11, vekt: 'bold' })
    brytTekst(f, tekst, kw, 8.6).forEach((l, j) => f.tekst(l, x, y + 21.5 + j * 3.8, { str: 8.6, farge: C.tekst }))
  })
  y += 44
  f.rekt(SL, y, W - SL - SR, 22, { strek: null, fyll: C.lys })
  f.tekst('Designet ditt', SL + 5, y + 7, { str: 9, vekt: 'bold' })
  brytTekst(f, `${inn.bom.sammendrag}. Heftet er laget for nøyaktig disse målene og valgene – alle mål og tegninger kommer fra den samme 3D-modellen.`, W - SL - SR - 10, 8.2).slice(0, 3).forEach((l, i) => f.tekst(l, SL + 5, y + 12 + i * 3.6, { str: 8.2, farge: C.dempet }))
  void h
}

// ── 1 Før du starter ────────────────────────────────────────────────────

function forDuStarter(s: Skriver, inn: PlanInn, h: HefteInfo, steg: MonteringSteg[], metall: boolean, nr: string) {
  s.seksjon(nr, 'Før du starter', 'Les gjennom hele heftet før du begynner. Legg fram verktøy og materialer, og sørg for en ryddig, godt opplyst arbeidsplass med en stødig arbeidsbenk.')

  const cel = BREDDE / 6
  const rutenett = (liste: Array<{ navn: string; ikon: IkonNavn | null }>) => {
    for (let i = 0; i < liste.length; i += 6) {
      s.plass(30)
      liste.slice(i, i + 6).forEach((v, j) => ikonCelle(s.f, SL + j * cel, s.y, cel, v.ikon, v.navn))
      s.y += 30
    }
  }
  s.under('Verktøy du trenger')
  rutenett(verktoyListe(steg))

  s.under('Verneutstyr')
  const vern: Array<{ navn: string; ikon: IkonNavn }> = [
    { navn: 'Vernebriller', ikon: 'vernebriller' },
    { navn: 'Hørselvern ved maskinsaging', ikon: 'horselvern' },
    { navn: 'Støvmaske ved sliping', ikon: 'stovmaske' },
  ]
  if (metall) vern.push({ navn: 'Hansker til plate', ikon: 'hansker' })
  rutenett(vern)

  // Festemidler og forbruk fra materiallista.
  const forbruk = (inn.bom.linjer as BomLinePlan[]).filter((l) => ['festemidler', 'overflate', 'beslag'].includes(String(l.kategori)))
  if (forbruk.length) {
    s.under('Festemidler og forbruk')
    const kolW = BREDDE / 2
    forbruk.forEach((l, i) => {
      if (i % 2 === 0) s.plass(13)
      const x = SL + (i % 2) * kolW
      const y = s.y
      tegnIkon(s.f, festeIkon(l.navn), x, y, 10)
      const antall = l.enhet === 'stk' ? `${desimal(l.antall, 0)} ×` : `${desimal(l.antall, Number.isInteger(l.antall) ? 0 : 1)} ${l.enhet}`
      s.f.tekst(inn.laast ? '•••' : antall, x + 12, y + 4.6, { str: 9.5, vekt: 'bold' })
      brytTekst(s.f, l.navn, kolW - 16, 7.4).slice(0, 2).forEach((t, j) => s.f.tekst(t, x + 12, y + 8.4 + j * 3.1, { str: 7.4, farge: C.dempet }))
      if (i % 2 === 1 || i === forbruk.length - 1) s.y += 14
    })
  }

  // Gjør / ikke gjør.
  if (h.tips.length) {
    s.plass(36) // overskriften skal ikke stå alene nederst på siden
    s.under('Viktig å vite')
    const kolW = (BREDDE - 6) / 2
    for (let i = 0; i < h.tips.length; i += 2) {
      const par = h.tips.slice(i, i + 2)
      const hoyder = par.map((t) => brytTekst(s.f, t.tekst, kolW - 16, 7.8).length * 3.3 + 12)
      const hh = Math.max(...hoyder)
      s.plass(hh + 3)
      par.forEach((t, j) => {
        const x = SL + j * (kolW + 6)
        s.f.rekt(x, s.y, kolW, hh, { strek: null, fyll: t.ok ? '#eef6f0' : '#fbeeed' })
        hake(s.f, x + 7, s.y + 7, t.ok)
        s.f.tekst(t.tittel, x + 13, s.y + 6.4, { str: 8.8, vekt: 'bold' })
        brytTekst(s.f, t.tekst, kolW - 16, 7.8).forEach((l, k) => s.f.tekst(l, x + 13, s.y + 10.8 + k * 3.3, { str: 7.8, farge: C.tekst }))
      })
      s.y += hh + 3
    }
  }
}

// ── 3 Delene ────────────────────────────────────────────────────────────

function delene(s: Skriver, inn: PlanInn, nr: string, grupper: Map<string, Del3D[]>, pos: PosRad[], harMaler: boolean) {
  s.seksjon(nr, 'Delene', `Alle tredelene, tegnet i samme forhold. Bokstaven følger delen gjennom hele heftet – i kapplista, ${harMaler ? 'på malene ' : ''}og i monteringstrinnene. Merk delene med blyant når de er kappet.`)
  const k = kamera()
  const cw = BREDDE / 3
  const ch = 50
  const merker = pos.map((p) => p.merke).filter((m) => grupper.has(m))
  const fit = merker.map((m) => tilpass([{ d: grupper.get(m)![0], stil: 'normal' }], k, cw - 10, ch - 22).skala)
  const minste = Math.min(...fit)
  merker.forEach((m, i) => {
    if (i % 3 === 0) s.plass(ch + 3)
    const x = SL + (i % 3) * cw
    const y = s.y
    const d = grupper.get(m)![0]
    const p = pos.find((q) => q.merke === m)!
    s.f.rekt(x + 1, y, cw - 2, ch, { strek: null, fyll: '#f7f6f3' })
    const u = tilpass([{ d, stil: 'normal' }], k, cw - 10, ch - 22, minste * 1.8)
    tegnIso(s.f, [{ d, stil: 'normal' }], { x: x + 5, y: y + 6, w: cw - 10, h: ch - 22 }, { kamera: k, utsnitt: { ...u, skala: Math.min(u.skala, fit[i]) } })
    boble(s.f, x + 6.5, y + 6.5, m, 3.6)
    s.f.tekst(inn.laast ? '•×' : `${grupper.get(m)!.length}×`, x + cw - 4, y + 8.4, { str: 13, vekt: 'bold', juster: 'right' })
    s.f.tekst(brytTekst(s.f, p.navn, cw - 8, 8.2, 'bold')[0] ?? '', x + 4, y + ch - 10, { str: 8.2, vekt: 'bold' })
    s.f.tekst(`${normalProfil(p.profil)} · ${inn.laast ? '•••' : mm(p.lengdeMm)} mm`, x + 4, y + ch - 5.6, { str: 7, farge: C.dempet })
    if (i % 3 === 2 || i === merker.length - 1) s.y += ch + 3
  })
}

// ── 5 Maler i full størrelse ────────────────────────────────────────────

function kontrollLinjal(f: Flate, x: number, y: number, kort = false) {
  f.strek(x, y, x + 100, y, { strek: C.tekst, bredde: 0.3 })
  for (const t of [0, 100]) f.strek(x + t, y - 2.2, x + t, y + 2.2, { strek: C.tekst, bredde: 0.3 })
  for (let t = 10; t < 100; t += 10) f.strek(x + t, y - 1, x + t, y + 1, { strek: C.tekst, bredde: 0.15 })
  if (kort) f.tekst('Kontroll: linjen skal være 100 mm', x + 100, y + 5, { str: 6.4, farge: C.dempet, juster: 'right' })
  else f.tekst('Kontroll: denne linjen skal være nøyaktig 100 mm', x + 104, y + 1.2, { str: 7, farge: C.dempet })
}

function maler(s: Skriver | null, inn: PlanInn, nr: string, grupper: Map<string, Del3D[]>, pos: PosRad[]): number {
  type Brudd = { fra: number; til: number; lengde: number }
  const liste: Array<{ m: string; p: PosRad; mal: MalOmriss; roter: boolean; antall: number; tykk: number; brudd?: Brudd; egenSide?: boolean }> = []
  // Egen side med smale marger for store maler (A4 med 10 mm kant).
  const STOR_B = 190
  const STOR_H = 252
  const MAKS_B = BREDDE
  const MAKS_H = BUNN - TOPP - 26
  const forStore: string[] = []
  for (const p of pos) {
    const g = grupper.get(p.merke)
    if (!g) continue
    let mal: MalOmriss | null = malFor(g[0])
    if (!mal || !mal.formet) continue
    let roter = false
    let brudd: Brudd | undefined
    let egenSide = false
    if (mal.bredde > MAKS_B || mal.hoyde > MAKS_H) {
      if (mal.hoyde <= MAKS_B && mal.bredde <= MAKS_H) roter = true
      else if (mal.bredde <= STOR_B && mal.hoyde <= STOR_H) egenSide = true
      else if (mal.hoyde <= STOR_B && mal.bredde <= STOR_H) { egenSide = true; roter = true }
      else {
        // For lang: vis bare enden med skrå kanter og hull.
        const stående = mal.hoyde <= MAKS_B
        const b = beskjaerMal(mal, stående ? MAKS_H - 10 : MAKS_B - 10)
        if (!b || b.hoyde > (stående ? MAKS_B : MAKS_H)) { forStore.push(p.merke); continue }
        mal = b
        roter = stående
        brudd = { fra: b.fra, til: b.til, lengde: Math.max(b.lengde, p.lengdeMm) }
      }
    }
    const tall = (normalProfil(p.profil).match(/\d+/g) ?? []).map(Number)
    liste.push({ m: p.merke, p, mal, roter, antall: g.length, tykk: tall.length ? Math.min(...tall) : 21, brudd, egenSide })
  }
  if (!liste.length || !s) return liste.length
  s.ny()
  s.seksjon(nr, 'Maler i full størrelse', 'Skriv ut disse sidene i 100 % / «faktisk størrelse» (ikke «tilpass til siden»). Klipp ut malen, legg den på bordet med pilen langs fiberretningen, og tegn rundt. Hullet merkes med et prikk i senter før du borer.')
  kontrollLinjal(s.f, SL, s.y + 2)
  s.y += 8
  if (inn.laast) {
    s.avsnitt('Malene låses opp når du kjøper planen.', { str: 9, vekt: 'bold', farge: C.aksent })
    return liste.length
  }
  let x = SL
  let radH = 0
  for (const it of liste) {
    const w = it.roter ? it.mal.hoyde : it.mal.bredde
    const h = it.roter ? it.mal.bredde : it.mal.hoyde
    const boksW = w + 8
    const boksH = h + 16 + (it.brudd && it.roter ? 8 : 0)
    if (it.egenSide) {
      s.ny()
      s.y = 19
      x = 10
      radH = 0
      kontrollLinjal(s.f, 95, 21, true)
    }
    if (!it.egenSide && x + boksW > SL + BREDDE + 0.1 && x > SL) { s.y += radH + 4; x = SL; radH = 0 }
    if (!it.egenSide && s.y + boksH > BUNN - 0.5) {
      s.ny()
      kontrollLinjal(s.f, SL, s.y + 2)
      s.y += 8
      x = SL
      radH = 0
    }
    const f = s.f
    const ox = x + 2
    const oy = s.y + 10 + (it.brudd && it.roter ? 4 : 0)
    // (u, v) → ark: v opp; rotert = u opp.
    const til = ([u, v]: [number, number]): [number, number] => (it.roter ? [ox + v, oy + (it.mal.bredde - u)] : [ox + u, oy + (it.mal.hoyde - v)])
    boble(f, x + 5, s.y + 4.2, it.m, 3.2)
    f.tekst(`${it.p.navn} · ${it.antall} stk · ${it.tykk} mm${it.brudd ? ` · totalt ${Math.round(it.brudd.lengde)} mm` : ''}`, x + 10, s.y + 5.4, { str: 7.6, vekt: 'bold' })
    f.poly(it.mal.ytre.map(til), true, { strek: C.tekst, bredde: 0.35, fyll: '#fbf7f0' })
    if (it.brudd) {
      // Bruddlinjer der malen er kappet, og mål for resten av delen.
      const br = it.brudd
      for (const [u, rest] of [[0, br.fra], [it.mal.bredde, br.lengde - br.til]] as const) {
        if (rest < 1) continue
        const a = til([u, -3])
        const b = til([u, it.mal.hoyde + 3])
        const zig: Array<[number, number]> = []
        for (let k = 0; k <= 12; k++) {
          const t = k / 12
          const off = k % 2 ? 1.2 : -1.2
          const px = a[0] + (b[0] - a[0]) * t
          const py = a[1] + (b[1] - a[1]) * t
          zig.push(it.roter ? [px, py + (k > 0 && k < 12 ? off : 0)] : [px + (k > 0 && k < 12 ? off : 0), py])
        }
        f.poly(zig, false, { strek: C.aksent, bredde: 0.3 })
        const mid = til([u, it.mal.hoyde / 2])
        const tekst = `+ ${Math.round(rest)} mm rett`
        f.tekst(tekst, mid[0] + (it.roter ? 0 : u === 0 ? -2 : 2), mid[1] + (it.roter ? (u === 0 ? 5 : -3) : 0), { str: 6.6, vekt: 'bold', farge: C.aksent, juster: it.roter ? 'center' : u === 0 ? 'right' : 'left', vinkel: it.roter ? 0 : 90 })
      }
    }
    for (const hl of it.mal.hull) {
      f.poly(hl.pts.map(til), true, { strek: C.tekst, bredde: 0.3, fyll: '#ffffff' })
      const c = til(hl.c)
      const e = hl.r + 3
      f.strek(c[0] - e, c[1], c[0] + e, c[1], { strek: C.aksent, bredde: 0.15 })
      f.strek(c[0], c[1] - e, c[0], c[1] + e, { strek: C.aksent, bredde: 0.15 })
      f.tekst(`Ø${Math.round(hl.r * 2)}`, c[0] + hl.r * 0.72 + 0.8, c[1] - hl.r * 0.72 - 0.8, { str: 6.4, vekt: 'bold', farge: C.aksent })
    }
    // Fiberretning langs delens lengdeakse (u).
    // Fiberpil: første plassering som ligger helt inne i delen og klar av hull.
    const inni = (q: [number, number]) => {
      let ok = false
      const pts = it.mal.ytre
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if ((pts[i][1] > q[1]) !== (pts[j][1] > q[1]) && q[0] < ((pts[j][0] - pts[i][0]) * (q[1] - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) ok = !ok
      }
      return ok && it.mal.hull.every((hl) => Math.hypot(q[0] - hl.c[0], q[1] - hl.c[1]) > hl.r + 5)
    }
    let pilU: [number, number] | null = null
    let pilV = 0
    for (const fv of [0.82, 0.5, 0.25, 0.65, 0.35]) {
      for (const [f0, f1] of [[0.3, 0.7], [0.1, 0.4], [0.55, 0.85], [0.2, 0.45]] as Array<[number, number]>) {
        const v = it.mal.hoyde * fv
        const u0 = it.mal.bredde * f0
        const u1 = it.mal.bredde * f1
        const ok = [0, 0.25, 0.5, 0.75, 1].every((t) => inni([u0 + (u1 - u0) * t, v]) && inni([u0 + (u1 - u0) * t, v + 2.5]) && inni([u0 + (u1 - u0) * t, v - 2.5]))
        if (ok) { pilU = [u0, u1]; pilV = v; break }
      }
      if (pilU) break
    }
    const a0 = til([pilU?.[0] ?? 0, pilV])
    const a1 = til([pilU?.[1] ?? 0, pilV])
    if (pilU && it.tykk >= 10 && Math.min(it.mal.bredde, it.mal.hoyde) > 14 && Math.max(it.mal.bredde, it.mal.hoyde) > 40) {
      f.strek(a0[0], a0[1], a1[0], a1[1], { strek: C.dempet, bredde: 0.2 })
      for (const [p, q] of [[a0, a1], [a1, a0]] as const) {
        const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1
        f.poly([p, [p[0] + (dx / l) * 2 - (dy / l) * 0.9, p[1] + (dy / l) * 2 + (dx / l) * 0.9], [p[0] + (dx / l) * 2 + (dy / l) * 0.9, p[1] + (dy / l) * 2 - (dx / l) * 0.9]], true, { strek: null, fyll: C.dempet })
      }
      const m = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2]
      f.tekst('fiberretning', m[0], m[1] - 1.2, { str: 5.4, farge: C.dempet, juster: 'center', vinkel: it.roter ? 90 : 0 })
    }
    x += boksW + 4
    radH = Math.max(radH, boksH)
    if (it.egenSide) {
      // Kontrollinjal nederst på siden med den store malen.
      s.y = BUNN + 1 // neste mal på ny side
      x = SL
      radH = 0
    }
  }
  s.y += radH + 4
  if (forStore.length) s.avsnitt(`Del ${forStore.join(', ')} er større enn et A4-ark – mål opp etter kapplista og tegningene.`, { str: 7.8, farge: C.dempet })
  return liste.length
}

// ── 6 Montering ─────────────────────────────────────────────────────────

const PANEL_H = 124

function montering(s: Skriver, nr: string, steg: MonteringSteg[], deler: Del3D[], merkeFor: (d: Del3D) => string | undefined) {
  s.seksjon(nr, 'Montering steg for steg', 'De nye delene i hvert steg er tegnet uthevet, med piler som viser hvor de skal. Det som er montert fra før, er grått. Bokstavene viser til delene og kapplista.')
  const k = kamera()
  const montert = new Set<Del3D>()
  const brukt = new Set<Del3D>()
  for (const st of steg) if (st.deler) for (const d of deler) if (passer(d, st.deler)) brukt.add(d)
  // Felles målestokk: hele modellen skal få plass i en illustrasjon.
  const illH = PANEL_H - 40
  const helSkala = tilpass(deler.map((d) => ({ d, stil: 'normal' as const })), k, BREDDE - 30, illH).skala

  steg.forEach((st, i) => {
    let vis: IsoDel[] | null = null
    let nye: Del3D[] = []
    if (st.deler?.length) {
      nye = deler.filter((d) => passer(d, st.deler!) && !montert.has(d))
      // Første steg: den største delen ligger fast, de andre føres inn mot den.
      const anker = montert.size === 0 && nye.length > 1 ? [...nye].sort((p, q) => (flaterFor(q)[0]?.areal ?? 0) - (flaterFor(p)[0]?.areal ?? 0))[0] : undefined
      vis = [
        ...[...montert].map((d) => ({ d, stil: 'dempet' as const })),
        ...nye.map((d) => ({ d, stil: 'ny' as const, flytt: d === anker ? undefined : uttrekk(d, deler) })),
      ]
      for (const d of nye) montert.add(d)
    } else if (st.fokus?.length) {
      vis = deler.filter((d) => passer(d, st.fokus!)).map((d) => ({ d, stil: 'normal' as const }))
    } else if (st.ferdig) {
      vis = deler.filter((d) => montert.has(d) || !brukt.has(d)).map((d) => ({ d, stil: 'normal' as const }))
    }
    if (vis && !vis.length) vis = null

    // Topp: nummer, tittel, tekst, verktøy.
    const verktoy = (st.verktoy ?? []).map((v) => ({ v, ikon: ikonFor(v) })).filter((v) => v.ikon).slice(0, 5)
    const ikonW = verktoy.length * 11
    const tekstW = BREDDE - 16 - ikonW - 4
    const linjer = brytTekst(s.f, st.tekst, tekstW, 8.6)
    const adv = st.advarsel ? brytTekst(s.f, st.advarsel, BREDDE - 24, 7.8, 'bold') : []
    const topp = Math.max(18, 9 + linjer.length * 3.7) + (adv.length ? adv.length * 3.4 + 6 : 0)
    const chips = (vis && nye.length) || st.festemidler?.length ? 13 : 0
    const hoyde = vis ? PANEL_H : topp + chips + 4
    s.plass(hoyde + 2)
    const f = s.f
    const y = s.y
    f.tekst(String(i + 1), SL, y + 11, { str: 26, vekt: 'bold' })
    f.tekst(st.tittel, SL + 16, y + 5.2, { str: 11, vekt: 'bold' })
    linjer.forEach((l, j) => f.tekst(l, SL + 16, y + 10.4 + j * 3.7, { str: 8.6 }))
    verktoy.forEach((v, j) => {
      const x = SL + BREDDE - ikonW + j * 11
      f.rekt(x, y, 10, 10, { strek: null, fyll: C.lys })
      tegnIkon(f, v.ikon!, x + 1, y + 1, 8)
    })
    let ty = Math.max(18, 9 + linjer.length * 3.7)
    if (adv.length) {
      const ah = adv.length * 3.4 + 4
      f.rekt(SL + 16, y + ty, BREDDE - 16, ah, { strek: null, fyll: '#fbf1e2' })
      f.poly([[SL + 20, y + ty + 1.2], [SL + 22.6, y + ty + 5.6], [SL + 17.4, y + ty + 5.6]], true, { strek: null, fyll: C.adv })
      f.tekst('!', SL + 20, y + ty + 5, { str: 6.4, vekt: 'bold', farge: '#ffffff', juster: 'center' })
      adv.forEach((l, j) => f.tekst(l, SL + 25, y + ty + 4 + j * 3.4, { str: 7.8, vekt: 'bold', farge: C.adv }))
      ty += ah + 2
    }

    // Illustrasjon.
    if (vis) {
      const ry = y + ty + 2
      const rh = y + hoyde - chips - 2 - ry
      const ramme = { x: SL + 4, y: ry, w: BREDDE - 8, h: rh }
      const u = tilpass(vis, k, ramme.w, ramme.h, st.fokus ? Infinity : helSkala)
      tegnIso(f, vis, ramme, { kamera: k, utsnitt: u, merkeFor, bobleFor: (d) => d.stil === 'ny' || !!st.fokus })
    }

    // Deler og festemidler i steget.
    if (chips) {
      let x = SL + 16
      const cy = y + hoyde - chips + 4
      const tell = grupperPaaMerke(nye, merkeFor)
      const merker = [...tell].sort((a, b) => a[0].length - b[0].length || a[0].localeCompare(b[0]))
      for (const [m, l] of merker) {
        if (x > SL + BREDDE - 22) { f.tekst('…', x, cy + 4.4, { str: 9.5, vekt: 'bold' }); break }
        boble(f, x + 3.2, cy + 3, m, 3.2)
        f.tekst(`${l.length}×`, x + 8, cy + 4.4, { str: 9.5, vekt: 'bold' })
        x += 20
      }
      for (const fm of st.festemidler ?? []) {
        tegnIkon(f, festeIkon(fm.navn), x, cy - 1.5, 9)
        f.tekst(`${fm.antall}×`, x + 9.5, cy + 2.6, { str: 9.5, vekt: 'bold' })
        f.tekst(fm.navn, x + 9.5, cy + 6, { str: 6.2, farge: C.dempet })
        x += Math.max(28, 12 + f.maal(fm.navn, 6.2))
      }
    }
    s.y = y + hoyde
    f.strek(SL, s.y, SL + BREDDE, s.y, { bredde: 0.2, strek: C.linje })
    s.y += 2.5
  })
}

// ── 7 Ferdig ────────────────────────────────────────────────────────────

function ferdig(s: Skriver, inn: PlanInn, nr: string, h: HefteInfo, deler: Del3D[]) {
  s.seksjon(nr, 'Ferdig! Stell og vedlikehold', `Gratulerer med ${inn.tittel.toLowerCase().startsWith('fugle') ? 'ny fuglekasse' : 'vel gjennomført prosjekt'}. Her er det som skal til for at den holder i mange år.`)
  s.plass(80)
  tegnIso(s.f, deler.map((d) => ({ d, stil: 'normal' as const })), { x: SL + BREDDE / 4, y: s.y, w: BREDDE / 2, h: 72 })
  s.y += 76
  if (h.stell.length) { s.under('Stell'); s.punkter(h.stell, { str: 8.8 }) }
  if (inn.raad.length) { s.under('Gode råd'); s.punkter(inn.raad, { str: 8.8 }) }
}

// ── Kursleder ───────────────────────────────────────────────────────────

const klokke = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`

function kursopplegg(s: Skriver, inn: PlanInn, nr: string, h: HefteInfo) {
  const k = h.kurs!
  s.seksjon(nr, 'Kursopplegg', `Ferdig opplegg for å holde kurs i å bygge «${inn.tittel}». Tidsplanen er beregnet for ${k.deltakere} deltakere med én kursleder og gjerne én hjelper.`)
  const tall: Array<[string, string]> = [['Deltakere', `${k.deltakere}`], ['Varighet', `${desimal(k.minutter / 60, k.minutter % 60 ? 1 : 0)} timer`], ['Målgruppe', k.malgruppe], ['Nivå', h.nivaaNavn]]
  s.plass(18)
  const bw = BREDDE / 4
  tall.forEach(([l, v], i) => {
    const x = SL + i * bw
    s.f.rekt(x + 1, s.y, bw - 2, 15, { strek: null, fyll: C.lys })
    s.f.tekst(l.toUpperCase(), x + 4, s.y + 5, { str: 6.4, vekt: 'bold', farge: C.svak, sperring: 0.3 })
    s.f.tekst(brytTekst(s.f, v, bw - 8, 10, 'bold')[0] ?? '', x + 4, s.y + 11.5, { str: 10, vekt: 'bold' })
  })
  s.y += 19
  s.under('Tidsplan')
  tabell(s, [{ tittel: 'Tid', b: 18 }, { tittel: 'Økt', b: 46 }, { tittel: 'Kurslederen gjør', b: 113 }], k.plan.map((p, i) => {
    const slutt = k.plan[i + 1]?.min ?? k.minutter
    return [{ tekst: `${klokke(p.min)}–${klokke(slutt)}`, vekt: 'bold' }, { tekst: p.tittel, vekt: 'bold' }, p.tekst]
  }))
  s.under('Forberedelser – sjekkliste')
  for (const t of k.forberedelser) {
    const l = brytTekst(s.f, t, BREDDE - 10, 8.6)
    s.plass(l.length * 3.7 + 2)
    avkryss(s.f, SL, s.y + 0.6)
    l.forEach((x, j) => s.f.tekst(x, SL + 7, s.y + 3.3 + j * 3.7, { str: 8.6 }))
    s.y += l.length * 3.7 + 2
  }
  s.under('Arbeidsstasjoner')
  tabell(s, [{ tittel: 'Stasjon', b: 44 }, { tittel: 'Utstyr', b: 133 }], k.stasjoner.map((x) => [{ tekst: x.navn, vekt: 'bold' }, x.utstyr]))
}

function klassesett(s: Skriver, inn: PlanInn, nr: string, h: HefteInfo, pos: PosRad[]) {
  const n = h.kurs!.deltakere
  s.seksjon(nr, `Klassesett for ${n} deltakere`, 'Alt som må handles og forhåndskappes til hele kurset. Mengdene er for én kasse ganget med antall deltakere, rundet opp – med litt ekstra til feilkapp.')
  const rader = (inn.bom.linjer as BomLinePlan[]).map((l) => {
    let tot = l.antall * n
    if (/lim/i.test(l.navn)) tot = Math.ceil(n / 6)
    else if (/maling|beis|olje/i.test(l.navn)) tot = Math.ceil(n / 8)
    else if (l.enhet === 'stk') tot = Math.ceil(l.antall * n * 1.1)
    else tot = Math.ceil(l.antall * n * 1.1 * 10) / 10
    return [{ tekst: l.navn, vekt: 'bold' as const }, inn.laast ? '•••' : `${desimal(l.antall, Number.isInteger(l.antall) ? 0 : 1)} ${l.enhet}`, { tekst: inn.laast ? '•••' : `${desimal(tot, Number.isInteger(tot) ? 0 : 1)} ${l.enhet}`, vekt: 'bold' as const }]
  })
  s.under('Handleliste')
  tabell(s, [{ tittel: 'Materiale', b: 105 }, { tittel: 'Per kasse', b: 34, juster: 'right' }, { tittel: `Totalt (${n})`, b: 38, juster: 'right' }], rader)
  s.avsnitt('Alt fås hos vanlige byggevare- og jernvarekjeder som Byggmax, Maxbo, Biltema og Jula. Spør gjerne om rabatt når du kjøper til en hel klasse.', { str: 7.8, farge: C.dempet })
  s.under('Forhåndskapp – deler per kasse og totalt')
  s.avsnitt('Kapper du delene på forhånd, rekker deltakerne mer av det morsomme: montering, boring og finish. Sorter delene i en pose eller kasse per deltaker.', { str: 8, farge: C.dempet })
  tabell(s, [{ tittel: 'Pos', b: 12, juster: 'center' }, { tittel: 'Del', b: 64 }, { tittel: 'Mål (mm)', b: 45 }, { tittel: 'Per kasse', b: 26, juster: 'right' }, { tittel: 'Totalt', b: 30, juster: 'right' }],
    pos.map((p) => [{ tekst: p.merke, vekt: 'bold', farge: C.aksent }, { tekst: p.navn, vekt: 'bold' }, `${normalProfil(p.profil)} × ${inn.laast ? '•••' : mm(p.lengdeMm)}`, inn.laast ? '•••' : String(p.antall), { tekst: inn.laast ? '•••' : String(p.antall * n), vekt: 'bold' }]))
}

function hms(s: Skriver, nr: string, h: HefteInfo) {
  const k = h.kurs!
  s.seksjon(nr, 'HMS og risikovurdering', 'Gå gjennom risikovurderingen før kurset, og vis deltakerne sikkerhetsreglene før første kapp. Tilpass til lokalet og deltakernes alder.')
  tabell(s, [{ tittel: 'Aktivitet', b: 34 }, { tittel: 'Fare', b: 58 }, { tittel: 'Tiltak', b: 85 }], k.hms.map((r) => [{ tekst: r.aktivitet, vekt: 'bold' }, r.fare, r.tiltak]))
  s.under('Sikkerhetsregler for deltakerne')
  s.punkter([
    'Vernebriller på når noen sager, borer eller pusser i rommet.',
    'Emnet festes med tvinge – hold aldri emnet med hånden ved boring.',
    'Sag og bor bare på anvist stasjon, én om gangen.',
    'Langt hår settes opp; ingen løse skjerf eller snorer ved drill.',
    'Si fra med én gang om noen skader seg – også små kutt.',
  ], { str: 8.8 })
  s.under('Førstehjelp')
  s.punkter(['Førstehjelpsskrin med plaster, kompress og øyeskyll skal stå framme.', 'Kjenn til nærmeste legevakt og nødnummer 113.'], { str: 8.8 })
}

function elevark(s: Skriver, nr: string, steg: MonteringSteg[], deler: Del3D[]) {
  s.seksjon(nr, 'Elevark – mitt byggekort', 'Kopier én side til hver deltaker. Kryss av underveis.')
  s.f.tekst('Navn:', SL, s.y + 5, { str: 10, vekt: 'bold' })
  s.f.strek(SL + 13, s.y + 5.6, SL + 110, s.y + 5.6, { strek: C.tekst, bredde: 0.2 })
  s.f.tekst('Dato:', SL + 118, s.y + 5, { str: 10, vekt: 'bold' })
  s.f.strek(SL + 130, s.y + 5.6, SL + BREDDE, s.y + 5.6, { strek: C.tekst, bredde: 0.2 })
  s.y += 12
  const y0 = s.y
  tegnIso(s.f, deler.map((d) => ({ d, stil: 'normal' as const })), { x: SL + BREDDE - 62, y: y0, w: 60, h: 70 })
  let y = y0
  steg.forEach((st, i) => {
    avkryss(s.f, SL, y + 0.4, 4)
    s.f.tekst(`${i + 1}. ${st.tittel}`, SL + 7, y + 3.6, { str: 10 })
    y += 8
  })
  s.y = Math.max(y, y0 + 74) + 4
  s.under('Husk')
  const cel = BREDDE / 4
  s.plass(30)
  ;([['Vernebriller', 'vernebriller'], ['Fest emnet med tvinge', 'tvinge'], ['Lim i alle fuger', 'lim'], ['Puss kantene', 'sandpapir']] as Array<[string, IkonNavn]>).forEach(([t, ik], j) => ikonCelle(s.f, SL + j * cel, s.y, cel, ik, t))
  s.y += 30
}

function kursbevis(dok: Dok, inn: PlanInn, deler: Del3D[]): number {
  const f = dok.nySide('p')
  f.rekt(14, 14, 182, 269, { strek: C.aksent, bredde: 0.8 })
  f.rekt(17, 17, 176, 263, { strek: C.aksent, bredde: 0.25 })
  tegnLogo(f, inn, W / 2 - 15, 32, 8)
  f.tekst('KURSBEVIS', W / 2, 66, { str: 30, vekt: 'bold', juster: 'center', sperring: 2 })
  f.rekt(W / 2 - 12, 71, 24, 0.9, { strek: null, fyll: C.aksent })
  f.strek(45, 104, 165, 104, { strek: C.tekst, bredde: 0.3 })
  f.tekst('navn', W / 2, 109, { str: 8, farge: C.svak, juster: 'center' })
  f.tekst(`har bygget sin egen ${inn.tittel.toLowerCase()}`, W / 2, 124, { str: 14, juster: 'center' })
  tegnIso(f, deler.map((d) => ({ d, stil: 'normal' as const })), { x: 55, y: 134, w: 100, h: 92 })
  f.strek(30, 252, 95, 252, { strek: C.tekst, bredde: 0.3 })
  f.strek(115, 252, 180, 252, { strek: C.tekst, bredde: 0.3 })
  f.tekst('dato og sted', 62.5, 257, { str: 8, farge: C.svak, juster: 'center' })
  f.tekst('kursleder', 147.5, 257, { str: 8, farge: C.svak, juster: 'center' })
  return dok.antallSider - 1
}

// ── Hele heftet ─────────────────────────────────────────────────────────

export function tegnHefte(dok: Dok, inn: PlanInn, h: HefteInfo, ref?: Sidetall): PlanResultat & Sidetall {
  const { rader: pos, merkeFor } = byggPosisjoner(inn)
  const deler = inn.modell.filter((d) => d.trinn >= 0)
  const grupper = grupperPaaMerke(deler, merkeFor)
  const steg = inn.monteringPlan ?? []
  const metall = deler.some((d) => !d.tre && /plate|beslag/i.test(d.navn))

  // Tegninger med mål (oversikt).
  const { tegninger } = byggModellTegninger(inn.modell, { merkeFor, smaa: true })
  const ark: Ark[] = planleggArk(tegninger, 'T', 1, (tgs) => (tgs.length === 1 ? tgs[0].navn : 'Mål og snitt'))

  // Omslag og innholdsside (sidetallene kommer fra første pass).
  const f0 = dok.nySide('p')
  const f1 = dok.nySide('p')
  const seksjoner: Array<[string, string]> = []
  const start = (sider: number[], navn: string) => String(seksjoner.push([String(sider[sider.length - 1] + 1), navn]))

  const s = new Skriver(dok)
  forDuStarter(s, inn, h, steg, metall, start(s.sider, 'Før du starter'))
  s.nyDel()
  materialliste(s, inn, start(s.sider, 'Materialliste'), true)
  s.ny()
  const harMaler = maler(null, inn, '', grupper, pos) > 0
  delene(s, inn, start(s.sider, 'Delene'), grupper, pos, harMaler)
  s.nyDel()
  kappliste(s, inn, pos, start(s.sider, 'Kappliste'))
  if (harMaler) maler(s, inn, start([...s.sider, s.sider[s.sider.length - 1] + 1], 'Maler i full størrelse'), grupper, pos)

  // Tegningsark (liggende).
  if (ref) ark.forEach((a, i) => { a.side = ref.arkSider[i] })
  if (ark.length) seksjoner.push([String(dok.antallSider + 1), 'Tegninger med mål'])
  for (const a of ark) {
    const f = dok.nySide('l')
    a.side = dok.antallSider - 1
    tegnArk(f, a, inn, pos)
  }

  const s2 = new Skriver(dok)
  montering(s2, start(s2.sider, 'Montering steg for steg'), steg, deler, merkeFor)
  s2.nyDel(120)
  ferdig(s2, inn, start(s2.sider, 'Ferdig – stell og vedlikehold'), h, deler)

  let bevisSide: number | undefined
  if (h.kurs) {
    s2.ny()
    kursopplegg(s2, inn, start(s2.sider, 'Kursopplegg'), h)
    s2.ny()
    klassesett(s2, inn, start(s2.sider, 'Klassesett og forhåndskapp'), h, pos)
    s2.ny()
    hms(s2, start(s2.sider, 'HMS og risikovurdering'), h)
    s2.ny()
    elevark(s2, start(s2.sider, 'Elevark'), steg, deler)
    bevisSide = kursbevis(dok, inn, deler)
    seksjoner.push([String(bevisSide + 1), 'Kursbevis'])
  }

  omslag(f0, inn, h, deler, steg.length, harMaler)
  innholdSide(f1, inn, h, ref?.seksjoner ?? seksjoner, harMaler)

  // Topp- og bunntekst.
  const N = dok.antallSider
  const arkSider = new Set(ark.map((a) => a.side))
  for (let i = 1; i < N; i++) {
    if (i === bevisSide) continue
    const f = dok.side(i)
    if (arkSider.has(i)) {
      f.tekst(`Side ${i + 1} av ${N}`, 285, 14.6, { str: 6.2, farge: C.svak, juster: 'right' })
      continue
    }
    tegnLogo(f, inn, SL, 9, 4.4)
    f.tekst(`MONTERINGSHEFTE · ${inn.tittel}`.toUpperCase(), W - SR, 12.4, { str: 6.6, farge: C.svak, juster: 'right', sperring: 0.3 })
    f.strek(SL, 16, W - SR, 16, { bredde: 0.2, strek: C.linje })
    f.strek(SL, 285, W - SR, 285, { bredde: 0.2, strek: C.linje })
    f.tekst(`Plan-ID ${inn.planId} · ${inn.dato}`, SL, 289.5, { str: 6.6, farge: C.svak })
    f.tekst('minio.no', 105, 289.5, { str: 6.6, farge: C.svak, juster: 'center' })
    f.tekst(`Side ${i + 1} av ${N}`, W - SR, 289.5, { str: 6.6, farge: C.svak, juster: 'right' })
  }
  const sider: PlanResultat['sider'] = Array.from({ length: N }, () => ({ navn: '', type: 'tekst' as const }))
  sider[0] = { navn: 'Omslag', type: 'forside' }
  sider[1] = { navn: 'Innhold', type: 'info' }
  for (const a of ark) if (a.side !== undefined) sider[a.side] = { navn: `${a.nr} ${a.tittel}`, type: 'ark' }
  const starter = seksjoner.map(([side, navn]) => [Number(side) - 1, navn] as [number, string])
  let gjeldende = ''
  for (let i = 0; i < N; i++) {
    const st = starter.find(([sd]) => sd === i)
    if (st) gjeldende = st[1]
    if (!sider[i].navn) sider[i] = { navn: gjeldende || `Side ${i + 1}`, type: 'tekst' }
  }
  return { ark, antallSider: N, sider, arkSider: ark.map((a) => a.side), seksjoner, infoSide: 1 }
}
