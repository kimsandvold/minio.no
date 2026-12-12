/**
 * Minneskilt-video (YouTube Shorts / reels, 1080 × 1920), tegnet med den samme
 * forhåndsvisningen som konfiguratoren på /minneskilt-kjaeledyr bruker – skiltene
 * er de ekte strektegningene og skriftene, laseren brenner motivet fram.
 *
 * EVIGGRØNN: ingen priser, datoer for kampanjer eller frister i bildet. Priser
 * hører hjemme i beskrivelsen, som kan endres etterpå.
 *
 * Tidsstyrt som gravering/main.tsx: render.mjs kaller window.setTime(t) per bilde.
 * Åpne /video/minne.html i dev-serveren for å se den spilles av.
 * Lyd: node lyddesign.mjs … --tidslinje minne (tidene under må stemme med den).
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import GraveringPreview from '../../src/components/pages/Gravering/GraveringPreview'
import { loadDesignerFont } from '../../src/data/designerFonts'
import type { Valg } from '../../src/data/gravering'
import { minneTegning } from '../../src/data/minneTegninger'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'

const params = new URLSearchParams(location.search)

const W = 1080
const H = 1920
/** Varmt og dempet – farger fra src/styles/theme.ts. */
const C = {
  ink: '#faf7f2',
  muted: '#b3a797',
  accent: '#e0895f',
  mork: '#1c1a18',
}

// --- Skiltene -------------------------------------------------------------------
const skilt = (
  symbol: string,
  navn: string,
  ar: string,
  hilsen: string,
  flate: 'eik' | 'bok' = 'eik',
  variant: '15x10' | '20x15' = '20x15',
  font = 'Great Vibes',
): Valg => ({
  produkt: 'minneskilt',
  flate,
  variant,
  kant: null,
  oppsett: 'minne',
  linjer: [navn, ar, hilsen],
  font,
  symbol,
})

/**
 * Én video per dyr til reels-serien (annenhver søndag fra januar 2027), pluss
 * hovedvideoen `alle`. Velg med ?short=<nøkkel>; lag-minne.mjs rendrer.
 * Alltid tre skilt i «flere» – lydtidslinjen regner med det.
 */
interface MinneManus {
  eyebrow: string
  tittel: string
  hoved: Valg
  flereEyebrow: string
  flereTittel: string
  flere: [Valg, Valg, Valg]
  liten: Valg
  stor: Valg
  strUnder: string
  ctaOver: string
  ctaUthevet: string
  ctaLabel: string
  url: string
}

const LITEN = skilt('hund-sover', 'Bamse', '2011 – 2025', '', 'bok', '15x10')
const STOR = skilt('katt-sitter', 'Isabella', '2009 – 2025', 'Alltid i hjertet', 'eik', '20x15')
const FELLES = {
  liten: LITEN,
  stor: STOR,
  strUnder: 'Du ser skiltet før du bestiller',
  ctaOver: 'Til minne om',
  ctaUthevet: 'en god venn',
  ctaLabel: 'Lag skiltet på',
}

