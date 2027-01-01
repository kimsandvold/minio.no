/**
 * Studiobildene av adapterne på forsiden, laget av den ekte geometrien.
 * Hvert bilde er snittet av mange rendringer med lyset litt flyttet, så skyggene
 * blir myke som under en stor lysboks. Enhet: mm, y opp.
 */
import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import wasmUrl from 'manifold-3d/manifold.wasm?url'
import { byggAdapter } from '../../src/deler/slangeadapterGeometri'
import { COLLAGE } from '../../src/deler/adapterCollage'

interface Plassering {
  id: string
  x?: number
  z?: number
  /** Dreining om loddrett akse, i grader. */
  vri?: number
  /** Ligger på siden i stedet for å stå på ende 1. */
  ligger?: boolean
}
interface Bilde {
  deler: Plassering[]
  bakgrunn: [string, string]
  /** Kameraets høydevinkel i grader, og luft rundt delene (1 = helt ut i kanten). */
  hoyde: number
  luft: number
  /** Flytter motivet opp, som andel av bildehøyden, så teksten får plass under. */
  opp: number
}

const LYS: [string, string] = ['#f7f4ef', '#d9d4cc']
const KJOLIG: [string, string] = ['#eef1f4', '#c6cdd4']
const MORK: [string, string] = ['#4a4f56', '#1d2024']
const VARM: [string, string] = ['#d98a63', '#a34d28']

const BILDER: Record<string, Bilde> = {
  'bend-90': { deler: [{ id: 'bend-90', vri: -28 }], bakgrunn: KJOLIG, hoyde: 20, luft: 1.28, opp: 0.03 },
  rett: { deler: [{ id: 'rett', vri: 38, ligger: true }], bakgrunn: LYS, hoyde: 26, luft: 1.3, opp: 0.07 },
  'bend-45': { deler: [{ id: 'bend-45', vri: -30 }], bakgrunn: MORK, hoyde: 18, luft: 1.42, opp: 0.07 },
  'bend-30': { deler: [{ id: 'bend-30', vri: -145 }], bakgrunn: VARM, hoyde: 20, luft: 1.42, opp: 0.07 },
  'rett-stor': { deler: [{ id: 'rett-stor', vri: 0 }], bakgrunn: KJOLIG, hoyde: 24, luft: 1.45, opp: 0.07 },
}

const RUNDER = 240

