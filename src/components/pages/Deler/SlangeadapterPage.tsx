import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import Icon from '../../shared/Icon'
import { useAuthContext } from '../../../context/AuthContext'
import { useSEO } from '../../../hooks/useSEO'
import {
  ALLE, begrens, D_MAKS, D_MIN, DELER_LANSERT, endeNavn, ender, fraFlat, GRAM_PER_TIME, MAKS_MM, mm, PASSFORM, PRIS, prisFor, PRISLISTE, STORRELSER, TETTHET,
  erSkjot, GJENGER_LANSERT, retningFor, STIGNING, stigningFor, fraVarenummer, lokkListe, SLANGEADAPTER_STI, STANDARD, STUSS, tilFlat, typeNavn, varenummer, VEGG, VINKEL, RETNING, SIDEUTLOP, vinkelFor,
  type AdapterConfig, type AdapterType, type Ende, type EndeId, type Side,
} from '../../../deler/slangeadapter'
import { finnKjent, KOBLINGER, SLAG, VERKTOY } from '../../../deler/verktoymaal'
import { antallDeler, nokkel } from '../../../deler/bestilling'
import { useBestilling } from '../../../deler/useBestilling'
import { useAdapter } from '../../../deler/useAdapter'
import AdapterViewport from './AdapterViewport'
import BambuKnapp from './BambuKnapp'
import DelKjopModal from './DelKjopModal'
import FilKnapp from './FilKnapp'
import ProduktarkKnapp from './ProduktarkKnapp'
import Utlopsvelger from './Utlopsvelger'
import VerktoyVelger from './VerktoyVelger'

const SITE_URL = 'https://minio.no'
const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

/** Skjøtestykket er en rett adapter med to like ender, og har samme pris og slags varenummer. */
type Valgtype = AdapterType | 'skjot'
const TYPER: Array<{ id: Valgtype; navn: string; tekst: string }> = [
  { id: 'rett', navn: 'Rett', tekst: 'Fra én størrelse til en annen' },
  { id: 'bend', navn: 'Bend', tekst: 'Velg vinkelen selv' },
  { id: 'skjot', navn: 'Skjøt', tekst: 'To like slanger, med stoppkant' },
  { id: 'fordeler', navn: 'Fordeler', tekst: '2 til 5 utløp, plassert som du vil' },
  { id: 'flens', navn: 'Flens', tekst: 'Skrus fast i bord eller kasse' },
]

const SIDER: Array<{ id: Side; navn: string; maal: string }> = [
  { id: 'utenpaa', navn: 'Går utenpå', maal: 'Mål utvendig' },
  { id: 'inni', navn: 'Går inni', maal: 'Mål innvendig' },
  { id: 'gjenger', navn: 'Skrus på slange', maal: 'For slanger med riller' },
]

const prisRad = (id: (typeof PRISLISTE)[number]['id']) => PRISLISTE.find((r) => r.id === id)!.priser[0]

const FAQ = [
  {
    q: 'Kan dere skjøte to like slanger eller koble en slange til en sponkasse?',
    a: 'Ja. Velg Skjøt for å koble to like slanger, med en kant på midten som slangene stopper mot. Velg Flens for et rør på en plate med fire skruehull (4,5 mm), som du skrur fast i et fresebord, et skap eller en sponkasse. Hullet i kassen lager du selv.',
  },
  {
    q: 'Hvordan vet jeg om jeg skal måle utvendig eller innvendig?',
    a: 'Skal adapteren gå utenpå stussen eller slangen, måler du utvendig diameter. Skal den gå inn i stussen eller slangen, måler du innvendig. Bruk skyvelære, og mål to steder: mange stusser er litt ovale eller koniske.',
  },
  {
    q: 'Kan jeg stole på målene for verktøyet mitt?',
    a: 'Bruk dem som utgangspunkt. Samme modell kan ha ulik stuss i ulike årganger og land, og kildene er ikke alltid enige. Mål alltid din egen stuss før du bestiller.',
  },
  {
    q: 'Hva er adapteren laget av?',
    a: `Den 3D-printes i PETG med ${mm(VEGG)} vegg. Det er en seig plast som tåler støt bedre enn vanlig PLA.`,
  },
  {
    q: 'Hva kan den ikke brukes til?',
    a: 'Den er laget for spon og støv fra trearbeid. Ikke bruk den til gnister fra sliping av metall, varm aske, væske eller trykkluft. Plasten er ikke antistatisk.',
  },
  {
    q: 'Hva koster en slangeadapter etter mål?',
    a: `En rett adapter koster fra ${PRISLISTE[0].priser[0]} kr, et bend fra ${PRISLISTE[1].priser[0]} kr, en flens med skruplate fra ${prisRad('flens')} kr og en fordeler fra ${prisRad('fordeler2')} kr. Et skjøtestykke koster det samme som en rett adapter. Prisen følger typen og den største diameteren. Frakt er ${PRIS.fraktLiten} kr for en liten pakke og ${PRIS.fraktStor} kr for en stor. Flere av samme del får ${PRIS.flereRabatt * 100} % rabatt fra og med nummer to.`,
  },
  {
    q: 'Hvilken vinkel kan bendet ha?',
    a: `Du velger selv, grad for grad fra ${VINKEL.min} til ${VINKEL.maks}. Prisen er den samme uansett vinkel.`,
  },
  {
    q: 'Hvordan kan utløpene på en fordeler plasseres?',
    a: 'Du velger fra 2 til 5 utløp: ett på toppen og opptil fire rundt siden. Hvert sideutløp kan peke rett fremover som på et eksosrør, på skrå eller rett ut. Løpene går ut i 45 grader og svinger i en myk bue, så luften ikke møter brå hjørner. Steng utløpene du ikke bruker med blindlokk, så beholder du suget.',
  },
  {
    q: 'Kan jeg bestille flere ulike adaptere samtidig?',
    a: 'Ja. Trykk «Legg til» for hver adapter du har laget, og betal for alt til slutt. Du betaler én frakt for hele bestillingen.',
  },
  {
    q: 'Hva om adapteren ikke passer?',
    a: 'Stemmer ikke adapteren med målene du oppga, lager vi en ny uten kostnad. Er det målet som var feil, kan du ikke angre kjøpet, fordi adapteren er laget spesielt til deg. Mål derfor nøye.',
  },
  {
    q: 'Følger det med dokumentasjon?',
    a: 'Ja. Hver adapter har et eget produktark (PDF) med varenummer, måltegning, ferdige mål, montering og hva den kan brukes til. Du kan laste det ned gratis før du bestiller, og det ligger klart på kvitteringssiden når du har betalt.',
  },
  {
    q: 'Hvordan betaler jeg?',
    a: 'Med kort, Apple Pay eller Google Pay når du bestiller. Du trenger ikke lage konto. Vi sender bare i Norge.',
  },
]

