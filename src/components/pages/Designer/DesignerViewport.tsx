import { useRef, useEffect, useState, type MutableRefObject } from 'react'
import styled from 'styled-components'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { DesignConfig, DimensionSpec, Handtak, Hotspot, PartMaterial, ProductTemplate } from '../../../designer/types'
import { makeWoodTexture } from '../../../designer/woodTexture'
import { retteTreUv } from '../../../designer/treUv'
import { trinnIModell } from '../../../designer/byggetrinn'

export interface PartInfo {
  navn: string
  profil: string
  lengdeCm: number
  /**
   * Del-id-en fra templatet (`Prisme.pid`). Den koder hvilket element delen
   * hører til (fløy, åpning), så skallet kan åpne egenskapene for akkurat det
   * man klikket på. Tolkes av produktets editor, ikke av viewporten.
   */
  pid?: string
}
export type ViewPreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'
export interface ViewApi {
  setView: (preset: ViewPreset) => void
  /** factor < 1 = zoom inn, > 1 = zoom ut. */
  zoom: (factor: number) => void
  /** Roter kamera rundt modellen (radianer). dTheta = venstre/høyre, dPhi = opp/ned. */
  orbit: (dTheta: number, dPhi: number) => void
  /**
   * Render et PNG-snapshot ved gitt splittgrad (0 = montert, 1 = splittet).
   * Med `opts` rendres et eget bilde i fast størrelse (uavhengig av skjermen),
   * og `maksTrinn` viser bare delene opp til og med det byggetrinnet.
   */
  snapshot: (explodeAmount: number, preset?: ViewPreset, opts?: SnapshotOpts) => string
  /** Ramm inn hele modellen på nytt (myk overgang). */
  rammeInn: (preset?: ViewPreset) => void
  /** Fjern markering av valgt del. */
  deselect: () => void
}

export interface SnapshotOpts {
  bredde?: number
  hoyde?: number
  /** Vis bare deler med byggetrinn ≤ maksTrinn (se byggetrinn.ts). */
  maksTrinn?: number
}

/** Skjermområde (px) som dekkes av overlegg – modellen rammes inn i resten. */
export interface Innfelt { topp: number; hoyre: number; bunn: number; venstre: number; /** Avstand fra toppen til ViewCube (under topplinja). */ gizmoTopp?: number }

const ISO_RETNING = new THREE.Vector3(0.8, 0.55, 1).normalize()
/** Lysstyrker ved «Lysstyrke 100 %». Miljølyset (RoomEnvironment) bærer fyllet. */
const SOL_STYRKE = 1.9
const HEMI_STYRKE = 0.35

const PRESET_RETNING: Record<ViewPreset, [number, number, number]> = {
  iso: [0.8, 0.55, 1],
  front: [0, 0.08, 1],
  back: [0, 0.08, -1],
  right: [1, 0.08, 0],
  left: [-1, 0.08, 0],
  top: [0, 1, 0.001],
  bottom: [0, -1, 0.001],
}

const Viewport = styled.div`
  position: absolute;
  inset: 0;
  touch-action: none;

  canvas {
    display: block;
    width: 100% !important;
    height: 100% !important;
  }
`

interface Props {
  template: ProductTemplate
  config: DesignConfig
  onConfigChange: (patch: Partial<DesignConfig>) => void
  /** Kalles når et håndtak dras, med det aktive målets label for HUD. */
  onDragLabel?: (label: string | null) => void
  /** Vis kontaktskygge under modellen. */
  shadows?: boolean
  /** Splittvisning 0–1 (0 = montert, 1 = fullt adskilt). */
  explode?: number
  /** Vis dra-håndtakene i 3D. */
  showHandles?: boolean
  /** Lysstyrke-multiplikator (1 = normal). */
  lightIntensity?: number
  /** Solretning (grader, 0–360) – styrer skyggeretning. */
  sunAzimuth?: number
  /** Solhøyde (grader, 5–85) – lav sol = lange skygger. */
  sunElevation?: number
  /** Vis dis/tåke i bakgrunnen. */
  fog?: boolean
  /** Vis diskré gulvrutenett i bakken. */
  showGrid?: boolean
  /** Realistisk trestruktur på materialene. */
  woodTexture?: boolean
  /** Komma-separerte del-nøkler (userData.part) som skjules – f.eks. «kledning,gulv» for å se konstruksjonen. */
  hiddenParts?: string
  /** Per-del materialoverstyring (paint bucket). */
  overrides?: Record<string, PartMaterial>
  /** Paint bucket-modus aktiv. */
  paintMode?: boolean
  /** Kalles med del-nøkkelen når en del males. */
  onPaint?: (partKey: string) => void
  /** Kalles når musepekeren er over en del (eller null). */
  onHoverPart?: (info: PartInfo | null) => void
  /** Kalles når en del velges med klikk (eller null ved avvelging). */
  onSelectPart?: (info: PartInfo | null) => void
  /** Fylles med kamera-API (hurtigvinkler + zoom) når scenen er klar. */
  apiRef?: MutableRefObject<ViewApi | null>
  /** Myk «vis frem»-animasjon (rotasjon + vipp) på/av. */
  showcase?: boolean
  /** Kalles når brukeren tar tak i scenen (dra/zoom/berøring) – stopper «vis frem». */
  onInteract?: () => void
  /** Overlegg rundt kanten (px) som modellen skal holdes unna ved innramming. */
  innfelt?: Innfelt
  /** Byggetrinn-visning: vis bare deler med trinn ≤ verdien (null = alt). */
  byggetrinn?: number | null
  /** Rapporterer byggetrinnene og del-lagene som finnes i modellen. */
  onModellInfo?: (info: { trinn: number[]; parts: string[] }) => void
  /** Vis tilvalg-prikker på modellen (template.hotspots). */
  visTilvalg?: boolean
}

const HANDLE_R = 0.055

const axisVec = (axis: 'x' | 'y' | 'z') =>
  axis === 'x' ? new THREE.Vector3(1, 0, 0) : axis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)

interface HandleData {
  /** Mål fra `template.dimensjoner` (hele modellen, håndtak ved ytterkant). */
  dim?: DimensionSpec
  /** Fritt håndtak fra `template.handtak` (ett element, håndtak der elementet står). */
  fritt?: Handtak
  sign: number // 1 for symmetriske akser, brukt til plassering
}

/** Felles lesning av et håndtak, uansett hvilken av de to typene det er. */
const handtakSpec = (d: HandleData) =>
  d.fritt
    ? { akse: d.fritt.akse, min: d.fritt.min, maks: d.fritt.maks, steg: d.fritt.steg, label: d.fritt.label, verdi: d.fritt.verdi, retning: d.fritt.retning ?? 1, symmetrisk: false }
    : { akse: d.dim!.axis, min: d.dim!.min, maks: d.dim!.max, steg: d.dim!.step, label: d.dim!.label, verdi: NaN, retning: 1, symmetrisk: true }

