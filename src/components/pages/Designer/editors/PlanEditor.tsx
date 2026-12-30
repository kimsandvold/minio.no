import { useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../../shared/Icon'
import type { DesignConfig } from '../../../../designer/types'
import { garasjePlan, garasjeVegghoyde } from '../../../../designer/templates/garasje'
import type { PlanVegg } from '../../../../designer/templates/garasje'
import {
  DOR_BREDDE,
  DOR_HOYDE,
  FELT,
  VINDU_BREDDE,
  VINDU_BRYSTNING,
  VINDU_HOYDE,
  antallOverlapp,
  floyEndringOk,
  floyGrense,
  floyNavn,
  floyRekt,
  formFraFloyer,
  gjeldendeFloyer,
  kanIntegreres,
  maksDelLengde,
  nyId,
  skrivListe,
  takForDeler,
} from '../../../../designer/templates/garasje-modell'
import type { ApningSpec, ApningType, FloySpec, HovedVegg } from '../../../../designer/templates/garasje-modell'

/**
 * «Plan» – grunnflaten sett ovenfra, der kunden drar opp bygget før noe annet.
 *
 * Dette er første steg i flyten: layout → vegger → åpninger → kledning → tak.
 * Å tegne omrisset i 2D er både raskere og mer presist enn å dra i en 3D-modell
 * man samtidig må rotere, og det er slik man faktisk tenker på et bygg når
 * idéen skal ned på papir.
 *
 * Editoren skriver til de samme config-feltene som resten av verktøyet
 * (`bredde`, `dybde`, `floyer`), så 3D-modellen, materiallista og tegningene
 * følger med umiddelbart.
 */

/** Hvor mye luft rundt bygget i tegneflata (mm). */
const MARG = 1400
const MIN_B = 2400
const MAKS_B = 9000
const MIN_D = 3000
const MAKS_D = 12000
const MIN_FLOY = 1200
const MAKS_FLOY = 14000
/** Minste avstand mellom to åpninger på samme vegg (plass til stendere). */
const APN_LUFT = 300

const APN: Record<ApningType, { navn: string; ikon: string; bredde: number; hoyde: number }> = {
  dor: { navn: 'Dør', ikon: 'faDoorOpen', bredde: DOR_BREDDE, hoyde: DOR_HOYDE },
  vindu: { navn: 'Vindu', ikon: 'faWindowMaximize', bredde: VINDU_BREDDE, hoyde: VINDU_HOYDE },
  port: { navn: 'Port', ikon: 'faWarehouse', bredde: 2400, hoyde: 2100 },
}
const KANT: Record<string, 'v' | 'h' | 'f' | 'b'> = { venstre: 'v', hoyre: 'h', front: 'f', bak: 'b' }
/** Vanlige bredder (mm) å velge mellom med ett trykk. */
const BREDDER: Record<ApningType, number[]> = { dor: [800, 900, 1000], vindu: [600, 900, 1200, 1500, 1800], port: [2400, 2500, 2700, 3000] }

/** En linje kanten har festet seg til, vist mens man drar. */
interface Hjelpelinje { akse: 'x' | 'z'; verdi: number }

type Drag =
  | { slag: 'hoved'; kant: 'v' | 'h' | 'f' | 'b'; startB: number; startD: number }
  | { slag: 'apning'; id: string; grep: number }
  | { slag: 'floy-flytt'; id: string; start: FloySpec }
  | { slag: 'floy-ut'; id: string; start: FloySpec }
  | { slag: 'floy-ende'; id: string; ende: -1 | 1; start: FloySpec }

interface Props {
  config: DesignConfig
  patch: (p: Partial<DesignConfig>) => void
  disabled?: boolean
  valgtElement?: string | null
}

export default function PlanEditor({ config, patch, disabled, valgtElement }: Props) {
  const B = Number(config.bredde ?? 360) * 10
  const D = Number(config.dybde ?? 600) * 10
  const floyer = useMemo(() => gjeldendeFloyer(config, B, D), [config, B, D])
  const planen = useMemo(() => garasjePlan(config), [config])
  const apninger = useMemo(() => planen.apninger.map((a) => a.spec), [planen])
  const [valgt, setValgt] = useState<string | null>(null)
  const [beskjed, setBeskjed] = useState<string | null>(null)
  // Klikk i 3D velger samme element her, men låser ikke valget i planen.
  const [sisteKlikk, setSisteKlikk] = useState<string | null>(null)
  if (valgtElement && valgtElement !== sisteKlikk) {
    setSisteKlikk(valgtElement)
    setValgt(valgtElement)
  }
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const startRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 })
  // Tegneflata vokser med bygget. Skalerer den seg midt i et drag, flytter
  // modellkoordinatene seg under fingeren og draget løper løpsk – derfor
  // fryses målestokken fra draget startet.
  const frystRamme = useRef<{ x0: number; z0: number; b: number; h: number } | null>(null)
  // Hvor mange mm én skjermpiksel er – snappingen skal kjennes lik uansett
  // hvor stort bygget er tegnet.
  const mmPerPx = useRef(10)
  const [hjelpelinjer, setHjelpelinjer] = useState<Hjelpelinje[]>([])
  /** Slingringsmonn for snapping, ~9 px uansett målestokk. */
  const toleranse = () => mmPerPx.current * 9

  const aktiv = valgt

  /** Skriv lista – men la aldri to rom stå oppå hverandre: draget stopper der de møtes. */
  const skrivFloyer = (liste: FloySpec[]) => {
    if (!floyEndringOk(floyer, liste, B, D)) return false
    patch({ ...skrivListe(FELT.floyer, liste), form: formFraFloyer(liste, B, D), ...(liste.some((f) => f.integrert) ? takForDeler(config) : {}) })
    return true
  }
  const skrivApninger = (liste: ApningSpec[]) => patch(skrivListe(FELT.apninger, liste))
  /**
   * Endre en fløy under et drag. Støter den mot naboen, legges den helt inntil
   * i stedet for å bli hengende igjen der den var – også når man drar fort.
   */
  const endre = (id: string, felt: Partial<Pick<FloySpec, 'utstikk' | 'lengde' | 'forskyvning'>>) => {
    const f = floyer.find((x) => x.id === id)
    if (!f) return
    const med = (andel: number) => {
      const ny = { ...f }
      for (const k of Object.keys(felt) as Array<keyof typeof felt>) ny[k] = Math.round(f[k] + (felt[k]! - f[k]) * andel)
      return floyer.map((x) => (x.id === id ? ny : x))
    }
    if (skrivFloyer(med(1))) return
    let lav = 0
    let hoy = 1
    for (let i = 0; i < 14; i++) {
      const midt = (lav + hoy) / 2
      if (floyEndringOk(floyer, med(midt), B, D)) lav = midt
      else hoy = midt
    }
    if (lav > 0.001) skrivFloyer(med(lav))
  }

  // ── Dører, vinduer og porter ──────────────────────────────────────
  /** Er det plass til en åpning her? */
  const ledig = (vegg: PlanVegg, s: number, bredde: number, utenom?: string) =>
    s - bredde / 2 >= vegg.s0 - 1 && s + bredde / 2 <= vegg.s1 + 1 &&
    planen.apninger.every((a) => a.spec.id === utenom || a.vegg.id !== vegg.id || s + bredde / 2 + APN_LUFT <= a.a || s - bredde / 2 - APN_LUFT >= a.b)

  /** Nærmeste ledige plass på en vegg, eller null. */
  const naermeste = (vegg: PlanVegg, onske: number, bredde: number, utenom?: string): number | null => {
    const lo = vegg.s0 + bredde / 2
    const hi = vegg.s1 - bredde / 2
    if (hi < lo) return null
    const kand = [klem(onske, lo, hi), lo, hi]
    for (const a of planen.apninger) {
      if (a.spec.id !== utenom && a.vegg.id === vegg.id) kand.push(a.a - APN_LUFT - bredde / 2, a.b + APN_LUFT + bredde / 2)
    }
    return kand.filter((s) => ledig(vegg, s, bredde, utenom)).sort((p, q) => Math.abs(p - onske) - Math.abs(q - onske))[0] ?? null
  }

  const leggApning = (type: ApningType) => {
    const { bredde, hoyde } = APN[type]
    // Port helst foran; dør og vindu på den veggen med best plass.
    const vegger = [...planen.vegger].sort((p, q) => (type === 'port' ? Number(q.id === 'front') - Number(p.id === 'front') : 0) || q.s1 - q.s0 - (p.s1 - p.s0))
    for (const v of vegger) {
      const s = naermeste(v, (v.s0 + v.s1) / 2, bredde)
      if (s === null) continue
      const brystning = type === 'vindu' ? VINDU_BRYSTNING : 0
      const ny: ApningSpec = { id: nyId(type, apninger), vegg: v.id, senter: Math.round(s - v.midt), bredde, hoyde: Math.min(hoyde, garasjeVegghoyde(config) - brystning), brystning, type, etasje: 0 }
      skrivApninger([...apninger, ny])
      setValgt(ny.id)
      setBeskjed(null)
      return
    }
    setBeskjed(`Det er ikke plass til flere ${type === 'port' ? 'porter' : type === 'dor' ? 'dører' : 'vinduer'}. Gjør bygget større eller fjern en åpning.`)
  }

  const endreBredde = (id: string, bredde: number) => {
    const a = planen.apninger.find((x) => x.spec.id === id)
    if (!a) return
    let best: { v: PlanVegg; s: number } | null = null
    for (const v of planen.vegger.filter((x) => x.id === a.vegg.id)) {
      const s = naermeste(v, (a.a + a.b) / 2, bredde, id)
      if (s !== null && (!best || Math.abs(s - (a.a + a.b) / 2) < Math.abs(best.s - (a.a + a.b) / 2))) best = { v, s }
    }
    if (!best) { setBeskjed('Så bred åpning får ikke plass på denne veggen. Dra den til en lengre vegg først.'); return }
    const { v, s } = best
    setBeskjed(null)
    skrivApninger(apninger.map((x) => (x.id === id ? { ...x, bredde, senter: Math.round(s - v.midt) } : x)))
  }

  // ── Tegneflate ────────────────────────────────────────────────────
  // Omfatter hele bygget med fløyer, så hele planen alltid er synlig.
  const ramme = useMemo(() => {
    let x0 = -B / 2
    let x1 = B / 2
    let z0 = -D / 2
    let z1 = D / 2
    for (const f of floyer) {
      const g = floyRekt(f, B, D)
      x0 = Math.min(x0, g.x0)
      x1 = Math.max(x1, g.x1)
      z0 = Math.min(z0, g.z0)
      z1 = Math.max(z1, g.z1)
    }
    return { x0: x0 - MARG, x1: x1 + MARG, z0: z0 - MARG, z1: z1 + MARG }
  }, [B, D, floyer])

  const bredde = ramme.x1 - ramme.x0
  const hoyde = ramme.z1 - ramme.z0

  /** Klientkoordinat → modellkoordinat (mm). */
  const tilModell = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r) return { x: 0, z: 0 }
    const f = frystRamme.current ?? { x0: ramme.x0, z0: ramme.z0, b: bredde, h: hoyde }
    return {
      x: f.x0 + ((e.clientX - r.left) / r.width) * f.b,
      z: f.z0 + ((e.clientY - r.top) / r.height) * f.h,
    }
  }

  const rund = (v: number) => Math.round(v / 100) * 100

  const start = (d: Drag) => (e: React.PointerEvent) => {
    if (disabled) return
    e.stopPropagation()
    dragRef.current = d
    frystRamme.current = { x0: ramme.x0, z0: ramme.z0, b: bredde, h: hoyde }
    const r = svgRef.current?.getBoundingClientRect()
    mmPerPx.current = r && r.width ? bredde / r.width : 10
    startRef.current = tilModell(e)
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
  }

  /**
   * Linjene en kant kan feste seg til: hovedbyggets vegger og midtlinjer, og
   * kantene på de andre fløyene. Elementet man drar i er ikke med – en kant
   * skal ikke snappe til seg selv.
   */
  const snapplinjer = (utenomId?: string) => {
    const x: number[] = [-B / 2, B / 2, 0]
    const z: number[] = [-D / 2, D / 2, 0]
    for (const f of floyer) {
      if (f.id === utenomId) continue
      const g = floyRekt(f, B, D)
      x.push(g.x0, g.x1)
      z.push(g.z0, g.z1)
    }
    return { x, z }
  }

  /** Nærmeste linje innenfor slingringsmonnet, ellers verdien uendret. */
  const snapp = (verdi: number, kandidater: number[], akse: 'x' | 'z', treff: Hjelpelinje[]) => {
    let best: number | null = null
    for (const k of kandidater) {
      if (Math.abs(k - verdi) > toleranse()) continue
      if (best === null || Math.abs(k - verdi) < Math.abs(best - verdi)) best = k
    }
    if (best === null) return verdi
    treff.push({ akse, verdi: best })
    return best
  }

  const flytt = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d || disabled) return
    const p = tilModell(e)
    const dx = p.x - startRef.current.x
    const dz = p.z - startRef.current.z
    const treff: Hjelpelinje[] = []

    if (d.slag === 'apning') {
      // Åpningen følger pekeren og hopper til nærmeste yttervegg med plass.
      const a = apninger.find((x) => x.id === d.id)
      if (!a) return
      let best: { v: PlanVegg; s: number; avst: number } | null = null
      for (const v of planen.vegger) {
        const [langs, tvers] = v.akse === 'x' ? [p.x, p.z] : [p.z, p.x]
        const grep = v.id === a.vegg ? d.grep : 0
        let s = naermeste(v, Math.round((langs - grep) / 50) * 50, a.bredde, a.id)
        if (s === null) continue
        // Fester seg midt på veggen.
        const midt = (v.s0 + v.s1) / 2
        if (Math.abs(s - midt) < toleranse() && ledig(v, midt, a.bredde, a.id)) s = midt
        const avst = Math.hypot(tvers - v.ytre, langs - grep - s)
        if (!best || avst < best.avst) best = { v, s, avst }
      }
      if (best) {
        const { v, s } = best
        if (Math.abs(s - (v.s0 + v.s1) / 2) < 1) treff.push({ akse: v.akse, verdi: s })
        const senter = Math.round(s - v.midt)
        if (v.id !== a.vegg || senter !== a.senter) skrivApninger(apninger.map((x) => (x.id === a.id ? { ...x, vegg: v.id, senter } : x)))
      }
      setHjelpelinjer(treff)
      return
    }

    if (d.slag === 'hoved') {
      // Kantene drar symmetrisk om midten, som i 3D-håndtakene. Det er selve
      // ytterkanten som snapper, ikke bredden – ellers fester den seg til
      // halve avstanden og føles tilfeldig.
      const linjer = snapplinjer()
      if (d.kant === 'v' || d.kant === 'h') {
        const tegn = d.kant === 'h' ? 1 : -1
        const kant = snapp((tegn * klem(d.startB + tegn * dx * 2, MIN_B, MAKS_B)) / 2, linjer.x, 'x', treff)
        patch({ bredde: Math.round(klem(tegn * kant * 2, MIN_B, MAKS_B) / 100) * 10 })
      } else {
        const tegn = d.kant === 'f' ? 1 : -1
        const kant = snapp((tegn * klem(d.startD + tegn * dz * 2, MIN_D, MAKS_D)) / 2, linjer.z, 'z', treff)
        patch({ dybde: Math.round(klem(tegn * kant * 2, MIN_D, MAKS_D) / 100) * 10 })
      }
      setHjelpelinjer(treff)
      return
    }

    const f = floyer.find((x) => x.id === d.id)
    if (!f) return
    const langsZ = f.side === 'venstre' || f.side === 'hoyre'
    const langs = langsZ ? dz : dx
    const ut = langsZ ? dx : dz
    const utTegn = f.side === 'venstre' || f.side === 'bak' ? -1 : 1
    const langsAkse = langsZ ? 'z' : 'x'
    const utAkse = langsZ ? 'x' : 'z'
    const linjer = snapplinjer(f.id)
    const langsKand = langsZ ? linjer.z : linjer.x
    const utKand = langsZ ? linjer.x : linjer.z
    // Veggen fløyen henger på – uthengets nullpunkt.
    const feste = utTegn * ((langsZ ? B : D) / 2)

    if (d.slag === 'floy-flytt') {
      const grense = floyGrense(d.start, langsZ ? D : B)
      let senter = klem(d.start.forskyvning + langs, -grense, grense)
      // Begge ender kan feste seg; den som er nærmest en linje vinner.
      const halv = d.start.lengde / 2
      const a = snapp(senter - halv, langsKand, langsAkse, treff)
      const b2 = snapp(senter + halv, langsKand, langsAkse, treff)
      if (a !== senter - halv) senter = a + halv
      else if (b2 !== senter + halv) senter = b2 - halv
      endre(f.id, { forskyvning: rund(klem(senter, -grense, grense)) })
    } else if (d.slag === 'floy-ut') {
      const ytre = snapp(feste + utTegn * klem(d.start.utstikk + ut * utTegn, MIN_FLOY, 6000), utKand, utAkse, treff)
      endre(f.id, { utstikk: rund(klem((ytre - feste) * utTegn, MIN_FLOY, 6000)) })
    } else {
      // Dra i en ende: motsatt ende står stille. Det er enden man drar i som
      // snapper, og lengden følger av hvor den havner.
      const startSenter = klem(d.start.forskyvning, -floyGrense(d.start, langsZ ? D : B), floyGrense(d.start, langsZ ? D : B))
      const fast = startSenter - d.ende * (d.start.lengde / 2)
      const draddEnde = snapp(startSenter + d.ende * (d.start.lengde / 2) + langs, langsKand, langsAkse, treff)
      const kant = d.start.integrert ? klem(draddEnde, -(langsZ ? D : B) / 2, (langsZ ? D : B) / 2) : draddEnde
      const nyLengde = klem(Math.abs(kant - fast), MIN_FLOY, d.start.integrert ? maksDelLengde(config, f.side, B, D) : MAKS_FLOY)
      const senter = fast + d.ende * (nyLengde / 2)
      const grense = floyGrense({ ...d.start, lengde: nyLengde }, langsZ ? D : B)
      endre(f.id, { lengde: rund(nyLengde), forskyvning: rund(klem(senter, -grense, grense)) })
    }
    setHjelpelinjer(treff)
  }

  const slipp = () => {
    dragRef.current = null
    frystRamme.current = null
    setHjelpelinjer([])
  }

  const leggTil = (side: HovedVegg) => {
    const langsZ = side === 'venstre' || side === 'hoyre'
    const ny: FloySpec = {
      id: nyId('f', floyer),
      side,
      utstikk: Math.round(Math.min(3000, Math.max(1800, B * 0.6))),
      lengde: Math.round((langsZ ? D : B) * 0.5),
      forskyvning: 0,
      hoyde: 2200,
      festehoyde: 0,
      bruk: 'bod',
      tak: 'pult',
      terrasse: false,
    }
    // Naboen kan stikke forbi hjørnet: flytt det nye så langt det må, ellers si fra.
    const g = floyGrense(ny, langsZ ? D : B)
    for (let d = 0; d <= g; d += 100) {
      for (const forskyvning of [d, -d]) {
        if (antallOverlapp([...floyer, { ...ny, forskyvning }], B, D) > antallOverlapp(floyer, B, D)) continue
        skrivFloyer([...floyer, { ...ny, forskyvning }])
        setValgt(ny.id)
        setBeskjed(null)
        return
      }
    }
    setBeskjed('Det er ikke plass til et tilbygg her. Flytt det som står i veien først.')
  }

  /** Bytt mellom del av bygget og eget tilbygg. */
  const settIntegrert = (f: FloySpec, integrert: boolean) => {
    if (!skrivFloyer(floyer.map((x) => (x.id === f.id ? { ...x, integrert: integrert || undefined } : x)))) setBeskjed('Det er ikke plass uten at rommene havner oppå hverandre. Flytt det ene først.')
    else setBeskjed(null)
  }
  const valgtFloy = floyer.find((f) => f.id === aktiv)
  const valgtApning = apninger.find((a) => a.id === aktiv)
  const fjernValgt = () => {
    if (disabled) return
    if (valgtFloy) skrivFloyer(floyer.filter((f) => f.id !== aktiv))
    else if (valgtApning) skrivApninger(apninger.filter((a) => a.id !== aktiv))
    setValgt(null)
  }
  /** Håndtaket midt på veggen – eller der det er bar vegg, så det ikke havner bak en port. */
  const gripPlass = (side: HovedVegg, L: number) => {
    const lz = side === 'venstre' || side === 'hoyre'
    const opptatt = [
      ...planen.apninger.filter((x) => x.vegg.id === side).map((x) => [x.a, x.b]),
      ...floyer.filter((f) => f.side === side).map((f) => { const g = floyRekt(f, B, D); return lz ? [g.z0, g.z1] : [g.x0, g.x1] }),
    ]
    const fri = (s: number) => opptatt.every(([p, q]) => s < p - 150 || s > q + 150)
    return [0, 0.25 * L, -0.25 * L, 0.38 * L, -0.38 * L, L / 2 - 200, 200 - L / 2].find(fri) ?? 0
  }
  const varsel = beskjed ?? planen.meldinger[0]

  // ── Tegning ───────────────────────────────────────────────────────
  const S = 6 // håndtaksradius i modell-mm skaleres av viewBox; se CSS vector-effect
  void S
  const hovedRekt = { x0: -B / 2, x1: B / 2, z0: -D / 2, z1: D / 2 }
  const ledigeSider = (['venstre', 'hoyre', 'bak', 'front'] as HovedVegg[]).filter((s) => !floyer.some((f) => f.side === s))

  return (
    <Wrap>
      <Verktoy>
        <span>Legg til</span>
        {(Object.keys(APN) as ApningType[]).map((t) => (
          <LeggKnapp key={t} type="button" onClick={() => leggApning(t)} disabled={disabled}>
            <Icon name={APN[t].ikon} /> {APN[t].navn}
          </LeggKnapp>
        ))}
      </Verktoy>
      <Flate
        tabIndex={0}
        aria-label="Plantegning. Dra i vegger, dører og vinduer."
        onKeyDown={(e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && (valgtFloy || valgtApning)) { e.preventDefault(); fjernValgt() } }}
      >
        <svg
          ref={svgRef}
          viewBox={`${ramme.x0} ${ramme.z0} ${bredde} ${hoyde}`}
          onPointerMove={flytt}
          onPointerUp={slipp}
          onPointerCancel={slipp}
          onPointerDown={() => setValgt(null)}
        >
          <defs>
            <pattern id="plan-rute" width="500" height="500" patternUnits="userSpaceOnUse">
              <path d="M500 0H0V500" fill="none" stroke="var(--d-line-strong)" strokeWidth="14" />
            </pattern>
          </defs>
          <rect x={ramme.x0} y={ramme.z0} width={bredde} height={hoyde} fill="url(#plan-rute)" />

          {/* Fløyene tegnes under hovedvolumet, så omrisset leser som ett bygg. */}
          {floyer.map((f, i) => {
            const g = floyRekt(f, B, D)
            const valgtNa = aktiv === f.id
            const langsZ = f.side === 'venstre' || f.side === 'hoyre'
            const utKant = f.side === 'venstre' ? { x: g.x0, z: (g.z0 + g.z1) / 2 } : f.side === 'hoyre' ? { x: g.x1, z: (g.z0 + g.z1) / 2 } : f.side === 'bak' ? { x: (g.x0 + g.x1) / 2, z: g.z0 } : { x: (g.x0 + g.x1) / 2, z: g.z1 }
            return (
              <g key={f.id}>
                <Floy
                  x={g.x0}
                  y={g.z0}
                  width={g.x1 - g.x0}
                  height={g.z1 - g.z0}
                  $valgt={valgtNa}
                  $del={Boolean(f.integrert)}
                  $apen={!f.integrert && f.bruk === 'carport'}
                  onPointerDown={(e) => { setValgt(f.id); start({ slag: 'floy-flytt', id: f.id, start: f })(e) }}
                />
                <Merkelapp x={(g.x0 + g.x1) / 2} y={(g.z0 + g.z1) / 2}>
                  {floyNavn(f, i + 1)}
                </Merkelapp>
                <Maal x={(g.x0 + g.x1) / 2} y={(g.z0 + g.z1) / 2 + 420}>
                  {Math.round(f.lengde / 10)} × {Math.round(f.utstikk / 10)}
                </Maal>
                {valgtNa && (
                  <>
                    <Grep cx={utKant.x} cy={utKant.z} r={110} onPointerDown={start({ slag: 'floy-ut', id: f.id, start: f })} />
                    {([-1, 1] as const).map((ende) => {
                      const c = langsZ
                        ? { x: (g.x0 + g.x1) / 2, z: ende < 0 ? g.z0 : g.z1 }
                        : { x: ende < 0 ? g.x0 : g.x1, z: (g.z0 + g.z1) / 2 }
                      return <Grep key={ende} cx={c.x} cy={c.z} r={110} onPointerDown={start({ slag: 'floy-ende', id: f.id, ende, start: f })} />
                    })}
                  </>
                )}
              </g>
            )
          })}

          {/* Hovedvolumet. */}
          <Hoved x={hovedRekt.x0} y={hovedRekt.z0} width={B} height={D} />
          {/* Ingen vegg der en bygningsdel åpner seg mot resten. */}
          {floyer.filter((f) => f.integrert).map((f) => {
            const g = floyRekt(f, B, D)
            const lz = f.side === 'venstre' || f.side === 'hoyre'
            const v = f.side === 'venstre' || f.side === 'bak' ? (lz ? g.x1 : g.z1) : lz ? g.x0 : g.z0
            return lz
              ? <Aapent key={f.id} x1={v} x2={v} y1={g.z0 + 14} y2={g.z1 - 14} />
              : <Aapent key={f.id} x1={g.x0 + 14} x2={g.x1 - 14} y1={v} y2={v} />
          })}
          <Merkelapp x={0} y={-120}>Garasje</Merkelapp>
          <Maal x={0} y={260}>{Math.round(B / 10)} × {Math.round(D / 10)} cm</Maal>

          {/* Hele veggen kan dras; prikken viser at det går an. */}
          {planen.vegger.map((v, i) => {
            const kant = KANT[v.id]
            const f = floyer.find((x) => v.id === `${x.id}-ute`)
            if (!kant && !f) return null
            const linje = v.akse === 'x' ? { x1: v.s0 - 350, x2: v.s1 + 350, y1: v.ytre, y2: v.ytre } : { x1: v.ytre, x2: v.ytre, y1: v.s0 - 350, y2: v.s1 + 350 }
            return (
              <VeggDra
                key={`${v.id}${i}`}
                {...linje}
                $akse={v.akse}
                onPointerDown={(e) => {
                  setValgt(f ? f.id : null)
                  start(f ? { slag: 'floy-ut', id: f.id, start: f } : { slag: 'hoved', kant, startB: B, startD: D })(e)
                }}
              />
            )
          })}
          {(['venstre', 'hoyre', 'bak', 'front'] as HovedVegg[]).map((side) => {
            const lz = side === 'venstre' || side === 'hoyre'
            const s = gripPlass(side, lz ? D : B)
            const u = side === 'venstre' ? -B / 2 : side === 'hoyre' ? B / 2 : side === 'bak' ? -D / 2 : D / 2
            return <Grep key={side} cx={lz ? u : s} cy={lz ? s : u} r={120} onPointerDown={start({ slag: 'hoved', kant: KANT[side], startB: B, startD: D })} />
          })}

          {/* «Legg til tilbygg» på de sidene som er ledige. */}
          {!disabled && ledigeSider.map((side) => {
            const p = side === 'venstre' ? { x: -B / 2 - 650, z: 0 } : side === 'hoyre' ? { x: B / 2 + 650, z: 0 } : side === 'bak' ? { x: 0, z: -D / 2 - 650 } : { x: 0, z: D / 2 + 650 }
            return (
              <g key={side} onPointerDown={(e) => { e.stopPropagation(); leggTil(side) }} style={{ cursor: 'pointer' }}>
                <LeggSirkel cx={p.x} cy={p.z} r={240} />
                <LeggKryss d={`M${p.x - 110} ${p.z}H${p.x + 110}M${p.x} ${p.z - 110}V${p.z + 110}`} />
              </g>
            )
          })}

          {/* Åpningene ligger øverst, så de alltid kan gripes. */}
          {planen.apninger.map(({ spec, vegg, a, b }) => {
            const x = vegg.akse === 'x'
            const midt = vegg.ytre + vegg.inn * 50
            const na = aktiv === spec.id
            const linje = x ? { x1: a, x2: b, y1: midt, y2: midt } : { x1: midt, x2: midt, y1: a, y2: b }
            // Døra slår innover, som på en vanlig plantegning.
            const w = b - a
            const inn = vegg.inn
            const slag = x ? `M${a} ${midt}V${midt + inn * w}A${w} ${w} 0 0 ${inn > 0 ? 0 : 1} ${b} ${midt}` : `M${midt} ${a}H${midt + inn * w}A${w} ${w} 0 0 ${inn > 0 ? 1 : 0} ${midt} ${b}`
            const tx = x ? (a + b) / 2 : midt - inn * 330
            const ty = x ? midt - inn * 330 : (a + b) / 2
            return (
              <g
                key={spec.id}
                style={{ cursor: disabled ? 'default' : 'grab' }}
                onPointerDown={(e) => {
                  setValgt(spec.id)
                  setBeskjed(null)
                  const p = tilModell(e)
                  start({ slag: 'apning', id: spec.id, grep: (x ? p.x : p.z) - (a + b) / 2 })(e)
                }}
              >
                <title>{`${APN[spec.type].navn} ${Math.round((b - a) / 10)} cm – dra for å flytte`}</title>
                <ApnHull {...linje} />
                <ApnStrek {...linje} $valgt={na} $type={spec.type} />
                {spec.type === 'dor' && <DorSlag d={slag} $valgt={na} />}
                {na && <Maal x={tx} y={ty}>{Math.round((b - a) / 10)}</Maal>}
                <ApnTreff {...linje} />
              </g>
            )
          })}

          {hjelpelinjer.map((h, i) => (
            <Hjelpestrek
              key={`${h.akse}${h.verdi}${i}`}
              x1={h.akse === 'x' ? h.verdi : ramme.x0}
              x2={h.akse === 'x' ? h.verdi : ramme.x1}
              y1={h.akse === 'z' ? h.verdi : ramme.z0}
              y2={h.akse === 'z' ? h.verdi : ramme.z1}
            />
          ))}

          <Front y={D / 2 + 180}>
            <tspan x={0}>▲ port / innkjøring</tspan>
          </Front>
        </svg>
      </Flate>

      {valgtApning ? (
        <Valgt>
          <Icon name={APN[valgtApning.type].ikon} />
          <b>{APN[valgtApning.type].navn}</b>
          <Bredder role="group" aria-label="Bredde">
            {BREDDER[valgtApning.type].map((w) => (
              <Brikke key={w} type="button" $aktiv={valgtApning.bredde === w} aria-pressed={valgtApning.bredde === w} disabled={disabled} onClick={() => endreBredde(valgtApning.id, w)}>{w / 10} cm</Brikke>
            ))}
          </Bredder>
          <Fjern type="button" onClick={fjernValgt} disabled={disabled}><Icon name="faTrash" /> Fjern</Fjern>
        </Valgt>
      ) : valgtFloy ? (
        <Valgt>
          <Icon name="faLayerGroup" />
          <b>{floyNavn(valgtFloy, floyer.indexOf(valgtFloy) + 1)}</b>
          <Bredder role="group" aria-label="Type">
            <Brikke type="button" $aktiv={Boolean(valgtFloy.integrert)} aria-pressed={Boolean(valgtFloy.integrert)} disabled={disabled || !kanIntegreres(valgtFloy.side, floyer.filter((x) => x.id !== valgtFloy.id))} onClick={() => settIntegrert(valgtFloy, true)}>Del av bygget</Brikke>
            <Brikke type="button" $aktiv={!valgtFloy.integrert} aria-pressed={!valgtFloy.integrert} disabled={disabled} onClick={() => settIntegrert(valgtFloy, false)}>Eget tilbygg</Brikke>
          </Bredder>
          <Fjern type="button" onClick={fjernValgt} disabled={disabled}><Icon name="faTrash" /> Fjern</Fjern>
        </Valgt>
      ) : (
        <Hjelp>Dra i veggene for å endre størrelsen. Dra i dører og vinduer for å flytte dem. Trykk <b>+</b> for et tilbygg.</Hjelp>
      )}
      {varsel && <Varsel role="status">{varsel}</Varsel>}
    </Wrap>
  )
}

