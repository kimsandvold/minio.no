// Profesjonell lyd på en Short: musikk + lydeffekter synket med animasjonen,
// musikken dukket under effektene og loudness-normalisert til −14 LUFS (YouTube).
//   node lyddesign.mjs inn.mp4 ut.mp4 "lyd/Christmas Homecoming.mp3" [startSek] [--tidslinje gravering|produkt|designer|modell|minne|byggeplan]
//
// Effektene syntetiseres her (ingen lisenser å holde styr på):
//   laser  – elektrisk summing + knitring mens motivet brennes fram
//   sus    – filtrert støy som sveiper over stereobildet ved hvert bytte
//   klokke – bjelleklang når logoen og fristen kommer
//   tikk   – mykt treklikk når prisen dukker opp
//
// TIDENE må følge tidslinjen i gravering/main.tsx eller produkt/manus.ts.
import ffmpegPath from 'ffmpeg-static'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const ti = argv.indexOf('--tidslinje')
const TIDSLINJE = ti >= 0 ? argv.splice(ti, 2)[1] : 'gravering'
const [inn, ut, musikk, startArg] = argv
if (!inn || !ut || !musikk) {
  console.error('Bruk: node lyddesign.mjs inn.mp4 ut.mp4 musikk.mp3 [startSek]')
  process.exit(1)
}
const START = Number(startArg ?? 98)

// --- Tidslinjer ---------------------------------------------------------------
// gravering: speiler gravering/main.tsx · produkt: speiler produkt/manus.ts
const T = TIDSLINJE === 'minne'
  ? (() => {
      // speiler minne/main.tsx
      const LASER_START = 0.8, LASER_TID = 4.6, FLERE_START = 7.8, KORT = 2.3
      const STR = FLERE_START + KORT * 3, CTA = STR + 4.6
      return { LASER_START, LASER_TID, FLERE_START, KORT, STR, CTA, KLIPP_START: [], DURATION: CTA + 6 }
    })()
  : TIDSLINJE === 'byggeplan'
  ? (() => {
      // speiler byggeplan/manus.ts
      const KROK = 3.8, PRODUKT = 2.4, INNHOLD = KROK + PRODUKT * 3, STEG = INNHOLD + 4.8, CTA = STEG + 4.6
      return { KROK, PRODUKT, INNHOLD, STEG, CTA, KLIPP_START: [], DURATION: CTA + 5.8 }
    })()
  : TIDSLINJE === 'modell'
  ? (() => {
      // speiler designer/modeller.ts
      const KROK = 3.6, TEGN = KROK, FAKTA = TEGN + 5.6, PLAN = FAKTA + 4.8, CTA = PLAN + 4.4
      return { KROK, TEGN, FAKTA, PLAN, CTA, KLIPP_START: [], DURATION: CTA + 6.0 }
    })()
  : TIDSLINJE === 'designer'
  ? (() => {
      // speiler designer/main.tsx
      const KROK = 3.6, MODELL = 1.8
      const MATERIAL = KROK + MODELL * 4, PLAN = MATERIAL + 4.8, CTA = PLAN + 4.8
      return { KROK, MODELL, MATERIAL, PLAN, CTA, KLIPP_START: [], DURATION: CTA + 6.0 }
    })()
  : TIDSLINJE === 'produkt'
  ? (() => {
      const KROK = 3.6, KLIPP = 4.0
      const KLIPP_START = [KROK, KROK + KLIPP, KROK + KLIPP * 2]
      const CTA = KROK + KLIPP * 3
      return { KLIPP, KLIPP_START, CTA, DURATION: CTA + 6.4 }
    })()
  : (() => {
      const KLIPP = 5.4
      const KLIPP_START = [-0.4, 0.1 + KLIPP, 0.1 + KLIPP * 2]
      const OVERSIKT = 0.1 + KLIPP * 3
      const CTA = OVERSIKT + 4.4
      return { KLIPP, KLIPP_START, OVERSIKT, CTA, DURATION: CTA + 4.8 }
    })()
const { KLIPP_START, CTA, DURATION } = T

const RATE = 48000
const N = Math.ceil(DURATION * RATE)
// To spor: effekter (styrer dukkingen av musikken) og laser (ligger under, dukker ikke)
const FX = [new Float32Array(N), new Float32Array(N)]
const LASER = [new Float32Array(N), new Float32Array(N)]
let [L, R] = FX

// Deterministisk støy, så samme kommando gir samme fil
let seed = 1234567
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1

const add = (t0, len, fn) => {
  const a = Math.max(0, Math.floor(t0 * RATE))
  const b = Math.min(N, Math.floor((t0 + len) * RATE))
  for (let i = a; i < b; i++) {
    const [l, r] = fn((i - t0 * RATE) / RATE)
    L[i] += l
    R[i] += r
  }
}

/** Enpolet lavpass/høypass for å forme støy. */
const filter = () => {
  let lp = 0
  return (x, k) => (lp += k * (x - lp))
}