export const MANUS: Record<string, MinneManus> = {
  alle: {
    ...FELLES,
    eyebrow: 'Minneskilt · kjæledyr',
    tittel: 'Et minne som\n*blir stående*.',
    hoved: skilt('katt-sover', 'Pusur', '2010 – 2025', 'Alltid i hjertet'),
    flereEyebrow: '35 tegninger',
    flereTittel: 'Katt, hund, kanin –\neller *din egen*.',
    flere: [
      skilt('hund-sitter', 'Bamse', '2011 – 2025', 'Verdens beste venn', 'bok'),
      skilt('kanin-sitter', 'Nusse', '2017 – 2025', '', 'eik', '20x15', 'Dancing Script'),
      skilt('hest-hode', 'Stjerna', '2001 – 2025', 'Takk for alle turene', 'bok'),
    ],
    url: 'minio.no/minneskilt-kjaeledyr',
  },
  katt: {
    ...FELLES,
    eyebrow: 'Minneskilt · katt',
    tittel: 'Til minne om\n*katten* din.',
    hoved: skilt('katt-portrett', 'Mons', '2009 – 2025', 'Alltid i hjertet'),
    flereEyebrow: 'Ti kattetegninger',
    flereTittel: 'Velg den som ligner –\neller *din egen*.',
    flere: [
      skilt('katt-sover', 'Pusur', '2010 – 2025', '', 'bok'),
      skilt('katt-langhar', 'Frøya', '2012 – 2025', 'Skogens dronning', 'eik', '20x15', 'Dancing Script'),
      skilt('katt-vindu', 'Tiger', '2008 – 2025', 'Takk for alle årene', 'bok'),
    ],
    ctaUthevet: 'en god katt',
    url: 'minio.no/minneskilt-kjaeledyr/katt',
  },
  hund: {
    ...FELLES,
    eyebrow: 'Minneskilt · hund',
    tittel: 'Til minne om\n*hunden* din.',
    hoved: skilt('hund-sover', 'Bamse', '2011 – 2025', 'Verdens beste venn'),
    flereEyebrow: 'Ti hundetegninger',
    flereTittel: 'Velg den som ligner –\neller *din egen*.',
    flere: [
      skilt('hund-retriever', 'Luna', '2013 – 2025', '', 'bok'),
      skilt('hund-dachs', 'Pølsa', '2014 – 2025', 'Liten hund, stort hjerte', 'eik', '20x15', 'Dancing Script'),
      skilt('hund-valp', 'Kira', '2016 – 2025', 'Alltid i hjertet', 'bok'),
    ],
    ctaUthevet: 'en trofast venn',
    url: 'minio.no/minneskilt-kjaeledyr/hund',
  },
  kanin: {
    ...FELLES,
    eyebrow: 'Minneskilt · kanin og marsvin',
    tittel: 'Små dyr,\n*store* minner.',
    hoved: skilt('kanin-ligger', 'Nusse', '2017 – 2025', 'Alltid i hjertet'),
    flereEyebrow: 'Kanin, marsvin, hamster',
    flereTittel: 'Tegninger til\n*de små* også.',
    flere: [
      skilt('kanin-sitter', 'Snøball', '2018 – 2025', '', 'bok', '20x15', 'Dancing Script'),
      skilt('marsvin-ligger', 'Bolla', '2020 – 2025', 'Takk for alle pipelydene'),
      skilt('hamster', 'Pelle', '2023 – 2025', '', 'bok'),
    ],
    ctaUthevet: 'en liten venn',
    url: 'minio.no/minneskilt-kjaeledyr/kanin',
  },
  fugl: {
    ...FELLES,
    eyebrow: 'Minneskilt · fugl',
    tittel: 'Til minne om\n*fuglen* din.',
    hoved: skilt('undulat', 'Pip', '2016 – 2025', 'Takk for sangen'),
    flereEyebrow: 'Undulat, kanari, papegøye',
    flereTittel: 'En tegning til\n*hver* fugl.',
    flere: [
      skilt('kanari', 'Solo', '2018 – 2025', '', 'bok'),
      skilt('papegoye', 'Kaptein', '1998 – 2025', 'Alltid i hjertet', 'eik', '20x15', 'Dancing Script'),
      skilt('undulat', 'Blå', '2019 – 2025', '', 'bok'),
    ],
    ctaUthevet: 'en liten sanger',
    url: 'minio.no/minneskilt-kjaeledyr/fugl',
  },
  hest: {
    ...FELLES,
    eyebrow: 'Minneskilt · hest',
    tittel: 'Til minne om\n*hesten* din.',
    hoved: skilt('hest-hode', 'Stjerna', '2001 – 2025', 'Takk for alle turene'),
    flereEyebrow: 'Hest, hund og katt',
    flereTittel: 'Hele stallen –\neller *din egen*.',
    flere: [
      skilt('hest-to', 'Blakken', '1999 – 2025', '', 'bok'),
      skilt('hest-hode', 'Dolly', '2004 – 2025', 'Alltid i hjertet', 'eik', '20x15', 'Dancing Script'),
      skilt('hund-sitter', 'Tass', '2012 – 2025', '', 'bok'),
    ],
    ctaUthevet: 'en trofast venn',
    url: 'minio.no/minneskilt-kjaeledyr/hest',
  },
  gave: {
    ...FELLES,
    eyebrow: 'Minneskilt · gave',
    tittel: 'Til noen som har\n*mistet* et dyr.',
    hoved: skilt('katt-hjerte', 'Lilly', '2011 – 2025', 'Alltid i hjertet'),
    flereEyebrow: '35 tegninger',
    flereTittel: 'Katt, hund, kanin –\neller *deres egen*.',
    flere: [
      skilt('hund-ball', 'Max', '2012 – 2025', '', 'bok'),
      skilt('kanin-sitter', 'Nusse', '2017 – 2025', '', 'eik', '20x15', 'Dancing Script'),
      skilt('katt-sitter', 'Isabella', '2009 – 2025', 'Alltid i hjertet', 'bok'),
    ],
    strUnder: 'Sendes rett til mottakeren, uten pris i pakken',
    ctaOver: 'En gave som',
    ctaUthevet: 'betyr noe',
    ctaLabel: 'Gi skiltet på',
    url: 'minio.no/minneskilt-kjaeledyr/gave',
  },
}

