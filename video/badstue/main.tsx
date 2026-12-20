/**
 * Badstue-promo (lys video, bare tekst og musikk) – samme opplegg som
 * snekkerbenken. Tidsstyrt: render.mjs kaller window.setTime(t) for hvert bilde.
 *   http://localhost:5199/video/badstue.html?short=bred   (1920 × 1080)
 *   http://localhost:5199/video/badstue.html?short=reel   (1080 × 1920)
 *   http://localhost:5199/video/badstue.html?short=gave   (gave-reel)
 * Manus og tider: ./manus.ts
 *
 * All 3D er de ekte modellene fra designverktøyet (templates/badstue.ts), og
 * sidene i plan-scenen er de ekte sidene fra byggeplanen.
 */
import { memo, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeWoodTexture } from '../../src/designer/woodTexture'
import { retteTreUv } from '../../src/designer/treUv'
import { badstue, type BadstueConfig } from '../../src/designer/templates/badstue'
import { TRINN_NAVN, TRINN, trinnIModell } from '../../src/designer/byggetrinn'
import { planForhandsvisning } from '../../src/designer/pdf'
import type { ProductTemplate } from '../../src/designer/types'
import logoSvg from '../../public/images/branding/logo_navbar.svg?raw'
import { CTA_TEKST, GAVE_PUNKTER, HEFTE_INNHOLD, HILSEN, INNE, MODELLER, PLAKATER, TEKST as TEKST_PLAN, TEKST_GAVE, TIDER, type SceneId } from './manus'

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
type Cfg = BadstueConfig
const cfgFor = (id: string): Cfg => ({ ...badstue.defaultConfig, ...badstue.presets!.find((p) => p.id === id)!.config }) as Cfg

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
scene.environmentIntensity = 0.6
scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4cc, 0.4))
const sol = new THREE.DirectionalLight(0xfff0de, 1.9)
sol.position.set(-3.2, 7.5, 5.2)
sol.castShadow = true
sol.shadow.mapSize.set(4096, 4096)
sol.shadow.radius = 6
sol.shadow.bias = -0.0003
sol.shadow.normalBias = 0.003
Object.assign(sol.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 0.5, far: 20 })
scene.add(sol)
const fyll = new THREE.DirectionalLight(0xe4ecff, 0.35)
fyll.position.set(4, 2, -3)
scene.add(fyll)
const gulv = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.17 }))
gulv.rotation.x = -Math.PI / 2
gulv.receiveShadow = true
scene.add(gulv)
const cam = new THREE.PerspectiveCamera(26, W / H, 0.05, 80)

const tre = makeWoodTexture()
type Del = { o: THREE.Object3D; mats: THREE.Material[]; y0: number; trinn: number; h: number; foran: boolean }
type Modell = { rot: THREE.Group; deler: Del[]; boks: THREE.Box3 }

/** Lagene i veggene – de i frontveggen tas bort i snittet inn i badstuen. */
const SNITT = new Set(['kledning', 'konstruksjon', 'isolasjon', 'innvendig', 'dor', 'vegg', 'beslag'])

function bygg(c: Cfg): Modell {
  const rot = badstue.buildMesh(c, { woodTexture: tre }) as THREE.Group
  rot.updateMatrixWorld(true)
  trinnIModell(rot)
  const boks = new THREE.Box3().setFromObject(rot)
  const deler: Del[] = []
  // Innsiden av frontveggens stendere (m): alt foran den hører til frontveggen.
  const zFront = (c.dybde * 10) / 2000 - 0.145 // stender 98 + folie, lekt og panel 39
  rot.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    retteTreUv(m)
    let kontekst = false
    let part = ''
    for (let p: THREE.Object3D | null = o; p; p = p.parent) {
      if (p.userData.kontekst === true || p.userData.part === 'kontekst') kontekst = true
      if (!part && typeof p.userData.part === 'string') part = p.userData.part
    }
    m.castShadow = !kontekst
    m.receiveShadow = true
    // Egne materialer per del, så hver del kan tones inn for seg.
    m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone()
    const bb = new THREE.Box3().setFromObject(m)
    const h = clamp((bb.min.y - boks.min.y) / Math.max(0.1, boks.max.y - boks.min.y))
    const trinn = kontekst ? -1 : typeof m.userData.trinn === 'number' ? m.userData.trinn : 5
    deler.push({ o, mats: Array.isArray(m.material) ? m.material : [m.material], y0: o.position.y, trinn, h, foran: SNITT.has(part) && part !== 'tak' && bb.min.z > zFront && bb.max.y > boks.min.y + 0.35 })
  })
  rot.visible = false
  scene.add(rot)
  return { rot, deler, boks }
}