export default function DesignerViewport({ template, config, onConfigChange, onDragLabel, shadows = true, explode = 0, showHandles = true, lightIntensity = 1, sunAzimuth = 40, sunElevation = 55, fog = false, showGrid = false, woodTexture = false, hiddenParts = '', overrides, paintMode = false, onPaint, onHoverPart, onSelectPart, apiRef, showcase = false, onInteract, innfelt, byggetrinn = null, onModellInfo, visTilvalg = true }: Props) {
  const mountRef = useRef<HTMLDivElement>(null)
  // Tilvalg-prikker: ankre i modellen (userData.hotspot) og DOM-prikkene som
  // følger dem – posisjonen settes direkte i render-loopen, uten React.
  const ankreRef = useRef(new Map<string, THREE.Object3D>())
  const prikkRef = useRef(new Map<string, HTMLDivElement>())
  const visTilvalgRef = useRef(visTilvalg)
  const [aapenTilvalg, setAapenTilvalg] = useState<string | null>(null)
  // Ferskt i render-loopen: et åpent kort skal ikke skjules av okklusjonstesten.
  const aapenTilvalgRef = useRef<string | null>(null)
  aapenTilvalgRef.current = aapenTilvalg
  const lukkTimer = useRef<number | undefined>(undefined)

  // Ferske verdier til event-handlere uten å bygge scenen på nytt hver render.
  const templateRef = useRef(template)
  const configRef = useRef(config)
  const onChangeRef = useRef(onConfigChange)
  const onDragLabelRef = useRef(onDragLabel)
  const explodeRef = useRef(explode) // mål for splittvisning (0–1)
  const explodeAnimRef = useRef(explode) // myk-animert verdi mot målet
  const showcaseRef = useRef(showcase) // «vis frem»-animasjon på/av
  const showcaseIdxRef = useRef(0) // hvilken vinkel i turen
  const showcaseHoldRef = useRef(0) // frames holdt på gjeldende vinkel
  const showcaseRadiusRef = useRef(3) // kamera-avstand (bevarer zoom)
  const showHandlesRef = useRef(showHandles)
  const overridesRef = useRef(overrides)
  const woodOnRef = useRef(woodTexture)
  const paintModeRef = useRef(paintMode)
  const onPaintRef = useRef(onPaint)
  const onHoverPartRef = useRef(onHoverPart)
  const onSelectPartRef = useRef(onSelectPart)
  const onInteractRef = useRef(onInteract)
  const woodTexRef = useRef<THREE.Texture | null>(null)
  const hiddenPartsRef = useRef(hiddenParts)
  const innfeltRef = useRef<Innfelt>(innfelt ?? { topp: 0, hoyre: 0, bunn: 0, venstre: 0 })
  const byggetrinnRef = useRef<number | null>(byggetrinn)
  const onModellInfoRef = useRef(onModellInfo)
  // Innramming: 'iso' = ny standardvinkel (produktbytte), 'behold' = samme
  // synsretning (mål endret). Utføres i render-loopen.
  const rammeRef = useRef<{ modus: 'iso' | 'behold'; animer: boolean; tid: number } | null>({ modus: 'iso', animer: false, tid: 0 })
  const draRef = useRef(false)

  // Hold refs synkronisert (kjøres før de øvrige effektene, i deklarasjonsrekkefølge).
  useEffect(() => {
    templateRef.current = template
    configRef.current = config
    onChangeRef.current = onConfigChange
    onDragLabelRef.current = onDragLabel
    explodeRef.current = explode
    showHandlesRef.current = showHandles
    overridesRef.current = overrides
    woodOnRef.current = woodTexture
    paintModeRef.current = paintMode
    onPaintRef.current = onPaint
    onHoverPartRef.current = onHoverPart
    onSelectPartRef.current = onSelectPart
    onInteractRef.current = onInteract
    onModellInfoRef.current = onModellInfo
    visTilvalgRef.current = visTilvalg
  })

  // Nye innfelt (panel åpnet/lukket, mobil/desktop): ramm inn på nytt.
  const innfeltKey = innfelt ? `${innfelt.topp}|${innfelt.hoyre}|${innfelt.bunn}|${innfelt.venstre}` : ''
  useEffect(() => {
    if (innfelt) innfeltRef.current = innfelt
    if (!rammeRef.current) rammeRef.current = { modus: 'behold', animer: true, tid: performance.now() + 120 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [innfeltKey])

  // Be om ny innramming når produktet byttes (håndteres i render-loopen, som
  // alltid kjører – uavhengig av effekt-timing/HMR).
  useEffect(() => {
    rammeRef.current = { modus: 'iso', animer: false, tid: 0 }
  }, [template.id])

  // «Vis frem» slås på: bevar zoom (avstand) og start turen forfra.
  useEffect(() => {
    showcaseRef.current = showcase
    const cam = cameraRef.current
    const ctr = controlsRef.current
    if (showcase && cam && ctr) {
      showcaseRadiusRef.current = cam.position.distanceTo(ctr.target)
      showcaseIdxRef.current = 0
      showcaseHoldRef.current = 0
    }
  }, [showcase])

  // Signal til rebuild-effekten: endres når geometri/materialer endres.
  const geomKey = JSON.stringify({ config, overrides, woodTexture })

  // Render ved behov: scenen tegnes bare når noe faktisk endrer seg (kamera,
  // animasjon, peker, nye props) – pluss en kort hale så demping/overganger
  // lander. I ro står GPU-en stille: kjølig iPad/mobil og lengre batteritid.
  const renderTilRef = useRef(0)
  const vekk = () => { renderTilRef.current = performance.now() + 450 }
  useEffect(() => { vekk() })

  // Delte objekter mellom effekter.
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const modelGroupRef = useRef<THREE.Group | null>(null)
  const handleGroupRef = useRef<THREE.Group | null>(null)
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null)
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null)
  const groundRef = useRef<THREE.Mesh | null>(null)
  const gridRef = useRef<THREE.Mesh | null>(null)
  /** Setter synlighet ut fra skjulte lag + byggetrinn (fylles i scene-effekten). */
  const oppdaterSynlighetRef = useRef<() => void>(() => {})
  const slippInnRef = useRef<(trinn: number) => void>(() => {})
  const explodablesRef = useRef<{ obj: THREE.Object3D; base: THREE.Vector3; dir: THREE.Vector3 }[]>([])
  const handlesRef = useRef<{ obj: THREE.Object3D; base: THREE.Vector3; dir: THREE.Vector3 }[]>([])
  // «Skinn»-deler (gulvdekke/kledning) som gjøres halvgjennomsiktige i splittvisning.
  const skinRef = useRef<THREE.MeshStandardMaterial[]>([])

  // --- Vis/skjul deler (kledning, gulv …) for å avdekke konstruksjonen ---
  useEffect(() => {
    hiddenPartsRef.current = hiddenParts
    const mg = modelGroupRef.current
    if (!mg) return
    oppdaterSynlighetRef.current()
  }, [hiddenParts])

  // --- Scene-oppsett (kjøres én gang) ---
  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const scene = new THREE.Scene()
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100)
    camera.position.set(2.4, 1.9, 2.8)
    cameraRef.current = camera

    // Berøringsenheter (mobil/iPad) får lettere skygger og litt lavere
    // pikseltetthet – visuelt likt på små skjermer, men langt kjøligere GPU.
    const lettEnhet = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, lettEnhet ? 1.75 : 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    // Khronos PBR Neutral: bevarer materialfargene (treslag/maling) i stedet for
    // å mette/forskyve dem som ACES, men gir likevel myke høylys.
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.0
    // Vi rydder bufferet manuelt: ellers ville render av ViewCube-scenen nullstille
    // fargen i sitt scissor-rektangel og etterlate en synlig firkant i hjørnet.
    renderer.autoClear = false
    mount.appendChild(renderer.domElement)

    // Lys – fotostudio: et nøytralt rom (bildebasert lys) gir myke refleksjoner
    // og naturlig fyll i skyggene; en varm sol tegner formen og kaster skygge.
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    scene.environmentIntensity = 0.55
    pmrem.dispose()
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd4d8df, HEMI_STYRKE)
    scene.add(hemi)
    hemiLightRef.current = hemi
    const key = new THREE.DirectionalLight(0xfff1e0, SOL_STYRKE)
    key.position.set(3, 5, 2)
    key.castShadow = true
    key.shadow.mapSize.set(lettEnhet ? 2048 : 4096, lettEnhet ? 2048 : 4096)
    key.shadow.radius = 3
    key.shadow.camera.near = 0.5
    key.shadow.camera.far = 30
    key.shadow.camera.left = -8
    key.shadow.camera.right = 8
    key.shadow.camera.top = 8
    key.shadow.camera.bottom = -8
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.012
    scene.add(key)
    keyLightRef.current = key
    const fill = new THREE.DirectionalLight(0xe4ecff, 0.3)
    fill.position.set(-3, 2, -2)
    scene.add(fill)

    // Kontaktskygge på bakken.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.ShadowMaterial({ color: 0x1e2633, opacity: 0.2 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)
    groundRef.current = ground

    // Diskré gulvrutenett med 50 × 50 cm ruter som toner mykt ut fra modellen.
    // Tegnes i shader (antialiaserte linjer, ingen moiré på avstand).
    const grid = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uFarge: { value: new THREE.Color(0x7c8594) } },
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 uFarge;
          varying vec3 vPos;
          float linje(vec2 p, float rute) {
            vec2 g = abs(fract(p / rute - 0.5) - 0.5) / fwidth(p / rute);
            return 1.0 - min(min(g.x, g.y), 1.0);
          }
          void main() {
            float fin = linje(vPos.xz, 0.5);
            float grov = linje(vPos.xz, 2.0);
            float fade = 1.0 - smoothstep(2.0, 9.0, length(vPos.xz));
            float a = max(fin * 0.11, grov * 0.2) * fade;
            if (a < 0.003) discard;
            gl_FragColor = vec4(uFarge, a);
          }`,
      }),
    )
    grid.rotation.x = -Math.PI / 2
    grid.position.y = 0.002
    grid.visible = showGrid
    scene.add(grid)
    gridRef.current = grid

    const modelGroup = new THREE.Group()
    scene.add(modelGroup)
    modelGroupRef.current = modelGroup

    const handleGroup = new THREE.Group()
    scene.add(handleGroup)
    handleGroupRef.current = handleGroup

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 0.8
    controls.maxDistance = 12
    // Øvre polargrense settes dynamisk i animasjonsløkken (se GROUND_CLAMP)
    // slik at kameraet kan roteres helt ned mot bakken uten å gå under den.
    controls.maxPolarAngle = Math.PI / 2 - 0.02
    controls.target.set(0, 0.4, 0)
    controlsRef.current = controls
    // Bruker tar tak i scenen (dra/zoom/pinch) → stopp «vis frem».
    controls.addEventListener('start', () => onInteractRef.current?.())

    // Flate dobbeltpiler (canvas) til dra-håndtak – tegnet én gang.
    // Dra-håndtak er ekte 3D dobbelpiler (bygges i modell-effekten).

    // --- ViewCube (navigasjonskube som i Fusion 360) ---
    const gizmoScene = new THREE.Scene()
    const gizmoCam = new THREE.OrthographicCamera(-2.05, 2.05, 2.05, -2.05, 0.1, 20)
    gizmoCam.position.set(0, 0, 6)
    gizmoCam.lookAt(0, 0, 0)

    const faceTex = (label: string) => {
      const c = document.createElement('canvas')
      c.width = 128
      c.height = 128
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#f2f4f7'
      ctx.fillRect(0, 0, 128, 128)
      ctx.strokeStyle = '#c7ced7'
      ctx.lineWidth = 5
      ctx.strokeRect(4, 4, 120, 120)
      ctx.fillStyle = '#262a30'
      ctx.font = '700 26px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, 64, 66)
      const t = new THREE.CanvasTexture(c)
      t.anisotropy = 4
      return t
    }
    // Farget bokstav (X/Y/Z) på gjennomsiktig bakgrunn – til akse-tuppene.
    const axisLabelTex = (label: string, css: string) => {
      const c = document.createElement('canvas')
      c.width = 64
      c.height = 64
      const ctx = c.getContext('2d')!
      ctx.fillStyle = css
      ctx.font = 'bold 46px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, 32, 34)
      const t = new THREE.CanvasTexture(c)
      t.anisotropy = 4
      return t
    }
    // Rekkefølge for BoxGeometry: +X, -X, +Y, -Y, +Z, -Z
    const cubeMats = ['HØYRE', 'VENSTRE', 'TOPP', 'BUNN', 'FRONT', 'BAK'].map(
      (l) => new THREE.MeshBasicMaterial({ map: faceTex(l) }),
    )
    const gizmoCube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), cubeMats)
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(gizmoCube.geometry),
      new THREE.LineBasicMaterial({ color: 0x9c988e }),
    )
    gizmoCube.add(edges)
    // Fargede akse-piler ut fra hjørnet (X rød, Y grønn, Z blå) med bokstaver.
    const axOrigin = new THREE.Vector3(0.78, -0.78, 0.78)
    const mkAxis = (dir: THREE.Vector3, hex: number, css: string, label: string) => {
      const arrow = new THREE.ArrowHelper(dir, axOrigin, 0.95, hex, 0.28, 0.18)
      gizmoCube.add(arrow)
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: axisLabelTex(label, css), depthTest: false, transparent: true }))
      spr.position.copy(axOrigin).addScaledVector(dir, 1.0)
      spr.scale.set(0.42, 0.42, 1)
      gizmoCube.add(spr)
    }
    mkAxis(new THREE.Vector3(1, 0, 0), 0xd83b3b, '#d83b3b', 'X')
    mkAxis(new THREE.Vector3(0, 1, 0), 0x3aa655, '#3aa655', 'Y')
    mkAxis(new THREE.Vector3(0, 0, 1), 0x3b6fd8, '#3b6fd8', 'Z')
    gizmoScene.add(gizmoCube)

    const normalToPreset = (n: THREE.Vector3): ViewPreset | null => {
      if (n.x > 0.5) return 'right'
      if (n.x < -0.5) return 'left'
      if (n.y > 0.5) return 'top'
      if (n.y < -0.5) return 'bottom'
      if (n.z > 0.5) return 'front'
      if (n.z < -0.5) return 'back'
      return null
    }

    // --- Innramming ---
    // Kameraets mål (myk overgang): posisjon + sikte. Nullstilles når brukeren
    // selv tar tak i scenen.
    let kamMal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null
    controls.addEventListener('start', () => { kamMal = null })
    const boks = new THREE.Box3()
    const tmpBoks = new THREE.Box3()
    /** Hjørnene av hver dels egen boks (verden) – mye tettere enn én samlet boks. */
    const modellPunkter = (maksTrinn?: number): THREE.Vector3[] => {
      const pts: THREE.Vector3[] = []
      modelGroup.updateMatrixWorld(true)
      modelGroup.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || !m.geometry) return
        const t = m.userData.trinn as number | undefined
        if (maksTrinn !== undefined && t !== undefined && t > maksTrinn) return
        // Kontekst (eksisterende husvegg) rammes ikke inn – produktet er motivet.
        if (t === -1) return
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
        const bb = m.geometry.boundingBox!
        for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
          pts.push(new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld))
        }
      })
      return pts.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))
    }
    const modellBoks = (maksTrinn?: number): THREE.Box3 | null => {
      const pts = modellPunkter(maksTrinn)
      if (!pts.length) return null
      boks.makeEmpty()
      for (const p of pts) boks.expandByPoint(p)
      void tmpBoks
      return boks
    }
    /**
     * Eksakt perspektivisk innpasning: avstanden som får alle punktene inn i
     * det frie området (canvas minus overlegg), og siktepunkt som sentrerer
     * silhuetten (ikke bare boksen) i bildet.
     */
    const beregnRamme = (retning: THREE.Vector3, pts: THREE.Vector3[], aspect: number, fritt: { w: number; h: number }, luft = 1.1) => {
      const b = new THREE.Box3().setFromPoints(pts)
      const target = b.getCenter(new THREE.Vector3())
      const dir = retning.clone().normalize()
      const opp = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0)
      const right = new THREE.Vector3().crossVectors(opp, dir).normalize()
      const up = new THREE.Vector3().crossVectors(dir, right).normalize()
      const tanV = Math.tan((camera.fov * Math.PI) / 360) * fritt.h
      const tanH = Math.tan((camera.fov * Math.PI) / 360) * aspect * fritt.w
      const c = new THREE.Vector3()
      const tilpass = () => {
        let D = 0
        for (const p of pts) {
          c.copy(p).sub(target)
          const z = c.dot(dir)
          D = Math.max(D, z + Math.abs(c.dot(right)) / tanH, z + Math.abs(c.dot(up)) / tanV)
        }
        return D
      }
      let D = tilpass()
      for (let it = 0; it < 3; it++) {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
        for (const p of pts) {
          c.copy(p).sub(target)
          const w = Math.max(1e-3, D - c.dot(dir))
          const sx = c.dot(right) / w
          const sy = c.dot(up) / w
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
        }
        target.addScaledVector(right, ((x0 + x1) / 2) * D).addScaledVector(up, ((y0 + y1) / 2) * D)
        D = tilpass()
      }
      D *= luft
      // Ikke la kameraet havne under bakken (lave vinkler mot høye modeller).
      const pos = target.clone().addScaledVector(dir, D)
      if (pos.y < 0.15) pos.y = 0.15
      return { pos, target, D }
    }
    const frittOmrade = () => {
      const w = mount.clientWidth || 1
      const h = mount.clientHeight || 1
      const i = innfeltRef.current
      return {
        w: Math.max(0.25, (w - i.venstre - i.hoyre) / w),
        h: Math.max(0.25, (h - i.topp - i.bunn) / h),
      }
    }
    const rammeInn = (retning: THREE.Vector3, animer: boolean) => {
      const pts = modellPunkter()
      if (!pts.length) return false
      // Små produkter får litt mer luft (mindre perspektivforvrengning, og
      // rutenettet rundt gir følelse av størrelse).
      const bb = new THREE.Box3().setFromPoints(pts)
      const str = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z)
      const luft = 1.1 + 0.22 * Math.min(1, Math.max(0, (2 - str) / 1.6))
      const r = beregnRamme(retning, pts, camera.aspect || 1, frittOmrade(), luft)
      // Skyggekameraet følger modellens størrelse (skarpere skygger, ingen «acne»).
      const rad = Math.max(1.5, str * 0.85)
      const sk = keyLightRef.current?.shadow.camera
      if (sk && Math.abs(sk.right - rad) > 0.05) {
        sk.left = -rad; sk.right = rad; sk.top = rad; sk.bottom = -rad
        sk.far = Math.max(30, rad * 6)
        sk.updateProjectionMatrix()
      }
      controls.minDistance = Math.max(0.3, r.D * 0.2)
      controls.maxDistance = Math.max(r.D * 4, 3)
      if (animer) kamMal = { pos: r.pos, target: r.target }
      else {
        kamMal = null
        controls.target.copy(r.target)
        camera.position.copy(r.pos)
        controls.update()
      }
      return true
    }
    const naaRetning = () => camera.position.clone().sub(controls.target).normalize()

    // --- Hurtigvinkler ---
    const setView = (preset: ViewPreset) => {
      rammeInn(new THREE.Vector3(...PRESET_RETNING[preset]), true)
    }
    const zoom = (factor: number) => {
      kamMal = null
      const dir = camera.position.clone().sub(controls.target)
      const d = Math.max(controls.minDistance, Math.min(controls.maxDistance, dir.length() * factor))
      camera.position.copy(controls.target).add(dir.setLength(d))
      controls.update()
    }
    // Roter kameraet rundt målet via knapper (for enheter uten mus/dra).
    const orbit = (dTheta: number, dPhi: number) => {
      kamMal = null
      const offset = camera.position.clone().sub(controls.target)
      const sph = new THREE.Spherical().setFromVector3(offset)
      sph.theta += dTheta
      // Hold samme polare grenser som OrbitControls (unngå å gå under bakken).
      sph.phi = Math.max(0.05, Math.min(controls.maxPolarAngle, sph.phi + dPhi))
      offset.setFromSpherical(sph)
      camera.position.copy(controls.target).add(offset)
      controls.update()
    }
    const snapshot = (ex: number, preset?: ViewPreset, opts?: SnapshotOpts): string => {
      const savedPos = camera.position.clone()
      const savedTarget = controls.target.clone()
      const cw = mount.clientWidth
      const ch = mount.clientHeight
      const W = opts?.bredde ?? cw
      const H = opts?.hoyde ?? ch
      const eget = !!opts?.bredde
      // Sett splittgrad.
      for (const { obj, base, dir } of explodablesRef.current) obj.position.copy(base).addScaledVector(dir, ex)
      // Byggetrinn: skjul deler fra senere trinn.
      const visSaved: Array<[THREE.Object3D, boolean]> = []
      if (opts?.maksTrinn !== undefined) {
        modelGroup.traverse((o) => {
          const t = o.userData.trinn as number | undefined
          if (t === undefined) return
          visSaved.push([o, o.visible])
          o.visible = t <= opts.maksTrinn! && !new Set(hiddenPartsRef.current.split(',')).has(String(o.userData.part ?? ''))
        })
      }
      const handlesWere = handleGroup.visible
      handleGroup.visible = false
      // Nullstill all emissive (valg/«vis frem»-puls) så bildet blir rent.
      const emSaved: { m: THREE.MeshStandardMaterial; hex: number; int: number }[] = []
      modelGroup.traverse((o) => {
        const mm = (o as THREE.Mesh).material
        if (!mm) return
        for (const m of Array.isArray(mm) ? mm : [mm]) {
          const sm = m as THREE.MeshStandardMaterial
          if (sm.emissive && (sm.emissive.getHex() !== 0 || sm.emissiveIntensity !== 0)) {
            emSaved.push({ m: sm, hex: sm.emissive.getHex(), int: sm.emissiveIntensity })
            sm.emissive.setHex(0x000000); sm.emissiveIntensity = 0
          }
        }
      })
      const savedAspect = camera.aspect
      const savedView = camera.view ? { ...camera.view } : null
      if (eget) {
        renderer.setSize(W, H, false)
        camera.aspect = W / H
      }
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
      // Til PDF: alltid ren, komplett innramming av HELE modellen (samme
      // utsnitt for alle byggetrinn), uavhengig av hva brukeren ser nå.
      const pts = modellPunkter()
      if (pts.length && preset) {
        // Splittet: rammen må romme delene i sin splittede posisjon.
        const r = beregnRamme(new THREE.Vector3(...PRESET_RETNING[preset]), pts, camera.aspect, { w: 1, h: 1 }, ex > 0.01 ? 1.12 : 1.04)
        controls.target.copy(r.target)
        camera.position.copy(r.pos)
        camera.lookAt(r.target)
      }
      renderer.setViewport(0, 0, eget ? W : cw, eget ? H : ch)
      renderer.setScissorTest(false)
      renderer.clear()
      renderer.render(scene, camera)
      let url = ''
      try { url = renderer.domElement.toDataURL('image/png') } catch { url = '' }
      // Gjenopprett alt.
      for (const [o, v] of visSaved) o.visible = v
      for (const s of emSaved) { s.m.emissive.setHex(s.hex); s.m.emissiveIntensity = s.int }
      const cur = explodeAnimRef.current
      for (const { obj, base, dir } of explodablesRef.current) obj.position.copy(base).addScaledVector(dir, cur)
      handleGroup.visible = handlesWere
      if (eget) renderer.setSize(cw, ch, false)
      camera.aspect = savedAspect
      if (savedView) camera.setViewOffset(savedView.fullWidth, savedView.fullHeight, savedView.offsetX, savedView.offsetY, savedView.width, savedView.height)
      camera.updateProjectionMatrix()
      camera.position.copy(savedPos)
      controls.target.copy(savedTarget)
      controls.update()
      vekk()
      return url
    }
    // --- Valg/markering av del ---
    let selected: THREE.Object3D | null = null
    const savedEmissive = new Map<THREE.MeshStandardMaterial, { hex: number; intensity: number }>()
    const markSelected = (obj: THREE.Object3D | null, on: boolean) => {
      obj?.traverse((c) => {
        const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
        if (!m || !m.emissive) return
        if (on) {
          if (!savedEmissive.has(m)) savedEmissive.set(m, { hex: m.emissive.getHex(), intensity: m.emissiveIntensity })
          m.emissive.setHex(0x2f6d4f)
          m.emissiveIntensity = 0.55
        } else {
          const s = savedEmissive.get(m)
          if (s) { m.emissive.setHex(s.hex); m.emissiveIntensity = s.intensity; savedEmissive.delete(m) }
        }
      })
    }
    const selectFromMesh = (mesh: THREE.Object3D | null) => {
      let cur: THREE.Object3D | null = mesh
      while (cur && !cur.userData.info) cur = cur.parent
      if (selected) markSelected(selected, false)
      selected = cur
      if (cur) { markSelected(cur, true); onSelectPartRef.current?.({ ...(cur.userData.info as PartInfo), pid: typeof cur.userData.pid === 'string' ? cur.userData.pid : undefined }) }
      else onSelectPartRef.current?.(null)
    }
    const deselect = () => {
      if (selected) { markSelected(selected, false); selected = null }
      onSelectPartRef.current?.(null)
    }

    if (apiRef) apiRef.current = {
      setView, zoom, orbit, snapshot, deselect,
      rammeInn: (preset?: ViewPreset) => { rammeInn(preset ? new THREE.Vector3(...PRESET_RETNING[preset]) : ISO_RETNING, true) },
    }

    // Orienteringskuben skaleres ned på smale skjermer (mobil).
    const gizmoStr = () => ((mount.clientWidth || 800) < 640 ? 92 : 132)
    const GIZMO_PAD = 10
    const gizmoTopp = () => Math.max(GIZMO_PAD, innfeltRef.current.gizmoTopp ?? GIZMO_PAD)

    // --- Dra-håndtak ---
    const raycaster = new THREE.Raycaster()
    // Raycaster treffer også skjulte mesh. Plukk den nærmeste som FAKTISK er
    // synlig (self + alle foreldre), så man klikker på det man ser (ikke det
    // skjulte taket foran konstruksjonen).
    const firstVisibleHit = (hits: THREE.Intersection[]): THREE.Intersection | undefined => {
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object
        let vis = true
        while (o) { if (!o.visible) { vis = false; break } o = o.parent }
        if (vis) return h
      }
      return undefined
    }
    const pointer = new THREE.Vector2()
    let dragging: { data: HandleData; startVal: number; startPoint: THREE.Vector3; axisDir: THREE.Vector3; plane: THREE.Plane; factor: number } | null = null
    let hovered: THREE.Object3D | null = null
    let hoveredInfo: PartInfo | null = null

    const setPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    }

    // Finn håndtak-gruppen fra et truffet mesh (raycast er rekursiv).
    const resolveHandle = (o: THREE.Object3D | null): THREE.Object3D | null => {
      let cur: THREE.Object3D | null = o
      while (cur && !cur.userData.handle) cur = cur.parent
      return cur
    }
    // Finn mesh-id (userData.pid) fra et truffet mesh – for maling av ett bord.
    const resolvePid = (o: THREE.Object3D | null): string | null => {
      let cur: THREE.Object3D | null = o
      while (cur && !cur.userData.pid) cur = cur.parent
      return (cur?.userData.pid as string) ?? null
    }
    let downXY: { x: number; y: number } | null = null
    const setHover = (obj: THREE.Object3D | null, on: boolean) => {
      if (!obj) return
      const bs = (obj.userData.baseScale as number) ?? 1
      const s = bs * (on ? 1.35 : 1)
      obj.scale.set(s, s, s)
    }

    const onPointerDown = (e: PointerEvent) => {
      // ViewCube-klikk (øvre høyre hjørne) har prioritet.
      const grect = renderer.domElement.getBoundingClientRect()
      const px = e.clientX - grect.left
      const py = e.clientY - grect.top
      const GIZMO_SIZE = gizmoStr()
      const gx0 = grect.width - GIZMO_SIZE - GIZMO_PAD
      const gy0 = gizmoTopp()
      if (px >= gx0 && px <= grect.width - GIZMO_PAD && py >= gy0 && py <= gy0 + GIZMO_SIZE) {
        const nx = ((px - gx0) / GIZMO_SIZE) * 2 - 1
        const ny = -((py - gy0) / GIZMO_SIZE) * 2 + 1
        raycaster.setFromCamera(new THREE.Vector2(nx, ny), gizmoCam)
        const gHit = raycaster.intersectObject(gizmoCube, false)[0]
        if (gHit?.face) {
          const preset = normalToPreset(gHit.face.normal)
          if (preset) setView(preset)
        }
        return
      }

      // Registrer for klikk-deteksjon (maling / valg av del) på pointerup.
      downXY = { x: e.clientX, y: e.clientY }
      if (paintModeRef.current) return

      setPointer(e)
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(handleGroup.children, true)
      const obj = resolveHandle(hits[0]?.object ?? null)
      if (!obj) return
      const data = obj.userData.handle as HandleData
      const spesifikasjon = handtakSpec(data)
      const axisDir = axisVec(spesifikasjon.akse)
      const start = obj.getWorldPosition(new THREE.Vector3())
      // Plan gjennom håndtaket, normal ~mot kamera men vinkelrett på aksen.
      const camDir = camera.getWorldDirection(new THREE.Vector3())
      const normal = axisDir.clone().cross(camDir).cross(axisDir).normalize()
      if (normal.lengthSq() < 1e-4) normal.copy(camDir)
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, start)
      dragging = {
        data,
        startVal: data.fritt ? data.fritt.verdi : Number(configRef.current[data.dim!.key]),
        startPoint: start,
        axisDir,
        plane,
        // Modellmål er symmetriske om origo (halv utstrekning per side); frie
        // håndtak måler selve elementet og går 1:1 med draget.
        factor: data.fritt ? spesifikasjon.retning : spesifikasjon.akse === 'y' ? 1 : 2,
      }
      controls.enabled = false
      draRef.current = true
      renderer.domElement.setPointerCapture(e.pointerId)
      onDragLabelRef.current?.(spesifikasjon.label)
    }

    const onPointerMove = (e: PointerEvent) => {
      setPointer(e)
      if (dragging) {
        raycaster.setFromCamera(pointer, camera)
        const hit = new THREE.Vector3()
        if (!raycaster.ray.intersectPlane(dragging.plane, hit)) return
        const delta = hit.sub(dragging.startPoint).dot(dragging.axisDir) // meter
        const sp = handtakSpec(dragging.data)
        let val = dragging.startVal + delta * dragging.factor * 100 // → cm
        val = Math.round(val / sp.steg) * sp.steg
        val = Math.max(sp.min, Math.min(sp.maks, val))
        const fritt = dragging.data.fritt
        if (fritt) {
          if (val !== fritt.verdi) onChangeRef.current(fritt.skriv(val))
        } else if (val !== Number(configRef.current[dragging.data.dim!.key])) {
          onChangeRef.current({ [dragging.data.dim!.key]: val })
        }
        return
      }
      // Hover-tilbakemelding på håndtak.
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(handleGroup.children, true)
      const next = resolveHandle(hits[0]?.object ?? null)
      if (next !== hovered) {
        setHover(hovered, false)
        setHover(next, true)
        hovered = next
      }
      // Hover på selve delen (for å identifisere mål/treslag).
      let info: PartInfo | null = null
      if (!next) {
        const mhit = firstVisibleHit(raycaster.intersectObject(modelGroup, true))
        let cur: THREE.Object3D | null = mhit?.object ?? null
        while (cur && !cur.userData.info) cur = cur.parent
        info = (cur?.userData.info as PartInfo) ?? null
      }
      if (JSON.stringify(info) !== JSON.stringify(hoveredInfo)) {
        hoveredInfo = info
        onHoverPartRef.current?.(info)
      }
      renderer.domElement.style.cursor = next ? 'grab' : info ? 'pointer' : 'default'
    }

    const onPointerUp = (e: PointerEvent) => {
      const wasDragging = !!dragging
      if (dragging) {
        dragging = null
        draRef.current = false
        // Ramm inn de nye målene når brukeren slipper håndtaket.
        rammeRef.current = { modus: 'behold', animer: true, tid: performance.now() + 120 }
        controls.enabled = true
        onDragLabelRef.current?.(null)
        try { renderer.domElement.releasePointerCapture(e.pointerId) } catch { /* noop */ }
      }
      // Klikk (liten bevegelse): mal delen, eller velg/marker den.
      if (downXY && !wasDragging) {
        const moved = Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y)
        if (moved < 5) {
          setPointer(e)
          raycaster.setFromCamera(pointer, camera)
          const hit = firstVisibleHit(raycaster.intersectObject(modelGroup, true))
          if (paintModeRef.current) {
            const pid = resolvePid(hit?.object ?? null)
            if (pid) onPaintRef.current?.(pid)
          } else {
            selectFromMesh(hit?.object ?? null)
          }
        }
      }
      downXY = null
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    // Resize.
    const resize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      if (w === 0 || h === 0) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(() => { resize(); vekk() })
    ro.observe(mount)
    // All direkte interaksjon med lerretet (hover-markering, dra, zoom) vekker rendringen.
    const dom = renderer.domElement
    dom.addEventListener('pointermove', vekk)
    dom.addEventListener('pointerdown', vekk)
    dom.addEventListener('wheel', vekk, { passive: true })
    window.addEventListener('pointerup', vekk)
    controls.addEventListener('change', vekk)

    let slipp: Array<{ obj: THREE.Object3D; baseY: number; hoyde: number; start: number }> = []
    oppdaterSynlighetRef.current = () => {
      const hidden = new Set(hiddenPartsRef.current.split(',').filter(Boolean))
      const maks = byggetrinnRef.current
      modelGroup.traverse((o) => {
        const p = o.userData.part as string | undefined
        const t = o.userData.trinn as number | undefined
        if (p === undefined && t === undefined) return
        let vis = !(p && hidden.has(p))
        if (maks !== null && t !== undefined && t > maks) vis = false
        o.visible = vis
      })
    }
    slippInnRef.current = (trinn: number) => {
      const b = modellBoks()
      const h = b ? Math.max(0.15, (b.max.y - b.min.y) * 0.35) : 0.4
      // Avslutt pågående fall først (tilbake til basisposisjon).
      for (const e of slipp) e.obj.position.y = e.baseY
      slipp = []
      const start = performance.now()
      modelGroup.traverse((o) => {
        if (o.userData.trinn !== trinn || !(o as THREE.Mesh).isMesh) return
        slipp.push({ obj: o, baseY: o.position.y, hoyde: h, start })
        o.position.y += h
      })
    }

    let raf = 0
    let lastW = 0
    let lastH = 0
    const camQuatInv = new THREE.Quaternion()
    // «Vis frem» – kinematisk sekvens av «shots». Kameraet kretser rundt modellen
    // (vekslende retning via fortegnet på `spin`), zoomer inn/ut (`zoom`), splitter
    // modellen for å vise sammenføyninger (`explode`), og fremhever en viktig
    // delgruppe med en varm puls (`focus` = gruppeindeks, null = ingen).
    //  focus = motiv å gå tett på (0..1 = andel inn i motivlista sortert etter
    //          størrelse; null = vid oversikt). Ved fokus rammer kameraet inn
    //          selve motivet på nært hold, så den fremhevede delen er nær kamera.
    //  height = kameraets y-retningskomponent (lav = øyehøyde, høy = ovenfra).
    //  look   = (kun vide skudd) sikt-høyde som andel av modellhøyden.
    //  dist   = (kun fokus-skudd) kameraavstand som multiplum av motivets radius.
    const SHOWCASE_SHOTS = [
      { focus: null as number | null, look: 0.52, height: 0.80, zoom: 1.28, dist: 0, spin: 0.0028, hold: 150, explode: 0 }, // vid hero
      { focus: 0.0,  look: 0, height: 0.30, zoom: 0, dist: 2.8, spin: 0.0030, hold: 180, explode: 0 }, // største del, lavt & tett
      { focus: 0.45, look: 0, height: 0.55, zoom: 0, dist: 3.0, spin: -0.0034, hold: 190, explode: 1 }, // mellomdel, splittet
      { focus: null, look: 0.72, height: 1.18, zoom: 1.08, dist: 0, spin: -0.0030, hold: 140, explode: 1 }, // høyt, splittet
      { focus: 1.0,  look: 0, height: 0.40, zoom: 0, dist: 2.4, spin: 0.0038, hold: 190, explode: 0 }, // liten detalj/knutepunkt, tett
      { focus: null, look: 0.48, height: 0.60, zoom: 1.05, dist: 0, spin: 0.0028, hold: 140, explode: 0 }, // vid utro
    ]
    let showcaseAz = 0
    let showcaseH = 2 // modellhøyde (m), settes når «vis frem» starter
    let showcaseFrame = 0
    let wasShowcase = false
    let savedMinDist = 0.4 // controls.minDistance å gjenopprette etter «vis frem»
    const showcaseGoal = new THREE.Vector3()
    const showcaseDir = new THREE.Vector3()
    const showcaseTargetGoal = new THREE.Vector3()

    // «Motiver»: meshes gruppert per delnavn (info.navn) med felles bbox. Hvert
    // motiv har materialer (til puls-highlight), meshene (til å finne senter live)
    // og en radius (til kameraavstand), så kameraet kan gå tett på nettopp den delen.
    // Et motiv = én representativ del-instans (rep) kameraet går tett på, pluss
    // alle materialene i samme delgruppe som pulser (så hele delkategorien lyser
    // mens den nærmeste instansen er stor i bildet). Radius = rep-instansens egen
    // størrelse, så små deler (knutepunkt) gir ekte nærbilder.
    type Subject = { rep: THREE.Mesh; mats: THREE.MeshStandardMaterial[]; radius: number }
    let showcaseSubjects: Subject[] = []
    let hiSaved: { m: THREE.MeshStandardMaterial; hex: number; intn: number }[] = []
    const clearHighlight = () => {
      for (const s of hiSaved) { s.m.emissive.setHex(s.hex); s.m.emissiveIntensity = s.intn }
      hiSaved = []
    }
    const _sbB = new THREE.Box3(), _sSize = new THREE.Vector3(), _sCenter = new THREE.Vector3()
    const computeSubjects = (): Subject[] => {
      modelGroup.updateWorldMatrix(true, true)
      type G = { mats: THREE.MeshStandardMaterial[]; rep: THREE.Mesh; repScore: number; repRad: number }
      const groups = new Map<string, G>()
      modelGroup.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        let cur: THREE.Object3D | null = o
        while (cur && !cur.userData.info) cur = cur.parent
        const navn = (cur?.userData.info as PartInfo | undefined)?.navn
        if (!navn || navn.toLowerCase().includes('husvegg')) return
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        if (!mesh.geometry.boundingBox) return
        _sbB.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
        _sbB.getSize(_sSize); _sbB.getCenter(_sCenter)
        const rad = Math.max(0.15, 0.5 * Math.max(_sSize.x, _sSize.y, _sSize.z))
        const score = _sCenter.x + _sCenter.z // fremre-høyre instans = fin hero-vinkel
        const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter((m) => (m as THREE.MeshStandardMaterial).emissive) as THREE.MeshStandardMaterial[]
        let g = groups.get(navn)
        if (!g) { g = { mats: [], rep: mesh, repScore: -Infinity, repRad: rad }; groups.set(navn, g) }
        g.mats.push(...mats)
        if (score > g.repScore) { g.repScore = score; g.rep = mesh; g.repRad = rad }
      })
      return [...groups.values()]
        .map((g) => ({ rep: g.rep, mats: g.mats, radius: g.repRad }))
        .sort((a, b) => a.radius - b.radius) // minste deler først → ekte nærbilder
    }
    // Live senter (world) for motivets rep-instans – følger delen når modellen splittes.
    const subjectCenter = (s: Subject, out: THREE.Vector3) => {
      s.rep.updateWorldMatrix(true, false)
      if (!s.rep.geometry.boundingBox) s.rep.geometry.computeBoundingBox()
      _sbB.copy(s.rep.geometry.boundingBox!).applyMatrix4(s.rep.matrixWorld)
      return _sbB.getCenter(out)
    }
    const resolveSubject = (focus: number | null): Subject | null =>
      focus == null || !showcaseSubjects.length ? null : (showcaseSubjects[Math.round(focus * (showcaseSubjects.length - 1))] ?? null)
    const highlightSubject = (s: Subject | null) => {
      clearHighlight()
      if (!s) return
      for (const m of s.mats) { hiSaved.push({ m, hex: m.emissive.getHex(), intn: m.emissiveIntensity }); m.emissive.setHex(0xff9a3c) }
    }
    const forrigeKam = new Float64Array(32)
    const prikkPos = new THREE.Vector3()
    // Tilvalg-prikkene er DOM-elementer som projiseres fra et anker i modellen.
    // Uten en okklusjonstest ville en prikk på baksiden lyse rett gjennom
    // bygget og se ut som om den satt på takflaten. Vi skyter derfor en stråle
    // fra kameraet mot ankeret og skjuler prikken hvis noe synlig ligger foran.
    const prikkRay = new THREE.Raycaster()
    const prikkAnker = new THREE.Vector3()
    const prikkRetn = new THREE.Vector3()
    const prikkSkjult = new Map<string, boolean>()
    let prikkTakt = 0
    /**
     * Hører ankeret til en vegg (`userData.utover`), og vender den veggen bort
     * fra kameraet? Da skal prikken ikke vises i det hele tatt – ellers ser den
     * ut til å sitte på veggen man ser på, og tilvalget havner på feil side.
     */
    const venderBort = (a: THREE.Object3D): boolean => {
      const u = a.userData.utover as [number, number, number] | undefined
      if (!u) return false
      prikkAnker.setFromMatrixPosition(a.matrixWorld)
      prikkRetn.set(u[0], u[1], u[2]).transformDirection(a.matrixWorld)
      return prikkRetn.dot(prikkAnker.sub(camera.position)) >= 0
    }
    /** Ligger ankeret bak noe synlig i modellen? */
    const bakBygget = (a: THREE.Object3D): boolean => {
      const mg = modelGroupRef.current
      if (!mg) return false
      prikkAnker.setFromMatrixPosition(a.matrixWorld)
      prikkRetn.copy(prikkAnker).sub(camera.position)
      const avstand = prikkRetn.length()
      if (avstand < 0.01) return false
      prikkRay.set(camera.position, prikkRetn.normalize())
      // 5 cm slingringsmonn, så veggen prikken selv henger utenpå ikke teller.
      const grense = avstand - 0.05
      for (const t of prikkRay.intersectObject(mg, true)) {
        if (t.distance >= grense) break
        let o: THREE.Object3D | null = t.object
        let synlig = true
        while (o) {
          if (!o.visible) { synlig = false; break }
          o = o.parent
        }
        // Boligen garasjen står inntil er gjennomsiktig og skjuler ingenting.
        if (synlig && t.object.userData.part !== 'kontekst') return true
      }
      return false
    }
    const loop = () => {
      // «Vis frem»: kinematisk kamerakjøring – kretsing (skiftende retning),
      // inn/ut-zoom, splittvisning som avdekker sammenføyninger, og puls på
      // viktige deler. Kameraet nudges før controls.update() så orbit følger med.
      if (showcaseRef.current) {
        if (!wasShowcase) {
          // Start mykt der kameraet står: utled asimut + baseradius derfra.
          const off = camera.position.clone().sub(controls.target)
          showcaseAz = Math.atan2(off.x, off.z)
          showcaseRadiusRef.current = Math.max(off.length(), 1)
          showcaseIdxRef.current = 0
          showcaseHoldRef.current = 0
          showcaseFrame = 0
          showcaseH = Math.max(0.5, templateRef.current.bounds(configRef.current).y)
          showcaseSubjects = computeSubjects()
          savedMinDist = controls.minDistance
          controls.minDistance = 0.1 // tillat tette nærbilder under «vis frem»
          deselect()
          highlightSubject(resolveSubject(SHOWCASE_SHOTS[0].focus))
          wasShowcase = true
        }
        showcaseFrame += 1
        const shot = SHOWCASE_SHOTS[showcaseIdxRef.current % SHOWCASE_SHOTS.length]
        showcaseAz += shot.spin
        const subj = resolveSubject(shot.focus)
        if (subj) {
          // Fokus-skudd: sikt på selve delen og gå tett på – delen er nær kamera.
          subjectCenter(subj, showcaseTargetGoal)
          const r = Math.max(subj.radius * shot.dist, showcaseRadiusRef.current * 0.12)
          controls.target.lerp(showcaseTargetGoal, 0.06)
          showcaseDir.set(Math.sin(showcaseAz), shot.height, Math.cos(showcaseAz)).normalize()
          showcaseGoal.copy(controls.target).addScaledVector(showcaseDir, r)
        } else {
          // Vidt skudd: sikt-punktet glir opp/ned langs modellen (bakke → tak).
          showcaseTargetGoal.set(0, showcaseH * shot.look, 0)
          controls.target.lerp(showcaseTargetGoal, 0.05)
          showcaseDir.set(Math.sin(showcaseAz), shot.height, Math.cos(showcaseAz)).normalize()
          showcaseGoal.copy(controls.target).addScaledVector(showcaseDir, showcaseRadiusRef.current * shot.zoom)
        }
        camera.position.lerp(showcaseGoal, 0.06) // rask, men myk overgang
        if (hiSaved.length) {
          const puls = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(showcaseFrame * 0.11))
          for (const s of hiSaved) s.m.emissiveIntensity = puls
        }
        showcaseHoldRef.current += 1
        if (showcaseHoldRef.current >= shot.hold) {
          showcaseIdxRef.current = (showcaseIdxRef.current + 1) % SHOWCASE_SHOTS.length
          showcaseHoldRef.current = 0
          highlightSubject(resolveSubject(SHOWCASE_SHOTS[showcaseIdxRef.current % SHOWCASE_SHOTS.length].focus))
        }
      } else if (wasShowcase) {
        clearHighlight()
        controls.minDistance = savedMinDist
        wasShowcase = false
        rammeRef.current = { modus: 'behold', animer: true, tid: 0 }
      }

      // GROUND_CLAMP: la brukeren rotere vertikalt helt ned mot bakken. Målet
      // ligger i modellens senterhøyde, så en fast grense på PI/2 (horisonten)
      // stopper blikket i «menneskehøyde». Vi regner i stedet ut øvre polarvinkel
      // slik at kameraet kan senkes til like over bakkeplanet (y ≈ 0), men aldri
      // under det (som ville vist undersiden av rutenettet). Grensen avhenger av
      // avstand og målhøyde og oppdateres derfor hver frame.
      {
        const dist = camera.position.distanceTo(controls.target)
        const minCamY = 0.05
        const cosMax = Math.max(-1, Math.min(1, (minCamY - controls.target.y) / Math.max(dist, 1e-3)))
        controls.maxPolarAngle = Math.min(Math.PI - 0.02, Math.acos(cosMax))
      }
      controls.update()

      // Selv-korrigerende størrelse: fanger opp tilfeller der beholderen er 0×0
      // ved montering (f.eks. ved klient-navigasjon inn i en modell) uten å måtte
      // laste siden på nytt. Oppdaterer renderer + kamera når størrelsen endres.
      const mw = mount.clientWidth
      const mh = mount.clientHeight
      if (mw > 0 && mh > 0 && (mw !== lastW || mh !== lastH)) {
        lastW = mw
        lastH = mh
        renderer.setSize(mw, mh, false)
        camera.aspect = mw / mh
        camera.updateProjectionMatrix()
      }

      // Skjermforskyvning: sentrer modellen i det frie området mellom
      // overleggene (sidepanel/verktøylinjer), ikke midt i canvas.
      {
        const i = innfeltRef.current
        const ox = (i.hoyre - i.venstre) / 2
        const oy = (i.bunn - i.topp) / 2
        const v = camera.view
        if (mw > 0 && mh > 0 && (!v || v.offsetX !== ox || v.offsetY !== oy || v.fullWidth !== mw || v.fullHeight !== mh)) {
          camera.setViewOffset(mw, mh, ox, oy, mw, mh)
          camera.updateProjectionMatrix()
        }
      }

      // Innramming (produktbytte, nye mål, nye innfelt) – utsatt til brukeren
      // har sluppet håndtaket, og aldri mens «vis frem» kjører.
      const rm = rammeRef.current
      if (rm && !draRef.current && !showcaseRef.current && performance.now() >= rm.tid && mw > 0 && mh > 0) {
        if (rammeInn(rm.modus === 'iso' ? ISO_RETNING : naaRetning(), rm.animer)) rammeRef.current = null
      }
      if (kamMal && !showcaseRef.current) {
        camera.position.lerp(kamMal.pos, 0.16)
        controls.target.lerp(kamMal.target, 0.16)
        if (camera.position.distanceTo(kamMal.pos) < 0.002 && controls.target.distanceTo(kamMal.target) < 0.002) {
          camera.position.copy(kamMal.pos)
          controls.target.copy(kamMal.target)
          kamMal = null
        }
        controls.update()
      }

      // Byggetrinn: nye deler «faller» på plass.
      if (slipp.length) {
        const naa = performance.now()
        slipp = slipp.filter((e) => {
          const t = Math.min(1, (naa - e.start) / 650)
          const k = 1 - Math.pow(1 - t, 3)
          e.obj.position.y = e.baseY + e.hoyde * (1 - k)
          return t < 1
        })
      }

      // Myk animasjon av splittvisning mot målet. «Vis frem» overstyrer med
      // gjeldende shot sin splittgrad; ellers følges brukerens valg.
      const target = showcaseRef.current
        ? SHOWCASE_SHOTS[showcaseIdxRef.current % SHOWCASE_SHOTS.length].explode
        : explodeRef.current
      if (Math.abs(explodeAnimRef.current - target) > 0.0005) {
        // Roligere splitting mens «vis frem» kjører; snappy ved manuell veksling.
        const exLerp = showcaseRef.current ? 0.035 : 0.12
        explodeAnimRef.current += (target - explodeAnimRef.current) * exLerp
        if (Math.abs(explodeAnimRef.current - target) <= 0.0005) explodeAnimRef.current = target
        const ea = explodeAnimRef.current
        for (const { obj, base, dir } of explodablesRef.current) obj.position.copy(base).addScaledVector(dir, ea)
        for (const { obj, base, dir } of handlesRef.current) obj.position.copy(base).addScaledVector(dir, ea * 0.35)
        // Gulvdekke/kledning fades til halvgjennomsiktig når modellen splittes.
        const skinOp = 1 - 0.62 * Math.min(1, ea)
        for (const mm of skinRef.current) {
          mm.transparent = ea > 0.001
          mm.opacity = skinOp
          mm.depthWrite = skinOp > 0.98
        }
      }

      // Skjul dra-håndtakene mens «vis frem» kjører – ren presentasjon.
      handleGroup.visible = showHandlesRef.current && !showcaseRef.current && byggetrinnRef.current === null
      // Hold dra-håndtakene i konstant skjermstørrelse uansett zoom-nivå.
      if (handlesRef.current.length) {
        const camDist = camera.position.distanceTo(controls.target)
        const hScale = Math.min(Math.max(camDist / 4.2, 0.45), 10)
        for (const { obj } of handlesRef.current) obj.scale.setScalar(hScale)
      }


      // Noe i bevegelse? Da holdes rendringen våken.
      const animerer =
        showcaseRef.current || slipp.length > 0 || kamMal !== null || rammeRef.current !== null ||
        Math.abs(explodeAnimRef.current - target) > 0.0005
      camera.updateMatrixWorld()
      const me = camera.matrixWorld.elements
      const pe = camera.projectionMatrix.elements
      let kamEndret = false
      for (let k = 0; k < 16; k++) {
        if (me[k] !== forrigeKam[k] || pe[k] !== forrigeKam[16 + k]) { kamEndret = true; forrigeKam[k] = me[k]; forrigeKam[16 + k] = pe[k] }
      }
      if (animerer || kamEndret) vekk()
      if (performance.now() > renderTilRef.current) {
        raf = requestAnimationFrame(loop)
        return
      }

      const cw = mount.clientWidth
      const ch = mount.clientHeight

      // Tilvalg-prikker følger ankrene sine i modellen.
      if (prikkRef.current.size) {
        const synlig = visTilvalgRef.current && !showcaseRef.current
        // Strålene er for dyre å skyte hver frame – oppdater noen ganger i sekundet.
        const sjekkOkklusjon = synlig && prikkTakt++ % 6 === 0
        for (const [id, el] of prikkRef.current) {
          const a = ankreRef.current.get(id)
          if (!a || !synlig) { el.style.visibility = 'hidden'; continue }
          prikkPos.setFromMatrixPosition(a.matrixWorld).project(camera)
          if (prikkPos.z > 1) { el.style.visibility = 'hidden'; continue }
          if (sjekkOkklusjon || !prikkSkjult.has(id)) prikkSkjult.set(id, bakBygget(a))
          // Prikker som hører til en vegg vises bare fra den siden veggen er på.
          if (a.userData.utover && aapenTilvalgRef.current !== id && (venderBort(a) || prikkSkjult.get(id))) { el.style.visibility = 'hidden'; continue }
          // Andre prikker (møbler, kasser) bak modellen tones ned og krympes i stedet for å skjules:
          // da leser de som «på baksiden» i stedet for å lyse gjennom taket,
          // samtidig som tilvalget fortsatt er synlig og klikkbart.
          const bak = Boolean(prikkSkjult.get(id)) && aapenTilvalgRef.current !== id
          el.style.visibility = 'visible'
          el.style.opacity = bak ? '0.3' : '1'
          el.style.zIndex = bak ? '0' : '1'
          const px = ((prikkPos.x + 1) / 2) * cw
          const py = ((1 - prikkPos.y) / 2) * ch
          el.style.transform = `translate(${px}px, ${py}px)${bak ? ' scale(0.78)' : ''}`
          // Kortet åpnes mot den siden det er plass.
          el.dataset.side = px > cw - 270 ? 'v' : 'h'
          el.dataset.hoyde = py > ch - 200 ? 'opp' : 'ned'
        }
      }

      // Hovedscene.
      renderer.setViewport(0, 0, cw, ch)
      renderer.setScissorTest(false)
      renderer.clear()
      renderer.render(scene, camera)

      // ViewCube i øvre høyre hjørne: kuben roterer motsatt av kameraet,
      // så flaten mot deg alltid tilsvarer gjeldende utsikt (three: y=0 nederst).
      camQuatInv.copy(camera.quaternion).invert()
      gizmoCube.quaternion.copy(camQuatInv)
      const GIZMO_SIZE = gizmoStr()
      const gy = ch - GIZMO_SIZE - gizmoTopp()
      renderer.setViewport(cw - GIZMO_SIZE - GIZMO_PAD, gy, GIZMO_SIZE, GIZMO_SIZE)
      renderer.setScissor(cw - GIZMO_SIZE - GIZMO_PAD, gy, GIZMO_SIZE, GIZMO_SIZE)
      renderer.setScissorTest(true)
      renderer.clearDepth()
      renderer.render(gizmoScene, gizmoCam)
      renderer.setScissorTest(false)

      raf = requestAnimationFrame(loop)
    }
    loop()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('pointermove', vekk)
      dom.removeEventListener('pointerdown', vekk)
      dom.removeEventListener('wheel', vekk)
      window.removeEventListener('pointerup', vekk)
      controls.dispose()
      envTex.dispose()
      // Frigjør WebGL-konteksten eksplisitt – ellers hoper kontekster seg opp
      // ved gjentatte åpne/lukke, og nettleseren kutter dem (blank canvas).
      renderer.dispose()
      renderer.forceContextLoss()
      if (apiRef) apiRef.current = null
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- Byggetrinn-visning ---
  useEffect(() => {
    const forrige = byggetrinnRef.current
    byggetrinnRef.current = byggetrinn
    oppdaterSynlighetRef.current()
    if (byggetrinn !== null && (forrige === null || byggetrinn > forrige)) slippInnRef.current(byggetrinn)
  }, [byggetrinn])

  // --- Skygge av/på ---
  useEffect(() => {
    if (keyLightRef.current) keyLightRef.current.castShadow = shadows
    if (groundRef.current) groundRef.current.visible = shadows
  }, [shadows])

  // Splittvisningen animeres mykt i render-loopen (se `loop`) mot explodeRef.

  // --- Vis/skjul dra-håndtak ---
  useEffect(() => {
    if (handleGroupRef.current) handleGroupRef.current.visible = showHandles
  }, [showHandles])

  // --- Paint bucket-cursor ---
  useEffect(() => {
    const canvas = mountRef.current?.querySelector('canvas')
    if (!canvas) return
    const bucket =
      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cg transform='rotate(18 14 14)'%3E%3Cpath d='M7 11 h11 l-1.4 9.5 a1 1 0 0 1 -1 0.9 h-6.2 a1 1 0 0 1 -1 -0.9 z' fill='%231c1e22' stroke='white' stroke-width='1.3'/%3E%3Cpath d='M7 11 q5.5 -4.5 11 0' fill='none' stroke='white' stroke-width='1.4'/%3E%3Ccircle cx='22.5' cy='7' r='2.2' fill='%235aa47f' stroke='white' stroke-width='0.8'/%3E%3C/g%3E%3C/svg%3E\") 6 22, crosshair"
    canvas.style.cursor = paintMode ? bucket : ''
    return () => { canvas.style.cursor = '' }
  }, [paintMode])

  // --- Lysstyrke ---
  useEffect(() => {
    if (keyLightRef.current) keyLightRef.current.intensity = SOL_STYRKE * lightIntensity
    if (hemiLightRef.current) hemiLightRef.current.intensity = HEMI_STYRKE * lightIntensity
    if (sceneRef.current) sceneRef.current.environmentIntensity = 0.55 * lightIntensity
  }, [lightIntensity])

  // --- Tåke/dis ---
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    scene.fog = fog ? new THREE.Fog(0xebedf1, 1.5, 6.5) : null
  }, [fog])

  // --- Gulvrutenett av/på ---
  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid
  }, [showGrid])

  // --- Solvinkel (styrer retningslys + skygge) ---
  useEffect(() => {
    const key = keyLightRef.current
    if (!key) return
    const az = (sunAzimuth * Math.PI) / 180
    const el = (sunElevation * Math.PI) / 180
    const R = 6
    key.position.set(
      R * Math.cos(el) * Math.sin(az),
      Math.max(0.5, R * Math.sin(el)),
      R * Math.cos(el) * Math.cos(az),
    )
    key.target.position.set(0, 0, 0)
    key.target.updateMatrixWorld()
  }, [sunAzimuth, sunElevation])

  // --- Bygg om modell + håndtak når config endres ---
  useEffect(() => {
    const modelGroup = modelGroupRef.current
    const handleGroup = handleGroupRef.current
    const controls = controlsRef.current
    if (!modelGroup || !handleGroup) return
    // Ved klient-navigasjon kan config være tom {} et øyeblikk før den nullstilles
    // til defaultConfig. Ikke bygg/ramme inn på tom config (gir NaN-mål).
    if (Object.keys(configRef.current).length === 0) return

    const disposeGroup = (g: THREE.Group) => {
      g.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          mats.forEach((mm) => mm.dispose())
        }
      })
      g.clear()
    }

    // Modell.
    disposeGroup(modelGroup)
    if (woodOnRef.current && !woodTexRef.current) woodTexRef.current = makeWoodTexture()
    const built = templateRef.current.buildMesh(configRef.current, {
      overrides: overridesRef.current,
      woodTexture: woodOnRef.current ? woodTexRef.current : null,
    })
    modelGroup.add(built)
    ankreRef.current = new Map()
    built.traverse((o) => { if (typeof o.userData.hotspot === 'string') ankreRef.current.set(o.userData.hotspot, o) })
    vekk()
    // Treverk: årene langs delen (nye UV-er fra delens lengdeakse) og også i
    // bump-kartet, så lyset fanger strukturen.
    const woodBump = woodTexRef.current?.userData.bump as THREE.Texture | undefined
    if (woodOnRef.current && woodTexRef.current) {
      built.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        if (!mats.some((mm) => (mm as THREE.MeshStandardMaterial).map === woodTexRef.current)) return
        retteTreUv(m)
        for (const mm of mats) {
          const sm = mm as THREE.MeshStandardMaterial
          if (sm.map === woodTexRef.current && woodBump) {
            sm.bumpMap = woodBump
            sm.bumpScale = 1.4
            sm.needsUpdate = true
          }
        }
      })
    }

    // Samle deler som kan splittes (userData.explode) + påfør gjeldende split.
    explodablesRef.current = []
    skinRef.current = []
    built.traverse((o) => {
      const dir = o.userData.explode as THREE.Vector3 | undefined
      if (dir) explodablesRef.current.push({ obj: o, base: o.position.clone(), dir })
      const m = o as THREE.Mesh
      if (m.isMesh && (o.userData.part === 'gulv' || o.userData.part === 'kledning')) {
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        mats.forEach((mm) => skinRef.current.push(mm as THREE.MeshStandardMaterial))
      }
    })
    for (const { obj, base, dir } of explodablesRef.current) {
      obj.position.copy(base).addScaledVector(dir, explodeAnimRef.current)
    }
    // Halvgjennomsiktig gulvdekke/kledning i splittvisning.
    const skinOp = 1 - 0.62 * Math.min(1, explodeAnimRef.current)
    for (const mm of skinRef.current) {
      mm.transparent = explodeAnimRef.current > 0.001
      mm.opacity = skinOp
      mm.depthWrite = skinOp > 0.98
    }

    // Byggetrinn per del + rapport om hvilke lag/trinn modellen har.
    const trinn = trinnIModell(built)
    const parts = new Set<string>()
    built.traverse((o) => { if (typeof o.userData.part === 'string') parts.add(o.userData.part) })
    onModellInfoRef.current?.({ trinn, parts: [...parts] })
    // Gjenopprett vis/skjul-deler og byggetrinn etter ombygging.
    oppdaterSynlighetRef.current()

    // Håndtak – doble akse-piler (peker begge veier langs aksen).
    disposeGroup(handleGroup)
    handleGroup.visible = showHandlesRef.current
    const b = templateRef.current.bounds(configRef.current)
    const midY = Math.min(b.y * 0.6, b.y - 0.1)
    const gap = HANDLE_R * 1.7

    // Dobbeltpil med tykkelse (ekstrudert). Fargen følger aksen som på
    // orienteringskuben: X rød, Y grønn, Z blå.
    const axisColor = (dir: THREE.Vector3) =>
      Math.abs(dir.y) > 0.5 ? 0x3aa655 : Math.abs(dir.z) > 0.5 ? 0x3b6fd8 : 0xd83b3b
    const ARROW_THICK = HANDLE_R * 0.3
    const AL = HANDLE_R * 1.35 // halv lengde (litt mindre)
    const hl = HANDLE_R * 0.72 // spiss-lengde
    const hh = HANDLE_R * 0.5 // spiss halv-høyde
    const st = HANDLE_R * 0.14 // skaft halv-tykkelse
    const arrowShape = new THREE.Shape()
    arrowShape.moveTo(-AL, 0) // venstre spiss
    arrowShape.lineTo(-AL + hl, -hh)
    arrowShape.lineTo(-AL + hl, -st)
    arrowShape.lineTo(AL - hl, -st)
    arrowShape.lineTo(AL - hl, -hh)
    arrowShape.lineTo(AL, 0) // høyre spiss
    arrowShape.lineTo(AL - hl, hh)
    arrowShape.lineTo(AL - hl, st)
    arrowShape.lineTo(-AL + hl, st)
    arrowShape.lineTo(-AL + hl, hh)
    arrowShape.closePath()
    const makeArrow = (dir: THREE.Vector3) => {
      const geo = new THREE.ExtrudeGeometry(arrowShape, { depth: ARROW_THICK, bevelEnabled: false })
      geo.translate(0, 0, -ARROW_THICK / 2) // senter tykkelsen
      if (Math.abs(dir.y) > 0.5) {
        geo.rotateZ(Math.PI / 2) // loddrett pil langs Y (i front-planet)
      } else if (Math.abs(dir.z) > 0.5) {
        geo.rotateX(-Math.PI / 2)
        geo.rotateY(-Math.PI / 2) // ligger flatt, peker langs Z
      } else {
        geo.rotateX(-Math.PI / 2) // ligger flatt, peker langs X
      }
      const mat = new THREE.MeshStandardMaterial({ color: axisColor(dir), roughness: 0.45, metalness: 0.05 })
      return new THREE.Mesh(geo, mat)
    }

    handlesRef.current = []
    for (const dim of templateRef.current.dimensjoner) {
      if (dim.handle === false) continue
      if (dim.visibleWhen && !dim.visibleWhen(configRef.current)) continue

      let pos: THREE.Vector3
      let dir: THREE.Vector3
      if (dim.axis === 'x') {
        pos = new THREE.Vector3(b.x / 2 + gap, midY, 0)
        dir = new THREE.Vector3(1, 0, 0)
      } else if (dim.axis === 'z') {
        pos = new THREE.Vector3(0, midY, b.z / 2 + gap)
        dir = new THREE.Vector3(0, 0, 1)
      } else {
        pos = new THREE.Vector3(0, b.y + gap, 0)
        dir = new THREE.Vector3(0, 1, 0)
      }
      const arrow = makeArrow(dir)
      arrow.position.copy(pos)
      arrow.renderOrder = 10
      arrow.userData.baseScale = 1
      arrow.userData.handle = { dim, sign: 1 } as HandleData
      handleGroup.add(arrow)
      handlesRef.current.push({ obj: arrow, base: pos.clone(), dir })
    }
    // Frie håndtak: står der elementet faktisk er (fløyer o.l.), ikke ved
    // modellens ytterkant, og skriver inn i en liste i config.
    for (const h of templateRef.current.handtak?.(configRef.current) ?? []) {
      const dir = axisVec(h.akse)
      const pos = new THREE.Vector3(h.pos[0], h.pos[1], h.pos[2])
      const arrow = makeArrow(dir)
      arrow.position.copy(pos)
      arrow.renderOrder = 10
      arrow.userData.baseScale = 0.85
      arrow.scale.setScalar(0.85)
      arrow.userData.handle = { fritt: h, sign: 1 } as HandleData
      handleGroup.add(arrow)
      handlesRef.current.push({ obj: arrow, base: pos.clone(), dir })
    }
    // Skyv håndtakene utover i takt med splittvisningen.
    for (const { obj, base, dir } of handlesRef.current) {
      obj.position.copy(base).addScaledVector(dir, explodeAnimRef.current * 0.35)
    }

    // Ny geometri → ramm inn igjen (samme synsretning, myk overgang). Et
    // ventende produktbytte ('iso') beholdes. Selve innrammingen skjer i
    // render-loopen, som venter til et pågående håndtak-drag er sluppet.
    void controls
    if (rammeRef.current?.modus !== 'iso') rammeRef.current = { modus: 'behold', animer: true, tid: performance.now() + 260 }
  }, [geomKey])

  const tilvalg: Hotspot[] = visTilvalg ? (template.hotspots?.(config) ?? []) : []
  const tilvalgNokkel = tilvalg.map((t) => `${t.id}:${t.aktiv}`).join(',')
  // Nye prikker trenger én rendring for å få posisjon.
  useEffect(() => { vekk() }, [tilvalgNokkel, visTilvalg])
  const aapne = (id: string | null) => { window.clearTimeout(lukkTimer.current); setAapenTilvalg(id) }
  const lukkSnart = () => { window.clearTimeout(lukkTimer.current); lukkTimer.current = window.setTimeout(() => setAapenTilvalg(null), 220) }

  return (
    <Viewport ref={mountRef}>
      {tilvalg.length > 0 && (
        <TilvalgLag>
          {tilvalg.map((t) => (
            <TilvalgPrikk
              key={t.id}
              ref={(el) => { if (el) prikkRef.current.set(t.id, el); else prikkRef.current.delete(t.id) }}
              style={{ visibility: 'hidden' }}
              $aapen={aapenTilvalg === t.id}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') aapne(t.id) }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') lukkSnart() }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <PrikkKnapp
                type="button"
                $aktiv={t.aktiv}
                aria-label={`${t.tittel}: ${t.aktiv ? 'lagt til' : 'ikke lagt til'}`}
                aria-expanded={aapenTilvalg === t.id}
                onClick={() => aapne(aapenTilvalg === t.id ? null : t.id)}
              >
                <span />
              </PrikkKnapp>
              {aapenTilvalg === t.id && (
                <TilvalgKort role="dialog" aria-label={t.tittel}>
                  <small>{t.aktiv ? 'Lagt til' : 'Tilvalg'}</small>
                  <strong>{t.tittel}</strong>
                  <p>{t.tekst}</p>
                  <TilvalgHandling
                    type="button"
                    $aktiv={t.aktiv}
                    onClick={() => { onConfigChange(t.aktiv ? t.av : t.paa) }}
                  >
                    {t.aktiv ? 'Fjern' : 'Legg til'}
                  </TilvalgHandling>
                </TilvalgKort>
              )}
            </TilvalgPrikk>
          ))}
        </TilvalgLag>
      )}
    </Viewport>
  )
}

const TilvalgLag = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
`

