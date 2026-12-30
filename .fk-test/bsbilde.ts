import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeWoodTexture } from '../src/designer/woodTexture'
import { retteTreUv } from '../src/designer/treUv'
import { badstue as arbeidsbenk } from '../src/designer/templates/badstue'

/** Produktbilde i samme stil som designverktøyet: lys grå studio med rutenett. */
export function bilde(id: string, W = 2000, H = 1400, yaw = -0.62, hoyde = 0.42, avst = 1.55): string {
  const pr = arbeidsbenk.presets!.find((p) => p.id === id)!
  const c = { ...arbeidsbenk.defaultConfig, ...pr.config }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true })
  r.setClearColor(0xf1f2f4, 1)
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
  const s = new THREE.Scene()
  const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.6
  s.add(new THREE.HemisphereLight(0xffffff, 0xd4d8df, 0.35))
  const sol = new THREE.DirectionalLight(0xfff1e0, 1.8); sol.position.set(-1.5, 5, 2.5); sol.castShadow = true
  sol.shadow.mapSize.set(4096, 4096); sol.shadow.radius = 6
  Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); s.add(sol)
  const gulv = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 1 }))
  gulv.rotation.x = -Math.PI / 2; gulv.receiveShadow = true; s.add(gulv)
  const grid = new THREE.GridHelper(40, 40, 0xdfe2e6, 0xe3e6ea); grid.position.y = 0.001; s.add(grid)
  const m = arbeidsbenk.buildMesh(c, { woodTexture: makeWoodTexture() })
  m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { retteTreUv(o as THREE.Mesh); o.castShadow = true; o.receiveShadow = true } })
  s.add(m)
  const bb = new THREE.Box3().setFromObject(m); const ct = bb.getCenter(new THREE.Vector3()); const R = bb.getSize(new THREE.Vector3()).length()
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 60)
  cam.position.set(ct.x + Math.sin(yaw) * R * avst, ct.y + R * hoyde, ct.z + Math.cos(yaw) * R * avst); cam.lookAt(ct.x, ct.y * 0.85, ct.z)
  // Sentrer og fyll ~82 % av bildet ut fra modellens hjørner på skjermen.
  cam.updateMatrixWorld()
  const fit = () => {
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const v = new THREE.Vector3(x, y, z).project(cam)
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
    }
    return { x0, x1, y0, y1 }
  }
  const f = fit()
  const skala = Math.max((f.x1 - f.x0) / 2 / 0.84, (f.y1 - f.y0) / 2 / 0.78)
  const vw = W * skala
  const vh = H * skala
  const cx = ((f.x0 + f.x1) / 2 + 1) / 2 * W
  const cy = (1 - (f.y0 + f.y1) / 2) / 2 * H
  cam.setViewOffset(W, H, cx - vw / 2, cy - vh / 2, vw, vh)
  cam.updateProjectionMatrix()
  r.render(s, cam)
  // Skaler ned til 1000 px bredde for skarpere kanter.
  const ut = document.createElement('canvas'); ut.width = W / 2; ut.height = H / 2
  const g = ut.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, ut.width, ut.height)
  return ut.toDataURL('image/webp', 0.86)
}

export function lastNed(url: string, navn: string) {
  const a = document.createElement('a'); a.href = url; a.download = navn; document.body.appendChild(a); a.click(); a.remove()
}
;(window as any).bilde = bilde
;(window as any).lastNed = lastNed
;(window as any).send = async (url: string, navn: string) => (await fetch('http://127.0.0.1:4199/' + navn, { method: 'POST', body: url })).text()
