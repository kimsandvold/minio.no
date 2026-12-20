/**
 * Snekkerbenk-promo (lys video, bare tekst og musikk). Tidsstyrt som de andre
 * videoene: render.mjs kaller window.setTime(t) for hvert bilde.
 *   http://localhost:5199/video/arbeidsbenk.html?short=bred   (1920 × 1080)
 *   http://localhost:5199/video/arbeidsbenk.html?short=reel   (1080 × 1920)
 * Manus og tider: ./manus.ts
 *
 * All 3D er den ekte modellen fra designverktøyet (arbeidsbenk.ts), og sidene
 * i hefte-scenen er de ekte sidene fra monteringsheftet.
 */
import { memo, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeWoodTexture } from '../../src/designer/woodTexture'
import { retteTreUv } from '../../src/designer/treUv'
import { arbeidsbenk, type ArbeidsbenkConfig } from '../../src/designer/templates/arbeidsbenk'
import { planForhandsvisning } from '../../src/designer/pdf'
import type { ProductTemplate } from '../../src/designer/types'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'
import { CTA_TEKST, GAVE_PUNKTER, HEFTE_INNHOLD, PLAKATER, TEKST as TEKST_PLAN, TEKST_GAVE, TIDER, TILVALG, type SceneId } from './manus'

const params = new URLSearchParams(location.search)
const FORMAT = params.get('short') ?? params.get('format') ?? 'bred'
/** Gave-reelen (gavekort-kampanjen) bruker reel-oppsettet. */
const GAVE = FORMAT === 'gave'
const REEL = FORMAT === 'reel' || GAVE
/** Miniatyrbilde til YouTube (1280 × 720): ?short=miniatyr */
const MINIATYR = FORMAT === 'miniatyr'
/** Stillbilde til kampanjen: ?short=plakat-feed-jul osv. (se PLAKATER i manus.ts) */
const PLAKAT = FORMAT.startsWith('plakat-') ? PLAKATER[FORMAT.slice(7)] : undefined
const W = MINIATYR ? 1280 : PLAKAT ? 1080 : REEL ? 1080 : 1920
const H = MINIATYR ? 720 : PLAKAT ? (PLAKAT.story ? 1920 : 1350) : REEL ? 1920 : 1080
const TEKST = GAVE ? { ...TEKST_PLAN, ...TEKST_GAVE } : TEKST_PLAN
const CTA = CTA_TEKST[GAVE ? 'gave' : 'plan']
document.documentElement.style.setProperty('--w', `${W}px`)
document.documentElement.style.setProperty('--h', `${H}px`)
const S = TIDER[GAVE ? 'gave' : REEL ? 'reel' : 'bred']
const DURATION = S.slutt

/** Lys studio – samme varme nøytrale toner som nettsiden. */
const C = {
  bg: '#f3f1ec',
  bgLys: '#fbfaf7',
  ink: '#1d1b18',
  dempet: '#6f685e',
  accent: '#b5562a',
  linje: 'rgba(29,27,24,0.12)',
  kort: '#ffffff',
  grafitt: '#25282c',
}

// --- Tid -------------------------------------------------------------------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const prog = (t: number, s: number, d: number) => clamp((t - s) / d)
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
const easeOutBack = (x: number) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
/** Synlig fra a til b, med myk overgang f sekunder rundt hver grense. */
const vindu = (t: number, a: number, b: number, f = 0.5) => easeInOut(prog(t, a - f / 2, f)) * (1 - easeInOut(prog(t, b - f / 2, f)))
const inn = (t: number, s: number, d = 0.7, dy = 26): CSSProperties => {
  const p = easeOut(prog(t, s, d))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}
const REKKE: SceneId[] = ['logo', 'krok', 'bygg', 'mulig', 'maal', 'hefte', 'gave', 'cta']
/** Scenen som går ved tiden t (den siste som har startet). */
const aktivScene = (t: number): SceneId => REKKE.filter((k) => S[k] <= t).sort((a, b) => S[a] - S[b]).pop() ?? 'logo'
const sceneSlutt = (id: SceneId) => {
  const etter = REKKE.slice(REKKE.indexOf(id) + 1).map((k) => S[k]).filter((v) => v > S[id])
  return Math.min(S.slutt, ...etter)
}

const mono: CSSProperties = { fontFamily: '"Geist Mono", monospace', textTransform: 'uppercase', letterSpacing: '0.2em' }