const TilvalgPrikk = styled.div<{ $aapen: boolean }>`
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  pointer-events: auto;
  z-index: ${({ $aapen }) => ($aapen ? 3 : 2)};
`

const PrikkKnapp = styled.button<{ $aktiv: boolean }>`
  position: absolute;
  left: -12px;
  top: -12px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  opacity: 0.55;
  background: ${({ $aktiv }) => ($aktiv ? 'rgba(38, 44, 54, 0.72)' : 'rgba(38, 44, 54, 0.38)')};
  box-shadow: 0 2px 10px rgba(20, 24, 32, 0.28);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
  transition: transform 0.15s ease, background 0.15s ease, opacity 0.15s ease;

  span {
    width: ${({ $aktiv }) => ($aktiv ? '8px' : '7px')};
    height: ${({ $aktiv }) => ($aktiv ? '8px' : '7px')};
    border-radius: 50%;
    background: ${({ $aktiv }) => ($aktiv ? '#f7f8fa' : 'transparent')};
    border: 1.5px solid #f7f8fa;
  }

  &:hover,
  &:focus-visible,
  &[aria-expanded='true'] {
    opacity: 1;
    transform: scale(1.15);
    background: rgba(38, 44, 54, 0.82);
  }
  &:focus-visible {
    outline: 2px solid var(--d-accent, #c2622d);
    outline-offset: 2px;
  }
`

