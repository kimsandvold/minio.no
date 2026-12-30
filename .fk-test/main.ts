import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { fuglekasse } from '../src/designer/templates/fuglekasse'
import { makeWoodTexture } from '../src/designer/woodTexture'
import { retteTreUv } from '../src/designer/treUv'
const tex = makeWoodTexture()
const params = new URLSearchParams(location.search)
const yaw = Number(params.get('yaw') ?? 35)
const ekstra = params.get('cfg') ? JSON.parse(params.get('cfg')!) : {}
const g = document.getElementById('g')!
;(window as any).kapp = {}
const bare = params.get('bare')
for (const pr of fuglekasse.presets!.filter((p) => !bare || p.id === bare)) {
  const cfg = { ...fuglekasse.defaultConfig, ...pr.config, ...ekstra }
  const wrap = document.createElement('div'); const cv = document.createElement('canvas'); const p = document.createElement('p')
  p.textContent = `${pr.navn} – ${fuglekasse.beregn(cfg).sammendrag} – ${fuglekasse.beregn(cfg).estimatKr} kr`
  wrap.append(cv, p); g.append(wrap)
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0xf4f3f0)
  r.setPixelRatio(2); r.setSize(cv.clientWidth, cv.clientHeight, false)
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
  const s = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.55
  s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
  const sol = new THREE.DirectionalLight(0xfff1e0, 1.9); sol.position.set(3, 5, 2); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.camera.left = sol.shadow.camera.bottom = -1; sol.shadow.camera.right = sol.shadow.camera.top = 1; sol.shadow.normalBias = 0.002; s.add(sol)
  const fill = new THREE.DirectionalLight(0xe4ecff, 0.3); fill.position.set(-3, 2, -2); s.add(fill)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground)
  const m = fuglekasse.buildMesh(cfg, { woodTexture: tex }); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) retteTreUv(o as THREE.Mesh) }); s.add(m)
  const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(new THREE.Vector3()); const R = bb.getSize(new THREE.Vector3()).length()
  const cam = new THREE.PerspectiveCamera(30, cv.clientWidth / cv.clientHeight, 0.01, 10)
  const a = (yaw * Math.PI) / 180
  cam.position.set(c.x + Math.sin(a) * R * 1.9, c.y + R * 0.7, c.z + Math.cos(a) * R * 1.9); cam.lookAt(c)
  r.render(s, cam)
  ;(window as any).kapp[pr.id] = fuglekasse.kappliste!(cfg)
}