// --- Tekst ---------------------------------------------------------------------
function Linjer({ tekst }: { tekst: string }) {
  return (
    <>
      {tekst.split('\n').map((l, i) => (
        <div key={i}>
          {l.split(/(\*[^*]+\*)/).map((del, j) =>
            del.startsWith('*') ? (
              <span key={j} style={{ color: C.accent, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, fontSize: '1.16em', letterSpacing: '-0.02em' }}>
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

const LOGO = (farge: string) => logoSvg.replace(/#C4C4C4/gi, farge).replace(/width="545" height="148"/, 'width="100%" height="100%"')
const Logo = ({ height, farge = C.ink, style }: { height: number; farge?: string; style?: CSSProperties }) => (
  <div style={{ height, width: (height * 545) / 148, ...style }} dangerouslySetInnerHTML={{ __html: LOGO(farge) }} />
)

/** Overskrift: venstrestilt i bred, sentrert øverst i reel. */
function Overskrift({ t, s, eyebrow, tittel, top, left = 140, width = 760, size }: { t: number; s: number; eyebrow: string; tittel: string; top?: number; left?: number; width?: number; size?: number }) {
  const pos: CSSProperties = REEL
    ? { position: 'absolute', top: top ?? 210, left: 70, right: 70, textAlign: 'center' }
    : { position: 'absolute', top: top ?? 300, left, width }
  return (
    <div style={pos}>
      <div style={{ ...mono, fontSize: REEL ? 26 : 22, color: C.accent, fontWeight: 500, ...inn(t, s, 0.6, 12) }}>{eyebrow}</div>
      <div
        style={{
          fontSize: size ?? (REEL ? 92 : 88),
          fontWeight: 650,
          lineHeight: 1.03,
          letterSpacing: '-0.045em',
          marginTop: REEL ? 22 : 26,
          color: C.ink,
          ...inn(t, s + 0.1, 0.85, 30),
        }}
      >
        <Linjer tekst={tittel} />
      </div>
    </div>
  )
}

function Pille({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 14,
        padding: REEL ? '18px 30px' : '15px 26px',
        borderRadius: 999,
        fontSize: REEL ? 32 : 26,
        fontWeight: 560,
        letterSpacing: '-0.01em',
        background: 'rgba(255,255,255,0.78)',
        border: `1.5px solid ${C.linje}`,
        boxShadow: '0 10px 30px rgba(60,45,30,0.07)',
        color: C.ink,
        backdropFilter: 'blur(14px)',
        ...style,
      }}
    >
      {children}
    </div>
  )
}

const Hake = ({ size = 34 }: { size?: number }) => (
  <span style={{ width: size, height: size, borderRadius: size / 2, background: 'rgba(181,86,42,0.12)', color: C.accent, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.55, fontWeight: 700, flexShrink: 0 }}>✓</span>
)

// --- 3D ----------------------------------------------------------------------------
type Cfg = ArbeidsbenkConfig
const SNEKKER: Cfg = { ...arbeidsbenk.defaultConfig, ...arbeidsbenk.presets!.find((p) => p.id === 'snekker')!.config } as Cfg
/** Benken uten tilvalg – den som bygges i bygg-scenen. */
const BAR: Cfg = { ...SNEKKER, skrustikke: 'ingen', benkhaker: false, stotte: false, skuffer: false, tvingestativ: false }
const TILVALG_CFG: Cfg[] = TILVALG.reduce<Cfg[]>((acc, v) => [...acc, { ...acc[acc.length - 1], ...v.config } as Cfg], [BAR])

const canvas = document.createElement('canvas')
canvas.width = W
canvas.height = H
canvas.style.cssText = `position:absolute;inset:0;width:${W}px;height:${H}px`
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(1)
renderer.setSize(W, H, false)
renderer.setClearColor(0x000000, 0)
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
const scene = new THREE.Scene()
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.62
scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4cc, 0.4))
const sol = new THREE.DirectionalLight(0xfff0de, 1.9)
sol.position.set(-1.6, 4.6, 2.8)
sol.castShadow = true
sol.shadow.mapSize.set(2048, 2048)
sol.shadow.radius = 7
sol.shadow.bias = -0.0004
Object.assign(sol.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.5, far: 12 })
scene.add(sol)
const gulv = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.16 }))
gulv.rotation.x = -Math.PI / 2
gulv.receiveShadow = true
scene.add(gulv)
const cam = new THREE.PerspectiveCamera(26, W / H, 0.05, 60)

const tre = makeWoodTexture()
type Del = { o: THREE.Object3D; nokkel: string; mats: THREE.Material[]; y0: number }
type Modell = { rot: THREE.Group; deler: Del[]; ankre: Map<string, THREE.Object3D> }

function bygg(c: Cfg): Modell {
  const rot = arbeidsbenk.buildMesh(c, { woodTexture: tre }) as THREE.Group
  const deler: Del[] = []
  const ankre = new Map<string, THREE.Object3D>()
  let forrige = ''
  rot.traverse((o) => {
    if (typeof o.userData.hotspot === 'string') ankre.set(o.userData.hotspot, o)
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    retteTreUv(m)
    m.castShadow = !o.userData.kontekst
    m.receiveShadow = true
    // Egne materialer per del, så hver del kan tones inn for seg.
    m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone()
    const pid = typeof o.userData.pid === 'string' ? o.userData.pid : ''
    const nokkel = pid || `hull:${forrige}`
    if (pid) forrige = pid
    deler.push({ o, nokkel, mats: Array.isArray(m.material) ? m.material : [m.material], y0: o.position.y })
  })
  rot.visible = false
  scene.add(rot)
  return { rot, deler, ankre }
}

function settSynlig(d: Del, p: number) {
  d.o.visible = p > 0.001
  d.o.position.y = d.y0 + (1 - easeOut(p)) * 0.32
  for (const m of d.mats) {
    const gj = p < 0.999
    if (m.transparent !== gj) {
      m.transparent = gj
      m.needsUpdate = true
    }
    m.opacity = clamp(p * 1.4)
  }
}

/** Tilpass kameraet så boksen fyller rektangelet (piksler) på skjermen. */
function plasser(yaw: number, pitch: number, boks: THREE.Box3, rekt: { x: number; y: number; w: number; h: number }) {
  const ct = boks.getCenter(new THREE.Vector3())
  const R = boks.getSize(new THREE.Vector3()).length()
  cam.clearViewOffset()
  cam.position.set(ct.x + Math.sin(yaw) * Math.cos(pitch) * R * 2.2, ct.y + Math.sin(pitch) * R * 2.2, ct.z + Math.cos(yaw) * Math.cos(pitch) * R * 2.2)
  cam.lookAt(ct)
  cam.updateMatrixWorld()
  cam.updateProjectionMatrix()
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const x of [boks.min.x, boks.max.x]) for (const y of [boks.min.y, boks.max.y]) for (const z of [boks.min.z, boks.max.z]) {
    const v = new THREE.Vector3(x, y, z).project(cam)
    const px = ((v.x + 1) / 2) * W, py = ((1 - v.y) / 2) * H
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py)
  }
  const s = Math.min(rekt.w / (x1 - x0), rekt.h / (y1 - y0))
  const vx = (x0 + x1) / 2 - (rekt.x + rekt.w / 2) / s
  const vy = (y0 + y1) / 2 - (rekt.y + rekt.h / 2) / s
  cam.setViewOffset(W, H, vx, vy, W / s, H / s)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}

const tilSkjerm = (o: THREE.Object3D | THREE.Vector3) => {
  const v = o instanceof THREE.Vector3 ? o.clone() : o.getWorldPosition(new THREE.Vector3())
  v.project(cam)
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, foran: v.z < 1 }
}

// Modellene bygges én gang.
const HEL = bygg(SNEKKER)
const BYGG = bygg(BAR)
const TILV = TILVALG_CFG.map(bygg)
const lengdeCache = new Map<number, Modell>()
const medLengde = (l: number) => {
  const k = Math.round(l)
  if (!lengdeCache.has(k)) lengdeCache.set(k, bygg({ ...SNEKKER, lengde: k } as Cfg))
  return lengdeCache.get(k)!
}
const BOKS = new THREE.Box3().setFromObject(((HEL.rot.visible = true), HEL.rot))
HEL.rot.visible = false