// --- Laser: 100 Hz brum med overtoner + høyfrekvent knitring ---------------
function laser(t0, len) {
  const lp1 = filter(), lp2 = filter()
  let knitr = 0
  ;[L, R] = LASER
  add(t0, len + 0.15, (t) => {
    const env = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, (len + 0.15 - t) / 0.15))
    // Laseren følger linjene: små pulser på ~11 Hz
    const puls = 0.75 + 0.25 * Math.sin(2 * Math.PI * 11 * t)
    let brum = 0
    for (let h = 1; h <= 7; h++) brum += Math.sin(2 * Math.PI * 100 * h * t + h) / h
    const x = rnd()
    const hvesing = x - lp1(x, 0.35) // høypasset støy, ~3 kHz og opp
    if (rnd() > 0.9985) knitr = 1
    knitr *= 0.99
    const y = rnd()
    const knitring = knitr * (y - lp2(y, 0.6))
    const s = env * puls * (0.035 * brum + 0.05 * hvesing + 0.12 * knitring)
    return [s, s]
  })
  ;[L, R] = FX
}

// --- Sus: båndpass-sveip 250 → 3500 Hz, panorert venstre → høyre ----------
function sus(t0, len = 0.7, styrke = 0.5) {
  let y1 = 0, y2 = 0
  add(t0, len, (t) => {
    const p = t / len
    const env = Math.sin(Math.PI * Math.min(1, p)) ** 2
    const f = 250 * Math.pow(3500 / 250, p)
    // Resonant båndpass (state-variable, enkel)
    const k = 2 * Math.sin((Math.PI * f) / RATE)
    const x = rnd()
    y2 += k * y1
    y1 += k * (x - y2 - 0.6 * y1)
    const s = styrke * env * y1
    const pan = p // 0 = venstre, 1 = høyre
    return [s * Math.cos((pan * Math.PI) / 2), s * Math.sin((pan * Math.PI) / 2)]
  })
}

// --- Klokke: inharmoniske partialer som en liten bjelle --------------------
function klokke(t0, f = 1318.5, styrke = 0.22) {
  const partialer = [
    [1, 1, 2.2],
    [2.76, 0.45, 3.5],
    [5.4, 0.25, 6],
    [8.93, 0.12, 9],
  ]
  add(t0, 3, (t) => {
    let s = 0
    for (const [m, a, d] of partialer) s += a * Math.sin(2 * Math.PI * f * m * t) * Math.exp(-d * t)
    s *= styrke * Math.min(1, t / 0.003)
    return [s * 0.9, s]
  })
}

// --- Tikk: kort treklikk ---------------------------------------------------
function tikk(t0, styrke = 0.25) {
  add(t0, 0.12, (t) => {
    const s = styrke * Math.exp(-55 * t) * (Math.sin(2 * Math.PI * 1150 * t) + 0.5 * Math.sin(2 * Math.PI * 2950 * t))
    return [s, s]
  })
}

