// Kontaktark over strektegningene til minneskiltet.
//   node scripts/minnetegninger-ark.mjs [ut.png] [filter]
// Tegner hver tegning på en liten treplate (20 × 15 cm-forhold) med navn og
// dato under, slik den blir på skiltet, og tar bilde med Puppeteer.
// `filter` er starten på id-en, f.eks. «katt» eller «hund-sover». Flere skilles med komma.
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import puppeteer from 'puppeteer'
import { tegningTilBane } from '../src/data/minneTegninger/strek.ts'

// Filene lastes hver for seg: en feil i én av dem skal ikke stoppe de andre.
async function last(fil, navn) {
  try {
    return (await import(`../src/data/minneTegninger/${fil}`))[navn]
  } catch (e) {
    console.error(`Kunne ikke laste ${fil}: ${e.message}`)
    return []
  }
}
const katter = await last('katter.ts', 'katter')
const hunder = await last('hunder.ts', 'hunder')
const andre = await last('andre.ts', 'andre')

const ut = resolve(process.argv[2] ?? 'minnetegninger.png')
const filter = process.argv[3] ?? ''
const alle = [...katter, ...hunder, ...andre].filter((t) => !filter || filter.split(',').some((f) => t.id.startsWith(f)))

const kort = alle
  .map((t) => {
    const d = tegningTilBane(t)
    // Tegningen tar ca. 46 % av platehøyden, som i oppsettet på skiltet.
    return `<figure>
      <svg viewBox="0 0 200 150">
        <rect width="200" height="150" rx="4" fill="#d9bd8f"/>
        <g transform="translate(${100 - 75} 14) scale(1.5)" fill="#4a2d13"><path d="${d}"/></g>
        <text x="100" y="${14 + t.hoyde * 1.5 + 26}" text-anchor="middle" font-family="Snell Roundhand, cursive" font-size="24" fill="#4a2d13">Isabella</text>
        <text x="100" y="${14 + t.hoyde * 1.5 + 44}" text-anchor="middle" font-family="Georgia" font-size="10" fill="#4a2d13">2009 – 2025</text>
      </svg>
      <figcaption>${t.id} · ${t.navn} · ${Math.round(d.length / 1000)}k</figcaption>
    </figure>`
  })
  .join('\n')

const html = `<!doctype html><html><head><style>
  body { margin: 0; padding: 16px; background: #eef0f2; font: 13px -apple-system, sans-serif; color: #333 }
  main { display: grid; grid-template-columns: repeat(${Math.min(4, Math.max(1, alle.length))}, 420px); gap: 16px }
  figure { margin: 0 } svg { width: 420px; display: block }
  figcaption { margin-top: 4px }
</style></head><body><main>${kort}</main></body></html>`

const nettleser = await puppeteer.launch()
const side = await nettleser.newPage()
await side.setViewport({ width: 1800, height: 800, deviceScaleFactor: 1.5 })
await side.setContent(html)
await side.screenshot({ path: ut, fullPage: true })
await nettleser.close()
writeFileSync(ut.replace(/\.png$/, '.html'), html)
console.log(`${alle.length} tegninger → ${ut}`)
