import * as THREE from 'three'

/**
 * Retter treårene langs delen.
 *
 * Templatene lager geometri på mange måter (BoxGeometry, ekstrudering,
 * egne trekantnett), og UV-ene følger da flatens egne akser – på liggende bord
 * ble årene stående PÅ TVERS. Her regnes UV-ene ut på nytt fra delens egen
 * lengdeakse (hovedakse via PCA av hjørnepunktene), så årene alltid går langs
 * stokken – også på skrå deler som sperrer, kneband og vindski.
 *
 *  - v = posisjon langs lengdeaksen (årene i teksturen er loddrette = langs v)
 *  - u = posisjon på tvers, i flatens plan
 *
 * UV-ene er i meter (skalert), så åretettheten blir lik på alle deler
 * uavhengig av størrelse. Hver del får en egen forskyvning (fra pid), så
 * naboborder ikke ser identiske ut.
 */

/** Meter per tekstur-flis på tvers og langs (teksturen har ~380 årer i bredden). */
const TVERS_M = 0.45
const LANGS_M = 1.6

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295
}

/** Lengste hovedakse for et punktsett (potensiteraasjon på kovariansen). */
function hovedakse(p: Float32Array | number[], n: number, skala: THREE.Vector3, senter: THREE.Vector3): THREE.Vector3 {
  let cx = 0, cy = 0, cz = 0
  for (let i = 0; i < n; i++) { cx += p[i * 3] * skala.x; cy += p[i * 3 + 1] * skala.y; cz += p[i * 3 + 2] * skala.z }
  cx /= n; cy /= n; cz /= n
  senter.set(cx, cy, cz)
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0
  for (let i = 0; i < n; i++) {
    const x = p[i * 3] * skala.x - cx, y = p[i * 3 + 1] * skala.y - cy, z = p[i * 3 + 2] * skala.z - cz
    xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z
  }
  // Start langs den største diagonalen – konvergerer raskt for avlange deler.
  const v = new THREE.Vector3(xx >= yy && xx >= zz ? 1 : 0, yy > xx && yy >= zz ? 1 : 0, zz > xx && zz > yy ? 1 : 0)
  for (let k = 0; k < 24; k++) {
    const nx = xx * v.x + xy * v.y + xz * v.z
    const ny = xy * v.x + yy * v.y + yz * v.z
    const nz = xz * v.x + yz * v.y + zz * v.z
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-12) break
    v.set(nx / l, ny / l, nz / l)
  }
  return v
}

const behandlet = new WeakSet<THREE.BufferGeometry>()

/** Gi meshen UV-er med årer langs delen. Delt geometri klones først. */
export function retteTreUv(mesh: THREE.Mesh): void {
  let geo = mesh.geometry as THREE.BufferGeometry
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute | undefined
  if (!posAttr || posAttr.count < 3) return
  // Samme geometri brukt av flere deler (evt. med ulik skala) – gi denne sin egen.
  if (behandlet.has(geo)) {
    geo = geo.clone()
    mesh.geometry = geo
  }
  behandlet.add(geo)

  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const n = pos.count
  const p = pos.array as Float32Array
  const skala = mesh.scale.clone()
  const senter = new THREE.Vector3()
  const a = hovedakse(p, n, skala, senter)
  // Templatet kan oppgi lengdeaksen selv (userData.akse, lokale koordinater) –
  // nødvendig for plater med hull, der hullets mange punkter ellers drar
  // hovedaksen ut av retning. Samme felt leses av plan-modell.ts.
  const ua = mesh.userData.akse as unknown
  if (Array.isArray(ua) && ua.length === 3 && ua.every((x) => typeof x === 'number')) a.set(ua[0], ua[1], ua[2]).normalize()

  // En fast vinkelrett referanse for endeflater (normal ∥ lengdeakse).
  const ref = Math.abs(a.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const fallbackB = new THREE.Vector3().crossVectors(a, ref).normalize()

  const off = hash(String(mesh.userData.pid ?? mesh.uuid))
  const offU = off * 7.3
  const offV = (off * 13.7) % 1

  const index = geo.getIndex()
  const uv = new Float32Array(n * 2)
  const pA = new THREE.Vector3(), pB = new THREE.Vector3(), pC = new THREE.Vector3()
  const nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3()

  const settUv = (i: number) => {
    q.set(p[i * 3] * skala.x, p[i * 3 + 1] * skala.y, p[i * 3 + 2] * skala.z).sub(senter)
    uv[i * 2] = q.dot(b) / TVERS_M + offU
    uv[i * 2 + 1] = q.dot(a) / LANGS_M + offV
  }
  const tverrFor = (normal: THREE.Vector3) => {
    b.crossVectors(normal, a)
    if (b.lengthSq() < 0.04) b.copy(fallbackB) // endeved
    else b.normalize()
  }

  if (!index) {
    // Trekantsuppe: flatenormal per trekant gir rene flater.
    for (let t = 0; t + 2 < n; t += 3) {
      pA.fromArray(p, t * 3).multiply(skala)
      pB.fromArray(p, (t + 1) * 3).multiply(skala)
      pC.fromArray(p, (t + 2) * 3).multiply(skala)
      nrm.crossVectors(e1.subVectors(pB, pA), e2.subVectors(pC, pA)).normalize()
      tverrFor(nrm)
      settUv(t); settUv(t + 1); settUv(t + 2)
    }
  } else {
    if (!geo.getAttribute('normal')) geo.computeVertexNormals()
    const normals = geo.getAttribute('normal') as THREE.BufferAttribute
    for (let i = 0; i < n; i++) {
      nrm.set(normals.getX(i), normals.getY(i), normals.getZ(i))
      tverrFor(nrm)
      settUv(i)
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}
