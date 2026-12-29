/**
 * Fløy (tilbygg) på garasjen – en bod, en carport eller et isolert rom som
 * står inntil en av hovedveggene med pulttak som faller ut fra bygget.
 *
 * Fløyene er det som gjør grunnformen fri: hovedvolumet er alltid et
 * rektangel, og L-, T- og U-formen oppstår ved å henge én eller to fløyer på
 * sidene. Kunden kan flytte, forlenge og fjerne dem etterpå, så formknappene
 * er bare et utgangspunkt.
 *
 * Modulen er ren geometri + dimensjonering: den returnerer `Prisme[]` (samme
 * datastruktur som resten av garasjen) og vegglinjene fløyen bidrar med, så
 * åpninger kan plasseres på en fløyvegg på nøyaktig samme måte som på
 * hovedbygget. Ingen three.js her.
 *
 * Koordinater: x = bredde, z = dybde, y opp, alt i mm – som i `garasje.ts`.
 */

import { dimensjonerDrager, dimensjonerSperre, tverrsnitt } from '../dimensjonering'
import type { Dimensjonering, Flatelast } from '../dimensjonering'
import type { Taktekke } from '../laster'
import { rundOppKapp } from '../geometri'
import { boks, rad, rekt, iXY, iZY } from './felles-3d'
import type { KappInfo, P2, Prisme, V3 } from './felles-3d'
import { floyUtheng } from './garasje-modell'
import type { FloySpec, VeggId } from './garasje-modell'

const T = 48
const R = rundOppKapp

/** Vegglinje i fløyen – samme form som hovedbyggets, så åpninger kan feste seg. */
export interface FloyVegg {
  id: VeggId
  /** Langs-akse i verden. */
  akse: 'x' | 'z'
  /** Ytterliv-koordinat (z for vegger langs x, x for vegger langs z). */
  ytre: number
  /** Retning innover (+1/−1) langs normalen. */
  inn: number
  s0: number
  s1: number
  baerende: boolean
  /** Veggens topp (y) i hver ende av s-intervallet – pulttaket gir skrå topp. */
  yS0: number
  yS1: number
}

export interface FloyGeometri {
  spec: FloySpec
  /** Fotavtrykk i plan (x0, z0)–(x1, z1), ytterliv. */
  x0: number
  x1: number
  z0: number
  z1: number
  /** Veggtopp ved hovedbygget og ved ytterkant (y, mm). */
  yInne: number
  yUte: number
  /** Takfall i grader. */
  fall: number
  /** Hvor mye fløyen stikker forbi hver ende av hovedveggen (mm). */
  utheng: { for: number; bak: number }
  /** Spennretningen for sperrene: 'x' (fløy på venstre/høyre) eller 'z'. */
  spennAkse: 'x' | 'z'
  vegger: FloyVegg[]
  arealM2: number
}

export interface FloyResultat {
  geo: FloyGeometri
  deler: Prisme[]
  sperre: Dimensjonering
  /** Løpemeter og m² kledning, og m² tak – til materiallista. */
  kledningLm: number
  kledningM2: number
  takArealM2: number
  meldinger: string[]
  /** Byggeråd om fløyen (utheng, bæring) – til planens råd-kapittel. */
  raad: string[]
}

export interface FloyInput {
  spec: FloySpec
  /** Hovedbyggets utvendige mål (mm). */
  B: number
  D: number
  /** Hovedbyggets vegghøyde fra plate til overkant toppsvill (mm). */
  H: number
  /** Plateoverkant over terreng (mm). */
  slab: number
  /** Stenderdybde i hovedbygget (mm) – fløyen bruker samme. */
  dS: number
  taktekke: Taktekke
  flatelaster: Flatelast[]
  /** Kledningsbord: tykkelse, bredde, profil, prisnøkkel. */
  kledning: { t: number; b: number; profil: string; pris: string }
  kvalitet: string
  svillKvalitet: string
  /** Minste takfall fløyen skal ha (grader) – styres av taktekket. */
  minFall: number
}

