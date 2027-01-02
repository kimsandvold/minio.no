// Genererer to seksjoner av sitemap.xml fra koden, slik at URL-lista aldri
// kommer ut av synk med det som faktisk finnes:
//   1. byggeguider-artiklene fra guideTopics (src/data/byggeguider.ts)
//   2. designverktøyet fra malregisteret (src/designer/registry.ts)
//   3. publiserte ferdige byggeplaner fra Firestore (`ferdigeDesign`)
// Andre URL-er (produkter, planleggere, hub, prosjekter) røres ikke.
//
// Minneskiltet følger lanseringsbryteren `MINNE_LANSERT`: når den er på,
// kommer sidene i sitemap-en og en egen del i public/llms.txt. Når den er
// av, fjernes begge – lanseringen er bare å skru på bryteren.
//
// Lista brukes videre av scripts/prerender.mjs, som prerenderer nøyaktig de
// rutene som står i sitemap-en.
import { readFile, writeFile } from 'node:fs/promises'
import { build, transform } from 'esbuild'

const SITE_URL = 'https://minio.no'
const DATA_FILE = 'src/data/byggeguider.ts'
const REGISTRY_FILE = 'src/designer/registry.ts'
const TEMPLATE_DIR = 'src/designer/templates'
const SITEMAP_FILE = 'public/sitemap.xml'

// 1. Last guideTopics fra TS-fila (kompiler til JS i minnet – fila har ingen imports).
const tsSource = await readFile(DATA_FILE, 'utf-8')
const { code } = await transform(tsSource, { loader: 'ts', format: 'esm' })
const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const { guideTopics } = await import(dataUrl)

// 2. Bygg <url>-blokker for hver publiserte artikkel.
const fallbackDate = new Date().toISOString().slice(0, 10)
const articleBlocks = guideTopics
  .filter((t) => t.available)
  .map((t) => {
    const lastmod = t.published || fallbackDate
    return `  <url>
    <loc>${SITE_URL}/byggeguider/${t.slug}</loc>
    <lastmod>${lastmod}</lastmod>
    <priority>0.6</priority>
    <changefreq>monthly</changefreq>
  </url>`
  })
  .join('\n')

// 3. Designverktøyet: landingssiden + én side per mal i registeret. Malene
//    importerer three.js og kan ikke lastes i Node, så id-ene leses ut av
//    kildefilene registry.ts importerer (hver mal har nøyaktig én `id:` på
//    toppnivå i objektet).
const registrySource = await readFile(REGISTRY_FILE, 'utf-8')
const templateFiles = [...registrySource.matchAll(/from '\.\/templates\/([\w-]+)'/g)].map((m) => m[1])
const templateIds = []
for (const file of templateFiles) {
  const source = await readFile(`${TEMPLATE_DIR}/${file}.ts`, 'utf-8')
  const id = source.match(/^ {2}id: '([^']+)'/m)?.[1]
  if (id) templateIds.push(id)
  else console.warn(`[sitemap] fant ingen id i ${TEMPLATE_DIR}/${file}.ts – hoppet over`)
}

// Publiserte byggeplaner (/ferdige-design/<slug>). Samlingen er offentlig
// lesbar for publisert == true, så REST-API-et trenger ingen nøkler. Uten
// nettverk logges en advarsel, og bygget fortsetter uten produktsidene.
const FIRESTORE_QUERY = 'https://firestore.googleapis.com/v1/projects/minio-7738e/databases/(default)/documents:runQuery'
let ferdige = []
try {
  const svar = await fetch(FIRESTORE_QUERY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'ferdigeDesign' }],
        where: { fieldFilter: { field: { fieldPath: 'publisert' }, op: 'EQUAL', value: { booleanValue: true } } },
        select: { fields: [{ fieldPath: 'updatedAt' }] },
      },
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!svar.ok) throw new Error(`HTTP ${svar.status}`)
  ferdige = (await svar.json())
    .filter((r) => r.document)
    .map((r) => ({
      slug: r.document.name.split('/').pop(),
      lastmod: (r.document.fields?.updatedAt?.timestampValue ?? r.document.updateTime ?? '').slice(0, 10) || fallbackDate,
    }))
} catch (e) {
  console.warn(`[sitemap] kunne ikke hente ferdige byggeplaner (${e.message}) – hopper over produktsidene`)
}

