// Lager badstue-promoen (badstue/main.tsx) – lang og kort – med musikk:
//   node lag-badstue.mjs            → bred (YouTube), reel (Shorts) og gave
//   node lag-badstue.mjs reel       → bare den korte
//   node lag-badstue.mjs gave       → gave-reelen (gavekort-kampanjen)
//   node lag-badstue.mjs plakater   → stillbildene til kampanjen (Badstue/kampanje/) og miniatyr
// Ut: iCloud Drive/Video/Minio/Badstue/badstue-<bred|reel|gave>.mp4
// (ferdige videoer skal ikke ligge i repoet; MINIO_VIDEO_DIR velger en annen mappe).
//
// Musikk: «Inspired» – Kevin MacLeod (incompetech.com), CC BY 4.0 – MÅ krediteres
// i beskrivelsen (se badstue/youtube.md). Ingen tale.
import ffmpegPath from 'ffmpeg-static'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const UT_MAPPE = process.env.MINIO_VIDEO_DIR ?? join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Video/Minio/Badstue')
mkdirSync(UT_MAPPE, { recursive: true })
const SANG = 'Inspired'
const sangfil = `lyd/${SANG}.mp3`
if (!existsSync(sangfil)) {
  const svar = await fetch(`https://incompetech.com/music/royalty-free/mp3-royaltyfree/${encodeURIComponent(SANG)}.mp3`)
  if (!svar.ok) throw new Error(`Fant ikke «${SANG}» hos incompetech.com`)
  writeFileSync(sangfil, Buffer.from(await svar.arrayBuffer()))
}

const formater = process.argv[2] ? [process.argv[2]] : ['bred', 'reel', 'gave']
const PORT = 5199
const url = `http://localhost:${PORT}/video/badstue.html`
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: '..', stdio: 'ignore' })
process.on('exit', () => vite.kill())
for (let i = 0; ; i++) {
  try { if ((await fetch(url)).ok) break } catch { /* ikke oppe ennå */ }
  if (i > 60) throw new Error('Vite startet ikke')
  await new Promise((r) => setTimeout(r, 500))
}
const kjor = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

if (formater[0] === 'plakater') {
  const mappe = join(UT_MAPPE, 'kampanje')
  mkdirSync(mappe, { recursive: true })
  for (const [id, storrelse] of [['feed-ny', '1080x1350'], ['feed-jul', '1080x1350'], ['feed-fatt', '1080x1350'], ['story-jul', '1080x1920'], ['story-fatt', '1080x1920']]) {
    kjor('node', ['render.mjs', url, `plakat-${id}`, 'out/x.mp4', '30', '--size', storrelse, '--stills', '0'])
    kjor(ffmpegPath, ['-y', '-loglevel', 'error', '-i', `out/still-plakat-${id}-0.png`, '-q:v', '2', join(mappe, `badstue-${id}.jpg`)])
    console.log(`→ ${join(mappe, `badstue-${id}.jpg`)}`)
  }
  // YouTube-miniatyr (1280 × 720)
  kjor('node', ['render.mjs', url, 'miniatyr', 'out/x.mp4', '30', '--size', '1280x720', '--stills', '0'])
  kjor(ffmpegPath, ['-y', '-loglevel', 'error', '-i', 'out/still-miniatyr-0.png', '-q:v', '2', join(UT_MAPPE, 'badstue-miniatyr.jpg')])
  console.log(`→ ${join(UT_MAPPE, 'badstue-miniatyr.jpg')}`)
  vite.kill()
  process.exit(0)
}

for (const f of formater) {
  const stille = `out/badstue-${f}-stille.mp4`
  kjor('node', ['render.mjs', url, f, stille, '30', '--size', f === 'bred' ? '1920x1080' : '1080x1920'])
  const varighet = Number(/Duration: (\d+):(\d+):([\d.]+)/.exec(spawnSync(ffmpegPath, ['-i', stille]).stderr.toString()).slice(1).reduce((s, v, i) => s + Number(v) * [3600, 60, 1][i], 0))
  // Musikken fra start (takten i manus.ts er målt fra første slag i låten), tonet ut de siste 3 s, −14 LUFS.
  const lyd = `atrim=0:${varighet},asetpts=PTS-STARTPTS,afade=t=in:d=0.25,afade=t=out:st=${(varighet - 3).toFixed(2)}:d=3,loudnorm=I=-14:TP=-1.5:LRA=11`
  kjor(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error', '-i', stille, '-i', sangfil, '-filter_complex', `[1:a]${lyd}[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', '-movflags', '+faststart', join(UT_MAPPE, `badstue-${f}.mp4`)])
  console.log(`→ ${join(UT_MAPPE, `badstue-${f}.mp4`)}`)
}
vite.kill()
