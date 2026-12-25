// Lydmiks for varmepumpehus-filmen: tale (Finn), musikk («Inspired», Kevin
// MacLeod, CC BY 4.0 – MÅ krediteres) og egne effekter. Musikken dukker under talen, −14 LUFS.
//   node varmepumpehus/lyd.mjs bred out/varmepumpehus-bred.wav
import ffmpegPath from 'ffmpeg-static'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lagTidslinje } from './tidslinje.mjs'

const HER = dirname(fileURLToPath(import.meta.url))
const fmt = process.argv[2] ?? 'bred'
const ut = process.argv[3] ?? `out/varmepumpehus-${fmt}.wav`
const les = (f) => JSON.parse(readFileSync(join(HER, f), 'utf8'))
const { S, ider, DURATION, ord } = lagTidslinje(fmt, les('tale.json'), les('tale/ord.json'))
const MUSIKK = join(HER, '../lyd/Inspired.mp3')
const MUSIKK_START = 0

const RATE = 48000, N = Math.ceil(DURATION * RATE)
const FX = [new Float32Array(N), new Float32Array(N)]
let seed = 7654321
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1
const add = (t0, len, fn) => {
  const a = Math.max(0, Math.floor(t0 * RATE)), b = Math.min(N, Math.floor((t0 + len) * RATE))
  for (let i = a; i < b; i++) { const [l, r] = fn(i / RATE - t0); FX[0][i] += l; FX[1][i] += r }
}
const pan = (s, p) => [s * Math.cos(((p + 1) * Math.PI) / 4), s * Math.sin(((p + 1) * Math.PI) / 4)]
/** Båndfilter (state variable) med flyttbar frekvens. */
const svf = () => { let lo = 0, bd = 0; return (x, f, q) => { const k = 2 * Math.sin((Math.PI * f) / RATE); lo += k * bd; const hi = x - lo - q * bd; bd += k * hi; return bd } }
const kant = (t, len, inn, utt) => Math.min(1, t / inn, Math.max(0, len - t) / utt)

function sus(t0, len = 0.8, styrke = 0.22) {
  const f = svf(), g = svf()
  add(t0, len, (t) => {
    const p = t / len, env = Math.sin(Math.PI * p) ** 2 * styrke, hz = 220 * Math.pow(9, p), x = rnd()
    return [env * f(x, hz, 0.7) * (1.1 - 0.5 * p), env * g(rnd() * 0.5 + x * 0.5, hz * 1.07, 0.7) * (0.6 + 0.5 * p)]
  })
}
function vind(t0, len, styrke = 0.1) {
  const f = svf(), g = svf()
  add(t0, len, (t) => {
    const b = 0.55 + 0.45 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1), e = kant(t, len, 1.2, 1.6) * styrke * b
    return [e * f(rnd(), 340 + 190 * Math.sin(t * 0.7), 0.35), e * g(rnd(), 420 + 210 * Math.sin(t * 0.55 + 1.4), 0.35)]
  })
}
function regn(t0, len, styrke = 0.05) {
  const f = svf(), g = svf()
  let d = 0, dp = 0
  add(t0, len, (t) => {
    const e = kant(t, len, 0.5, 0.7) * styrke
    if (rnd() > 0.99955) { d = 1; dp = rnd() }
    d *= 0.994
    const k = d * rnd() * 2.2
    const [kl, kr] = pan(k, dp)
    return [e * (f(rnd(), 4200, 1.1) + kl), e * (g(rnd(), 4700, 1.1) + kr)]
  })
}
/** Is som knuses: skarpt smell + lyse, spredte splinter. */
function is(t0, styrke = 0.4) {
  const f = svf()
  add(t0, 0.16, (t) => { const s = styrke * Math.exp(-38 * t) * (0.8 * f(rnd(), 2600, 0.5) + 0.7 * Math.sin(2 * Math.PI * 170 * t)); return [s, s] })
  for (let i = 0; i < 26; i++) {
    const d = Math.pow(Math.abs(rnd()), 1.6) * 0.55, hz = 2600 + 5200 * Math.abs(rnd()), p = rnd() * 0.8, a = styrke * 0.16 * (1 - d) * Math.abs(rnd())
    add(t0 + d, 0.22, (t) => pan(a * Math.exp(-34 * t) * (Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(2 * Math.PI * hz * 1.47 * t)), p))
  }
}
/** Tre mot tre. */
function tok(t0, styrke = 0.2, hz = 420, p = 0) {
  const f = svf()
  add(t0, 0.14, (t) => pan(styrke * (Math.exp(-46 * t) * (Math.sin(2 * Math.PI * hz * t) + 0.55 * Math.sin(2 * Math.PI * hz * 2.42 * t)) + 0.6 * Math.exp(-170 * t) * f(rnd(), 2200, 0.8)), p))
}
/** Snø som lander: dypt, mykt dunk. */
function dunk(t0, styrke = 0.5) {
  const f = svf(), g = svf()
  add(t0, 0.9, (t) => {
    const s = styrke * Math.exp(-9 * t) * Math.sin(2 * Math.PI * (62 + 40 * Math.exp(-28 * t)) * t) * Math.min(1, t / 0.004)
    const h = styrke * 0.5 * Math.exp(-7 * t) * Math.min(1, t / 0.01)
    return [s + h * f(rnd(), 700, 0.7), s + h * g(rnd(), 780, 0.7)]
  })
}
const drapp = (t0, p) => add(t0, 0.12, (t) => pan(0.07 * Math.exp(-34 * t) * Math.sin(2 * Math.PI * (900 + 5200 * t) * t), p))
const tikk = (t0, styrke = 0.09) => add(t0, 0.09, (t) => { const s = styrke * Math.exp(-62 * t) * (Math.sin(2 * Math.PI * 1150 * t) + 0.4 * Math.sin(2 * Math.PI * 2950 * t)); return [s, s] })
const klokke = (t0, f = 1318.5, styrke = 0.08) => add(t0, 3, (t) => { let s = 0; for (const [m, a, d] of [[1, 1, 2.2], [2.76, 0.4, 3.5], [5.4, 0.2, 6]]) s += a * Math.sin(2 * Math.PI * f * m * t) * Math.exp(-d * t); s *= styrke * Math.min(1, t / 0.003); return [s * 0.92, s] })
/** Delene i huset som smekker på plass, med økende tetthet og et siste, fast slag. */
function monter(t0, len) {
  sus(t0 - 0.15, 0.9, 0.14)
  for (let i = 0; i < 15; i++) tok(t0 + 0.2 + (len - 0.45) * Math.pow(i / 15, 0.85), 0.09 + 0.05 * Math.abs(rnd()), 330 + 220 * Math.abs(rnd()), rnd() * 0.6)
  tok(t0 + len - 0.1, 0.3, 250); tok(t0 + len - 0.06, 0.2, 380)
}

