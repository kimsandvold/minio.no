import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FARGE, type EndeId } from './slangeadapter'
import type { AdapterModell, Legeme } from './slangeadapterGeometri'

/** Modellen som three.js-objekter, felles for 3D-visningen og bildet i produktarket. */

function geometri(l: Legeme): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(l.punkter, 3))
  g.setIndex(new THREE.BufferAttribute(l.trekanter, 1))
  const ut = toCreasedNormals(g, 0.5)
  if (ut !== g) g.dispose()
  return ut
}

/** Hvor langt foran åpningen blindlokket svever. */
const LOKK_AVSTAND = 10

/** Legger adapteren og lokkene i gruppa. Gir punktet foran hver åpning der etiketten kan stå. */
export function fyllGruppe(gruppe: THREE.Group, modell: AdapterModell, materiale: THREE.Material, lokkMateriale: THREE.Material): Partial<Record<EndeId, THREE.Vector3>> {
  const ankre: Partial<Record<EndeId, THREE.Vector3>> = {}
  gruppe.add(new THREE.Mesh(geometri(modell.kropp), materiale))
  for (const m of modell.munninger) {
    const ut = new THREE.Vector3(...m.retning)
    const pos = new THREE.Vector3(...m.pos)
    const lokk = modell.lokk.find((l) => l.id === m.id)
    let avstand = 16
    if (lokk) {
      const mesh = new THREE.Mesh(geometri(lokk.legeme), lokkMateriale)
      // Lokket er bygget med toppen ned; her peker det inn mot åpningen.
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ut.clone().negate())
      mesh.position.copy(pos).addScaledVector(ut, lokk.lengde + LOKK_AVSTAND)
      gruppe.add(mesh)
      avstand += lokk.lengde + LOKK_AVSTAND
    }
    ankre[m.id] = pos.addScaledVector(ut, avstand)
  }
  gruppe.updateMatrixWorld(true)
  return ankre
}

/** Stillbilder av modellene på hvit bunn (JPEG), i samme rekkefølge. Null der WebGL mangler. */
export function tegnBilder(modeller: AdapterModell[], bredde: number, hoyde: number): Array<string | null> {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  } catch {
    return modeller.map(() => null) // arket er fortsatt nyttig med tegningen og målene
  }
  renderer.setSize(bredde, hoyde, false)
  renderer.setClearColor(0xffffff)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const miljo = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = miljo.texture
  // Lysere enn på skjermen: svart plast blir fort en flekk på papir.
  scene.environmentIntensity = 1.5
  const lys = new THREE.DirectionalLight(0xffffff, 3)
  lys.position.set(200, 320, 260)
  scene.add(lys)
  const materiale = new THREE.MeshStandardMaterial({ roughness: 0.5, color: FARGE.adapter.hex, side: THREE.DoubleSide })
  const lokkMateriale = new THREE.MeshStandardMaterial({ roughness: 0.5, color: FARGE.tilbehor.hex, side: THREE.DoubleSide })
  // Svart trenger det sterke lyset, men det ville bleket den grønne fargen.
  lokkMateriale.color.multiplyScalar(0.4)
  const kamera = new THREE.PerspectiveCamera(24, bredde / hoyde, 1, 9000)
  try {
    return modeller.map((modell) => {
      const gruppe = new THREE.Group()
      // Geometrien har z opp; scenen har y opp.
      gruppe.rotation.x = -Math.PI / 2
      scene.add(gruppe)
      fyllGruppe(gruppe, modell, materiale, lokkMateriale)
      const kule = new THREE.Box3().setFromObject(gruppe).getBoundingSphere(new THREE.Sphere())
      const halvV = THREE.MathUtils.degToRad(kamera.fov / 2)
      const halv = Math.min(halvV, Math.atan(Math.tan(halvV) * kamera.aspect))
      kamera.position.copy(kule.center).addScaledVector(new THREE.Vector3(0.5, 0.45, 1).normalize(), (kule.radius * 1.02) / Math.sin(halv))
      kamera.lookAt(kule.center)
      renderer.render(scene, kamera)
      const bilde = renderer.domElement.toDataURL('image/jpeg', 0.9)
      gruppe.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      scene.remove(gruppe)
      return bilde
    })
  } finally {
    materiale.dispose()
    lokkMateriale.dispose()
    miljo.dispose()
    pmrem.dispose()
    renderer.dispose()
    renderer.forceContextLoss() // nettleseren tillater bare noen få samtidig
  }
}
