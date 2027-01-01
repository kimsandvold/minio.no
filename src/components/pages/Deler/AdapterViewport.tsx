import { useEffect, useRef, type MutableRefObject, type PointerEvent } from 'react'
import styled from 'styled-components'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { AdapterModell, Legeme } from '../../../deler/slangeadapterGeometri'
import { begrens, D_MAKS, D_MIN, type EndeId } from '../../../deler/slangeadapter'

interface Props {
  modell: AdapterModell | null
  farge: number
  /** Vis modellen kuttet på langs. */
  snitt: boolean
  etiketter: Partial<Record<EndeId, string>>
  aktiv: EndeId | null
  onVelg: (id: EndeId) => void
  /** Gjeldende diametre, som pilene starter fra. */
  diametre: Record<EndeId, number>
  onDiameter: (id: EndeId, d: number) => void
}

/** Hvor en pil peker på skjermen, og hvor mange piksler en millimeter er der. */
interface Pil { x: number; y: number; pxPerMm: number }
/** −1 = venstre side av enden, 1 = høyre. */
type PilSide = -1 | 1
const pilId = (id: EndeId, side: PilSide) => `${id}${side}`
/** Hvor langt inn fra munningen pilene står, i mm, og hvor langt ut fra veggen, i piksler. */
const PIL_INN = 8
const PIL_LUFT = 26

interface Scene {
  gruppe: THREE.Group
  materiale: THREE.MeshStandardMaterial
  lokkMateriale: THREE.MeshStandardMaterial
  rammeInn: () => void
  tegn: () => void
}

function geometri(l: Legeme): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(l.punkter, 3))
  g.setIndex(new THREE.BufferAttribute(l.trekanter, 1))
  const ut = toCreasedNormals(g, 0.5)
  if (ut !== g) g.dispose()
  return ut
}

const ENDER: EndeId[] = ['a', 'b', 'c', 'd']

/** Hvor langt foran åpningen blindlokket svever. */
const LOKK_AVSTAND = 10

