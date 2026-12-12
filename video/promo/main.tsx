/**
 * Minio-promo (75 s). Tidsstyrt som de andre videoene: render.mjs kaller
 * window.setTime(t) for hvert bilde. Formatet styres av ?short=liggende|staende
 * (render.mjs) eller ?format=… når du ser på den i dev-serveren:
 *   http://localhost:5199/video/promo.html?format=staende
 * Manus, tider og tekster: ./manus.ts
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import GraveringPreview from '../../src/components/pages/Gravering/GraveringPreview'
import { loadDesignerFont } from '../../src/data/designerFonts'
import type { Valg } from '../../src/data/gravering'
import { DURATION, ORD, S, TEKST, UNDERTEKST } from './manus'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'

const params = new URLSearchParams(location.search)
const STAENDE = (params.get('short') ?? params.get('format')) === 'staende'
const W = STAENDE ? 1080 : 1920
const H = STAENDE ? 1920 : 1080
document.documentElement.style.setProperty('--w', `${W}px`)
document.documentElement.style.setProperty('--h', `${H}px`)

/** Farger fra src/styles/theme.ts – samme som de andre Minio-videoene. */
const C = {
  ink: '#faf7f2',
  muted: '#c9bdad',
  accent: '#e0895f',
  mork: '#1c1a18',
  bunn: '#110f0d',
  lerret: '#efece6',
  lerretMork: '#e2ddd4',
  gronn: '#7fb069',
  tekstMork: '#2a2622',
  tekstDempet: '#6d665c',
}

// --- Tid -------------------------------------------------------------------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const prog = (t: number, s: number, d: number) => clamp((t - s) / d)
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
/** Synlig fra a til b, med myk overgang f sekunder før hver grense. */
const vindu = (t: number, a: number, b: number, f = 0.6) => easeInOut(prog(t, a - f / 2, f)) * (1 - easeInOut(prog(t, b - f / 2, f)))
const inn = (t: number, s: number, d = 0.7, dy = 28): CSSProperties => {
  const p = easeOut(prog(t, s, d))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}
/** Skala som følger formatet: verdier er tegnet for liggende 1920-bredde. */
const u = (px: number) => (STAENDE ? px * 1.0 : px)

const mono: CSSProperties = { fontFamily: '"Geist Mono", monospace', textTransform: 'uppercase', letterSpacing: '0.22em' }

// --- Byggeklosser ---------------------------------------------------------------
function Linjer({ tekst, aksent = C.accent }: { tekst: string; aksent?: string }) {
  return (
    <>
      {tekst.split('\n').map((l, i) => (
        <div key={i}>
          {l.split(/(\*[^*]+\*)/).map((del, j) =>
            del.startsWith('*') ? (
              <span key={j} style={{ color: aksent, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, fontSize: '1.14em' }}>
                {del.slice(1, -1)}
              </span>
            ) : (
              del
            ),
          )}
        </div>
      ))}
    </>
  )
}

const logo = (farge: string) => logoSvg.replace(/#C4C4C4/gi, farge).replace(/width="545" height="148"/, 'width="100%" height="100%"')
const Logo = ({ height, farge = C.ink, style }: { height: number; farge?: string; style?: CSSProperties }) => (
  <div style={{ height, width: (height * 545) / 148, ...style }} dangerouslySetInnerHTML={{ __html: logo(farge) }} />
)

/** Fullflate-foto med langsom kamerabevegelse (Ken Burns). */
function Foto({ src, p, fokus = [0.5, 0.5], fra = 1.04, til = 1.14, style }: { src: string; p: number; fokus?: [number, number]; fra?: number; til?: number; style?: CSSProperties }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `url(${src})`,
        backgroundSize: 'cover',
        backgroundPosition: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transformOrigin: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transform: `scale(${fra + (til - fra) * p})`,
        ...style,
      }}
    />
  )
}

/** Mørk toning over foto, så teksten står rent. */
function Toning({ sterk = 0.8 }: { sterk?: number }) {
  const g = STAENDE
    ? `linear-gradient(180deg, rgba(17,15,13,${sterk}) 0%, rgba(17,15,13,${sterk * 0.75}) 26%, rgba(17,15,13,0.1) 50%, rgba(17,15,13,0.15) 68%, rgba(17,15,13,${sterk}) 100%)`
    : `linear-gradient(90deg, rgba(17,15,13,${sterk}) 0%, rgba(17,15,13,${sterk * 0.7}) 34%, rgba(17,15,13,0.05) 62%), linear-gradient(0deg, rgba(17,15,13,0.5) 0%, rgba(17,15,13,0) 30%)`
  return <div style={{ position: 'absolute', inset: 0, background: g }} />
}

