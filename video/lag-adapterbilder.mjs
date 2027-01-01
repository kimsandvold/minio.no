// Lager bildene av slangeadapterne på forsiden og tjenestesiden (slangeadapter/adapterbilder.ts):
//   node lag-adapterbilder.mjs [id …]      uten id: alle
// Ut: public/images/adapter/<id>.webp
import puppeteer from 'puppeteer'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

// Navn: [høyde, bredde]. «-bred» er samme adapter i bredformat.
const ALLE = { 'bend-90': [1200], rett: [800], 'bend-45': [800], 'bend-30': [800], 'rett-stor': [800], 'bend-90-bred': [800, 1280] }
const url = 'http://localhost:5199/video/adapterbilder.html'
const UT = '../public/images/adapter'
mkdirSync(UT, { recursive: true })
const oppe = async () => { try { return (await fetch(url)).ok } catch { return false } }
if (!(await oppe())) {
  const vite = spawn('npx', ['vite', '--port', '5199', '--strictPort'], { cwd: '..', stdio: 'ignore' })
  process.on('exit', () => vite.kill())
  for (let i = 0; !(await oppe()); i++) { if (i > 60) throw new Error('Vite startet ikke'); await new Promise((r) => setTimeout(r, 500)) }
}
const browser = await puppeteer.launch({ headless: true, args: ['--use-angle=metal'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.error(e.message))
const valgt = process.argv.slice(2)
for (const id of valgt.length ? valgt : Object.keys(ALLE)) {
  await page.goto(url, { waitUntil: 'networkidle0' })
  await page.evaluate((i, m) => window.lag(i, ...m), id.replace('-bred', ''), ALLE[id])
  const data = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/webp', 0.93))
  const buf = Buffer.from(data.split(',')[1], 'base64')
  writeFileSync(`${UT}/${id}.webp`, buf)
  console.log(id, Math.round(buf.length / 1024), 'kB')
}
await browser.close()
process.exit(0)