const manus = MANUS[params.get('short') ?? 'alle'] ?? MANUS.alle
const HOVED = manus.hoved
const FLERE = manus.flere

// --- Tidslinje (sekunder) – speiles i lyddesign.mjs --tidslinje minne ---------------
export const LASER_START = 0.8
export const LASER_TID = 4.6
const FLERE_START = 7.8
const KORT = 2.3
const STR = FLERE_START + KORT * FLERE.length // 14.7
const CTA = STR + 4.6 // 19.3
const DURATION = CTA + 6 // 25.3

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const prog = (t: number, start: number, dur: number) => clamp((t - start) / dur)
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

function inn(t: number, start: number, dur = 0.7, dy = 30): CSSProperties {
  const p = easeOut(prog(t, start, dur))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}
/** Synlig fra `fra` til `til`, med myk inn- og uttoning. */
const vindu = (t: number, fra: number, til: number, dur = 0.5) =>
  easeOut(prog(t, fra, dur)) * (1 - easeInOut(prog(t, til - dur, dur)))

// --- Måling av motivet (så laseren bare sveiper over graveringen) -------------------
interface Maal {
  aspekt: number
  motiv: { x0: number; x1: number; y0: number; y1: number }
}

function maal(svg: SVGSVGElement): Maal | null {
  const vb = svg.viewBox.baseVal
  const g = svg.querySelector<SVGGElement>('g[opacity="0.85"]')
  if (!vb || !vb.width || !g) return null
  const b = g.getBBox()
  return {
    aspekt: vb.width / vb.height,
    motiv: {
      x0: clamp((b.x - vb.x) / vb.width),
      x1: clamp((b.x + b.width - vb.x) / vb.width),
      y0: clamp((b.y - vb.y) / vb.height),
      y1: clamp((b.y + b.height - vb.y) / vb.height),
    },
  }
}

function passInn(aspekt: number, bw: number, bh: number) {
  const w = aspekt > bw / bh ? bw : bh * aspekt
  return { w, h: w / aspekt }
}

const tomt = (v: Valg): Valg => ({ ...v, linjer: ['', '', ''], symbol: null })

