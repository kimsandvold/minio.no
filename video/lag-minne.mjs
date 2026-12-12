// Lager minneskilt-videoene (reels/Shorts) fra minne/main.tsx – én om gangen:
//   node lag-minne.mjs [alle|katt|hund|kanin|fugl|hest|gave ...]   (uten navn: de seks dyrene)
// → iCloud Drive/Video/Minio/Shorts og reels/reel-minne-<navn>.mp4
// Bruker dev-serveren på MINIO_DEV (standard http://localhost:5288) – start den først.
// Musikk: "Meditation Impromptu 01" Kevin MacLeod (incompetech.com), CC BY 4.0 –
// krediter i beskrivelsen. Hver variant starter et annet sted i låten.
import { spawnSync } from 'node:child_process'
import { mkdirSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const UT = process.env.MINIO_VIDEO_DIR ?? join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Video/Minio/Shorts og reels')
mkdirSync(UT, { recursive: true })
const DEV = process.env.MINIO_DEV ?? 'http://localhost:5288'
const START = { alle: 0, katt: 0, hund: 30, kanin: 60, fugl: 90, hest: 120, gave: 150 }
const navn = process.argv.slice(2).length ? process.argv.slice(2) : ['katt', 'hund', 'kanin', 'fugl', 'hest', 'gave']

const kjor = (...args) => {
  const r = spawnSync('node', args, { stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
for (const n of navn) {
  const stille = `out/minne-${n}-stille.mp4`
  kjor('render.mjs', `${DEV}/video/minne.html`, n, stille, '30', '--size', '1080x1920')
  kjor('lyddesign.mjs', stille, join(UT, `reel-minne-${n}.mp4`), 'lyd/Meditation Impromptu 01.mp3', String(START[n] ?? 0), '--tidslinje', 'minne')
  unlinkSync(stille)
}
