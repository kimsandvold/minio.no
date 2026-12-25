import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import PageTransition from '../../shared/PageTransition'
import Icon from '../../shared/Icon'
import Innlogging from '../../shared/Innlogging'
import { useSEO } from '../../../hooks/useSEO'
import { useAuthContext } from '../../../context/AuthContext'
import { Wrap } from '../../editorial'
import { getTemplate } from '../../../designer/registry'
import { konfigTekst } from '../../../designer/konfigTekst'
import type { DesignConfig } from '../../../designer/types'
import DesignerViewport from '../Designer/DesignerViewport'
import PlanSmakebit from '../Designer/PlanSmakebit'
import ByggeplanForhandsvisning from '../Designer/ByggeplanForhandsvisning'
import type { Utvalg } from '../Designer/usePlanSider'
import ForesporselModal from '../Designer/ForesporselModal'
import { erUendret, hentFerdigDesign, kopierTilMineDesign } from '../../../services/ferdigDesignService'
import { getBrukerProsjekter, MaksDesignError } from '../../../services/designerService'
import { trackEvent, trackKasse } from '../../../utils/analytics'
import { stripeAktiv, startStripeBetaling } from '../../../services/stripeService'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import type { DesignerProsjekt } from '../../../types/designerProsjekt'
import { MODELLNAVN, kr } from './ferdigDesignTekst'

// Speiler innholdet i byggeplanen (src/designer/plan-ark.ts).
const INNHOLD = [
  { ikon: 'faPencilRuler', tekst: 'Målsatte tegninger – plan, oppriss og snitt' },
  { ikon: 'faRulerCombined', tekst: 'Kappliste med lengder og vinkler' },
  { ikon: 'faClipboardList', tekst: 'Materialliste med ca-priser' },
  { ikon: 'faCubes', tekst: 'Montering trinn for trinn' },
  { ikon: 'faSnowflake', tekst: 'Dimensjonert etter norsk standard' },
]

const SITE_URL = 'https://minio.no'

/** Meta-beskrivelse (≤ ~155 tegn) som alltid sier at det er en PDF, ikke et ferdig bygg. */
function lagSeoBeskrivelse(f: FerdigDesign): string {
  const hale = 'Målsatte tegninger, kappliste og materialliste som PDF – du bygger selv.'
  const kort = f.kortBeskrivelse?.trim().replace(/\.?$/, '.')
  const tekst = kort && kort.length + hale.length < 156 ? `${kort} ${hale}` : `Digital byggeplan for ${f.navn.toLowerCase()}. ${hale}`
  return tekst.length <= 160 ? tekst : `${tekst.slice(0, 157).replace(/\s+\S*$/, '')} …`
}

/** Product + Offer for den digitale byggeplanen, og brødsmuler. */
function lagJsonLd(f: FerdigDesign, bilde: string | undefined, beskrivelse: string) {
  const url = `${SITE_URL}/ferdige-design/${f.id}`
  const modell = MODELLNAVN[f.templateId] ?? f.templateId
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': `${url}#produkt`,
      name: `Byggeplan: ${f.navn} (PDF)`,
      description: `${beskrivelse} Digital byggeplan som lastes ned – materialer, frakt og montering er ikke inkludert.`,
      sku: f.id,
      category: 'Digital byggeplan (PDF)',
      ...(bilde ? { image: `${SITE_URL}${bilde}` } : {}),
      url,
      brand: { '@type': 'Brand', name: 'Minio' },
      additionalProperty: [
        { '@type': 'PropertyValue', name: 'Format', value: 'PDF (digital nedlasting)' },
        { '@type': 'PropertyValue', name: 'Modell', value: modell },
        ...(f.maalTekst ? [{ '@type': 'PropertyValue', name: 'Mål', value: f.maalTekst }] : []),
        ...(typeof f.estimatKr === 'number'
          ? [{ '@type': 'PropertyValue', name: 'Veiledende materialkostnad (ikke inkludert)', value: `ca. ${kr(f.estimatKr)}` }]
          : []),
      ],
      offers: {
        '@type': 'Offer',
        url,
        price: String(f.pris),
        priceCurrency: 'NOK',
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': `${SITE_URL}/#business` },
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Hjem', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Produkter', item: `${SITE_URL}/produkter` },
        { '@type': 'ListItem', position: 3, name: f.navn, item: url },
      ],
    },
  ]
}

