import { useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../../shared/Icon'
import type { DesignConfig } from '../../../../designer/types'
import {
  FELT,
  FLOY_BRUK_NAVN,
  floyNavn,
  formFloyer,
  formFraFloyer,
  lesFloyer,
  lesForm,
  maksForskyvning,
  nyId,
  skrivListe,
} from '../../../../designer/templates/garasje-modell'
import type { FloySpec, HovedVegg } from '../../../../designer/templates/garasje-modell'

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

/** En linje kanten har festet seg til, vist mens man drar. */
interface Hjelpelinje { akse: 'x' | 'z'; verdi: number }

type Drag =
  | { slag: 'hoved'; kant: 'v' | 'h' | 'f' | 'b'; startB: number; startD: number }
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
  const floyer = useMemo(() => lesFloyer(config) ?? formFloyer(lesForm(config), B, D), [config, B, D])
  const [valgt, setValgt] = useState<string | null>(null)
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

  const aktiv = valgtElement ?? valgt

  const skrivFloyer = (liste: FloySpec[]) => patch({ ...skrivListe(FELT.floyer, liste), form: formFraFloyer(liste) })
  const endre = (id: string, felt: Partial<FloySpec>) => skrivFloyer(floyer.map((f) => (f.id === id ? { ...f, ...felt } : f)))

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
      const grense = maksForskyvning(d.start.lengde, langsZ ? D : B)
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
      const startSenter = klem(d.start.forskyvning, -maksForskyvning(d.start.lengde, langsZ ? D : B), maksForskyvning(d.start.lengde, langsZ ? D : B))
      const fast = startSenter - d.ende * (d.start.lengde / 2)
      const draddEnde = snapp(startSenter + d.ende * (d.start.lengde / 2) + langs, langsKand, langsAkse, treff)
      const nyLengde = klem(Math.abs(draddEnde - fast), MIN_FLOY, MAKS_FLOY)
      const senter = fast + d.ende * (nyLengde / 2)
      const grense = maksForskyvning(nyLengde, langsZ ? D : B)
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
    skrivFloyer([...floyer, ny])
    setValgt(ny.id)
  }

  // ── Tegning ───────────────────────────────────────────────────────
  const S = 6 // håndtaksradius i modell-mm skaleres av viewBox; se CSS vector-effect
  void S
  const hovedRekt = { x0: -B / 2, x1: B / 2, z0: -D / 2, z1: D / 2 }
  const ledigeSider = (['venstre', 'hoyre', 'bak', 'front'] as HovedVegg[]).filter((s) => !floyer.some((f) => f.side === s))

  return (
    <Wrap>
      <Flate>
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
                  $apen={f.bruk === 'carport'}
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
          <Merkelapp x={0} y={-120}>Garasje</Merkelapp>
          <Maal x={0} y={260}>{Math.round(B / 10)} × {Math.round(D / 10)} cm</Maal>

          {/* Kanthåndtak på hovedvolumet. */}
          <Grep cx={hovedRekt.x0} cy={0} r={120} onPointerDown={start({ slag: 'hoved', kant: 'v', startB: B, startD: D })} />
          <Grep cx={hovedRekt.x1} cy={0} r={120} onPointerDown={start({ slag: 'hoved', kant: 'h', startB: B, startD: D })} />
          <Grep cx={0} cy={hovedRekt.z0} r={120} onPointerDown={start({ slag: 'hoved', kant: 'b', startB: B, startD: D })} />
          <Grep cx={0} cy={hovedRekt.z1} r={120} onPointerDown={start({ slag: 'hoved', kant: 'f', startB: B, startD: D })} />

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

      <Hjelp>Dra i kantene for å endre garasjen. Trykk <b>+</b> for å legge til et tilbygg, og dra i det for å plassere det.</Hjelp>

      {aktiv && floyer.some((f) => f.id === aktiv) && (
        <Valgt>
          <Icon name="faLayerGroup" />
          <span>{(() => { const i = floyer.findIndex((f) => f.id === aktiv); const f = floyer[i]; return `${floyNavn(f, i + 1)} · ${FLOY_BRUK_NAVN[f.bruk]}` })()}</span>
          <Fjern type="button" onClick={() => { skrivFloyer(floyer.filter((f) => f.id !== aktiv)); setValgt(null) }} disabled={disabled}>
            <Icon name="faTrash" />
          </Fjern>
        </Valgt>
      )}
    </Wrap>
  )
}

const klem = (v: number, lav: number, hoy: number) => Math.max(lav, Math.min(hoy, v))

/** Fløyens rektangel i plan (mm), samme regnestykke som i byggeren. */
function floyRekt(f: FloySpec, B: number, D: number) {
  const langsZ = f.side === 'venstre' || f.side === 'hoyre'
  const halv = f.lengde / 2
  const grense = maksForskyvning(f.lengde, langsZ ? D : B)
  const senter = Math.max(-grense, Math.min(grense, f.forskyvning))
  if (f.side === 'venstre') return { x0: -B / 2 - f.utstikk, x1: -B / 2, z0: senter - halv, z1: senter + halv }
  if (f.side === 'hoyre') return { x0: B / 2, x1: B / 2 + f.utstikk, z0: senter - halv, z1: senter + halv }
  if (f.side === 'bak') return { x0: senter - halv, x1: senter + halv, z0: -D / 2 - f.utstikk, z1: -D / 2 }
  return { x0: senter - halv, x1: senter + halv, z0: D / 2, z1: D / 2 + f.utstikk }
}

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
const Floy = styled.rect<{ $valgt: boolean; $apen: boolean }>`
  fill: var(--d-surface);
  fill-opacity: ${({ $apen }) => ($apen ? 0.45 : 0.9)};
  stroke: ${({ $valgt }) => ($valgt ? 'var(--d-accent, #c2410c)' : 'var(--d-muted)')};
  stroke-width: ${({ $valgt }) => ($valgt ? 34 : 22)};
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
  span { flex: 1; }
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
