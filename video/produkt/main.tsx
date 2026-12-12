/**
 * Produktvideo (YouTube Shorts, 1080 × 1920) for plantekasser, varmepumpehus o.l.
 * Bygget av nettsidens egne produktbilder med sakte kamerabevegelse, tre
 * fordeler og en avslutning med logo og lenke til produktsiden.
 *
 * Tidsstyrt som gravering: render.mjs kaller window.setTime(t) per bilde.
 * Åpne /video/produkt.html?short=varmepumpehus i dev-serveren for å se den.
 */
import { type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { PRODUKTER, KROK, KLIPP, KLIPP_START, CTA, DURATION } from './manus'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'

const params = new URLSearchParams(location.search)
const manus = PRODUKTER[params.get('short') ?? 'varmepumpehus'] ?? PRODUKTER.varmepumpehus

const C = {
  ink: '#faf7f2',
  muted: '#c9bdad',
  accent: '#e0895f',
  mork: '#1c1a18',
  bunn: '#110f0d',
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const prog = (t: number, start: number, dur: number) => clamp((t - start) / dur)
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

function inn(t: number, start: number, dur = 0.6, dy = 30): CSSProperties {
  const p = easeOut(prog(t, start, dur))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}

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
function Logo({ height, style }: { height: number; style?: CSSProperties }) {
  return <div style={{ height, width: (height * 545) / 148, ...style }} dangerouslySetInnerHTML={{ __html: LOGO }} />
}

/**
 * Fullskjermsbilde med sakte zoom (Ken Burns) mot fokuspunktet.
 * `p` går 0→1 over klippets levetid.
 */
function Foto({ src, p, fokus = [0.5, 0.5], retning = 1 }: { src: string; p: number; fokus?: [number, number]; retning?: number }) {
  const skala = 1.06 + 0.1 * easeInOut(p)
  const dx = (retning * (p - 0.5) * 40).toFixed(1)
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `url(${src})`,
        backgroundSize: 'cover',
        backgroundPosition: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transformOrigin: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transform: `translateX(${dx}px) scale(${skala})`,
      }}
    />
  )
}

/** Mørke toning øverst og nederst, så tekst og logo alltid er lesbare. */
function Toning({ sterk = 0.85 }: { sterk?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `linear-gradient(180deg, rgba(17,15,13,${sterk}) 0%, rgba(17,15,13,0.15) 32%, rgba(17,15,13,0) 52%, rgba(17,15,13,0.55) 72%, rgba(17,15,13,${sterk}) 100%)`,
      }}
    />
  )
}

function Pille({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '18px 40px',
        borderRadius: 999,
        background: 'rgba(17,15,13,0.62)',
        border: '1.5px solid rgba(250,247,242,0.22)',
        backdropFilter: 'blur(12px)',
        color: C.ink,
        fontWeight: 600,
        fontSize: 46,
        letterSpacing: '-0.015em',
        ...style,
      }}
    >
      {children}
    </span>
  )
}

/** Tynn fremdriftslinje i tre deler øverst – gir rytme og viser at noe kommer. */
function Fremdrift({ t }: { t: number }) {
  return (
    <div style={{ position: 'absolute', top: 184, left: 140, right: 140, display: 'flex', gap: 14, opacity: 1 - prog(t, CTA - 0.4, 0.4) }}>
      {KLIPP_START.map((s, i) => (
        <div key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: 'rgba(250,247,242,0.22)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${prog(t, s, KLIPP) * 100}%`, background: C.ink }} />
        </div>
      ))}
    </div>
  )
}

