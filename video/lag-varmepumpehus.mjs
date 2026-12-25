// Lager varmepumpehus-filmen (varmepumpehus/):
//   node lag-varmepumpehus.mjs reel | bred | miniatyr
// Krever tale/ (python: varmepumpehus/tale.py) og skjerm/ (varmepumpehus/ta-skjermbilde.mjs).
// ÉN rendring om gangen – parallelle har gitt avkortede filmer.
// Ut: iCloud Drive/Video/Minio/Varmepumpehus/ (MINIO_VIDEO_DIR velger en annen mappe).
import ffmpegPath from 'ffmpeg-static'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { lagTidslinje, srt } from './varmepumpehus/tidslinje.mjs'

const UT = process.env.MINIO_VIDEO_DIR ?? join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Video/Minio/Varmepumpehus')
mkdirSync(UT, { recursive: true })
const f = process.argv[2] ?? 'reel'
const url = 'http://localhost:5199/video/varmepumpehus.html'
const oppe = async () => { try { return (await fetch(url)).ok } catch { return false } }
if (!(await oppe())) {
  const vite = spawn('npx', ['vite', '--port', '5199', '--strictPort'], { cwd: '..', stdio: 'ignore' })
  process.on('exit', () => vite.kill())
  for (let i = 0; !(await oppe()); i++) { if (i > 60) throw new Error('Vite startet ikke'); await new Promise((r) => setTimeout(r, 500)) }
}
const kjor = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status ?? 1) }

if (f === 'miniatyr') {
  kjor('node', ['render.mjs', url, 'miniatyr', 'out/x.mp4', '30', '--size', '1280x720', '--stills', '0'])
  kjor(ffmpegPath, ['-y', '-loglevel', 'error', '-i', 'out/still-miniatyr-0.png', '-q:v', '2', join(UT, 'varmepumpehus-miniatyr.jpg')])
} else {
  const les = (n) => JSON.parse(readFileSync(`varmepumpehus/${n}`, 'utf8'))
  const { DURATION, under } = lagTidslinje(f, les('tale.json'), les('tale/ord.json'))
  writeFileSync(join(UT, `varmepumpehus-${f}.srt`), srt(under))
  const stille = `out/varmepumpehus-${f}-stille.mp4`, lyd = `out/varmepumpehus-${f}.wav`, ferdig = join(UT, `varmepumpehus-${f}.mp4`)
  kjor('node', ['varmepumpehus/lyd.mjs', f, lyd])
  kjor('node', ['render.mjs', url, f, stille, '30', '--size', f === 'bred' ? '1920x1080' : '1080x1920'])
  kjor(ffmpegPath, ['-y', '-loglevel', 'error', '-i', stille, '-i', lyd, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', ferdig])
  const [, t, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(spawnSync(ffmpegPath, ['-i', ferdig]).stderr.toString())
  const lengde = t * 3600 + m * 60 + Number(s)
  if (Math.abs(lengde - DURATION) > 0.2) throw new Error(`Feil lengde: ${lengde} s, skulle vært ${DURATION} s`)
  console.log(`→ ${ferdig} (${lengde} s)`)
}
process.exit(0)