// Anledningssidene for gravering (/gravering/<slug>) – slugene leses fra
// src/data/gaveSider.ts, så nye sider kommer med automatisk.
const gaveSource = await readFile('src/data/gaveSider.ts', 'utf-8')
const gaveDato = gaveSource.match(/GAVESIDER_OPPDATERT = '([\d-]+)'/)?.[1] ?? fallbackDate
const gaveSlugs = [...gaveSource.matchAll(/^\s+slug: '([\w-]+)',/gm)].map((m) => m[1])
const gaveBlocks = gaveSlugs.map(
  (slug) => `  <url>
    <loc>${SITE_URL}/gravering/${slug}</loc>
    <lastmod>${gaveDato}</lastmod>
    <priority>0.7</priority>
    <changefreq>monthly</changefreq>
  </url>`,
)

// Minneskiltet (/minneskilt-kjaeledyr og én side per dyr). Bare med når
// siden er lansert – bryteren `MINNE_LANSERT` i src/data/minne.ts. Slugene
// leses fra src/data/minneSider.ts; hovedsiden har tom slug.
const minneLansert = /export const MINNE_LANSERT = true/.test(await readFile('src/data/minne.ts', 'utf-8'))
const minneSource = await readFile('src/data/minneSider.ts', 'utf-8')
const minneDato = minneSource.match(/MINNESIDER_OPPDATERT = '([\d-]+)'/)?.[1] ?? fallbackDate
const minneSlugs = minneLansert ? [...minneSource.matchAll(/^\s+slug: '([\w-]*)',/gm)].map((m) => m[1]) : []
const minneBlocks = minneSlugs.map(
  (slug) => `  <url>
    <loc>${SITE_URL}/minneskilt-kjaeledyr${slug ? `/${slug}` : ''}</loc>
    <lastmod>${minneDato}</lastmod>
    <priority>${slug ? '0.6' : '0.7'}</priority>
    <changefreq>monthly</changefreq>
  </url>`,
)

