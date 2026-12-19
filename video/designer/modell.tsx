/**
 * Designer-reel for én modell (YouTube Shorts / Reels, 1080 × 1920).
 * Krok → «Tegn den selv i 3D» → tre fakta fra malen → byggeplan → CTA med
 * lenke rett til modellen i designverktøyet. Manus i ./modeller.ts.
 *
 * Åpne /video/designer-modell.html?short=carport i dev-serveren for å se den.
 */
import { type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MODELLER, KROK, TEGN, FAKTA, PLAN, CTA, DURATION } from './modeller'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'

const params = new URLSearchParams(location.search)
const m = MODELLER[params.get('short') ?? 'carport'] ?? MODELLER.carport
const url = `minio.no/designverktoy/${m.id}`

const C = { ink: '#faf7f2', muted: '#c9bdad', accent: '#e0895f', mork: '#1c1a18', bunn: '#110f0d', lerret: '#efece6', gronn: '#7fb069' }

// Speiler INNHOLD i src/components/pages/Designer/DesignerLandingPage.tsx
const PLANINNHOLD = [
  { tittel: 'Tegningssett i målestokk', under: 'Plan, oppriss og snitt' },
  { tittel: 'Kappliste med vinkler', under: 'Lengde i mm for hver del' },
  { tittel: 'Materialliste', under: 'Med kvalitet og ca-pris' },
  { tittel: 'Montering trinn for trinn', under: 'Fra fundament til tak' },
]

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const prog = (t: number, s: number, d: number) => clamp((t - s) / d)
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const inn = (t: number, s: number, d = 0.6, dy = 30): CSSProperties => {
  const p = easeOut(prog(t, s, d))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}
const vindu = (t: number, a: number, b: number, f = 0.45) => easeInOut(prog(t, a - f, f)) * (1 - easeInOut(prog(t, b - f, f)))
const mono: CSSProperties = { fontFamily: '"Geist Mono", monospace', textTransform: 'uppercase', letterSpacing: '0.22em' }