/** Produktside for ett ferdigdesign: 3D, spesifikasjon og kjøp. */
export default function FerdigDesignPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, firebaseUser, isAdmin } = useAuthContext()
  const [f, setF] = useState<FerdigDesign | null | undefined>(undefined)
  const [vis3d, setVis3d] = useState(false)
  const [visLogin, setVisLogin] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feil, setFeil] = useState('')
  /** Kundens kopi som bestillingen gjelder – åpner bestillingsskjemaet her på siden. */
  const [bestilling, setBestilling] = useState<DesignerProsjekt | null>(null)

  useEffect(() => {
    let avbrutt = false
    void hentFerdigDesign(slug).then((d) => { if (!avbrutt) setF(d) })
    return () => { avbrutt = true }
  }, [slug])

  const template = f ? getTemplate(f.templateId) : undefined
  const cfg = useMemo(() => (template && f ? ({ ...template.defaultConfig, ...f.config } as DesignConfig) : null), [template, f])
  const bom = useMemo(() => (template && cfg ? template.beregn(cfg) : null), [template, cfg])
  const spesifikasjon = useMemo(
    () => (template && cfg && f ? konfigTekst(template, cfg, f.overrides ?? {}).split('\n').filter(Boolean) : []),
    [template, cfg, f],
  )

  // Ekte sider fra planen ved kjøpsknappen, tegnet av samme kode som PDF-en.
  const [visPlan, setVisPlan] = useState<{ start?: Utvalg } | null>(null)
  const apnePlan = (start?: Utvalg) => {
    trackEvent('plan_forhandsvist', 'butikk', f?.id)
    setVisPlan({ start })
  }
  const planArgs = () =>
    template && cfg && bom && f
      ? { template, config: cfg, bom, designNavn: f.navn, konfig: spesifikasjon, images: { assembled: f.bilde } }
      : null

  const seoBeskrivelse = f ? lagSeoBeskrivelse(f) : 'Digital byggeplan (PDF) med målsatte tegninger, kappliste og materialliste.'
  useSEO({
    title: f ? `Byggeplan: ${f.navn} (PDF) | Minio` : 'Byggeplan | Minio',
    description: seoBeskrivelse,
    keywords: f
      ? `byggeplan ${(MODELLNAVN[f.templateId] ?? '').toLowerCase()}, tegning ${(MODELLNAVN[f.templateId] ?? '').toLowerCase()}, materialliste, kappliste, byggeplan pdf, bygge selv`
      : undefined,
    ogImage: template?.bilde,
    ogImageAlt: f ? `${f.navn} – 3D-illustrasjon fra byggeplanen` : undefined,
    noindex: f === null || (f ? !f.publisert : false),
    // Produktet er selve PDF-en. Settes først når designet er hentet – prerender
    // venter på JSON-LD-en, så statisk HTML får navn, pris og beskrivelse med.
    jsonLd: f?.publisert && template ? lagJsonLd(f, template.bilde, seoBeskrivelse) : undefined,
  })

  const kjop = async () => {
    if (!f) return
    const uid = firebaseUser?.uid
    if (!isAuthenticated || !uid) { setVisLogin(true); return }
    setBusy(true)
    setFeil('')
    trackEvent('ferdigdesign_kjop_start', 'butikk', f.id, f.pris)
    try {
      // Har kunden allerede en uendret kopi, gjenbrukes den (ingen duplikater).
      const mine = await getBrukerProsjekter(uid, f.templateId)
      const finnes = mine.find((d) => d.ferdigDesignId === f.id && erUendret(f, d.config, d.overrides))
      // Allerede kjøpt: rett til nedlastingen (PDF-en lages fra 3D-modellen der).
      if (finnes?.kjopt?.plan || finnes?.betalt) {
        navigate(`/designverktoy/${f.templateId}?design=${finnes.id}&lastned=1`)
        return
      }
      // Ellers bestilles planen her på siden – designverktøyet er valgfritt.
      trackKasse({ id: f.templateId, navn: MODELLNAVN[f.templateId] ?? f.navn, pris: f.pris })
      setBestilling(finnes ?? (await kopierTilMineDesign(uid, f)))
      setBusy(false)
    } catch (e) {
      setFeil(e instanceof MaksDesignError ? `${e.message} Slett et gammelt design under «Mine design» og prøv igjen.` : 'Kunne ikke starte kjøpet. Prøv igjen.')
      setBusy(false)
    }
  }

  // Logget inn i dialogen → fortsett kjøpet automatisk.
  useEffect(() => {
    if (visLogin && isAuthenticated) {
      setVisLogin(false)
      void kjop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, visLogin])

  if (f === undefined) {
    return (
      <>
        <Navbar />
        <Laster><Icon name="faSpinner" spin /></Laster>
      </>
    )
  }

  if (f === null || !template) {
    return (
      <>
        <Navbar />
        <main id="main-content">
          <Wrap>
            <Ikkefunnet>
              <h1>Fant ikke designet</h1>
              <p>Det kan være solgt ut av butikken eller flyttet.</p>
              <Link to="/produkter#ferdige-design">Se alle ferdige byggeplaner</Link>
            </Ikkefunnet>
          </Wrap>
        </main>
        <Footer />
      </>
    )
  }

  const avsnitt = f.beskrivelse.split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean)

  return (
    <>
      <Navbar />
      <PageTransition>
        <main id="main-content">
          <Topp>
            <Wrap>
              <Smuler>
                <Link to="/produkter#ferdige-design">Ferdige byggeplaner</Link>
                <span>/</span>
                <span>{MODELLNAVN[f.templateId] ?? template.navn}</span>
              </Smuler>
              {!f.publisert && <Utkast>Utkast – kun synlig for admin</Utkast>}

              <Hero>
                <Scene>
                  {vis3d && cfg ? (
                    <DesignerViewport
                      template={template}
                      config={cfg}
                      overrides={f.overrides ?? {}}
                      onConfigChange={() => undefined}
                      showHandles={false}
                      woodTexture
                      showGrid={false}
                      innfelt={{ topp: 24, hoyre: 24, bunn: 70, venstre: 24 }}
                    />
                  ) : f.bilde ? (
                    <img src={f.bilde} alt={`${f.navn} i 3D`} />
                  ) : (
                    <Icon name={template.ikon} />
                  )}
                  <SceneKnapp type="button" onClick={() => setVis3d((v) => !v)}>
                    <Icon name={vis3d ? 'faImage' : 'faCube'} /> {vis3d ? 'Vis bilde' : 'Utforsk i 3D'}
                  </SceneKnapp>
                  {vis3d && <SceneHint>Dra for å rotere · klyp eller scroll for å zoome</SceneHint>}
                </Scene>

                <Kjop>
                  <Eyebrow>Byggeplan · {MODELLNAVN[f.templateId] ?? template.navn}</Eyebrow>
                  <h1>{f.navn}</h1>
                  {f.kortBeskrivelse && <Ingress>{f.kortBeskrivelse}</Ingress>}

                  <Brikker>
                    {f.maalTekst && <span><Icon name="faRulerCombined" /> {f.maalTekst}</span>}
                    {f.arealTekst && <span><Icon name="faBorderAll" /> {f.arealTekst}</span>}
                  </Brikker>

                  <PrisBoks>
                    <div>
                      <em>Digital byggeplan (PDF)</em>
                      <strong>{kr(f.pris)}</strong>
                    </div>
                    {typeof f.estimatKr === 'number' && (
                      <div className="mat">
                        <em>Materialer (ikke inkludert)</em>
                        <span>ca. {kr(f.estimatKr)}</span>
                      </div>
                    )}
                  </PrisBoks>

                  <Cta type="button" onClick={() => void kjop()} disabled={busy}>
                    {busy ? <Icon name="faSpinner" spin /> : <Icon name="faLock" />}
                    {busy ? 'Gjør klar …' : `Bestill byggeplan (PDF) – ${kr(f.pris)}`}
                  </Cta>
                  <Sekundar to={`/designverktoy/${f.templateId}?ferdig=${f.id}`}>
                    <Icon name="faPencilRuler" /> Vil du endre noe? Tilpass i 3D først
                  </Sekundar>
                  {feil && <Feil>{feil}</Feil>}
                  <Smakebit>
                    <h2>Slik ser planen ut</h2>
                    <PlanSmakebit lagArgs={planArgs} nokkel={f.id} laast onApne={apnePlan} />
                    <p>
                      Ekte sider fra denne planen. Målene vises etter kjøp.{' '}
                      <button type="button" onClick={() => apnePlan()}>Bla i hele planen</button>
                    </p>
                  </Smakebit>
                  {isAdmin && (
                    <AdminLenke to={`/designverktoy/${f.templateId}?ferdig=${f.id}&rediger=1`}>
                      <Icon name="faPen" /> Admin: rediger, skjul eller fjern fra butikken
                    </AdminLenke>
                  )}

                  <Merk>
                    <Icon name="faInfoCircle" />
                    <span><b>Dette er en byggeplan, ikke et ferdig produkt.</b> Du får tegninger og lister som PDF og bygger selv – materialer, frakt og montering er ikke inkludert. Planen leveres digitalt med én gang, og angreretten faller da bort (angrerettloven § 22 bokstav n).</span>
                  </Merk>
                  <Trygt>
                    <span><Icon name="faCheckCircle" /> Tilgangskoden kommer på e-post med én gang – PDF-en er din straks</span>
                    <span><Icon name="faCheckCircle" /> Lagres under «Mine design» – kan tilpasses senere</span>
                    <span><Icon name="faCheckCircle" /> {stripeAktiv() ? 'Betal med kort, eller' : 'Betal med'} faktura på e-post – koden får du med én gang</span>
                    {stripeAktiv() && <span><Icon name="faGift" /> Til noen andre? <Link to="/gavekort">Gi et gavekort</Link> – de velger plan og mål selv</span>}
                  </Trygt>
                </Kjop>
              </Hero>
            </Wrap>
          </Topp>

          <Detaljer>
            <Wrap>
              <DetaljGrid>
                <div>
                  <H2>Om designet</H2>
                  {avsnitt.length ? avsnitt.map((a, i) => <p key={i}>{a}</p>) : <p>{template.beskrivelse}</p>}
                  <H2 as="h3">Dette får du (PDF)</H2>
                  <Innhold>
                    {INNHOLD.map((d) => (
                      <li key={d.tekst}><i><Icon name={d.ikon} /></i>{d.tekst}</li>
                    ))}
                  </Innhold>
                </div>
                <Spes>
                  <H2 as="h3">Spesifikasjon</H2>
                  <dl>
                    {spesifikasjon.map((linje, i) => {
                      const [k, ...v] = linje.split(':')
                      return v.length ? (
                        <div key={i}><dt>{k.replace(/^[-•\s]+/, '')}</dt><dd>{v.join(':').trim()}</dd></div>
                      ) : (
                        <div key={i} className="hel"><dd>{linje.replace(/^[-•\s]+/, '')}</dd></div>
                      )
                    })}
                  </dl>
                </Spes>
              </DetaljGrid>
            </Wrap>
          </Detaljer>
        </main>
      </PageTransition>
      <Footer />

      {bestilling && bom && firebaseUser && (
        <ForesporselModal
          type="byggeplan"
          produktId={template.id}
          produktNavn={MODELLNAVN[f.templateId] ?? template.navn}
          designNavn={f.navn}
          sammendrag={bom.sammendrag}
          konfigurasjon={spesifikasjon.join('\n')}
          config={bestilling.config}
          overrides={bestilling.overrides ?? {}}
          maal={f.maalTekst ?? bom.maal ?? ''}
          arealTekst={f.arealTekst ?? ''}
          estimatKr={f.estimatKr ?? bom.estimatKr}
          prisEstimatKr={f.pris}
          userId={firebaseUser.uid}
          userEmail={firebaseUser.email ?? ''}
          designId={bestilling.id}
          onClose={() => setBestilling(null)}
          // Kortbetaling: Stripe sender kunden tilbake til designverktøyet,
          // som sjekker betalingen og låser opp planen (?stripe=…).
          onKort={stripeAktiv() ? async () => {
            trackEvent('ferdigdesign_kort_start', 'butikk', f.id, f.pris)
            const res = await startStripeBetaling(bestilling, 'plan')
            if (res.ok && res.redirectUrl) {
              window.location.href = res.redirectUrl
              return
            }
            if (res.ok) {
              // Allerede betalt – rett til nedlastingen.
              navigate(`/designverktoy/${f.templateId}?design=${bestilling.id}&lastned=1`)
              return
            }
            return res.message
          } : undefined}
          // Planen er låst opp; PDF-en lages fra 3D-modellen i designverktøyet.
          onKlar={() => navigate(`/designverktoy/${f.templateId}?design=${bestilling.id}&lastned=1`)}
        />
      )}

      {visPlan && (
        <ByggeplanForhandsvisning
          lagArgs={planArgs}
          nokkel={f.id}
          laast
          pris={kr(f.pris)}
          start={visPlan.start}
          onKjop={() => { setVisPlan(null); void kjop() }}
          onLastNed={() => undefined}
          onClose={() => setVisPlan(null)}
        />
      )}

      {visLogin && (
        <LoginOverlay onClick={() => setVisLogin(false)}>
          <LoginBoks onClick={(e) => e.stopPropagation()}>
            <LoginLukk type="button" onClick={() => setVisLogin(false)} aria-label="Lukk"><Icon name="faXmark" /></LoginLukk>
            <h2>Logg inn for å kjøpe</h2>
            <p>Byggeplanen lagres under «Mine design», så du alltid finner den igjen – og kan tilpasse den senere.</p>
            <Innlogging kompakt />
          </LoginBoks>
        </LoginOverlay>
      )}
    </>
  )
}

