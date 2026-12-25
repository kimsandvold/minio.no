/**
 * Varmepumpehus-filmen – lang (16:9, YouTube) og reel (9:16).
 *   http://localhost:5199/video/varmepumpehus.html?short=bred|reel|miniatyr
 * Fast oppsett: lyst tekstpanel + bilde. Tidene følger talen (tidslinje.mjs),
 * 3D-en ligger i verden.ts og tekstene i manus.ts.
 */
import { type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import * as THREE from 'three'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'
import tale from './tale.json'
import ordfil from './tale/ord.json'
import { lagTidslinje } from './tidslinje.mjs'
import { OMTALE, ONSKER, TAKTYPER, TEKST, URL_KORT, URL_LANG, VALG } from './manus'
import { BUNN, clamp, easeInOut, easeOut, lagVerden, lerp, mellom, prog, vindu, type Kamera, type Tilstand, type Utsnitt } from './verden'

const params = new URLSearchParams(location.search)
const FORMAT = params.get('short') ?? 'bred'
const MINIATYR = FORMAT === 'miniatyr'
const REEL = FORMAT === 'reel'
const W = MINIATYR ? 1280 : REEL ? 1080 : 1920
const H = MINIATYR ? 720 : REEL ? 1920 : 1080
document.documentElement.style.setProperty('--w', `${W}px`)
document.documentElement.style.setProperty('--h', `${H}px`)

const TL = lagTidslinje(REEL ? 'reel' : 'bred', tale, ordfil)
const { S, ord, DURATION } = TL
const har = (id: string) => Boolean(S[id])
const st = (id: string): number => S[id]?.start ?? 1e6
const sl = (id: string): number => S[id]?.neste ?? 1e6
/** Tidspunktet et ord sies – 1e6 om segmentet ikke er med i formatet. */
const o = (id: string, w: string): number => (har(id) ? ord(id, w) : 1e6)
const verden = lagVerden(W, H)
const T3 = REEL ? TEKST.reel : TEKST.bred

/** Overskriftene: noen gjelder flere talesegmenter. */
const SPENN: Record<string, [string, string]> = REEL ? {} : { virker: ['tak', 'bunn'], bestill: ['steg1', 'steg3'] }
const start = (id: string) => st(SPENN[id]?.[0] ?? id)
const slutt = (id: string) => sl(SPENN[id]?.[1] ?? id)

const C = { bg: '#fbfaf8', ink: '#1b1c1e', dempet: '#6b6d70', linje: '#e4e2dd', rust: '#b4532a', rustLys: '#f7ebe4' }
const PANEL = 760 // bredden på tekstpanelet (bred)
const TOPP = 660 // høyden på tekstpanelet (reel)

const inn = (t: number, s: number, d = 0.55, dy = 20): CSSProperties => {
  const p = easeOut(prog(t, s, d))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}
type Nokkel<V> = [number, V, number?]
const tall = (t: number, k: Array<Nokkel<number>>) => {
  let v = k[0][1]
  for (const [s, til, d = 0.8] of k.slice(1)) if (t > s) v = lerp(v, til, easeInOut(prog(t, s, d)))
  return v
}
const farge = (t: number, k: Array<Nokkel<number>>) => {
  const c = new THREE.Color(k[0][1])
  for (const [s, til, d = 0.6] of k.slice(1)) if (t > s) c.lerp(new THREE.Color(til), easeInOut(prog(t, s, d)))
  return c
}
const VEGG = { rod: 0x9a4335, studio: 0xcfdde8, hvit: 0xf4f2ec, oker: 0xe2b45e, bla: 0x7f9db2 }
const HUSF = { tre: 0xdfbd88, grunnet: 0xe9e5da, hvit: 0xfaf8f3, sort: 0x2c2f33, gronn: 0x4f6654, rod: 0x9a4335 }

// Fargene skifter etter at ordet er sagt, i rolig takt.
const F0 = REEL ? st('farge') : o('farge', 'malt')
const FARGER: Array<[number, number, number]> = [
  [F0, HUSF.hvit, VEGG.rod],
  [F0 + 0.95, HUSF.sort, VEGG.hvit],
  [F0 + 1.9, HUSF.gronn, VEGG.oker],
]
const MONT = REEL ? 1e6 : st('hva') + 0.9
const uteT = har('uten')

const PUMPETOPP = BUNN + 0.055 + 0.54 + 0.08
const fallListe = (hus: boolean): Tilstand['fall'] => {
  const y = hus ? BUNN + 0.74 : PUMPETOPP
  const z = hus ? 0.42 : 0.34
  const f: Tilstand['fall'] = []
  if (uteT && !hus) {
    f.push({ t: o('uten', 'takras') + 0.35, x: 0.05, y: PUMPETOPP, z: 0.3, type: 'sno' })
    f.push({ t: o('uten', 'is') + 0.35, x: 0.16, y: PUMPETOPP, z: 0.34, type: 'is' })
  }
  if (REEL && !hus) f.push({ t: o('krok', 'varmepumpa') + 0.55, x: 0.1, y: PUMPETOPP, z: 0.34, type: 'is' })
  const m = o('med', 'støyten')
  f.push({ t: m + 0.1, x: 0, y, z, type: 'sno' })
  f.push({ t: m - 0.55, x: 0.22, y, z, type: 'is' })
  if (hus) f.push({ t: o('tak', 'is') + 0.1, x: 0.14, y, z, type: 'is' }, { t: o('tak', 'imot') + 0.1, x: -0.24, y, z, type: 'is' })
  return f
}
const FALL = { uten: fallListe(false), med: fallListe(true) }

function tilstand(t: number, hus: boolean): Tilstand {
  const montert = REEL
    ? hus ? 1 : 0
    : t < st('med')
      ? 0
      : t < sl('med')
        ? (hus ? 1 : 0)
        : tall(t, [[0, 1], [st('hva') + 0.05, 0, 0.7], [MONT, 1, 2.3], [st('steg1') + 0.1, 0, 0.7], [st('steg3') - 0.2, 1, 1.2]])
  const mB = REEL ? st('maal') + 0.15 : o('maal', 'bredde'), mH = REEL ? mB + 0.5 : o('maal', 'høyde'), mD = REEL ? mB + 1.0 : o('maal', 'dybde')
  const ned = REEL ? st('vinkel') - 0.1 : o('maal', 'passer')
  const b = tall(t, [[0, 90], [mB, 140, 0.6], [ned, 105, 0.9]])
  const h = tall(t, [[0, 60], [mH, 95, 0.6], [ned, 72, 0.9]])
  const d = tall(t, [[0, 50], [mD, 80, 0.6], [ned, 55, 0.9]])
  const v0 = REEL ? st('vinkel') + 0.1 : o('vinkel', 'takvinkelen') + 0.1
  const vinkel = tall(t, [[0, 22.5], [v0, 6, 0.6], [v0 + 0.8, 40, 0.8], [sl('vinkel') - 0.1, 22.5, 0.7]])
  const tT = [o('taktype', 'faspanel'), o('taktype', 'takpapp'), o('taktype', 'over')]
  const tak = t >= tT[2] && t < sl('taktype') ? 'overunder' : t >= tT[1] && t < tT[2] ? 'takpapp' : 'faspanel'
  const gr = REEL ? F0 : o('farge', 'grunnet')
  const dekk = tall(t, [[0, 0], [gr, 1, 0.4], [st('hand'), 0, 0.1], [st('slutt') - 0.2, 1, 0.1]])
  const hf = farge(t, [[0, HUSF.tre], [gr, REEL ? HUSF.hvit : HUSF.grunnet, 0.4], ...FARGER.map(([a, f]) => [a, f, 0.5] as Nokkel<number>), [o('onsker', 'egne') - 0.2, HUSF.rod, 0.6], [st('slutt') - 0.2, HUSF.hvit, 0.1]])
  const tilStudio = REEL ? st('ditt') : st('hva')
  const vegg = farge(t, [[0, VEGG.rod], [tilStudio, VEGG.studio, 0.7], ...FARGER.map(([a, , f]) => [a, f, 0.5] as Nokkel<number>), [o('onsker', 'egne') - 0.2, VEGG.rod, 0.6], [st('hand'), VEGG.studio, 0.1], [st('slutt') - 0.2, VEGG.rod, 0.1]])
  const vinter = Math.max(1 - easeInOut(prog(t, tilStudio, 0.8)), t > st('slutt') - 0.2 ? 1 : 0)
  const regn = uteT ? vindu(t, o('uten', 'regn') - 0.15, o('uten', 'løv') + 0.1, 0.4) : 0
  const lov = uteT ? vindu(t, o('uten', 'løv') - 0.2, sl('uten') + 0.2, 0.5) : 0
  return {
    hus: { b, h, d, vinkel, tak, sterk: false, farge: hf, dekk },
    montert,
    pumpe: { b: 0.78, h: 0.54, d: 0.28, vifter: 1 },
    vegg,
    lys: 1 - vinter,
    snoBakke: vinter,
    sno: clamp(vinter * 0.7 * (1 - clamp(regn + lov))),
    regn,
    lov,
    luft: vindu(t, o('spjeld', 'slipper') - 0.3, sl('spjeld') + (REEL ? 0 : 0.1), 0.5),
    drypp: vindu(t, o('bunn', 'bunnen'), sl('bunn') + 0.1, 0.5),
    takSno: hus ? clamp(easeInOut(prog(t, o('med', 'støyten') + 0.05, 0.5)) * 0.85 * vinter + 0.8 * vindu(t, o('tak', 'tar'), sl('bunn') < 1e5 ? sl('bunn') : sl('spjeld'), 0.8) * (1 - vinter) + (t > st('slutt') - 0.2 ? 0.85 : 0)) : 0,
    istapper: vinter,
    fall: hus ? FALL.med : FALL.uten,
    viftefart: 9,
  }
}

// --- Kamera (rekt er andel av bildeflaten) ---------------------------------------------------
type B = Kamera['boks']
const hus0: B = [-0.6, 0.52, 0, 0.6, 1.46, 0.7]
const vid: B = [-0.8, 0.5, 0, 0.8, 2.5, 0.7]
const stor: B = [-0.8, 0.46, 0, 0.8, 1.86, 0.95]
const N: Kamera['rekt'] = REEL ? [0.1, 0.1, 0.8, 0.7] : [0.1, 0.13, 0.8, 0.74]
const K = (yaw: number, pitch: number, boks: B, rekt = N): Kamera => ({ yaw, pitch, boks, rekt })
const SKUDD: Array<{ id: string; fra: Kamera; til: Kamera; inn?: number }> = REEL
  ? [
      { id: 'krok', fra: K(-0.5, 0.05, vid, [0, 0.02, 1, 0.9]), til: K(-0.42, 0.07, [-0.68, 0.5, 0, 0.68, 2.3, 0.6], [0, 0.02, 1, 0.9]) },
      { id: 'med', fra: K(-0.45, 0.1, hus0, [0.05, 0.2, 0.9, 0.6]), til: K(-0.38, 0.13, hus0, [0.05, 0.2, 0.9, 0.6]), inn: 0.01 },
      { id: 'tak', fra: K(-0.38, 0.22, hus0), til: K(-0.5, 0.26, hus0) },
      { id: 'spjeld', fra: K(-0.7, 0.12, hus0, [0.04, 0.12, 0.72, 0.7]), til: K(-0.86, 0.1, hus0, [0.04, 0.12, 0.72, 0.7]) },
      { id: 'ditt', fra: K(-0.45, 0.18, hus0, [0.1, 0.08, 0.8, 0.5]), til: K(-0.42, 0.19, hus0, [0.14, 0.06, 0.72, 0.42]) },
      { id: 'maal', fra: K(-0.5, 0.22, stor, [0.1, 0.05, 0.8, 0.42]), til: K(-0.54, 0.22, stor, [0.1, 0.05, 0.8, 0.42]), inn: 0.4 },
      { id: 'vinkel', fra: K(-0.95, 0.12, stor, [0.1, 0.05, 0.8, 0.49]), til: K(-1.0, 0.12, stor, [0.1, 0.05, 0.8, 0.49]), inn: 0.7 },
      { id: 'farge', fra: K(-0.5, 0.18, hus0, [0.1, 0.05, 0.8, 0.49]), til: K(-0.42, 0.16, hus0, [0.1, 0.05, 0.8, 0.49]), inn: 0.7 },
      { id: 'slutt', fra: K(-0.5, 0.13, hus0, [0.12, 0.13, 0.76, 0.41]), til: K(-0.4, 0.15, hus0, [0.12, 0.13, 0.76, 0.41]), inn: 0.01 },
    ]
  : [
      { id: 'krok', fra: K(-0.5, 0.05, vid, [0.02, 0.02, 0.96, 0.96]), til: K(-0.44, 0.06, [-0.74, 0.5, 0, 0.74, 2.3, 0.7], [0.02, 0.02, 0.96, 0.96]) },
      { id: 'uten', fra: K(-0.44, 0.06, [-0.74, 0.5, 0, 0.74, 2.3, 0.7], [0.02, 0.02, 0.96, 0.96]), til: K(-0.36, 0.1, [-0.62, 0.45, 0, 0.62, 1.7, 0.6]) },
      { id: 'med', fra: K(-0.42, 0.1, hus0, [0.08, 0.2, 0.84, 0.62]), til: K(-0.36, 0.13, hus0, [0.08, 0.2, 0.84, 0.62]), inn: 0.01 },
      { id: 'hva', fra: K(-0.5, 0.14, hus0), til: K(-0.44, 0.18, hus0) },
      { id: 'tak', fra: K(-0.42, 0.24, hus0), til: K(-0.46, 0.24, hus0) },
      { id: 'spjeld', fra: K(-0.72, 0.13, hus0, [0.06, 0.14, 0.74, 0.72]), til: K(-0.82, 0.11, hus0, [0.06, 0.14, 0.74, 0.72]) },
      { id: 'bunn', fra: K(-0.5, -0.03, hus0, [0.12, 0.08, 0.76, 0.62]), til: K(-0.42, -0.03, hus0, [0.12, 0.08, 0.76, 0.62]) },
      { id: 'ditt', fra: K(-0.5, 0.18, hus0), til: K(-0.44, 0.18, hus0), inn: 0.01 },
      { id: 'maal', fra: K(-0.5, 0.22, stor), til: K(-0.55, 0.22, stor) },
      { id: 'vinkel', fra: K(-0.98, 0.12, stor), til: K(-1.04, 0.12, stor), inn: 0.9 },
      { id: 'taktype', fra: K(-0.45, 0.48, stor), til: K(-0.38, 0.46, stor) },
      { id: 'farge', fra: K(-0.5, 0.18, hus0), til: K(-0.38, 0.16, hus0) },
      { id: 'onsker', fra: K(-0.42, 0.16, hus0), til: K(-0.48, 0.16, hus0) },
      { id: 'steg1', fra: K(-0.45, 0.14, hus0), til: K(-0.4, 0.14, hus0), inn: 0.01 },
      { id: 'steg3', fra: K(-0.45, 0.16, hus0), til: K(-0.4, 0.17, hus0) },
      { id: 'slutt', fra: K(-0.5, 0.12, hus0), til: K(-0.38, 0.15, hus0), inn: 0.01 },
    ]
function kamera(t: number): Kamera {
  let k = SKUDD[0].fra
  SKUDD.forEach((s, i) => {
    const a = st(s.id)
    if (i > 0 && t < a) return
    const b = i + 1 < SKUDD.length ? st(SKUDD[i + 1].id) : DURATION
    const egen = mellom(s.fra, s.til, clamp((t - a) / Math.max(0.1, b - a)))
    k = i === 0 ? egen : mellom(k, egen, easeInOut(prog(t, a, s.inn ?? 1.1)))
  })
  return k
}

/** Hvor mye tekstpanelet er skjøvet ut (bred: sammenligningen fyller hele bildet). */
const panelUt = (t: number) => (REEL || !har('med') ? 0 : easeInOut(prog(t, st('med') - 0.1, 0.7)) - easeInOut(prog(t, st('hva') - 0.1, 0.8)))
/** Delingen i «uten / med»: 1 = bare uten, 0,5 = delt, 0 = bare med. */
const deling = (t: number) => (t < st('med') ? 1 : lerp(1, 0.5, easeInOut(prog(t, st('med') + 0.05, 0.8))) * (1 - easeInOut(prog(t, sl('med') - 0.35, 0.6))))
const flate = (t: number): Utsnitt => {
  if (REEL) return [0, TOPP, W, H - TOPP]
  const x = Math.round(PANEL * (1 - panelUt(t)))
  return [x, 0, W - x, H]
}

// --- Byggeklosser ------------------------------------------------------------------------------
const LOGO = (f: string) => logoSvg.replace(/#C4C4C4/gi, f).replace(/width="545" height="148"/, 'width="100%" height="100%"')
const Logo = ({ height, f = C.ink }: { height: number; f?: string }) => <div style={{ height, width: (height * 545) / 148 }} dangerouslySetInnerHTML={{ __html: LOGO(f) }} />
const Kort = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ background: '#fff', border: `2px solid ${C.linje}`, borderRadius: 22, ...style }}>{children}</div>
)
const TX = 100

