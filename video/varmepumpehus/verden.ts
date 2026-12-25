/**
 * 3D-verdenen i varmepumpehus-filmen: en husvegg med takkant, en varmepumpe på
 * brakett og det ekte varmepumpehuset fra designverktøyet
 * (templates/varmepumpehus.ts). Alt er en ren funksjon av tiden, så hvert bilde
 * kan rendres for seg. Enhet: meter. Veggen ligger i z = 0, bakken i y = 0.
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeWoodTexture } from '../../src/designer/woodTexture'
import { retteTreUv } from '../../src/designer/treUv'
import { varmepumpehus, type VarmepumpehusConfig } from '../../src/designer/templates/varmepumpehus'

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const prog = (t: number, s: number, d: number) => clamp((t - s) / d)
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 4)
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p
export const vindu = (t: number, a: number, b: number, f = 0.5) => easeInOut(prog(t, a - f / 2, f)) * (1 - easeInOut(prog(t, b - f / 2, f)))
/** Fast tilfeldig tall 0–1 for nummer i (samme hver gang). */
const rnd = (i: number, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Høyden husets underkant henger i, og takkanten på husveggen. */
export const BUNN = 0.55
export const RAFT = 2.42
const TAK_UT = 0.36

export type Mal = { b: number; h: number; d: number }
export type Pumpe = { b: number; h: number; d: number; vifter: 1 | 2 }
export type Tilstand = {
  /** Varmepumpehuset. */
  hus: Mal & { vinkel: number; tak: 'faspanel' | 'takpapp' | 'overunder'; sterk: boolean; farge: THREE.Color; /** 1 = malt/grunnet (dekker), 0 = rent tre */ dekk: number }
  /** 0–1: hvor mye av huset som er montert (delene flyr på plass). */
  montert: number
  pumpe: Pumpe
  vegg: THREE.Color
  /** 0 = klar vinterdag, 1 = lyst studio. */
  lys: number
  snoBakke: number
  sno: number
  regn: number
  lov: number
  luft: number
  drypp: number
  takSno: number
  istapper: number
  /** Is og snø som faller fra takkanten: [tid for treff, x, treffhøyde, type]. */
  fall: Array<{ t: number; x: number; y: number; z: number; type: 'is' | 'sno' }>
  /** Istapp nr. som er borte fordi den har falt. */
  viftefart: number
}

const TRE = new THREE.Color(0xdcbf8f)

export function lagVerden(W: number, H: number) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.style.cssText = `position:absolute;inset:0;width:${W}px;height:${H}px`
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x14171a)
  scene.fog = new THREE.Fog(0x14171a, 9, 20)
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f98, 0.4)
  scene.add(hemi)
  const sol = new THREE.DirectionalLight(0xffffff, 2)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5
  sol.shadow.bias = -0.0003
  sol.shadow.normalBias = 0.004
  Object.assign(sol.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.5, far: 16 })
  scene.add(sol, sol.target)
  sol.target.position.set(0, 1.0, 0)
  const fyll = new THREE.DirectionalLight(0xcfe0ff, 0.5)
  fyll.position.set(5, 2.5, 5)
  scene.add(fyll)
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.05, 60)
  const tre = makeWoodTexture()
  // Malt tre: samme årer, men gråtonet og svake, så fargen blir riktig.
  const malt = tre.clone()
  {
    const kilde = tre.image as HTMLCanvasElement
    const cv = document.createElement('canvas')
    cv.width = kilde.width
    cv.height = kilde.height
    const cx = cv.getContext('2d')!
    cx.filter = 'grayscale(1) contrast(0.6) brightness(1.3)'
    cx.drawImage(kilde, 0, 0)
    cx.filter = 'none'
    cx.fillStyle = 'rgba(255,255,255,0.35)'
    cx.fillRect(0, 0, cv.width, cv.height)
    malt.image = cv
    malt.needsUpdate = true
  }

  // --- Husveggen: stående over- og underliggere ---------------------------------
  const veggMat = new THREE.MeshStandardMaterial({ map: tre, roughness: 0.86 })
  const D = new THREE.Object3D()
  const settInst = (m: THREE.InstancedMesh, i: number) => {
    D.updateMatrix()
    m.setMatrixAt(i, D.matrix)
  }
  {
    const N = 100
    const bord = new THREE.InstancedMesh(new THREE.BoxGeometry(0.122, 4, 0.02), veggMat, N)
    const over = new THREE.InstancedMesh(new THREE.BoxGeometry(0.062, 4, 0.02), veggMat, N)
    const c = new THREE.Color()
    for (let i = 0; i < N; i++) {
      const x = (i - N / 2) * 0.15
      D.rotation.set(0, 0, 0)
      D.scale.set(1, 1, 1)
      D.position.set(x, 2.3, -0.032)
      settInst(bord, i)
      D.position.set(x + 0.075, 2.3, -0.012)
      settInst(over, i)
      bord.setColorAt(i, c.setScalar(0.9 + 0.1 * rnd(i, 1)))
      over.setColorAt(i, c.setScalar(0.92 + 0.08 * rnd(i, 2)))
    }
    bord.receiveShadow = over.receiveShadow = over.castShadow = true
    scene.add(bord, over)
  }
  const mur = new THREE.Mesh(new THREE.BoxGeometry(15, 0.34, 0.03), new THREE.MeshStandardMaterial({ color: 0xc4c6c6, roughness: 0.95 }))
  mur.position.set(0, 0.15, -0.012)
  mur.receiveShadow = true
  scene.add(mur)

  // --- Takkanten ------------------------------------------------------------------
  const lyst = new THREE.MeshStandardMaterial({ color: 0xe9e8e4, roughness: 0.7 })
  const raft = new THREE.Group()
  const boks = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    raft.add(o)
    return o
  }
  boks(15, 0.03, TAK_UT, 0, RAFT + 0.09, TAK_UT / 2, lyst)
  boks(15, 0.19, 0.03, 0, RAFT + 0.15, TAK_UT, lyst)
  const renne = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 15, 20, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x33373b, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }))
  renne.rotation.set(0, 0, Math.PI / 2)
  renne.rotation.order = 'ZXY'
  renne.position.set(0, RAFT + 0.17, TAK_UT + 0.075)
  renne.castShadow = true
  raft.add(renne)
  scene.add(raft)

  const snoMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fd, roughness: 0.85, envMapIntensity: 0.7 })
  /** Myk snøpute: en boks med bølgete, avrundet overside. */
  const snopute = (w: number, h: number, d: number, seg = 60) => {
    const g = new THREE.BoxGeometry(w, h, d, seg, 6, 14)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const v = (y + h / 2) / h
      const kx = 1 - Math.pow(Math.abs(x) / (w / 2), 14) * 0.9
      const kz = 1 - Math.pow(Math.abs(z) / (d / 2), 8) * 0.75
      const b = 0.82 + 0.1 * Math.sin(x * 5.1 + z * 3) + 0.08 * Math.sin(x * 11.3 + 1.7 + z * 7)
      p.setY(i, -h / 2 + v * h * kx * kz * b)
    }
    g.computeVertexNormals()
    return g
  }
  const raftSno = new THREE.Mesh(snopute(15, 0.3, TAK_UT + 0.24, 260), snoMat)
  raftSno.position.set(0, RAFT + 0.4, TAK_UT / 2 + 0.08)
  raftSno.castShadow = true
  scene.add(raftSno)

  const isMat = new THREE.MeshStandardMaterial({ color: 0xd9ecfb, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.82, envMapIntensity: 1.6 })
  const TAPPER = 46
  const tappGeo = new THREE.ConeGeometry(0.021, 1, 9)
  tappGeo.translate(0, -0.5, 0)
  tappGeo.rotateX(0)
  const tapper = new THREE.InstancedMesh(tappGeo, isMat, TAPPER)
  scene.add(tapper)
  const tappX = (i: number) => (i - TAPPER / 2) * 0.125 + (rnd(i, 3) - 0.5) * 0.09
  const tappL = (i: number) => 0.1 + 0.3 * Math.pow(rnd(i, 4), 1.6)

  // --- Bakken ------------------------------------------------------------------------
  const bakkeMat = new THREE.MeshStandardMaterial({ color: 0xc6c9cb, roughness: 0.96 })
  const bakke = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), bakkeMat)
  bakke.rotation.x = -Math.PI / 2
  bakke.position.z = 9.9
  bakke.receiveShadow = true
  scene.add(bakke)
  const snobakkeGeo = new THREE.PlaneGeometry(16, 9, 220, 130)
  {
    const p = snobakkeGeo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i)
      p.setZ(i, 0.05 * Math.sin(x * 1.3 + y * 0.7) + 0.03 * Math.sin(x * 3.1 - y * 2.2) + 0.12 * Math.exp(-Math.pow((y - 4.0) * 1.1, 2)))
    }
    snobakkeGeo.computeVertexNormals()
  }
  const snobakke = new THREE.Mesh(snobakkeGeo, snoMat)
  snobakke.rotation.x = -Math.PI / 2
  snobakke.position.z = 4.5
  snobakke.receiveShadow = true
  scene.add(snobakke)

  // --- Varmepumpa ----------------------------------------------------------------------
  const pHvit = new THREE.MeshStandardMaterial({ color: 0xe8e9e7, roughness: 0.42 })
  const pGra = new THREE.MeshStandardMaterial({ color: 0x9a9ea1, roughness: 0.5 })
  const pSort = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.6 })
  const pBlad = new THREE.MeshStandardMaterial({ color: 0x3d4247, roughness: 0.5, side: THREE.DoubleSide })
  const pMetall = new THREE.MeshStandardMaterial({ color: 0xb5b9bc, roughness: 0.35, metalness: 0.7 })
  let pumpe = new THREE.Group()
  let pNokkel = ''
  let viftehjul: THREE.Object3D[] = []
  function byggPumpe(p: Pumpe) {
    const k = [p.b, p.h, p.d].map((v) => v.toFixed(3)).join('|') + p.vifter
    if (k === pNokkel) return
    pNokkel = k
    pumpe.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    scene.remove(pumpe)
    pumpe = new THREE.Group()
    viftehjul = []
    const { b, h, d } = p
    const y0 = BUNN + 0.055, zb = 0.1
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(g, m)
      o.position.set(x, y, z)
      o.castShadow = o.receiveShadow = true
      pumpe.add(o)
      return o
    }
    // Kasse med avrundede hjørner
    const r = 0.025
    const s = new THREE.Shape()
    s.moveTo(-b / 2 + r, 0); s.lineTo(b / 2 - r, 0); s.quadraticCurveTo(b / 2, 0, b / 2, r)
    s.lineTo(b / 2, h - r); s.quadraticCurveTo(b / 2, h, b / 2 - r, h); s.lineTo(-b / 2 + r, h)
    s.quadraticCurveTo(-b / 2, h, -b / 2, h - r); s.lineTo(-b / 2, r); s.quadraticCurveTo(-b / 2, 0, -b / 2 + r, 0)
    add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }), pHvit, 0, y0, zb)
    const zf = zb + d
    add(new THREE.BoxGeometry(b + 0.012, 0.012, d + 0.012), pGra, 0, y0 + h, zb + d / 2)
    // Vifte(r)
    const fh = h / p.vifter
    const R = Math.min(fh * 0.42, b * 0.34)
    const fx = -b / 2 + R + 0.035
    for (let i = 0; i < p.vifter; i++) {
      const fy = y0 + fh * (i + 0.5)
      const bunn = add(new THREE.CircleGeometry(R, 48), pSort, fx, fy, zf + 0.002)
      bunn.castShadow = false
      const hjul = new THREE.Group()
      for (let k2 = 0; k2 < 3; k2++) {
        const bl = new THREE.Shape()
        bl.moveTo(0.02, 0); bl.quadraticCurveTo(R * 0.55, R * 0.52, R * 0.93, R * 0.2); bl.quadraticCurveTo(R * 0.8, -R * 0.28, 0.02, -0.02)
        const m = new THREE.Mesh(new THREE.ShapeGeometry(bl, 10), pBlad)
        m.rotation.z = (k2 * Math.PI * 2) / 3
        hjul.add(m)
      }
      hjul.position.set(fx, fy, zf + 0.006)
      pumpe.add(hjul)
      viftehjul.push(hjul)
      for (let q = 1; q <= 7; q++) add(new THREE.TorusGeometry((R * q) / 7, q === 7 ? 0.006 : 0.0022, 6, 56), pGra, fx, fy, zf + 0.014)
      for (let q = 0; q < 6; q++) {
        const st = add(new THREE.BoxGeometry(R * 2, 0.0035, 0.004), pGra, fx, fy, zf + 0.014)
        st.rotation.z = (q * Math.PI) / 6
      }
      add(new THREE.CylinderGeometry(R * 0.16, R * 0.16, 0.008, 24), pHvit, fx, fy, zf + 0.016).rotation.x = Math.PI / 2
    }
    // Rillene til høyre
    const lx = b / 2 - (b - (2 * R + 0.07)) / 2
    for (let i = 0; i < Math.floor(h / 0.045) - 2; i++) add(new THREE.BoxGeometry(Math.max(0.05, b - 2 * R - 0.13), 0.006, 0.004), pGra, lx, y0 + 0.06 + i * 0.045, zf + 0.002)
    // Brakett
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.035, 0.03, d + zb + 0.02), pMetall, sx * b * 0.33, y0 - 0.022, (d + zb) / 2)
    }
    // Rørkanal inn i veggen
    add(new THREE.BoxGeometry(0.06, 0.05, 0.1), pHvit, b / 2 - 0.09, y0 + h * 0.35, 0.05)
    scene.add(pumpe)
  }

  // --- Varmepumpehuset -------------------------------------------------------------------
  type Del = { o: THREE.Mesh; y0: number; z0: number; x0: number; rekke: number; part: string }
  let hus = new THREE.Group()
  let deler: Del[] = []
  let hNokkel = ''
  const REKKE: Record<string, number> = { ramme: 0, stiver: 0.25, spiler: 0.38, tak: 0.72 }
  function byggHus(h: Tilstand['hus']) {
    const cfg: VarmepumpehusConfig = {
      ...varmepumpehus.defaultConfig, bredde: h.b, hoyde: h.h, dybde: h.d, takvinkel: h.vinkel, taktype: h.tak,
      kvalitet: h.sterk ? 'forsterket' : 'standard', treslag: 'gran', farge: 'ubehandlet',
    }
    const k = [h.b, h.h, h.d, h.vinkel].map((v) => v.toFixed(2)).join('|') + h.tak + h.sterk
    if (k !== hNokkel) {
      hNokkel = k
      hus.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()) }
      })
      scene.remove(hus)
      hus = varmepumpehus.buildMesh(cfg, { woodTexture: tre }) as THREE.Group
      hus.position.set(0, BUNN, h.d / 200 + 0.05)
      hus.updateMatrixWorld(true)
      deler = []
      const bb = new THREE.Box3()
      hus.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        retteTreUv(m)
        let part = ''
        for (let p: THREE.Object3D | null = o; p && !part; p = p.parent) if (typeof p.userData.part === 'string') part = p.userData.part
        m.material = (Array.isArray(m.material) ? m.material[0] : m.material).clone()
        m.castShadow = m.receiveShadow = true
        bb.setFromObject(m)
        const hh = clamp((bb.min.y - BUNN) / (h.h / 100 + 0.3))
        const xx = clamp((bb.min.x + 1) / 2)
        deler.push({ o: m, x0: m.position.x, y0: m.position.y, z0: m.position.z, part, rekke: (REKKE[part] ?? 0) + (part === 'tak' ? xx * 0.12 : hh * 0.26) })
      })
      scene.add(hus)
    }
    const c = new THREE.Color()
    for (const d of deler) {
      const mat = d.o.material as THREE.MeshStandardMaterial
      if (d.o.userData.pid === 'tak-papp' || String(d.o.userData.pid).startsWith('skruehull')) continue
      const v = 0.95 + 0.05 * rnd(d.o.id % 97, 6)
      c.copy(TRE).lerp(h.farge, h.dekk).multiplyScalar(v)
      mat.color.copy(c)
      const kart = h.dekk > 0.5 ? malt : tre
      if (mat.map && mat.map !== kart) mat.map = kart
      mat.roughness = lerp(0.82, 0.6, h.dekk)
    }
  }
  function monter(p: number) {
    hus.visible = p > 0.001
    for (const d of deler) {
      const q = easeOut(clamp((p * 1.2 - d.rekke) / 0.2))
      d.o.visible = q > 0.002
      const u = 1 - q
      // Spjeld og bein kommer rett inn forfra, taket ovenfra.
      if (d.part === 'tak') d.o.position.set(d.x0, d.y0 + u * 0.7, d.z0)
      else if (d.part === 'spiler') d.o.position.set(d.x0, d.y0, d.z0 + u * 0.55)
      else d.o.position.set(d.x0, d.y0 - u * 0.4, d.z0)
      const mat = d.o.material as THREE.MeshStandardMaterial
      const gj = q < 0.995
      if (mat.transparent !== gj) { mat.transparent = gj; mat.needsUpdate = true }
      mat.opacity = clamp(q * 1.5)
    }
  }

  // Snø på taket av varmepumpehuset
  const takSno = new THREE.Mesh(snopute(1, 1, 1, 50), snoMat)
  takSno.castShadow = takSno.receiveShadow = true
  scene.add(takSno)
  const pumpeSno = new THREE.Mesh(snopute(1, 1, 1, 50), snoMat)
  pumpeSno.castShadow = true
  scene.add(pumpeSno)

  // --- Vær --------------------------------------------------------------------------------
  const snoN = 1500
  const snofnugg = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false }), snoN)
  const regnN = 900
  const regn = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0022, 1, 0.0022), new THREE.MeshBasicMaterial({ color: 0x7fa6c8, transparent: true, opacity: 0.5, fog: false }), regnN)
  const lovN = 70
  const lovGeo = (() => {
    const s = new THREE.Shape()
    s.moveTo(0, -1); s.quadraticCurveTo(0.75, -0.3, 0.45, 0.35); s.quadraticCurveTo(0.2, 0.8, 0, 1); s.quadraticCurveTo(-0.2, 0.8, -0.45, 0.35); s.quadraticCurveTo(-0.75, -0.3, 0, -1)
    const g = new THREE.ShapeGeometry(s, 6)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.35 * p.getX(i) ** 2)
    g.computeVertexNormals()
    return g
  })()
  const lov = new THREE.InstancedMesh(lovGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), lovN)
  ;[0xc7762c, 0xb8481f, 0xd9a13a, 0x8f5a2a].forEach((_, i, a) => { for (let j = i; j < lovN; j += a.length) lov.setColorAt(j, new THREE.Color(a[i])) })
  lov.castShadow = true
  const luftN = 120
  const luft = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x1478cf, transparent: true, opacity: 0.8, depthWrite: false, fog: false }), luftN)
  const dryppN = 26
  const drypp = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4aa0e6, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85, envMapIntensity: 2 }), dryppN)
  const skarN = 420
  const skar = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), isMat, skarN)
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), snoMat, skarN)
  for (const m of [snofnugg, regn, lov, luft, drypp, skar, puff, tapper]) { m.frustumCulled = false; if (m !== tapper) scene.add(m) }
  const mod = (a: number, b: number) => ((a % b) + b) % b

  function vaer(t: number, s: Tilstand) {
    snofnugg.visible = s.sno > 0.01
    snofnugg.count = Math.round(snoN * clamp(s.sno))
    for (let i = 0; i < snofnugg.count; i++) {
      const v = 0.55 + 0.5 * rnd(i, 1)
      D.position.set(mod(rnd(i, 2) * 9 + t * 0.32 + 0.12 * Math.sin(t * 1.3 + i), 9) - 4.5, 3.6 - mod(rnd(i, 3) * 3.8 + t * v, 3.8), 0.7 + rnd(i, 4) * 2.1)
      D.rotation.set(0, 0, 0)
      // Fnugg tett på linsa ville blitt store kanter i bildet.
      D.scale.setScalar((0.003 + 0.0052 * rnd(i, 5) ** 2) * clamp((cam.position.distanceTo(D.position) - 0.5) / 1.6))
      settInst(snofnugg, i)
    }
    regn.visible = s.regn > 0.01
    ;(regn.material as THREE.MeshBasicMaterial).opacity = 0.5 * clamp(s.regn)
    for (let i = 0; i < regnN; i++) {
      const v = 6.5 + 2 * rnd(i, 1)
      const f = mod(rnd(i, 3) * 3.8 + t * v, 3.8)
      D.position.set(rnd(i, 2) * 9 - 4.5 + f * 0.1, 3.6 - f, 0.75 + rnd(i, 4) * 4)
      D.rotation.set(0, 0, 0.1)
      D.scale.set(1, 0.12 + 0.12 * rnd(i, 6), 1)
      settInst(regn, i)
    }
    lov.visible = s.lov > 0.01
    lov.count = Math.round(lovN * clamp(s.lov))
    for (let i = 0; i < lov.count; i++) {
      const v = 0.45 + 0.35 * rnd(i, 1)
      const u = mod(rnd(i, 3) * 3.4 + t * v, 3.4)
      D.position.set(mod(rnd(i, 2) * 7 + t * (0.7 + 0.3 * rnd(i, 7)) + 0.3 * Math.sin(t * 2 + i), 7) - 3.5, 3.2 - u, 0.95 + rnd(i, 4) * 1.7)
      D.rotation.set(t * (1.5 + rnd(i, 5) * 2) + i, t * (1 + rnd(i, 6) * 2), i)
      D.scale.setScalar(0.022 + 0.016 * rnd(i, 8))
      settInst(lov, i)
    }
    // Luftstrømmen: fra vifta og ut mellom spjeldene
    luft.visible = s.luft > 0.01
    {
      const { b, h, d, vifter } = s.pumpe
      const fh = h / vifter, R = Math.min(fh * 0.42, b * 0.34)
      const fx = -b / 2 + R + 0.035
      for (let i = 0; i < luftN; i++) {
        const u = mod(rnd(i, 1) + t * (0.32 + 0.12 * rnd(i, 2)), 1)
        const a = rnd(i, 3) * Math.PI * 2, r = R * Math.sqrt(rnd(i, 4)) * 0.95
        const vf = i % vifter
        const spre = 1 + u * 0.75
        const L = 0.07 + 0.12 * rnd(i, 5)
        D.position.set(fx + Math.cos(a) * r * spre, BUNN + 0.055 + fh * (vf + 0.5) + Math.sin(a) * r * spre + 0.02 * Math.sin(u * 7 + i), 0.1 + d + 0.03 + u * 1.25)
        D.rotation.set(-0.05 * Math.sin(a), 0.32 * Math.cos(a) * 0.5, 0)
        const st = Math.sin(Math.PI * u) * s.luft
        D.scale.set(0.0062 * st + 1e-5, 0.0062 * st + 1e-5, 1.5 * L * st + 1e-5)
        settInst(luft, i)
      }
      // Avrimingsvann fra bunnen av pumpa
      drypp.visible = s.drypp > 0.01
      for (let i = 0; i < dryppN; i++) {
        const u = mod(rnd(i, 1) + t * 0.95, 1)
        const y = BUNN + 0.02 - 4.905 * (u * 0.36) ** 2
        D.position.set((Math.floor(rnd(i, 2) * 5) / 4 - 0.5) * b * 0.6, Math.max(0.03, y), 0.1 + d * (0.35 + 0.4 * rnd(i, 3)))
        D.rotation.set(0, 0, 0)
        const k = 0.0105 * s.drypp * (y > 0.04 ? 1 : 0)
        D.scale.set(k, k * (1.2 + u * 1.4), k)
        settInst(drypp, i)
      }
    }
    // Istapper + fall
    tapper.visible = s.istapper > 0.01
    const falt = new Map<number, number>()
    for (const f of s.fall) if (f.type === 'is') falt.set(naerTapp(f.x), f.t)
    for (let i = 0; i < TAPPER; i++) {
      const treff = falt.get(i)
      let y = RAFT + 0.12, L = tappL(i) * s.istapper
      const x = tappX(i)
      const ev = treff === undefined ? undefined : s.fall.find((f) => f.type === 'is' && naerTapp(f.x) === i)
      if (treff !== undefined) L = Math.max(L, 0.4 * s.istapper)
      D.rotation.set(0, 0, 0)
      if (ev) {
        const hoyde = RAFT + 0.12 - L - ev.y
        const T = Math.sqrt((2 * hoyde) / 9.81)
        const u = t - (ev.t - T)
        if (u > 0) y -= 4.905 * u * u
        if (t >= ev.t) L = 0.0001
      }
      D.position.set(ev ? ev.x : x, y, TAK_UT + 0.12)
      if (ev) D.position.z = lerp(TAK_UT + 0.12, ev.z, clamp((RAFT + 0.12 - y) / 1.2))
      D.scale.set(L > 0.01 ? 0.7 + L * 1.3 : 0.0001, L, L > 0.01 ? 0.7 + L * 1.3 : 0.0001)
      settInst(tapper, i)
    }
    // Splinter / snøpuff ved treff
    skar.visible = puff.visible = false
    skar.count = puff.count = 0
    for (const f of s.fall) {
      const u = t - f.t
      const m = f.type === 'is' ? skar : puff
      if (f.type === 'sno' && u < 0 && u > -0.7) {
        // Snøklumpene på vei ned
        m.visible = true
        const n0 = m.count
        const n = Math.min(420, skarN - n0)
        for (let i = 0; i < n; i++) {
          const h0 = RAFT + 0.35 - f.y
          const T = Math.sqrt((2 * h0) / 9.81)
          const v = clamp(u + T, 0, T)
          D.position.set(f.x + (rnd(i, 21) - 0.5) * 0.95, f.y + h0 - 4.905 * v * v * (0.75 + 0.25 * rnd(i, 25)) + rnd(i, 22) * 0.1, f.z + (rnd(i, 23) - 0.5) * 0.3)
          D.rotation.set(i, i * 2, 0)
          const k = u + T < 0 ? 0.0001 : 0.006 + 0.026 * rnd(i, 24) ** 2
          D.scale.set(k * 1.5, k * 0.8, k * 1.2)
          settInst(m, n0 + i)
        }
        m.count = n0 + n
      }
      if (u >= 0 && u < 1.6) {
        m.visible = true
        const n0 = m.count
        const n = Math.min(f.type === 'is' ? 60 : 420, skarN - n0)
        for (let i = 0; i < n; i++) {
          const a = rnd(i, 11) * Math.PI * 2, v = (f.type === 'is' ? 1.5 : 1.0) * (0.3 + rnd(i, 12))
          const br = f.type === 'is' ? 0 : (rnd(i, 21) - 0.5) * 0.8
          D.position.set(f.x + br + Math.cos(a) * v * u * 0.7, Math.max(0.03, f.y + (0.6 + 1.3 * rnd(i, 13)) * v * u * 0.8 - 4.905 * u * u), f.z + (0.15 + Math.abs(Math.sin(a))) * v * u)
          D.rotation.set(u * 9 * rnd(i, 14) + i, u * 7 * rnd(i, 15), i)
          const k = (f.type === 'is' ? 0.006 + 0.016 * rnd(i, 16) : 0.003 + 0.015 * rnd(i, 16) ** 2) * (1 - clamp((u - 0.9) / 0.7))
          D.scale.set(k * 1.3, k * (f.type === 'is' ? 1 : 0.7), k)
          settInst(m, n0 + i)
        }
        m.count = n0 + n
      }
    }
    for (const m of [snofnugg, regn, lov, luft, drypp, skar, puff, tapper]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
  const naerTapp = (x: number) => {
    let best = 0
    for (let i = 1; i < TAPPER; i++) if (Math.abs(tappX(i) - x) < Math.abs(tappX(best) - x)) best = i
    return best
  }

  // --- Lys -------------------------------------------------------------------------------
  const LYS = [
    // 0 = klar vinterdag, 1 = lyst studio
    { bg: 0xdce8f2, sol: 0xfff4e4, solI: 1.95, hemi: 0.3, env: 0.36, pos: [-4.2, 5.0, 4.6], fyll: 0.3, eks: 0.96 },
    { bg: 0xf1f1ef, sol: 0xfff6ea, solI: 2.15, hemi: 0.42, env: 0.42, pos: [-4.4, 5.0, 4.6], fyll: 0.32, eks: 0.98 },
    { bg: 0xf1f1ef, sol: 0xfff6ea, solI: 2.15, hemi: 0.42, env: 0.42, pos: [-4.4, 5.0, 4.6], fyll: 0.32, eks: 0.98 },
  ]
  function settLys(l: number) {
    const a = LYS[Math.floor(clamp(l, 0, 2))], b = LYS[Math.min(2, Math.floor(clamp(l, 0, 2)) + 1)]
    const p = clamp(l, 0, 2) % 1
    const c1 = new THREE.Color(a.bg).lerp(new THREE.Color(b.bg), p)
    ;(scene.background as THREE.Color).copy(c1)
    scene.fog!.color.copy(c1)
    sol.color.set(a.sol).lerp(new THREE.Color(b.sol), p)
    sol.intensity = lerp(a.solI, b.solI, p)
    sol.position.set(lerp(a.pos[0], b.pos[0], p), lerp(a.pos[1], b.pos[1], p), lerp(a.pos[2], b.pos[2], p))
    hemi.intensity = lerp(a.hemi, b.hemi, p)
    scene.environmentIntensity = lerp(a.env, b.env, p)
    fyll.intensity = lerp(a.fyll, b.fyll, p)
    renderer.toneMappingExposure = lerp(a.eks, b.eks, p)
  }

  // --- Kamera ------------------------------------------------------------------------------
  /** Tilpass kameraet så boksen fyller rektangelet (piksler) på skjermen. */
  let U: Utsnitt = [0, 0, W, H]
  function plasser(k: Kamera) {
    const [, , W, H] = U
    const rekt = [k.rekt[0] * W, k.rekt[1] * H, k.rekt[2] * W, k.rekt[3] * H]
    cam.aspect = W / H
    const b = k.boks
    const ct = new THREE.Vector3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2)
    const R = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 2.2
    cam.clearViewOffset()
    cam.position.set(ct.x + Math.sin(k.yaw) * Math.cos(k.pitch) * R, Math.max(0.12, ct.y + Math.sin(k.pitch) * R), ct.z + Math.cos(k.yaw) * Math.cos(k.pitch) * R)
    cam.lookAt(ct)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const x of [b[0], b[3]]) for (const y of [b[1], b[4]]) for (const z of [b[2], b[5]]) {
      const v = new THREE.Vector3(x, y, z).project(cam)
      const px = ((v.x + 1) / 2) * W, py = ((1 - v.y) / 2) * H
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py)
    }
    const s = Math.min(rekt[2] / (x1 - x0), rekt[3] / (y1 - y0))
    cam.setViewOffset(W, H, (x0 + x1) / 2 - (rekt[0] + rekt[2] / 2) / s, (y0 + y1) / 2 - (rekt[1] + rekt[3] / 2) / s, W / s, H / s)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  const tilSkjerm = (x: number, y: number, z: number): [number, number] => {
    const v = new THREE.Vector3(x, y, z).project(cam)
    return [U[0] + ((v.x + 1) / 2) * U[2], U[1] + ((1 - v.y) / 2) * U[3]]
  }

  renderer.setScissorTest(true)
  function tegn(t: number, s: Tilstand, k: Kamera, utsnitt: Utsnitt) {
    U = utsnitt
    if (U[2] < 2) return
    renderer.setViewport(U[0], H - U[1] - U[3], U[2], U[3])
    renderer.setScissor(U[0], H - U[1] - U[3], U[2], U[3])
    settLys(s.lys)
    veggMat.color.copy(s.vegg)
    byggPumpe(s.pumpe)
    for (const v of viftehjul) v.rotation.z = -t * s.viftefart
    byggHus(s.hus)
    monter(s.montert)
    snobakke.position.y = lerp(-0.4, 0.02, s.snoBakke)
    snobakke.visible = s.snoBakke > 0.01
    raftSno.visible = s.snoBakke > 0.01
    raftSno.scale.y = Math.max(0.01, s.snoBakke)
    raftSno.position.y = RAFT + 0.25 + 0.15 * s.snoBakke
    // Snø på taket til huset (følger takvinkelen) og på pumpa
    const a = (s.hus.vinkel * Math.PI) / 180
    const dyp = (s.hus.d / 100 + 0.1) / Math.cos(a), tykk = 0.11 * s.takSno
    takSno.visible = s.takSno > 0.02 && s.montert > 0.98
    takSno.scale.set(s.hus.b / 100 + 0.13, Math.max(0.001, tykk), dyp)
    takSno.rotation.x = a
    const zM = s.hus.d / 200 + 0.05
    const yT = BUNN + 0.023 + s.hus.h / 100 + (s.hus.d / 200) * Math.tan(a)
    takSno.position.set(0, yT + 0.022 + (tykk / 2) * Math.cos(a), zM + (tykk / 2) * Math.sin(a))
    pumpeSno.visible = s.snoBakke > 0.05 && s.montert < 0.25
    pumpeSno.scale.set(s.pumpe.b + 0.02, 0.13 * s.snoBakke * (1 - 3.9 * s.montert), s.pumpe.d + 0.03)
    pumpeSno.position.set(0, BUNN + 0.055 + s.pumpe.h + 0.065 * s.snoBakke * (1 - 3.9 * s.montert), 0.1 + s.pumpe.d / 2)
    plasser(k)
    vaer(t, s)
    renderer.render(scene, cam)
  }

  return { canvas, tegn, tilSkjerm }
}

/** Delen av lerretet det tegnes i (piksler: x, y, bredde, høyde). */
export type Utsnitt = [number, number, number, number]
export type Kamera = { yaw: number; pitch: number; boks: [number, number, number, number, number, number]; rekt: [number, number, number, number] }
export const mellom = (a: Kamera, b: Kamera, p: number): Kamera => ({
  yaw: lerp(a.yaw, b.yaw, p),
  pitch: lerp(a.pitch, b.pitch, p),
  boks: a.boks.map((v, i) => lerp(v, b.boks[i], p)) as Kamera['boks'],
  rekt: a.rekt.map((v, i) => lerp(v, b.rekt[i], p)) as Kamera['rekt'],
})