// Slangeadapteren (/deler/slangeadapter). Priser, mål og bryteren
// `DELER_LANSERT` leses rett fra koden, så llms.txt alltid stemmer med siden.
const delBunt = await build({
  stdin: { contents: "export * from './src/deler/slangeadapter'; export { VERKTOY } from './src/deler/verktoymaal'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm',
})
const deler = await import(`data:text/javascript;base64,${Buffer.from(delBunt.outputFiles[0].text).toString('base64')}`)
const delBlock = deler.DELER_LANSERT
  ? `  <url>
    <loc>${SITE_URL}${deler.SLANGEADAPTER_STI}</loc>
    <lastmod>${fallbackDate}</lastmod>
    <priority>0.8</priority>
    <changefreq>monthly</changefreq>
  </url>\n`
  : ''

const designerBlocks = [
  `  <url>
    <loc>${SITE_URL}/designverktoy</loc>
    <lastmod>${fallbackDate}</lastmod>
    <priority>0.9</priority>
    <changefreq>weekly</changefreq>
  </url>`,
  `  <url>
    <loc>${SITE_URL}/hagepakke</loc>
    <lastmod>${fallbackDate}</lastmod>
    <priority>0.8</priority>
    <changefreq>monthly</changefreq>
  </url>`,
  `  <url>
    <loc>${SITE_URL}/gavekort</loc>
    <lastmod>${fallbackDate}</lastmod>
    <priority>0.7</priority>
    <changefreq>monthly</changefreq>
  </url>`,
  ...ferdige.map(
    (f) => `  <url>
    <loc>${SITE_URL}/ferdige-design/${f.slug}</loc>
    <lastmod>${f.lastmod}</lastmod>
    <priority>0.7</priority>
    <changefreq>monthly</changefreq>
  </url>`,
  ),
  ...templateIds.map(
    (id) => `  <url>
    <loc>${SITE_URL}/designverktoy/${id}</loc>
    <lastmod>${fallbackDate}</lastmod>
    <priority>0.8</priority>
    <changefreq>monthly</changefreq>
  </url>`,
  ),
].join('\n')

// 4. Fjern eksisterende artikkel-blokker (enkelt-segment /byggeguider/<slug>)
//    og alle /designverktoy-blokker. Hub (/byggeguider) og
//    /byggeguider/prosjekter/* matcher ikke og bevares.
let sitemap = await readFile(SITEMAP_FILE, 'utf-8')
sitemap = sitemap.replace(
  /[ \t]*<url>\s*<loc>https:\/\/minio\.no\/byggeguider\/[^/<]+<\/loc>[\s\S]*?<\/url>\n/g,
  ''
)
sitemap = sitemap.replace(
  /[ \t]*<url>\s*<loc>https:\/\/minio\.no\/(?:designverktoy|ferdige-design|gavekort|hagepakke)(?:\/[^<]*)?<\/loc>[\s\S]*?<\/url>\n/g,
  ''
)
sitemap = sitemap.replace(/[ \t]*<url>\s*<loc>https:\/\/minio\.no\/gravering\/[^<]+<\/loc>[\s\S]*?<\/url>\n/g, '')
sitemap = sitemap.replace(/[ \t]*<url>\s*<loc>https:\/\/minio\.no\/minneskilt-kjaeledyr(?:\/[^<]*)?<\/loc>[\s\S]*?<\/url>\n/g, '')

sitemap = sitemap.replace(/[ \t]*<url>\s*<loc>https:\/\/minio\.no\/deler\/[^<]+<\/loc>[\s\S]*?<\/url>\n/g, '')

// 5. Sett inn de genererte blokkene rett før </urlset>.
sitemap = sitemap.replace(/(\n?)<\/urlset>/, `\n${designerBlocks}\n${gaveBlocks.join('\n')}\n${minneBlocks.map((b) => `${b}\n`).join('')}${delBlock}${articleBlocks}\n</urlset>`)

await writeFile(SITEMAP_FILE, sitemap)
console.log(
  `[sitemap] skrev ${templateIds.length + 1} designverktøy-sider, ${gaveSlugs.length} gavesider, ${minneSlugs.length} minnesider, ${ferdige.length} byggeplaner og ` +
    `${guideTopics.filter((t) => t.available).length} byggeguider-artikler til ${SITEMAP_FILE}`,
)

// 6. Minneskiltet i llms.txt – mellom faste markører, så delen kan byttes ut
//    og fjernes uten å røre resten. Pris og antall tegninger leses fra koden.
const LLMS_FILE = 'public/llms.txt'
const START = '<!-- minneskilt:start -->'
const SLUTT = '<!-- minneskilt:slutt -->'
let llms = await readFile(LLMS_FILE, 'utf-8')
llms = llms.replace(new RegExp(`${START}[\\s\\S]*?${SLUTT}\\n\\n?`), '')
if (minneLansert) {
  const graveringSource = await readFile('src/data/gravering.ts', 'utf-8')
  const skilt = graveringSource.slice(graveringSource.indexOf("id: 'minneskilt'"))
  const pris = (id) => Number(skilt.match(new RegExp(`id: '${id}'[^}]*pris: (\\d+)`))?.[1] ?? 0)
  const eik = Number(graveringSource.match(/const MINNESKILT_TRE[\s\S]*?id: 'eik'[\s\S]*?tillegg: (\d+)/)?.[1] ?? 0)
  let tegninger = 0
  for (const fil of ['katter', 'hunder', 'andre']) {
    const kilde = await readFile(`src/data/minneTegninger/${fil}.ts`, 'utf-8')
    tegninger += [...kilde.matchAll(/^ {4}id: '/gm)].length
  }
  const kr = (n) => `${n.toLocaleString('nb-NO')} kr`
  const url = (slug = '') => `${SITE_URL}/minneskilt-kjaeledyr${slug ? `/${slug}` : ''}`
  const del = [
    START,
    '## Minneskilt til kjæledyr',
    '',
    `- [Minneskilt til kjæledyr](${url()}): Minneskilt i massiv eik eller bøk, 18 mm, som står i en fot av samme treslag – til hylle, bord eller vinduskarm. En strektegning av dyret, navnet og datoene graveres inn med laser. 15 × 10 cm (${kr(pris('15x10'))}) eller 20 × 15 cm (${kr(pris('20x15'))}) i bøk; eik koster ${kr(eik)} mer. Kunden velger blant ${tegninger} tegninger eller laster opp en egen SVG (klargjøring 149 kr), og ser skiltet i nettleseren før bestilling. Korrektur på e-post før gravering; faktura når skiltet er sendt. Laget for å stå inne.`,
    `- Per dyr: [Katt](${url('katt')}) (ti kattetegninger, også langhåret katt som norsk skogkatt), [Hund](${url('hund')}) (ti hundetegninger, blant annet retriever, schæfer, dachs og spisshund), [Kanin](${url('kanin')}) (også vedder med hengeører), [Marsvin](${url('marsvin')}) (også to marsvin med to navn), [Fugl](${url('fugl')}) (undulat, kanari, papegøye), [Hest](${url('hest')}) (hestehode, hoppe og føll). Hamster, rotte, ilder, skilpadde og gullfisk finnes på hovedsiden.`,
    `- [Gave til noen som har mistet et kjæledyr](${url('gave')}): skiltet sendes rett til mottakeren uten pris eller faktura i pakken, eller gis som gavekort der mottakeren lager skiltet selv.`,
    SLUTT,
    '',
    '',
  ].join('\n')
  llms = llms.replace('## Produkter i tre', `${del}## Produkter i tre`)
}
// 7. Slangeadapteren, på samme måte.
const DEL_START = '<!-- slangeadapter:start -->'
const DEL_SLUTT = '<!-- slangeadapter:slutt -->'
llms = llms.replace(new RegExp(`${DEL_START}[\\s\\S]*?${DEL_SLUTT}\\n\\n?`), '')
if (deler.DELER_LANSERT) {
  const { PRIS, PRISLISTE, STORRELSER, D_MIN, D_MAKS, VERKTOY, mm } = deler
  const kjente = VERKTOY.filter((v) => v.aapninger.length)
  const del = [
    DEL_START,
    '## Slangeadapter til støvavsug',
    '',
    `- [Slangeadapter etter mål](${SITE_URL}${deler.SLANGEADAPTER_STI}): Overgang mellom støvsugerslange og elektroverktøy, også mellom ulike merker (for eksempel Makita, DeWalt, Milwaukee eller Metabo til Festool-slange). Rett, bend i valgfri vinkel fra ${deler.VINKEL.min} til ${deler.VINKEL.maks} grader, skjøtestykke med stoppkant for to like slanger, flens med skruplate til fresebord og sponkasse, eller fordeler med 2 til 5 utløp og blindlokk: ett på toppen og opptil fire rundt siden, rettet fremover, på skrå eller rett ut. Kunden skriver inn målene (${D_MIN}–${D_MAKS} mm), ser adapteren i 3D og betaler med kort uten konto. 3D-printes i svart PETG, med blindlokk i grønt. Sendes bare i Norge.`,
    ...PRISLISTE.map((r) => `- ${r.navn}: ${r.priser.map((p, i) => `${p} kr opptil ${STORRELSER[i]} mm`).join(', ')}.`),
    `- Blindlokk ${PRIS.lokk} kr per stk. ${PRIS.flereRabatt * 100} % rabatt fra og med nummer to av samme del. Frakt ${PRIS.fraktLiten} kr (liten pakke) eller ${PRIS.fraktStor} kr (stor).`,
    '- Slik måles det: utvendig diameter når adapteren skal gå utenpå, innvendig når den skal inn i. Klaring legges på av Minio.',
    `- Stussmål som utgangspunkt (kunden må måle selv): ${kjente.map((v) => `${v.merke} ${v.modell} ${v.aapninger.map((a) => `${a.side === 'utenpaa' ? 'utvendig' : 'innvendig'} ${mm(a.d)}`).join(' / ')}${v.kilde === 'produsent' ? ' (produsentens mål)' : ''}`).join('; ')}. Mål uten merknad er ikke bekreftet av produsenten.`,
    '- Hver adapter har et eget produktark (PDF) med varenummer, måltegning, ferdige mål, montering og bruk. Det er gratis å laste ned fra designeren, også før bestilling.',
    '- Brukes til spon og støv fra trearbeid. Ikke til gnister, varm aske, væske eller trykkluft. Plasten er ikke antistatisk.',
    DEL_SLUTT,
    '',
    '',
  ].join('\n')
  llms = llms.replace('## Produkter i tre', `${del}## Produkter i tre`)
}
await writeFile(LLMS_FILE, llms)
console.log(`[llms] minneskilt ${minneLansert ? 'med' : 'ikke med'} i ${LLMS_FILE}`)