// --- Plassering i tid -------------------------------------------------------
if (TIDSLINJE === 'minne') {
  // Roligere enn julevideoen: dempet laser, myke overganger, én stille bjelle
  laser(T.LASER_START, T.LASER_TID)
  tikk(T.LASER_START + T.LASER_TID + 0.1, 0.14) // teksten under skiltet
  for (let i = 0; i < 3; i++) sus(T.FLERE_START + i * T.KORT - 0.35, 0.7, 0.3)
  sus(T.STR - 0.35, 0.7, 0.3)
  sus(CTA - 0.5, 0.8, 0.35)
  klokke(CTA + 0.05, 1046.5, 0.14)
  klokke(CTA + 0.6, 1568, 0.09)
} else if (TIDSLINJE === 'byggeplan') {
  for (let i = 0; i < 3; i++) {
    const s = T.KROK + i * T.PRODUKT
    sus(s - 0.4, 0.6, 0.4) // planen glir inn
    tikk(s + 0.35, 0.2) // prisen
  }
  sus(T.INNHOLD - 0.5, 0.65, 0.45)
  for (let i = 0; i < 4; i++) tikk(T.INNHOLD + 0.45 + i * 0.35, 0.2) // arkene
  sus(T.STEG - 0.5, 0.65, 0.45)
  for (let i = 0; i < 3; i++) tikk(T.STEG + 0.5 + i * 0.45, 0.22) // stegene
  klokke(T.STEG + 2.0, 1760, 0.1) // merkelappen
  sus(CTA - 0.55, 0.75, 0.5)
  klokke(CTA + 0.05, 1318.5)
  klokke(CTA + 1.0, 1975.5, 0.15)
} else if (TIDSLINJE === 'modell') {
  sus(T.TEGN - 0.5, 0.65, 0.45)
  sus(T.FAKTA - 0.5, 0.65, 0.45)
  for (let i = 0; i < 4; i++) tikk(T.FAKTA + 0.45 + i * 0.4, 0.2) // faktaradene
  sus(T.PLAN - 0.5, 0.65, 0.45)
  for (let i = 0; i < 4; i++) tikk(T.PLAN + 0.45 + i * 0.35, 0.2) // arkene
  sus(CTA - 0.55, 0.75, 0.5)
  klokke(CTA + 0.05, 1318.5)
  klokke(CTA + 1.0, 1975.5, 0.15)
} else if (TIDSLINJE === 'designer') {
  sus(T.KROK - 0.5, 0.65, 0.45)
  for (let i = 1; i < 4; i++) tikk(T.KROK + i * T.MODELL, 0.16) // modellbytter
  sus(T.MATERIAL - 0.5, 0.65, 0.45)
  for (let i = 0; i < 4; i++) tikk(T.MATERIAL + 0.6 + i * 0.4, 0.2) // merkelappene
  klokke(T.MATERIAL + 2.3, 1760, 0.1) // snølast
  sus(T.PLAN - 0.5, 0.65, 0.45)
  for (let i = 0; i < 4; i++) tikk(T.PLAN + 0.5 + i * 0.4, 0.2) // arkene
  sus(CTA - 0.55, 0.75, 0.5)
  klokke(CTA + 0.05, 1318.5)
  klokke(CTA + 1.0, 1975.5, 0.15)
} else if (TIDSLINJE === 'produkt') {
  // Bildet glir inn over 0.5 s før hvert klipp; fordelen spretter inn rett etter
  for (const s of KLIPP_START) {
    sus(s - 0.5, 0.65, 0.45)
    tikk(s + 0.2, 0.2)
  }
  sus(CTA - 0.55, 0.75, 0.5)
  klokke(CTA + 0.05, 1318.5) // logoen
  klokke(CTA + 1.0, 1975.5, 0.15) // lenken, en kvint over
} else {
  for (const s of KLIPP_START) {
    laser(Math.max(0, s + 0.7), 2.8) // samme vindu som prog(tl, 0.7, 2.8)
    tikk(s + 3.3) // prisen dukker opp
  }
  for (const t of [KLIPP_START[1], KLIPP_START[2], T.OVERSIKT, CTA]) sus(t - 0.35)
  klokke(CTA + 0.05, 1318.5) // logoen
  klokke(CTA + 0.55, 1975.5, 0.16) // fristen, en kvint over
}

// --- Skriv effekter som WAV ------------------------------------------------
const dir = mkdtempSync(join(tmpdir(), 'lyddesign-'))
function skrivWav(fil, [l, r]) {
  const buf = Buffer.alloc(44 + N * 4)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32)
  buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40)
  for (let i = 0; i < N; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i])) * 32767), 44 + i * 4)
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4)
  }
  writeFileSync(fil, buf)
  return fil
}
const sfx = skrivWav(join(dir, 'sfx.wav'), FX)
const laserFil = skrivWav(join(dir, 'laser.wav'), LASER)

// --- Miks: musikk (trimmet, fadet) dukkes under effektene, så loudnorm ------
const graf = (norm) =>
  `[1:a]atrim=${START}:${START + DURATION},asetpts=PTS-STARTPTS,aresample=${RATE},` +
  `afade=t=in:d=0.25,afade=t=out:st=${DURATION - 1.6}:d=1.6,volume=0.8[mus];` +
  `[2:a]asplit[fx][key];` +
  `[mus][key]sidechaincompress=threshold=0.02:ratio=4:attack=15:release=250[duk];` +
  `[duk][fx][3:a]amix=inputs=3:normalize=0,${norm}[a]`

const kjor = (args) => spawnSync(ffmpegPath, args, { encoding: 'utf8' })

// Pass 1: mål loudness
const maal = kjor(['-hide_banner', '-i', inn, '-i', musikk, '-i', sfx, '-i', laserFil, '-filter_complex',
  graf('loudnorm=I=-14:TP=-1:LRA=11:print_format=json'), '-map', '[a]', '-f', 'null', '-'])
if (maal.status !== 0) { console.error(maal.stderr.slice(-1500)); process.exit(1) }
const json = JSON.parse(maal.stderr.slice(maal.stderr.lastIndexOf('{'), maal.stderr.lastIndexOf('}') + 1))

// Pass 2: lineær normalisering med målte verdier
const norm = `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${json.input_i}:measured_TP=${json.input_tp}` +
  `:measured_LRA=${json.input_lra}:measured_thresh=${json.input_thresh}:offset=${json.target_offset}:linear=true`
const r = kjor(['-y', '-hide_banner', '-i', inn, '-i', musikk, '-i', sfx, '-i', laserFil, '-filter_complex', graf(norm),
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', String(RATE), '-shortest', ut])
if (r.status !== 0) {
  console.error(r.stderr)
  process.exit(1)
}
console.log(`→ ${ut}  (målt før: ${json.input_i} LUFS, mål: −14 LUFS)`)
