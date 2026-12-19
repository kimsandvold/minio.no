/**
 * Byggeplan-video for minio.no/ferdige-design – Reels/Shorts (1080 × 1920)
 * eller bred YouTube/Facebook (1920 × 1080, ?format=bred).
 *
 * Krok → tre ferdige planer fra butikken (ekte bilder og priser) → hva som er i
 * planen → gave/slik fungerer det → avslutning med lenke. Manus i ./manus.ts.
 *
 * Tidsstyrt som de andre videoene: render.mjs kaller window.setTime(t).
 * Se den i dev-serveren: /video/byggeplan.html?short=jul (eller gave, selv;
 * legg til &format=bred for liggende).
 */
import { type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import type { FerdigDesign } from '../../src/types/ferdigDesign'
import { MODELLNAVN, kr } from '../../src/components/pages/FerdigeDesign/ferdigDesignTekst'
import { VARIANTER, PLANINNHOLD, KROK, PRODUKT, ANTALL_PRODUKTER, INNHOLD, STEG, CTA, DURATION } from './manus'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'

const params = new URLSearchParams(location.search)
// render.mjs sender ?short=<variant>, og «-bred» på slutten gir liggende format.
const kort = params.get('short') ?? 'jul'
const BRED = params.get('format') === 'bred' || kort.endsWith('-bred')
const m = VARIANTER[kort.replace(/-bred$/, '')] ?? VARIANTER.jul
const W = BRED ? 1920 : 1080
const H = BRED ? 1080 : 1920
const URL_TEKST = 'minio.no/ferdige-design'

document.documentElement.style.setProperty('--w', `${W}px`)
document.documentElement.style.setProperty('--h', `${H}px`)

const C = { ink: '#faf7f2', muted: '#c9bdad', accent: '#e0895f', mork: '#1c1a18', bunn: '#110f0d', lerret: '#efece6', gronn: '#7fb069' }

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

// --- Produktene fra butikken -------------------------------------------------
// Rett mot Firestores REST-API: SDK-et holder en forbindelse åpen, og da blir
// siden aldri «ferdig lastet» for rendreren. Publiserte design er åpne for alle.
type Verdi = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean }
async function hentButikken(): Promise<FerdigDesign[]> {
  const prosjekt = import.meta.env.VITE_FIREBASE_PROJECT_ID
  const svar = await fetch(`https://firestore.googleapis.com/v1/projects/${prosjekt}/databases/(default)/documents:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'ferdigeDesign' }],
        where: { fieldFilter: { field: { fieldPath: 'publisert' }, op: 'EQUAL', value: { booleanValue: true } } },
      },
    }),
  })
  const rader = (await svar.json()) as { document?: { name: string; fields: Record<string, Verdi> } }[]
  const v = (x?: Verdi) => x?.stringValue ?? (x?.integerValue !== undefined ? Number(x.integerValue) : x?.doubleValue ?? x?.booleanValue)
  return rader
    .filter((r) => r.document)
    .map(({ document: d }) => {
      const f = d!.fields
      return {
        id: d!.name.split('/').pop()!,
        templateId: v(f.templateId),
        navn: v(f.navn),
        pris: v(f.pris),
        bilde: v(f.bilde),
        maalTekst: v(f.maalTekst),
        rekkefolge: v(f.rekkefolge),
        publisert: true,
      } as unknown as FerdigDesign
    })
}

let produkter: FerdigDesign[] = []
const produkt = (i: number) => produkter[i % Math.max(1, produkter.length)]
/** Laveste pris i hele butikken (ikke bare de tre som vises). */
let laveste = 0
const fraPris = () => laveste

/** Produktbildet på lys studioflate – samme uttrykk som kortene i butikken. */
function Studio({ f, style, zoom = 1 }: { f?: FerdigDesign; style?: CSSProperties; zoom?: number }) {
  return (
    <div style={{ position: 'absolute', borderRadius: 40, overflow: 'hidden', background: 'radial-gradient(80% 75% at 50% 42%, #ffffff 0%, #e6e8eb 100%)', boxShadow: '0 40px 120px rgba(0,0,0,0.55)', ...style }}>
      {f?.bilde && (
        <img src={f.bilde} alt="" style={{ position: 'absolute', inset: '6%', width: '88%', height: '88%', objectFit: 'contain', transform: `scale(${zoom})` }} />
      )}
    </div>
  )
}

/** Tekstblokk: venstrestilt i bredt format, sentrert i høyt. */
function Overskrift({ t, s, eyebrow, tittel, top, storrelse }: { t: number; s: number; eyebrow: string; tittel: string; top: number; storrelse?: number }) {
  const fs = storrelse ?? (BRED ? 96 : 96)
  return (
    <div style={{ position: 'absolute', top, left: BRED ? 130 : 60, right: BRED ? W - 900 : 60, textAlign: BRED ? 'left' : 'center' }}>
      <div style={{ ...mono, fontSize: BRED ? 24 : 28, color: C.accent, ...inn(t, s, 0.5, 12) }}>{eyebrow}</div>
      <div style={{ fontSize: fs, fontWeight: 650, lineHeight: 1.02, letterSpacing: '-0.04em', marginTop: 22, textShadow: '0 4px 30px rgba(0,0,0,0.55)', ...inn(t, s + 0.12, 0.7, 34) }}>
        <Linjer tekst={tittel} />
      </div>
    </div>
  )
}

function Lag({ opacity, children }: { opacity: number; children: ReactNode }) {
  if (opacity <= 0.001) return null
  return <div style={{ position: 'absolute', inset: 0, opacity }}>{children}</div>
}

// Bildeflaten: høyre halvdel i bredt format, midten i høyt.
const FLATE = BRED ? { left: 980, top: 150, width: 800, height: 780 } : { left: 90, top: 700, width: 900, height: 760 }

function Scene({ t }: { t: number }) {
  const krok = 1 - easeInOut(prog(t, KROK - 0.45, 0.5))
  const ctaInn = easeInOut(prog(t, CTA - 0.5, 0.6))

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bunn }}>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(120% 70% at ${BRED ? '70% 50%' : '50% 42%'}, #2a2420 0%, ${C.bunn} 72%)` }} />

      {/* 1 · Krok */}
      <Lag opacity={krok}>
        <Studio
          f={produkter[ANTALL_PRODUKTER] ?? produkt(0)}
          zoom={1 + 0.06 * prog(t, 0, KROK)}
          style={{ ...FLATE, ...inn(t, 0.25, 0.9, 60) }}
        />
        <Overskrift t={t} s={0.1} eyebrow={m.eyebrow} tittel={m.krok} top={BRED ? 250 : 250} storrelse={BRED ? 92 : 92} />
        <div style={{ position: 'absolute', top: BRED ? 680 : 1530, left: BRED ? 130 : 60, right: BRED ? W - 900 : 60, textAlign: BRED ? 'left' : 'center', fontSize: BRED ? 40 : 46, fontWeight: 600, color: C.muted, ...inn(t, 0.9, 0.6, 20) }}>
          {m.krokUnder}
        </div>
      </Lag>

      {/* 2 · Tre ferdige planer */}
      {Array.from({ length: ANTALL_PRODUKTER }, (_, i) => {
        const s = KROK + i * PRODUKT
        const f = produkt(i)
        const o = vindu(t, s, s + PRODUKT, 0.35)
        if (!f || o <= 0.001) return null
        const glid = (1 - easeOut(prog(t, s - 0.35, 0.7))) * 140 - easeInOut(prog(t, s + PRODUKT - 0.35, 0.35)) * 140
        return (
          <Lag key={i} opacity={o}>
            <div style={{ position: 'absolute', top: BRED ? 230 : 250, left: BRED ? 130 : 60, right: BRED ? W - 900 : 60, textAlign: BRED ? 'left' : 'center' }}>
              <div style={{ ...mono, fontSize: BRED ? 24 : 28, color: C.accent }}>Ferdig byggeplan · {MODELLNAVN[f.templateId] ?? f.templateId}</div>
              <div style={{ fontSize: BRED ? 74 : 76, fontWeight: 650, lineHeight: 1.04, letterSpacing: '-0.035em', marginTop: 20, ...inn(t, s, 0.5, 20) }}>
                {f.navn.replace(/ – /, '\n– ').split('\n').map((l, j) => <div key={j}>{l}</div>)}
              </div>
            </div>
            <Studio f={f} zoom={1 + 0.05 * prog(t, s, PRODUKT)} style={{ ...FLATE, transform: `translateX(${glid}px)` }} />
            <div style={{ position: 'absolute', top: BRED ? 640 : 1520, left: BRED ? 130 : 0, right: BRED ? W - 900 : 0, textAlign: BRED ? 'left' : 'center', ...inn(t, s + 0.3, 0.5, 20) }}>
              <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 18, padding: '22px 40px', borderRadius: 999, background: C.ink, color: C.mork, boxShadow: '0 16px 60px rgba(255,220,180,0.18)' }}>
                <span style={{ fontSize: 30, color: '#6d665c' }}>Byggeplan (PDF)</span>
                <span style={{ fontSize: 50, fontWeight: 700, letterSpacing: '-0.02em' }}>{kr(f.pris)}</span>
              </span>
              {f.maalTekst && <div style={{ marginTop: 22, fontFamily: '"Geist Mono", monospace', fontSize: 28, color: C.muted }}>{f.maalTekst}</div>}
            </div>
          </Lag>
        )
      })}

      {/* 3 · Hva som er i planen */}
      <Lag opacity={vindu(t, INNHOLD, STEG)}>
        <Overskrift t={t} s={INNHOLD} eyebrow="Dette er med" tittel={'Alt som trengs\nfor å *bygge*.'} top={BRED ? 300 : 250} />
        <div style={{ position: 'absolute', top: BRED ? 150 : 690, left: BRED ? 980 : 130, width: BRED ? 800 : 820, height: 700 }}>
          {PLANINNHOLD.map((d, i) => {
            const p = easeOut(prog(t, INNHOLD + 0.45 + i * 0.35, 0.6))
            return (
              <div
                key={d.tittel}
                style={{
                  position: 'absolute', left: 0, right: 0, top: i * (BRED ? 195 : 160), height: BRED ? 165 : 140, borderRadius: 24, background: C.ink, color: C.mork,
                  display: 'flex', alignItems: 'center', gap: 30, padding: '0 40px', boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
                  opacity: p, transform: `translateX(${(1 - p) * (i % 2 ? 120 : -120)}px) rotate(${(1 - p) * (i % 2 ? 3 : -3)}deg)`,
                }}
              >
                <div style={{ width: 72, height: 72, flexShrink: 0, borderRadius: 18, background: '#f1e4d8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: '"Geist Mono", monospace', fontSize: 22, color: C.accent, fontWeight: 600 }}>PDF</div>
                <div>
                  <div style={{ fontSize: 44, fontWeight: 650, letterSpacing: '-0.02em' }}>{d.tittel}</div>
                  <div style={{ fontSize: 30, color: '#6d665c', marginTop: 4 }}>{d.under}</div>
                </div>
              </div>
            )
          })}
        </div>
      </Lag>

      {/* 4 · Gave / slik fungerer det */}
      <Lag opacity={vindu(t, STEG, CTA)}>
        <Overskrift t={t} s={STEG} eyebrow={m.steg.eyebrow} tittel={m.steg.tittel} top={BRED ? 300 : 250} />
        <div style={{ position: 'absolute', top: BRED ? 210 : 720, left: BRED ? 980 : 110, width: BRED ? 800 : 860 }}>
          {m.steg.punkter.map((p, i) => {
            const a = easeOut(prog(t, STEG + 0.5 + i * 0.45, 0.55))
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 30, marginBottom: 30, padding: '34px 40px', borderRadius: 28, background: 'rgba(250,247,242,0.08)', border: '1.5px solid rgba(250,247,242,0.16)', opacity: a, transform: `translateX(${(1 - a) * -80}px)` }}>
                <span style={{ width: 76, height: 76, borderRadius: 38, flexShrink: 0, background: C.accent, color: C.mork, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, fontWeight: 700 }}>{i + 1}</span>
                <span style={{ fontSize: 52, fontWeight: 600, letterSpacing: '-0.02em' }}>{p}</span>
              </div>
            )
          })}
        </div>
        <div style={{ position: 'absolute', top: BRED ? 760 : 1420, left: BRED ? 130 : 60, right: BRED ? W - 900 : 60, textAlign: BRED ? 'left' : 'center', ...inn(t, STEG + 2.0, 0.6, 20) }}>
          <span style={{ display: 'inline-block', padding: '20px 36px', borderRadius: 999, background: 'rgba(127,176,105,0.18)', color: '#b9dca8', fontSize: BRED ? 28 : 40, fontWeight: 600, whiteSpace: 'nowrap' }}>✓ {m.steg.under}</span>
        </div>
      </Lag>

      {/* Logo */}
      <div style={{ position: 'absolute', top: BRED ? 70 : 96, left: BRED ? 130 : 0, right: BRED ? undefined : 0, display: 'flex', justifyContent: BRED ? 'flex-start' : 'center', opacity: 1 - ctaInn }}>
        <Logo height={BRED ? 48 : 60} />
      </div>

      {/* 5 · Avslutning */}
      <Lag opacity={ctaInn}>
        {BRED ? (
          <>
            <div style={{ position: 'absolute', top: 120, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, CTA, 0.8, 20) }}>
              <Logo height={90} />
            </div>
            <div style={{ position: 'absolute', top: 260, left: 0, right: 0, textAlign: 'center', fontSize: 84, fontWeight: 650, lineHeight: 1.04, letterSpacing: '-0.04em', ...inn(t, CTA + 0.2, 0.6) }}>
              <Linjer tekst={m.avslutning.tittel.replace('\n', ' ')} />
            </div>
          </>
        ) : (
          <>
            <div style={{ position: 'absolute', top: 230, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, CTA, 0.8, 20) }}>
              <Logo height={110} />
            </div>
            <div style={{ position: 'absolute', top: 430, left: 60, right: 60, textAlign: 'center', fontSize: 92, fontWeight: 650, lineHeight: 1.02, letterSpacing: '-0.04em', ...inn(t, CTA + 0.2, 0.6) }}>
              <Linjer tekst={m.avslutning.tittel} />
            </div>
          </>
        )}

        {/* Tre planer på rad */}
        {[0, 1, 2].map((i) => {
          const bw = BRED ? 360 : 300
          const gap = BRED ? 40 : 30
          const total = bw * 3 + gap * 2
          const a = easeOut(prog(t, CTA + 0.4 + i * 0.12, 0.7))
          return (
            <Studio
              key={i}
              f={produkt(i)}
              style={{ left: (W - total) / 2 + i * (bw + gap), top: BRED ? 430 : 790, width: bw, height: bw * 0.9, borderRadius: 28, opacity: a, transform: `translateY(${(1 - a) * 50}px)` }}
            />
          )
        })}

        <div style={{ position: 'absolute', top: BRED ? 790 : 1110, left: 0, right: 0, textAlign: 'center', ...inn(t, CTA + 0.7, 0.6, 16) }}>
          <div style={{ fontSize: BRED ? 40 : 46, fontWeight: 600 }}>{m.avslutning.under}{fraPris() ? ` – fra ${kr(fraPris())}` : ''}</div>
        </div>
        <div style={{ position: 'absolute', top: BRED ? 880 : 1300, left: 0, right: 0, textAlign: 'center' }}>
          {!BRED && <div style={{ ...mono, fontSize: 28, color: C.muted, ...inn(t, CTA + 0.85, 0.5, 10) }}>Se alle planene på</div>}
          <div style={{ marginTop: BRED ? 0 : 24, ...inn(t, CTA + 0.95, 0.6, 16) }}>
            <span style={{ display: 'inline-block', padding: '24px 48px', borderRadius: 999, background: C.ink, color: C.mork, fontFamily: '"Geist Mono", monospace', fontWeight: 500, fontSize: 46, boxShadow: '0 16px 60px rgba(255,220,180,0.22)' }}>
              {URL_TEKST}
            </span>
          </div>
          {!BRED && <div style={{ marginTop: 34, fontSize: 34, color: C.muted, ...inn(t, CTA + 1.3, 0.5, 10) }}>Last ned med én gang · Kort, Apple Pay, Google Pay</div>}
        </div>
      </Lag>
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
  produkter = (await hentButikken())
    .filter((f) => f.bilde)
    .sort((a, b) => (a.rekkefolge ?? 100) - (b.rekkefolge ?? 100))
  laveste = produkter.length ? Math.min(...produkter.map((f) => f.pris)) : 0
  // Modellene manuset ber om, i rekkefølge – så ulike modeller, så resten.
  const valgt: FerdigDesign[] = []
  for (const id of m.modeller) {
    const f = produkter.find((p) => p.templateId === id && !valgt.includes(p))
    if (f) valgt.push(f)
  }
  for (const f of produkter) if (!valgt.some((v) => v.templateId === f.templateId)) valgt.push(f)
  for (const f of produkter) if (!valgt.includes(f)) valgt.push(f)
  produkter = valgt.slice(0, 4)
  await Promise.all(produkter.map((f) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = f.bilde! })))
  await Promise.all(['Geist', 'Geist Mono'].map((f) => document.fonts.load(`100px "${f}"`).catch(() => null)))
  await document.fonts.load('italic 600 100px "Cormorant Garamond"').catch(() => null)
  await document.fonts.ready
  vis(0)
  return true
})()
if (!params.has('render')) {
  window.ready.then(() => {
    const t0 = performance.now()
    const loop = () => { vis(((performance.now() - t0) / 1000) % (DURATION + 1)); requestAnimationFrame(loop) }
    loop()
  })
}