/** Fotavtrykk og vegglinjer for en fløy. */
export function floyGeometri(inn: FloyInput): FloyGeometri {
  const { spec, B, D, H, slab, minFall } = inn
  const langsZ = spec.side === 'venstre' || spec.side === 'hoyre'
  const halv = spec.lengde / 2
  // Fløyen kan stikke forbi hovedbygget – det er vanlig for en bod eller
  // carport – så lenge den har nok anlegg mot veggen den henger i. Der den
  // stikker forbi, får opplegsbjelken en stolpe å bære på (se `uthengStolpe`).
  const vegglengde = langsZ ? D : B
  const uth = floyUtheng(spec.lengde, spec.forskyvning, vegglengde)
  const senter = uth.senter

  let x0: number, x1: number, z0: number, z1: number
  if (spec.side === 'venstre') {
    x1 = -B / 2
    x0 = x1 - spec.utstikk
    z0 = senter - halv
    z1 = senter + halv
  } else if (spec.side === 'hoyre') {
    x0 = B / 2
    x1 = x0 + spec.utstikk
    z0 = senter - halv
    z1 = senter + halv
  } else if (spec.side === 'bak') {
    z1 = -D / 2
    z0 = z1 - spec.utstikk
    x0 = senter - halv
    x1 = senter + halv
  } else {
    z0 = D / 2
    z1 = z0 + spec.utstikk
    x0 = senter - halv
    x1 = senter + halv
  }

  // Taket butter mot hovedveggen og faller utover. Festehøyden bestemmer hvor
  // på hovedveggen det skjer: standard er like under hovedbyggets toppsvill,
  // men settes den lavere, løsner fløyen fra hovedtaket og leser som et eget
  // volum.
  const toppFeste = slab + H - 60
  let yInne: number
  let yUte: number
  if (spec.tak === 'flatt') {
    // Funkis: fløyens egen høyde styrer, og taket har bare minimumsfall til
    // avrenning (SINTEF Byggforsk 525.207: ≥ 1:40). Da leser fløyen som en
    // egen kube i stedet for å henge i hovedtakets fall.
    const fallGrader = Math.max(2, Math.min(5, spec.takvinkel ?? 2))
    const stigning = spec.utstikk * Math.tan(rad(fallGrader))
    yUte = slab + spec.hoyde
    yInne = yUte + stigning
    // Taket må få plass under hovedbyggets toppsvill. Er fløyen for høy,
    // senkes den – fallet skal aldri snu innover mot veggen, for da drenerer
    // taket inn mot huset i stedet for ut.
    if (yInne > toppFeste) {
      yInne = toppFeste
      yUte = yInne - stigning
    }
  } else {
    yInne = spec.festehoyde > 0 ? Math.min(toppFeste, slab + spec.festehoyde) : toppFeste
    yUte = slab + spec.hoyde
    const minFallHoyde = spec.utstikk * Math.tan(rad(minFall))
    if (yInne - yUte < minFallHoyde) yUte = yInne - minFallHoyde
  }
  // Siste sikring: en fløy uten fall utover er en byggefeil, ikke et design.
  if (yUte >= yInne) yUte = yInne - Math.max(60, spec.utstikk * Math.tan(rad(2)))
  const fall = (Math.atan((yInne - yUte) / spec.utstikk) * 180) / Math.PI

  // Veggene: ytre vegg parallelt med hovedveggen + to returvegger.
  // Returveggene har skrå topp (fra yInne ved bygget til yUte ved ytterkant).
  const id = spec.id
  const vegger: FloyVegg[] = []
  if (langsZ) {
    const ytreX = spec.side === 'venstre' ? x0 : x1
    const innRetn = spec.side === 'venstre' ? 1 : -1
    vegger.push({ id: `${id}-ute`, akse: 'z', ytre: ytreX, inn: innRetn, s0: z0, s1: z1, baerende: true, yS0: yUte, yS1: yUte })
    // Returvegger langs x, fra hovedveggen ut til ytterveggen.
    const ux0 = Math.min(x0, x1)
    const ux1 = Math.max(x0, x1)
    // Topphøyde følger avstanden fra hovedbygget.
    const yVed = (x: number) => {
      const d = spec.side === 'venstre' ? -B / 2 - x : x - B / 2
      return yInne - (d / spec.utstikk) * (yInne - yUte)
    }
    vegger.push({ id: `${id}-v`, akse: 'x', ytre: z0, inn: 1, s0: ux0, s1: ux1, baerende: false, yS0: yVed(ux0), yS1: yVed(ux1) })
    vegger.push({ id: `${id}-h`, akse: 'x', ytre: z1, inn: -1, s0: ux0, s1: ux1, baerende: false, yS0: yVed(ux0), yS1: yVed(ux1) })
  } else {
    const ytreZ = spec.side === 'bak' ? z0 : z1
    const innRetn = spec.side === 'bak' ? 1 : -1
    vegger.push({ id: `${id}-ute`, akse: 'x', ytre: ytreZ, inn: innRetn, s0: x0, s1: x1, baerende: true, yS0: yUte, yS1: yUte })
    const uz0 = Math.min(z0, z1)
    const uz1 = Math.max(z0, z1)
    const yVed = (z: number) => {
      const d = spec.side === 'bak' ? -D / 2 - z : z - D / 2
      return yInne - (d / spec.utstikk) * (yInne - yUte)
    }
    vegger.push({ id: `${id}-v`, akse: 'z', ytre: x0, inn: 1, s0: uz0, s1: uz1, baerende: false, yS0: yVed(uz0), yS1: yVed(uz1) })
    vegger.push({ id: `${id}-h`, akse: 'z', ytre: x1, inn: -1, s0: uz0, s1: uz1, baerende: false, yS0: yVed(uz0), yS1: yVed(uz1) })
  }

  return {
    spec,
    x0,
    x1,
    z0,
    z1,
    yInne,
    yUte,
    fall,
    utheng: { for: uth.for, bak: uth.bak },
    spennAkse: langsZ ? 'x' : 'z',
    vegger,
    arealM2: ((x1 - x0) * (z1 - z0)) / 1e6,
  }
}