const PRIS_FRA = Math.min(...PRISLISTE.flatMap((r) => r.priser))
const PRIS_TIL = Math.max(...PRISLISTE.flatMap((r) => r.priser))

const MAALING = [
  ['Finn ut hva som skal inn i hva', 'Skal adapteren gå utenpå stussen, trenger du det utvendige målet. Skal den inn i stussen, trenger du det innvendige.'],
  ['Mål med skyvelære', 'Mål i millimeter, med én desimal. Mål to steder på tvers av hverandre, for mange stusser er litt ovale. Bruk det største utvendige målet, eller det minste innvendige.'],
  ['Skriv inn målet slik det er', 'Ikke legg til klaring selv. Den legger vi på, ut fra passformen du velger.'],
]

const JSONLD = [
  {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${SITE_URL}${SLANGEADAPTER_STI}#product`,
    name: 'Slangeadapter til støvavsug etter mål',
    description: `Rett adapter, bend, skjøtestykke, fordeler med 2 til 5 utløp eller flens med skruplate, 3D-printet i PETG etter kundens mål. ${D_MIN}–${D_MAKS} mm.`,
    url: `${SITE_URL}${SLANGEADAPTER_STI}`,
    category: 'Tilbehør til støvavsug',
    material: 'PETG',
    brand: { '@type': 'Brand', name: 'Minio' },
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'NOK',
      lowPrice: PRIS_FRA,
      highPrice: PRIS_TIL,
      offerCount: PRISLISTE.length * STORRELSER.length,
      availability: 'https://schema.org/MadeToOrder',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': `${SITE_URL}/#business` },
      eligibleRegion: { '@type': 'Country', name: 'NO' },
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    inLanguage: 'nb-NO',
    name: 'Slik måler du til en slangeadapter',
    step: MAALING.map(([name, text], i) => ({ '@type': 'HowToStep', position: i + 1, name, text })),
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: 'nb-NO',
    mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  },
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Slangeadapter', item: `${SITE_URL}${SLANGEADAPTER_STI}` },
    ],
  },
]

/** Skisse av hvor skyvelæret skal stå. Den mørke ringen er kundens del. */
function MaalSkisse({ side }: { side: Side }) {
  if (side === 'gjenger') {
    return (
      <svg viewBox="0 0 64 56" width="64" height="56" aria-hidden="true">
        <path d="M14 6V50M50 6V50" stroke="var(--d-faint)" strokeWidth="5" />
        <path d="M20 8L44 16M20 18L44 26M20 28L44 36M20 38L44 46" stroke="var(--d-accent)" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    )
  }
  const r = side === 'utenpaa' ? 19 : 13
  return (
    <svg viewBox="0 0 64 56" width="64" height="56" aria-hidden="true">
      <circle cx="32" cy="24" r="16" fill="none" stroke="var(--d-faint)" strokeWidth="6" />
      <g stroke="var(--d-accent)" strokeWidth="1.6" fill="none" strokeLinecap="round">
        <path d={`M${32 - r} 24V50M${32 + r} 24V50`} />
        <path d={`M${32 - r} 50H${32 + r}M${36 - r} 47.5L${32 - r} 50L${36 - r} 52.5M${28 + r} 47.5L${32 + r} 50L${28 + r} 52.5`} />
      </g>
    </svg>
  )
}

/** Tallfelt som tåler komma og halvskrevne tall, og retter seg når man er ferdig. */
function Tallfelt({ id, navn, verdi, min, maks, steg, enhet = 'mm', onEndre }: { enhet?: 'mm' | 'grader'; id: string; navn: string; verdi: number; min: number; maks: number; steg: number; onEndre: (d: number) => void }) {
  const [tekst, settTekst] = useState<string | null>(null)
  const les = (t: string) => Number(t.replace(',', '.'))
  const gyldig = (n: number) => Number.isFinite(n) && n >= min && n <= maks
  const rund = (n: number) => (enhet === 'grader' ? Math.round(n) : Math.round(n * 10) / 10)
  const ugyldig = tekst !== null && !gyldig(les(tekst))
  return (
    <div>
      <Tallrad>
        <label htmlFor={id}>{navn}</label>
        <span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={ugyldig}
            aria-describedby={ugyldig ? `${id}-feil` : undefined}
            value={tekst ?? String(verdi).replace('.', ',')}
            onChange={(e) => {
              settTekst(e.target.value)
              const n = les(e.target.value)
              if (e.target.value.trim() && gyldig(n)) onEndre(rund(n))
            }}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              const n = les(tekst ?? '')
              if (tekst?.trim() && Number.isFinite(n)) onEndre(rund(begrens(n, min, maks)))
              settTekst(null)
            }}
          />
          {enhet}
        </span>
      </Tallrad>
      <input
        type="range"
        aria-label={`Juster ${navn.toLowerCase()}`}
        min={min}
        max={maks}
        step={steg}
        value={verdi}
        onChange={(e) => { settTekst(null); onEndre(Number(e.target.value)) }}
      />
      {ugyldig && <Feiltekst id={`${id}-feil`}>Skriv et tall mellom {min} og {maks} {enhet}.</Feiltekst>}
    </div>
  )
}