const TilvalgKort = styled.div`
  position: absolute;
  left: 20px;
  top: -20px;
  [data-side='v'] > & { left: auto; right: 20px; }
  [data-hoyde='opp'] > & { top: auto; bottom: -20px; }
  width: 230px;
  padding: 0.8rem 0.9rem 0.85rem;
  border-radius: 12px;
  background: rgba(250, 251, 252, 0.97);
  color: var(--d-ink, #1d2430);
  box-shadow: 0 10px 30px rgba(20, 24, 32, 0.22);
  border: 1px solid var(--d-line, #e3e6eb);
  display: grid;
  gap: 0.25rem;

  small {
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--d-accent, #c2622d);
  }
  strong { font-size: 0.98rem; }
  p {
    margin: 0;
    font-size: 0.82rem;
    line-height: 1.4;
    color: var(--d-muted, #5b6472);
  }
`

const TilvalgHandling = styled.button<{ $aktiv: boolean }>`
  justify-self: start;
  margin-top: 0.4rem;
  min-height: 36px;
  padding: 0 1rem;
  border-radius: 999px;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
  border: 1px solid ${({ $aktiv }) => ($aktiv ? 'var(--d-line, #d7dbe1)' : 'transparent')};
  background: ${({ $aktiv }) => ($aktiv ? 'transparent' : 'var(--d-accent, #c2622d)')};
  color: ${({ $aktiv }) => ($aktiv ? 'var(--d-ink, #1d2430)' : '#fff')};
`
