import { useRef, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export interface AnimalHouseConfig {
  /** Innvendige mål i cm. */
  width: number
  depth: number
  height: number
  roof: 'panel' | 'felt'
  finish: 'natural' | 'primed' | 'painted'
  /** 'door' = rektangulær døråpning (hundehus), 'hole' = rund inngang (kattehus). */
  entrance: 'door' | 'hole'
  /** Settes for stolpemontert variant (kattehus). cm fra bakken til husets gulv. */
  poleHeight?: number
  /** Takvinkel i grader. Uten verdi følger mønet husets høyde (kattehuset). */
  roofPitch?: number
  /** Døråpningens bredde/høyde i cm (hundehus). Uten verdi: andel av huset. */
  doorWidth?: number
  doorHeight?: number
}

const FINISH_COLORS: Record<AnimalHouseConfig['finish'], number> = {
  natural: 0xd3b083, // raw, untreated pine
  primed: 0xbdb8ad,
  painted: 0xede7dd,
}

const ROOF_COLORS: Record<AnimalHouseConfig['roof'], number> = {
  panel: 0x9c7b4f,
  felt: 0x3a3a3a,
}

const Wrapper = styled.div`
  width: 100%;
  margin-bottom: 2rem;
`

const Viewport = styled.div`
  width: 100%;
  aspect-ratio: 4 / 3;
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  background: transparent;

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

const RotateHint = styled.div`
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.55rem;
  font-weight: 500;
  color: #888;
  display: flex;
  align-items: center;
  gap: 4px;
  pointer-events: none;
  z-index: 1;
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

const FullskjermKnapp = styled.button`
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: none;
  background: rgba(255, 255, 255, 0.9);
  color: #333;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);

  &:hover { background: #fff; }
  svg { width: 14px; height: 14px; }
`

/*
 * Fullskjerm som eget lag rett under <body>. Sidepanelet rundt visningen er
 * sticky og lager sin egen stabel, så et fast lag inne i det havner under
 * menyen. Lerretet flyttes hit mens fullskjerm er åpen (virker også på
 * iPhone, der Fullscreen-API-et ikke finnes for vanlige elementer).
 */
const Fullskjerm = styled.div`
  position: fixed;
  inset: 0;
  z-index: 5000;
  background: #f4f2ee;

  > div {
    position: absolute;
    inset: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }
  canvas { display: block; }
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

const WALL_T = 0.012
const ROOF_T = 0.016
const ROOF_EAVE = 0.05 // side overhang (down-slope)
const ROOF_GABLE = 0.11 // front/back (gable end) overhang
const POST_SIZE = 0.05

// Horizontal flat-faced rebated (shiplap) siding. Real board: 10 cm wide, 21 mm thick.
const BOARD_H = 0.10 // visible height of one board course (10 cm)
const SIDING_T = 0.021 // board thickness / how far it stands proud of the wall (21 mm)
const BOARD_GAP = 0.006 // recessed shadow groove between courses
const CORNER_T = 0.03 // vertical corner trim that caps the board ends

function darken(hex: number, factor: number) {
  const r = Math.max(0, Math.min(255, Math.floor(((hex >> 16) & 0xff) * factor)))
  const g = Math.max(0, Math.min(255, Math.floor(((hex >> 8) & 0xff) * factor)))
  const b = Math.max(0, Math.min(255, Math.floor((hex & 0xff) * factor)))
  return (r << 16) | (g << 8) | b
}

// Huset står flatt på et lite betongdekke – bare for å vise hvordan det kan stå.
const DEKKE_T = 0.05 // tykkelse
const DEKKE_KANT = 0.12 // utstikk rundt huset
const DEKKE_FORAN = 0.22 // ekstra flate foran inngangen

/**
 * Lys trestruktur med årer langs bordet (gråtoner – materialfargen tones over).
 * Lages én gang og deles; materialene som bruker den kastes, ikke teksturen.
 */
let aareTekstur: THREE.CanvasTexture | null = null
function hentAarer(): THREE.CanvasTexture | null {
  if (aareTekstur) return aareTekstur
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#f2f2f2'
  ctx.fillRect(0, 0, c.width, c.height)
  // Fast seed: samme årer hver gang, ingen flimring når modellen bygges om.
  let seed = 7
  const tilfeldig = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let i = 0; i < 70; i++) {
    const y = tilfeldig() * c.height
    const lys = 175 + Math.floor(tilfeldig() * 55)
    ctx.strokeStyle = `rgba(${lys},${lys},${lys},${0.25 + tilfeldig() * 0.45})`
    ctx.lineWidth = 0.6 + tilfeldig() * 1.8
    ctx.beginPath()
    ctx.moveTo(0, y)
    for (let x = 0; x <= c.width; x += 32) ctx.lineTo(x, y + Math.sin(x / 60 + i) * (1 + tilfeldig() * 2.5))
    ctx.stroke()
  }
  // Et par kvister.
  for (let i = 0; i < 3; i++) {
    const x = 60 + tilfeldig() * 390
    const y = 20 + tilfeldig() * 88
    const g = ctx.createRadialGradient(x, y, 0, x, y, 9)
    g.addColorStop(0, 'rgba(120,120,120,0.7)')
    g.addColorStop(1, 'rgba(120,120,120,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(x, y, 9, 5, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  aareTekstur = new THREE.CanvasTexture(c)
  aareTekstur.colorSpace = THREE.SRGBColorSpace
  aareTekstur.anisotropy = 4
  return aareTekstur
}

function disposeGroup(group: THREE.Object3D) {
  const children = [...group.children]
  children.forEach((child) => {
    if (child instanceof THREE.Group) {
      disposeGroup(child)
    } else if (child instanceof THREE.Mesh) {
      if (child.geometry) child.geometry.dispose()
      const m = child.material
      if (Array.isArray(m)) m.forEach((x) => x.dispose())
      else if (m) m.dispose()
    }
    group.remove(child)
  })
}

function buildAnimalHouse(group: THREE.Group, cfg: AnimalHouseConfig) {
  disposeGroup(group)

  const scale = 0.01
  const w = cfg.width * scale
  const d = cfg.depth * scale
  const h = cfg.height * scale
  // Stolpehus (kattehus) står på plattformen; ellers står huset på betongdekket.
  const yBase = cfg.poleHeight ? cfg.poleHeight * scale : DEKKE_T

  const aarer = hentAarer()
  const woodColor = FINISH_COLORS[cfg.finish]
  // Malt finish dekker årene; ubehandlet og grunnet viser dem.
  const treMat = (farge: number, ruhet = 0.82) =>
    new THREE.MeshStandardMaterial({ color: farge, roughness: ruhet, metalness: 0.02, map: cfg.finish === 'painted' ? null : aarer })
  const wood = treMat(woodColor)
  // Litt fargevariasjon mellom bordene, som i ekte trelast.
  const bordVarianter = [1, 0.95, 1.03, 0.97].map((f) => treMat(darken(woodColor, f)))
  let bordNr = 0
  const nesteBord = () => bordVarianter[(bordNr++ * 7) % bordVarianter.length]
  const trim = treMat(darken(woodColor, 0.86), 0.7)
  // Innsiden ligger i skygge – mørkere, så åpningen får dybde.
  const inne = new THREE.MeshStandardMaterial({ color: darken(woodColor, 0.55), roughness: 0.9, metalness: 0 })
  const roofMat = cfg.roof === 'felt'
    ? new THREE.MeshStandardMaterial({ color: ROOF_COLORS.felt, roughness: 0.92, metalness: 0 })
    : treMat(ROOF_COLORS.panel, 0.85)
  const takBord = cfg.roof === 'felt' ? [roofMat] : [1, 0.94, 1.04].map((f) => treMat(darken(ROOF_COLORS.panel, f), 0.85))
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6, metalness: 0.1 })

  const add = (mesh: THREE.Mesh) => {
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  const box = (sx: number, sy: number, sz: number, mat: THREE.Material) =>
    new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat)

  // Clad a face with flat-faced horizontal boards separated by a recessed shadow
  // groove (rebated shiplap look). axis 'z' → board spans X (front/back faces);
  // axis 'x' → board spans Z (side faces).
  const cladFace = (o: {
    axis: 'x' | 'z'; dir: 1 | -1; spanLen: number
    centerAlong: number; faceCoord: number; yBottom: number; height: number
  }) => {
    const n = Math.max(1, Math.round(o.height / BOARD_H))
    const step = o.height / n
    const boardH = step - BOARD_GAP
    for (let i = 0; i < n; i++) {
      const y = o.yBottom + step * i + step / 2
      const mat = nesteBord()
      const board = o.axis === 'z'
        ? box(o.spanLen, boardH, SIDING_T, mat)
        : box(SIDING_T, boardH, o.spanLen, mat)
      if (o.axis === 'z') {
        board.position.set(o.centerAlong, y, o.faceCoord + o.dir * SIDING_T * 0.5)
      } else {
        board.position.set(o.faceCoord + o.dir * SIDING_T * 0.5, y, o.centerAlong)
      }
      add(board)
    }
  }

  // Vertical corner trim, sitting flush-proud of the siding, that caps the board
  // ends at each vertical edge (hjørnebord).
  const cornerTrim = (sx: 1 | -1, sz: 1 | -1) => {
    const off = SIDING_T - CORNER_T / 2
    const post = box(CORNER_T, h, CORNER_T, trim)
    post.position.set(sx * (w / 2 + off), yBase + h / 2, sz * (d / 2 + off))
    add(post)
  }
  const CI = CORNER_T // how far to pull board ends in from the corner

  // ── Lite betongdekke under huset (ikke på stolpehuset – det står på plattformen) ──
  if (!cfg.poleHeight) {
    const betong = new THREE.MeshStandardMaterial({ color: 0xb8b4ad, roughness: 0.95, metalness: 0 })
    const dekkeB = w + SIDING_T * 2 + DEKKE_KANT * 2
    const dekkeD = d + SIDING_T * 2 + DEKKE_KANT * 2 + DEKKE_FORAN
    const dekke = box(dekkeB, DEKKE_T, dekkeD, betong)
    dekke.position.set(0, DEKKE_T / 2, DEKKE_FORAN / 2)
    add(dekke)
  }

  // ── Floor ──
  const floor = box(w, WALL_T, d, inne)
  floor.position.set(0, yBase + WALL_T / 2, 0)
  add(floor)

  // ── Back + side walls ──
  const back = box(w, h, WALL_T, inne)
  back.position.set(0, yBase + h / 2, -d / 2 + WALL_T / 2)
  add(back)
  cladFace({ axis: 'z', dir: -1, spanLen: w - CI, centerAlong: 0, faceCoord: -d / 2, yBottom: yBase, height: h })

  const left = box(WALL_T, h, d, inne)
  left.position.set(-w / 2 + WALL_T / 2, yBase + h / 2, 0)
  add(left)
  cladFace({ axis: 'x', dir: -1, spanLen: d - CI, centerAlong: 0, faceCoord: -w / 2, yBottom: yBase, height: h })

  const right = box(WALL_T, h, d, inne)
  right.position.set(w / 2 - WALL_T / 2, yBase + h / 2, 0)
  add(right)
  cladFace({ axis: 'x', dir: 1, spanLen: d - CI, centerAlong: 0, faceCoord: w / 2, yBottom: yBase, height: h })

  // Build a front wall with a rectangular/arched opening cut out, then clad the
  // solid parts and add a proud frame around the opening.
  const frontWallWithHole = (hole: THREE.Path, openX: number, openYTop: number) => {
    const shape = new THREE.Shape()
    shape.moveTo(-w / 2, 0)
    shape.lineTo(w / 2, 0)
    shape.lineTo(w / 2, h)
    shape.lineTo(-w / 2, h)
    shape.lineTo(-w / 2, 0)
    shape.holes.push(hole)
    const geom = new THREE.ExtrudeGeometry(shape, { depth: WALL_T, bevelEnabled: false })
    const wall = new THREE.Mesh(geom, inne)
    wall.position.set(0, yBase, d / 2 - WALL_T)
    add(wall)
    // Clad the solid strips around the opening.
    // Bordene går helt inn til åpningen; bare enden mot hjørnebordet trekkes inn,
    // ellers blir det et hakk mot feltet over åpningen.
    const sideW = (w - openX) / 2 - CI / 2
    const sideMidt = (w / 2 - CI / 2 + openX / 2) / 2
    cladFace({ axis: 'z', dir: 1, spanLen: sideW, centerAlong: -sideMidt, faceCoord: d / 2, yBottom: yBase, height: h })
    cladFace({ axis: 'z', dir: 1, spanLen: sideW, centerAlong: sideMidt, faceCoord: d / 2, yBottom: yBase, height: h })
    cladFace({ axis: 'z', dir: 1, spanLen: openX, centerAlong: 0, faceCoord: d / 2, yBottom: yBase + openYTop, height: h - openYTop })
  }

  // ── Front wall + entrance ──
  const frameT = SIDING_T + 0.008
  if (cfg.entrance === 'door') {
    // Rektangulær døråpning – enkel å sage ut, og slik kunder ber om den.
    // Karm, hjørnebord og overligger skal alltid få plass rundt åpningen.
    const dw = Math.min(cfg.doorWidth ? cfg.doorWidth * scale : Math.min(w * 0.46, 0.5), w - 0.16)
    const dh = Math.min(cfg.doorHeight ? cfg.doorHeight * scale : Math.min(h * 0.74, 0.62), h - 0.07)
    const hole = new THREE.Path()
    hole.moveTo(-dw / 2, 0)
    hole.lineTo(dw / 2, 0)
    hole.lineTo(dw / 2, dh)
    hole.lineTo(-dw / 2, dh)
    hole.lineTo(-dw / 2, 0)
    frontWallWithHole(hole, dw, dh)
    // Karmlister rundt åpningen: sidelister, overligger som stikker litt ut,
    // og et vannbrett over som leder vannet ut fra veggen.
    const KARM = 0.045
    const zKarm = d / 2 + frameT / 2
    for (const sx of [-1, 1]) {
      const side = box(KARM, dh, frameT, trim)
      side.position.set(sx * (dw / 2 + KARM / 2), yBase + dh / 2, zKarm)
      add(side)
    }
    const overB = dw + KARM * 2 + 0.02
    const over = box(overB, KARM * 1.15, frameT, trim)
    over.position.set(0, yBase + dh + (KARM * 1.15) / 2, zKarm)
    add(over)
    const vannbrett = box(overB + 0.016, 0.012, frameT + 0.018, trim)
    vannbrett.position.set(0, yBase + dh + KARM * 1.15 + 0.006, d / 2 + (frameT + 0.018) / 2)
    add(vannbrett)
    // Terskelbord som tar slitasjen i inngangen.
    const terskel = box(dw, 0.018, WALL_T + SIDING_T + 0.012, trim)
    terskel.position.set(0, yBase + 0.009, d / 2 - WALL_T + (WALL_T + SIDING_T + 0.012) / 2)
    add(terskel)
  } else {
    // Raised, rectangular window opening (cathouse).
    const ww = Math.min(w * 0.42, 0.42)
    const wh = Math.min(h * 0.46, 0.42)
    const sill = yBase === 0 ? h * 0.28 : Math.min(h * 0.24, 0.18)
    const top = sill + wh
    const hole = new THREE.Path()
    hole.moveTo(-ww / 2, sill)
    hole.lineTo(ww / 2, sill)
    hole.lineTo(ww / 2, top)
    hole.lineTo(-ww / 2, top)
    hole.lineTo(-ww / 2, sill)
    frontWallWithHole(hole, ww, top)
    // Clad the strip below the sill too.
    cladFace({ axis: 'z', dir: 1, spanLen: ww, centerAlong: 0, faceCoord: d / 2, yBottom: yBase, height: sill })
    // Dark pane set behind the opening.
    const pane = box(ww, wh, WALL_T * 0.6, dark)
    pane.position.set(0, yBase + sill + wh / 2, d / 2 - WALL_T)
    pane.castShadow = false
    add(pane)
    // Proud frame around the window.
    const fW = 0.03
    const top1 = box(ww + fW * 2, fW, frameT, trim); top1.position.set(0, yBase + top + fW / 2, d / 2 + frameT / 2); add(top1)
    const bot1 = box(ww + fW * 2, fW, frameT, trim); bot1.position.set(0, yBase + sill - fW / 2, d / 2 + frameT / 2); add(bot1)
    const lft = box(fW, wh + fW * 2, frameT, trim); lft.position.set(-(ww / 2 + fW / 2), yBase + sill + wh / 2, d / 2 + frameT / 2); add(lft)
    const rgt = box(fW, wh + fW * 2, frameT, trim); rgt.position.set(ww / 2 + fW / 2, yBase + sill + wh / 2, d / 2 + frameT / 2); add(rgt)
  }

  // ── Corner trim caps over the siding ends ──
  cornerTrim(1, 1)
  cornerTrim(1, -1)
  cornerTrim(-1, 1)
  cornerTrim(-1, -1)

  // ── Steep gabled roof with deep overhang (ridge runs front↔back) ──
  const slopeRun = w / 2 + ROOF_EAVE
  // Valgt takvinkel gir mønehøyden; ellers følger mønet husets høyde.
  const ridge = cfg.roofPitch ? Math.tan((cfg.roofPitch * Math.PI) / 180) * slopeRun : h * 0.85
  const slopeRise = ridge
  const slopeLen = Math.hypot(slopeRun, slopeRise)
  const angle = Math.atan2(slopeRise, slopeRun)
  const panelDepth = d + ROOF_GABLE * 2
  const roofTopY = yBase + h

  // Panel: bord ned langs fallet med smale fuger. Takpapp: én tett flate.
  const TAKBORD = 0.095
  const antallBord = cfg.roof === 'felt' ? 1 : Math.max(1, Math.round(panelDepth / TAKBORD))
  const bordDybde = panelDepth / antallBord
  for (const sx of [-1, 1]) {
    for (let i = 0; i < antallBord; i++) {
      const fuge = antallBord > 1 ? 0.004 : 0
      const flate = box(slopeLen, ROOF_T, bordDybde - fuge, takBord[(i * 5) % takBord.length])
      flate.position.set((sx * slopeRun) / 2, roofTopY + slopeRise / 2, -panelDepth / 2 + bordDybde * (i + 0.5))
      flate.rotation.z = -sx * angle
      add(flate)
    }
  }

  // Ridge cap board along the apex.
  const ridgeCap = box(0.035, 0.028, panelDepth, wood)
  ridgeCap.position.set(0, roofTopY + ridge + 0.004, 0)
  add(ridgeCap)

  // Barge/rake boards along the gable slopes at the front & back overhang edges.
  const BARGE_W = 0.055
  const BARGE_T = 0.014
  const rake = (xSign: 1 | -1, z: number) => {
    const b = box(slopeLen + BARGE_W * 0.5, BARGE_W, BARGE_T, wood)
    b.position.set((xSign * slopeRun) / 2, roofTopY + slopeRise / 2 - BARGE_W * 0.2, z)
    b.rotation.z = -xSign * angle
    add(b)
  }
  const bargeZ = d / 2 + ROOF_GABLE - BARGE_T / 2
  rake(-1, bargeZ); rake(1, bargeZ)
  rake(-1, -bargeZ); rake(1, -bargeZ)

  // Gable end triangles (fill under the roof at front & back).
  // Følger takets underside helt ut til veggliva, så det ikke blir en glipe
  // mellom veggtopp og tak ved takfoten.
  const yVegg = (ridge * ROOF_EAVE) / slopeRun
  const gableShape = new THREE.Shape()
  gableShape.moveTo(-w / 2, 0)
  gableShape.lineTo(w / 2, 0)
  gableShape.lineTo(w / 2, yVegg)
  gableShape.lineTo(0, ridge)
  gableShape.lineTo(-w / 2, yVegg)
  gableShape.lineTo(-w / 2, 0)
  const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: WALL_T, bevelEnabled: false })
  const frontGable = new THREE.Mesh(gableGeom, inne)
  frontGable.position.set(0, roofTopY, d / 2 - WALL_T)
  add(frontGable)
  const backGable = new THREE.Mesh(gableGeom.clone(), inne)
  backGable.position.set(0, roofTopY, -d / 2)
  add(backGable)

  // Takets underside (høyde over veggtopp) ved avstand |x| fra midten, og omvendt.
  const takOff = ROOF_T / 2 / Math.cos(angle)
  const underTak = (x: number) => ridge * (1 - Math.abs(x) / slopeRun) - takOff
  const takX = (y: number) => slopeRun * (1 - (y + takOff) / ridge)

  // Toppsvill over sideveggene: skråskåret slik at taket ligger tett på den,
  // fra innsiden av veggen ut til kledningen – ingen glipe under takfoten.
  const svillInn = w / 2 - WALL_T
  const svillUt = w / 2 + SIDING_T
  const svillForm = new THREE.Shape()
  svillForm.moveTo(svillInn, 0)
  svillForm.lineTo(svillUt, 0)
  svillForm.lineTo(svillUt, underTak(svillUt))
  svillForm.lineTo(svillInn, underTak(svillInn))
  svillForm.lineTo(svillInn, 0)
  const svillGeom = new THREE.ExtrudeGeometry(svillForm, { depth: d, bevelEnabled: false })
  for (const sx of [-1, 1]) {
    const svill = new THREE.Mesh(sx === 1 ? svillGeom : svillGeom.clone(), trim)
    svill.position.set(0, roofTopY, -d / 2)
    if (sx === -1) svill.scale.x = -1
    add(svill)
  }

  // Kledning videre opp i gavlene, skåret etter takets underkant og ført
  // ut over sideveggens kledning og toppsvill, så hjørnet blir lukket.
  const kurs = h / Math.max(1, Math.round(h / BOARD_H))
  const halvB = (y: number) => Math.max(0, Math.min(svillUt, takX(y)))
  const topp = underTak(0)
  const yKnekk = underTak(svillUt) // der bordenden går fra loddrett til skrå
  for (let y0 = 0; y0 < topp; y0 += kurs) {
    const y1 = Math.min(y0 + kurs - BOARD_GAP, topp)
    if (y1 - y0 < 0.004) break
    const pkt: [number, number][] = [[-halvB(y0), y0], [halvB(y0), y0]]
    if (yKnekk > y0 && yKnekk < y1) pkt.push([svillUt, yKnekk])
    pkt.push([halvB(y1), y1])
    if (halvB(y1) > 0) pkt.push([-halvB(y1), y1])
    if (yKnekk > y0 && yKnekk < y1) pkt.push([-svillUt, yKnekk])
    const form = new THREE.Shape()
    form.moveTo(pkt[0][0], pkt[0][1])
    for (const [px, py] of pkt.slice(1)) form.lineTo(px, py)
    form.lineTo(pkt[0][0], pkt[0][1])
    const geom = new THREE.ExtrudeGeometry(form, { depth: SIDING_T, bevelEnabled: false })
    const mat = nesteBord()
    const foran = new THREE.Mesh(geom, mat)
    foran.position.set(0, roofTopY, d / 2)
    add(foran)
    const bak = new THREE.Mesh(geom.clone(), mat)
    bak.position.set(0, roofTopY, -d / 2 - SIDING_T)
    add(bak)
  }

  // ── Raised platform on four legs, with a deck out front (cathouse) ──
  if (cfg.poleHeight) {
    const DECK_T = 0.03
    const overhang = 0.04 // platform lip around the house
    const deckDepth = Math.max(0.35, d * 0.9) // deck projecting in front of the house
    const platW = w + overhang * 2
    const platFrontZ = d / 2 + deckDepth
    const platBackZ = -d / 2 - overhang
    const platDepth = platFrontZ - platBackZ
    const platCenterZ = (platFrontZ + platBackZ) / 2

    // Deck surface – the house floor sits on top of it.
    const deck = box(platW, DECK_T, platDepth, wood)
    deck.position.set(0, yBase - DECK_T / 2, platCenterZ)
    add(deck)

    // Apron board hanging along the deck front edge.
    const apron = box(platW, 0.045, 0.012, trim)
    apron.position.set(0, yBase - 0.0225, platFrontZ - 0.006)
    add(apron)

    // Four legs.
    const legX = platW / 2 - POST_SIZE * 0.7
    const legFrontZ = platFrontZ - POST_SIZE * 0.7
    const legBackZ = platBackZ + POST_SIZE * 0.7
    const legTopY = yBase - DECK_T
    const leg = (x: number, z: number) => {
      const l = box(POST_SIZE, legTopY, POST_SIZE, trim)
      l.position.set(x, legTopY / 2, z)
      add(l)
    }
    leg(-legX, legFrontZ); leg(legX, legFrontZ)
    leg(-legX, legBackZ); leg(legX, legBackZ)
  }
}

function fitCamera(group: THREE.Group, camera: THREE.PerspectiveCamera, controls: OrbitControls) {
  const box = new THREE.Box3().setFromObject(group)
  const center = new THREE.Vector3()
  const size = new THREE.Vector3()
  box.getCenter(center)
  box.getSize(size)
  const maxDim = Math.max(size.x, size.y, size.z)
  const dist = maxDim * 2.1
  controls.minDistance = maxDim * 0.6
  controls.maxDistance = maxDim * 5
  controls.target.copy(center)
  camera.position.set(center.x + dist * 0.85, center.y + dist * 0.55, center.z + dist * 0.95)
  controls.update()
}

export default function AnimalHouseVisualizer(props: AnimalHouseConfig) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<{
    camera: THREE.PerspectiveCamera
    renderer: THREE.WebGLRenderer
    controls: OrbitControls
    group: THREE.Group
  } | null>(null)
  const didFit = useRef(false)
  const [fullskjerm, setFullskjerm] = useState(false)
  const fullskjermRef = useRef<HTMLDivElement>(null)
  /** Tilpasser kamera og lerret til elementet lerretet ligger i nå. */
  const tilpassRef = useRef<() => void>(() => {})

  // Esc lukker fullskjerm, og siden bak skal ikke rulle mens den er åpen.
  useEffect(() => {
    if (!fullskjerm) return
    const lukk = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullskjerm(false) }
    window.addEventListener('keydown', lukk)
    const forrige = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', lukk)
      document.body.style.overflow = forrige
    }
  }, [fullskjerm])

  // Flytt lerretet inn i / ut av fullskjerm-laget, og tilpass størrelsen.
  useEffect(() => {
    const lerret = sceneRef.current?.renderer.domElement
    const mal = fullskjerm ? fullskjermRef.current : containerRef.current
    if (!lerret || !mal) return
    mal.insertBefore(lerret, mal.firstChild)
    tilpassRef.current()
  }, [fullskjerm])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth
    const height = container.clientHeight

    const scene = new THREE.Scene()
    scene.background = null

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)
    camera.position.set(1.2, 0.9, 1.4)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })

    // Merket for taProduktSkisse(): bildet følger bestillingen til admin.

    renderer.domElement.dataset.produktSkisse = '1'
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.05
    container.insertBefore(renderer.domElement, container.firstChild)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.maxPolarAngle = Math.PI / 2
    controls.enablePan = false

    // Himmel/bakke-lys gir mykere, mer naturlig skygge enn flatt omgivelseslys.
    scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x8a7d6a, 1.1))
    const key = new THREE.DirectionalLight(0xfff4e6, 1.5)
    key.position.set(4, 8, 6)
    key.castShadow = true
    key.shadow.mapSize.width = 2048
    key.shadow.mapSize.height = 2048
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.01
    key.shadow.radius = 4
    // Huset er under 2 m – et tett skyggekamera gir skarpe, rene skygger.
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 25 })
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xffffff, 0.3)
    fill.position.set(-5, 5, -5)
    scene.add(fill)

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.18 }))
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.005
    ground.receiveShadow = true
    scene.add(ground)

    const group = new THREE.Group()
    scene.add(group)
    buildAnimalHouse(group, props)
    fitCamera(group, camera, controls)
    didFit.current = true

    let animationId = 0
    const animate = () => {
      animationId = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // Lerretet kan ligge i fullskjerm-laget – mål alltid forelderen det har nå.
    const tilpass = () => {
      const holder = renderer.domElement.parentElement ?? container
      const w = holder.clientWidth
      const h = holder.clientHeight
      if (w === 0 || h === 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    tilpassRef.current = tilpass
    const resizeObserver = new ResizeObserver(tilpass)
    resizeObserver.observe(container)
    window.addEventListener('resize', tilpass)

    sceneRef.current = { camera, renderer, controls, group }

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', tilpass)
      cancelAnimationFrame(animationId)
      controls.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          if (object.geometry) object.geometry.dispose()
          const m = object.material
          if (Array.isArray(m)) m.forEach((x) => x.dispose())
          else if (m) m.dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
      sceneRef.current = null
      didFit.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Rebuild on config change. Re-fit the camera only when the overall size changes.
  useEffect(() => {
    if (!sceneRef.current) return
    const { group, camera, controls } = sceneRef.current
    buildAnimalHouse(group, props)
    if (!didFit.current) {
      fitCamera(group, camera, controls)
      didFit.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.width, props.depth, props.height, props.roof, props.finish, props.entrance, props.poleHeight, props.roofPitch, props.doorWidth, props.doorHeight])

  // Re-fit when dimensions (not just cosmetic options) change.
  useEffect(() => {
    if (!sceneRef.current) return
    const { group, camera, controls } = sceneRef.current
    fitCamera(group, camera, controls)
  }, [props.width, props.depth, props.height, props.poleHeight])

  const handleZoom = (direction: 'in' | 'out') => {
    if (!sceneRef.current) return
    const { camera, controls } = sceneRef.current
    const offset = camera.position.clone().sub(controls.target)
    const factor = direction === 'in' ? 0.8 : 1.25
    const dist = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.length() * factor))
    offset.normalize().multiplyScalar(dist)
    camera.position.copy(controls.target).add(offset)
  }

  return (
    <Wrapper>
      {fullskjerm && createPortal(
        <Fullskjerm role="dialog" aria-label="3D-visning i fullskjerm">
          <div ref={fullskjermRef}>
            <FullskjermKnapp type="button" onClick={() => setFullskjerm(false)} aria-label="Lukk fullskjerm">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>Lukk
            </FullskjermKnapp>
            <ZoomControls>
              <ZoomButton onClick={() => handleZoom('in')} aria-label="Zoom inn">+</ZoomButton>
              <ZoomButton onClick={() => handleZoom('out')} aria-label="Zoom ut">&minus;</ZoomButton>
            </ZoomControls>
          </div>
        </Fullskjerm>,
        document.body,
      )}
      <Viewport ref={containerRef}>
        <FullskjermKnapp type="button" onClick={() => setFullskjerm(true)} aria-label="Vis i fullskjerm">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>Fullskjerm
        </FullskjermKnapp>
        <Label>Eksempel visualisering – ca. størrelse og proporsjoner</Label>
        <RotateHint>
          <span>&#9995;</span> Roter
        </RotateHint>
        <ZoomControls>
          <ZoomButton onClick={() => handleZoom('in')} aria-label="Zoom inn">+</ZoomButton>
          <ZoomButton onClick={() => handleZoom('out')} aria-label="Zoom ut">&minus;</ZoomButton>
        </ZoomControls>
      </Viewport>
    </Wrapper>
  )
}
