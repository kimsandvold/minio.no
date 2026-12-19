// Story-bilder for gavekortet på byggeplaner (1080 × 1920 PNG).
//   node lag-gavekort-stories.mjs
// Ut: iCloud Drive/Video/Minio/Byggeplaner/stories/gavekort-<navn>.png
// (ferdige filer skal ikke ligge i repoet; MINIO_VIDEO_DIR velger en annen mappe).
// Når de brukes: se byggeplan/gavekort-some.md.
import puppeteer from 'puppeteer'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const UT = join(process.env.MINIO_VIDEO_DIR ?? join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Video/Minio/Byggeplaner'), 'stories')
mkdirSync(UT, { recursive: true })
// «feed» og «nyttar» er 1080 × 1350 (Facebook-grupper og feed), resten 1080 × 1920.
const STORIES = ['usikker', 'fortsatt', 'godjul', 'fatt', 'feed', 'nyttar', 'jan-selv', 'jan-gave', 'jan-selv-yt', 'feb-morsdag']
const STORRELSE = { feed: [1080, 1350], nyttar: [1080, 1350], 'feb-morsdag': [1080, 1350], 'jan-selv-yt': [1280, 720] }

const browser = await puppeteer.launch({ headless: true, args: ['--allow-file-access-from-files'] })
const page = await browser.newPage()
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 })
for (const s of STORIES) {
  const [w, h] = STORRELSE[s] ?? [1080, 1920]
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 })
  await page.goto(`${pathToFileURL(resolve('gavekort-story.html')).href}?story=${s}`, { waitUntil: 'networkidle0' })
  await page.evaluate(() => window.ready)
  const fil = join(UT, /^(jan|feb)-/.test(s) ? `${s}.png` : `gavekort-${s}.png`)
  await page.screenshot({ path: fil })
  console.log('→', fil)
  if (process.argv.includes('--hjelp')) {
    await page.goto(`${pathToFileURL(resolve('gavekort-story.html')).href}?story=${s}&hjelp`, { waitUntil: 'networkidle0' })
    await page.evaluate(() => window.ready)
    await page.screenshot({ path: join('out', `story-hjelp-${s}.png`) })
  }
}
await browser.close()
