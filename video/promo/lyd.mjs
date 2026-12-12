// Lydmiks for promoen: tale (Finn) + musikk (Delta, YouTube Audio Library) + effekter,
// musikken dukket under talen, normalisert til −14 LUFS.
//   node promo/lyd.mjs out/promo-lyd.wav
// Tidene leses fra promo/manus.ts (TALE og S), så bilde og lyd alltid følger hverandre.
import ffmpegPath from 'ffmpeg-static'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HER = dirname(fileURLToPath(import.meta.url))
const ut = process.argv[2] ?? 'out/promo-lyd.wav'
const manus = readFileSync(join(HER, 'manus.ts'), 'utf8')
const blokk = (navn) => Object.fromEntries([...manus.slice(manus.indexOf(`export const ${navn}`)).split('}')[0].matchAll(/(\w+): ([\d.]+)/g)].map(([, k, v]) => [k, Number(v)]))
const TALE = blokk('TALE')
const S = blokk('S')
const DURATION = Number(/export const DURATION = ([\d.]+)/.exec(manus)[1])
const ORD = (navn) => Number(new RegExp(`${navn}: ([\\d.]+)`).exec(manus)[1])
const MUSIKK = join(HER, '../lyd/Delta.mp3')
const MUSIKK_START = 118.0 // Delta slutter ved ~192.6 s → siste tone rett før videoen slutter; skiftet ved ~181 s treffer logoen

// --- Effekter (samme syntese som lyddesign.mjs) ----------------------------------
const RATE = 48000
const N = Math.ceil(DURATION * RATE)
const FX = [new Float32Array(N), new Float32Array(N)]
let seed = 1234567
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1
const add = (t0, len, fn) => {
  const a = Math.max(0, Math.floor(t0 * RATE)), b = Math.min(N, Math.floor((t0 + len) * RATE))
  for (let i = a; i < b; i++) { const [l, r] = fn((i - t0 * RATE) / RATE); FX[0][i] += l; FX[1][i] += r }
}
const filter = () => { let lp = 0; return (x, k) => (lp += k * (x - lp)) }
function sus(t0, len = 0.8, styrke = 0.3) {
  let y1 = 0, y2 = 0
  add(t0, len, (t) => {
    const p = t / len, env = Math.sin(Math.PI * Math.min(1, p)) ** 2
    const f = 200 * Math.pow(2600 / 200, p), k = 2 * Math.sin((Math.PI * f) / RATE), x = rnd()
    y2 += k * y1; y1 += k * (x - y2 - 0.6 * y1)
    const s = styrke * env * y1
    return [s * Math.cos((p * Math.PI) / 2), s * Math.sin((p * Math.PI) / 2)]
  })
}
function tikk(t0, styrke = 0.16) {
  add(t0, 0.12, (t) => { const s = styrke * Math.exp(-55 * t) * (Math.sin(2 * Math.PI * 1150 * t) + 0.5 * Math.sin(2 * Math.PI * 2950 * t)); return [s, s] })
}
function klokke(t0, f = 1318.5, styrke = 0.16) {
  const P = [[1, 1, 2.2], [2.76, 0.45, 3.5], [5.4, 0.25, 6], [8.93, 0.12, 9]]
  add(t0, 3, (t) => { let s = 0; for (const [m, a, d] of P) s += a * Math.sin(2 * Math.PI * f * m * t) * Math.exp(-d * t); s *= styrke * Math.min(1, t / 0.003); return [s * 0.9, s] })
}
function laser(t0, len) {
  const lp1 = filter(), lp2 = filter(); let knitr = 0
  add(t0, len + 0.15, (t) => {
    const env = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, (len + 0.15 - t) / 0.15))
    const puls = 0.75 + 0.25 * Math.sin(2 * Math.PI * 11 * t)
    let brum = 0; for (let h = 1; h <= 7; h++) brum += Math.sin(2 * Math.PI * 100 * h * t + h) / h
    const x = rnd(), hv = x - lp1(x, 0.35)
    if (rnd() > 0.9985) knitr = 1
    knitr *= 0.99
    const y = rnd()
    const s = 0.55 * env * puls * (0.035 * brum + 0.05 * hv + 0.12 * knitr * (y - lp2(y, 0.6)))
    return [s, s]
  })
}
// Overganger
for (const k of ['tegn', 'gratis', 'plan', 'guider', 'ferdig', 'gravering', 'oppsum']) sus(S[k] - 0.45)
// Modellbytter, plankort, produkter
for (const m of [...manus.matchAll(/\{ t: ([\d.]+), navn: '/g)].map((x) => Number(x[1]))) if (m > S.tegn + 1) tikk(m - 0.1, 0.1)
for (const k of [...manus.slice(manus.indexOf('plankort')).split(']')[0].matchAll(/[\d.]+/g)].map(Number)) tikk(k - 0.05)
tikk(ORD('gratis') - 0.05); tikk(ORD('prisen') - 0.05)
laser(S.gravering + 0.9, 3.0)
for (let i = 0; i < 4; i++) tikk(S.oppsum + i * 0.22, 0.12)
klokke(S.slutt + 0.15, 1318.5, 0.12)
klokke(ORD('url') - 0.1, 1975.5, 0.08)

const dir = mkdtempSync(join(tmpdir(), 'promo-lyd-'))
const wav = (fil, [l, r]) => {
  const buf = Buffer.alloc(44 + N * 4)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40)
  for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i])) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4) }
  writeFileSync(fil, buf); return fil
}
const sfx = wav(join(dir, 'sfx.wav'), FX)