function Skilt({
  valg,
  bw,
  bh,
  laser,
  t,
  maalt,
  onMaal,
}: {
  valg: Valg
  bw: number
  bh: number
  /** 0 = ikke startet, 1 = ferdig. Utelatt = ferdig skilt. */
  laser?: number
  t: number
  maalt: Maal | null
  onMaal: (m: Maal) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const svg = ref.current?.querySelector('svg')
    if (!svg) return
    const m = maal(svg)
    if (m && JSON.stringify(m) !== JSON.stringify(maalt)) onMaal(m)
  })

  const { w, h } = passInn(maalt?.aspekt ?? 1.3, bw, bh)
  const p = laser ?? 1
  const m = maalt?.motiv ?? { x0: 0, x1: 1, y0: 0, y1: 1 }
  const y0 = m.y0 - 0.02
  const y1 = m.y1 + 0.02
  const y = (y0 + (y1 - y0) * p) * h
  const aktiv = laser !== undefined && p > 0 && p < 1
  const fase = (t * 1.5) % 2
  const pendel = fase < 1 ? fase : 2 - fase
  const lx = (m.x0 + (m.x1 - m.x0) * easeInOut(pendel)) * w
  const fyll: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }

  return (
    <div className="prod" style={{ position: 'relative', width: w, height: h }}>
      {laser !== undefined && <GraveringPreview valg={tomt(valg)} dekorativ fot className="fyll" />}
      <div
        ref={ref}
        style={{
          ...(laser !== undefined ? fyll : { width: '100%', height: '100%' }),
          clipPath: laser === undefined || p >= 1 ? undefined : `inset(0 0 ${h - y}px 0)`,
        }}
      >
        <GraveringPreview valg={valg} dekorativ fot utenSkygge={laser !== undefined} />
      </div>
      {aktiv && (
        <>
          <div
            style={{
              position: 'absolute',
              left: m.x0 * w - 10,
              width: (m.x1 - m.x0) * w + 20,
              top: y - 24,
              height: 24,
              background: 'linear-gradient(to bottom, rgba(255,120,40,0), rgba(255,120,40,0.25))',
              mixBlendMode: 'multiply',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: m.x0 * w - 20,
              width: (m.x1 - m.x0) * w + 40,
              top: y - 1.5,
              height: 3,
              background:
                'linear-gradient(to right, rgba(255,140,60,0), rgba(255,140,60,0.7) 20%, rgba(255,140,60,0.7) 80%, rgba(255,140,60,0))',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: lx - 30,
              top: y - 30,
              width: 60,
              height: 60,
              borderRadius: '50%',
              background:
                'radial-gradient(circle, #fff 0%, #fff 12%, rgba(255,190,110,0.95) 22%, rgba(255,110,30,0.45) 45%, rgba(255,110,30,0) 70%)',
            }}
          />
        </>
      )}
    </div>
  )
}