/** Overskrift: venstrestilt i liggende, sentrert øverst i stående. */
function Overskrift({ t, s, eyebrow, tittel, mork = false, top, stor = false }: { t: number; s: number; eyebrow?: string; tittel: string; mork?: boolean; top?: number; stor?: boolean }) {
  const pos: CSSProperties = STAENDE
    ? { position: 'absolute', top: top ?? 250, left: 70, right: 70, textAlign: 'center' }
    : { position: 'absolute', top: top ?? 300, left: 150, width: 820 }
  const fs = STAENDE ? (stor ? 112 : 96) : stor ? 118 : 100
  return (
    <div style={pos}>
      {eyebrow && <div style={{ ...mono, fontSize: STAENDE ? 28 : 24, color: C.accent, ...inn(t, s, 0.6, 12) }}>{eyebrow}</div>}
      <div
        style={{
          fontSize: fs,
          fontWeight: 650,
          lineHeight: 1.02,
          letterSpacing: '-0.04em',
          marginTop: eyebrow ? 24 : 0,
          color: mork ? C.tekstMork : C.ink,
          textShadow: mork ? 'none' : '0 4px 30px rgba(0,0,0,0.5)',
          ...inn(t, s + 0.12, 0.8, 34),
        }}
      >
        <Linjer tekst={tittel} />
      </div>
    </div>
  )
}

function Pille({ children, t, s, mork = false, style }: { children: ReactNode; t: number; s: number; mork?: boolean; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 14,
        padding: STAENDE ? '18px 30px' : '16px 28px',
        borderRadius: 999,
        fontSize: STAENDE ? 34 : 28,
        fontWeight: 600,
        letterSpacing: '-0.01em',
        background: mork ? 'rgba(28,26,24,0.06)' : 'rgba(250,247,242,0.1)',
        border: `1.5px solid ${mork ? 'rgba(28,26,24,0.12)' : 'rgba(250,247,242,0.2)'}`,
        color: mork ? C.tekstMork : C.ink,
        backdropFilter: 'blur(14px)',
        ...inn(t, s, 0.55, 18),
        ...style,
      }}
    >
      {children}
    </div>
  )
}

/** Nettleservindu rundt designverktøyet. */
function Vindu({ children, url, style }: { children: ReactNode; url: string; style?: CSSProperties }) {
  return (
    <div style={{ borderRadius: 28, overflow: 'hidden', background: C.lerret, boxShadow: '0 40px 120px rgba(0,0,0,0.45)', ...style }}>
      <div style={{ height: 58, background: '#e4e0d8', display: 'flex', alignItems: 'center', gap: 10, padding: '0 24px' }}>
        {['#e0895f', '#d8c3a5', '#b9c4a8'].map((f) => (
          <span key={f} style={{ width: 15, height: 15, borderRadius: 8, background: f }} />
        ))}
        <span style={{ marginLeft: 16, fontFamily: '"Geist Mono", monospace', fontSize: 21, color: '#6d665c' }}>{url}</span>
      </div>
      <div style={{ position: 'relative', height: 'calc(100% - 58px)' }}>{children}</div>
    </div>
  )
}

// --- Gravering med laser (samme teknikk som gravering/main.tsx) ------------------
interface Maal {
  aspekt: number
  motiv: { x0: number; x1: number; y0: number; y1: number }
}
function maal(svg: SVGSVGElement): Maal | null {
  const vb = svg.viewBox.baseVal
  const g = svg.querySelector<SVGGElement>('g[opacity="0.85"]')
  if (!vb || !vb.width || !g) return null
  const m = g.getBBox()
  const kropp = svg.querySelector<SVGGElement>('svg > g > g')?.getBBox()
  const b = kropp
    ? (() => {
        const x = Math.max(m.x, kropp.x)
        const y = Math.max(m.y, kropp.y)
        return { x, y, width: Math.min(m.x + m.width, kropp.x + kropp.width) - x, height: Math.min(m.y + m.height, kropp.y + kropp.height) - y }
      })()
    : m
  return {
    aspekt: vb.width / vb.height,
    motiv: { x0: clamp((b.x - vb.x) / vb.width), x1: clamp((b.x + b.width - vb.x) / vb.width), y0: clamp((b.y - vb.y) / vb.height), y1: clamp((b.y + b.height - vb.y) / vb.height) },
  }
}
const passInn = (aspekt: number, bw: number, bh: number, zoom = 1) => {
  const w = aspekt > bw / bh ? bw : bh * aspekt
  return { w: w * zoom, h: (w / aspekt) * zoom }
}