// Monteringsstegene: hvilke deler hører til hvilket steg (samme pid-mønstre som heftet).
const STEG = arbeidsbenk.monteringPlan(BAR)
const passer = (pid: string, m: string) => (m.endsWith('*') ? pid.startsWith(m.slice(0, -1)) : pid === m)
const stegFor = (nokkel: string) => {
  const pid = nokkel.replace(/^hull:/, '')
  return STEG.findIndex((s) => s.deler?.some((m) => passer(pid, m)))
}
const BYGGESTEG = [...new Set(BYGG.deler.map((d) => stegFor(d.nokkel)).filter((i) => i >= 0))].sort((a, b) => a - b)

// --- Bildeplassering per scene -----------------------------------------------------
type Rekt = { x: number; y: number; w: number; h: number }
const R = (x: number, y: number, w: number, h: number): Rekt => ({ x, y, w, h })
const RAMME: Record<string, Rekt> = REEL
  ? { midt: R(80, 760, 920, 820), lav: R(90, 880, 900, 760), cta: R(90, 640, 900, 700) }
  : { midt: R(860, 170, 960, 760), lav: R(860, 210, 960, 720), cta: R(900, 180, 900, 720) }
const mix = (a: Rekt, b: Rekt, p: number): Rekt => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) })

type Overlegg = {
  kort: Array<{ x: number; y: number; tittel: string; tekst: string; p: number; ny: boolean }>
  maal?: { x0: number; x1: number; y: number; lengde: number; p: number }
  steg?: { nr: number; tittel: string; p: number }
}

/** Setter opp 3D for tiden t og returnerer det som skal tegnes oppå (DOM). */
function render3d(t: number): { opasitet: number; ov: Overlegg } {
  for (const m of [HEL, BYGG, ...TILV, ...lengdeCache.values()]) m.rot.visible = false
  const ov: Overlegg = { kort: [] }
  let modell: Modell | null = null
  let yaw = -0.6, pitch = 0.32, rekt = RAMME.midt
  let opasitet = 1

  const akt = aktivScene(t)
  if (akt === 'logo' || akt === 'krok') {
    // Krok: hele snekkerbenken, langsom kamerakjøring inn fra siden.
    modell = HEL
    const e = sceneSlutt('krok')
    const p = easeInOut(prog(t, Math.max(0, S.logo + 0.6), e - Math.max(0, S.logo)))
    yaw = lerp(-1.05, -0.55, p)
    pitch = lerp(0.2, 0.3, p)
    opasitet = vindu(t, S.krok - 0.1, e + 0.25, 0.7)
    for (const d of modell.deler) settSynlig(d, 1)
  } else if (akt === 'bygg') {
    // Bygg: delene faller på plass steg for steg.
    modell = BYGG
    const e = sceneSlutt('bygg')
    const start = S.bygg + 0.5, varighet = e - S.bygg - 1.6
    const perSteg = varighet / BYGGESTEG.length
    yaw = lerp(-0.42, -0.72, easeInOut(prog(t, S.bygg, e - S.bygg)))
    pitch = 0.36
    opasitet = vindu(t, S.bygg + 0.1, e + 0.2, 0.4)
    const tellere = new Map<number, number>()
    for (const d of modell.deler) {
      const st = BYGGESTEG.indexOf(stegFor(d.nokkel))
      const nr = tellere.get(st) ?? 0
      tellere.set(st, nr + 1)
      settSynlig(d, st < 0 ? 1 : prog(t, start + st * perSteg + Math.min(nr * 0.045, perSteg * 0.5), 0.5))
    }
    const aktiv = clamp(Math.floor((t - start) / perSteg), 0, BYGGESTEG.length - 1)
    const s = STEG[BYGGESTEG[aktiv]]
    // Stegnavnet bare når hvert steg står lenge nok til å leses.
    if (perSteg > 0.55) ov.steg = { nr: BYGGESTEG[aktiv] + 1, tittel: s.tittel, p: vindu(t, start, e - 0.4, 0.4) }
  } else if (akt === 'mulig') {
    // Mulighetene: tilvalgene legges på ett for ett.
    const slutt = sceneSlutt('mulig')
    const start = S.mulig + (REEL ? 0.6 : 1.4)
    const per = (slutt - start - 0.5) / TILVALG.length
    const k = clamp(Math.floor((t - start) / per) + 1, 0, TILVALG.length)
    modell = TILV[k]
    const forrige = new Set(TILV[Math.max(0, k - 1)].deler.map((d) => d.nokkel))
    const pk = prog(t, start + (k - 1) * per, 0.55)
    for (const d of modell.deler) settSynlig(d, k > 0 && !forrige.has(d.nokkel) ? pk : 1)
    yaw = lerp(-0.72, -0.5, easeInOut(prog(t, S.mulig, slutt - S.mulig)))
    pitch = lerp(0.36, 0.42, easeInOut(prog(t, S.mulig, slutt - S.mulig)))
    opasitet = vindu(t, S.mulig - 0.2, slutt + 0.1, 0.4)
    plasser(yaw, pitch, BOKS, rekt)
    for (let i = 0; i < k; i++) {
      const a = modell.ankre.get(TILVALG[i].id)
      const sk = a ? tilSkjerm(a) : { x: NaN, y: NaN, foran: false }
      ov.kort.push({ ...sk, tittel: TILVALG[i].tittel, tekst: TILVALG[i].tekst, p: prog(t, start + i * per + 0.15, 0.6), ny: i === k - 1 })
    }
  } else if (akt === 'maal') {
    // Mål: lengden dras fra 210 til 250, ned til 150 og tilbake.
    const e = sceneSlutt('maal')
    const p = prog(t, S.maal + 0.5, e - S.maal - 1.2)
    const l = p < 0.33 ? lerp(210, 250, easeInOut(p / 0.33)) : p < 0.7 ? lerp(250, 150, easeInOut((p - 0.33) / 0.37)) : lerp(150, 210, easeInOut((p - 0.7) / 0.3))
    modell = medLengde(l)
    for (const d of modell.deler) settSynlig(d, 1)
    yaw = -0.18
    pitch = 0.26
    rekt = RAMME.lav
    opasitet = vindu(t, S.maal - 0.1, e + 0.1, 0.4)
    plasser(yaw, pitch, BOKS.clone().expandByVector(new THREE.Vector3(0.22, 0, 0)), rekt)
    const bb = new THREE.Box3().setFromObject(((modell.rot.visible = true), modell.rot))
    const a = tilSkjerm(new THREE.Vector3(bb.min.x, bb.max.y + 0.09, bb.max.z))
    const b = tilSkjerm(new THREE.Vector3(bb.max.x, bb.max.y + 0.09, bb.max.z))
    ov.maal = { x0: a.x, x1: b.x, y: (a.y + b.y) / 2, lengde: Math.round(l), p: vindu(t, S.maal + 0.3, e - 0.2, 0.4) }
  } else if (akt === 'cta') {
    modell = HEL
    for (const d of modell.deler) settSynlig(d, 1)
    const p = easeInOut(prog(t, S.cta, S.slutt - S.cta))
    yaw = lerp(0.55, 0.25, p)
    pitch = lerp(0.24, 0.3, p)
    rekt = RAMME.cta
    opasitet = vindu(t, S.cta + 0.1, S.slutt + 5, 0.8)
  }

  if (!modell || opasitet <= 0.001) return { opasitet: 0, ov }
  modell.rot.visible = true
  if (akt !== 'mulig' && akt !== 'maal') plasser(yaw, pitch, BOKS, rekt)
  renderer.render(scene, cam)
  return { opasitet, ov }
}

