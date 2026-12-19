import { useRef, useEffect, useState } from 'react'
import styled from 'styled-components'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useScrollLock } from '../../../hooks/useScrollLock'
import {
  SidebarPanel, SidebarHeader, SidebarTitle, SidebarClose, SidebarBody,
  SbSection, SbLabel, SbSliderGroup, SbSliderRow, SbSliderName, SbSliderVal, SbSlider,
  SegRow, SegBtn,
} from '../../shared/FullscreenSidebar'
import { varmepumpehus } from '../../../designer/templates/varmepumpehus'
import { makeWoodTexture } from '../../../designer/woodTexture'
import { VPH_TAK, type VphOverflate, type VphTak } from '../../../utils/varmepumpehusPris'

export interface VisualizerConfig {
  width: number
  height: number
  depth: number
  angle: number
  mounting: 'wall' | 'freestanding'
  finish: VphOverflate
  roof: VphTak
  quality: 'standard' | 'forsterket'
}

interface ThreeVisualizerProps extends VisualizerConfig {
  onConfigChange?: (config: VisualizerConfig) => void
}

const Wrapper = styled.div<{ $fullscreen?: boolean }>`
  width: 100%;
  margin-bottom: 2rem;

  ${({ $fullscreen }) => $fullscreen && `
    position: fixed;
    inset: 0;
    z-index: 10000;
    background: #fff;
    margin: 0;
    display: flex;
    flex-direction: row;
    height: 100vh;
    overflow: hidden;
  `}
`

const Viewport = styled.div<{ $fullscreen?: boolean }>`
  ${({ $fullscreen }) => $fullscreen ? `
    flex: 1;
    height: 100vh;
    min-width: 0;
  ` : `
    width: 100%;
    aspect-ratio: 4 / 3;
  `}
  position: relative;
  border-radius: ${({ $fullscreen }) => $fullscreen ? '0' : '8px'};
  overflow: hidden;

  canvas {
    display: block;
  }
`

const Label = styled.div`
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.6rem;
  font-weight: 600;
  color: #888;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  white-space: nowrap;
  pointer-events: none;
  z-index: 1;
`

const FullscreenLogo = styled.img`
  position: absolute;
  top: 16px;
  left: 16px;
  height: 24px;
  pointer-events: none;
  z-index: 1;
  opacity: 0.5;
`

const RotateHint = styled.div`
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.55rem;
  font-weight: 500;
  color: #aaa;
  display: flex;
  align-items: center;
  gap: 4px;
  pointer-events: none;
  z-index: 1;
`

const HandIcon = styled.span`
  font-size: 0.7rem;
`

const ZoomControls = styled.div`
  position: absolute;
  bottom: 12px;
  right: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  z-index: 2;
`

const ZoomButton = styled.button`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: none;
  background: rgba(255, 255, 255, 0.9);
  color: #333;
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
  transition: background 0.15s ease;

  &:hover {
    background: #fff;
  }
`

const FullscreenBtn = styled(ZoomButton)`
  @media (max-width: 768px) {
    display: none;
  }
`

/*
 * Modellen er den samme som i designverktøyet (src/designer/templates/
 * varmepumpehus.ts): laminerte hjørnebein, skrå spjeld og pulttak – så
 * kunden ser huset slik det faktisk lages, ikke en forenklet skisse.
 */
const FARGE: Record<VphOverflate, string> = {
  ubehandlet: 'ubehandlet',
  grunnet: 'hvit', // grunning er lys
  malt: 'morkegra', // eksempelfarge – kunden velger selv i forespørselen
}

let treTekstur: THREE.CanvasTexture | null = null

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const material = mesh.material
    if (Array.isArray(material)) material.forEach((m) => m.dispose())
    else if (material) material.dispose()
  })
  group.clear()
}

function buildHouseModel(houseGroup: THREE.Group, props: VisualizerConfig) {
  disposeGroup(houseGroup)
  if (!treTekstur) treTekstur = makeWoodTexture()
  const cfg = {
    ...varmepumpehus.defaultConfig,
    bredde: props.width,
    hoyde: props.height,
    dybde: props.depth,
    takvinkel: props.angle,
    montering: props.mounting === 'freestanding' ? 'frittstaende' : 'vegg',
    kvalitet: props.quality,
    taktype: props.roof,
    farge: FARGE[props.finish],
  }
  houseGroup.add(varmepumpehus.buildMesh(cfg, { woodTexture: treTekstur }))
}