const klem = (v: number, lav: number, hoy: number) => Math.max(lav, Math.min(hoy, v))

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
`
const Hjelp = styled.p`
  margin: 0;
  text-align: center;
  font-size: 0.78rem;
  color: var(--d-muted);
  b { color: var(--d-ink); }
`
const Flate = styled.div`
  border: 1px solid var(--d-line-strong);
  border-radius: 0.6rem;
  background: var(--d-sunken);
  overflow: hidden;
  svg {
    display: block;
    width: 100%;
    height: auto;
    max-height: calc(100vh - 230px);
    aspect-ratio: 1 / 0.75;
    touch-action: none;
  }
`
const Hoved = styled.rect`
  fill: var(--d-surface);
  stroke: var(--d-ink);
  stroke-width: 26;
  pointer-events: none;
`
const Floy = styled.rect<{ $valgt: boolean; $apen: boolean; $del: boolean }>`
  fill: var(--d-surface);
  fill-opacity: ${({ $apen }) => ($apen ? 0.45 : 0.9)};
  stroke: ${({ $valgt, $del }) => ($valgt ? 'var(--d-accent, #c2410c)' : $del ? 'var(--d-ink)' : 'var(--d-muted)')};
  stroke-width: ${({ $valgt, $del }) => ($valgt ? 34 : $del ? 26 : 22)};
  stroke-dasharray: ${({ $apen }) => ($apen ? '120 90' : 'none')};
  cursor: move;
