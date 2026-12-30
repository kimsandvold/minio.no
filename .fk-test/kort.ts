import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { fuglekasse } from '../src/designer/templates/fuglekasse'
import { makeWoodTexture } from '../src/designer/woodTexture'
import { retteTreUv } from '../src/designer/treUv'
const params = new URLSearchParams(location.search)
const id = params.get('m') ?? 'foringshus'
const yaw = Number(params.get('yaw') ?? 38)
const pitch = Number(params.get('pitch') ?? 0.62)
const zoom = Number(params.get('z') ?? 1.75)
const pr = fuglekasse.presets!.find((p) => p.id === id)!
const cfg = { ...fuglekasse.defaultConfig, ...pr.config }
const cv = document.getElementById('c') as HTMLCanvasElement
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true })
const BG = 0xf3f2ef
r.setClearColor(BG); r.setPixelRatio(2); r.setSize(1000, 718, false)
r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
const s = new THREE.Scene(); s.fog = new THREE.Fog(BG, 0.9, 2.6)
const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.55
s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
const sol = new THREE.DirectionalLight(0xfff1e0, 1.9); sol.position.set(Number(params.get("lx") ?? -2.4), 5, Number(params.get("lz") ?? 0.6)); sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096)
sol.shadow.camera.left = sol.shadow.camera.bottom = -0.6; sol.shadow.camera.right = sol.shadow.camera.top = 0.6; sol.shadow.normalBias = 0.002; sol.shadow.radius = 4; s.add(sol)
const fill = new THREE.DirectionalLight(0xe4ecff, 0.35); fill.position.set(-3, 2, -2); s.add(fill)
const gulv = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: BG })); gulv.rotation.x = -Math.PI / 2; gulv.position.y = -0.0005; s.add(gulv)
const grid = new THREE.GridHelper(8, 40, 0xcfcfcc, 0xd5d5d2); grid.position.y = 0.0002; s.add(grid)
const skygge = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.22 })); skygge.rotation.x = -Math.PI / 2; skygge.position.y = 0.0004; skygge.receiveShadow = true; s.add(skygge)
const m = fuglekasse.buildMesh(cfg, { woodTexture: makeWoodTexture() })
m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { retteTreUv(o as THREE.Mesh); o.castShadow = true } })
s.add(m)
const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(new THREE.Vector3()); const R = bb.getSize(new THREE.Vector3()).length()
const cam = new THREE.PerspectiveCamera(30, 1000 / 718, 0.01, 20)
const a = (yaw * Math.PI) / 180
cam.position.set(c.x + Math.sin(a) * R * zoom, c.y + R * pitch, c.z + Math.cos(a) * R * zoom); cam.lookAt(c.x, c.y - R * 0.04, c.z)
r.render(s, cam)
;(window as any).ferdig = true
