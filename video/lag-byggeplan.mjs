// Lager byggeplan-videoene for minio.no/ferdige-design – én kommando:
//   node lag-byggeplan.mjs                 → alle varianter og formater
//   node lag-byggeplan.mjs jul             → bare jul (reel + bred)
//   node lag-byggeplan.mjs jul reel        → bare jul, stående
// Ut: iCloud Drive/Video/Minio/Byggeplaner/byggeplan-<variant>-<reel|bred>.mp4
// (ferdige videoer skal ikke ligge i repoet; MINIO_VIDEO_DIR velger en annen mappe).
//
// Planene hentes fra butikken ved hver rendring, så nye planer kommer med av seg selv.
// Musikken er Kevin MacLeod (incompetech.com), CC BY 4.0 – MÅ krediteres i
// beskrivelsen (se byggeplan/tekster.md).
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const UT_MAPPE = process.env.MINIO_VIDEO_DIR ?? join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Video/Minio/Byggeplaner')
mkdirSync(UT_MAPPE, { recursive: true })

// Må følge `musikk` i byggeplan/manus.ts
const MUSIKK = { jul: ['Jingle Bells Calm', 0], gavekort: ['Jingle Bells Calm', 20], siste: ['Jingle Bells Calm', 40], gave: ['Come Along', 30], selv: ['Delta', 100] }
const varianter = process.argv[2] ? [process.argv[2]] : Object.keys(MUSIKK)
const formater = process.argv[3] ? [process.argv[3]] : ['reel', 'bred']

const PORT = 5199
const url = `http://localhost:${PORT}/video/byggeplan.html`
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: '..', stdio: 'ignore' })
process.on('exit', () => vite.kill())
for (let i = 0; ; i++) {
  try { if ((await fetch(url)).ok) break } catch { /* ikke oppe ennå */ }
  if (i > 60) throw new Error('Vite startet ikke')
  await new Promise((r) => setTimeout(r, 500))
}

const kjor = (...args) => {
  const r = spawnSync('node', args, { stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

// Én rendring om gangen – parallelle fikk Vite til å laste siden på nytt.
for (const v of varianter) {
  const [sang, start] = MUSIKK[v] ?? MUSIKK.jul
  const sangfil = `lyd/${sang}.mp3`
  if (!existsSync(sangfil)) {
    const svar = await fetch(`https://incompetech.com/music/royalty-free/mp3-royaltyfree/${encodeURIComponent(sang)}.mp3`)
    if (!svar.ok) throw new Error(`Fant ikke «${sang}» hos incompetech.com`)
    writeFileSync(sangfil, Buffer.from(await svar.arrayBuffer()))
  }
  for (const f of formater) {
    const navn = `byggeplan-${v}-${f}`
    const mode = f === 'bred' ? `${v}-bred` : v
    kjor('render.mjs', url, mode, `out/${navn}-stille.mp4`, '30', '--size', f === 'bred' ? '1920x1080' : '1080x1920')
    kjor('lyddesign.mjs', `out/${navn}-stille.mp4`, join(UT_MAPPE, `${navn}.mp4`), sangfil, String(start), '--tidslinje', 'byggeplan')
  }
}
vite.kill()