// --- Hefte-sider -------------------------------------------------------------------
let SIDER: Array<{ svg: string; navn: string; liggende: boolean }> = []
const Side = memo(function Side({ svg }: { svg: string }) {
  return <div className="side" style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />
})

function studiobilde(c: Cfg): string {
  const cv = document.createElement('canvas')
  cv.width = 1530
  cv.height = 1000
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, alpha: true })
  r.setClearColor(0x000000, 0)
  r.toneMapping = THREE.NeutralToneMapping
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFSoftShadowMap
  const s = new THREE.Scene()
  s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture
  s.environmentIntensity = 0.55
  s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
  const l = new THREE.DirectionalLight(0xfff1e0, 1.9)
  l.position.set(3, 5, 2)
  l.castShadow = true
  l.shadow.mapSize.set(2048, 2048)
  Object.assign(l.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 })
  s.add(l)
  const g = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.18 }))
  g.rotation.x = -Math.PI / 2
  g.receiveShadow = true
  s.add(g)
  const m = arbeidsbenk.buildMesh(c, { woodTexture: tre })
  m.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      retteTreUv(o as THREE.Mesh)
      o.castShadow = true
    }
  })
  s.add(m)
  const bb = new THREE.Box3().setFromObject(m)
  const ct = bb.getCenter(new THREE.Vector3())
  const rr = bb.getSize(new THREE.Vector3()).length()
  const k = new THREE.PerspectiveCamera(26, 1.53, 0.01, 30)
  k.position.set(ct.x + Math.sin(-0.55) * rr * 2.3, ct.y + rr * 0.55, ct.z + Math.cos(-0.55) * rr * 2.3)
  k.lookAt(ct)
  r.render(s, k)
  const url = cv.toDataURL('image/png')
  r.dispose()
  return url
}

/** Sidene som vises i hefte-scenen: omslag, verktøy, delene, kappeplan, plateoppdeling, tegning, montering. */
const VALGTE = REEL ? ['Omslag', 'Delene', 'Kappliste:2', 'T-01', 'Montering:7'] : ['Omslag', 'Før du starter', 'Delene', 'Kappliste:2', 'Kappliste:3', 'T-01', 'Montering:5', 'Montering:7']
function velgSider() {
  return VALGTE.map((v) => {
    const [navn, nr] = v.split(':')
    const treff = SIDER.map((s, i) => (s.navn.startsWith(navn) ? i : -1)).filter((i) => i >= 0)
    return treff[Math.min(treff.length - 1, Number(nr ?? 1) - 1)] ?? 0
  })
}
let HEFTE_UTVALG: number[] = []

function HefteScene({ t }: { t: number }) {
  const s0 = S.hefte
  const sl = sceneSlutt('hefte')
  const o = vindu(t, s0, sl, 0.5)
  if (o <= 0) return null
  const pw = REEL ? 560 : 520
  const sider = HEFTE_UTVALG.map((i) => SIDER[i]).filter(Boolean)
  const midtX = REEL ? W / 2 : 1340
  const midtY = REEL ? 1290 : 560
  const per = (sl - s0 - 1.8) / Math.max(1, sider.length - 1)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o }}>
      <Overskrift t={t} s={s0} eyebrow={TEKST.hefte.eyebrow} tittel={TEKST.hefte.tittel} top={REEL ? 200 : 210} />
      <div style={{ position: 'absolute', ...(REEL ? { top: 520, left: 120, right: 120 } : { top: 520, left: 140, width: 640 }) }}>
        {HEFTE_INNHOLD.map((linje, i) => (
          <div key={linje} style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: REEL ? 14 : 18, fontSize: REEL ? 32 : 30, fontWeight: 540, color: C.ink, letterSpacing: '-0.01em', ...inn(t, s0 + 0.9 + i * per * 0.9, 0.5, 14) }}>
            <Hake size={REEL ? 36 : 36} />
            {linje}
          </div>
        ))}
        <div style={{ ...mono, marginTop: REEL ? 22 : 28, fontSize: REEL ? 22 : 20, color: C.dempet, ...inn(t, s0 + 1.6, 0.6, 10) }}>
          PDF · {SIDER.length} sider · Tilpasset dine mål
        </div>
      </div>
      {sider.map((side, i) => {
        // Sidene legger seg oppå hverandre som en vifte – den nyeste foran.
        const p = easeOut(prog(t, s0 + 0.4 + i * per, 0.75))
        const vist = sider.length - 1 - i
        const etter = clamp((t - (s0 + 0.4 + i * per)) / per - 1, 0, sider.length)
        const forsk = Math.min(etter, 2)
        const sw = side.liggende ? pw * 1.414 : pw
        const sh = side.liggende ? pw : pw * 1.414
        const x = midtX - sw / 2 + (1 - p) * 260 - forsk * (REEL ? 40 : 60)
        const y = midtY - sh / 2 + (1 - p) * 30 - forsk * 18
        const rot = lerp(8, -2 + (i % 2 ? 1.5 : -1.5), p) - forsk * 2.2
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: sw,
              height: sh,
              background: '#fff',
              borderRadius: 6,
              overflow: 'hidden',
              boxShadow: `0 ${30 - forsk * 6}px ${80 - forsk * 14}px rgba(60,45,30,${0.2 - forsk * 0.03}), 0 2px 6px rgba(0,0,0,0.06)`,
              transform: `rotate(${rot}deg) scale(${1 - forsk * 0.05})`,
              opacity: clamp(p * 3) * (1 - clamp(etter - 2)),
              zIndex: 10 + i,
              filter: `brightness(${1 - forsk * 0.04})`,
            }}
            data-vist={vist}
          >
            <Side svg={side.svg} />
          </div>
        )
      })}
    </div>
  )
}