const FJOL: Valg = { produkt: 'fjol-rekt', flate: 'bok', variant: 'standard', kant: null, oppsett: 'senter', linjer: ['Familien Berg', 'Lillehammer', ''], font: 'Cormorant Garamond', symbol: 'heart' }
const KJEVLE: Valg = { produkt: 'kjevle', flate: 'bok', variant: 'standard', kant: null, oppsett: 'monster', linjer: ['', '', ''], font: 'Cormorant Garamond', symbol: 'leaf' }
const FLASKE: Valg = { produkt: 'drikkeflaske', flate: 'oliven', variant: '750', kant: null, oppsett: 'senter', linjer: ['Solheim', 'Sjusjøen', ''], font: 'Bebas Neue', symbol: 'pine' }

function Gravert({ valg, bw, bh, laser, t, zoom }: { valg: Valg; bw: number; bh: number; laser?: number; t: number; zoom?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [m, setM] = useState<Maal | null>(null)
  useLayoutEffect(() => {
    const svg = ref.current?.querySelector('svg')
    if (!svg) return
    const ny = maal(svg)
    if (ny && JSON.stringify(ny) !== JSON.stringify(m)) setM(ny)
  })
  const { w, h } = passInn(m?.aspekt ?? 1, bw, bh, zoom)
  const p = laser ?? 1
  const mo = m?.motiv ?? { x0: 0, x1: 1, y0: 0, y1: 1 }
  const y0 = mo.y0 - 0.03
  const y1 = mo.y1 + 0.03
  const y = (y0 + (y1 - y0) * p) * h
  const aktiv = laser !== undefined && p > 0 && p < 1
  const fase = (t * 1.7) % 2
  const pendel = fase < 1 ? fase : 2 - fase
  const lx = (mo.x0 + (mo.x1 - mo.x0) * easeInOut(pendel)) * w
  const tomt: Valg = { ...valg, linjer: ['', '', ''], symbol: null }
  return (
    <div className="prod" style={{ position: 'relative', width: w, height: h }}>
      {laser !== undefined && <GraveringPreview valg={tomt} dekorativ className="fyll" />}
      <div ref={ref} style={{ ...(laser !== undefined ? { position: 'absolute', inset: 0 } : { width: '100%', height: '100%' }), clipPath: laser === undefined || p >= 1 ? undefined : `inset(0 0 ${h - y}px 0)` }}>
        <GraveringPreview valg={valg} dekorativ utenSkygge={laser !== undefined} />
      </div>
      {aktiv && (
        <>
          <div style={{ position: 'absolute', left: mo.x0 * w - 10, width: (mo.x1 - mo.x0) * w + 20, top: y - 26, height: 26, background: 'linear-gradient(to bottom, rgba(255,120,40,0), rgba(255,120,40,0.28))', mixBlendMode: 'multiply' }} />
          <div style={{ position: 'absolute', left: mo.x0 * w - 20, width: (mo.x1 - mo.x0) * w + 40, top: y - 1.5, height: 3, background: 'linear-gradient(to right, rgba(255,140,60,0), rgba(255,140,60,0.75) 20%, rgba(255,140,60,0.75) 80%, rgba(255,140,60,0))' }} />
          <div style={{ position: 'absolute', left: lx - 30, top: y - 30, width: 60, height: 60, borderRadius: '50%', background: 'radial-gradient(circle, #fff 0%, #fff 12%, rgba(255,190,110,0.95) 22%, rgba(255,110,30,0.45) 45%, rgba(255,110,30,0) 70%)' }} />
        </>
      )}
    </div>
  )
}

// --- Scenene ---------------------------------------------------------------------
function Krok({ t }: { t: number }) {
  const o = 1 - easeInOut(prog(t, S.tegn - 0.5, 0.7))
  if (o <= 0) return null
  const lys = easeInOut(prog(t, 0, 1.6))
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o }}>
      <div style={{ position: 'absolute', inset: 0, opacity: lys }}>
        <Foto src="/images/hero/forside_3.webp" p={prog(t, 0, S.tegn + 0.5)} fokus={STAENDE ? [0.42, 0.5] : [0.5, 0.5]} fra={1.12} til={1.02} />
        <Toning sterk={0.82} />
      </div>
      <Overskrift t={t} s={2.1} eyebrow={TEKST.krok.eyebrow} tittel={TEKST.krok.tittel} stor />
    </div>
  )
}