function Linjer({ tekst }: { tekst: string }) {
  return (
    <>
      {tekst.split('\n').map((l, i) => (
        <div key={i}>
          {l.split(/(\*[^*]+\*)/).map((del, j) =>
            del.startsWith('*') ? (
              <span key={j} style={{ color: C.accent, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, fontSize: '1.14em' }}>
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

const LOGO = logoSvg.replace(/#C4C4C4/gi, C.ink).replace(/width="545" height="148"/, 'width="100%" height="100%"')
const Logo = ({ height, style }: { height: number; style?: CSSProperties }) => (
  <div style={{ height, width: (height * 545) / 148, ...style }} dangerouslySetInnerHTML={{ __html: LOGO }} />
)

function Foto({ src, p, fokus = [0.5, 0.5], contain }: { src: string; p: number; fokus?: [number, number]; contain?: boolean }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `url(${src})`,
        backgroundSize: 'cover',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transformOrigin: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transform: `scale(${1.05 + 0.1 * easeInOut(p)})`,
      }}
    />
  )
}

function Overskrift({ t, s, eyebrow, tittel, top = 250 }: { t: number; s: number; eyebrow: string; tittel: string; top?: number }) {
  return (
    <div style={{ position: 'absolute', top, left: 60, right: 60, textAlign: 'center' }}>
      <div style={{ ...mono, fontSize: 28, color: C.accent, ...inn(t, s, 0.5, 12) }}>{eyebrow}</div>
      <div style={{ fontSize: 96, fontWeight: 650, lineHeight: 1.02, letterSpacing: '-0.04em', marginTop: 22, textShadow: '0 4px 30px rgba(0,0,0,0.55)', ...inn(t, s + 0.12, 0.7, 34) }}>
        <Linjer tekst={tittel} />
      </div>
    </div>
  )
}

function Vindu({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ borderRadius: 34, overflow: 'hidden', background: C.lerret, boxShadow: '0 40px 120px rgba(0,0,0,0.55)', ...style }}>
      <div style={{ height: 70, background: '#e4e0d8', display: 'flex', alignItems: 'center', gap: 12, padding: '0 28px' }}>
        {['#e0895f', '#d8c3a5', '#b9c4a8'].map((f) => (
          <span key={f} style={{ width: 18, height: 18, borderRadius: 9, background: f }} />
        ))}
        <span style={{ marginLeft: 18, fontFamily: '"Geist Mono", monospace', fontSize: 24, color: '#6d665c' }}>{url}</span>
      </div>
      <div style={{ position: 'relative', height: 'calc(100% - 70px)' }}>{children}</div>
    </div>
  )
}

function Scene({ t }: { t: number }) {
  const krok = 1 - easeInOut(prog(t, KROK - 0.45, 0.5))
  const ctaInn = easeInOut(prog(t, CTA - 0.5, 0.6))
  const krok3d = m.krok.bilde.includes('-3d')

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bunn }}>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(120% 70% at 50% 42%, #2a2420 0%, ${C.bunn} 72%)` }} />

      {/* 1 · Krok */}
      {krok > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: krok }}>
          {krok3d ? (
            <>
              <div style={{ position: 'absolute', left: 70, right: 70, top: 640, height: 760, borderRadius: 40, background: C.lerret, overflow: 'hidden', boxShadow: '0 40px 120px rgba(0,0,0,0.55)', ...inn(t, -1, 0.8, 50) }}>
                <Foto src={m.krok.bilde} p={prog(t, 0, KROK + 0.5)} fokus={m.krok.fokus} contain />
              </div>
            </>
          ) : (
            <>
              <Foto src={m.krok.bilde} p={prog(t, 0, KROK + 0.5)} fokus={m.krok.fokus} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(17,15,13,0.94) 0%, rgba(17,15,13,0.78) 24%, rgba(17,15,13,0.15) 46%, rgba(17,15,13,0.2) 70%, rgba(17,15,13,0.85) 100%)' }} />
            </>
          )}
          {/* Synlig fra første bilde, uten merkenavn – det er det som stopper scrollen. */}
          <Overskrift t={t} s={-1} eyebrow="" tittel={m.krok.tittel} top={300} />
          {m.krok.idebilde && <div style={{ position: 'absolute', right: 120, bottom: 430, ...mono, fontSize: 20, color: 'rgba(250,247,242,0.7)' }}>Idébilde</div>}
        </div>
      )}

      {/* 2 · Tegn den selv i 3D */}
      <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, TEGN, FAKTA) }}>
        <Overskrift t={t} s={TEGN} eyebrow="Gratis 3D-designverktøy" tittel={`Tegn ${m.bestemt}\nselv i *3D*.`} />
        <div style={{ position: 'absolute', top: 700, left: 70, right: 70, height: 640, ...inn(t, TEGN + 0.2, 0.7, 60) }}>
          <Vindu style={{ height: '100%' }}>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage: `url(${m.modell3d})`,
                backgroundSize: 'cover',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
                transform: `scale(${1 + 0.07 * prog(t, TEGN, 5.6)}) rotate(${(prog(t, TEGN, 5.6) - 0.5) * 2.4}deg)`,
              }}
            />
          </Vindu>
        </div>
        <div style={{ position: 'absolute', top: 1400, left: 0, right: 0, textAlign: 'center', ...inn(t, TEGN + 0.6, 0.6, 20) }}>
          <div style={{ fontSize: 46, fontWeight: 600 }}>Dra i målene – se resultatet med en gang</div>
        </div>
      </div>

      {/* 3 · Tre fakta fra malen + materialliste */}
      <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, FAKTA, PLAN) }}>
        <Overskrift t={t} s={FAKTA} eyebrow="Mens du tegner" tittel={'Materialliste og\n*pris* – med en gang.'} />
        <div style={{ position: 'absolute', top: 690, left: 110, right: 110 }}>
          {[...m.fakta, 'Materialliste og prisestimat'].map((f, i) => {
            const p = easeOut(prog(t, FAKTA + 0.45 + i * 0.4, 0.55))
            const sist = i === 3
            return (
              <div
                key={f}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 26,
                  marginBottom: 26,
                  padding: '30px 36px',
                  borderRadius: 26,
                  background: sist ? C.gronn : 'rgba(250,247,242,0.08)',
                  border: sist ? 'none' : '1.5px solid rgba(250,247,242,0.16)',
                  color: sist ? '#10200a' : C.ink,
                  opacity: p,
                  transform: `translateX(${(1 - p) * -80}px)`,
                }}
              >
                <span style={{ width: 54, height: 54, borderRadius: 27, background: sist ? 'rgba(16,32,10,0.15)' : 'rgba(224,137,95,0.18)', color: sist ? '#10200a' : C.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, fontWeight: 700, flexShrink: 0 }}>
                  ✓
                </span>
                <span style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-0.015em', lineHeight: 1.15 }}>{f}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* 4 · Byggeplan */}
      <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, PLAN, CTA) }}>
        <Overskrift t={t} s={PLAN} eyebrow="Når du er fornøyd" tittel={'Last ned\n*byggeplanen*.'} />
        <div style={{ position: 'absolute', top: 690, left: 0, right: 0, height: 700 }}>
          {PLANINNHOLD.map((d, i) => {
            const p = easeOut(prog(t, PLAN + 0.45 + i * 0.35, 0.6))
            return (
              <div
                key={d.tittel}
                style={{
                  position: 'absolute', left: 130, right: 130, top: i * 160, height: 140, borderRadius: 24, background: C.ink, color: C.mork,
                  display: 'flex', alignItems: 'center', gap: 30, padding: '0 40px', boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
                  opacity: p, transform: `translateX(${(1 - p) * (i % 2 ? 120 : -120)}px) rotate(${(1 - p) * (i % 2 ? 3 : -3)}deg)`,
                }}
              >
                <div style={{ width: 72, height: 72, borderRadius: 18, background: '#f1e4d8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: '"Geist Mono", monospace', fontSize: 22, color: C.accent, fontWeight: 600 }}>PDF</div>
                <div>
                  <div style={{ fontSize: 44, fontWeight: 650, letterSpacing: '-0.02em' }}>{d.tittel}</div>
                  <div style={{ fontSize: 30, color: '#6d665c', marginTop: 4 }}>{d.under}</div>
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ position: 'absolute', top: 1400, left: 0, right: 0, textAlign: 'center', ...inn(t, PLAN + 2.2, 0.6, 20) }}>
          <div style={{ fontSize: 46, fontWeight: 600 }}>Klar til å handle inn og bygge selv</div>
        </div>
      </div>

      {/* Logo øverst */}
      <div style={{ position: 'absolute', top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: 1 - ctaInn }}>
        <Logo height={60} />
      </div>

      {/* 5 · Avslutning */}
      <div style={{ position: 'absolute', inset: 0, opacity: ctaInn }}>
        <div style={{ position: 'absolute', left: 90, right: 90, top: 820, height: 520, borderRadius: 36, overflow: 'hidden', background: C.lerret, boxShadow: '0 30px 90px rgba(0,0,0,0.55)', ...inn(t, CTA + 0.35, 0.8, 40) }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${m.modell3d})`, backgroundSize: 'cover', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', transform: `scale(${1 + 0.06 * prog(t, CTA, 6)})` }} />
        </div>
        <div style={{ position: 'absolute', top: 250, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, CTA, 0.8, 20) }}>
          <Logo height={120} />
        </div>
        <div style={{ position: 'absolute', top: 470, left: 60, right: 60, textAlign: 'center' }}>
          <div style={{ fontSize: 86, fontWeight: 650, letterSpacing: '-0.04em', ...inn(t, CTA + 0.2, 0.6) }}>
            <Linjer tekst={'Gratis å *designe*.'} />
          </div>
          <div style={{ fontSize: 42, color: C.muted, marginTop: 14, ...inn(t, CTA + 0.4, 0.6) }}>Fra idé til byggeplan – i nettleseren</div>
        </div>
        <div style={{ position: 'absolute', top: 1440, left: 0, right: 0, textAlign: 'center' }}>
          <div style={{ ...mono, fontSize: 28, color: C.muted, ...inn(t, CTA + 0.8, 0.5, 10) }}>Tegn {m.bestemt} {m.bestemt.endsWith('et') ? 'ditt' : 'din'} på</div>
          <div style={{ marginTop: 22, ...inn(t, CTA + 0.95, 0.6, 16) }}>
            <span style={{ display: 'inline-block', padding: '24px 44px', borderRadius: 999, background: C.ink, color: C.mork, fontFamily: '"Geist Mono", monospace', fontWeight: 500, fontSize: url.length > 30 ? 40 : 44, boxShadow: '0 16px 60px rgba(255,220,180,0.22)' }}>
              {url}
            </span>
          </div>
        </div>
      </div>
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
window.ready = (async () => {
  await Promise.all([m.krok.bilde, m.modell3d].map((src) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src })))
  await Promise.all(['Geist', 'Geist Mono'].map((f) => document.fonts.load(`100px "${f}"`).catch(() => null)))
  await document.fonts.load('italic 600 100px "Cormorant Garamond"').catch(() => null)
  await document.fonts.ready
  return true
})()
if (!params.has('render')) {
  window.ready.then(() => {
    const t0 = performance.now()
    const loop = () => { vis(((performance.now() - t0) / 1000) % (DURATION + 1)); requestAnimationFrame(loop) }
    loop()
  })
}