export default function AdapterViewport({ modell, farge, snitt, etiketter, aktiv, onVelg, diametre, onDiameter }: Props) {
  const ramme = useRef<HTMLDivElement>(null)
  const scene = useRef<Scene | null>(null)
  const merker = useRef<Partial<Record<EndeId, HTMLButtonElement | null>>>({})
  const ankre: MutableRefObject<Partial<Record<EndeId, THREE.Vector3>>> = useRef({})
  const forrigeStr = useRef(0)
  const pilEl = useRef<Record<string, HTMLDivElement | null>>({})
  const piler = useRef<Record<string, Pil>>({})
  const munninger = useRef<AdapterModell['munninger']>([])
  const drag = useRef<{ id: EndeId; startX: number; startY: number; d: number; pil: Pil } | null>(null)

  useEffect(() => {
    const el = ramme.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return // uten WebGL virker målene, prisen og bestillingen fortsatt
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.localClippingEnabled = true
    el.prepend(renderer.domElement)

    const s = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const miljo = pmrem.fromScene(new RoomEnvironment(), 0.04)
    s.environment = miljo.texture
    s.environmentIntensity = 0.75
    const lys = new THREE.DirectionalLight(0xffffff, 2)
    lys.position.set(200, 320, 260)
    s.add(lys)

    const materiale = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide })
    const lokkMateriale = new THREE.MeshStandardMaterial({ roughness: 0.55, color: 0xbf4b1c, side: THREE.DoubleSide })
    // Geometrien har z opp (som skriveren); scenen har y opp.
    const gruppe = new THREE.Group()
    gruppe.rotation.x = -Math.PI / 2
    s.add(gruppe)

    const kamera = new THREE.PerspectiveCamera(32, 1, 1, 5000)
    kamera.position.set(0.55, 0.42, 1)
    const kontroll = new OrbitControls(kamera, renderer.domElement)
    kontroll.enablePan = false
    // Siden skal kunne rulles med hjulet og med én finger opp/ned.
    kontroll.enableZoom = false
    renderer.domElement.style.touchAction = 'pan-y'

    const v = new THREE.Vector3()
    const paaSkjerm = (p: THREE.Vector3) => {
      v.copy(p).project(kamera)
      return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight }
    }
    /** Pilene står på hver side av røret, alltid på tvers av det slik det ses akkurat nå. */
    const plasserPiler = (m: AdapterModell['munninger'][number]) => {
      const akse = new THREE.Vector3(...m.retning).transformDirection(gruppe.matrixWorld)
      const midt = new THREE.Vector3(...m.pos).applyMatrix4(gruppe.matrixWorld).addScaledVector(akse, -PIL_INN)
      const tvers = akse.clone().cross(kamera.position.clone().sub(midt)).normalize()
      const senter = paaSkjerm(midt)
      const kant = paaSkjerm(midt.clone().addScaledVector(tvers, m.radius))
      const px = Math.hypot(kant.x - senter.x, kant.y - senter.y)
      if (!px) return
      let ux = (kant.x - senter.x) / px
      let uy = (kant.y - senter.y) / px
      if (ux < 0) { ux = -ux; uy = -uy }
      const plass = (side: PilSide) => ({ x: senter.x + side * ux * (px + PIL_LUFT), y: senter.y + side * uy * (px + PIL_LUFT) })
      // På en fordeler er det trangt: én pil per ende, på siden som vender ut.
      const ytterst = Math.abs(plass(-1).x - el.clientWidth / 2) > Math.abs(plass(1).x - el.clientWidth / 2) + 4 ? -1 : 1
      for (const side of [-1, 1] as const) {
        const pil = pilEl.current[pilId(m.id, side)]
        if (!pil) continue
        const p = plass(side)
        piler.current[pilId(m.id, side)] = { x: side * ux, y: side * uy, pxPerMm: px / m.radius }
        pil.style.visibility = munninger.current.length > 2 && side !== ytterst ? 'hidden' : 'visible'
        pil.style.transform = `translate(-50%, -50%) translate(${p.x}px, ${p.y}px) rotate(${Math.atan2(uy, ux)}rad)`
      }
    }
    const tegn = () => {
      renderer.render(s, kamera)
      for (const id of ENDER) {
        const knapp = merker.current[id]
        const p = ankre.current[id]
        if (!knapp || !p) continue
        v.copy(p).applyMatrix4(gruppe.matrixWorld).project(kamera)
        const halv = knapp.offsetWidth / 2 + 8
        const x = Math.min(el.clientWidth - halv, Math.max(halv, ((v.x + 1) / 2) * el.clientWidth))
        const y = Math.min(el.clientHeight - 24, Math.max(24, ((1 - v.y) / 2) * el.clientHeight))
        knapp.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`
      }
      for (const m of munninger.current) plasserPiler(m)
    }
    const rammeInn = () => {
      const boks = new THREE.Box3().setFromObject(gruppe)
      if (boks.isEmpty()) return
      const kule = boks.getBoundingSphere(new THREE.Sphere())
      const halvV = THREE.MathUtils.degToRad(kamera.fov / 2)
      const halv = Math.min(halvV, Math.atan(Math.tan(halvV) * kamera.aspect))
      const retning = kamera.position.clone().sub(kontroll.target).normalize()
      kontroll.target.copy(kule.center)
      kamera.position.copy(kule.center).addScaledVector(retning, (kule.radius * 1.12) / Math.sin(halv))
      kontroll.update()
    }
    kontroll.addEventListener('change', tegn)

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth || !el.clientHeight) return
      renderer.setSize(el.clientWidth, el.clientHeight)
      kamera.aspect = el.clientWidth / el.clientHeight
      kamera.updateProjectionMatrix()
      rammeInn()
      tegn()
    })
    ro.observe(el)
    scene.current = { gruppe, materiale, lokkMateriale, rammeInn, tegn }

    return () => {
      scene.current = null
      ro.disconnect()
      kontroll.dispose()
      gruppe.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      materiale.dispose()
      lokkMateriale.dispose()
      miljo.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  useEffect(() => {
    const s = scene.current
    if (!s || !modell) return
    s.gruppe.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    s.gruppe.clear()
    s.gruppe.add(new THREE.Mesh(geometri(modell.kropp), s.materiale))
    ankre.current = {}
    munninger.current = modell.munninger
    for (const m of modell.munninger) {
      const ut = new THREE.Vector3(...m.retning)
      const pos = new THREE.Vector3(...m.pos)
      const lokk = modell.lokk.find((l) => l.id === m.id)
      let avstand = 16
      if (lokk) {
        const mesh = new THREE.Mesh(geometri(lokk.legeme), s.lokkMateriale)
        // Lokket er bygget med toppen ned; her peker det inn mot åpningen.
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ut.clone().negate())
        mesh.position.copy(pos).addScaledVector(ut, lokk.lengde + LOKK_AVSTAND)
        s.gruppe.add(mesh)
        avstand += lokk.lengde + LOKK_AVSTAND
      }
      ankre.current[m.id] = pos.addScaledVector(ut, avstand)
    }
    s.gruppe.updateMatrixWorld(true)
    // Rammer bare inn på nytt når størrelsen faktisk endrer seg merkbart.
    const str = new THREE.Box3().setFromObject(s.gruppe).getSize(new THREE.Vector3()).length()
    // Ikke mens man drar i en pil: da ville modellen glidd unna fingeren.
    if (!drag.current && Math.abs(str - forrigeStr.current) > forrigeStr.current * 0.06) {
      forrigeStr.current = str
      s.rammeInn()
    }
    s.tegn()
  }, [modell])

  useEffect(() => {
    const s = scene.current
    if (!s) return
    // Snittet vises i lys grå – i svart plast ser man ikke formen på innsiden.
    s.materiale.color.setHex(snitt ? 0xc3c8d0 : farge)
    // Modellens y = 0 er scenens z = 0: behold halvdelen bak.
    const plan = snitt ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)] : []
    for (const m of [s.materiale, s.lokkMateriale]) {
      m.clippingPlanes = plan
      m.needsUpdate = true
    }
    s.tegn()
  }, [farge, snitt, modell])

  // Etikettbredden avgjør hvor merkene kan stå.
  useEffect(() => scene.current?.tegn(), [etiketter, aktiv])

  const start = (e: PointerEvent<HTMLDivElement>, id: EndeId, side: PilSide) => {
    const pil = piler.current[pilId(id, side)]
    if (!pil || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id, startX: e.clientX, startY: e.clientY, d: diametre[id], pil }
  }
  const dra = (e: PointerEvent<HTMLDivElement>) => {
    const s = drag.current
    if (!s) return
    const ut = (e.clientX - s.startX) * s.pil.x + (e.clientY - s.startY) * s.pil.y
    // Veggen flytter seg halvparten av diameteren, så pilen følger fingeren.
    const d = begrens(Math.round((s.d + (2 * ut) / s.pil.pxPerMm) * 2) / 2, D_MIN, D_MAKS)
    if (d !== diametre[s.id]) onDiameter(s.id, d)
  }
  const slipp = () => {
    if (!drag.current) return
    drag.current = null
    scene.current?.rammeInn()
    scene.current?.tegn()
  }

  return (
    <Ramme ref={ramme}>
      {/* Snarvei for mus og finger. Med tastatur og skjermleser brukes feltene i panelet. */}
      {modell?.munninger.flatMap((m) => ([-1, 1] as const).map((side) => (
        <Pilknapp
          key={pilId(m.id, side)}
          ref={(el) => { pilEl.current[pilId(m.id, side)] = el }}
          aria-hidden="true"
          data-pil={pilId(m.id, side)}
          title="Dra for å endre diameteren"
          onPointerDown={(e) => start(e, m.id, side)}
          onPointerMove={dra}
          onPointerUp={slipp}
          onPointerCancel={slipp}
          onLostPointerCapture={slipp}
        >
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path d="M8 7.5 3.5 12 8 16.5M16 7.5l4.5 4.5-4.5 4.5M3.5 12h17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Pilknapp>
      )))}
      {modell?.munninger.map((m) => (
        <Merke
          key={m.id}
          ref={(el) => { merker.current[m.id] = el }}
          type="button"
          $aktiv={aktiv === m.id}
          onClick={() => onVelg(m.id)}
        >
          {etiketter[m.id]}
        </Merke>
      ))}
    </Ramme>
  )
}

const Ramme = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  canvas { display: block; cursor: grab; }
  canvas:active { cursor: grabbing; }
`

const Pilknapp = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--d-accent);
  color: #fff;
  box-shadow: var(--d-chip);
  cursor: ew-resize;
  touch-action: none;
  user-select: none;
  /* Større treffflate enn det man ser. */
  &::after { content: ''; position: absolute; inset: -6px; border-radius: 50%; }
  &:hover, &:active { background: var(--d-accent-hover); }
  @media (max-width: 900px) { width: 28px; height: 28px; &::after { inset: -8px; } }
`

const Merke = styled.button<{ $aktiv: boolean }>`
  position: absolute;
  top: 0;
  left: 0;
  padding: 0.4rem 0.7rem;
  border: 1px solid ${({ $aktiv }) => ($aktiv ? 'var(--d-accent)' : 'var(--d-line-strong)')};
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: ${({ $aktiv }) => ($aktiv ? 'var(--d-accent-ink)' : 'var(--d-ink)')};
  /* && slår sidens felles knappestil, som lastes etter denne. */
  && { font-size: 0.78rem; font-weight: 600; }
  @media (max-width: 900px) { && { padding: 0.2rem 0.5rem; font-size: 0.7rem; } }
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: var(--d-chip);
`