function Tegn({ t }: { t: number }) {
  const o = vindu(t, S.tegn, S.gratis, 0.8)
  if (o <= 0) return null
  const mods = ORD.modeller
  const aktiv = mods.reduce((a, m, i) => (t >= m.t ? i : a), 0)
  // Boksen modellene står i
  const boks: CSSProperties = STAENDE ? { left: 40, right: 40, top: 560, height: 680 } : { left: 900, right: 60, top: 120, bottom: 120 }
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: `radial-gradient(110% 90% at ${STAENDE ? '50% 60%' : '68% 50%'}, #f6f3ee 0%, ${C.lerret} 55%, ${C.lerretMork} 100%)` }}>
      {/* Rutenett som på tegnebrettet */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.5, backgroundImage: 'linear-gradient(rgba(42,38,34,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(42,38,34,0.05) 1px, transparent 1px)', backgroundSize: '60px 60px' }} />
      <div style={{ position: 'absolute', ...boks }}>
        {mods.map((m, i) => {
          const neste = mods[i + 1]?.t ?? S.gratis + 1
          const p = i === 0 ? 1 : easeOut(prog(t, m.t - 0.12, 0.42))
          const ut = neste ? easeInOut(prog(t, neste - 0.12, 0.3)) : 0
          const vis = p * (1 - ut)
          if (vis <= 0 || i > aktiv + 1) return null
          const egen = prog(t, m.t, 2.4)
          return (
            <div
              key={m.navn}
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage: `url(${m.bilde})`,
                backgroundSize: 'contain',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
                mixBlendMode: 'multiply',
                WebkitMaskImage: 'radial-gradient(62% 62% at 50% 52%, #000 62%, transparent 100%)',
                maskImage: 'radial-gradient(62% 62% at 50% 52%, #000 62%, transparent 100%)',
                opacity: vis,
                transform: `scale(${0.94 + 0.08 * easeOut(egen) + 0.04 * (1 - p)}) translateY(${(1 - p) * 24}px)`,
              }}
            />
          )
        })}
      </div>
      {/* Navnet på modellen */}
      <div style={{ position: 'absolute', ...(STAENDE ? { left: 0, right: 0, top: 1250, textAlign: 'center' } : { left: 900, right: 60, bottom: 110, textAlign: 'center' }), opacity: easeOut(prog(t, ORD.carportMerke - 0.2, 0.4)) }}>
        <span style={{ display: 'inline-block', padding: '16px 32px', borderRadius: 999, background: C.tekstMork, color: C.ink, ...mono, fontSize: STAENDE ? 30 : 24, letterSpacing: '0.18em' }}>
          {mods[aktiv].navn}
        </span>
      </div>
      <Overskrift t={t} s={S.tegn + 0.4} eyebrow={TEKST.tegn.eyebrow} tittel={TEKST.tegn.tittel} mork top={STAENDE ? 260 : 330} stor />
      {!STAENDE && (
        <div style={{ position: 'absolute', left: 150, top: 640, fontSize: 34, color: C.tekstDempet, lineHeight: 1.4, width: 640, ...inn(t, S.tegn + 3.6, 0.7, 16) }}>
          Med dine egne mål – rett i nettleseren.
        </div>
      )}
    </div>
  )
}

function Gratis({ t }: { t: number }) {
  const o = vindu(t, S.gratis, S.plan, 0.8)
  if (o <= 0) return null
  const p = prog(t, S.gratis, S.plan - S.gratis + 0.5)
  const vin: CSSProperties = STAENDE ? { left: 60, right: 60, top: 470, height: 640 } : { left: 960, right: 110, top: 170, bottom: 170 }
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: `radial-gradient(120% 80% at 60% 45%, #2a2420 0%, ${C.bunn} 72%)` }}>
      <div style={{ position: 'absolute', ...vin, ...inn(t, S.gratis + 0.1, 0.8, 50) }}>
        <Vindu url="minio.no/designverktoy" style={{ height: '100%' }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'url(/images/products/utekjokken-3d.webp)', backgroundSize: 'cover', backgroundPosition: 'center', transform: `scale(${1.02 + 0.08 * easeInOut(p)}) rotate(${(p - 0.5) * 2}deg)` }} />
          {/* Mållinje som «dras» */}
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" style={{ position: 'absolute', left: '12%', right: '12%', bottom: '9%', width: '76%', height: 28, overflow: 'visible', opacity: easeOut(prog(t, S.gratis + 1.0, 0.6)) }}>
            <line x1="0" y1="5" x2={20 + 80 * easeInOut(prog(t, S.gratis + 1.1, 2.4))} y2="5" stroke={C.accent} strokeWidth="0.6" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 3 }} />
          </svg>
          <div style={{ position: 'absolute', bottom: 'calc(9% + 34px)', left: 0, right: 0, textAlign: 'center', fontFamily: '"Geist Mono", monospace', fontSize: STAENDE ? 30 : 26, color: C.tekstMork, opacity: easeOut(prog(t, S.gratis + 1.2, 0.5)) }}>
            {(3.0 + 1.8 * easeInOut(prog(t, S.gratis + 1.1, 2.4))).toFixed(1).replace('.', ',')} m
          </div>
        </Vindu>
      </div>
      <Overskrift t={t} s={S.gratis + 0.3} tittel={TEKST.gratis.tittel} top={STAENDE ? 300 : 360} />
      <div style={{ position: 'absolute', ...(STAENDE ? { left: 0, right: 0, top: 1150, display: 'flex', flexDirection: 'row', justifyContent: 'center', gap: 18 } : { left: 150, top: 560, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 22 }) }}>
        <Pille t={t} s={ORD.gratis} style={{ background: C.gronn, color: '#10200a', border: 'none' }}>✓ {TEKST.gratis.chips[0]}</Pille>
        <Pille t={t} s={ORD.prisen}>✓ {TEKST.gratis.chips[1]}</Pille>
      </div>
    </div>
  )
}