export default function SlangeadapterPage() {
  const { isAdmin } = useAuthContext()
  const [params, settParams] = useSearchParams()
  const [config, settConfig] = useState<AdapterConfig>(() => fraVarenummer(params.get('nr') ?? '') ?? fraFlat(Object.fromEntries(params)))
  const [endret, settEndret] = useState(false)
  const [valgtEnde, settValgtEnde] = useState<EndeId>('a')
  const [kobling, settKobling] = useState<string | null>(null)
  // Økes når hele adapteren byttes ut, så feltene starter på nytt med de nye valgene.
  const [utgave, settUtgave] = useState(0)
  const [snitt, settSnitt] = useState(false)
  const [sokNr, settSokNr] = useState('')
  const [nrFeil, settNrFeil] = useState(false)
  const [kurv, settKurv] = useBestilling()
  // Tilbake fra en avbrutt betaling med flere typer: vis bestillingen igjen.
  const [bestiller, settBestiller] = useState(() => params.has('bestilling') && kurv.length > 0)
  // Adapteren i bestillingen som er åpnet for endring.
  const [endrer, settEndrer] = useState<number | null>(null)
  const { modell, feil } = useAdapter(config)

  const iBruk = ender(config)
  // Færre utløp kan ha fjernet enden som var valgt.
  const aktiv = iBruk.includes(valgtEnde) ? valgtEnde : 'a'

  const sett = (e: Partial<AdapterConfig>) => { settEndret(true); settConfig((c) => ({ ...c, ...e })) }
  const byttUt = (c: Partial<AdapterConfig>, k: string | null) => { sett(c); settKobling(k); settUtgave((n) => n + 1) }
  const type: Valgtype = erSkjot(config) ? 'skjot' : config.type
  const velgType = (id: Valgtype) => {
    if (id === type) return
    // Begge endene går inn i slangen, så den kan tres på til den stopper mot kanten.
    if (id === 'skjot') byttUt({ type: 'rett', a: { ...config.a, side: 'inni', navn: '' }, b: { ...config.b, d: config.a.d, side: 'inni', navn: '' } }, null)
    else if (type === 'skjot') byttUt({ type: id, a: STANDARD.a, b: STANDARD.b }, null)
    else sett({ type: id })
  }
  const visEnde = (id: EndeId) => {
    settValgtEnde(id)
    document.getElementById(`ende-${id}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const settEnde = (id: EndeId, e: Partial<Ende>) => { settEndret(true); settConfig((c) => ({ ...c, [id]: { ...c[id], ...e } })) }

  // Valgene ligger i adressen, så de overlever oppfrisking og kan deles.
  useEffect(() => {
    if (!endret) return
    const t = setTimeout(
      () => settParams(Object.fromEntries(Object.entries(tilFlat(config)).map(([k, v]) => [k, String(v)])), { replace: true, preventScrollReset: true }),
      300,
    )
    return () => clearTimeout(t)
  }, [config, endret, settParams])

  useSEO({
    title: 'Slangeadapter til støvavsug – laget etter mål | Minio',
    description: `Passer ikke slangen til sagen? Skriv inn målene og få en adapter som passer, fra ${PRIS_FRA} kr. Rett, bend, skjøt, flens eller fordeler. Makita, Festool, DeWalt, Bosch og flere.`,
    keywords: 'slangeadapter, støvavsug adapter, overgang støvsuger sag, adapter avsug, overgang Makita til Festool, sponavsug adapter, bend støvavsug, fordeler støvavsug, skjøtestykke slange, slangeflens, blindlokk',
    noindex: !DELER_LANSERT,
    jsonLd: JSONLD,
  })

  const pris = prisFor(config)
  const gram = ((modell?.volum ?? 0) / 1000) * TETTHET
  const maal = modell ? `${modell.maal.map((m) => Math.ceil(m)).join(' × ')} mm` : ''
  const etiketter = useMemo(
    () => Object.fromEntries(ender(config).map((id) => [id, `${config.type === 'fordeler' ? endeNavn(config, id).replace('Side ', '') : config[id].navn || endeNavn(config, id)} · ${mm(config[id].d)}`])),
    [config],
  )
  const kanBestille = Boolean(modell?.passer) && !feil
  const iKurven = kurv.some((k) => nokkel(k) === nokkel(config))
  const leggTil = () => settKurv([...kurv, config])
  const lagreEndring = () => {
    settKurv(kurv.map((k, i) => (i === endrer ? config : k)))
    settEndrer(null)
    settBestiller(true)
  }
  const nyType = () => {
    if (kurv.length === 0) leggTil()
    settBestiller(false)
    document.getElementById('type')?.scrollIntoView({ block: 'center' })
  }

  return (
    <Side_>
      <Navbar />
      <main id="main-content">
        <Topp>
          <h1>Slangeadapter som passer</h1>
          <p>Kobler støvsugeren til sagen eller fresen, også når merkene ikke passer sammen. Laget etter dine mål, fra {kr(PRIS_FRA)}.</p>
        </Topp>

        <Koblinger aria-labelledby="koblinger-tittel">
          <h2 id="koblinger-tittel">Koble sammen ulike merker</h2>
          <ul>
            {KOBLINGER.map((k) => (
              <li key={k.id}>
                <button type="button" aria-pressed={kobling === k.id} onClick={() => byttUt(k.config, k.id)}>
                  <b>{k.fra}</b>
                  <span>{k.slag} til {k.til} · {k.config.type === 'fordeler' ? `${ALLE.filter((id) => id !== 'a' && k.config[id]?.paa).length} utløp` : k.config.type === 'bend' ? `bend ${k.config.vinkel}°` : 'rett'}</span>
                </button>
              </li>
            ))}
          </ul>
          {kobling && <p role="status">Målene er et utgangspunkt. Mål alle endene før du bestiller.</p>}
        </Koblinger>

        <Verksted>
          <Visning>
            <Lerret aria-label="3D-modell av adapteren">
              <AdapterViewport
                modell={modell}
                snitt={snitt}
                etiketter={etiketter}
                aktiv={aktiv}
                onVelg={visEnde}
                diametre={Object.fromEntries(ALLE.map((id) => [id, config[id].d])) as Record<EndeId, number>}
                onDiameter={(id, d) => { settValgtEnde(id); settEnde(id, { d }) }}
              />
              {!modell && !feil && <Melding role="status"><Icon name="faSpinner" spin /> Laster 3D …</Melding>}
              {feil && <Melding role="alert">Kunne ikke vise adapteren. Last siden på nytt, eller <Link to="/kontakt?subject=Slangeadapter">send oss målene</Link>.</Melding>}
            </Lerret>
            <Visningsbunn>
              <span>{maal && `Ytre mål ${maal}`}<br />Varenr. <Nr>{varenummer(config)}</Nr></span>
              <Knapper>
                {isAdmin && modell && <BambuKnapp deler={[config]} />}
                <Bryter type="button" aria-pressed={snitt} onClick={() => settSnitt((s) => !s)}>Se innsiden</Bryter>
              </Knapper>
            </Visningsbunn>
          </Visning>

          <Panel>
            <section>
              <h2 id="type">Type</h2>
              <Typer>
                {TYPER.map((t) => (
                  <Typeknapp key={t.id} type="button" aria-pressed={type === t.id} onClick={() => velgType(t.id)}>
                    <b>{t.navn}</b>
                    <span>{t.tekst}</span>
                  </Typeknapp>
                ))}
              </Typer>
              {config.type === 'bend' && (
                <Vinkelvalg>
                  <Tallfelt key={utgave} id="vinkel" navn="Vinkel" enhet="grader" verdi={config.vinkel} min={VINKEL.min} maks={VINKEL.maks} steg={1} onEndre={(v) => sett({ vinkel: v })} />
                  <Segment role="group" aria-label="Vanlige vinkler">
                    {[30, 45, 60, 90].map((v) => (
                      <button key={v} type="button" aria-pressed={config.vinkel === v} onClick={() => sett({ vinkel: v })}>{v}°</button>
                    ))}
                  </Segment>
                  <Hjelp>Hvor mye adapteren svinger. 90 grader er et rett hjørne.</Hjelp>
                </Vinkelvalg>
              )}
              {config.type === 'fordeler' && (
                <Utlopsvelger config={config} onEndre={sett} onVelg={settValgtEnde} />
              )}
            </section>

            <section>
              <h2>Mål</h2>
              <Ender>
                {iBruk.map((id) => {
                  const ende = config[id]
                  return (
                    <fieldset key={`${id}-${utgave}`} id={`ende-${id}`} onFocus={() => settValgtEnde(id)} data-aktiv={aktiv === id}>
                      <legend>{endeNavn(config, id)}</legend>
                      <VerktoyVelger navn={ende.navn} onVelg={(e) => settEnde(id, e)} />
                      <Tallfelt id={`diameter-${id}`} navn="Diameter" verdi={ende.d} min={D_MIN} maks={D_MAKS} steg={0.5} onEndre={(d) => settEnde(id, { d })} />
                      <Sider role="group" aria-label="Hvordan adapteren skal sitte">
                        {SIDER.filter((s) => s.id !== 'gjenger' || GJENGER_LANSERT || isAdmin || ende.side === 'gjenger').map((s) => (
                          <button key={s.id} type="button" aria-pressed={ende.side === s.id} onClick={() => settEnde(id, { side: s.id, ...(s.id === 'gjenger' && { lokk: false }), ...finnKjent(ende.navn)?.aapninger.find((a) => a.side === s.id) })}>
                            <MaalSkisse side={s.id} />
                            <span><b>{s.navn}</b>{s.maal}</span>
                          </button>
                        ))}
                      </Sider>
                      {ende.side === 'gjenger' && (
                        <Gjenger>
                          <p>Mål diameteren utenpå rillene. Mål så fra toppen av én rille til den tiende etter, og del på 10.</p>
                          <Tallfelt id={`stigning-${id}`} navn="Mellom rillene" verdi={stigningFor(ende)} min={STIGNING.min} maks={STIGNING.maks} steg={0.1} onEndre={(n) => settEnde(id, { stigning: n })} />
                          <p>Hold slangen loddrett. Hvilken vei stiger rillene?</p>
                          <Segment role="group" aria-label="Hvilken vei rillene stiger">
                            {([['venstre', 'Mot venstre'], ['hoyre', 'Mot høyre']] as const).map(([r, navn]) => (
                              <button key={r} type="button" aria-pressed={retningFor(ende) === r} onClick={() => settEnde(id, { retning: r })}>{navn}</button>
                            ))}
                          </Segment>
                        </Gjenger>
                      )}
                      {config.type === 'fordeler' && SIDEUTLOP.includes(id) && (
                        <Gjenger>
                          <Tallfelt id={`retning-${id}`} navn="Retning" enhet="grader" verdi={vinkelFor(ende)} min={RETNING.min} maks={RETNING.maks} steg={1} onEndre={(v) => settEnde(id, { vinkel: v })} />
                          <p>0 er rett fremover, 90 er rett ut til siden.</p>
                        </Gjenger>
                      )}
                      {config.type === 'fordeler' && id !== 'a' && ende.side !== 'gjenger' && (
                        <Kryss>
                          <input type="checkbox" checked={ende.lokk} onChange={(e) => settEnde(id, { lokk: e.target.checked })} />
                          <span>Ta med blindlokk</span>
                        </Kryss>
                      )}
                    </fieldset>
                  )
                })}
              </Ender>
            </section>

            <section>
              <h2>Passform</h2>
              <Segment role="group" aria-label="Passform">
                {(Object.keys(PASSFORM) as Array<keyof typeof PASSFORM>).map((p) => (
                  <button key={p} type="button" aria-pressed={config.passform === p} onClick={() => sett({ passform: p })}>{PASSFORM[p].navn}</button>
                ))}
              </Segment>
              <Hjelp>{PASSFORM[config.passform].tekst}. Stussene er {STUSS} mm lange og svakt koniske, så de går lett på og strammer underveis.</Hjelp>
            </section>

            <section>
              <h2>Antall</h2>
              <Teller>
                <button type="button" aria-label="Færre" disabled={config.antall <= 1} onClick={() => sett({ antall: config.antall - 1 })}><Icon name="faMinus" /></button>
                <output aria-live="polite">{config.antall}</output>
                <button type="button" aria-label="Flere" disabled={config.antall >= 20} onClick={() => sett({ antall: config.antall + 1 })}><Icon name="faPlus" /></button>
              </Teller>
            </section>

            {isAdmin && modell && (
              <Admin>
                <h2>Verksted</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const c = fraVarenummer(sokNr)
                    settNrFeil(!c)
                    if (c) { byttUt(c, null); settSokNr('') }
                  }}
                >
                  <input aria-label="Åpne varenummer" placeholder={varenummer(STANDARD)} value={sokNr} aria-invalid={nrFeil} onChange={(e) => { settSokNr(e.target.value); settNrFeil(false) }} />
                  <button type="submit">Åpne</button>
                </form>
                {nrFeil && <Feiltekst role="alert">Finner ingen adapter med det nummeret. Det skal se ut som {varenummer(STANDARD)}.</Feiltekst>}
                <p>{typeNavn(config)} · ca. {Math.round(gram)} g · {(gram / GRAM_PER_TIME + 0.2).toFixed(1).replace('.', ',')} t per stk. Skriv ut i PETG: adapteren i svart, blindlokk i grønt. {modell.merket ? 'Varenummeret er gravert i delene.' : 'Varenummeret fikk ikke plass på alle delene – merk dem selv.'}</p>
                <FilKnapp navn="Last ned passprøve" lag={async () => (await import('../../../deler/bambu')).lagPassprove(config)} />
                <p>Tre korte ringer for hvert mål: S stram, N normal, L løs. Prøv dem på slangen og maskinen før du skriver ut hele adapteren.</p>
                <p>I fila: {[{ nr: varenummer(config), antall: config.antall }, ...lokkListe(config)].map((d) => `${d.antall} × ${d.nr}`).join(', ')}</p>
              </Admin>
            )}

            <section>
              <h2>Produktark</h2>
              <ProduktarkKnapp deler={[config]} sperret={!kanBestille} />
              <Hjelp>Tegning med mål, montering og bruk for akkurat denne adapteren. Gratis, også før du bestiller.</Hjelp>
            </section>

            <Bunn>
              {modell && !modell.passer && (
                <Advarsel role="alert">
                  Denne blir {maal}. Vi kan lage deler opptil {MAKS_MM} mm. Velg mindre mål, færre utløp eller en rett adapter.
                </Advarsel>
              )}
              <div>
                <Pris>
                  <b>{kr(pris.varer)}</b>
                  <span>{kurv.length > 0 ? 'for denne' : `+ ${kr(pris.frakt)} frakt`}</span>
                </Pris>
                <Knapper>
                  {endrer !== null ? (
                    <>
                      <Leggtil type="button" onClick={() => { settEndrer(null); settBestiller(true) }}>Avbryt</Leggtil>
                      <Bestill type="button" disabled={!kanBestille} onClick={lagreEndring}>Lagre</Bestill>
                    </>
                  ) : (
                    <>
                      <Leggtil type="button" disabled={!kanBestille || iKurven} onClick={leggTil}>{iKurven ? 'Lagt til' : 'Legg til'}</Leggtil>
                      {kurv.length > 0
                        ? <Bestill type="button" onClick={() => settBestiller(true)}>Til betaling ({antallDeler(kurv)})</Bestill>
                        : <Bestill type="button" disabled={!kanBestille} onClick={() => settBestiller(true)}>Kjøp</Bestill>}
                    </>
                  )}
                </Knapper>
              </div>
            </Bunn>
          </Panel>
        </Verksted>

        <Fakta>
          <h2>Slik måler du</h2>
          <ol>
            {MAALING.map(([tittel, tekst]) => <li key={tittel}><b>{tittel}</b>{tekst}</li>)}
          </ol>

          <h2>Priser</h2>
          <p>Prisen følger typen og den største diameteren. Blindlokk koster {kr(PRIS.lokk)} per stk. Bestiller du flere av samme del, får du {PRIS.flereRabatt * 100} % rabatt fra og med nummer to. Frakt med Posten er {kr(PRIS.fraktLiten)} eller {kr(PRIS.fraktStor)}, etter størrelsen på pakken.</p>
          <Tabell tabIndex={0} role="region" aria-label="Prisliste">
            <table>
              <thead><tr><th scope="col">Type</th>{STORRELSER.map((s) => <th key={s} scope="col">Opptil {s} mm</th>)}</tr></thead>
              <tbody>
                {PRISLISTE.map((r) => <tr key={r.id}><th scope="row">{r.navn}</th>{r.priser.map((p, i) => <td key={STORRELSER[i]}>{kr(p)}</td>)}</tr>)}
              </tbody>
            </table>
          </Tabell>

          <h2>Mål på avsuget på vanlig verktøy</h2>
          <p>Bruk målene som utgangspunkt, og mål din egen stuss før du bestiller. Der produsenten ikke oppgir målet på stussen, kommer tallet fra databaser over støvavsug.</p>
          <Tabell tabIndex={0} role="region" aria-label="Mål på avsuget på vanlig verktøy">
            <table>
              <thead><tr><th scope="col">Verktøy</th><th scope="col">Type</th><th scope="col">Stuss</th><th scope="col">Kilde</th></tr></thead>
              <tbody>
                {VERKTOY.filter((v) => v.aapninger.length > 0).map((v) => (
                  <tr key={`${v.slag}-${v.merke}-${v.modell}`}>
                    <th scope="row">{v.merke} {v.modell}</th>
                    <td>{SLAG[v.slag]}</td>
                    <td>{v.aapninger.map((a) => `${a.side === 'utenpaa' ? 'utvendig' : 'innvendig'} ${mm(a.d)}`).join(', ')}</td>
                    <td>{v.kilde === 'produsent' ? 'Produsenten' : 'Ikke bekreftet'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Tabell>
        </Fakta>

        <Sporsmal>
          <h2>Før du bestiller</h2>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}<Icon name="faChevronDown" /></summary>
              <p>{f.a}</p>
            </details>
          ))}
        </Sporsmal>
      </main>
      <Footer />
      {bestiller && (
        <DelKjopModal
          deler={kurv.length > 0 ? kurv : [config]}
          onEndre={(d) => (kurv.length > 0 ? settKurv(d) : sett({ antall: d[0].antall }))}
          onRediger={(i) => {
            if (kurv.length > 0) { byttUt(kurv[i], null); settEndrer(i) }
            settBestiller(false)
          }}
          onTaMed={kurv.length > 0 && endret && !iKurven && kanBestille ? leggTil : undefined}
          onFlere={nyType}
          onClose={() => settBestiller(false)}
        />
      )}
    </Side_>
  )
}

// Samme studiofarger som designverktøyet (`--d-*` i DesignerPage).
const Side_ = styled.div`
  --d-bg: #f3f4f6;
  --d-surface: #ffffff;
  --d-sunken: #f1f2f5;
  --d-line: rgba(20, 24, 32, 0.07);
  --d-line-strong: rgba(20, 24, 32, 0.13);
  --d-ink: #1f2329;
  --d-ink-2: #3a3f47;
  --d-muted: #646b77;
  --d-faint: #9ca3af;
  --d-accent: #bf4b1c;
  --d-accent-hover: #a23f17;
  --d-accent-soft: #fdeee6;
  --d-accent-ink: #8a3410;
  --d-ring: 0 0 0 3px rgba(191, 75, 28, 0.25);
  --d-chip: 0 1px 2px rgba(16, 24, 40, 0.08), 0 2px 8px rgba(16, 24, 40, 0.06);
  background: var(--d-bg);
  color: var(--d-ink);

  /* :where() holder spesifisiteten nede, så hver knapp kan sette egen størrelse. */
  :where(main button) { font: inherit; color: inherit; cursor: pointer; }
  main button:focus-visible, main input:focus-visible, main select:focus-visible, main summary:focus-visible { outline: none; box-shadow: var(--d-ring); }
  :where(main button:disabled) { cursor: not-allowed; }
  main h2 { margin: 0 0 0.7rem; font-size: 1rem; font-weight: 600; letter-spacing: -0.01em; color: var(--d-ink); }
`

const Topp = styled.header`
  max-width: 1280px;
  margin: 0 auto;
  padding: 7rem 2rem 1.75rem;
  h1 { margin: 0 0 0.5rem; font-size: clamp(1.8rem, 4vw, 2.7rem); font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; color: var(--d-ink); }
  p { margin: 0; font-size: 1.05rem; line-height: 1.5; color: var(--d-muted); }
  @media (max-width: 900px) { padding: 5.5rem 1rem 1rem; }
`

const Koblinger = styled.section`
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 2rem 1.5rem;
  ul { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
  button {
    display: grid;
    gap: 0.15rem;
    width: 100%;
    height: 100%;
    align-content: start;
    padding: 0.8rem 1rem;
    border: 1px solid transparent;
    border-radius: 16px;
    background: var(--d-surface);
    text-align: left;
  }
  button:hover { border-color: var(--d-line-strong); }
  button[aria-pressed='true'] { border-color: var(--d-accent); background: var(--d-accent-soft); }
  b { font-size: 0.9rem; font-weight: 600; }
  span { font-size: 0.8rem; color: var(--d-muted); }
  p { margin: 0.7rem 0 0; font-size: 0.86rem; color: var(--d-ink-2); }
  @media (max-width: 900px) {
    padding: 0 0 1rem;
    h2, p { padding: 0 1rem; }
    ul { display: flex; overflow-x: auto; padding: 0 1rem 0.25rem; scroll-snap-type: x proximity; scroll-padding: 1rem; }
    li { flex: 0 0 210px; scroll-snap-align: start; }
  }
`

const Verksted = styled.div`
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 2rem 4rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 420px;
  gap: 1.5rem;
  align-items: start;
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); gap: 0; padding: 0 0 2.5rem; }
`

const Visning = styled.div`
  position: sticky;
  top: 5.5rem;
  border-radius: 26px;
  background: linear-gradient(#fbfbfc, #e9ebef);
  overflow: hidden;
  z-index: 2;
  @media (max-width: 900px) { top: 4.75rem; border-radius: 0; box-shadow: 0 1px 0 var(--d-line-strong); }
`

const Lerret = styled.div`
  position: relative;
  height: min(640px, calc(100vh - 18.5rem));
  min-height: 380px;
  @media (max-width: 900px) { height: 29vh; min-height: 210px; }
`

const Melding = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  grid-auto-flow: column;
  gap: 0.5rem;
  padding: 2rem;
  text-align: center;
  color: var(--d-muted);
  a { color: var(--d-accent); }
`

const Visningsbunn = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.7rem 1rem;
  font-size: 0.84rem;
  color: var(--d-muted);
  font-variant-numeric: tabular-nums;
`

/** Kan markeres og kopieres, men brytes ikke midt i. */
const Nr = styled.b`
  font-weight: 600;
  color: var(--d-ink-2);
  overflow-wrap: anywhere;
  user-select: all;
`

const Bryter = styled.button`
  min-height: 38px;
  padding: 0 0.95rem;
  border: 1px solid var(--d-line-strong);
  border-radius: 999px;
  background: var(--d-surface);
  font-size: 0.84rem;
  white-space: nowrap;
  &[aria-pressed='true'] { background: var(--d-accent-soft); border-color: var(--d-accent); color: var(--d-accent-ink); }
`

const Panel = styled.div`
  display: grid;
  gap: 1.75rem;
  padding: 1.5rem;
  border-radius: 26px;
  background: var(--d-surface);
  min-width: 0;
  section { min-width: 0; }
  input[type='range'] { width: 100%; height: 28px; margin: 0.35rem 0 0; accent-color: var(--d-accent); cursor: pointer; }
  @media (max-width: 900px) { border-radius: 0; padding: 1.5rem 1rem; }
`

const Typer = styled.div`
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.5rem;
  /* Tre øverst og to bredere under. */
  > * { grid-column: span 2; }
  > :nth-child(n + 4) { grid-column: span 3; }
`

const Typeknapp = styled.button`
  display: grid;
  align-content: start;
  gap: 0.25rem;
  padding: 0.8rem;
  border: 1px solid var(--d-line-strong);
  border-radius: 16px;
  background: var(--d-surface);
  text-align: left;
  b { font-size: 0.95rem; font-weight: 600; }
  span { font-size: 0.77rem; line-height: 1.35; color: var(--d-muted); }
  &[aria-pressed='true'] { border-color: var(--d-accent); background: var(--d-accent-soft); }
  &[aria-pressed='true'] span { color: var(--d-accent-ink); }
`

const Segment = styled.div`
  display: flex;
  gap: 3px;
  padding: 3px;
  border-radius: 14px;
  background: var(--d-sunken);
  ${Typer} + & { margin-top: 0.6rem; }
  button {
    flex: 1 1 auto;
    min-height: 40px;
    padding: 0 0.5rem;
    border: none;
    border-radius: 11px;
    background: transparent;
    font-size: 0.86rem;
    color: var(--d-ink-2);
  }
  button[aria-pressed='true'] { background: var(--d-surface); color: var(--d-ink); font-weight: 600; box-shadow: var(--d-chip); }
`

/** Alle endene vises samtidig, så ingen trenger å lete etter den andre. */
const Ender = styled.div`
  display: grid;
  gap: 0.75rem;
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 1rem;
    border: 1px solid var(--d-line-strong);
    border-radius: 18px;
    scroll-margin-top: 6.5rem;
    transition: border-color 0.2s;
  }
  fieldset[data-aktiv='true'] { border-color: var(--d-accent); }
  /* float: tittelen skal stå inne i kortet, ikke på kantlinja. */
  legend { float: left; width: 100%; padding: 0; margin-bottom: 0.6rem; font-size: 0.95rem; font-weight: 600; }
  legend + * { clear: both; }
  @media (max-width: 900px) { fieldset { scroll-margin-top: calc(max(29vh, 210px) + 9rem); } }
`

const Sider = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
  margin-top: 0.6rem;
  button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.5rem;
    border: 1px solid var(--d-line-strong);
    border-radius: 14px;
    background: var(--d-surface);
    text-align: left;
    font-size: 0.78rem;
    color: var(--d-muted);
  }
  /* Tredje valg får hele bredden. */
  button:nth-child(3) { grid-column: 1 / -1; }
  svg { flex-shrink: 0; width: 40px; height: 36px; }
  b { display: block; font-size: 0.88rem; font-weight: 600; color: var(--d-ink); }
  button[aria-pressed='true'] { border-color: var(--d-accent); background: var(--d-accent-soft); color: var(--d-accent-ink); }
`

const Gjenger = styled.div`
  display: grid;
  gap: 0.5rem;
  margin-top: 0.8rem;
  p { margin: 0; font-size: 0.86rem; line-height: 1.45; color: var(--d-ink-2); }
`

const Tallrad = styled.div`
  /* Ikke bak den faste bestillingslinja når man tabber seg hit. */
  input { scroll-margin-block: 7rem; }
  display: flex;
  align-items: center;
  justify-content: space-between;
  label { font-size: 0.92rem; }
  span { display: flex; align-items: center; gap: 0.5rem; color: var(--d-muted); font-size: 0.9rem; }
  input {
    width: 92px;
    height: 44px;
    padding: 0 0.75rem;
    border: 1px solid var(--d-line-strong);
    border-radius: 12px;
    background: var(--d-surface);
    color: var(--d-ink);
    font: inherit;
    font-size: 1.05rem;
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  input[aria-invalid='true'] { border-color: #c0392b; }
`

const Feiltekst = styled.p`
  margin: 0.3rem 0 0;
  font-size: 0.82rem;
  color: #b23b2e;
`

const Kryss = styled.label`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 44px;
  margin-top: 0.4rem;
  font-size: 0.9rem;
  cursor: pointer;
  input { width: 18px; height: 18px; margin: 0; accent-color: var(--d-accent); }
`

const Vinkelvalg = styled.div`
  margin-top: 1rem;
`

const Hjelp = styled.p`
  margin: 0.55rem 0 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--d-muted);
`

const Teller = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  padding: 3px;
  border-radius: 14px;
  background: var(--d-sunken);
  button { width: 40px; height: 40px; border: none; border-radius: 11px; background: var(--d-surface); box-shadow: var(--d-chip); font-size: 0.75rem; }
  button:disabled { opacity: 0.4; box-shadow: none; }
  output { font-weight: 600; font-variant-numeric: tabular-nums; }
`

/** Pris og knapp er alltid synlige mens man velger. */
const Bunn = styled.div`
  position: sticky;
  bottom: 0;
  z-index: 1;
  margin: 0 -1.5rem -1.5rem;
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--d-line-strong);
  border-radius: 0 0 26px 26px;
  background: var(--d-surface);
  > div { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  @media (max-width: 900px) {
    margin: 0 -1rem -1.5rem;
    padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
    border-radius: 0;
  }
`

const Advarsel = styled.p`
  margin: 0 0 0.8rem;
  padding: 0.8rem 0.95rem;
  border-radius: 12px;
  background: #fbf0d9;
  color: #7a4e05;
  font-size: 0.86rem;
  line-height: 1.5;
`

const Pris = styled.div`
  display: grid;
  b { font-size: 1.5rem; line-height: 1.2; font-weight: 600; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
  span { font-size: 0.8rem; color: var(--d-muted); }
`

const Bestill = styled.button`
  height: 50px;
  padding: 0 1.4rem;
  border: none;
  border-radius: 16px;
  background: var(--d-accent);
  color: #fff;
  font-weight: 600;
  &:hover:not(:disabled) { background: var(--d-accent-hover); }
  &:disabled { opacity: 0.45; }
`

const Leggtil = styled.button`
  height: 50px;
  padding: 0 1rem;
  border: 1px solid var(--d-line-strong);
  border-radius: 16px;
  background: var(--d-surface);
  font-weight: 600;
  &:hover:not(:disabled) { border-color: var(--d-accent); }
  &:disabled { color: var(--d-muted); }
`

const Admin = styled.section`
  padding: 1rem;
  border-radius: 16px;
  background: var(--d-sunken);
  p { margin: 0 0 0.8rem; font-size: 0.84rem; line-height: 1.5; color: var(--d-ink-2); }
  form { display: flex; gap: 0.5rem; margin-bottom: 0.8rem; }
  form input { flex: 1; min-width: 0; height: 40px; padding: 0 0.8rem; border: 1px solid var(--d-line-strong); border-radius: 12px; background: var(--d-surface); color: var(--d-ink); font: inherit; font-size: 0.88rem; }
  button { min-height: 40px; padding: 0 0.9rem; border: 1px solid var(--d-line-strong); border-radius: 12px; background: var(--d-surface); font-size: 0.84rem; }
`

const Knapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
`

const Fakta = styled.section`
  max-width: 920px;
  margin: 0 auto;
  padding: 1rem 1rem 2.5rem;
  /* && slår sidens felles overskriftsstil. */
  && h2 { margin: 2.75rem 0 0.8rem; font-size: 1.5rem; letter-spacing: -0.02em; }
  > p { max-width: 68ch; margin: 0 0 1.1rem; line-height: 1.65; color: var(--d-ink-2); }
  ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 1.5rem; margin: 0; padding: 0; list-style: none; counter-reset: steg; }
  li { counter-increment: steg; line-height: 1.6; color: var(--d-ink-2); }
  li b { display: block; margin-bottom: 0.25rem; font-weight: 600; color: var(--d-ink); }
  li b::before { content: counter(steg) '. '; }
`

const Tabell = styled.div`
  overflow-x: auto;
  border-radius: 18px;
  background: var(--d-surface);
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  th, td { padding: 0.75rem 1rem; text-align: left; white-space: nowrap; }
  thead th { font-size: 0.8rem; font-weight: 500; color: var(--d-muted); }
  tbody th { font-weight: 600; }
  tbody tr { border-top: 1px solid var(--d-line); }
`

const Sporsmal = styled.section`
  max-width: 760px;
  margin: 0 auto;
  padding: 1rem 1rem 5rem;
  && h2 { font-size: 1.5rem; letter-spacing: -0.02em; }
  details { border-top: 1px solid var(--d-line-strong); }
  summary { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.05rem 0; font-weight: 500; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary svg { font-size: 0.75rem; color: var(--d-muted); transition: transform 0.2s; }
  details[open] summary svg { transform: rotate(180deg); }
  details p { margin: 0 0 1.2rem; line-height: 1.65; color: var(--d-ink-2); }
`
