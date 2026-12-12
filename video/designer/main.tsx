/**
 * Reklamevideo for designverktøyet (YouTube Shorts, 1080 × 1920).
 * Historien: drøm → tegn selv i 3D → materialliste og pris mens du tegner →
 * byggeplan som PDF → gratis å designe på minio.no/designverktoy.
 *
 * EVIGGRØNN: ingen priser eller datoer. Alle påstander står på nettsiden
 * (src/components/pages/Designer/DesignerLandingPage.tsx, home/DesignerSection.tsx).
 * Fotoene av ferdige prosjekter er idébilder og merkes slik – Minio bygger ikke
 * større prosjekter (se minnet «minio-no-large-builds»).
 *
 * Lyd: node lyddesign.mjs … --tidslinje designer (speiler tidene under).
 */
import { type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'

const params = new URLSearchParams(location.search)

// --- Tidslinje (sekunder) ---------------------------------------------------
export const KROK = 3.6
export const MODELL = 1.8
export const MODELLER_START = KROK // 4 modeller à 1.8 s
export const MATERIAL = KROK + MODELL * 4 // 10.8
export const PLAN = MATERIAL + 4.8 // 15.6
export const CTA = PLAN + 4.8 // 20.4
export const DURATION = CTA + 6.0 // 26.4

const C = {
  ink: '#faf7f2',
  muted: '#c9bdad',
  accent: '#e0895f',
  mork: '#1c1a18',
  bunn: '#110f0d',
  lerret: '#efece6',
  gronn: '#7fb069',
}

const MODELLER = [
  { bilde: '/images/products/carport-3d.webp', navn: 'carport' },
  { bilde: '/images/products/pergola-3d.webp', navn: 'pergola' },
  { bilde: '/images/products/utekjokken-3d.webp', navn: 'utekjokken' },
  { bilde: '/images/products/drivhus-3d.webp', navn: 'drivhus' },
]

// Samme merkelapper som forsiden (src/components/home/DesignerSection.tsx)
const SPESIFIKASJONER = ['Bredde 600 cm', 'Saltak · shingel', 'Stolper 148 × 148', 'Materialliste klar']

// Speiler INNHOLD i DesignerLandingPage.tsx
const PLANINNHOLD = [
  { tittel: 'Tegningssett i målestokk', under: 'Plan, oppriss og snitt' },
  { tittel: 'Kappliste med vinkler', under: 'Lengde i mm for hver del' },
  { tittel: 'Materialliste', under: 'Med kvalitet og ca-pris' },
  { tittel: 'Montering trinn for trinn', under: 'Fra fundament til tak' },
]

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const prog = (t: number, start: number, dur: number) => clamp((t - start) / dur)
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const backOut = (x: number) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2)

function inn(t: number, start: number, dur = 0.6, dy = 30): CSSProperties {
  const p = easeOut(prog(t, start, dur))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}
function pop(t: number, start: number, dur = 0.45): CSSProperties {
  const p = prog(t, start, dur)
  return { opacity: easeOut(p), transform: `scale(${0.7 + 0.3 * backOut(p)})` }
}
/** Synlig mellom a og b, med myk inn/ut. */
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
function Logo({ height, style }: { height: number; style?: CSSProperties }) {
  return <div style={{ height, width: (height * 545) / 148, ...style }} dangerouslySetInnerHTML={{ __html: LOGO }} />
}

function Foto({ src, p, fokus = [0.5, 0.5] }: { src: string; p: number; fokus?: [number, number] }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `url(${src})`,
        backgroundSize: 'cover',
        backgroundPosition: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transformOrigin: `${fokus[0] * 100}% ${fokus[1] * 100}%`,
        transform: `scale(${1.05 + 0.1 * easeInOut(p)})`,
      }}
    />
  )
}

function Overskrift({ t, start, eyebrow, tittel, top = 300 }: { t: number; start: number; eyebrow: string; tittel: string; top?: number }) {
  return (
    <div style={{ position: 'absolute', top, left: 60, right: 60, textAlign: 'center' }}>
      <div style={{ ...mono, fontSize: 28, color: C.accent, ...inn(t, start, 0.5, 12) }}>{eyebrow}</div>
      <div style={{ fontSize: 96, fontWeight: 650, lineHeight: 1.02, letterSpacing: '-0.04em', marginTop: 22, textShadow: '0 4px 30px rgba(0,0,0,0.55)', ...inn(t, start + 0.12, 0.7, 34) }}>
        <Linjer tekst={tittel} />
      </div>
    </div>
  )
}