function Plan({ t }: { t: number }) {
  const o = vindu(t, S.plan, S.guider, 0.8)
  if (o <= 0) return null
  const k = TEKST.plan.kort
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: `radial-gradient(120% 90% at 50% 40%, #262019 0%, ${C.bunn} 75%)` }}>
      {/* Svak arbeidstegning i bakgrunnen */}
      <div style={{ position: 'absolute', inset: 0, opacity: 0.35, backgroundImage: 'linear-gradient(rgba(224,137,95,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(224,137,95,0.08) 1px, transparent 1px)', backgroundSize: '48px 48px', transform: `translateY(${-20 * prog(t, S.plan, 10)}px)` }} />
      <Overskrift t={t} s={S.plan + 0.2} eyebrow={TEKST.plan.eyebrow} tittel={TEKST.plan.tittel} top={STAENDE ? 260 : 200} />
      <div style={{ position: 'absolute', ...(STAENDE ? { left: 110, right: 110, top: 720 } : { left: 150, right: 150, top: 620, display: 'flex', gap: 40 }) }}>
        {k.map((d, i) => {
          const p = easeOut(prog(t, ORD.plankort[i] - 0.1, 0.6))
          return (
            <div
              key={d.tittel}
              style={{
                flex: 1,
                height: STAENDE ? 150 : 170,
                marginBottom: STAENDE ? 34 : 0,
                borderRadius: 24,
                background: C.ink,
                color: C.mork,
                display: 'flex',
                alignItems: 'center',
                gap: 28,
                padding: '0 36px',
                boxShadow: '0 24px 70px rgba(0,0,0,0.45)',
                opacity: p,
                transform: `translateY(${(1 - p) * 60}px) rotate(${(1 - p) * (i % 2 ? 2.5 : -2.5)}deg)`,
              }}
            >
              <div style={{ width: 76, height: 76, borderRadius: 18, background: '#f1e4d8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: '"Geist Mono", monospace', fontSize: 22, color: C.accent, fontWeight: 600, flexShrink: 0 }}>PDF</div>
              <div>
                <div style={{ fontSize: STAENDE ? 46 : 42, fontWeight: 650, letterSpacing: '-0.02em' }}>{d.tittel}</div>
                <div style={{ fontSize: STAENDE ? 30 : 26, color: C.tekstDempet, marginTop: 4 }}>{d.under}</div>
              </div>
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: STAENDE ? 1250 : 880, textAlign: 'center', ...inn(t, ORD.klar - 0.1, 0.6, 18) }}>
        <span style={{ fontSize: STAENDE ? 56 : 50, fontWeight: 650, letterSpacing: '-0.03em' }}>
          <Linjer tekst={'Klar til å *bygge*.'} />
        </span>
      </div>
    </div>
  )
}

function Guider({ t }: { t: number }) {
  const o = vindu(t, S.guider, S.ferdig, 0.8)
  if (o <= 0) return null
  const bytt = easeInOut(prog(t, ORD.trevirke - 0.3, 0.8))
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o }}>
      <Foto src="/images/hero/forside_5.webp" p={prog(t, S.guider - 0.5, 5)} fokus={[0.55, 0.5]} />
      <Foto src="/images/hero/forside_4.webp" p={prog(t, ORD.trevirke - 0.3, 4)} fokus={[0.6, 0.5]} style={{ opacity: bytt }} />
      <Toning sterk={0.84} />
      <Overskrift t={t} s={S.guider + 0.4} eyebrow={TEKST.guider.eyebrow} tittel={TEKST.guider.tittel} top={STAENDE ? 260 : 250} />
      <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', gap: 18, ...(STAENDE ? { left: 0, right: 0, top: 720, alignItems: 'center' } : { left: 150, top: 620, alignItems: 'flex-start' }) }}>
        {TEKST.guider.artikler.map((a, i) => (
          <Pille key={a} t={t} s={S.guider + 1.6 + i * 0.55}>
            <span style={{ color: C.accent, fontFamily: '"Geist Mono", monospace', fontSize: '0.8em' }}>0{i + 1}</span> {a}
          </Pille>
        ))}
      </div>
    </div>
  )
}