const farger = (t0) => { for (const d of [0, 0.95, 1.9]) { tikk(t0 + d); sus(t0 + d - 0.1, 0.5, 0.08) } }
if (fmt === 'bred') {
  vind(0, S.hva.start + 0.8, 0.1)
  dunk(ord('uten', 'takras') + 0.35, 0.45)
  is(ord('uten', 'is') + 0.35, 0.42)
  regn(ord('uten', 'regn') - 0.1, 1.2, 0.07)
  sus(ord('uten', 'løv') - 0.2, 1, 0.12)
  sus(S.med.start - 0.1, 0.9, 0.2)
  is(ord('med', 'støyten') - 0.55, 0.36); dunk(ord('med', 'støyten') + 0.1, 0.5)
  sus(S.hva.start - 0.1, 0.9, 0.18)
  monter(S.hva.start + 0.9, 2.3)
  for (const id of ['tak', 'spjeld', 'bunn']) tikk(S[id].start + 0.25, 0.1)
  sus(ord('spjeld', 'slipper') - 0.3, 1.9, 0.14)
  for (let t = ord('bunn', 'bunnen'); t < S.bunn.neste; t += 0.3 + 0.12 * Math.abs(rnd())) drapp(t, rnd() * 0.6)
  for (const id of ['pent', 'ditt', 'hand', 'steg1', 'steg2', 'steg3', 'slutt']) sus(S[id].start - 0.15, 0.7, 0.13)
  for (let i = 0; i < 5; i++) tikk(ord('ditt', 'du') + 0.1 + i * 0.22, 0.07)
  for (const w of ['bredde', 'høyde', 'dybde']) { tikk(ord('maal', w)); sus(ord('maal', w), 0.6, 0.07) }
  for (const d of [0.1, 0.9]) sus(ord('vinkel', 'takvinkelen') + d, 0.7, 0.12)
  for (const w of ['faspanel', 'takpapp', 'over']) tok(ord('taktype', w), 0.18, 300)
  for (const w of ['ubehandlet', 'grunnet']) tikk(ord('farge', w))
  farger(ord('farge', 'malt'))
  for (let k = 0; k < 3; k++) for (let i = 0; i < 10; i++) tikk(ord('onsker', 'egne') + k * 1.05 + i * 0.08 + 0.02 * rnd(), 0.02)
  tikk(ord('steg1', 'måler'))
  klokke(ord('slutt', 'start') - 0.2, 1318.5, 0.06)
} else {
  vind(0, S.ditt.start + 0.6, 0.11)
  is(ord('krok', 'varmepumpa') + 0.55, 0.5)
  sus(S.med.start - 0.1, 0.8, 0.2)
  is(ord('med', 'støyten') - 0.55, 0.34); dunk(ord('med', 'støyten') + 0.1, 0.5)
  sus(ord('spjeld', 'slipper') - 0.3, 1.7, 0.14)
  for (const id of ['tak', 'ditt', 'hand', 'slutt']) sus(S[id].start - 0.15, 0.7, 0.13)
  for (const d of [0.15, 0.65, 1.15]) { tikk(S.maal.start + d); sus(S.maal.start + d, 0.5, 0.08) }
  for (const d of [0.1, 0.9]) sus(S.vinkel.start + d, 0.7, 0.12)
  farger(S.farge.start)
  klokke(ord('slutt', 'pris') - 0.2, 1318.5, 0.06)
}