/** Nettleservindu som ligner designverktøyet. */
function Vindu({ url, children, style }: { url: string; children: ReactNode; style?: CSSProperties }) {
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

function Brikke({ children, ok, style }: { children: ReactNode; ok?: boolean; style?: CSSProperties }) {
  return (
    <span
      style={{
        position: 'absolute',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 12,
        padding: '16px 28px',
        borderRadius: 999,
        background: ok ? C.gronn : 'rgba(28,26,24,0.88)',
        color: ok ? '#10200a' : C.ink,
        fontWeight: 600,
        fontSize: 36,
        whiteSpace: 'nowrap',
        boxShadow: '0 12px 30px rgba(0,0,0,0.25)',
        ...style,
      }}
    >
      {ok && '✓'} {children}
    </span>
  )
}

function Scene({ t }: { t: number }) {
  const ctaInn = easeInOut(prog(t, CTA - 0.5, 0.6))
  const krok = 1 - easeInOut(prog(t, KROK - 0.45, 0.5))
  const modellIndeks = clamp(Math.floor((t - MODELLER_START) / MODELL), 0, 3)

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bunn }}>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(120% 70% at 50% 42%, #2a2420 0%, ${C.bunn} 72%)` }} />

      {/* 1 · Krok: drømmen (idébilde) */}
      {krok > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: krok }}>
          <Foto src="/images/planleggere/terrasse-inspirasjon.webp" p={prog(t, 0, KROK + 0.5)} fokus={[0.45, 0.55]} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(17,15,13,0.94) 0%, rgba(17,15,13,0.78) 24%, rgba(17,15,13,0.15) 46%, rgba(17,15,13,0.2) 70%, rgba(17,15,13,0.85) 100%)' }} />
          <Overskrift t={t} start={0.1} eyebrow="Designverktøy · Minio" tittel={'Drømmer du om\nny *terrasse*?'} />
          <div style={{ position: 'absolute', right: 120, bottom: 430, ...mono, fontSize: 20, color: 'rgba(250,247,242,0.7)' }}>Idébilde</div>
        </div>
      )}

      {/* 2 · Tegn det selv i 3D */}
      <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, MODELLER_START, MATERIAL) }}>
        <Overskrift t={t} start={MODELLER_START} eyebrow="Gratis 3D-designverktøy" tittel={'Tegn det selv\ni *3D*.'} top={250} />
        <div style={{ position: 'absolute', top: 700, left: 70, right: 70, height: 640, ...inn(t, MODELLER_START + 0.2, 0.7, 60) }}>
          <Vindu url={`minio.no/designverktoy/${MODELLER[modellIndeks].navn}`} style={{ height: '100%' }}>
            {MODELLER.map((m, i) => {
              const s = MODELLER_START + i * MODELL
              const o = i === 3 ? easeInOut(prog(t, s - 0.25, 0.3)) : vindu(t, s + 0.05, s + MODELL + 0.25, 0.3)
              return (
                <div key={m.navn} style={{ position: 'absolute', inset: 0, opacity: o }}>
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundImage: `url(${m.bilde})`,
                      backgroundSize: 'contain',
                      backgroundRepeat: 'no-repeat',
                      backgroundPosition: 'center',
                      transform: `scale(${1 + 0.06 * prog(t, s - 0.3, MODELL + 0.6)}) rotate(${(prog(t, s - 0.3, MODELL + 0.6) - 0.5) * 2}deg)`,
                    }}
                  />
                </div>
              )
            })}
          </Vindu>
        </div>
        <div style={{ position: 'absolute', top: 1400, left: 0, right: 0, textAlign: 'center', ...inn(t, MODELLER_START + 0.5, 0.6, 20) }}>
          <div style={{ fontSize: 46, fontWeight: 600 }}>Dra i målene – se resultatet med en gang</div>
          <div style={{ ...mono, fontSize: 26, color: C.muted, marginTop: 18 }}>12 modeller · carport, terrasse, pergola …</div>
        </div>
      </div>

      {/* 3 · Materialliste og pris mens du tegner */}
      <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, MATERIAL, PLAN) }}>
        <Overskrift t={t} start={MATERIAL} eyebrow="Mens du tegner" tittel={'Materialliste\nog *pris* – med en gang.'} top={250} />
        <div style={{ position: 'absolute', top: 720, left: 70, right: 70, height: 600, ...inn(t, MATERIAL + 0.15, 0.7, 50) }}>
          <Vindu url="minio.no/designverktoy/carport" style={{ height: '100%' }}>
            <div
              style={{
                position: 'absolute',
                inset: '20px 30px 40px',
                backgroundImage: 'url(/images/planleggere/carport.webp)',
                backgroundSize: 'contain',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
                transform: `scale(${1 + 0.05 * prog(t, MATERIAL, 4.8)})`,
              }}
            />
            <Brikke style={{ top: 40, left: 30, ...pop(t, MATERIAL + 0.6) }}>{SPESIFIKASJONER[0]}</Brikke>
            <Brikke style={{ top: 40, right: 30, ...pop(t, MATERIAL + 1.0) }}>{SPESIFIKASJONER[1]}</Brikke>
            <Brikke style={{ bottom: 40, left: 30, ...pop(t, MATERIAL + 1.4) }}>{SPESIFIKASJONER[2]}</Brikke>
            <Brikke ok style={{ bottom: 40, right: 30, ...pop(t, MATERIAL + 1.8) }}>{SPESIFIKASJONER[3]}</Brikke>
          </Vindu>
        </div>
        <div style={{ position: 'absolute', top: 1400, left: 80, right: 80, textAlign: 'center', ...inn(t, MATERIAL + 2.3, 0.6, 20) }}>
          <div style={{ fontSize: 44, fontWeight: 600, lineHeight: 1.25 }}>❄ Takbjelkene dimensjoneres for snølasten der du bor</div>
          <div style={{ ...mono, fontSize: 24, color: C.muted, marginTop: 16 }}>Eurokode 5</div>
        </div>
      </div>

      {/* 4 · Byggeplan som PDF */}
      <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, PLAN, CTA) }}>
        <Overskrift t={t} start={PLAN} eyebrow="Når du er fornøyd" tittel={'Last ned\n*byggeplanen*.'} top={250} />
        <div style={{ position: 'absolute', top: 690, left: 0, right: 0, height: 700 }}>
          {PLANINNHOLD.map((d, i) => {
            const s = PLAN + 0.5 + i * 0.4
            const p = easeOut(prog(t, s, 0.6))
            return (
              <div
                key={d.tittel}
                style={{
                  position: 'absolute',
                  left: 130,
                  right: 130,
                  top: i * 160,
                  height: 140,
                  borderRadius: 24,
                  background: C.ink,
                  color: C.mork,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 30,
                  padding: '0 40px',
                  boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
                  opacity: p,
                  transform: `translateX(${(1 - p) * (i % 2 ? 120 : -120)}px) rotate(${(1 - p) * (i % 2 ? 3 : -3)}deg)`,
                }}
              >
                <div style={{ width: 72, height: 72, borderRadius: 18, background: '#f1e4d8', display: 'flex', alignItems: 'center', justifyContent: 'center', ...mono, letterSpacing: 0, fontSize: 22, color: C.accent, fontWeight: 600 }}>
                  PDF
                </div>
                <div>
                  <div style={{ fontSize: 44, fontWeight: 650, letterSpacing: '-0.02em' }}>{d.tittel}</div>
                  <div style={{ fontSize: 30, color: '#6d665c', marginTop: 4 }}>{d.under}</div>
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ position: 'absolute', top: 1400, left: 0, right: 0, textAlign: 'center', ...inn(t, PLAN + 2.4, 0.6, 20) }}>
          <div style={{ fontSize: 46, fontWeight: 600 }}>Klar til å handle inn og bygge selv</div>
        </div>
      </div>

      {/* Logo øverst hele veien til avslutningen tar over */}
      <div style={{ position: 'absolute', top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: 1 - ctaInn }}>
        <Logo height={60} />
      </div>

      {/* 5 · Avslutning */}
      <div style={{ position: 'absolute', inset: 0, opacity: ctaInn }}>
        <div style={{ position: 'absolute', left: 90, right: 90, top: 820, height: 520, borderRadius: 36, overflow: 'hidden', boxShadow: '0 30px 90px rgba(0,0,0,0.55)', ...inn(t, CTA + 0.35, 0.8, 40) }}>
          <Foto src="/images/planleggere/carport-foto.webp" p={prog(t, CTA, DURATION - CTA)} fokus={[0.4, 0.55]} />
          <div style={{ position: 'absolute', right: 24, bottom: 20, ...mono, fontSize: 18, color: 'rgba(250,247,242,0.75)' }}>Idébilde</div>
        </div>
        <div style={{ position: 'absolute', top: 250, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, CTA, 0.8, 20) }}>
          <Logo height={120} />
        </div>
        <div style={{ position: 'absolute', top: 470, left: 60, right: 60, textAlign: 'center' }}>
          <div style={{ fontSize: 92, fontWeight: 650, letterSpacing: '-0.04em', ...inn(t, CTA + 0.2, 0.6) }}>
            <Linjer tekst={'Gratis å *designe*.'} />
          </div>
          <div style={{ fontSize: 42, color: C.muted, marginTop: 14, ...inn(t, CTA + 0.4, 0.6) }}>Fra idé til byggeplan – i nettleseren</div>
        </div>
        <div style={{ position: 'absolute', top: 1440, left: 0, right: 0, textAlign: 'center' }}>
          <div style={{ ...mono, fontSize: 28, color: C.muted, ...inn(t, CTA + 0.8, 0.5, 10) }}>Prøv nå på</div>
          <div style={{ marginTop: 22, ...inn(t, CTA + 0.95, 0.6, 16) }}>
            <span style={{ display: 'inline-block', padding: '24px 52px', borderRadius: 999, background: C.ink, color: C.mork, fontFamily: '"Geist Mono", monospace', fontWeight: 500, fontSize: 54, boxShadow: '0 16px 60px rgba(255,220,180,0.22)' }}>
              minio.no/designverktoy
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

const bilder = ['/images/planleggere/terrasse-inspirasjon.webp', '/images/planleggere/carport.webp', '/images/planleggere/carport-foto.webp', ...MODELLER.map((m) => m.bilde)]
window.ready = (async () => {
  await Promise.all(bilder.map((src) => new Promise((r) => { const img = new Image(); img.onload = img.onerror = r; img.src = src })))
  await Promise.all(['Geist', 'Geist Mono'].map((f) => document.fonts.load(`100px "${f}"`).catch(() => null)))
  await document.fonts.load('italic 600 100px "Cormorant Garamond"').catch(() => null)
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