const Smakebit = styled.div`
  margin-top: 1.5rem;
  h2 { margin: 0 0 0.75rem; font-size: 1rem; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0.75rem 0 0; font-size: 0.86rem; line-height: 1.5; color: ${({ theme }) => theme.colors.inkMuted}; }
  p button {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accent};
    cursor: pointer;
    &:hover { text-decoration: underline; }
  }
`

const Laster = styled.div`
  min-height: 70vh;
  display: grid;
  place-items: center;
  font-size: 1.5rem;
  color: #9ca3af;
`

const Ikkefunnet = styled.div`
  padding: 10rem 0 6rem;
  text-align: center;
  h1 { margin: 0 0 0.5rem; font-size: 2rem; letter-spacing: -0.03em; }
  p { color: ${({ theme }) => theme.colors.inkMuted}; }
  a { color: ${({ theme }) => theme.colors.accent}; font-weight: 600; }
`

const Topp = styled.section`
  padding: 7.5rem 0 4rem;
  background: linear-gradient(180deg, #f6f7f9 0%, ${({ theme }) => theme.colors.paper} 100%);
  @media (max-width: 900px) { padding: 6rem 0 2.5rem; }
`

const Smuler = styled.nav`
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  font-size: 0.85rem;
  color: ${({ theme }) => theme.colors.inkSubtle};
  a { color: ${({ theme }) => theme.colors.inkMuted}; text-decoration: none; &:hover { color: ${({ theme }) => theme.colors.ink}; } }
`