// --- Gavekort -------------------------------------------------------------------------
function Gavekort({ bredde, belop = GAVE ? 499 : 500, hilsen = 'Nå blir det endelig bygget en ordentlig benk.' }: { bredde: number; belop?: number; hilsen?: string }) {
  const k = bredde / 560
  return (
    <div
      style={{
        position: 'relative',
        width: bredde,
        height: 330 * k,
        borderRadius: 22 * k,
        overflow: 'hidden',
        background: `linear-gradient(145deg, #2d3136 0%, ${C.grafitt} 55%, #1c1e21 100%)`,
        color: '#f4efe7',
        boxShadow: '0 50px 110px rgba(40,30,20,0.32), 0 6px 18px rgba(0,0,0,0.18)',
        fontFamily: '"Geist", sans-serif',
      }}
    >
      {/* Blåkopi-rutenett */}
      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: `${22 * k}px ${22 * k}px` }} />
      {/* Strektegning av en snekkerbenk med mål */}
      <svg viewBox="0 0 240 170" style={{ position: 'absolute', right: 22 * k, bottom: 62 * k, width: 200 * k, opacity: 0.42 }} fill="none" stroke="#e7b89c" strokeWidth="1.3">
        <rect x="20" y="52" width="200" height="14" />
        <path d="M196 52 v-6 h24 v20" />
        <rect x="34" y="66" width="12" height="80" />
        <rect x="194" y="66" width="12" height="80" />
        <path d="M46 126 H194 M46 76 H194" />
        <rect x="120" y="96" width="62" height="30" />
        <path d="M120 106 h62 M120 116 h62" />
        {[40, 60, 80, 100, 120, 140, 160].map((x) => (
          <circle key={x} cx={x} cy="58" r="1.6" />
        ))}
        <path d="M20 160 H220 M20 155 v10 M220 155 v10" strokeWidth="0.9" />
        <text x="120" y="168" textAnchor="middle" fill="#e7b89c" stroke="none" fontSize="9" fontFamily="Geist Mono">2100</text>
      </svg>
      <div style={{ position: 'absolute', top: 26 * k, left: 30 * k, right: 30 * k, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div dangerouslySetInnerHTML={{ __html: LOGO('#f4efe7') }} style={{ height: 22 * k, width: (22 * k * 545) / 148 }} />
        <div style={{ ...mono, fontSize: 10.5 * k, color: 'rgba(244,239,231,0.7)' }}>Gavekort · byggeplaner</div>
      </div>
      <div style={{ position: 'absolute', top: 92 * k, left: 30 * k }}>
        <div style={{ fontSize: 64 * k, fontWeight: 650, letterSpacing: '-0.04em', lineHeight: 1 }}>{belop} kr</div>
        <div style={{ marginTop: 14 * k, fontSize: 19 * k, fontWeight: 560 }}>Til pappa</div>
        <div style={{ marginTop: 6 * k, fontSize: 21 * k, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', color: '#e7b89c', maxWidth: 270 * k, lineHeight: 1.2 }}>«{hilsen}»</div>
      </div>
      <div style={{ position: 'absolute', left: 30 * k, bottom: 24 * k, display: 'flex', gap: 30 * k, alignItems: 'flex-end' }}>
        <div>
          <div style={{ ...mono, fontSize: 9 * k, color: 'rgba(244,239,231,0.55)' }}>Gavekode</div>
          <div style={{ fontFamily: '"Geist Mono", monospace', fontSize: 18 * k, letterSpacing: '0.12em', marginTop: 4 * k }}>K7QM-4BXN</div>
        </div>
        <div style={{ fontSize: 11 * k, color: 'rgba(244,239,231,0.7)', lineHeight: 1.4 }}>
          Løs inn på <b style={{ color: '#f4efe7' }}>minio.no/gavekort</b>
          <br />
          Gyldig i 3 år
        </div>
      </div>
    </div>
  )
}

function GaveScene({ t }: { t: number }) {
  const s0 = S.gave
  const sl = sceneSlutt('gave')
  const o = vindu(t, s0, sl, 0.5)
  if (o <= 0) return null
  const p = easeOutBack(prog(t, s0 + 0.35, 0.9))
  const svev = Math.sin((t - s0) * 1.3) * 6
  const rot = lerp(-14, -4, easeOut(prog(t, s0 + 0.35, 1.2))) + Math.sin((t - s0) * 0.9) * 0.6
  const kortB = REEL ? 860 : 820
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o }}>
      <Overskrift t={t} s={s0} eyebrow={TEKST.gave.eyebrow} tittel={TEKST.gave.tittel} top={REEL ? 200 : 250} />
      <div style={{ position: 'absolute', ...(REEL ? { top: 520, left: 0, right: 0, textAlign: 'center' } : { top: 540, left: 140, width: 660 }), fontSize: REEL ? 34 : 31, lineHeight: 1.4, color: C.dempet, fontWeight: 450, ...inn(t, s0 + 0.5, 0.7, 14) }}>
        Et gavekort fra Minio – mottakeren
        <br />
        tegner sin egen benk og laster ned heftet.
      </div>
      <div style={{ position: 'absolute', ...(REEL ? { top: 700, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' } : { top: 700, left: 140, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }), gap: 14 }}>
        {GAVE_PUNKTER.map((g, i) => (
          <div key={g} style={inn(t, s0 + 1.1 + i * 0.3, 0.5, 14)}>
            <Pille>
              <Hake size={30} />
              {g}
            </Pille>
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: REEL ? (W - kortB) / 2 : 1000,
          top: REEL ? 1060 : 300,
          transform: `translateY(${(1 - p) * 120 + svev}px) rotate(${rot}deg) scale(${0.9 + 0.1 * p})`,
          opacity: clamp(p * 1.5),
          transformOrigin: '50% 60%',
        }}
      >
        <Gavekort bredde={kortB} />
      </div>
    </div>
  )
}

// --- Hovedscene -------------------------------------------------------------------------
function Scene({ t, tre3d }: { t: number; tre3d: { opasitet: number; ov: Overlegg } }) {
  const logoUt = 1 - easeInOut(prog(t, S.krok - 0.35, 0.6))
  const logoP = easeOut(prog(t, 0.25, 1.4))
  const { ov } = tre3d
  const ctaO = vindu(t, S.cta, S.slutt + 5, 0.6)

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bg }}>
      {/* Lys studiobakgrunn med svakt lys fra oven og et fint rutenett i gulvet */}
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(90% 70% at ${REEL ? '50% 55%' : '66% 45%'}, ${C.bgLys} 0%, ${C.bg} 62%, #ebe7e0 100%)` }} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `linear-gradient(${C.linje} 1px, transparent 1px), linear-gradient(90deg, ${C.linje} 1px, transparent 1px)`,
          backgroundSize: '80px 80px',
          opacity: 0.18,
          maskImage: 'radial-gradient(70% 60% at 50% 50%, black 0%, transparent 100%)',
        }}
      />

      {/* 3D-lerretet */}
      <div
        ref={(el) => {
          if (el && canvas.parentElement !== el) el.appendChild(canvas)
        }}
        style={{ position: 'absolute', inset: 0, opacity: tre3d.opasitet, visibility: tre3d.opasitet > 0 ? 'visible' : 'hidden' }}
      />

      {/* 0 · Logo */}
      {logoUt > 0 && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: logoUt, background: C.bg }}>
          <div style={{ position: 'relative', opacity: logoP, transform: `scale(${lerp(0.94, 1, logoP)})`, filter: `blur(${(1 - logoP) * 8}px)` }}>
            <Logo height={REEL ? 150 : 140} />
          </div>
          <div style={{ height: 2, width: lerp(0, REEL ? 360 : 420, easeInOut(prog(t, 0.9, 1.1))), background: C.accent, marginTop: 44, borderRadius: 2 }} />
          <div style={{ ...mono, marginTop: 34, fontSize: REEL ? 26 : 24, color: C.dempet, ...inn(t, 1.4, 0.8, 10) }}>{TEKST.logoUnder}</div>
        </div>
      )}

      {/* 1 · Krok */}
      {vindu(t, S.krok, sceneSlutt('krok')) > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, S.krok, sceneSlutt('krok')) }}>
          <Overskrift t={t} s={S.krok + 0.2} eyebrow={TEKST.krok.eyebrow} tittel={TEKST.krok.tittel} top={REEL ? 220 : 330} size={REEL ? 96 : 92} />
        </div>
      )}

      {/* 2 · Bygg */}
      {vindu(t, S.bygg, sceneSlutt('bygg')) > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, S.bygg, sceneSlutt('bygg')) }}>
          <Overskrift t={t} s={S.bygg} eyebrow={TEKST.bygg.eyebrow} tittel={TEKST.bygg.tittel} top={REEL ? 220 : 330} />
          {ov.steg && (
            <div style={{ position: 'absolute', ...(REEL ? { top: 1640, left: 0, right: 0, display: 'flex', justifyContent: 'center' } : { top: 640, left: 140 }), opacity: ov.steg.p }}>
              <Pille>
                <span style={{ ...mono, fontSize: REEL ? 22 : 19, color: C.accent }}>Steg {ov.steg.nr}</span>
                <span key={ov.steg.nr}>{ov.steg.tittel}</span>
              </Pille>
            </div>
          )}
        </div>
      )}

      {/* 3 · Mulighetene */}
      {S.mulig < S.slutt && vindu(t, S.mulig, sceneSlutt('mulig')) > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, S.mulig, sceneSlutt('mulig')) }}>
          <Overskrift t={t} s={S.mulig} eyebrow={TEKST.mulig.eyebrow} tittel={TEKST.mulig.tittel} top={REEL ? 220 : 300} />
          {/* Tilvalgslista – hukes av etter hvert som de legges på modellen */}
          <div
            style={{
              position: 'absolute',
              ...(REEL
                ? { top: 1560, left: 90, right: 90, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 30, rowGap: 22 }
                : { top: 560, left: 140, display: 'flex', flexDirection: 'column', gap: 18 }),
            }}
          >
            {TILVALG.map((v, i) => {
              const p = easeOut(ov.kort[i]?.p ?? 0)
              return (
                <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: REEL ? 32 : 30, fontWeight: 560, letterSpacing: '-0.01em', color: p > 0.5 ? C.ink : 'rgba(29,27,24,0.32)', ...inn(t, S.mulig + 0.5 + i * 0.08, 0.5, 10) }}>
                  <span style={{ position: 'relative', width: 34, height: 34, borderRadius: 17, border: `2px solid ${p > 0.05 ? C.accent : 'rgba(29,27,24,0.2)'}`, background: `rgba(181,86,42,${p})`, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 700, flexShrink: 0, transform: `scale(${1 + 0.25 * Math.sin(p * Math.PI)})` }}>
                    <span style={{ opacity: p }}>✓</span>
                  </span>
                  {v.tittel}
                </div>
              )
            })}
          </div>
          <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
            {ov.kort.map((k) =>
              Number.isFinite(k.x) && k.p > 0 ? (
                <g key={k.tittel} opacity={clamp(k.p * 1.6)}>
                  {k.ny && <line x1={k.x} y1={k.y - 12} x2={k.x} y2={k.y - 96 * easeOut(k.p)} stroke={C.accent} strokeOpacity={0.8} strokeWidth={2} />}
                  {k.ny && <circle cx={k.x} cy={k.y} r={20 + 26 * easeOut(prog(k.p, 0, 1))} fill="none" stroke={C.accent} strokeOpacity={0.45 * (1 - k.p)} strokeWidth={3} />}
                  <circle cx={k.x} cy={k.y} r={k.ny ? 11 : 7} fill="#fff" stroke={C.accent} strokeWidth={k.ny ? 4 : 3} />
                </g>
              ) : null,
            )}
          </svg>
          {ov.kort
            .filter((k) => k.ny && Number.isFinite(k.x))
            .map((k) => {
              const halv = REEL ? 240 : 200
              const cx = clamp(k.x, (REEL ? 40 : 820) + halv, W - 40 - halv)
              return (
                <div
                  key={k.tittel}
                  style={{
                    position: 'absolute',
                    left: cx,
                    top: k.y - 96 * easeOut(k.p),
                    transform: `translate(-50%, -100%) scale(${lerp(0.88, 1, easeOut(k.p))})`,
                    transformOrigin: '50% 100%',
                    opacity: clamp(k.p * 1.8),
                    padding: REEL ? '20px 28px' : '18px 26px',
                    borderRadius: 20,
                    background: C.kort,
                    border: '1.5px solid rgba(181,86,42,0.3)',
                    boxShadow: '0 22px 60px rgba(60,45,30,0.18)',
                    whiteSpace: 'nowrap',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ ...mono, fontSize: REEL ? 18 : 15, color: C.accent }}>Tilvalg</div>
                  <div style={{ fontSize: REEL ? 38 : 32, fontWeight: 650, letterSpacing: '-0.02em', marginTop: 4 }}>{k.tittel}</div>
                  <div style={{ fontSize: REEL ? 25 : 21, color: C.dempet, marginTop: 4 }}>{k.tekst}</div>
                </div>
              )
            })}
        </div>
      )}

      {/* 4 · Mål */}
      {S.maal < S.slutt && vindu(t, S.maal, sceneSlutt('maal')) > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, S.maal, sceneSlutt('maal')) }}>
          <Overskrift t={t} s={S.maal} eyebrow={TEKST.maal.eyebrow} tittel={TEKST.maal.tittel} top={330} />
          <div style={{ position: 'absolute', top: 600, left: 140, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}>
            <div style={inn(t, S.maal + 0.7, 0.5, 12)}>
              <Pille>
                <span style={{ ...mono, fontSize: 18, color: C.accent }}>Lengde</span> 120–250 cm
              </Pille>
            </div>
            <div style={inn(t, S.maal + 1.0, 0.5, 12)}>
              <Pille>
                <span style={{ ...mono, fontSize: 18, color: C.accent }}>Kroppshøyde 180</span> → benkhøyde 93 cm
              </Pille>
            </div>
          </div>
          {ov.maal && (
            <svg width={W} height={H} style={{ position: 'absolute', inset: 0, opacity: ov.maal.p }}>
              <line x1={ov.maal.x0} y1={ov.maal.y} x2={ov.maal.x1} y2={ov.maal.y} stroke={C.accent} strokeWidth={2.5} />
              <line x1={ov.maal.x0} y1={ov.maal.y - 14} x2={ov.maal.x0} y2={ov.maal.y + 14} stroke={C.accent} strokeWidth={2.5} />
              <line x1={ov.maal.x1} y1={ov.maal.y - 14} x2={ov.maal.x1} y2={ov.maal.y + 14} stroke={C.accent} strokeWidth={2.5} />
              <rect x={(ov.maal.x0 + ov.maal.x1) / 2 - 92} y={ov.maal.y - 30} width={184} height={60} rx={30} fill="#fff" stroke={C.accent} strokeWidth={2} />
              <text x={(ov.maal.x0 + ov.maal.x1) / 2} y={ov.maal.y + 11} textAnchor="middle" fontFamily="Geist Mono" fontSize={30} fontWeight={500} fill={C.ink}>
                {ov.maal.lengde} cm
              </text>
            </svg>
          )}
        </div>
      )}

      {/* 5 · Hefte */}
      <HefteScene t={t} />

      {/* 6 · Gave */}
      <GaveScene t={t} />

      {/* 7 · CTA */}
      {ctaO > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: ctaO }}>
          <div style={REEL ? { position: 'absolute', top: 190, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...inn(t, S.cta, 0.7, 12) } : { position: 'absolute', top: 170, left: 140, ...inn(t, S.cta, 0.7, 12) }}>
            <Logo height={REEL ? 70 : 58} />
          </div>
          <Overskrift t={t} s={S.cta + 0.25} eyebrow={TEKST.cta.eyebrow} tittel={TEKST.cta.tittel} top={REEL ? 340 : 330} size={REEL ? 110 : 104} />
          <div style={{ position: 'absolute', ...(REEL ? { top: 1400, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' } : { top: 500, left: 140, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }), gap: 22 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, ...inn(t, S.cta + 0.7, 0.6, 14) }}>
              <span style={{ fontSize: REEL ? 96 : 92, fontWeight: 660, letterSpacing: '-0.045em', color: C.accent }}>{CTA.pris}</span>
              <span style={{ fontSize: REEL ? 30 : 28, color: C.dempet }}>{CTA.prisUnder}</span>
            </div>
            <div style={{ fontSize: REEL ? 30 : 28, color: C.dempet, ...inn(t, S.cta + 1.0, 0.6, 12) }}>{CTA.linje}</div>
            <div style={{ marginTop: 14, ...inn(t, S.cta + 1.4, 0.6, 12) }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 16,
                  padding: REEL ? '24px 38px' : '22px 34px',
                  borderRadius: 999,
                  background: C.ink,
                  color: '#fbfaf7',
                  fontSize: REEL ? 34 : 30,
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  boxShadow: '0 18px 40px rgba(29,27,24,0.22)',
                }}
              >
                {CTA.url}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// --- Oppstart ----------------------------------------------------------------------------
const root = createRoot(document.getElementById('root')!)
function Miniatyr() {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bg }}>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(80% 90% at 68% 50%, ${C.bgLys} 0%, ${C.bg} 60%, #e8e3da 100%)` }} />
      <div
        ref={(el) => {
          if (el && canvas.parentElement !== el) el.appendChild(canvas)
        }}
        style={{ position: 'absolute', inset: 0 }}
      />
      <div style={{ position: 'absolute', top: 44, left: 56 }}>
        <Logo height={40} />
      </div>
      <div style={{ position: 'absolute', top: 170, left: 56, width: 640 }}>
        <div style={{ display: 'inline-block', ...mono, fontSize: 19, fontWeight: 500, color: '#fff', background: C.accent, padding: '9px 16px', borderRadius: 8 }}>Monteringshefte · PDF</div>
        <div style={{ marginTop: 22, fontSize: 86, fontWeight: 680, lineHeight: 0.98, letterSpacing: '-0.05em' }}>Bygg din egen</div>
        <div style={{ fontSize: 124, lineHeight: 0.95, color: C.accent, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, letterSpacing: '-0.03em', marginLeft: -4 }}>snekkerbenk</div>
        <div style={{ marginTop: 30, display: 'flex', gap: 10 }}>
          {['Kappliste', 'Tegninger', 'Steg for steg'].map((k) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', borderRadius: 999, background: '#fff', border: `1.5px solid ${C.linje}`, fontSize: 24, fontWeight: 600, boxShadow: '0 6px 18px rgba(60,45,30,0.08)' }}>
              <span style={{ color: C.accent }}>✓</span>
              {k}
            </span>
          ))}
        </div>
      </div>
      {/* Prismerke */}
      <div style={{ position: 'absolute', right: 70, bottom: 58, width: 170, height: 170, borderRadius: 85, background: C.ink, color: '#fbfaf7', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: 'rotate(-8deg)', boxShadow: '0 16px 40px rgba(29,27,24,0.3)' }}>
        <div style={{ ...mono, fontSize: 15, opacity: 0.75 }}>Kun</div>
        <div style={{ fontSize: 54, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1 }}>449,-</div>
      </div>
    </div>
  )
}