function Overskrift({ t, id }: { t: number; id: string }) {
  const x = T3[id]
  const v = vindu(t, start(id), slutt(id), 0.3)
  if (v <= 0 || (id === 'med' && !REEL)) return null
  const s = start(id) + 0.08
  const forst = id === 'krok'
  return (
    <div style={{ position: 'absolute', ...(REEL ? { left: 80, right: 80, top: 262, height: 340, display: 'flex', alignItems: 'center' } : { left: TX, top: 230, width: PANEL - TX - 60 }), opacity: forst ? 1 - prog(t, slutt(id) - 0.15, 0.25) : v }}>
      <div>
        <div style={{ fontSize: REEL ? 104 : id === 'krok' || id === 'slutt' ? 92 : 76, fontWeight: 680, lineHeight: 1.04, letterSpacing: '-0.04em', color: C.ink, textWrap: 'balance', ...(forst ? {} : inn(t, s)) }}>{x.tittel}</div>
        {x.under && <div style={{ marginTop: 30, fontSize: 35, lineHeight: 1.4, color: C.dempet, ...inn(t, s + 0.2) }}>{x.under}</div>}
      </div>
    </div>
  )
}

/** Nummererte rader som blir tydelige når punktet nevnes. */
function Rader({ t, topp, fra, til, rader, ferdigHake }: { t: number; topp: number; fra: number; til: number; rader: Array<[string, string, number]>; ferdigHake?: boolean }) {
  const v = vindu(t, fra, til, 0.3)
  if (v <= 0) return null
  return (
    <div style={{ position: 'absolute', left: TX, top: topp, width: PANEL - TX - 70, opacity: v }}>
      {rader.map(([merke, tekst, a], i) => {
        const neste = rader[i + 1]?.[2] ?? 1e6
        const p = easeInOut(prog(t, a - 0.15, 0.35))
        const forbi = ferdigHake && t > neste - 0.1
        return (
          <div key={tekst} style={{ display: 'flex', alignItems: 'center', gap: 26, padding: '19px 0', borderTop: i ? `2px solid ${C.linje}` : 'none', ...inn(t, fra + 0.2 + i * 0.08) }}>
            <div style={{ width: 62, height: 62, borderRadius: 31, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 680, background: p > 0.5 ? C.rust : C.rustLys, color: p > 0.5 ? '#fff' : C.rust, transform: `scale(${1 + 0.14 * Math.sin(p * Math.PI)})` }}>{forbi ? '✓' : merke}</div>
            <div style={{ fontSize: 35, lineHeight: 1.25, fontWeight: 580, letterSpacing: '-0.015em', color: `rgba(27,28,30,${lerp(0.42, 1, p)})` }}>{tekst}</div>
          </div>
        )
      })}
    </div>
  )
}