`
const Grep = styled.circle`
  fill: var(--d-surface);
  stroke: var(--d-ink);
  stroke-width: 26;
  cursor: grab;
  &:active { cursor: grabbing; }
`
const VeggDra = styled.line<{ $akse: 'x' | 'z' }>`
  stroke: transparent;
  stroke-width: 300;
  cursor: ${({ $akse }) => ($akse === 'x' ? 'ns-resize' : 'ew-resize')};
  &:hover { stroke: var(--d-accent, #c2410c); stroke-opacity: 0.12; }
`
const LeggSirkel = styled.circle`
  fill: var(--d-surface);
  stroke: var(--d-line-strong);
  stroke-width: 24;
`
const LeggKryss = styled.path`
  stroke: var(--d-muted);
  stroke-width: 44;
  stroke-linecap: round;
`
const Hjelpestrek = styled.line`
  stroke: var(--d-accent, #c2410c);
  stroke-width: 18;
  stroke-dasharray: 160 110;
  pointer-events: none;
`
const Aapent = styled.line`
  stroke: var(--d-surface);
  stroke-width: 34;
  pointer-events: none;
`
const ApnHull = styled.line`
  stroke: var(--d-surface);
  stroke-width: 130;
`
const ApnStrek = styled.line<{ $valgt: boolean; $type: ApningType }>`
  stroke: ${({ $valgt }) => ($valgt ? 'var(--d-accent, #c2410c)' : 'var(--d-ink)')};
  stroke-width: ${({ $type }) => ($type === 'vindu' ? 90 : 40)};
  stroke-opacity: ${({ $type }) => ($type === 'vindu' ? 0.45 : 1)};
  stroke-dasharray: ${({ $type }) => ($type === 'port' ? '160 80' : 'none')};
`
const DorSlag = styled.path<{ $valgt: boolean }>`
  fill: none;
  stroke: ${({ $valgt }) => ($valgt ? 'var(--d-accent, #c2410c)' : 'var(--d-muted)')};
  stroke-width: 16;
  pointer-events: none;
`
/** Usynlig, bred gripeflate – åpningene skal være lette å ta tak i på mobil. */
const ApnTreff = styled.line`
  stroke: transparent;
  stroke-width: 480;
`
const Merkelapp = styled.text`
  fill: var(--d-ink);
  font-size: 260px;
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
`
const Maal = styled.text`
  fill: var(--d-muted);
  font-size: 220px;
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
`
const Front = styled.text`
  fill: var(--d-faint);
  font-size: 200px;
  text-anchor: middle;
  dominant-baseline: hanging;
  pointer-events: none;
`
const Valgt = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.55rem;
  border-radius: 0.5rem;
  background: var(--d-sunken);
  border: 1px solid var(--d-line-strong);
  font-size: 0.78rem;
  color: var(--d-ink);
  flex-wrap: wrap;
`
const Verktoy = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  font-size: 0.78rem;
  color: var(--d-muted);
`
const LeggKnapp = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 2.5rem;
  padding: 0 0.9rem;
  border-radius: 0.6rem;
  border: 1px solid var(--d-line-strong);
  background: var(--d-surface);
  color: var(--d-ink);
  font-size: 0.82rem;
  cursor: pointer;
  &:hover:not(:disabled) { border-color: var(--d-ink); }
  &:disabled { opacity: 0.5; cursor: default; }
`
const Bredder = styled.div`
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
`
const Brikke = styled.button<{ $aktiv: boolean }>`
  min-height: 2.1rem;
  padding: 0 0.65rem;
  border-radius: 0.5rem;
  border: 1px solid ${({ $aktiv }) => ($aktiv ? 'var(--d-ink)' : 'var(--d-line-strong)')};
  background: ${({ $aktiv }) => ($aktiv ? 'var(--d-ink)' : 'var(--d-surface)')};
  color: ${({ $aktiv }) => ($aktiv ? 'var(--d-surface)' : 'var(--d-ink)')};
  font-size: 0.76rem;
  cursor: pointer;
  &:disabled { opacity: 0.5; cursor: default; }
`
const Varsel = styled.p`
  margin: 0;
  padding: 0.5rem 0.7rem;
  border-radius: 0.5rem;
  border: 1px solid var(--d-line-strong);
  background: var(--d-surface);
  color: var(--d-ink);
  font-size: 0.78rem;
  text-align: center;
`
const Fjern = styled.button`
  border: none;
  background: none;
  color: var(--d-muted);
  cursor: pointer;
  font-size: 0.75rem;
  &:hover:not(:disabled) { color: var(--d-ink); }
  &:disabled { opacity: 0.5; cursor: default; }
`