/** Stillbilde til gavekort-kampanjen: benken i 3D med gavekortet foran. */
function Plakat({ p }: { p: NonNullable<typeof PLAKAT> }) {
  const story = p.story
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: '"Geist", sans-serif', color: C.ink, background: C.bg }}>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(90% 60% at 50% ${story ? '52%' : '58%'}, ${C.bgLys} 0%, ${C.bg} 60%, #e8e3da 100%)` }} />
      <div
        ref={(el) => {
          if (el && canvas.parentElement !== el) el.appendChild(canvas)
        }}
        style={{ position: 'absolute', inset: 0 }}
      />
      <div style={{ position: 'absolute', top: story ? 150 : 70, left: story ? 0 : 72, right: story ? 0 : undefined, display: 'flex', justifyContent: story ? 'center' : 'flex-start' }}>
        <Logo height={story ? 52 : 40} />
      </div>
      <div style={{ position: 'absolute', top: story ? 290 : 160, left: story ? 70 : 72, right: 70, textAlign: story ? 'center' : 'left' }}>
        <div style={{ ...mono, fontSize: story ? 28 : 24, color: C.accent, fontWeight: 500 }}>{p.eyebrow}</div>
        <div style={{ marginTop: 18, fontSize: story ? 112 : 100, fontWeight: 660, lineHeight: 1.0, letterSpacing: '-0.045em' }}>
          <Linjer tekst={p.tittel} />
        </div>
        <div style={{ marginTop: 24, fontSize: story ? 40 : 32, lineHeight: 1.3, color: C.dempet, fontWeight: 480, maxWidth: story ? undefined : 860, whiteSpace: 'pre-line' }}>{p.under}</div>
      </div>
      {!p.utenKort && (
        <div style={{ position: 'absolute', ...(story ? { left: 300, top: 1290 } : { left: 470, top: 895 }), transform: 'rotate(-6deg)' }}>
          <Gavekort bredde={story ? 640 : 540} belop={499} hilsen={p.hilsen} />
        </div>
      )}
      {story ? (
        <div style={{ position: 'absolute', left: 190, right: 190, top: 1690, height: 150, borderRadius: 36, border: '3px dashed rgba(29,27,24,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', ...mono, fontSize: 22, color: 'rgba(29,27,24,0.28)' }}>
          Lenke-klistremerke
        </div>
      ) : (
        p.url && (
          <div style={{ position: 'absolute', left: 72, bottom: 72, display: 'inline-flex', padding: '20px 32px', borderRadius: 999, background: C.ink, color: '#fbfaf7', fontSize: 34, fontWeight: 600, boxShadow: '0 16px 40px rgba(29,27,24,0.22)' }}>
            {p.url}
          </div>
        )
      )}
    </div>
  )
}

