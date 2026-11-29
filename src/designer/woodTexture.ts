import * as THREE from 'three'

/**
 * Prosedural trestruktur (canvas): lyst, nøytralt grunnlag med årer, tonebånd
 * og kvister. Fargeteksturen tintes til riktig treslag/farge av materialets
 * `color` (map × color). Samme mønster tegnes også i gråtoner som bump-kart
 * (`tex.userData.bump`), så årene fanger lyset i stedet for å se malt på ut.
 *
 * Seedet tilfeldighet: teksturen ser lik ut ved hver ombygging/innlasting.
 */
export function makeWoodTexture(): THREE.CanvasTexture {
  const size = 1024
  const farge = document.createElement('canvas')
  const bump = document.createElement('canvas')
  farge.width = farge.height = bump.width = bump.height = size
  const cf = farge.getContext('2d')!
  const cb = bump.getContext('2d')!

  let seed = 1337
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  // Grunnlag.
  cf.fillStyle = '#f1eadf'
  cf.fillRect(0, 0, size, size)
  cb.fillStyle = '#808080'
  cb.fillRect(0, 0, size, size)

  // Brede, myke tonebånd (vår-/sommerved) for dybde.
  for (let i = 0; i < 26; i++) {
    const x = rnd() * size
    const w = 18 + rnd() * 70
    const a = 0.025 + rnd() * 0.05
    const g = cf.createLinearGradient(x - w / 2, 0, x + w / 2, 0)
    g.addColorStop(0, 'rgba(126, 88, 50, 0)')
    g.addColorStop(0.5, `rgba(126, 88, 50, ${a})`)
    g.addColorStop(1, 'rgba(126, 88, 50, 0)')
    cf.fillStyle = g
    cf.fillRect(x - w / 2, 0, w, size)
  }

  // Kvister: posisjoner bestemmes først, så årene kan bøye seg rundt dem.
  const kvister = Array.from({ length: 3 }, () => ({ x: 120 + rnd() * (size - 240), y: 120 + rnd() * (size - 240), r: 9 + rnd() * 13 }))
  const boy = (x: number, y: number) => {
    let dx = 0
    for (const k of kvister) {
      const d = Math.hypot(x - k.x, (y - k.y) * 0.45)
      const sone = k.r * 5
      if (d < sone) dx += Math.sign(x - k.x || 1) * (1 - d / sone) ** 2 * k.r * 1.6
    }
    return dx
  }

  // Årer: loddrette, lett bølgende linjer i varierende tetthet og styrke.
  for (let i = 0; i < 380; i++) {
    const x0 = rnd() * size
    const w = 0.5 + rnd() * 2.2
    const a = 0.03 + rnd() * 0.13
    const faseA = rnd() * Math.PI * 2
    const amp = 1.5 + rnd() * 4
    cf.strokeStyle = `rgba(92, 60, 30, ${a})`
    cb.strokeStyle = `rgba(30, 30, 30, ${Math.min(0.5, a * 2.6)})`
    cf.lineWidth = cb.lineWidth = w
    cf.beginPath()
    cb.beginPath()
    for (let y = 0; y <= size; y += 8) {
      const x = x0 + Math.sin(y / 140 + faseA) * amp + boy(x0, y)
      if (y === 0) {
        cf.moveTo(x, y)
        cb.moveTo(x, y)
      } else {
        cf.lineTo(x, y)
        cb.lineTo(x, y)
      }
    }
    cf.stroke()
    cb.stroke()
  }

  // Kvistene selv: mørk kjerne med årringer.
  for (const k of kvister) {
    for (let r = k.r * 1.9; r > 1; r -= 2.2) {
      const t = r / (k.r * 1.9)
      cf.strokeStyle = `rgba(84, 52, 24, ${0.06 + (1 - t) * 0.16})`
      cb.strokeStyle = `rgba(20, 20, 20, ${0.12 + (1 - t) * 0.2})`
      cf.lineWidth = cb.lineWidth = 1.2
      cf.beginPath()
      cf.ellipse(k.x, k.y, r * 0.75, r * 1.25, 0, 0, Math.PI * 2)
      cf.stroke()
      cb.beginPath()
      cb.ellipse(k.x, k.y, r * 0.75, r * 1.25, 0, 0, Math.PI * 2)
      cb.stroke()
    }
    cf.fillStyle = 'rgba(70, 42, 18, 0.32)'
    cf.beginPath()
    cf.ellipse(k.x, k.y, k.r * 0.45, k.r * 0.7, 0, 0, Math.PI * 2)
    cf.fill()
  }

  // Fin støy (porer) – mest synlig i bump-kartet.
  const img = cb.getImageData(0, 0, size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 18
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  cb.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(farge)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  // UV-ene settes i meter langs/på tvers av delen (se treUv.ts) – ingen ekstra gjentak.
  tex.repeat.set(1, 1)
  tex.anisotropy = 8

  const bumpTex = new THREE.CanvasTexture(bump)
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping
  bumpTex.repeat.copy(tex.repeat)
  bumpTex.anisotropy = 8
  tex.userData.bump = bumpTex

  return tex
}