// --- Bakgrunn: rolig kveldslys, ingen snø (videoen skal kunne gå hele året) ----------
const tilf = (i: number, n: number) => {
  const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const LYS = Array.from({ length: 12 }, (_, i) => ({
  x: tilf(i, 11) * W,
  y: tilf(i, 12) * H,
  s: 90 + tilf(i, 13) * 170,
  farge: ['255,190,120', '255,214,160', '224,137,95'][i % 3],
  o: 0.05 + tilf(i, 14) * 0.09,
  v: 3 + tilf(i, 15) * 7,
  f: tilf(i, 16) * 6,
}))

// Små støvkorn i lyset – stille, langsomme
const STOV = Array.from({ length: 36 }, (_, i) => ({
  x: tilf(i, 21) * W,
  y: tilf(i, 22) * H,
  s: 2 + tilf(i, 23) * 3,
  v: 6 + tilf(i, 24) * 12,
  f: tilf(i, 25) * 6,
  o: 0.15 + tilf(i, 26) * 0.3,
}))

function Bakgrunn({ t }: { t: number }) {
  return (
    <>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse 95% 60% at 50% 48%, #3a2e25 0%, #211b16 48%, #12100e 100%)',
        }}
      />
      {LYS.map((l, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: l.x - l.s / 2 + Math.sin(t * 0.2 + l.f) * 16,
            top: ((l.y - t * l.v + H * 2) % (H + 300)) - 150,
            width: l.s,
            height: l.s,
            borderRadius: '50%',
            background: `radial-gradient(circle, rgba(${l.farge},${l.o}) 0%, rgba(${l.farge},${l.o * 0.6}) 45%, rgba(${l.farge},0) 70%)`,
            opacity: 0.8 + 0.2 * Math.sin(t * 0.9 + l.f),
          }}
        />
      ))}
      {/* Lyset fra et vindu over hylla */}
      <div
        style={{
          position: 'absolute',
          left: W / 2 - 700,
          top: 380,
          width: 1400,
          height: 1150,
          background:
            'radial-gradient(ellipse 50% 50% at 50% 50%, rgba(255,214,160,0.2) 0%, rgba(255,190,130,0.07) 45%, rgba(255,190,130,0) 70%)',
        }}
      />
      {STOV.map((s, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: s.x + Math.sin(t * 0.5 + s.f) * 18,
            top: ((s.y - t * s.v + H * 2) % (H + 40)) - 20,
            width: s.s,
            height: s.s,
            borderRadius: '50%',
            background: '#ffe9cc',
            opacity: s.o * (0.6 + 0.4 * Math.sin(t * 1.1 + s.f)),
          }}
        />
      ))}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse 80% 70% at 50% 50%, transparent 55%, rgba(0,0,0,0.5) 100%)',
        }}
      />
    </>
  )
}

/** Hylla skiltet står på: en myk skygge og en svak lyskant. */
function Hylle({ bredde }: { bredde: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom: -50,
        width: bredde,
        height: 110,
        transform: 'translateX(-50%)',
        background: 'radial-gradient(ellipse 50% 45% at 50% 40%, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 70%)',
      }}
    />
  )
}

// --- Tekst -------------------------------------------------------------------------
const mono: CSSProperties = { fontFamily: '"Geist Mono", monospace', textTransform: 'uppercase', letterSpacing: '0.22em' }