const dir = mkdtempSync(join(tmpdir(), 'vph-lyd-'))
const sfx = join(dir, 'sfx.wav')
{
  const buf = Buffer.alloc(44 + N * 4)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40)
  for (let i = 0; i < N; i++) for (const k of [0, 1]) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, FX[k][i])) * 32767), 44 + i * 4 + k * 2)
  writeFileSync(sfx, buf)
}

const inn = ['-i', MUSIKK, '-i', sfx, ...ider.flatMap((k) => ['-i', join(HER, 'tale', `${fmt}-${k}.mp3`)])]
const ms = (k) => Math.round(S[k].tale * 1000)
const graf = (norm) =>
  `${ider.map((k, i) => `[${i + 2}:a]aresample=${RATE},adelay=${ms(k)}|${ms(k)}[t${i}]`).join(';')};${ider.map((_, i) => `[t${i}]`).join('')}amix=inputs=${ider.length}:normalize=0,apad=whole_dur=${DURATION},atrim=0:${DURATION},` +
  // Tale: rens bunnen, litt varme og nærvær, dempe skarp s, jevn dynamikk
  `highpass=f=75,equalizer=f=170:t=q:w=1:g=2,equalizer=f=3000:t=q:w=1.2:g=2,equalizer=f=7200:t=q:w=2:g=-2,` +
  `acompressor=threshold=0.09:ratio=3:attack=8:release=120:makeup=1.7,pan=stereo|c0=c0|c1=c0,asplit=3[tale][nokkel][rom0];` +
  // En anelse rom rundt stemmen, så den ikke høres klistret på
  `[rom0]aecho=0.6:0.5:23|37|53:0.18|0.13|0.09,highpass=f=250,lowpass=f=5200,volume=0.16[rom];` +
  `[0:a]atrim=${MUSIKK_START}:${MUSIKK_START + DURATION},asetpts=PTS-STARTPTS,aresample=${RATE},afade=t=in:d=0.4,equalizer=f=2600:t=q:w=0.9:g=-3,volume=0.36[mus];` +
  `[mus][nokkel]sidechaincompress=threshold=0.015:ratio=5:attack=60:release=750:makeup=1[duk];[1:a]volume=0.85[fx];` +
  `[tale][rom][duk][fx]amix=inputs=4:normalize=0,afade=t=out:st=${DURATION - 2.2}:d=2.2,${norm}[a]`
const kjor = (args) => { const r = spawnSync(ffmpegPath, args, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) { console.error(r.stderr.slice(-2500)); process.exit(1) } return r.stderr }
const L = 'loudnorm=I=-14:TP=-1.5:LRA=9'
const m = kjor(['-hide_banner', ...inn, '-filter_complex', graf(`${L}:print_format=json`), '-map', '[a]', '-f', 'null', '-'])
const j = JSON.parse(m.slice(m.lastIndexOf('{'), m.lastIndexOf('}') + 1))
kjor(['-y', '-hide_banner', ...inn, '-filter_complex', graf(`${L}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`), '-map', '[a]', '-ar', String(RATE), '-c:a', 'pcm_s24le', ut])
console.log(`→ ${ut}  ${DURATION.toFixed(2)} s  (før: ${j.input_i} LUFS, topp ${j.input_tp})`)