function Ferdig({ t }: { t: number }) {
  const o = vindu(t, S.ferdig, S.gravering, 0.8)
  if (o <= 0) return null
  const prods = ORD.produkter
  const aktiv = prods.reduce((a, m, i) => (t >= m.t - 0.15 ? i : a), -1)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: C.bunn }}>
      <Foto src="/images/hero/forside_6.webp" p={prog(t, S.ferdig - 0.5, 5)} fokus={[0.5, 0.45]} />
      {prods.map((m, i) => {
        const p = easeInOut(prog(t, m.t - 0.15, 0.4))
        if (p <= 0) return null
        return <Foto key={m.navn} src={m.bilde} p={prog(t, m.t - 0.15, 7)} fokus={m.fokus} fra={1.08} til={1.0} style={{ opacity: p }} />
      })}
      <Toning sterk={0.8} />
      {/* Spørsmålet, så tittelen når produktene er vist */}
      <div style={{ opacity: 1 - easeInOut(prog(t, prods[0].t - 0.3, 0.4)) }}>
        <Overskrift t={t} s={ORD.ferdigSporsmal - 0.4} eyebrow={TEKST.ferdig.eyebrow} tittel={TEKST.ferdig.sporsmal} top={STAENDE ? 260 : 330} />
      </div>
      {t > ORD.handlaget - 0.5 && <Overskrift t={t} s={ORD.handlaget - 0.2} eyebrow={TEKST.ferdig.eyebrow} tittel={TEKST.ferdig.tittel} top={STAENDE ? 260 : 330} />}
      {aktiv >= 0 && (
        <div style={{ position: 'absolute', ...(STAENDE ? { left: 0, right: 0, top: 1250, textAlign: 'center' } : { right: 120, bottom: 110 }) }}>
          <span key={aktiv} style={{ display: 'inline-block', padding: '16px 32px', borderRadius: 999, background: 'rgba(250,247,242,0.95)', color: C.mork, ...mono, fontSize: STAENDE ? 30 : 24, letterSpacing: '0.18em', ...inn(t, prods[aktiv].t - 0.15, 0.45, 14) }}>
            {prods[aktiv].navn}
          </span>
        </div>
      )}
    </div>
  )
}

function Gravering({ t }: { t: number }) {
  const o = vindu(t, S.gravering, S.oppsum, 0.8)
  if (o <= 0) return null
  const laser = prog(t, S.gravering + 0.9, 3.0)
  const fjolBoks = STAENDE ? { w: 900, h: 640 } : { w: 900, h: 620 }
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: `radial-gradient(110% 80% at ${STAENDE ? '50% 50%' : '62% 55%'}, #3a2c22 0%, #1d1713 55%, ${C.bunn} 100%)` }}>
      <Overskrift t={t} s={S.gravering + 0.3} eyebrow={TEKST.gravering.eyebrow} tittel={TEKST.gravering.tittel} top={STAENDE ? 240 : 300} />
      {/* Fjøla graveres */}
      <div style={{ position: 'absolute', display: 'flex', justifyContent: 'center', alignItems: 'center', ...(STAENDE ? { left: 90, right: 90, top: 560, height: 470 } : { left: 900, width: 640, top: 150, height: 560 }), ...inn(t, S.gravering + 0.2, 0.8, 40) }}>
        <div style={{ filter: 'drop-shadow(0 30px 60px rgba(0,0,0,0.55))' }}>
          <Gravert valg={FJOL} bw={STAENDE ? 900 : 640} bh={STAENDE ? 470 : 560} laser={laser} t={t} />
        </div>
      </div>
      {/* Flaske og kjevle glir inn på ordene */}
      <div style={{ position: 'absolute', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', ...(STAENDE ? { left: 760, width: 220, top: 1060, height: 300 } : { left: 1580, width: 230, top: 170, height: 560 }), ...inn(t, ORD.flaske - 0.15, 0.6, 40) }}>
        <div style={{ filter: 'drop-shadow(0 24px 40px rgba(0,0,0,0.55))' }}>
          <Gravert valg={FLASKE} bw={STAENDE ? 130 : 210} bh={STAENDE ? 300 : 540} t={t} />
        </div>
      </div>
      <div style={{ position: 'absolute', display: 'flex', justifyContent: 'center', alignItems: 'center', ...(STAENDE ? { left: 80, width: 640, top: 1120, height: 200 } : { left: 900, width: 900, top: 790, height: 200 }), ...inn(t, ORD.kjevle - 0.15, 0.6, 40) }}>
        <div style={{ filter: 'drop-shadow(0 20px 40px rgba(0,0,0,0.5))' }}>
          <Gravert valg={KJEVLE} bw={STAENDE ? 620 : 880} bh={STAENDE ? 160 : 180} t={t} />
        </div>
      </div>
      <div style={{ position: 'absolute', ...(STAENDE ? { left: 0, right: 0, top: 1690, textAlign: 'center' } : { left: 150, top: 640 }) }}>
        {!STAENDE && <Pille t={t} s={ORD.motiv - 0.2}>✎ {TEKST.gravering.under}</Pille>}
      </div>
    </div>
  )
}