/** Nummer som peker på delen i bildet. */
function Peker({ t, nr, p3, a, til }: { t: number; nr: string; p3: [number, number, number]; a: number; til: number }) {
  const p = easeOut(prog(t, a - 0.1, 0.45)) * (1 - prog(t, til - 0.2, 0.3))
  if (p <= 0.01) return null
  const [x, y] = verden.tilSkjerm(...p3)
  const r = REEL ? 44 : 38
  const puls = (t * 0.9) % 1
  return (
    <>
      <div style={{ position: 'absolute', left: x - r, top: y - r, width: 2 * r, height: 2 * r, borderRadius: r, border: `4px solid ${C.rust}`, opacity: p * (1 - puls) * 0.8, transform: `scale(${1 + puls * 0.9})` }} />
      <div style={{ position: 'absolute', left: x - r, top: y - r, width: 2 * r, height: 2 * r, borderRadius: r, background: C.rust, border: '5px solid #fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: REEL ? 40 : 34, fontWeight: 700, opacity: p, transform: `scale(${lerp(0.4, 1, p)})`, boxShadow: '0 10px 28px rgba(0,0,0,0.25)', boxSizing: 'border-box' }}>{nr}</div>
    </>
  )
}

function Skyver({ navn, verdi, enhet, min, max, aktiv }: { navn: string; verdi: number; enhet: string; min: number; max: number; aktiv: number }) {
  const p = clamp((verdi - min) / (max - min))
  return (
    <div style={{ padding: REEL ? '14px 0 26px' : '16px 0 30px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: REEL ? 38 : 33, fontWeight: 580, color: C.ink }}>
        <span>{navn}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 680, color: aktiv > 0.5 ? C.rust : C.ink }}>{Math.round(verdi)}{enhet}</span>
      </div>
      <div style={{ position: 'relative', height: 10, borderRadius: 5, background: C.linje, marginTop: 20 }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${p * 100}%`, borderRadius: 5, background: aktiv > 0.5 ? C.rust : '#a9a69f' }} />
        <div style={{ position: 'absolute', left: `${p * 100}%`, top: 5, width: 36, height: 36, borderRadius: 18, background: C.ink, border: '5px solid #fff', boxSizing: 'border-box', transform: `translate(-50%,-50%) scale(${lerp(0.9, 1.15, aktiv)})`, boxShadow: '0 4px 12px rgba(0,0,0,0.25)' }} />
      </div>
    </div>
  )
}

function Mal3D({ a, b, tekst, op, side }: { a: [number, number, number]; b: [number, number, number]; tekst: string; op: number; side: [number, number] }) {
  if (op <= 0.01) return null
  const [x1, y1] = verden.tilSkjerm(...a), [x2, y2] = verden.tilSkjerm(...b)
  const L = Math.hypot(x2 - x1, y2 - y1) || 1
  const nx = (-(y2 - y1) / L) * 13, ny = ((x2 - x1) / L) * 13
  return (
    <>
      <svg style={{ position: 'absolute', inset: 0, opacity: op }} width={W} height={H} stroke={C.rust} strokeWidth="5" strokeLinecap="round">
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        <line x1={x1 - nx} y1={y1 - ny} x2={x1 + nx} y2={y1 + ny} />
        <line x1={x2 - nx} y1={y2 - ny} x2={x2 + nx} y2={y2 + ny} />
      </svg>
      <div style={{ position: 'absolute', left: (x1 + x2) / 2 + side[0], top: (y1 + y2) / 2 + side[1], transform: 'translate(-50%,-50%)', opacity: op, background: C.rust, color: '#fff', borderRadius: 99, padding: '9px 22px', fontSize: REEL ? 38 : 32, fontWeight: 660, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{tekst}</div>
    </>
  )
}

/** Bilde som fyller bildeflaten, med rolig bevegelse. */
const Foto = ({ t, src, a, b, u, pos = '50% 50%', f = 0.5 }: { t: number; src: string; a: number; b: number; u: Utsnitt; pos?: string; f?: number }) => {
  const v = easeInOut(prog(t, a, f)) * (1 - easeInOut(prog(t, b, f)))
  if (v <= 0) return null
  return (
    <div style={{ position: 'absolute', left: u[0], top: u[1], width: u[2], height: u[3], overflow: 'hidden', opacity: v }}>
      <img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `scale(${1.02 + 0.05 * prog(t, a, b - a + f)})`, display: 'block' }} />
    </div>
  )
}
const Merke = ({ x, y, tekst, god, op }: { x: number; y: number; tekst: string; god: boolean; op: number }) => (
  <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, ${(1 - op) * 24}px)`, opacity: op, display: 'flex', alignItems: 'center', gap: 16, background: '#fff', borderRadius: 99, padding: '16px 34px 16px 18px', fontSize: REEL ? 40 : 40, fontWeight: 660, color: C.ink, whiteSpace: 'nowrap', boxShadow: '0 14px 40px rgba(20,30,40,0.22)' }}>
    <span style={{ width: 52, height: 52, borderRadius: 26, background: god ? '#2f7d4f' : '#c0392b', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 800 }}>{god ? '✓' : '✕'}</span>
    {tekst}
  </div>
)

const IMG = { sort: '/images/products/heating-housing-top.webp', verksted: '/images/products/minio_vph1.webp' }
const SKJERM = (i: number) => `/video/varmepumpehus/skjerm/${String(i).padStart(2, '0')}.jpg`

// --- Bildet -------------------------------------------------------------------------------------
function Scene({ t, s, u }: { t: number; s: Tilstand; u: Utsnitt }) {
  const e = (id: string, f = 0.3) => vindu(t, st(id), sl(id), f)
  const { b, h, d } = s.hus
  const bM = b / 200 + 0.03, zF = d / 100 + 0.05
  const mB = REEL ? st('maal') + 0.15 : o('maal', 'bredde'), mH = REEL ? mB + 0.5 : o('maal', 'høyde'), mD = REEL ? mB + 1.0 : o('maal', 'dybde')
  const P = s.pumpe
  const valgNr = VALG.findIndex(({ id }) => har(id) && t >= st(id) && t < sl(id))
  const kontroll: CSSProperties = REEL ? { position: 'absolute', left: 70, right: 70, top: 1390, background: '#fff', borderRadius: 32, padding: '20px 44px', boxShadow: '0 20px 60px rgba(20,30,40,0.18)' } : { position: 'absolute', left: TX, top: 470, width: PANEL - TX - 80 }
  const dl = deling(t), medO = vindu(t, st('med') + 0.5, sl('med') - 0.2, 0.4)
  const bestill = e('steg1') + e('steg2') + e('steg3')
  const fargeNavn: Array<[string, number, string]> = REEL ? [] : [['Ubehandlet', o('farge', 'ubehandlet'), '#e2c48f'], ['Grunnet', o('farge', 'grunnet'), '#ece8dd'], ['Grunnet og malt', o('farge', 'malt'), 'conic-gradient(#faf8f3 0 25%, #2c2f33 0 50%, #4f6654 0 75%, #b4503d 0)']]

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bg }}>
      <div ref={(el) => { if (el && verden.canvas.parentElement !== el) el.appendChild(verden.canvas) }} style={{ position: 'absolute', inset: 0 }} />

      {/* Uten / med */}
      {dl > 0.001 && dl < 0.999 && t >= st('med') && <div style={{ position: 'absolute', left: u[0] + u[2] * dl - 5, top: u[1], width: 10, height: u[3], background: '#fff' }} />}
      {medO > 0 && <Merke x={u[0] + u[2] * 0.25} y={u[1] + (REEL ? 70 : 90)} tekst="Uten" god={false} op={medO} />}
      {medO > 0 && <Merke x={u[0] + u[2] * 0.75} y={u[1] + (REEL ? 70 : 90)} tekst={REEL ? 'Med' : 'Med varmepumpehus'} god op={medO} />}

      {/* Ekte bilder */}
      {har('pent') && <Foto t={t} src={IMG.sort} a={st('pent') - 0.1} b={sl('pent')} u={u} pos="58% 50%" />}
      <Foto t={t} src={IMG.verksted} a={st('hand')} b={sl('hand') - 0.1} u={u} pos="50% 75%" />

      {/* Pekere */}
      {har('bunn') && <Peker t={t} nr="1" p3={[0.12, BUNN + 0.8, 0.32]} a={st('tak') + 0.2} til={sl('tak')} />}
      {har('bunn') && <Peker t={t} nr="2" p3={[0.3, BUNN + 0.3, 0.56]} a={st('spjeld') + 0.5} til={sl('spjeld')} />}
      {har('bunn') && <Peker t={t} nr="3" p3={[0.26, BUNN + 0.01, 0.5]} a={st('bunn') + 0.5} til={sl('bunn')} />}

      {/* Mål på huset */}
      {e('maal') > 0 && (
        <>
          <Mal3D a={[-bM, BUNN - 0.07, zF]} b={[bM, BUNN - 0.07, zF]} tekst={`${Math.round(b)} cm`} op={e('maal') * prog(t, mB, 0.3)} side={[0, 40]} />
          <Mal3D a={[-bM - 0.09, BUNN, zF]} b={[-bM - 0.09, BUNN + h / 100, zF]} tekst={`${Math.round(h)} cm`} op={e('maal') * prog(t, mH, 0.3)} side={[REEL ? 10 : -10, 0]} />
          <Mal3D a={[bM + 0.08, BUNN - 0.03, 0.04]} b={[bM + 0.08, BUNN - 0.03, zF]} tekst={`${Math.round(d)} cm`} op={e('maal') * prog(t, mD, 0.3)} side={[REEL ? 0 : 60, 34]} />
        </>
      )}
      {e('steg1') > 0 && (() => {
        const op = e('steg1') * prog(t, o('steg1', 'måler') - 0.1, 0.4)
        return (
          <>
            <Mal3D a={[-P.b / 2, BUNN - 0.06, 0.1 + P.d]} b={[P.b / 2, BUNN - 0.06, 0.1 + P.d]} tekst="Bredde" op={op} side={[0, 40]} />
            <Mal3D a={[-P.b / 2 - 0.07, BUNN + 0.05, 0.1 + P.d]} b={[-P.b / 2 - 0.07, BUNN + 0.05 + P.h, 0.1 + P.d]} tekst="Høyde" op={op} side={[-10, 0]} />
            <Mal3D a={[P.b / 2 + 0.07, BUNN - 0.02, 0]} b={[P.b / 2 + 0.07, BUNN - 0.02, 0.1 + P.d]} tekst="Dybde" op={op} side={[60, 34]} />
          </>
        )
      })()}

      {/* Nettsiden på mobil: ekte bilder av kalkulatoren */}
      {har('steg2') && e('steg2') > 0 && (() => {
        const p = easeOut(prog(t, st('steg2'), 0.8))
        const nr = Math.round(21 * prog(t, o('steg2', 'velger') + 0.1, 3))
        return (
          <div style={{ position: 'absolute', left: u[0], top: 0, width: u[2], height: H, background: '#e6eaec', opacity: e('steg2') }}>
            <div style={{ position: 'absolute', left: u[2] / 2 - 226, top: 60, width: 452, height: 960, boxSizing: 'border-box', borderRadius: 66, background: '#15171a', padding: 14, boxShadow: '0 50px 100px rgba(20,30,40,0.3)', transform: `translateY(${(1 - p) * 140}px)` }}>
              <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: 52, overflow: 'hidden', background: '#faf7f2' }}>
                <img src={SKJERM(nr)} style={{ width: '100%', display: 'block', marginTop: 56 }} />
                <div style={{ position: 'absolute', left: '50%', top: 13, width: 112, height: 30, borderRadius: 16, background: '#15171a', transform: 'translateX(-50%)' }} />
              </div>
            </div>
          </div>
        )
      })()}

      {/* Tekstpanelet */}
      <div style={{ position: 'absolute', ...(REEL ? { left: 0, top: 0, width: W, height: TOPP } : { left: u[0] - PANEL, top: 0, width: PANEL, height: H }), background: C.bg }}>
        <div style={{ position: 'absolute', ...(REEL ? { left: 0, right: 0, top: 160, paddingLeft: 80 } : { left: TX, top: 84 }) }}><Logo height={REEL ? 50 : 46} /></div>
        {Object.keys(T3).map((id) => <Overskrift key={id} t={t} id={id} />)}

        {har('uten') && <Rader t={t} topp={370} fra={st('uten')} til={sl('uten')} rader={[['✕', 'Snø som raser fra taket', o('uten', 'takras')], ['✕', 'Is fra takkanten', o('uten', 'is')], ['✕', 'Regn', o('uten', 'regn')], ['✕', 'Løv og rusk', o('uten', 'løv')]]} />}
        {har('bunn') && <Rader t={t} topp={370} fra={st('tak')} til={sl('bunn')} rader={[['1', 'Taket tar imot snø og is', st('tak') + 0.2], ['2', 'Skrå spjeld slipper lufta gjennom', st('spjeld') + 0.3], ['3', 'Åpen bunn lar vannet renne ut', st('bunn') + 0.3]]} />}
        {har('steg1') && bestill > 0 && <Rader t={t} topp={370} fra={st('steg1')} til={sl('steg3')} ferdigHake rader={[['1', 'Mål varmepumpa', o('steg1', 'måler')], ['2', 'Velg på minio.no, og se prisen med en gang', o('steg2', 'velger')], ['3', 'Send forespørselen, og få et endelig tilbud', st('steg3') + 0.3]]} />}
        {!REEL && e('ditt') > 0 && (
          <div style={{ position: 'absolute', left: TX, top: 520, opacity: e('ditt') }}>
            {VALG.map((v, i) => (
              <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 22, padding: '11px 0', fontSize: 36, fontWeight: 580, letterSpacing: '-0.015em', ...inn(t, o('ditt', 'du') + i * 0.22, 0.45) }}>
                <span style={{ width: 40, height: 40, borderRadius: 20, background: C.rust, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800 }}>✓</span>
                {v.navn}
              </div>
            ))}
          </div>
        )}
        {/* Hvilket valg vi er på */}
        {!REEL && valgNr >= 0 && (
          <div style={{ position: 'absolute', left: TX, top: 180, fontSize: 28, fontWeight: 640, color: C.rust }}>Valg {valgNr + 1} av {VALG.length}</div>
        )}
        {!REEL && e('maal') > 0 && (
          <div style={{ ...kontroll, top: 400, opacity: e('maal') }}>
            <Skyver navn="Bredde" verdi={b} enhet=" cm" min={70} max={200} aktiv={vindu(t, mB, mH, 0.3)} />
            <Skyver navn="Høyde" verdi={h} enhet=" cm" min={50} max={200} aktiv={vindu(t, mH, mD, 0.3)} />
            <Skyver navn="Dybde" verdi={d} enhet=" cm" min={40} max={150} aktiv={vindu(t, mD, mD + 0.9, 0.3)} />
          </div>
        )}
        {!REEL && e('vinkel') > 0 && <div style={{ ...kontroll, top: 400, opacity: e('vinkel') }}><Skyver navn="Takvinkel" verdi={s.hus.vinkel} enhet="°" min={0} max={45} aktiv={1} /></div>}
        {e('taktype') > 0 && (
          <div style={{ ...kontroll, top: 400, opacity: e('taktype'), display: 'flex', flexDirection: 'column', gap: 18 }}>
            {TAKTYPER.map((x) => {
              const på = s.hus.tak === x.id && t >= o('taktype', 'faspanel') - 0.1
              return <Kort key={x.id} style={{ padding: '26px 32px', fontSize: 35, fontWeight: 600, borderColor: på ? C.rust : C.linje, background: på ? C.rustLys : '#fff' }}>{x.navn}</Kort>
            })}
          </div>
        )}
        {!REEL && e('farge') > 0 && (
          <div style={{ ...kontroll, top: 400, opacity: e('farge'), display: 'flex', flexDirection: 'column', gap: 18 }}>
            {fargeNavn.map(([n, a, f], i) => {
              const på = t >= a - 0.05 && t < (fargeNavn[i + 1]?.[1] ?? 1e6) - 0.05
              return (
                <Kort key={n} style={{ display: 'flex', alignItems: 'center', gap: 24, padding: '19px 26px', fontSize: 35, fontWeight: 600, borderColor: på ? C.rust : C.linje, background: på ? C.rustLys : '#fff' }}>
                  <span style={{ width: 52, height: 52, borderRadius: 26, background: f, boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.12)' }} />
                  {n}
                </Kort>
              )
            })}
          </div>
        )}
        {e('onsker') > 0 && (
          <div style={{ ...kontroll, top: 400, opacity: e('onsker') }}>
            <Kort style={{ padding: '30px 34px' }}>
              <div style={{ fontSize: 26, fontWeight: 600, color: C.dempet, marginBottom: 14 }}>Tilleggsinformasjon</div>
              {ONSKER.map((x, i) => {
                const a = o('onsker', 'egne') + i * 1.05
                const n = Math.floor(clamp((t - a) / 0.8) * x.length)
                return <div key={x} style={{ height: 62, fontSize: 33, fontWeight: 580, letterSpacing: '-0.015em', whiteSpace: 'nowrap' }}>{x.slice(0, n)}<span style={{ color: C.rust, opacity: t >= a && t < a + 1 ? 1 : 0 }}>|</span></div>
              })}
            </Kort>
          </div>
        )}
        {!REEL && e('hand') > 0 && (() => {
          const a = S.hand.slutt - 0.2
          return (
            <div style={{ position: 'absolute', left: TX, top: 500, width: PANEL - TX - 80, opacity: e('hand') }}>
              <div style={inn(t, a)}>
                <div style={{ color: '#e0962f', fontSize: 38, letterSpacing: 5 }}>★★★★★</div>
                <div style={{ marginTop: 18, fontSize: 38, lineHeight: 1.36, fontWeight: 540 }}>«{OMTALE.tekst}»</div>
                <div style={{ marginTop: 18, fontSize: 28, color: C.dempet }}>{OMTALE.hvem}</div>
              </div>
            </div>
          )
        })()}
        {!REEL && e('slutt') > 0 && (
          <div style={{ position: 'absolute', left: TX, top: 640, ...inn(t, o('slutt', 'start') - 0.2) }}>
            <div style={{ display: 'inline-block', padding: '25px 36px', borderRadius: 20, background: C.rust, color: '#fff', fontSize: 32, fontWeight: 660, letterSpacing: '-0.015em', whiteSpace: 'nowrap' }}>{URL_LANG}</div>
            <div style={{ marginTop: 24, fontSize: 31, color: C.dempet }}>Se huset i 3D og prisen med en gang</div>
          </div>
        )}
      </div>

      {/* Reel: kontrollene ligger som kort i bildet */}
      {REEL && e('maal') > 0 && (() => {
        const [n, v, enh, a, bb] = t < mH ? ['Bredde', b, ' cm', 70, 200] : t < mD ? ['Høyde', h, ' cm', 50, 200] : ['Dybde', d, ' cm', 40, 150]
        return <div style={{ ...kontroll, opacity: e('maal') }}><Skyver navn={n as string} verdi={v as number} enhet={enh as string} min={a as number} max={bb as number} aktiv={1} /></div>
      })()}
      {REEL && e('vinkel') > 0 && <div style={{ ...kontroll, opacity: e('vinkel') }}><Skyver navn="Takvinkel" verdi={s.hus.vinkel} enhet="°" min={0} max={45} aktiv={1} /></div>}
      {REEL && e('farge') > 0 && (
        <div style={{ ...kontroll, opacity: e('farge'), display: 'flex', justifyContent: 'center', gap: 40, padding: '30px 44px' }}>
          {['#faf8f3', '#2c2f33', '#4f6654'].map((f, i) => {
            const på = t >= FARGER[i][0] && t < (FARGER[i + 1]?.[0] ?? 1e6)
            return <span key={f} style={{ width: 92, height: 92, borderRadius: 46, background: f, boxShadow: på ? `0 0 0 6px #fff, 0 0 0 13px ${C.rust}` : 'inset 0 0 0 3px rgba(0,0,0,0.14)' }} />
          })}
        </div>
      )}
      {REEL && e('slutt') > 0 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 1420, display: 'flex', justifyContent: 'center', ...inn(t, o('slutt', 'pris') - 0.2) }}>
          <div style={{ padding: '32px 74px', borderRadius: 28, background: C.rust, color: '#fff', fontSize: 66, fontWeight: 700, letterSpacing: '-0.02em', boxShadow: '0 20px 60px rgba(20,30,40,0.3)' }}>{URL_KORT}</div>
        </div>
      )}
    </div>
  )
}