const Utkast = styled.div`
  display: inline-block;
  margin-bottom: 1rem;
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  background: #fbf0d9;
  color: #9a6408;
  font-size: 0.8rem;
  font-weight: 600;
`

const Hero = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 3rem;
  align-items: start;
  @media (max-width: 900px) { grid-template-columns: 1fr; gap: 1.75rem; }
`

const Scene = styled.div`
  position: relative;
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  border-radius: 32px;
  overflow: hidden;
  background:
    radial-gradient(70% 60% at 50% 40%, #ffffff 0%, rgba(255, 255, 255, 0) 72%),
    linear-gradient(180deg, #f6f7f9 0%, #e6e9ee 100%);
  box-shadow: inset 0 0 0 1px rgba(16, 24, 40, 0.05);
  color: #9ca3af;
  font-size: 3rem;
  img { width: 100%; height: 100%; object-fit: contain; }
  @media (max-width: 900px) { border-radius: 24px; }
`

const SceneKnapp = styled.button`
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 44px;
  padding: 0 1.15rem;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  box-shadow: 0 8px 24px -8px rgba(16, 24, 40, 0.25);
  color: #1f2329;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #fff; }
`

const SceneHint = styled.span`
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.78rem;
  color: #6b7280;
  white-space: nowrap;
  pointer-events: none;
`

const Kjop = styled.div`
  position: sticky;
  top: 96px;
  h1 { margin: 0.4rem 0 0.75rem; font-size: clamp(2rem, 4vw, 3rem); line-height: 1.05; font-weight: 600; letter-spacing: -0.035em; }
  @media (max-width: 900px) { position: static; }
`

const Eyebrow = styled.p`
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accent};
`

const Ingress = styled.p`
  margin: 0 0 1.25rem;
  font-size: 1.1rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
`

const Brikker = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  span {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    height: 34px;
    padding: 0 0.85rem;
    border-radius: 999px;
    background: ${({ theme }) => theme.colors.surface};
    box-shadow: inset 0 0 0 1px rgba(16, 24, 40, 0.08);
    font-size: 0.86rem;
    font-variant-numeric: tabular-nums;
  }
  svg { font-size: 0.8rem; color: #9ca3af; }
`

const PrisBoks = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem;
  padding: 1.25rem 0;
  margin-bottom: 1.25rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  div { display: flex; flex-direction: column; gap: 0.2rem; }
  em { font-style: normal; font-size: 0.82rem; color: ${({ theme }) => theme.colors.inkSubtle}; }
  strong { font-size: 2.1rem; font-weight: 600; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
  .mat { text-align: right; align-items: flex-end; }
  .mat span { font-size: 0.95rem; font-variant-numeric: tabular-nums; }
`

const Cta = styled.button`
  width: 100%;
  height: 56px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  border: none;
  border-radius: 18px;
  background: #bf4b1c;
  color: #fff;
  font: inherit;
  font-size: 1.02rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.2) inset, 0 12px 28px -12px rgba(191, 75, 28, 0.8);
  transition: background 0.15s, transform 0.1s;
  &:hover:not(:disabled) { background: #a23f17; }
  &:active:not(:disabled) { transform: scale(0.985); }
  &:disabled { opacity: 0.75; cursor: default; }
`

const Sekundar = styled(Link)`
  width: 100%;
  height: 52px;
  margin-top: 0.6rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  border-radius: 18px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px rgba(16, 24, 40, 0.12);
  color: ${({ theme }) => theme.colors.ink};
  font-size: 0.95rem;
  font-weight: 600;
  text-decoration: none;
  &:hover { background: #f5f6f8; }
`

const Feil = styled.p`
  margin: 0.75rem 0 0;
  font-size: 0.86rem;
  color: #c0392b;
`

const Merk = styled.div`
  display: flex;
  gap: 0.65rem;
  align-items: flex-start;
  margin-top: 1rem;
  padding: 0.85rem 1rem;
  border-radius: 16px;
  background: #f5f6f8;
  font-size: 0.85rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};
  svg { margin-top: 0.2rem; color: #6b7280; flex-shrink: 0; }
  b { color: ${({ theme }) => theme.colors.ink}; font-weight: 600; }
`

const Trygt = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin-top: 1.5rem;
  span { display: flex; align-items: center; gap: 0.6rem; font-size: 0.88rem; color: ${({ theme }) => theme.colors.inkMuted}; }
  svg { color: #2f7a52; }
`

const Detaljer = styled.section`
  padding: 4rem 0 6rem;
`

const DetaljGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 3rem;
  p { margin: 0 0 1rem; font-size: 1.05rem; line-height: 1.7; color: ${({ theme }) => theme.colors.inkMuted}; max-width: 62ch; }
  @media (max-width: 900px) { grid-template-columns: 1fr; gap: 2rem; }
`

const H2 = styled.h2`
  margin: 0 0 1rem;
  font-size: 1.4rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  & ~ & { margin-top: 2.5rem; }
`

const Innhold = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.75rem;
  li { display: flex; align-items: center; gap: 0.85rem; font-size: 1rem; }
  i { width: 40px; height: 40px; display: grid; place-items: center; flex-shrink: 0; border-radius: 12px; background: #fdeee6; color: #bf4b1c; }
`

const Spes = styled.div`
  padding: 1.5rem;
  border-radius: 24px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 28px -12px rgba(16, 24, 40, 0.12);
  align-self: start;
  dl { margin: 0; }
  div { display: flex; justify-content: space-between; gap: 1rem; padding: 0.7rem 0; border-bottom: 1px solid ${({ theme }) => theme.colors.border}; }
  div:last-child { border-bottom: none; }
  dt { font-size: 0.88rem; color: ${({ theme }) => theme.colors.inkSubtle}; }
  dd { margin: 0; font-size: 0.9rem; font-weight: 500; text-align: right; }
  .hel dd { text-align: left; font-weight: 400; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const LoginOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 1.25rem;
  background: rgba(20, 24, 32, 0.45);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
`

const LoginBoks = styled.div`
  position: relative;
  width: 100%;
  max-width: 420px;
  max-height: 92vh;
  overflow-y: auto;
  padding: 2rem 1.75rem 1.75rem;
  border-radius: 26px;
  background: #1f2329;
  color: #f5f6f8;
  box-shadow: 0 40px 90px -20px rgba(16, 24, 40, 0.5);
  h2 { margin: 0 0 0.5rem; font-size: 1.35rem; font-weight: 600; letter-spacing: -0.02em; }
  p { margin: 0 0 1.25rem; font-size: 0.9rem; line-height: 1.55; color: rgba(245, 246, 248, 0.7); }
`

const LoginLukk = styled.button`
  position: absolute;
  top: 0.9rem;
  right: 0.9rem;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  cursor: pointer;
  &:hover { background: rgba(255, 255, 255, 0.16); }
`

const AdminLenke = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 44px;
  margin-top: 0.25rem;
  border-radius: 12px;
  border: 1px dashed ${({ theme }) => theme.colors.borderStrong};
  color: ${({ theme }) => theme.colors.inkMuted};
  font-size: 0.88rem;
  font-weight: 600;
  text-decoration: none;
  &:hover { color: ${({ theme }) => theme.colors.ink}; border-color: ${({ theme }) => theme.colors.ink}; }
`