function Scene({ t }: { t: number }) {
  // Krok: overskrift over første bilde
  const krokUt = easeInOut(prog(t, KROK - 0.4, 0.5))
  const ctaInn = easeInOut(prog(t, CTA - 0.5, 0.6))

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bunn }}>
      {/* Krok-bilde */}
      <div style={{ position: 'absolute', inset: 0, opacity: 1 - krokUt }}>
        <Foto src={manus.krok.bilde} p={prog(t, 0, KROK + 0.5)} fokus={manus.krok.fokus} />
        <Toning sterk={0.9} />
      </div>

      {/* Tre fordeler – hvert bilde glir inn over det forrige */}
      {manus.klipp.map((k, i) => {
        const s = KLIPP_START[i]
        const inne = easeInOut(prog(t, s - 0.45, 0.5))
        const ute = i < 2 ? 0 : ctaInn
        const synlig = t > s - 0.5 && t < s + KLIPP + 0.6
        if (!synlig) return null
        return (
          <div key={i} style={{ position: 'absolute', inset: 0, opacity: inne * (1 - ute), clipPath: `inset(0 0 0 ${(1 - inne) * 100}%)` }}>
            <Foto src={k.bilde} p={prog(t, s - 0.5, KLIPP + 1)} fokus={k.fokus} retning={i % 2 ? -1 : 1} />
            <Toning />
            <div style={{ position: 'absolute', top: 1190, left: 70, right: 70, textAlign: 'center' }}>
              <div style={{ ...mono, fontSize: 26, color: C.muted, ...inn(t, s + 0.05, 0.5, 12) }}>
                {String(i + 1).padStart(2, '0')} / 03
              </div>
              <div style={{ marginTop: 22, ...inn(t, s + 0.15, 0.6, 24) }}>
                <Pille>{k.tekst}</Pille>
              </div>
            </div>
          </div>
        )
      })}

      {/* Overskrift i kroken */}
      <div style={{ position: 'absolute', top: 300, left: 70, right: 70, textAlign: 'center', opacity: 1 - krokUt }}>
        <div style={{ ...mono, fontSize: 28, color: C.accent, ...inn(t, 0.1, 0.6, 14) }}>{manus.krok.eyebrow}</div>
        <div style={{ fontSize: 118, fontWeight: 650, lineHeight: 1.0, letterSpacing: '-0.04em', marginTop: 26, textShadow: '0 6px 40px rgba(0,0,0,0.45)', ...inn(t, 0.25, 0.8, 40) }}>
          <Linjer tekst={manus.krok.tittel} />
        </div>
      </div>

      {/* Logo øverst hele veien til avslutningen tar over */}
      <div style={{ position: 'absolute', top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: 1 - ctaInn }}>
        <Logo height={60} />
      </div>
      <Fremdrift t={t} />

      {/* Avslutning */}
      <div style={{ position: 'absolute', inset: 0, opacity: ctaInn }}>
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(120% 70% at 50% 38%, #2a2420 0%, ${C.bunn} 70%)` }} />
        {/* Svakt produktbilde i bakgrunnen */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 820, height: 560, opacity: 0.9 }}>
          <div style={{ position: 'absolute', inset: '0 90px', borderRadius: 36, overflow: 'hidden', boxShadow: '0 30px 90px rgba(0,0,0,0.55)', ...inn(t, CTA + 0.35, 0.8, 40) }}>
            <Foto src={manus.klipp[2].bilde} p={prog(t, CTA, DURATION - CTA)} fokus={manus.klipp[2].fokus} />
          </div>
        </div>
        <div style={{ position: 'absolute', top: 250, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, CTA, 0.8, 20) }}>
          <Logo height={120} />
        </div>
        <div style={{ position: 'absolute', top: 470, left: 60, right: 60, textAlign: 'center' }}>
          <div style={{ fontSize: 88, fontWeight: 650, letterSpacing: '-0.035em', ...inn(t, CTA + 0.2, 0.6) }}>{manus.avslutning.navn}</div>
          <div style={{ fontSize: 42, color: C.muted, marginTop: 14, ...inn(t, CTA + 0.4, 0.6) }}>{manus.avslutning.under}</div>
        </div>
        <div style={{ position: 'absolute', top: 1440, left: 0, right: 0, textAlign: 'center' }}>
          <div style={{ ...mono, fontSize: 28, color: C.muted, ...inn(t, CTA + 0.8, 0.5, 10) }}>Se pris og bestill</div>
          <div style={{ marginTop: 22, ...inn(t, CTA + 0.95, 0.6, 16) }}>
            <span
              style={{
                display: 'inline-block',
                padding: '24px 48px',
                borderRadius: 999,
                background: C.ink,
                color: C.mork,
                fontFamily: '"Geist Mono", monospace',
                fontWeight: 500,
                fontSize: manus.avslutning.url.length > 28 ? 44 : 56,
                boxShadow: '0 16px 60px rgba(255,220,180,0.22)',
              }}
            >
              {manus.avslutning.url}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Oppstart -----------------------------------------------------------------------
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

const bilder = [manus.krok.bilde, ...manus.klipp.map((k) => k.bilde)]
window.ready = (async () => {
  await Promise.all(
    bilder.map(
      (src) =>
        new Promise((r) => {
          const img = new Image()
          img.onload = img.onerror = r
          img.src = src
        }),
    ),
  )
  await Promise.all(['Geist', 'Geist Mono', 'Cormorant Garamond'].map((f) => document.fonts.load(`italic 100px "${f}"`).catch(() => null)))
  await Promise.all(['Geist', 'Geist Mono'].map((f) => document.fonts.load(`100px "${f}"`).catch(() => null)))
  await document.fonts.ready
  return true
})()

if (!params.has('render')) {
  window.ready.then(() => {
    const t0 = performance.now()
    const loop = () => {
      vis(((performance.now() - t0) / 1000) % (DURATION + 1))
      requestAnimationFrame(loop)
    }
    loop()
  })
}