function Linjer({ tekst }: { tekst: string }) {
  return (
    <>
      {tekst.split('\n').map((l, i) => (
        <div key={i}>
          {l.split(/(\*[^*]+\*)/).map((del, j) =>
            del.startsWith('*') ? (
              <span
                key={j}
                style={{ color: C.accent, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, fontSize: '1.12em' }}
              >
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

function Overskrift({ t, start, eyebrow, tittel, synlig }: { t: number; start: number; eyebrow: string; tittel: string; synlig: number }) {
  return (
    <div style={{ position: 'absolute', top: 220, left: 40, right: 40, textAlign: 'center', opacity: synlig }}>
      <div style={{ ...mono, fontSize: 28, color: C.accent, ...inn(t, start, 0.5, 14) }}>{eyebrow}</div>
      <div style={{ fontSize: 96, fontWeight: 650, lineHeight: 1.04, letterSpacing: '-0.035em', marginTop: 22, ...inn(t, start - 0.1, 0.8) }}>
        <Linjer tekst={tittel} />
      </div>
    </div>
  )
}

function Undertekst({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ fontSize: 40, color: C.muted, lineHeight: 1.35, ...style }}>{children}</div>
}

const LOGO = logoSvg.replace(/#C4C4C4/gi, C.ink).replace(/width="545" height="148"/, 'width="100%" height="100%"')
function Logo({ height, style }: { height: number; style?: CSSProperties }) {
  return <div style={{ height, width: (height * 545) / 148, ...style }} dangerouslySetInnerHTML={{ __html: LOGO }} />
}

// --- Scenen -----------------------------------------------------------------------------
function Scene({ t }: { t: number }) {
  const [maalt, settMaalt] = useState<Record<string, Maal>>({})
  const lagre = (k: string) => (m: Maal) => settMaalt((f) => ({ ...f, [k]: m }))

  // 1 · Laseren brenner fram det første skiltet
  const s1 = vindu(t, -1, FLERE_START + 0.2)
  const laser = prog(t, LASER_START, LASER_TID)
  const kamera1 = 1 + 0.05 * easeInOut(prog(t, 0.4, FLERE_START - 0.4))

  // 2 · Flere tegninger
  const s2 = vindu(t, FLERE_START - 0.3, STR + 0.2)

  // 3 · To størrelser, står i en fot
  const s3 = vindu(t, STR - 0.3, CTA + 0.2)

  const logoTopp = 1 - easeInOut(prog(t, CTA - 0.4, 0.4))

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink }}>
      <Bakgrunn t={t} />

      <div style={{ position: 'absolute', top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: logoTopp }}>
        <Logo height={56} />
      </div>

      {/* 1 */}
      <div style={{ position: 'absolute', inset: 0, opacity: s1 }}>
        <Overskrift t={t} start={-0.4} eyebrow={manus.eyebrow} tittel={manus.tittel} synlig={1} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 560,
            height: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${kamera1})`,
          }}
        >
          <div style={{ position: 'relative' }}>
            <Hylle bredde={980} />
            <Skilt valg={HOVED} bw={960} bh={780} laser={laser} t={t} maalt={maalt.hoved ?? null} onMaal={lagre('hoved')} />
          </div>
        </div>
        <div style={{ position: 'absolute', top: 1410, left: 60, right: 60, textAlign: 'center' }}>
          <div style={{ fontSize: 60, fontWeight: 600, letterSpacing: '-0.025em', ...inn(t, LASER_START + LASER_TID + 0.1, 0.7) }}>
            Tegning, navn og år
          </div>
          <Undertekst style={{ marginTop: 10, ...inn(t, LASER_START + LASER_TID + 0.35, 0.7) }}>gravert i massivt tre</Undertekst>
        </div>
      </div>

      {/* 2 */}
      <div style={{ position: 'absolute', inset: 0, opacity: s2 }}>
        <Overskrift t={t} start={FLERE_START} eyebrow={manus.flereEyebrow} tittel={manus.flereTittel} synlig={1} />
        {FLERE.map((v, i) => {
          const s = FLERE_START + i * KORT
          const tl = t - s
          const inne = easeOut(prog(tl, -0.1, 0.6))
          const ute = i === FLERE.length - 1 ? 0 : easeInOut(prog(tl, KORT - 0.35, 0.45))
          const synlig = tl > -0.2 && (i === FLERE.length - 1 || tl < KORT + 0.2)
          return (
            <div key={i} style={{ position: 'absolute', inset: 0, opacity: synlig ? inne * (1 - ute) : 0 }}>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 600,
                  height: 760,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: `translateX(${(1 - inne) * 120 - ute * 120}px) scale(${0.96 + 0.04 * inne})`,
                }}
              >
                <div style={{ position: 'relative' }}>
                  <Hylle bredde={900} />
                  <Skilt valg={v} bw={900} bh={720} t={t} maalt={maalt[`f${i}`] ?? null} onMaal={lagre(`f${i}`)} />
                </div>
              </div>
              <div style={{ position: 'absolute', top: 1420, left: 0, right: 0, textAlign: 'center' }}>
                <div style={{ ...mono, fontSize: 24, color: C.muted }}>
                  {String(i + 1).padStart(2, '0')} / {String(FLERE.length).padStart(2, '0')}
                </div>
                <Undertekst style={{ marginTop: 10 }}>{minneTegning(v.symbol!)?.navn}</Undertekst>
              </div>
            </div>
          )
        })}
      </div>

      {/* 3 */}
      <div style={{ position: 'absolute', inset: 0, opacity: s3 }}>
        <Overskrift t={t} start={STR} eyebrow="Eik eller bøk" tittel={'Står i en fot\npå *hylla*.'} synlig={1} />
        {/* Skalert etter virkelig bredde: 150 mm og 200 mm */}
        <div style={{ position: 'absolute', top: 640, left: 20, right: 20, height: 700, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 44 }}>
          {[
            { v: manus.liten, bw: 420, navn: '15 × 10 cm', k: 's0', d: 0.3 },
            { v: manus.stor, bw: 560, navn: '20 × 15 cm', k: 's1', d: 0.5 },
          ].map(({ v, bw, navn, k, d }) => (
            <div key={k} style={{ textAlign: 'center', ...inn(t, STR + d, 0.8, 40) }}>
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <Hylle bredde={bw + 40} />
                <Skilt valg={v} bw={bw} bh={620} t={t} maalt={maalt[k] ?? null} onMaal={lagre(k)} />
              </div>
              <div style={{ ...mono, fontSize: 26, color: C.muted, marginTop: 34 }}>{navn}</div>
            </div>
          ))}
        </div>
        <Undertekst style={{ position: 'absolute', top: 1430, left: 60, right: 60, textAlign: 'center', ...inn(t, STR + 1.0, 0.7) }}>
          {manus.strUnder}
        </Undertekst>
      </div>

      {/* Avslutning */}
      <div style={{ position: 'absolute', inset: 0, opacity: t >= CTA - 0.1 ? 1 : 0 }}>
        <div style={{ position: 'absolute', top: 330, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, CTA, 0.8, 20) }}>
          <Logo height={104} />
        </div>
        <div style={{ position: 'absolute', top: 600, left: 40, right: 40, textAlign: 'center' }}>
          <div style={{ fontSize: 72, fontWeight: 500, letterSpacing: '-0.02em', ...inn(t, CTA + 0.3, 0.7) }}>{manus.ctaOver}</div>
          <div
            style={{
              fontSize: 150,
              color: C.accent,
              lineHeight: 1.1,
              fontFamily: '"Great Vibes", cursive',
              ...inn(t, CTA + 0.55, 0.8),
            }}
          >
            {manus.ctaUthevet}
          </div>
          <Undertekst style={{ marginTop: 18, ...inn(t, CTA + 0.8, 0.7) }}>Laget på bestilling, ett om gangen</Undertekst>
        </div>
        <div style={{ position: 'absolute', top: 1220, left: 0, right: 0, textAlign: 'center', ...inn(t, CTA + 1.3, 0.7) }}>
          <div style={{ ...mono, fontSize: 28, color: C.muted, marginBottom: 24 }}>{manus.ctaLabel}</div>
          <span
            style={{
              display: 'inline-block',
              padding: '22px 44px',
              borderRadius: 999,
              background: C.ink,
              color: C.mork,
              fontSize: Math.min(44, Math.floor(880 / (manus.url.length * 0.6))),
              fontFamily: '"Geist Mono", monospace',
              fontWeight: 500,
              boxShadow: '0 16px 60px rgba(255,220,180,0.22)',
            }}
          >
            {manus.url}
          </span>
        </div>
      </div>
    </div>
  )
}

// --- Oppstart ---------------------------------------------------------------------------
const FONTER = ['Cormorant Garamond', 'Great Vibes', 'Dancing Script']
loadDesignerFont(...FONTER)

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
  await Promise.all(['Geist', 'Geist Mono', ...FONTER].map((f) => document.fonts.load(`100px "${f}"`).catch(() => null)))
  await document.fonts.ready
  // Alle skiltene må ha vært vist én gang, så de blir målt.
  for (const tt of [0, 6, 8.5, 10.8, 13.1, 16, 6, 0]) {
    await new Promise((r) => setTimeout(r, 90))
    vis(tt)
  }
  vis(0)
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