/**
 * Bygg fløyen: plate, bæring, pulttak og kledning.
 *
 * En carport får stolper i stedet for vegger og ingen kledning; bod og rom
 * får stenderverk c/c ≤ 600 med dobbel toppsvill, som hovedbygget.
 */
export function byggFloy(inn: FloyInput): FloyResultat {
  const { spec, slab, dS, kledning: kl, kvalitet, svillKvalitet } = inn
  const geo = floyGeometri(inn)
  const { x0, x1, z0, z1, yInne, fall } = geo
  const deler: Prisme[] = []
  const meldinger: string[] = []
  /** Byggeråd som hører til fløyen – ikke advarsler. */
  const raad: string[] = []
  const langsZ = geo.spennAkse === 'x'
  const apen = spec.bruk === 'carport'
  const funkis = spec.tak === 'flatt'
  // Funkis har ingen takutstikk – parapeten avslutter taket i stedet.
  const utStikk = funkis ? 0 : 300
  let orden = 0
  const ORD: Record<string, number> = {}
  const legg = (p: Omit<Prisme, 'kapp'> & { kapp?: Omit<KappInfo, 'orden'> }) => {
    deler.push({ ...p, kapp: p.kapp ? { ...p.kapp, orden: (ORD[p.navn] ??= orden++) } : undefined } as Prisme)
  }
  const pid = (s: string) => `${spec.id}-${s}`

  // ── Sperrer: spenner fra hovedveggen ut til ytterveggen ──
  const sperre = dimensjonerSperre({
    spennHorisontalM: spec.utstikk / 1000,
    vinkelGrader: fall,
    ccM: 0.6,
    tekke: inn.taktekke,
    sk: inn.flatelaster.filter((f) => f.type === 'sno').reduce((s, f) => s + f.qk, 0) || 3.5,
    tjenesteklasse: 2,
    opplegglengdeMm: dS,
  })
  if (!sperre.ok) meldinger.push(`Fløyen «${spec.id}» spenner ${Math.round(spec.utstikk / 100) / 10} m – sperrene holder ikke med standarddimensjon. Kort ned utstikket eller sett inn en drager.`)
  const hS = sperre.valgt.h
  const sperreProfil = `48 × ${hS} mm`
  const sperrePris = `bjelke-48x${hS}`

  // ── Betongplate ──
  legg({
    pid: pid('plate'),
    part: 'plate',
    navn: 'Betongplate (fløy)',
    profil: '100 mm armert',
    ...boks([x0 - 50, -300, z0 - 50], [x1 + 50, slab, z1 + 50]),
    flate: 'betong',
    explode: [0, -0.5, 0],
  })

  // ── Vegger / stolper ──
  const stTv = tverrsnitt(48, dS, 1, 'C24', dS === 98 ? 'stolpe-48x98' : `bjelke-48x${dS}`)
  const studProfil = stTv.profil
  const studPris = stTv.pris!

  /** Prisme langs en fløyvegg (samme konvensjon som hovedbyggets `veggBoks`). */
  const veggBoks = (v: FloyVegg, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number) => {
    const a = v.ytre + v.inn * d0
    const b = v.ytre + v.inn * d1
    const [n0, n1] = [Math.min(a, b), Math.max(a, b)]
    return v.akse === 'x' ? boks([s0, y0, n0], [s1, y1, n1]) : boks([n0, y0, s0], [n1, y1, s1])
  }

  for (const v of geo.vegger) {
    const lengde = v.s1 - v.s0
    const yTopp = (s: number) => v.yS0 + ((s - v.s0) / Math.max(1, lengde)) * (v.yS1 - v.yS0)
    // Carport: bare hjørnestolper (og mellomstolper ved lange spenn).
    const poser: number[] = []
    if (apen) {
      poser.push(v.s0 + T, v.s1 - T)
      const n = Math.max(1, Math.ceil(lengde / 2400))
      for (let i = 1; i < n; i++) poser.push(v.s0 + (i * lengde) / n)
    } else {
      const n = Math.max(1, Math.ceil(lengde / 600 - 1e-9))
      for (let i = 0; i <= n; i++) poser.push(Math.min(v.s1 - T / 2, Math.max(v.s0 + T / 2, v.s0 + (i * lengde) / n)))
    }
    // Returveggene deler hjørnestender med ytterveggen – hopp over den innerste.
    poser.forEach((s, i) => {
      const yT = yTopp(s) - 2 * T
      legg({
        pid: pid(`st-${v.id}-${i}`),
        part: 'konstruksjon',
        navn: apen ? 'Stolpe (fløy)' : 'Stender (fløy)',
        profil: apen ? '98 × 98 mm' : studProfil,
        ...veggBoks(v, s - (apen ? 49 : T / 2), s + (apen ? 49 : T / 2), slab + T, yT, 0, apen ? 98 : dS),
        flate: 'tre',
        darken: 0.86,
        kapp: { kvalitet, lengdeMm: R(yT - slab - T), prisId: apen ? 'stolpe-98x98' : studPris, kategori: 'konstruksjon' },
      })
    })
    // Bunnsvill og dobbel toppsvill.
    legg({
      pid: pid(`svill-${v.id}`),
      part: 'konstruksjon',
      navn: 'Bunnsvill (fløy)',
      profil: studProfil,
      ...veggBoks(v, v.s0, v.s1, slab, slab + T, 0, dS),
      flate: 'tre',
      darken: 0.78,
      explode: [0, -0.15, 0],
      kapp: { kvalitet: svillKvalitet, lengdeMm: R(lengde), prisId: studPris, kategori: 'konstruksjon', merknad: 'På svillmembran; betongskrue c/c ≤ 1000' },
    })
    for (let lag = 0; lag < 2; lag++) {
      // Toppsvilla følger takfallet på returveggene.
      const poly: P2[] = [
        [v.s0, v.yS0 - (2 - lag) * T],
        [v.s1, v.yS1 - (2 - lag) * T],
        [v.s1, v.yS1 - (1 - lag) * T],
        [v.s0, v.yS0 - (1 - lag) * T],
      ]
      const base = v.akse === 'x' ? iXY(poly, v.ytre + (v.inn > 0 ? 0 : -dS), dS) : iZY(poly, v.ytre + (v.inn > 0 ? 0 : -dS), dS)
      legg({
        pid: pid(`topp-${v.id}-${lag}`),
        part: 'konstruksjon',
        navn: lag ? 'Toppsvill øvre (fløy)' : 'Toppsvill nedre (fløy)',
        profil: studProfil,
        ...base,
        flate: 'tre',
        darken: 0.8,
        kapp: { kvalitet, lengdeMm: R(lengde), prisId: studPris, kategori: 'konstruksjon', merknad: lag ? 'Skjøter forskjøvet min. 1,2 m fra nedre' : undefined },
      })
    }
  }

  // ── Opplegsbjelke (ledger) på hovedveggen ──
  // Der fløyen stikker forbi hovedbygget har bjelken ingen vegg å boltes i.
  // Den spenner da fritt fra byggets hjørne ut til en stolpe i enden, og må
  // dimensjoneres for det spennet – ikke bare henge i lufta.
  const maksUtheng = Math.max(geo.utheng.for, geo.utheng.bak)
  let ledgerH = hS
  if (maksUtheng > 0) {
    const d = dimensjonerDrager({
      spennM: maksUtheng / 1000,
      lastbreddeM: spec.utstikk / 2000,
      flatelaster: inn.flatelaster,
      tjenesteklasse: 2,
      sidestottet: true,
      opplegglengdeMm: 98,
    })
    ledgerH = Math.max(hS, d.valgt.h)
    // Et utheng kunden har valgt bevisst er ikke et problem – stolpen og
    // bjelken står i 3D, kapplista og materiallista. Bare når bjelken ikke
    // holder er det noe å advare om.
    if (!d.ok) meldinger.push(`Fløyen «${spec.navn ?? spec.id}» stikker ${Math.round(maksUtheng / 100) / 10} m forbi garasjen. Bjelken over uthenget holder ikke med standarddimensjon – kort inn uthenget eller få bjelken prosjektert.`)
    else raad.push(`«${spec.navn ?? spec.id}» stikker ${Math.round(maksUtheng / 100) / 10} m forbi garasjen. Opplegsbjelken (${d.valgt.profil}) spenner fritt der og bæres av en 98 × 98 stolpe i enden – sett den i stolpesko på eget punktfundament under frostfri dybde.`)
  }
  const ledgerTv = tverrsnitt(48, ledgerH, 1, 'C24', `bjelke-48x${ledgerH}`)
  {
    const yL = yInne - 2 * T
    const base = langsZ
      ? boks([spec.side === 'venstre' ? x1 : x0 - T, yL, z0], [spec.side === 'venstre' ? x1 + T : x0, yL + ledgerH, z1])
      : boks([x0, yL, spec.side === 'bak' ? z1 : z0 - T], [x1, yL + ledgerH, spec.side === 'bak' ? z1 + T : z0])
    legg({
      pid: pid('ledger'),
      part: 'konstruksjon',
      navn: 'Opplegsbjelke mot garasjevegg',
      profil: ledgerTv.profil,
      ...base,
      flate: 'tre',
      darken: 0.82,
      kapp: { kvalitet, lengdeMm: R(langsZ ? z1 - z0 : x1 - x0), prisId: ledgerTv.pris ?? sperrePris, kategori: 'konstruksjon', merknad: maksUtheng > 0 ? 'Boltes gjennom hovedveggens stendere c/c ≤ 600; fritt spenn forbi bygget bæres av stolpe' : 'Boltes gjennom hovedveggens stendere c/c ≤ 600 – ikke bare i kledningen' },
    })
  }

  // Takflatens geometri – delt av sperrer, dekke og terrassen oppå.
  const uInneG = langsZ ? (spec.side === 'venstre' ? x1 : x0) : spec.side === 'bak' ? z1 : z0
  const uUteG = langsZ ? (spec.side === 'venstre' ? x0 : x1) : spec.side === 'bak' ? z0 : z1
  const retnG = Math.sign(uUteG - uInneG)
  const tanFG = Math.tan(rad(fall))
  /** Overkant sperre ved avstanden u fra hovedveggen. */
  const sperreTopp = (u: number) => yInne - 2 * T + hS - Math.abs(u - uInneG) * tanFG
  /** Overkant ferdig tak-/terrasseflate. */
  const dekkeTopp = (u: number) => sperreTopp(u) + 18 + (spec.terrasse ? 28 : 8)

  // ── Stolper under uthenget ──
  // Enden som stikker forbi hovedbygget bærer opplegsbjelken, og må stå på
  // eget punktfundament under frostfri dybde.
  for (const [ende, lengdeUt] of [[-1, geo.utheng.bak], [1, geo.utheng.for]] as Array<[number, number]>) {
    if (lengdeUt <= 0) continue
    const sPos = langsZ ? (ende < 0 ? z0 : z1) : ende < 0 ? x0 : x1
    const u = uInneG
    const halvT = 49
    const yTopp = yInne - 2 * T
    legg({
      pid: pid(`uthengstolpe-${ende > 0 ? 'f' : 'b'}`),
      part: 'konstruksjon',
      navn: 'Stolpe under utheng',
      profil: '98 × 98 mm',
      ...(langsZ
        ? boks([u - halvT, slab, sPos - (ende > 0 ? 98 : 0)], [u + halvT, yTopp, sPos + (ende > 0 ? 0 : 98)])
        : boks([sPos - (ende > 0 ? 98 : 0), slab, u - halvT], [sPos + (ende > 0 ? 0 : 98), yTopp, u + halvT])),
      flate: 'tre',
      darken: 0.84,
      kapp: { kvalitet: svillKvalitet, lengdeMm: R(yTopp - slab), prisId: 'stolpe-98x98', kategori: 'konstruksjon', merknad: 'Bærer opplegsbjelken der fløyen stikker forbi garasjen; stolpesko på punktfundament' },
    })
  }

  // ── Sperrer ──
  {
    const langs = langsZ ? [z0, z1] : [x0, x1]
    const lengdeLangs = langs[1] - langs[0]
    const n = Math.max(1, Math.ceil(lengdeLangs / 600 - 1e-9))
    for (let i = 0; i <= n; i++) {
      const s = Math.min(langs[1] - T, Math.max(langs[0], langs[0] + (i * lengdeLangs) / n))
      // Sperra i sitt eget vertikalplan: fra hovedveggen (høy) til ytterkant (lav).
      const uInne = uInneG
      const retn = retnG
      const yVed = sperreTopp
      const uEnd = uUteG + retn * utStikk
      const poly: P2[] = [
        [uInne, yVed(uInne) - hS],
        [uEnd, yVed(uEnd) - hS],
        [uEnd, yVed(uEnd)],
        [uInne, yVed(uInne)],
      ]
      const base = langsZ ? iXY(poly, s, T) : iZY(poly.map(([u, y]) => [u, y] as P2), s, T)
      legg({
        pid: pid(`sperre-${i}`),
        part: 'spaer',
        navn: 'Sperre (fløy)',
        profil: sperreProfil,
        ...base,
        flate: 'tre',
        darken: 0.9,
        explode: [0, 0.5, 0],
        kapp: {
          kvalitet,
          lengdeMm: R((spec.utstikk + utStikk) / Math.cos(rad(fall))),
          prisId: sperrePris,
          kategori: 'konstruksjon',
          endeA: { vinkel: Math.round(fall * 10) / 10, type: 'gjaering', merknad: 'loddkutt mot opplegsbjelken' },
          endeB: { vinkel: Math.round(fall * 10) / 10, type: 'gjaering' },
          merknad: 'Fuglemunn over ytterveggens toppsvill',
        },
      })
    }
  }

  // ── Takplate og tekking ──
  {
    const uInne = uInneG
    const yVed = sperreTopp
    const uEnd = uUteG + retnG * utStikk
    const sA = (langsZ ? z0 : x0) - (funkis ? 0 : 100)
    const sB = (langsZ ? z1 : x1) + (funkis ? 0 : 100)
    for (const [navn, tykk, dy, flate] of [
      ['Takplate 18 mm kryssfiner (fløy)', 18, 0, 'plate'],
      [spec.terrasse ? 'Terrassebord (fløy)' : 'Taktekke (fløy)', spec.terrasse ? 28 : 8, 18, spec.terrasse ? 'tre' : 'tekke'],
    ] as Array<[string, number, number, 'plate' | 'tekke' | 'tre']>) {
      const poly: P2[] = [
        [uInne, yVed(uInne) + dy],
        [uEnd, yVed(uEnd) + dy],
        [uEnd, yVed(uEnd) + dy + tykk],
        [uInne, yVed(uInne) + dy + tykk],
      ]
      const base = langsZ ? iXY(poly, sA, sB - sA) : iZY(poly, sA, sB - sA)
      legg({ pid: pid(navn.slice(0, 6)), part: 'tak', navn, profil: spec.terrasse ? '28 × 120 mm' : '', ...base, flate, darken: 0.95 })
    }
  }

  // ── Parapet (funkis) ──
  // Oppkant rundt de tre ytterveggene, så takflaten ikke synes og fløyen
  // leser som en egen kube. Mot hovedveggen trengs ingen – der tar veggen over.
  let parapetY = 0
  if (funkis && !spec.terrasse) {
    parapetY = Math.max(dekkeTopp(uInneG), dekkeTopp(uUteG)) + 150
    for (const v of geo.vegger) {
      const lengde = v.s1 - v.s0
      const yBunn = Math.min(v.yS0, v.yS1) - 2 * T
      const n = Math.max(2, Math.ceil(lengde / 600 - 1e-9))
      for (let i = 0; i <= n; i++) {
        const sPos = Math.min(v.s1 - T / 2, Math.max(v.s0 + T / 2, v.s0 + (i * lengde) / n))
        legg({ pid: pid(`parapet-st-${v.id}-${i}`), part: 'konstruksjon', navn: 'Parapetstender (fløy)', profil: '48 × 98 mm', ...veggBoks(v, sPos - T / 2, sPos + T / 2, yBunn, parapetY - T, 0, 98), flate: 'tre', darken: 0.86, kapp: { kvalitet, lengdeMm: R(parapetY - T - yBunn), prisId: 'stolpe-48x98', kategori: 'konstruksjon' } })
      }
      legg({ pid: pid(`parapet-topp-${v.id}`), part: 'konstruksjon', navn: 'Parapet toppsvill (fløy)', profil: '48 × 98 mm', ...veggBoks(v, v.s0, v.s1, parapetY - T, parapetY, 0, 98), flate: 'tre', darken: 0.8, kapp: { kvalitet, lengdeMm: R(lengde), prisId: 'stolpe-48x98', kategori: 'konstruksjon' } })
      legg({ pid: pid(`parapet-opp-${v.id}`), part: 'tak', navn: 'Oppbrett takpapp (fløy)', profil: '2-lags', ...veggBoks(v, v.s0, v.s1, yBunn, parapetY, 98, 106), flate: 'tekke' })
      legg({ pid: pid(`parapet-beslag-${v.id}`), part: 'tak', navn: 'Gesimsbeslag (fløy)', profil: 'lakkert stål', ...veggBoks(v, v.s0 - 20, v.s1 + 20, parapetY, parapetY + 8, -30, 130), flate: 'metall', farge: 0x3d4146 })
    }
  }

  // ── Rekkverk ved takterrasse (TEK17 § 12-15: 1,2 m ved fallhøyde > 10 m, ellers 0,9 m) ──
  if (spec.terrasse) {
    // TEK17 § 12-15: rekkverk ved fallhøyde > 0,5 m, høyde minst 1,0 m.
    const hRekk = 1000
    // Håndlista skal være vannrett, så den legges på takflatens høyeste punkt.
    const yHand = Math.max(dekkeTopp(uInneG), dekkeTopp(uUteG)) + hRekk
    for (const v of geo.vegger) {
      // Stolpene står på takflaten; på returveggene varierer den med fallet.
      const uVed = (sPos: number) => (v.akse === (langsZ ? 'z' : 'x') ? uUteG : sPos)
      const n = Math.max(2, Math.ceil((v.s1 - v.s0) / 900))
      for (let i = 0; i <= n; i++) {
        const sPos = Math.min(v.s1 - 24, Math.max(v.s0 + 24, v.s0 + (i * (v.s1 - v.s0)) / n))
        const yBunn = dekkeTopp(uVed(sPos))
        legg({
          pid: pid(`rekk-${v.id}-${i}`),
          part: 'gjerde',
          navn: 'Rekkverkstolpe (terrasse)',
          profil: '48 × 98 mm',
          ...veggBoks(v, sPos - 24, sPos + 24, yBunn, yHand, 0, 98),
          flate: 'tre',
          darken: 0.88,
          kapp: { kvalitet, lengdeMm: R(yHand - yBunn), prisId: 'stolpe-48x98', kategori: 'konstruksjon', merknad: 'Boltes gjennom sperre/rem – ikke bare i dekket' },
        })
      }
      legg({
        pid: pid(`handlist-${v.id}`),
        part: 'gjerde',
        navn: 'Håndlist (terrasse)',
        profil: '48 × 98 mm',
        ...veggBoks(v, v.s0, v.s1, yHand, yHand + 48, 0, 98),
        flate: 'tre',
        darken: 0.86,
        kapp: { kvalitet, lengdeMm: R(v.s1 - v.s0), prisId: 'stolpe-48x98', kategori: 'konstruksjon' },
      })
    }
  }

  // ── Kledning (stående bord på de tre ytterveggene) ──
  let kledningLm = 0
  let kledningM2 = 0
  if (!apen) {
    let k = 0
    for (const v of geo.vegger) {
      const lengde = v.s1 - v.s0
      const nB = Math.max(1, Math.round(lengde / (kl.b + 3)))
      const steg = lengde / nB
      for (let i = 0; i < nB; i++) {
        const sc = v.s0 + (i + 0.5) * steg
        const bb = steg - 3
        const yT = parapetY > 0 ? parapetY - 4 : v.yS0 + ((sc - v.s0) / Math.max(1, lengde)) * (v.yS1 - v.yS0)
        const y0 = slab - 30
        const h = yT - y0
        if (h < 100) continue
        const poly: P2[] = rekt(sc - bb / 2, y0, sc + bb / 2, yT)
        const ut = v.ytre + v.inn * -2
        const base = v.akse === 'x' ? iXY(poly, v.inn < 0 ? ut : ut - kl.t, kl.t) : iZY(poly, v.inn < 0 ? ut : ut - kl.t, kl.t)
        legg({
          pid: pid(`kled-${k++}`),
          part: 'kledning',
          navn: 'Kledning (fløy)',
          profil: kl.profil,
          ...base,
          flate: 'tre',
          darken: 0.93,
          kapp: { kvalitet, lengdeMm: R(h), prisId: kl.pris, kategori: 'kledning' },
        })
        kledningLm += h / 1000
        kledningM2 += (h * steg) / 1e6
      }
    }
  }

  const takArealM2 = (((spec.utstikk + utStikk) / Math.cos(rad(fall))) * (langsZ ? z1 - z0 : x1 - x0)) / 1e6

  return { geo, deler, sperre, kledningLm, kledningM2, takArealM2, meldinger, raad }
}

/** Alle fløyvegger samlet – til åpningsplassering. */
export const floyVeggLinjer = (res: FloyResultat[]): FloyVegg[] => res.flatMap((r) => r.geo.vegger)

/** Grunnflate fløyene legger til (m²) – teller med i BYA. */
export const floyAreal = (res: FloyResultat[]): number => res.reduce((s, r) => s + r.geo.arealM2, 0)

/** Hjelper til `void`-bruk av ubrukte importer i strenge byggeoppsett. */
export type { V3 }