// --- Miks --------------------------------------------------------------------------
const seg = Object.keys(TALE)
const inn = ['-i', MUSIKK, '-i', sfx, ...seg.flatMap((k) => ['-i', join(HER, 'tale', `${k}.mp3`)])]
const taleKjede = seg.map((k, i) => `[${i + 2}:a]aresample=${RATE},adelay=${Math.round(TALE[k] * 1000)}|${Math.round(TALE[k] * 1000)}[t${i}]`).join(';')
const graf = (norm) =>
  `${taleKjede};${seg.map((_, i) => `[t${i}]`).join('')}amix=inputs=${seg.length}:normalize=0,apad=whole_dur=${DURATION},atrim=0:${DURATION},` +
  // Tale: rens bunnen, litt varme og nærvær, jevn dynamikk
  `highpass=f=75,equalizer=f=180:t=q:w=1:g=1.5,equalizer=f=3200:t=q:w=1.2:g=2,equalizer=f=7500:t=q:w=2:g=-1.5,` +
  `acompressor=threshold=0.09:ratio=3:attack=8:release=120:makeup=1.6,pan=stereo|c0=c0|c1=c0,asplit[tale][nokkel];` +
  `[0:a]atrim=${MUSIKK_START}:${MUSIKK_START + DURATION},asetpts=PTS-STARTPTS,aresample=${RATE},` +
  `afade=t=in:d=1.8,volume=0.55[mus];` +
  `[mus][nokkel]sidechaincompress=threshold=0.015:ratio=6:attack=40:release=650:makeup=1[duk];` +
  `[1:a]volume=0.8[fx];` +
  `[tale][duk][fx]amix=inputs=3:normalize=0,afade=t=out:st=${DURATION - 1.2}:d=1.2,${norm}[a]`
const kjor = (args) => spawnSync(ffmpegPath, args, { encoding: 'utf8', maxBuffer: 1 << 26 })
const maal = kjor(['-hide_banner', ...inn, '-filter_complex', graf('loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json'), '-map', '[a]', '-f', 'null', '-'])
if (maal.status !== 0) { console.error(maal.stderr.slice(-2500)); process.exit(1) }
const j = JSON.parse(maal.stderr.slice(maal.stderr.lastIndexOf('{'), maal.stderr.lastIndexOf('}') + 1))
const norm = `loudnorm=I=-14:TP=-1.5:LRA=9:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`
const r = kjor(['-y', '-hide_banner', ...inn, '-filter_complex', graf(norm), '-map', '[a]', '-ar', String(RATE), '-c:a', 'pcm_s24le', ut])
if (r.status !== 0) { console.error(r.stderr.slice(-2500)); process.exit(1) }
console.log(`→ ${ut}  (målt før: ${j.input_i} LUFS → −14 LUFS)`)