/** Fire bilder samles før logoen – «alt på ett sted». */
const MOSAIKK = [
  { src: '/images/products/carport-3d.webp', lys: true },
  { src: '/images/products/varm_hus_v3.webp' },
  { src: '/images/featured/minio_curringb_engrave_1.webp' },
  { src: '/images/hero/forside_7.webp' },
]
function Oppsum({ t }: { t: number }) {
  const o = vindu(t, S.oppsum, S.slutt + 0.3, 0.6)
  if (o <= 0) return null
  const zoomUt = easeInOut(prog(t, S.slutt - 0.6, 0.9))
  const g = STAENDE ? { cols: 2, w: 470, h: 720, gap: 24 } : { cols: 4, w: 400, h: 560, gap: 28 }
  const totalW = g.cols * g.w + (g.cols - 1) * g.gap
  const rader = Math.ceil(MOSAIKK.length / g.cols)
  const totalH = rader * g.h + (rader - 1) * g.gap
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: C.bunn }}>
      <div style={{ position: 'absolute', left: (W - totalW) / 2, top: (H - totalH) / 2, width: totalW, height: totalH, transform: `scale(${1 - 0.12 * zoomUt})`, opacity: 1 - zoomUt }}>
        {MOSAIKK.map((m, i) => {
          const p = easeOut(prog(t, S.oppsum + i * 0.22, 0.6))
          const x = (i % g.cols) * (g.w + g.gap)
          const y = Math.floor(i / g.cols) * (g.h + g.gap)
          return (
            <div key={m.src} style={{ position: 'absolute', left: x, top: y, width: g.w, height: g.h, borderRadius: 26, overflow: 'hidden', background: m.lys ? C.lerret : '#000', opacity: p, transform: `translateY(${(1 - p) * 60}px) scale(${0.96 + 0.04 * p})` }}>
              <Foto src={m.src} p={prog(t, S.oppsum, 3)} fra={1.12} til={1.02} style={m.lys ? { backgroundSize: 'contain', backgroundRepeat: 'no-repeat', mixBlendMode: 'multiply' } : undefined} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Slutt({ t }: { t: number }) {
  const o = easeInOut(prog(t, S.slutt - 0.2, 0.7)) * (1 - easeInOut(prog(t, DURATION - 1.4, 1.3)))
  if (o <= 0) return null
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, background: `radial-gradient(100% 70% at 50% 45%, #2a2420 0%, ${C.bunn} 72%)` }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: STAENDE ? 560 : 230, display: 'flex', justifyContent: 'center', ...inn(t, S.slutt + 0.1, 0.9, 16) }}>
        <Logo height={STAENDE ? 130 : 110} />
      </div>
      <div style={{ position: 'absolute', left: 60, right: 60, top: STAENDE ? 800 : 420, textAlign: 'center', fontSize: STAENDE ? 110 : 108, fontWeight: 650, lineHeight: 1.02, letterSpacing: '-0.04em', ...inn(t, ORD.lage - 0.1, 0.8, 30) }}>
        <Linjer tekst={TEKST.slutt.tittel} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: STAENDE ? 1130 : 720, textAlign: 'center', ...inn(t, ORD.url - 0.2, 0.7, 16) }}>
        <span style={{ display: 'inline-block', padding: STAENDE ? '26px 56px' : '22px 50px', borderRadius: 999, background: C.ink, color: C.mork, fontFamily: '"Geist Mono", monospace', fontWeight: 500, fontSize: STAENDE ? 52 : 44, boxShadow: '0 16px 60px rgba(255,220,180,0.2)' }}>
          {TEKST.slutt.url}
        </span>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: STAENDE ? 1290 : 860, textAlign: 'center', ...mono, fontSize: STAENDE ? 24 : 22, color: C.muted, ...inn(t, ORD.url + 0.8, 0.7, 10) }}>
        {TEKST.slutt.linje}
      </div>
    </div>
  )
}