/** S = høyden i piksler, B = bredden (kvadratisk uten). */
async function lag(id: string, S: number, B = S) {
  const b = BILDER[id]
  const w = await (await import('manifold-3d')).default({ locateFile: () => wasmUrl })
  w.setup()

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(B, S)
  renderer.setClearColor(0, 0)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()

  // Studio med to lysbokser, så plasten får lange, rene høylys.
  const rom = new THREE.Scene()
  rom.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x6d7074, side: THREE.BackSide })))
  const boks = (x: number, y: number, z: number, bredde: number, h: number, styrke: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(bredde, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(styrke), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    rom.add(m)
  }
  boks(-22, 12, 12, 14, 34, 7)
  boks(26, 8, -4, 8, 34, 5)
  boks(0, 30, 2, 34, 20, 3)
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(rom, 0.01).texture
  scene.environmentIntensity = 0.62

  const alle = new THREE.Group()
  scene.add(alle)
  for (const p of b.deler) {
    const c = COLLAGE.find((x) => x.id === p.id)!.config
    const l = byggAdapter(w, c, { merk: true, segmenter: 256 }).kropp
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(l.punkter, 3))
    g.setIndex(new THREE.BufferAttribute(l.trekanter, 1))
    const m = new THREE.Mesh(toCreasedNormals(g, 0.5), new THREE.MeshStandardMaterial({
      color: c.farge === 'svart' ? 0x383c42 : 0xa9b0b9, roughness: 0.42, side: THREE.DoubleSide,
    }))
    m.castShadow = m.receiveShadow = true
    const del = new THREE.Group()
    del.add(m)
    m.rotation.x = -Math.PI / 2
    if (p.ligger) {
      // Hviler på den smale kanten og skulderen på den tykke delen, som på et ekte bord.
      const ligg = new THREE.Group()
      del.remove(m)
      ligg.add(m)
      const p = l.punkter
      let topp = 0, smal = 0, helning = 0
      for (let i = 0; i < p.length; i += 3) topp = Math.max(topp, p[i + 2])
      for (let i = 0; i < p.length; i += 3) if (p[i + 2] > topp - 0.01) smal = Math.max(smal, Math.hypot(p[i], p[i + 1]))
      for (let i = 0; i < p.length; i += 3) if (p[i + 2] < topp - 1) helning = Math.max(helning, Math.atan((Math.hypot(p[i], p[i + 1]) - smal) / (topp - p[i + 2])))
      ligg.rotation.z = Math.PI / 2 + helning
      del.add(ligg)
    }
    del.rotation.y = THREE.MathUtils.degToRad(p.vri ?? 0)
    del.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(del, true)
    del.position.set(p.x ?? 0, -bb.min.y, p.z ?? 0)
    alle.add(del)
  }
  const gulv = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }))
  gulv.receiveShadow = true
  scene.add(gulv)

  alle.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(alle, true)
  const midt = bb.getCenter(new THREE.Vector3())
  const R = bb.getSize(new THREE.Vector3()).length() / 2
  const cam = new THREE.PerspectiveCamera(20, 1, 10, 9000)
  const h = THREE.MathUtils.degToRad(b.hoyde)
  cam.position.copy(midt).add(new THREE.Vector3(0, Math.sin(h), Math.cos(h)).multiplyScalar(R * 9))
  cam.lookAt(midt)
  cam.updateMatrixWorld()
  // Zoomer til selve formen, ikke til kula rundt den.
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1
  alle.traverse((o) => {
    const p = (o as THREE.Mesh).geometry?.getAttribute('position')
    if (!p) return
    const v = new THREE.Vector3()
    for (let i = 0; i < p.count; i += 3) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(cam)
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
    }
  })
  const del = (Math.max(x1 - x0, y1 - y0) / 2) * b.luft
  const utsnitt = (dx: number, dy: number) =>
    cam.setViewOffset(S, S, ((x0 + x1) / 4 + 0.5 - (del * B) / S / 2) * S + dx * del, (0.5 - (y0 + y1) / 4 - del / 2 + b.opp * del) * S + dy * del, B * del, S * del)

  const sol = new THREE.DirectionalLight(0xffffff, 1.5)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  Object.assign(sol.shadow.camera, { left: -R * 3, right: R * 3, top: R * 3, bottom: -R * 3, near: 1, far: R * 14 })
  sol.shadow.normalBias = 0.5
  sol.shadow.bias = -0.0005
  sol.target.position.copy(midt)
  scene.add(sol, sol.target)

  const gl = renderer.getContext()
  const sum = new Float32Array(B * S * 4), px = new Uint8Array(B * S * 4)
  for (let i = 0; i < RUNDER; i++) {
    // Jevnt spredte punkter: annenhver på en stor lysboks og på himmelen over,
    // så det også blir mørkt helt inntil delen.
    const u = (i + 0.5) / RUNDER, v = (i * 0.61803398875) % 1
    const himmel = i % 2 === 0
    const r = Math.sqrt(himmel ? u * 0.92 : u) * (himmel ? 1 : 0.42), f = 2 * Math.PI * v
    const d = himmel
      ? new THREE.Vector3(r * Math.cos(f), Math.sqrt(1 - r * r), r * Math.sin(f))
      : new THREE.Vector3(-0.75 + r * Math.cos(f), 1, 0.35 + r * Math.sin(f)).normalize()
    sol.position.copy(midt).addScaledVector(d, R * 6)
    utsnitt(((i * 0.7548776662) % 1) - 0.5, ((i * 0.5698402910) % 1) - 0.5)
    renderer.render(scene, cam)
    gl.readPixels(0, 0, B, S, gl.RGBA, gl.UNSIGNED_BYTE, px)
    for (let k = 0; k < px.length; k++) sum[k] += px[k]
  }

  const ut = document.createElement('canvas')
  ut.width = B
  ut.height = S
  const g = ut.getContext('2d')!
  const gr = g.createRadialGradient(B * 0.42, S * 0.36, 0, B * 0.5, S * 0.5, B * 0.8)
  gr.addColorStop(0, b.bakgrunn[0])
  gr.addColorStop(1, b.bakgrunn[1])
  g.fillStyle = gr
  g.fillRect(0, 0, B, S)
  const bilde = g.getImageData(0, 0, B, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < B; x++) {
    const k = (y * B + x) * 4, n = ((S - 1 - y) * B + x) * 4
    const a = sum[n + 3] / RUNDER / 255
    // Litt støy mot striper i overgangene.
    const stoy = Math.random() - 0.5
    for (let j = 0; j < 3; j++) bilde.data[k + j] = sum[n + j] / RUNDER + bilde.data[k + j] * (1 - a) + stoy
  }
  g.putImageData(bilde, 0, 0)
  document.body.replaceChildren(ut)
}

declare global { interface Window { lag: typeof lag } }
window.lag = lag
