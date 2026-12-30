import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { badstue as T } from '../src/designer/templates/badstue'
import { makeWoodTexture } from '../src/designer/woodTexture'
import { retteTreUv } from '../src/designer/treUv'
import { lesModell, kontrollerModell } from '../src/designer/plan-modell'
const tex = makeWoodTexture()
const params = new URLSearchParams(location.search)
const yaw = Number(params.get('yaw') ?? 35)
const pitch = Number(params.get('pitch') ?? 0.45)
const zoom = Number(params.get('z') ?? 1.45)
const ekstra = params.get('cfg') ? JSON.parse(params.get('cfg')!) : {}
const bare = params.get('bare')
const g = document.getElementById('g')!
if (params.get('k')) document.documentElement.style.setProperty('--k', params.get('k')!)
if (params.get('h')) document.documentElement.style.setProperty('--h', params.get('h')! + 'px')
const W = window as any
W.info = {}
for (const pr of T.presets!.filter((p) => !bare || p.id === bare)) {
  const cfg = { ...T.defaultConfig, ...pr.config, ...ekstra }
  const wrap = document.createElement('div'); const cv = document.createElement('canvas'); const p = document.createElement('p')
  const bom = T.beregn(cfg)
  p.textContent = `${pr.navn} – ${bom.sammendrag}`
  wrap.append(cv, p); g.append(wrap)
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0xf4f3f0)
  r.setPixelRatio(2); r.setSize(cv.clientWidth, cv.clientHeight, false)
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
  const s = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.55
  s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
  const sol = new THREE.DirectionalLight(0xfff1e0, 1.9); sol.position.set(3, 6, 4); sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096); sol.shadow.camera.left = sol.shadow.camera.bottom = -4; sol.shadow.camera.right = sol.shadow.camera.top = 4; sol.shadow.normalBias = 0.003; s.add(sol)
  const fill = new THREE.DirectionalLight(0xe4ecff, 0.35); fill.position.set(-3, 2, -2); s.add(fill)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground)
  const m = T.buildMesh(cfg, { woodTexture: tex }); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) retteTreUv(o as THREE.Mesh) }); const skjul = (params.get('skjul') ?? '').split(',').filter(Boolean); m.traverse((o) => { const pt = o.userData.part; if (pt && skjul.includes(pt)) o.visible = false; const n = o.userData.info?.navn ?? ''; if (skjul.includes('sidevegg') && o.userData.pos !== undefined) o.visible = false; void n }); if (params.get('kutt')) { const kx = Number(params.get('kutt')); m.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && ['kledning','konstruksjon','isolasjon','innvendig','dor','tak','vegg','beslag'].includes(me.userData.part)) { const b = new THREE.Box3().setFromObject(me); if (b.min.z > kx) me.visible = false } }) } s.add(m)
  const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(new THREE.Vector3()); const R = bb.getSize(new THREE.Vector3()).length()
  const cam = new THREE.PerspectiveCamera(30, cv.clientWidth / cv.clientHeight, 0.01, 20)
  const a = (yaw * Math.PI) / 180
  cam.position.set(c.x + Math.sin(a) * R * zoom, c.y + R * pitch, c.z + Math.cos(a) * R * zoom); cam.lookAt(c)
  r.render(s, cam)
  W.info[pr.id] = { bom: bom.linjer.map((l) => `${l.antall} ${l.enhet} ${l.navn} (${l.kommentar ?? ''})`), kapp: T.kappliste!(cfg).map((k) => `${k.antall}× ${k.navn} ${k.profil} ${k.lengdeCm}`), raad: T.raad!(cfg), avvik: kontrollerModell(lesModell(T.buildMesh(cfg)), T.kappliste!(cfg)) }
}
W.ferdig = true
W.T = T
