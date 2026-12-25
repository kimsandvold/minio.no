// Bildeserie av den ekte kalkulatoren på produktsiden mens målene endres
// («velg»-scenen). Beskåret over prisfeltene – videoen skal ikke vise priser.
//   node varmepumpehus/ta-skjermbilde.mjs http://localhost:5173
import puppeteer from 'puppeteer'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const base = process.argv[2] ?? 'http://localhost:5173'
const ut = fileURLToPath(new URL('./skjerm/', import.meta.url))
mkdirSync(ut, { recursive: true })
const b = await puppeteer.launch({ headless: true })
const p = await b.newPage()
await p.setViewport({ width: 424, height: 1000, deviceScaleFactor: 2 })
await p.goto(`${base}/produkter/varmepumpehus`, { waitUntil: 'load' })
await new Promise((r) => setTimeout(r, 2500))
await p.evaluate(() => {
  for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).position === 'fixed') e.style.visibility = 'hidden'
})
const rull = () => p.evaluate(() => window.scrollTo({ top: document.querySelector('canvas').getBoundingClientRect().top + scrollY - 30, behavior: 'instant' }))
await rull()
const sett = (min, max, v) => p.evaluate(([min, max, v]) => {
  const i = [...document.querySelectorAll('input[type=range]')].find((x) => x.min === String(min) && x.max === String(max))
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, String(v))
  i.dispatchEvent(new Event('input', { bubbles: true }))
  i.dispatchEvent(new Event('change', { bubbles: true }))
}, [min, max, v])
let n = 0
const bilde = async () => {
  await rull()
  await new Promise((r) => setTimeout(r, 350))
  const [y, h] = await p.evaluate(() => {
    const i = [...document.querySelectorAll('input[type=range]')].find((x) => x.min === '40' && x.max === '150')
    return [scrollY, i.getBoundingClientRect().bottom + 44]
  })
  await p.screenshot({ path: `${ut}${String(n++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 92, clip: { x: 0, y, width: 424, height: Math.floor(h) } })
}
await bilde()
for (let i = 1; i <= 6; i++) { await sett(70, 200, 90 + i * 3); await bilde() }
for (let i = 1; i <= 5; i++) { await sett(50, 200, 60 + i * 2); await bilde() }
for (let i = 1; i <= 5; i++) { await sett(40, 150, 50 + i); await bilde() }
for (let i = 1; i <= 5; i++) { await sett(0, 45, 22 + i); await bilde() }
console.log(n, 'bilder')
await b.close()