function settSynlig(d: Del, p: number) {
  d.o.visible = p > 0.001
  d.o.position.y = d.y0 + (1 - easeOut(p)) * 0.45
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

const tilSkjerm = (v0: THREE.Vector3) => {
  const v = v0.clone().project(cam)
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H }
}

// Modellene bygges én gang: Lysning er «helten», Glød og Ly vises i modell-scenen.
const CFG = Object.fromEntries(MODELLER.map((m) => [m.id, cfgFor(m.id)])) as Record<string, Cfg>
const MOD = Object.fromEntries(MODELLER.map((m) => [m.id, bygg(CFG[m.id])])) as Record<string, Modell>
const HEL = MOD.veranda
const LY = MOD.hage
const ALLE = Object.values(MOD)
const BOKS = HEL.boks
/** Felles ramme for modell-scenen, så størrelsene kan sammenlignes. */
const BOKS_ALLE = ALLE.reduce((b, m) => b.union(m.boks), new THREE.Box3())
const BYGGESTEG = [...new Set(HEL.deler.map((d) => d.trinn).filter((i) => i >= 0))].sort((a, b) => a - b)
const visBare = (m: Modell) => {
  for (const x of ALLE) x.rot.visible = x === m
}

// --- Bildeplassering per scene -----------------------------------------------------
type Rekt = { x: number; y: number; w: number; h: number }
const R = (x: number, y: number, w: number, h: number): Rekt => ({ x, y, w, h })
const RAMME: Record<string, Rekt> = REEL
  ? { midt: R(70, 780, 940, 760), lav: R(60, 760, 960, 760), cta: R(80, 640, 920, 700) }
  : { midt: R(860, 190, 980, 720), lav: R(840, 170, 1020, 760), cta: R(900, 200, 920, 700) }

type Overlegg = {
  modell?: { i: number; x: number; y: number; p: number }
  inne?: number[]
  steg?: { nr: number; tittel: string; p: number }
}

