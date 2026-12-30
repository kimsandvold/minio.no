import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeWoodTexture } from '../src/designer/woodTexture'
import { retteTreUv } from '../src/designer/treUv'
import { arbeidsbenk } from '../src/designer/templates/arbeidsbenk'
function render(cfg: any): string {
  const cv = document.createElement('canvas'); cv.width = 1530; cv.height = 1000
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, alpha: true }); r.setClearColor(0x000000, 0)
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
  const s = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.55
  s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
  const sol = new THREE.DirectionalLight(0xfff1e0, 1.9); sol.position.set(3, 5, 2); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.camera.left = sol.shadow.camera.bottom = -3; sol.shadow.camera.right = sol.shadow.camera.top = 3; s.add(sol)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.18 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground)
  const m = arbeidsbenk.buildMesh(cfg, { woodTexture: makeWoodTexture() }); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { retteTreUv(o as THREE.Mesh); o.castShadow = true } }); s.add(m)
  const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(new THREE.Vector3()); const R = bb.getSize(new THREE.Vector3()).length()
  const cam = new THREE.PerspectiveCamera(26, 1.53, 0.01, 30); const a = -0.55
  cam.position.set(c.x + Math.sin(a) * R * 2.3, c.y + R * 0.55, c.z + Math.cos(a) * R * 2.3); cam.lookAt(c)
  r.render(s, cam)
  return cv.toDataURL('image/png')
}
import { planForhandsvisning, planPdfBlob } from '../src/designer/pdf'
import { lesModell, kontrollerModell } from '../src/designer/plan-modell'
import type { ProductTemplate } from '../src/designer/types'
const params = new URLSearchParams(location.search)
const id = params.get('plan') ?? "snekker"
const ekstra = params.get('cfg') ? JSON.parse(params.get('cfg')!) : {}
;(async () => {
  const ut: Record<string, unknown> = {}
  for (const pr of arbeidsbenk.presets!) {
    const c = { ...arbeidsbenk.defaultConfig, ...pr.config }
    ut[pr.id] = kontrollerModell(lesModell(arbeidsbenk.buildMesh(c)), arbeidsbenk.kappliste!(c))
  }
  ;(window as any).avvik = ut
  const pr = arbeidsbenk.presets!.find((p) => p.id === id)!
  const c = { ...arbeidsbenk.defaultConfig, ...pr.config, ...ekstra }
  const sider = await planForhandsvisning({ template: arbeidsbenk as unknown as ProductTemplate, config: c, bom: arbeidsbenk.beregn(c), images: params.get('bilde') === '0' ? undefined : { assembled: render(c) } }, false)
  ;(window as any).svgs = sider.map((s) => s.svg)
  ;(window as any).sider = sider.map((s) => s.navn)
  if (params.get('dl') === '1') {
    const { blob, filnavn } = await planPdfBlob({ template: arbeidsbenk as unknown as ProductTemplate, config: c, bom: arbeidsbenk.beregn(c), images: { assembled: render(c) } })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filnavn; document.body.appendChild(a); a.click()
    ;(window as any).lastetNed = filnavn
  }
  document.getElementById('g')!.innerHTML = sider.map((s) => `<div style="background:#fff;margin:6px;box-shadow:0 1px 4px #0002">${s.svg}</div>`).join('')
})().catch((e) => { (window as any).feil = String(e?.stack ?? e) })
;(window as any).vis = (i: number) => {
  const w = window as any
  w.alle = w.svgs
  const g = document.getElementById('g')!
  g.style.display = 'flex'; g.style.gap = '8px'; g.style.padding = '4px'
  g.innerHTML = [i, i + 1].filter((k) => k < w.alle.length).map((k: number) => `<div style="height:740px;aspect-ratio:${w.alle[k].includes('viewBox="0 0 297') ? '297/210' : '210/297'};background:#fff;box-shadow:0 1px 4px #0003">${w.alle[k]}</div>`).join('')
  g.querySelectorAll('svg').forEach((s) => { s.style.width = '100%'; s.style.height = '100%' })
}
