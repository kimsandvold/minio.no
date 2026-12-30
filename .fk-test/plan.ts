import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeWoodTexture } from '../src/designer/woodTexture'
import { retteTreUv } from '../src/designer/treUv'
import { fuglekasse } from '../src/designer/templates/fuglekasse'
function render(cfg: any): string {
  const cv = document.createElement('canvas'); cv.width = 1530; cv.height = 1000
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, alpha: true }); r.setClearColor(0x000000, 0)
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
  const s = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.55
  s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
  const sol = new THREE.DirectionalLight(0xfff1e0, 1.9); sol.position.set(3, 5, 2); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.camera.left = sol.shadow.camera.bottom = -1; sol.shadow.camera.right = sol.shadow.camera.top = 1; s.add(sol)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.18 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground)
  const m = fuglekasse.buildMesh(cfg, { woodTexture: makeWoodTexture() }); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { retteTreUv(o as THREE.Mesh); o.castShadow = true } }); s.add(m)
  const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(new THREE.Vector3()); const R = bb.getSize(new THREE.Vector3()).length()
  const cam = new THREE.PerspectiveCamera(26, 1.53, 0.01, 10); const a = 0.6
  cam.position.set(c.x + Math.sin(a) * R * 2.3, c.y + R * 0.55, c.z + Math.cos(a) * R * 2.3); cam.lookAt(c)
  r.render(s, cam)
  return cv.toDataURL('image/png')
}
import { planForhandsvisning } from '../src/designer/pdf'
import { lesModell, kontrollerModell } from '../src/designer/plan-modell'
import type { ProductTemplate } from '../src/designer/types'
const params = new URLSearchParams(location.search)
const id = params.get('plan') ?? 'klassisk'
const ekstra = params.get('cfg') ? JSON.parse(params.get('cfg')!) : {}
;(async () => {
  const ut: Record<string, unknown> = {}
  for (const pr of fuglekasse.presets!) {
    const c = { ...fuglekasse.defaultConfig, ...pr.config }
    ut[pr.id] = kontrollerModell(lesModell(fuglekasse.buildMesh(c)), fuglekasse.kappliste!(c))
  }
  ;(window as any).avvik = ut
  const pr = fuglekasse.presets!.find((p) => p.id === id)!
  const c = { ...fuglekasse.defaultConfig, ...pr.config, ...ekstra }
  const sider = await planForhandsvisning({ template: fuglekasse as unknown as ProductTemplate, config: c, bom: fuglekasse.beregn(c), images: params.get('bilde') === '0' ? undefined : { assembled: render(c) } }, false)
  ;(window as any).sider = sider.map((s) => s.navn)
  document.getElementById('g')!.innerHTML = sider.map((s) => `<div style="background:#fff;margin:6px;box-shadow:0 1px 4px #0002">${s.svg}</div>`).join('')
})().catch((e) => { (window as any).feil = String(e?.stack ?? e) })