function setTime(t: number) {
  if (PLAKAT) {
    for (const m of [HEL, BYGG, ...TILV]) m.rot.visible = false
    HEL.rot.visible = true
    for (const d of HEL.deler) settSynlig(d, 1)
    plasser(-0.55, 0.32, BOKS, PLAKAT.story ? { x: 70, y: 760, w: 940, h: 560 } : PLAKAT.utenKort ? { x: 60, y: 600, w: 960, h: 520 } : { x: 90, y: 575, w: 900, h: 400 })
    renderer.render(scene, cam)
    flushSync(() => root.render(<Plakat p={PLAKAT} />))
    return
  }
  if (MINIATYR) {
    for (const m of [HEL, BYGG, ...TILV]) m.rot.visible = false
    HEL.rot.visible = true
    for (const d of HEL.deler) settSynlig(d, 1)
    plasser(-0.5, 0.3, BOKS, { x: 600, y: 70, w: 660, h: 520 })
    renderer.render(scene, cam)
    flushSync(() => root.render(<Miniatyr />))
    return
  }
  const tre3d = render3d(t)
  flushSync(() => root.render(<Scene t={t} tre3d={tre3d} />))
}

declare global {
  interface Window {
    ready: Promise<void>
    DURATION: number
    setTime: (t: number) => void
    sider: string[]
  }
}
window.DURATION = DURATION
window.setTime = setTime
window.ready = (async () => {
  const sider = await planForhandsvisning(
    { template: arbeidsbenk as unknown as ProductTemplate, config: SNEKKER, bom: arbeidsbenk.beregn(SNEKKER), images: { assembled: studiobilde(SNEKKER) } },
    false,
  )
  SIDER = sider.map((s) => ({ svg: s.svg, navn: s.navn, liggende: /viewBox="0 0 297/.test(s.svg) }))
  HEFTE_UTVALG = velgSider()
  window.sider = SIDER.map((s) => s.navn)
  ;(window as unknown as { svgs: string[] }).svgs = SIDER.map((s) => s.svg)
  // Last alle snitt før første bilde – ellers blir tekst usynlig mens fonten lastes (display=block).
  await Promise.all(
    ['400 40px Geist', '450 40px Geist', '540 40px Geist', '560 40px Geist', '600 40px Geist', '650 40px Geist', '700 40px Geist', '500 40px "Geist Mono"', '400 40px "Geist Mono"', 'italic 600 40px "Cormorant Garamond"', 'italic 500 40px "Cormorant Garamond"'].map((f) => document.fonts.load(f, 'Aa æøå ÆØÅ 0123456789 ×–«»')),
  )
  await document.fonts.ready
  setTime(Number(params.get('t') ?? 0))
})()