/** Setter opp 3D for tiden t og returnerer det som skal tegnes oppå (DOM). */
function render3d(t: number): { opasitet: number; ov: Overlegg } {
  for (const m of ALLE) m.rot.visible = false
  const ov: Overlegg = {}
  let modell: Modell | null = null
  let yaw = -0.6, pitch = 0.3, rekt = RAMME.midt, boks = BOKS
  let opasitet = 1

  const akt = aktivScene(t)
  if (akt === 'logo' || akt === 'krok') {
    // Krok: Lysning med veranda, langsom kamerakjøring rundt hjørnet.
    modell = HEL
    const e = sceneSlutt('krok')
    const p = easeInOut(prog(t, Math.max(0, S.logo + 0.6), e - Math.max(0, S.logo)))
    yaw = lerp(-1.0, -0.42, p)
    pitch = lerp(0.16, 0.26, p)
    opasitet = vindu(t, S.krok - 0.1, e + 0.25, 0.7)
    for (const d of modell.deler) settSynlig(d, 1)
  } else if (akt === 'bygg') {
    // Bygg: trinn for trinn – fundament, bjelkelag, gulv, reisverk, tak, kledning.
    modell = HEL
    const e = sceneSlutt('bygg')
    const start = S.bygg + 0.5, varighet = e - S.bygg - 1.4
    const perSteg = varighet / BYGGESTEG.length
    yaw = lerp(-0.4, -0.75, easeInOut(prog(t, S.bygg, e - S.bygg)))
    pitch = 0.34
    opasitet = vindu(t, S.bygg + 0.1, e + 0.2, 0.4)
    for (const d of modell.deler) {
      const st = BYGGESTEG.indexOf(d.trinn)
      // Innen et trinn reiser delene seg nedenfra og opp.
      settSynlig(d, st < 0 ? 1 : prog(t, start + st * perSteg + d.h * perSteg * 0.5, 0.5))
    }
    const aktiv = clamp(Math.floor((t - start) / perSteg), 0, BYGGESTEG.length - 1)
    if (perSteg > 0.55) ov.steg = { nr: aktiv + 1, tittel: TRINN_NAVN[TRINN[BYGGESTEG[aktiv]]], p: vindu(t, start, e - 0.4, 0.4) }
  } else if (akt === 'mulig') {
    // De tre modellene etter hverandre, i samme skala.
    const slutt = sceneSlutt('mulig')
    const start = S.mulig + (REEL ? 0.3 : 0.8)
    const per = (slutt - start) / MODELLER.length
    const k = clamp(Math.floor((t - start) / per), 0, MODELLER.length - 1)
    modell = MOD[MODELLER[k].id]
    const pk = t < start ? 1 : prog(t, start + k * per, 0.9)
    for (const d of modell.deler) settSynlig(d, d.trinn < 0 ? 1 : clamp(pk * 1.6 - (d.trinn / 5) * 0.6))
    yaw = lerp(-0.62, -0.46, easeInOut(prog(t, S.mulig, slutt - S.mulig)))
    pitch = 0.28
    boks = BOKS_ALLE
    rekt = RAMME.lav
    opasitet = vindu(t, S.mulig - 0.2, slutt + 0.1, 0.4)
    plasser(yaw, pitch, boks, rekt)
    const b = modell.boks
    const topp = tilSkjerm(new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2))
    ov.modell = { i: k, x: topp.x, y: topp.y, p: prog(t, start + k * per + 0.2, 0.6) }
  } else if (akt === 'maal') {
    // Snitt: frontveggen på Ly tas bort, så rommet med benker og ovn vises.
    modell = LY
    const e = sceneSlutt('maal')
    const p = prog(t, S.maal, e - S.maal)
    const ut = easeInOut(prog(t, S.maal + 0.6, 1.2))
    for (const d of modell.deler) settSynlig(d, d.foran ? 1 - ut : 1)
    yaw = lerp(-0.3, -0.08, easeInOut(p))
    pitch = lerp(0.2, 0.12, easeInOut(p))
    rekt = RAMME.lav
    opasitet = vindu(t, S.maal - 0.1, e + 0.1, 0.4)
    const per = (e - S.maal - 2.2) / INNE.length
    ov.inne = INNE.map((_, i) => prog(t, S.maal + 1.6 + i * per, 0.5))
  } else if (akt === 'cta') {
    modell = HEL
    for (const d of modell.deler) settSynlig(d, 1)
    const p = easeInOut(prog(t, S.cta, S.slutt - S.cta))
    yaw = lerp(0.6, 0.32, p)
    pitch = lerp(0.2, 0.27, p)
    rekt = RAMME.cta
    opasitet = vindu(t, S.cta + 0.1, S.slutt + 5, 0.8)
  }

  if (!modell || opasitet <= 0.001) return { opasitet: 0, ov }
  visBare(modell)
  if (akt !== 'mulig') plasser(yaw, pitch, boks, rekt)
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
  Object.assign(l.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 })
  s.add(l)
  const g = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.18 }))
  g.rotation.x = -Math.PI / 2
  g.receiveShadow = true
  s.add(g)
  const m = badstue.buildMesh(c, { woodTexture: tre })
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
  k.position.set(ct.x + Math.sin(-0.55) * rr * 1.9, ct.y + rr * 0.45, ct.z + Math.cos(-0.55) * rr * 1.9)
  k.lookAt(ct)
  r.render(s, k)
  const url = cv.toDataURL('image/png')
  r.dispose()
  return url
}