function centerCamera(houseGroup: THREE.Group, controls: OrbitControls) {
  const box = new THREE.Box3().setFromObject(houseGroup)
  const center = new THREE.Vector3()
  box.getCenter(center)
  controls.target.copy(center)
  // Zoomgrensene følger husets størrelse, så et 2 m hus ikke havner utenfor
  // bildet og et lite ikke blir en prikk.
  const radius = box.getSize(new THREE.Vector3()).length() / 2
  controls.minDistance = Math.max(0.8, radius * 1.6)
  controls.maxDistance = Math.max(3, radius * 6)
  const cam = controls.object
  const offset = cam.position.clone().sub(center)
  const dist = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length()))
  cam.position.copy(center).add(offset.setLength(dist))
}

export default function ThreeVisualizer(props: ThreeVisualizerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<{
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    renderer: THREE.WebGLRenderer
    controls: OrbitControls
    houseGroup: THREE.Group
    /** Be om ett nytt bilde (modellen er endret). */
    tegn: () => void
  } | null>(null)

  // Initialize Three.js scene
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth
    const height = container.clientHeight

    // Scene
    const scene = new THREE.Scene()
    scene.background = null

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)
    camera.position.set(1.0, 0.9, 1.3)

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    // Merket for taProduktSkisse(): bildet følger bestillingen til admin.
    renderer.domElement.dataset.produktSkisse = '1'
    renderer.setSize(width, height)
    // Lettere på mobil/nettbrett: lavere pikseltetthet gir jevnere scrolling.
    const lettEnhet = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, lettEnhet ? 1.5 : 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    // Lys og modell står stille i forhold til hverandre – skyggene regnes bare
    // ut på nytt når modellen bygges om, ikke for hvert bilde.
    renderer.shadowMap.autoUpdate = false
    container.insertBefore(renderer.domElement, container.firstChild)

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.minDistance = 1.5
    controls.maxDistance = 5
    controls.maxPolarAngle = Math.PI / 2
    controls.enablePan = false
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.8
    // Siden skal scrolle som normalt over modellen: hjulet zoomer ikke (bruk
    // +/−), og på berøringsskjerm går loddrette sveip til siden mens vannrette
    // dreier modellen. I fullskjerm slås begge på igjen (se effekten under).
    controls.enableZoom = false
    renderer.domElement.style.touchAction = 'pan-y'
    const stopAutoRotate = () => { controls.autoRotate = false }
    controls.addEventListener('start', stopAutoRotate)

    // Lys og fargebehandling som i designverktøyet (DesignerViewport), så
    // huset ser likt ut begge steder: nøytralt «fotostudio»-rom + varm sol.
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.0
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.55
    pmrem.dispose()
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))

    const directionalLight = new THREE.DirectionalLight(0xfff1e0, 1.9)
    directionalLight.position.set(3, 5, 2)
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize.set(2048, 2048)
    directionalLight.shadow.radius = 3
    directionalLight.shadow.bias = -0.0004
    directionalLight.shadow.normalBias = 0.012
    scene.add(directionalLight)

    const fillLight = new THREE.DirectionalLight(0xe4ecff, 0.3)
    fillLight.position.set(-3, 2, -2)
    scene.add(fillLight)

    // Shadow-only ground plane
    const groundGeometry = new THREE.PlaneGeometry(10, 10)
    const groundMat = new THREE.ShadowMaterial({ opacity: 0.15 })
    const ground = new THREE.Mesh(groundGeometry, groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.01
    ground.receiveShadow = true
    scene.add(ground)

    // House group
    const houseGroup = new THREE.Group()
    scene.add(houseGroup)

    // Build initial model
    buildHouseModel(houseGroup, props)
    centerCamera(houseGroup, controls)
    renderer.shadowMap.needsUpdate = true

    // Tegn bare når noe har endret seg (dreiing, demping, autorotasjon, ny
    // modell, ny størrelse) og bare mens modellen er synlig – ellers står
    // GPU-en stille og scrollingen blir jevn.
    let animationId = 0
    let trengerBilde = true
    let synlig = false
    const tegn = () => { trengerBilde = true }
    function animate() {
      animationId = requestAnimationFrame(animate)
      const endret = controls.update()
      if (!endret && !trengerBilde) return
      trengerBilde = false
      renderer.render(scene, camera)
    }
    const startLoop = () => { if (!animationId) animate() }
    const stoppLoop = () => { cancelAnimationFrame(animationId); animationId = 0 }
    const synlighet = new IntersectionObserver(([e]) => {
      synlig = e.isIntersecting
      if (synlig) { tegn(); startLoop() } else stoppLoop()
    })
    synlighet.observe(container)

    // Handle resize
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth
      const h = container.clientHeight
      if (w === 0 || h === 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      tegn()
    })
    resizeObserver.observe(container)

    // Store refs
    sceneRef.current = {
      scene,
      camera,
      renderer,
      controls,
      houseGroup,
      tegn,
    }

    // Cleanup
    return () => {
      resizeObserver.disconnect()
      synlighet.disconnect()
      stoppLoop()
      controls.dispose()

      // Dispose all objects in the scene
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          if (object.geometry) object.geometry.dispose()
          if (object.material) {
            const material = object.material
            if (Array.isArray(material)) {
              material.forEach((m) => m.dispose())
            } else {
              material.dispose()
            }
          }
        }
      })

      scene.environment?.dispose()
      renderer.dispose()

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement)
      }

      sceneRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Update house model when props change
  useEffect(() => {
    if (!sceneRef.current) return
    buildHouseModel(sceneRef.current.houseGroup, props)
    centerCamera(sceneRef.current.houseGroup, sceneRef.current.controls)
    sceneRef.current.renderer.shadowMap.needsUpdate = true
    sceneRef.current.tegn()
  }, [props.width, props.height, props.depth, props.angle, props.mounting, props.finish, props.roof, props.quality])

  const [isFullscreen, setIsFullscreen] = useState(false)
  useScrollLock(isFullscreen)

  // Fullskjerm: siden scroller ikke, så da får modellen hjul-zoom og hele
  // berøringen. Ellers går hjul og loddrette sveip til siden.
  useEffect(() => {
    const s = sceneRef.current
    if (!s) return
    s.controls.enableZoom = isFullscreen
    s.renderer.domElement.style.touchAction = isFullscreen ? 'none' : 'pan-y'
    s.tegn()
  }, [isFullscreen])

  useEffect(() => {
    if (!isFullscreen) return
    document.documentElement.setAttribute('data-fullscreen-preview', '')
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false)
    }
    window.addEventListener('keydown', handler)
    return () => {
      document.documentElement.removeAttribute('data-fullscreen-preview')
      window.removeEventListener('keydown', handler)
    }
  }, [isFullscreen])

  const handleZoom = (direction: 'in' | 'out') => {
    if (!sceneRef.current) return
    const { camera, controls } = sceneRef.current
    controls.autoRotate = false
    const offset = camera.position.clone().sub(controls.target)
    const factor = direction === 'in' ? 0.8 : 1.25
    const dist = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() * factor))
    offset.normalize().multiplyScalar(dist)
    camera.position.copy(controls.target).add(offset)
  }

  const config: VisualizerConfig = {
    width: props.width,
    height: props.height,
    depth: props.depth,
    angle: props.angle,
    mounting: props.mounting,
    finish: props.finish,
    roof: props.roof,
    quality: props.quality,
  }

  const update = (partial: Partial<VisualizerConfig>) => {
    props.onConfigChange?.({ ...config, ...partial })
  }

  return (
    <Wrapper $fullscreen={isFullscreen}>
      <Viewport ref={containerRef} $fullscreen={isFullscreen}>
        {!isFullscreen && <Label>3D-modell med dine mål</Label>}
        {isFullscreen && <FullscreenLogo src="/images/branding/logo_dark.svg" alt="Minio" />}
        <RotateHint>
          <HandIcon>&#9995;</HandIcon>
          Roter
        </RotateHint>
        <ZoomControls>
          <ZoomButton onClick={() => handleZoom('in')} aria-label="Zoom inn">+</ZoomButton>
          <ZoomButton onClick={() => handleZoom('out')} aria-label="Zoom ut">&minus;</ZoomButton>
          {!isFullscreen && <FullscreenBtn onClick={() => setIsFullscreen(true)} aria-label="Fullskjerm">&#x26F6;</FullscreenBtn>}
        </ZoomControls>
      </Viewport>

      {isFullscreen && (
        <SidebarPanel>
          <SidebarHeader>
            <SidebarTitle>Tilpass</SidebarTitle>
            <SidebarClose onClick={() => setIsFullscreen(false)} aria-label="Lukk">&times;</SidebarClose>
          </SidebarHeader>
          <SidebarBody>
            <SbSection>
              <SbLabel>Monteringstype</SbLabel>
              <SegRow>
                <SegBtn $active={props.mounting === 'wall'} onClick={() => update({ mounting: 'wall' })}>Vegghengt</SegBtn>
                <SegBtn $active={props.mounting === 'freestanding'} onClick={() => update({ mounting: 'freestanding' })}>Frittstående</SegBtn>
              </SegRow>
            </SbSection>

            <SbSection>
              <SbLabel>Mål</SbLabel>
              <SbSliderGroup>
                <SbSliderRow>
                  <SbSliderName>Bredde</SbSliderName>
                  <SbSliderVal>{props.width} cm</SbSliderVal>
                </SbSliderRow>
                <SbSlider type="range" aria-label="Bredde" min={70} max={200} step={1} value={props.width} onChange={(e) => update({ width: +e.target.value })} />
              </SbSliderGroup>
              <SbSliderGroup>
                <SbSliderRow>
                  <SbSliderName>Høyde</SbSliderName>
                  <SbSliderVal>{props.height} cm</SbSliderVal>
                </SbSliderRow>
                <SbSlider type="range" aria-label="Høyde" min={50} max={200} step={1} value={props.height} onChange={(e) => update({ height: +e.target.value })} />
              </SbSliderGroup>
              <SbSliderGroup>
                <SbSliderRow>
                  <SbSliderName>Dybde</SbSliderName>
                  <SbSliderVal>{props.depth} cm</SbSliderVal>
                </SbSliderRow>
                <SbSlider type="range" aria-label="Dybde" min={40} max={150} step={1} value={props.depth} onChange={(e) => update({ depth: +e.target.value })} />
              </SbSliderGroup>
            </SbSection>

            <SbSection>
              <SbLabel>Takvinkel</SbLabel>
              <SbSliderGroup>
                <SbSliderRow>
                  <SbSliderName>Vinkel</SbSliderName>
                  <SbSliderVal>{props.angle}°</SbSliderVal>
                </SbSliderRow>
                <SbSlider type="range" aria-label="Vinkel" min={0} max={45} step={1} value={props.angle} onChange={(e) => update({ angle: +e.target.value })} />
              </SbSliderGroup>
            </SbSection>

            <SbSection>
              <SbLabel>Overflatebehandling</SbLabel>
              <SegRow>
                <SegBtn $active={props.finish === 'ubehandlet'} onClick={() => update({ finish: 'ubehandlet' })}>Ubehandlet</SegBtn>
                <SegBtn $active={props.finish === 'grunnet'} onClick={() => update({ finish: 'grunnet' })}>Grunnet</SegBtn>
                <SegBtn $active={props.finish === 'malt'} onClick={() => update({ finish: 'malt' })}>Malt</SegBtn>
              </SegRow>
            </SbSection>

            <SbSection>
              <SbLabel>Taktype</SbLabel>
              <SegRow>
                {(Object.keys(VPH_TAK) as VphTak[]).map((t) => (
                  <SegBtn key={t} $active={props.roof === t} onClick={() => update({ roof: t })}>{VPH_TAK[t].navn}</SegBtn>
                ))}
              </SegRow>
            </SbSection>
          </SidebarBody>
        </SidebarPanel>
      )}
    </Wrapper>
  )
}