function Miniatyr() {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bg }}>
      <div ref={(el) => { if (el && verden.canvas.parentElement !== el) el.appendChild(verden.canvas) }} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: 590, height: H, background: C.bg }} />
      <div style={{ position: 'absolute', left: 50, top: 48 }}><Logo height={42} /></div>
      <div style={{ position: 'absolute', left: 48, top: 160, width: 540, fontSize: 98, fontWeight: 740, lineHeight: 0.98, letterSpacing: '-0.055em' }}>Snø og is på <span style={{ color: C.rust }}>varme&shy;pumpa?</span></div>
      <div style={{ position: 'absolute', left: 50, bottom: 58, padding: '18px 28px', borderRadius: 16, background: C.rust, color: '#fff', fontSize: 38, fontWeight: 700 }}>Hus etter dine mål</div>
    </div>
  )
}

const root = createRoot(document.getElementById('root')!)
function setTime(t: number) {
  if (MINIATYR) {
    const s = tilstand(1, true)
    Object.assign(s, { montert: 1, takSno: 0.9, fall: [], lys: 0, snoBakke: 1, sno: 0.7 })
    verden.tegn(3, s, { yaw: -0.45, pitch: 0.12, boks: hus0, rekt: [0.08, 0.17, 0.84, 0.68] }, [590, 0, 690, 720])
    flushSync(() => root.render(<Miniatyr />))
    return
  }
  const u = flate(t), k = kamera(t), dl = deling(t)
  const iMed = t >= st('med') && t < sl('med') + 0.3 && dl > 0.001
  const s = tilstand(t, t >= st('med'))
  if (iMed) {
    const x = Math.round(u[2] * dl)
    // Begge halvdelene ser rett på sitt eget hus.
    verden.tegn(t, tilstand(Math.min(t, sl('med') - 0.001), false), k, [u[0], u[1], x, u[3]])
    // Minst halv bredde, så huset glir inn i riktig størrelse i stedet for å klemmes.
    verden.tegn(t, s, k, [u[0] + x, u[1], Math.max(u[2] - x, Math.round(u[2] / 2)), u[3]])
  } else verden.tegn(t, s, k, u)
  flushSync(() => root.render(<Scene t={t} s={s} u={u} />))
}

declare global {
  interface Window { ready: Promise<void>; DURATION: number; setTime: (t: number) => void }
}
window.DURATION = DURATION
window.setTime = setTime
window.ready = (async () => {
  await Promise.all([...Object.values(IMG), ...Array.from({ length: 22 }, (_, i) => SKJERM(i))].map((u) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = u })))
  await Promise.all(['400', '540', '580', '600', '640', '660', '680', '700'].map((w) => document.fonts.load(`${w} 40px Geist`, 'Aa æøå ÆØÅ 0123456789 ×–«»★✓✕')))
  await document.fonts.ready
  setTime(Number(params.get('t') ?? 0))
})()