/** Sidene som vises i plan-scenen: forside, fasader, snitt, materialliste, kappeplan, detalj, montering. */
const VALGTE = REEL ? ['Forside', 'A-02', 'Materialliste', 'A-03', 'Montering:2'] : ['Forside', 'A-02', 'A-03', 'Materialliste', 'Kappliste:2', 'D-03', 'Montering:1', 'Montering:2']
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
function Gavekort({ bredde, belop = 999, hilsen = HILSEN }: { bredde: number; belop?: number; hilsen?: string }) {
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
      {/* Strektegning av badstuen med pulttak, glassdør og pipe */}
      <svg viewBox="0 0 240 170" style={{ position: 'absolute', right: 22 * k, bottom: 58 * k, width: 200 * k, opacity: 0.42 }} fill="none" stroke="#e7b89c" strokeWidth="1.3">
        <path d="M24 62 L216 48 L216 56 L24 70 Z" />
        <rect x="34" y="68" width="172" height="78" />
        {[50, 66, 82, 98, 114, 130, 146, 162, 178, 194].map((x) => (
          <path key={x} d={`M${x} ${70 - (x - 34) * 0.073} V146`} strokeWidth="0.5" />
        ))}
        <rect x="128" y="82" width="34" height="64" />
        <rect x="132" y="86" width="26" height="56" strokeWidth="0.8" />
        <rect x="70" y="86" width="44" height="40" />
        <path d="M176 48 V20 M184 48 V20 M174 20 h12" />
        <path d="M30 146 h180" />
        <path d="M34 160 H206 M34 155 v10 M206 155 v10" strokeWidth="0.9" />
        <text x="120" y="168" textAnchor="middle" fill="#e7b89c" stroke="none" fontSize="9" fontFamily="Geist Mono">2200</text>
      </svg>
      <div style={{ position: 'absolute', top: 26 * k, left: 30 * k, right: 30 * k, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div dangerouslySetInnerHTML={{ __html: LOGO('#f4efe7') }} style={{ height: 22 * k, width: (22 * k * 545) / 148 }} />
        <div style={{ ...mono, fontSize: 10.5 * k, color: 'rgba(244,239,231,0.7)' }}>Gavekort · byggeplaner</div>
      </div>
      <div style={{ position: 'absolute', top: 92 * k, left: 30 * k }}>
        <div style={{ fontSize: 64 * k, fontWeight: 650, letterSpacing: '-0.04em', lineHeight: 1 }}>{belop} kr</div>
        <div style={{ marginTop: 14 * k, fontSize: 19 * k, fontWeight: 560 }}>Til mamma og pappa</div>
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
        tegner badstuen sin og laster ned planen.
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

      {/* 3 · De tre modellene */}
      {S.mulig < S.slutt && vindu(t, S.mulig, sceneSlutt('mulig')) > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, S.mulig, sceneSlutt('mulig')) }}>
          <Overskrift t={t} s={S.mulig} eyebrow={TEKST.mulig.eyebrow} tittel={TEKST.mulig.tittel} top={REEL ? 200 : 260} />
          {/* Modell-lista – den som vises nå er uthevet */}
          <div style={{ position: 'absolute', ...(REEL ? { top: 1580, left: 70, right: 70, display: 'flex', justifyContent: 'center', gap: 16 } : { top: 560, left: 140, display: 'flex', flexDirection: 'column', gap: 16 }) }}>
            {MODELLER.map((m, i) => {
              const aktiv = ov.modell?.i === i
              return (
                <div key={m.id} style={{ ...inn(t, S.mulig + 0.5 + i * 0.1, 0.5, 10) }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: REEL ? '16px 24px' : '16px 26px', borderRadius: 20, background: aktiv ? '#fff' : 'transparent', border: `1.5px solid ${aktiv ? 'rgba(181,86,42,0.35)' : 'transparent'}`, boxShadow: aktiv ? '0 14px 40px rgba(60,45,30,0.12)' : 'none', minWidth: REEL ? 0 : 560, flexDirection: REEL ? 'column' : 'row', textAlign: REEL ? 'center' : 'left', gap: REEL ? 4 : 18 }}>
                    <div style={{ fontSize: REEL ? 38 : 40, fontWeight: 650, letterSpacing: '-0.03em', color: aktiv ? C.ink : 'rgba(29,27,24,0.35)', minWidth: REEL ? 0 : 150 }}>{m.navn}</div>
                    <div style={{ flex: 1, fontSize: REEL ? 22 : 26, color: aktiv ? C.dempet : 'rgba(29,27,24,0.3)', fontWeight: 500 }}>{m.type}</div>
                    <div style={{ ...mono, fontSize: REEL ? 22 : 22, color: aktiv ? C.accent : 'rgba(29,27,24,0.3)', fontWeight: 500 }}>{m.pris}</div>
                  </div>
                </div>
              )
            })}
          </div>
          {ov.modell && Number.isFinite(ov.modell.x) && (() => {
            const m = MODELLER[ov.modell.i]
            const p = ov.modell.p
            const halv = REEL ? 260 : 230
            const cx = clamp(ov.modell.x, (REEL ? 40 : 840) + halv, W - 40 - halv)
            return (
              <div
                key={m.id}
                style={{
                  position: 'absolute',
                  left: cx,
                  top: ov.modell.y - 40 - 30 * easeOut(p),
                  transform: `translate(-50%, -100%) scale(${lerp(0.9, 1, easeOut(p))})`,
                  transformOrigin: '50% 100%',
                  opacity: clamp(p * 1.8),
                  padding: REEL ? '20px 30px' : '18px 28px',
                  borderRadius: 20,
                  background: C.kort,
                  border: '1.5px solid rgba(181,86,42,0.3)',
                  boxShadow: '0 22px 60px rgba(60,45,30,0.18)',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                }}
              >
                <div style={{ ...mono, fontSize: REEL ? 18 : 15, color: C.accent }}>{m.type}</div>
                <div style={{ fontSize: REEL ? 42 : 36, fontWeight: 650, letterSpacing: '-0.02em', marginTop: 4 }}>{m.navn}</div>
                <div style={{ fontSize: REEL ? 25 : 21, color: C.dempet, marginTop: 4 }}>{m.tekst}</div>
              </div>
            )
          })()}
        </div>
      )}

      {/* 4 · Snitt inn i badstuen */}
      {S.maal < S.slutt && vindu(t, S.maal, sceneSlutt('maal')) > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: vindu(t, S.maal, sceneSlutt('maal')) }}>
          <Overskrift t={t} s={S.maal} eyebrow={TEKST.maal.eyebrow} tittel={TEKST.maal.tittel} top={REEL ? 200 : 260} />
          <div style={{ position: 'absolute', ...(REEL ? { top: 1560, left: 90, right: 90, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 24, rowGap: 18 } : { top: 560, left: 140, display: 'flex', flexDirection: 'column', gap: 18 }) }}>
            {INNE.map((v, i) => {
              const p = easeOut(ov.inne?.[i] ?? 0)
              return (
                <div key={v} style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: REEL ? 29 : 30, fontWeight: 560, letterSpacing: '-0.01em', color: p > 0.5 ? C.ink : 'rgba(29,27,24,0.32)', gridColumn: REEL && i === INNE.length - 1 ? '1 / span 2' : undefined, justifySelf: REEL && i === INNE.length - 1 ? 'center' : undefined, ...inn(t, S.maal + 0.5 + i * 0.08, 0.5, 10) }}>
                  <span style={{ width: 34, height: 34, borderRadius: 17, border: `2px solid ${p > 0.05 ? C.accent : 'rgba(29,27,24,0.2)'}`, background: `rgba(181,86,42,${p})`, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 700, flexShrink: 0, transform: `scale(${1 + 0.25 * Math.sin(p * Math.PI)})` }}>
                    <span style={{ opacity: p }}>✓</span>
                  </span>
                  {v}
                </div>
              )
            })}
          </div>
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
        <div style={{ display: 'inline-block', ...mono, fontSize: 19, fontWeight: 500, color: '#fff', background: C.accent, padding: '9px 16px', borderRadius: 8 }}>Byggeplan · PDF</div>
        <div style={{ marginTop: 22, fontSize: 86, fontWeight: 680, lineHeight: 0.98, letterSpacing: '-0.05em' }}>Bygg din egen</div>
        <div style={{ fontSize: 124, lineHeight: 0.95, color: C.accent, fontStyle: 'italic', fontFamily: '"Cormorant Garamond", serif', fontWeight: 600, letterSpacing: '-0.03em', marginLeft: -4 }}>badstue</div>
        <div style={{ marginTop: 30, display: 'flex', gap: 10 }}>
          {['3 modeller', 'Materialliste', 'Steg for steg'].map((k) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', borderRadius: 999, background: '#fff', border: `1.5px solid ${C.linje}`, fontSize: 23, fontWeight: 600, whiteSpace: 'nowrap', boxShadow: '0 6px 18px rgba(60,45,30,0.08)' }}>
              <span style={{ color: C.accent }}>✓</span>
              {k}
            </span>
          ))}
        </div>
      </div>
      {/* Prismerke */}
      <div style={{ position: 'absolute', right: 70, bottom: 58, width: 170, height: 170, borderRadius: 85, background: C.ink, color: '#fbfaf7', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: 'rotate(-8deg)', boxShadow: '0 16px 40px rgba(29,27,24,0.3)' }}>
        <div style={{ ...mono, fontSize: 15, opacity: 0.75 }}>Fra</div>
        <div style={{ fontSize: 54, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1 }}>599,-</div>
      </div>
    </div>
  )
}

/** Stillbilde til kampanjen: badstuen i 3D, med gavekortet foran. */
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
          <Gavekort bredde={story ? 640 : 540} belop={999} hilsen={p.hilsen} />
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
    visBare(HEL)
    for (const d of HEL.deler) settSynlig(d, 1)
    plasser(-0.55, 0.26, BOKS, PLAKAT.story ? (PLAKAT.utenKort ? { x: 60, y: 820, w: 960, h: 760 } : { x: 70, y: 760, w: 940, h: 560 }) : PLAKAT.utenKort ? { x: 60, y: 640, w: 960, h: 520 } : { x: 90, y: 590, w: 900, h: 400 })
    renderer.render(scene, cam)
    flushSync(() => root.render(<Plakat p={PLAKAT} />))
    return
  }
  if (MINIATYR) {
    visBare(HEL)
    for (const d of HEL.deler) settSynlig(d, 1)
    plasser(-0.5, 0.24, BOKS, { x: 640, y: 120, w: 620, h: 470 })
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
    { template: badstue as unknown as ProductTemplate, config: CFG.hage, bom: badstue.beregn(CFG.hage), images: { assembled: studiobilde(CFG.hage) } },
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