/** Undertekst nederst (bare stående – liggende får .srt). */
function Undertekst({ t }: { t: number }) {
  if (!STAENDE) return null
  const u_ = UNDERTEKST.find(([a, b]) => t >= a - 0.05 && t < b + 0.1)
  if (!u_) return null
  const [a, b, tekst] = u_
  const p = Math.min(easeOut(prog(t, a - 0.05, 0.2)), 1 - prog(t, b - 0.1, 0.2))
  return (
    <div style={{ position: 'absolute', left: 90, right: 90, top: 1370, display: 'flex', justifyContent: 'center', opacity: p }}>
      <div style={{ padding: '14px 26px', borderRadius: 18, background: 'rgba(17,15,13,0.62)', backdropFilter: 'blur(10px)', color: C.ink, fontSize: 36, fontWeight: 550, lineHeight: 1.3, textAlign: 'center', letterSpacing: '-0.01em' }}>{tekst}</div>
    </div>
  )
}

function Scene({ t }: { t: number }) {
  // Logoen ligger diskret i hjørnet gjennom hele videoen (ikke på slutten)
  const logoO = vindu(t, 1.2, S.oppsum, 1.0) * 0.85
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bunn }}>
      <Krok t={t} />
      <Tegn t={t} />
      <Gratis t={t} />
      <Plan t={t} />
      <Guider t={t} />
      <Ferdig t={t} />
      <Gravering t={t} />
      <Oppsum t={t} />
      <Slutt t={t} />
      <Undertekst t={t} />
      {(() => {
        const lysBunn = t >= S.tegn && t < S.gratis
        return (
          <div style={{ position: 'absolute', ...(STAENDE ? { top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center' } : { top: 64, right: 80 }), opacity: logoO }}>
            <Logo height={STAENDE ? 56 : 46} farge={lysBunn ? C.tekstMork : C.ink} />
          </div>
        )
      })()}
      {/* Svak vignett for et filmisk preg */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'radial-gradient(130% 100% at 50% 50%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.28) 100%)' }} />
    </div>
  )
}

const root = createRoot(document.getElementById('root')!)
const vis = (t: number) => flushSync(() => root.render(<Scene t={t} />))

declare global {
  interface Window {
    DURATION: number
    setTime: (t: number) => void
    ready: Promise<boolean>
  }
}
window.DURATION = DURATION
window.setTime = vis
vis(0)

const BILDER = [
  '/images/hero/forside_5.webp', '/images/hero/forside_8.webp', '/images/hero/forside_3.webp', '/images/hero/forside_4.webp', '/images/hero/forside_6.webp', '/images/hero/forside_7.webp',
  '/images/products/utekjokken-3d.webp', '/images/featured/minio_curringb_engrave_1.webp',
  ...ORD.modeller.map((m) => m.bilde), ...ORD.produkter.map((m) => m.bilde),
]
window.ready = (async () => {
  await Promise.all(BILDER.map((src) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src })))
  loadDesignerFont('Cormorant Garamond', 'Bebas Neue')
  await document.fonts.load('400 100px "Bebas Neue"').catch(() => null)
  await document.fonts.load('600 100px "Cormorant Garamond"').catch(() => null)
  await Promise.all(['Geist', 'Geist Mono'].map((f) => document.fonts.load(`100px "${f}"`).catch(() => null)))
  await document.fonts.load('italic 600 100px "Cormorant Garamond"').catch(() => null)
  await document.fonts.ready
  // Gi graveringene tid til å måle seg (useLayoutEffect → setState)
  for (const tt of [S.gravering + 1, S.gravering + 6]) vis(tt)
  vis(0)
  return true
})()
if (!params.has('render')) {
  window.ready.then(() => {
    const t0 = performance.now() - Number(params.get('t') ?? 0) * 1000
    const loop = () => { vis(((performance.now() - t0) / 1000) % (DURATION + 1)); requestAnimationFrame(loop) }
    loop()
  })
}
void u
