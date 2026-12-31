import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import FaIcon from '../../shared/Icon'
import LinjeIkon from './LinjeIkon'
import Innlogging from '../../shared/Innlogging'
import { useSEO } from '../../../hooks/useSEO'
import { trackEvent, trackKasse, trackKjop, trackShare } from '../../../utils/analytics'
import { erPrerender } from '../../../utils/naa'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { useAuthContext } from '../../../context/AuthContext'
import { TEMPLATES, KOMMER_SNART, getTemplate } from '../../../designer/registry'
import { lagretConfig } from '../../../designer/lagretConfig'
import { FARGER } from '../../../designer/materials'
import { useByggepriser } from '../../../hooks/useByggepriser'
import { regnPris, timerForDesign } from '../../../utils/byggekalkyle'
import { konfigTekst } from '../../../designer/konfigTekst'
import { alleprisposter, settPris } from '../../../designer/priser'
import { byggesoknadPdf, byggesoknadUtskrift, planPdf, planUtskrift, type PlanArgs, type SoknadArgs } from '../../../designer/pdf'
import {
  opprettProsjekt, oppdaterProsjekt, getBrukerProsjekter, getProsjekt, slettProsjekt, MaksDesignError,
} from '../../../services/designerService'
import { startVippsBetaling, sjekkVippsStatus, losInnTilgangskode, vippsBelopFor } from '../../../services/vippsService'
import { stripeAktiv, startStripeBetaling, sjekkStripeStatus } from '../../../services/stripeService'
import { HAGEPAKKE_PRIS, brukHagepakke, harLedig, hentPakker, plassFor } from '../../../services/hagepakkeService'
import { hentKreditt, innlosPlanGavekort, rensGavekode, visGavekode } from '../../../services/planGavekortService'
import type { DesignerProsjekt, Vare } from '../../../types/designerProsjekt'
import { MAKS_DESIGN_PER_TYPE, entitlements, paaFrossenPlan, tellerMotGrense } from '../../../types/designerProsjekt'
import type { DesignConfig } from '../../../designer/types'
import { PRODUKT_EDITORER } from './editors'
import DesignerViewport, { type ViewApi, type PartInfo, type ViewPreset, type Innfelt } from './DesignerViewport'
import { TRINN, TRINN_NAVN } from '../../../designer/byggetrinn'
import Tegning2DView from './Tegning2DView'
import ForesporselModal from './ForesporselModal'
import ByggestedPanel from './ByggestedPanel'
import { erIntetkjonn, dinEgen } from './navnGrammatikk'
import StatikkPanel from './StatikkPanel'
import PlanSmakebit from './PlanSmakebit'
import type { Utvalg } from './usePlanSider'
import ByggeplanForhandsvisning from './ByggeplanForhandsvisning'
import FerdigDesignModal from './FerdigDesignModal'
import { lagFerdigTekst } from '../../../designer/ferdigTekst'
import PresetModal from './PresetModal'
import { hentPresetDocs, slaSammen, tilbakestillPreset, type Preset, type PresetConfig, type PresetDoc } from '../../../services/presetService'
import { erUendret, hentFerdigDesign } from '../../../services/ferdigDesignService'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import { byggestedTekst, overforByggested, skrivByggested, type Byggested } from '../../../designer/byggested'
import { hentBeregningsgrunnlag, statikkOppsummering } from '../../../designer/plan-typer'
import type { ForesporselType } from '../../../types/foresporsel'

const formatKr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

// Kamera-navigasjon uten mus: hastigheter per animasjonsramme mens en knapp holdes.
/**
 * UI-ikon: FontAwesome-navn i kromen oversettes til det tynne linjesettet
 * (LinjeIkon). Navn uten «fa»-prefiks er linjeikoner direkte. Ukjente navn
 * (f.eks. produktikoner fra templatene) faller tilbake til FontAwesome.
 */
const LINJE: Record<string, string> = {
  faChevronLeft: 'chevronLeft', faChevronRight: 'chevronRight', faChevronDown: 'chevronDown', faChevronUp: 'chevronUp',
  faTableColumns: 'sidebar', faUndo: 'undo', faRedo: 'redo', faShareNodes: 'share', faXmark: 'x', faPen: 'pencil',
  faPencilRuler: 'plan', faSave: 'save', faCircleCheck: 'circleCheck', faCheckCircle: 'circleCheck', faFolderOpen: 'folder',
  faRulerCombined: 'ruler', faBorderAll: 'area', faSliders: 'sliders', faCartShopping: 'cart', faLock: 'lock',
  faCheck: 'check', faTriangleExclamation: 'alert', faExclamationTriangle: 'alert', faWandMagicSparkles: 'wand',
  faHammer: 'hammer', faBoxOpen: 'box', faFilePdf: 'file', faClipboardList: 'clipboard', faBookOpen: 'book',
  faCubes: 'cube', faDownload: 'download', faPrint: 'print', faPalette: 'palette', faLayerGroup: 'layers',
  faCube: 'cube', faUpDownLeftRight: 'split', faTableList: 'list', faEye: 'eye', faEyeSlash: 'eyeOff',
  faPlus: 'plus', faMinus: 'minus', faExpand: 'expand', faArrowLeft: 'arrowLeft', faArrowRight: 'arrowRight',
  faPlay: 'play', faPause: 'pause', faGears: 'sliders', faHome: 'expand',
}
function Icon({ name, spin }: { name: string; spin?: boolean }) {
  if (!name.startsWith('fa')) return <LinjeIkon navn={name} />
  const l = LINJE[name]
  return l && !spin ? <LinjeIkon navn={l} /> : <FaIcon name={name} spin={spin} />
}

const ORBIT_STEP = 0.028 // rad/ramme (~1,6°) – rotasjon
const ZOOM_IN = 0.985 // faktor/ramme – zoom inn
const ZOOM_OUT = 1.015 // faktor/ramme – zoom ut

const VIEW_PRESETS: Array<{ id: ViewPreset; navn: string; ikon: string }> = [
  { id: 'iso', navn: 'Isometrisk', ikon: 'faCube' },
  { id: 'front', navn: 'Forfra', ikon: 'faArrowUp' },
  { id: 'back', navn: 'Bakfra', ikon: 'faArrowDown' },
  { id: 'left', navn: 'Venstre', ikon: 'faArrowLeft' },
  { id: 'right', navn: 'Høyre', ikon: 'faArrowRight' },
  { id: 'top', navn: 'Ovenfra', ikon: 'faChevronUp' },
  { id: 'bottom', navn: 'Nedenfra', ikon: 'faChevronDown' },
]

// Knapp som gjentar handlingen mykt mens den holdes inne (trykk-og-hold),
// og gjør ett steg ved kort trykk/tastetrykk. Peker-events dekker mus + berøring.
function HoldBtn({ action, title, icon, className }: { action: () => void; title: string; icon: string; className?: string }) {
  const raf = useRef(0)
  const stop = () => { if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0 } }
  const start = () => { stop(); const step = () => { action(); raf.current = requestAnimationFrame(step) }; step() }
  useEffect(() => stop, [])
  return (
    <NavBtn
      className={className}
      title={title}
      aria-label={title}
      onPointerDown={(e) => { e.preventDefault(); start() }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action() } }}
    >
      <Icon name={icon} />
    </NavBtn>
  )
}

/** Bredde på det flytende panelet + marg (px). Brukes av CSS og innramming. */
const PANEL_BREDDE = 372
const PANEL_FRI = PANEL_BREDDE + 24

const SEKSJON_IKON: Record<string, string> = {
  form: 'shapes',
  preset: 'wand',
  mal: 'ruler',
  byggested: 'pin',
  statikk: 'scale',
  materialer: 'swatch',
  byggeregler: 'doc',
  priser: 'tag',
  tilvalg: 'plus',
}

/**
 * Leveranser et produkt tilbyr når templatet ikke sier noe. Materialpakke er
 * bevisst utelatt: vi kapper ikke virke som egen vare, og må slås på per
 * produkt der det faktisk gjelder.
 */
const STANDARD_LEVERANSER: Array<'ferdig' | 'materialpakke' | 'plan'> = ['ferdig', 'plan']

const HAGEMOBLER = ['hagebenk', 'hagebord', 'hagesofa', 'hjornesofa', 'putekasse', 'levegg', 'solseng', 'utedusj']

/** Små produkter uten snø-/vindlast – «Byggested» vises ikke for disse. */
const UTEN_BYGGESTED = new Set(['plantekasse', 'postkassestativ', 'postkassestativer', 'fuglekasse', 'arbeidsbenk', ...HAGEMOBLER])

/** Prosjektpakker (små hobbyprosjekter): toppfeltet viser heftets pris, ikke materialkostnaden. */
const PROSJEKTPAKKER = new Set(['fuglekasse', 'arbeidsbenk', ...HAGEMOBLER])

/** Byggestedet følger med når kunden bytter produkt eller starter nytt design. */
const medByggested = (base: DesignConfig, fra: DesignConfig): DesignConfig => overforByggested(base, fra)

// Testkode som låser opp alle leveranser uten betaling. Finnes KUN når
// VITE_DESIGNER_DEMO_CODE er satt (lokal .env og test-deploys). I produksjon
// er variabelen utelatt, og demo-opplåsing er da helt død kode.
const DEMO_CODE = import.meta.env.VITE_DESIGNER_DEMO_CODE ?? ''

/** Vipps i appen – av inntil videre (se .env.example). Kort virker uten. */
const VIPPS_PA = import.meta.env.VITE_VIPPS_ENABLED === '1'

/**
 * Byggesøknad-heftet er tatt av salg inntil videre – uavhengig av
 * lanseringsmodus. Raden er grået ut («Kommer snart»), og verken gratis-modus,
 * testkoden eller et gammelt kjøp låser den opp. Serveren avviser samme vare i
 * api/_lib/pricing.ts (SOKNAD_SALG), så heftet kan heller ikke kjøpes med et
 * håndlaget API-kall. Sett VITE_SOKNAD_SALG=1 (og SOKNAD_SALG=1 på serveren)
 * når heftet skal selges igjen.
 */
const SOKNAD_SALG = import.meta.env.VITE_SOKNAD_SALG === '1'

/** Det kunden holdt på med da innloggingen dukket opp – fullføres etterpå. */
type LoginGrunn = 'lagre' | 'mine' | 'kjop' | 'ferdig' | 'materialpakke' | 'lenke'

const LOGIN_TEKST: Record<LoginGrunn, { tittel: string; tekst: string }> = {
  lagre: { tittel: 'Logg inn for å lagre', tekst: 'Designet ditt står klart akkurat som nå når du er logget inn.' },
  mine: { tittel: 'Logg inn for å se designene dine', tekst: 'Her finner du alt du har lagret og kjøpt.' },
  kjop: { tittel: 'Logg inn for å kjøpe', tekst: 'Da kan du laste ned byggeplanen igjen når du vil. Designet ditt blir med videre.' },
  ferdig: { tittel: 'Logg inn for å sende forespørsel', tekst: 'Vi trenger en e-postadresse å svare deg på. Designet ditt blir med videre.' },
  materialpakke: { tittel: 'Logg inn for å sende forespørsel', tekst: 'Vi trenger en e-postadresse å svare deg på. Designet ditt blir med videre.' },
  lenke: { tittel: 'Logg inn for å åpne designet', tekst: 'Lenken gjelder et design som er lagret på en konto. Logg inn med den samme kontoen.' },
}

// Prislogikk for «Be om å få det laget».
const MATERIAL_PAASLAG = 1.3 // håndtering/margin på materialestimatet
const BYGGE_TIMEPRIS = 800 // kr/time for håndverk
// Standard-kassa (80×40×40): 3 t å bygge ferdig, 2 t å kappe + pakke.
// Timene skaleres opp/ned med størrelse ut fra materialmengden.
const STD_BYGGE_TIMER = 3
const STD_KAPP_TIMER = 2

// Skaler arbeidstid rundt standard-timene ut fra materialforhold (klemt til ±).
function skalertTimer(stdTimer: number, estimatKr: number, refEstimat: number, min: number, maks: number): number {
  const forhold = refEstimat > 0 ? estimatKr / refEstimat : 1
  const t = Math.min(maks, Math.max(min, stdTimer * forhold))
  return Math.round(t * 2) / 2 // nærmeste halvtime
}

// 6-sifret kode-inntasting (én boks per siffer, som 2FA).
function CodeModal({ smakebit, error, errorMsg, busy, belop, kreditt, pakke, onPakke, onKredittEndret, onSubmit, onVipps, onStripe, onClose }: { /** Ekte sider fra planen, øverst i vinduet. */ smakebit: ReactNode; error: boolean; errorMsg?: string; busy?: boolean; belop: number; /** Gavekortsaldo; null = ikke hentet (eller ikke innlogget). */ kreditt: number | null; /** Hagepakken: ledig plass for dette møbelet, eller et tilbud om å kjøpe den. */ pakke?: 'ledig' | 'tilbud'; onPakke: () => Promise<void>; onKredittEndret: (saldo: number) => void; onSubmit: (code: string) => void; onVipps?: () => void; onStripe?: () => void; onClose: () => void }) {
  const kr = belop.toLocaleString('nb-NO')
  // Gavekortsaldo trekkes automatisk ved kortbetaling (serveren regner ut det
  // samme). Stripe tar ikke under 3 kr, så en liten rest dekkes ikke av saldoen.
  const saldo = kreditt ?? 0
  const dekkerAlt = saldo >= belop && belop > 0
  const trekk = dekkerAlt ? belop : saldo > 0 ? Math.min(saldo, Math.max(0, belop - 3)) : 0
  const rest = belop - trekk
  const [gaveApen, setGaveApen] = useState(false)
  const [gavekode, setGavekode] = useState('')
  const [gaveBusy, setGaveBusy] = useState(false)
  const [gaveMelding, setGaveMelding] = useState<{ ok: boolean; tekst: string } | null>(null)
  const losInnGavekort = async () => {
    if (rensGavekode(gavekode).length !== 8) { setGaveMelding({ ok: false, tekst: 'Gavekoden har 8 tegn, f.eks. K7Q2-M9XA.' }); return }
    setGaveBusy(true)
    setGaveMelding(null)
    try {
      const r = await innlosPlanGavekort(gavekode)
      onKredittEndret(r.saldo)
      setGaveMelding({ ok: true, tekst: r.alleredeInnlost ? `Gavekortet står allerede på kontoen din.` : `${r.belop.toLocaleString('nb-NO')} kr er lagt til på kontoen din.` })
      setGaveApen(false)
      setGavekode('')
    } catch (e) {
      setGaveMelding({ ok: false, tekst: e instanceof Error ? e.message : 'Kunne ikke løse inn gavekortet.' })
    } finally {
      setGaveBusy(false)
    }
  }
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  // Kortbetaling låser opp planen straks. Angreretten bortfaller bare med
  // uttrykkelig samtykke FØR betalingen (angrerettloven § 22 bokstav n).
  const [samtykke, setSamtykke] = useState(false)
  const [pakkeBusy, setPakkeBusy] = useState(false)
  const refs = useRef<Array<HTMLInputElement | null>>([])

  const set = (i: number, ch: string) => {
    const c = ch.replace(/\D/g, '').slice(-1)
    const nd = [...digits]
    nd[i] = c
    setDigits(nd)
    if (c && i < 5) refs.current[i + 1]?.focus()
    if (nd.every((x) => x)) onSubmit(nd.join(''))
  }
  const onKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus()
  }
  const onPaste = (e: React.ClipboardEvent) => {
    const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!t) return
    e.preventDefault()
    const nd = ['', '', '', '', '', '']
    for (let i = 0; i < t.length; i++) nd[i] = t[i]
    setDigits(nd)
    if (t.length === 6) onSubmit(t)
    else refs.current[t.length]?.focus()
  }

  return (
    <CodeOverlay onClick={onClose}>
      <CodeBox onClick={(e) => e.stopPropagation()}>
        <CodeClose onClick={onClose} aria-label="Lukk"><Icon name="faXmark" /></CodeClose>
        <Smakebit>{smakebit}</Smakebit>
        <h3>Lås opp byggeplan</h3>
        <p>Har du alt betalt eller fått koden på e-post? Skriv inn den 6-sifrede koden her. Betaler du nå, låses planen opp med én gang.</p>
        <CodeDigits $err={error} onPaste={onPaste}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { refs.current[i] = el }}
              value={d}
              inputMode="numeric"
              maxLength={1}
              autoFocus={i === 0}
              onChange={(e) => set(i, e.target.value)}
              onKeyDown={(e) => onKey(i, e)}
            />
          ))}
        </CodeDigits>
        {busy && <CodeErr as="p">Sjekker koden …</CodeErr>}
        {error && !busy && <CodeErr>{errorMsg || 'Ugyldig kode. Sjekk e-posten din.'}</CodeErr>}
        <CodeDivider><span>{pakke === 'ledig' ? 'du har Hagepakken' : 'ikke betalt ennå?'}</span></CodeDivider>
        {pakke === 'ledig' && (
          <>
            <KortSamtykke>
              <input id="samtykke-pakke" type="checkbox" checked={samtykke} onChange={(e) => setSamtykke(e.target.checked)} />
              <label htmlFor="samtykke-pakke">
                Målene er riktige. Jeg vil ha planen nå, og vet at <strong>angreretten på pakken da bortfaller</strong>.
              </label>
            </KortSamtykke>
            <KortBtn type="button" $primaer disabled={!samtykke || pakkeBusy} onClick={() => { setPakkeBusy(true); void onPakke().finally(() => setPakkeBusy(false)) }}>
              {pakkeBusy ? <><Icon name="faSpinner" spin /> Låser opp …</> : <><Icon name="faLock" /> Bruk Hagepakken – 0 kr å betale</>}
            </KortBtn>
          </>
        )}
        {pakke !== 'ledig' && <>
        {onVipps && <VippsBtn onClick={onVipps}>Betal med Vipps – kr {kr}</VippsBtn>}
        {onStripe && saldo > 0 && (
          <GaveSaldo>
            <Icon name="faGift" />
            <div>
              <b>Gavekort: {saldo.toLocaleString('nb-NO')} kr på kontoen</b>
              <span>
                {dekkerAlt
                  ? `Dekker hele planen. ${saldo - belop > 0 ? `${(saldo - belop).toLocaleString('nb-NO')} kr blir stående igjen.` : ''}`
                  : `Trekkes fra prisen – du betaler ${rest.toLocaleString('nb-NO')} kr med kort.`}
              </span>
            </div>
          </GaveSaldo>
        )}
        {onStripe && (
          <>
            <KortSamtykke>
              <input
                id="samtykke-kort"
                type="checkbox"
                checked={samtykke}
                onChange={(e) => setSamtykke(e.target.checked)}
              />
              <label htmlFor="samtykke-kort">
                Jeg vil ha byggeplanen med én gang etter betaling, og vet at{' '}
                <strong>angreretten da bortfaller</strong>.
              </label>
            </KortSamtykke>
            <KortBtn type="button" onClick={onStripe} disabled={!samtykke} $primaer={!onVipps || saldo > 0}>
              {dekkerAlt
                ? <><Icon name="faGift" /> Bruk gavekortet – 0 kr å betale</>
                : trekk > 0
                  ? <><Icon name="faLock" /> Betal resten med kort – kr {rest.toLocaleString('nb-NO')}</>
                  : <><Icon name="faLock" /> Betal med kort – kr {kr}</>}
            </KortBtn>
            {gaveMelding && <GaveMelding $ok={gaveMelding.ok}>{gaveMelding.tekst}</GaveMelding>}
            {gaveApen ? (
              <GaveInnlos onSubmit={(e) => { e.preventDefault(); void losInnGavekort() }}>
                <input
                  value={gavekode}
                  onChange={(e) => setGavekode(visGavekode(rensGavekode(e.target.value)))}
                  placeholder="XXXX-XXXX"
                  aria-label="Gavekode"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={9}
                  autoFocus
                />
                <button type="submit" disabled={gaveBusy}>{gaveBusy ? <Icon name="faSpinner" spin /> : 'Løs inn'}</button>
              </GaveInnlos>
            ) : (
              kreditt !== null && <DiskretLenke type="button" onClick={() => { setGaveApen(true); setGaveMelding(null) }}>Har du et gavekort?</DiskretLenke>
            )}
          </>
        )}
        {!onStripe && !onVipps && <CodeHint>Betaling er ikke tilgjengelig akkurat nå. Prøv igjen litt senere.</CodeHint>}
        {pakke === 'tilbud' && onStripe && (
          <DiskretLenke as={Link} to="/hagepakke">Bygger du flere? Fire hageplaner for {HAGEPAKKE_PRIS} kr</DiskretLenke>
        )}
        </>}
        <FreezeNote>
          <Icon name="faSnowflake" /> Ved kjøp fryses designet slik det er nå. Planen du
          laster ned gjelder disse målene – endrer du designet etterpå, må du kjøpe en ny
          plan for de nye målene.
        </FreezeNote>
        {onStripe && <CodeHint>Kort, Apple Pay eller Google Pay via Stripe – planen låses opp så snart betalingen er godkjent.</CodeHint>}
      </CodeBox>
    </CodeOverlay>
  )
}

interface SectionProps {
  id: string
  title: string
  /** Kort status til høyre i overskriften (f.eks. «maks 63 %»). */
  meta?: ReactNode
  open: boolean
  onToggle: (id: string) => void
  children: ReactNode
}

function Section({ id, title, meta, open, onToggle, children }: SectionProps) {
  return (
    <SectionWrap $open={open}>
      <SectionHead onClick={() => onToggle(id)} aria-expanded={open}>
        <SecIco $open={open}><Icon name={SEKSJON_IKON[id] ?? 'sliders'} /></SecIco>
        <SecTitle>{title}</SecTitle>
        {meta && <SecMeta>{meta}</SecMeta>}
        <Chevron $open={open}><Icon name="faChevronDown" /></Chevron>
      </SectionHead>
      <SectionBody $open={open}>
        <div>{children}</div>
      </SectionBody>
    </SectionWrap>
  )
}

// Enkle SVG-ikoner for plantekasseformene (matcher gammel konfigurator).
function ShapeIcon({ shape }: { shape: string }) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round' as const }
  switch (shape) {
    case 'square':
      return <svg viewBox="0 0 26 22" aria-hidden><rect x="7" y="3" width="12" height="12" {...stroke} /></svg>
    case 'rect':
      return <svg viewBox="0 0 26 22" aria-hidden><rect x="3" y="5" width="20" height="9" {...stroke} /></svg>
    case 'outside-corner':
      return (
        <svg viewBox="0 0 26 22" aria-hidden style={{ transform: 'rotate(135deg)' }}>
          <path d="M4 4 H22 V10 H10 V18 H4 Z" {...stroke} />
        </svg>
      )
    // Grunnformer for garasjen (templates/garasje.ts) – sett ovenfra.
    case 'plan-rektangel':
      return <svg viewBox="0 0 26 22" aria-hidden><rect x="4" y="5" width="18" height="12" {...stroke} /></svg>
    case 'plan-l':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 5 H22 V17 H12 V11 H4 Z" {...stroke} /></svg>
    case 'plan-t':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M13 3 H21 V19 H13 V14 H5 V8 H13 Z" {...stroke} /></svg>
    case 'plan-u':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M5 3 H21 V19 H5 V14 H14 V8 H5 Z" {...stroke} /></svg>
    case 'inside-corner':
      return (
        <svg viewBox="0 0 26 22" aria-hidden style={{ transform: 'rotate(135deg)' }}>
          <path d="M4 4 H14 V12 H22 V18 H4 Z" {...stroke} />
        </svg>
      )
    // Fuglekasse-modellene (templates/fuglekasse.ts).
    case 'fk-klassisk':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M7 20 V10 L13 4 L19 10 V20 Z M5 11.5 L13 3 L21 11.5" {...stroke} /><circle cx="13" cy="12" r="2" {...stroke} /></svg>
    case 'fk-pulttak':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M8 20 V9 H18 V20 Z M6 10 L20 6" {...stroke} /><circle cx="13" cy="13" r="2" {...stroke} /></svg>
    case 'fk-ahytte':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M5 20 L13 3 L21 20 Z" {...stroke} /><circle cx="13" cy="13" r="2" {...stroke} /></svg>
    case 'fk-funkis':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M8 18 V8 H18 V18 Z M4 7 H22 M6 20 H20" {...stroke} /><circle cx="11" cy="12" r="1.8" {...stroke} /></svg>
    case 'fk-halvapen':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M8 9 V20 H18 V9 M6 10 L20 6 M8 14 H18" {...stroke} /></svg>
    case 'fk-laft':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M7 20 V10 M19 20 V10 M5 20 H21 M5 16.5 H21 M5 13 H21 M4 11 L13 3 L22 11" {...stroke} /><circle cx="13" cy="14.7" r="1.6" {...stroke} /></svg>
    case 'fk-foring':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 18 H22 M4 16 V18 M22 16 V18 M7 18 V10 L13 5 L19 10 V18 M5 11 L13 4 L21 11" {...stroke} /></svg>
    // Hagebenk-modellene (templates/hagebenk.ts), sett fra siden.
    case 'hb-apen':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 8 H22 V19 H18.5 V11.5 H7.5 V19 H4 Z" {...stroke} /></svg>
    case 'hb-rygg':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M22 11 V20 H18.5 V14.5 H10 M9 20 H5.5 L7 13 L4 2 H7.5 L10 11 H22 M10 14.5 L9 20" {...stroke} /></svg>
    case 'hb-arm':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M22 8 V20 H18.5 V14.5 H10 M9 20 H5.5 L7 13 L4 2 H7.5 L10 11.5 H18.5 M10 14.5 L9 20 M9 8 H22 M18.5 8 V14.5" {...stroke} /></svg>
    // Hagemøbler i samme serie (hagebord.ts, hagesofa.ts, hjornesofa.ts).
    case 'hm-bord-spise':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 5 H23 V20 H20 V8.5 H6 V20 H3 Z" {...stroke} /></svg>
    case 'hm-bord-sofa':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 10 H23 V19 H20 V13.5 H6 V19 H3 Z" {...stroke} /></svg>
    case 'hm-sofa-stol':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M7 19 V9 M19 19 V9 M7 15 H19 M9 12 V4 H17 V12 Z M5 9 H9 M17 9 H21" {...stroke} /></svg>
    case 'hm-sofa-to':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 19 V9 M22 19 V9 M4 15 H22 M6 12 V5 H20 V12 Z M13 5 V12" {...stroke} /></svg>
    case 'hm-sofa-tre':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 19 V9 M24 19 V9 M2 15 H24 M4 12 V5 H22 V12 Z M10 5 V12 M16 5 V12" {...stroke} /></svg>
    case 'hm-hjorne-fire':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 3 H23 V17 H16 V10 H3 Z M9.5 3 V10 M16 3 V10 M16 10 H23" {...stroke} /></svg>
    case 'hm-hjorne-fem':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 2 H23 V21 H16 V9 H3 Z M9.5 2 V9 M16 2 V9 M16 9 H23 M16 15 H23" {...stroke} /></svg>
    case 'hm-kasse-lav':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 8 H24 V10.5 H2 Z M4 10.5 V19 M22 10.5 V19 M4 17 H22 M4 13.7 H22" {...stroke} /></svg>
    case 'hm-kasse-hoy':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 3 H24 V5.5 H2 Z M4 5.5 V20 M22 5.5 V20 M4 18 H22 M4 14 H22 M4 9.7 H22" {...stroke} /></svg>
    // Levegg, utedusj, solseng, hagebod og lekehus.
    case 'lv-rett':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 4 H23 M5 4 V20 M21 4 V20 M5 8 H21 M5 12 H21 M5 16 H21" {...stroke} /></svg>
    case 'lv-vinkel':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 9 L10 4 H24 M4 8 V20 M10 4 V16 M22 4 V16 M10 8 H22 M10 12 H22 M4 12 L10 8 M4 16 L10 12" {...stroke} /></svg>
    case 'lv-kasse':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 3 H23 M5 3 V12 M21 3 V12 M5 6 H21 M5 9 H21 M3 13 H23 V20 H3 Z M3 16.5 H23" {...stroke} /></svg>
    case 'ud-apen':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M7 20 V6 H15 M15 6 V8 M12 8 H18 M13 11 V13 M17 11 V13 M15 11 V14 M4 20 H22" {...stroke} /></svg>
    case 'ud-vinkel':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 20 V3 M4 7 H8 M4 11 H8 M4 15 H8 M8 20 V3 H16 V6 M13 6 H19 M14 9 V11 M18 9 V11 M16 9 V12 M3 20 H22" {...stroke} /></svg>
    case 'ud-skjermet':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 20 V3 M22 20 V3 M4 3 H22 M13 3 V6 M10 6 H16 M11 9 V11 M15 9 V11 M13 9 V12 M4 20 H22" {...stroke} /></svg>
    case 'ss-enkel':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 15 H24 M4 15 V19 M22 15 V19 M2 12 H14 L22 6" {...stroke} /></svg>
    case 'ss-dobbel':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 16 H24 M4 16 V20 M22 16 V20 M2 13 H14 L22 8 M5 10 H14 L21 4" {...stroke} /></svg>
    case 'bod-liten':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M6 7 L20 4 M7.5 7 V20 H18.5 V4.5 M11 20 V10 H15.5 V20" {...stroke} /></svg>
    case 'bod-bod':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 7 L24 4 M4 7 V20 H22 V4.5 M7 20 V10 H12 V20 M15 10 H20 V13 H15 Z" {...stroke} /></svg>
    case 'bod-ved':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M1 7 L25 4 M3 7 V20 H23 V4.5 M6 20 V10 H10 V20 M14 20 V9 H23 M14 16.5 H23 M14 13 H23" {...stroke} /></svg>
    case 'lh-hytte':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 11 L13 3 L22 11 M6 9.5 V20 H20 V9.5 M9 20 V13 H12.5 V20 M15 13 H18 V16 H15 Z" {...stroke} /></svg>
    case 'lh-butikk':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M4 9 L13 3 L22 9 M6 8 V20 H20 V8 M8 20 V12 H11 V20 M13 12 H18.5 V15 M12.5 15 H19.5" {...stroke} /></svg>
    case 'lh-veranda':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 10 L6 4 H20 L24 10 Z M4 10 V20 H22 V10 M7 20 V13 H10 V20 M15 10 V20 M15 16 H22" {...stroke} /></svg>
    // Arbeidsbenk-nivåene (templates/arbeidsbenk.ts).
    case 'ab-enkel':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 7 H23 V10 H3 Z M6 10 V20 M20 10 V20 M6 16 H20" {...stroke} /></svg>
    case 'ab-verksted':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M3 6 H23 V10 H3 Z M6 10 V20 M20 10 V20 M6 17 H20 M3 10 V13 H8" {...stroke} /><circle cx="12" cy="8" r="0.6" {...stroke} /><circle cx="16" cy="8" r="0.6" {...stroke} /></svg>
    case 'ab-snekker':
      return <svg viewBox="0 0 26 22" aria-hidden><path d="M2 5 H24 V10 H2 Z M6 10 V20 M20 10 V20 M5 17 H21 M2 10 V14 H7 M24 5 V12 M13 10 V17" {...stroke} /></svg>
    default:
      return null
  }
}

export default function DesignerPage() {
  const navigate = useNavigate()
  const { produktId } = useParams<{ produktId?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const { loading: authLoading, firebaseUser, isAdmin } = useAuthContext()
  const uid = firebaseUser?.uid
  useScrollLock(true)

  const template = produktId ? getTemplate(produktId) : undefined

  useSEO({
    title: template
      ? `${template.navn} – tegn i 3D & få materialliste | Minio`
      : '3D-design – tegn uteprosjektet selv | Minio',
    // Meta-beskrivelsen må holde seg under ~155 tegn; `beskrivelse` er skrevet
    // for produktvelgeren og er for lang, så malene har en egen `seoBeskrivelse`.
    description: template
      ? template.seoBeskrivelse ?? `${template.beskrivelse} Få materialliste, prisestimat og byggeplan.`.slice(0, 155)
      : 'Design uteprosjektet ditt i 3D – gratis. Tegn terrasse, pergola, carport, utekjøkken eller plantekasse, og få materialliste, prisestimat og byggeplan.',
    keywords: template?.seoNokkelord ?? (template
      ? `${template.navn.toLowerCase()} 3d, tegne ${template.navn.toLowerCase()}, ${template.navn.toLowerCase()} materialliste, bygge ${template.navn.toLowerCase()}, ${template.navn.toLowerCase()} byggeplan, design selv`
      : '3d design, terrasse, pergola, carport, utekjøkken, plantekasse, materialliste, byggeplan, tegne selv'),
    ogImage: template?.bilde,
    ogImageAlt: template ? `${template.navn} tegnet i Minios 3D-designer` : 'Minios 3D-designverktøy',
    jsonLd: template
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            '@id': `https://minio.no/designverktoy/${template.id}#app`,
            name: `${template.navn} – 3D-designer`,
            url: `https://minio.no/designverktoy/${template.id}`,
            applicationCategory: 'DesignApplication',
            operatingSystem: 'Web',
            inLanguage: 'nb-NO',
            description: template.beskrivelse,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'NOK' },
          },
          ...(template.seoProdukt
            ? [{
                '@context': 'https://schema.org',
                '@type': 'Product',
                '@id': `https://minio.no/designverktoy/${template.id}#plan`,
                name: template.seoProdukt.navn,
                description: template.seoProdukt.beskrivelse,
                image: template.bilde ? `https://minio.no${template.bilde}` : undefined,
                brand: { '@type': 'Brand', name: 'Minio' },
                category: 'Byggeplan / monteringsanvisning (PDF)',
                offers: template.seoProdukt.tilbud.map((t) => ({
                  '@type': 'Offer',
                  name: t.navn,
                  price: String(t.pris),
                  priceCurrency: 'NOK',
                  availability: 'https://schema.org/InStock',
                  url: `https://minio.no/designverktoy/${template.id}`,
                })),
              }]
            : []),
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Hjem', item: 'https://minio.no/' },
              { '@type': 'ListItem', position: 2, name: '3D-design', item: 'https://minio.no/designverktoy' },
              { '@type': 'ListItem', position: 3, name: template.navn, item: `https://minio.no/designverktoy/${template.id}` },
            ],
          },
        ]
      : undefined,
  })

  const [config, setConfig] = useState<DesignConfig>(() => (template ? { ...template.defaultConfig } : {}))
  // Alltid komplett config: ved direkte-navigasjon kan `config` mangle nøkler i
  // rendringen før reset-effekten kjører. Fletter inn defaults så beregn/3D
  // aldri leser undefined-felter.
  const cfg = useMemo(() => (template ? { ...template.defaultConfig, ...config } : config), [template, config])

  // Nullstill mål synkront når produktet byttes – FØR 3D-en rendrer – slik at
  // viewporten aldri ser forrige modells config (som blør inn via cfg-fletten
  // og gir feil innramming/zoom på den nye modellen). Reset-effekten under
  // håndterer resten av UI-staten.
  const prevTemplateIdRef = useRef(template?.id)
  if (template && template.id !== prevTemplateIdRef.current) {
    prevTemplateIdRef.current = template.id
    setConfig((c) => medByggested({ ...template.defaultConfig }, c))
  }
  const [dragLabel, setDragLabel] = useState<string | null>(null)
  const [shadows, setShadows] = useState(true)
  const [viewMode, setViewMode] = useState<string>('assembled')
  const [explodeAmt, setExplodeAmt] = useState(1) // manuell splittgrad (0–1.5)
  // Byggetrinn-visning («Bygg steg for steg») og hva modellen inneholder.
  const [modellInfo, setModellInfo] = useState<{ trinn: number[]; parts: string[] }>({ trinn: [], parts: [] })
  const [byggetrinn, setByggetrinn] = useState<number | null>(null)
  const [trinnSpill, setTrinnSpill] = useState(false)
  // Smal skjerm (mobil): andre overlegg → andre innfelt for innrammingen.
  const [smal, setSmal] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 900)
  useEffect(() => {
    const f = () => setSmal(window.innerWidth <= 900)
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  const [showcase, setShowcase] = useState(false) // «vis frem»-animasjon
  const [showHandles, setShowHandles] = useState(true)
  const [lightIntensity, setLightIntensity] = useState(1)
  const [sunAzimuth, setSunAzimuth] = useState(40)
  const [sunElevation, setSunElevation] = useState(55)
  const [fog, setFog] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [woodTexture, setWoodTexture] = useState(true)
  // Skjul kledning/tak/gulv for å se konstruksjonen (stenderverk, bjelkelag, sperrer).
  const [hideKledning, setHideKledning] = useState(false)
  const [hideTak, setHideTak] = useState(false)
  const [hideGulv, setHideGulv] = useState(false)
  // «Kledning» skjuler alt utvendig skall: bordkledning ('kledning') og
  // carportens vegg-/akrylpaneler ('vegg').
  const hiddenParts = [hideKledning ? 'kledning,vegg' : '', hideTak ? 'tak' : '', hideGulv ? 'gulv' : ''].filter(Boolean).join(',')
  const [paintMode, setPaintMode] = useState(false)
  const [configOpen, setConfigOpen] = useState(true)
  // Visning-innstillingene er sekundære – slått sammen/skjult som standard så
  // de kommersielle valgene (byggeplan/byggesøknad) får plass øverst i raden.
  const [viewSettingsOpen, setViewSettingsOpen] = useState(false)
  const viewSettingsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!viewSettingsOpen) return
    const onDown = (e: PointerEvent) => {
      if (!viewSettingsRef.current?.contains(e.target as Node)) setViewSettingsOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [viewSettingsOpen])
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const viewMenuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!viewMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!viewMenuRef.current?.contains(e.target as Node)) setViewMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [viewMenuOpen])
  // Panelet har to faner: «Tilpass» (konfigurasjon) og «Bestill» (leveranser).
  const [panelFane, setPanelFane] = useState<'tilpass' | 'bestill'>('tilpass')
  const [productMenuOpen, setProductMenuOpen] = useState(false)
  const productMenuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!productMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!productMenuRef.current?.contains(e.target as Node)) setProductMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [productMenuOpen])
  const [overrides, setOverrides] = useState<Record<string, { treslag: string; farge: string }>>({})
  // Penselen har egen tilstand (uavhengig av modellens standardmateriale).
  const [brush, setBrush] = useState<Record<string, string>>({ treslag: 'impregnert', farge: 'ubehandlet' })
  const explode = viewMode === 'explode' ? explodeAmt : 0
  // 3D-scenen (og dens overlegg) vises kun i montert/splitt – ikke i 2D-modusene.
  const is3D = viewMode === 'assembled' || viewMode === 'explode'
  // Plantekasse er helt gratis: materialliste, 2D-plan, nedlasting og utskrift
  // er alltid åpne. For alle andre produkter styres opplåsingen av kode/betaling.
  // Helt gratis produkt, eller gratis bare for enkle varianter (gratisNar).
  const gratis = template?.gratisNar ? template.gratisNar(cfg) : !!template?.gratis
  // Kode-basert opplåsing (demo/tilgangskode) gjelder hele økten og gir tilgang
  // til alle leveranser. Betalt/kjøpt tilgang leses per leveranse fra designet.
  const [codeUnlockAll, setCodeUnlockAll] = useState(false)
  // Admin åpnet et kundedesign via ?design=<id> fra /admin/foresporsler, og
  // kan da laste ned byggeplanen manuelt for å sende den til kunden. Låser
  // bare opp for økten – ingenting skrives til designet.
  const [adminVisning, setAdminVisning] = useState(false)
  const [codeErr, setCodeErr] = useState(false)
  const [codeErrMsg, setCodeErrMsg] = useState('')
  const [codeBusy, setCodeBusy] = useState(false)
  // Id-en til den første seksjonen som rendres (rekkefølge: form → preset → mål).
  const forsteSeksjon = template?.former ? 'form' : template?.presets?.length ? 'preset' : 'mal'
  const [openSection, setOpenSection] = useState<string>(forsteSeksjon)
  const toggleSection = (id: string) => setOpenSection((cur) => (cur === id ? '' : id))
  const [showCode, setShowCode] = useState(false)
  /** Gavekortsaldo – hentes når kjøpsmodalen åpnes. */
  const [kreditt, setKreditt] = useState<number | null>(null)
  const [pakkeLedig, setPakkeLedig] = useState(false)
  const [unlockedModal, setUnlockedModal] = useState(false)
  // Satt rett etter en betaling: «Takk for kjøpet» + tilgangskoden i vinduet over.
  const [kjopsKode, setKjopsKode] = useState<string | null>(null)
  // Lesevisning av den kjøpte, fryste planen (rotérbar, montert/splitt) og
  // dialogen som vises når kunden har endret designet siden kjøpet.
  const [frozenView, setFrozenView] = useState(false)
  const [offPlanModal, setOffPlanModal] = useState(false)
  const preFrozenRef = useRef<{ config: DesignConfig; overrides: Record<string, { treslag: string; farge: string }> } | null>(null)
  const [prisVersjon, setPrisVersjon] = useState(0)
  const byggepriser = useByggepriser()
  const viewApi = useRef<ViewApi | null>(null)
  const pendingRef = useRef<(() => void) | null>(null)

  // Lagrede design (Firestore) for gjeldende produkt.
  const [savedList, setSavedList] = useState<DesignerProsjekt[]>([])
  const [currentDesignId, setCurrentDesignId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [showMine, setShowMine] = useState(false)
  const [foresporsel, setForesporsel] = useState<Exclude<ForesporselType, 'byggeplan'> | null>(null)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameName, setRenameName] = useState('')
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const [listLoading, setListLoading] = useState(false)
  const currentDesign = savedList.find((d) => d.id === currentDesignId) ?? null
  const dirty =
    !currentDesign ||
    JSON.stringify(config) !== JSON.stringify(currentDesign.config) ||
    JSON.stringify(overrides) !== JSON.stringify(currentDesign.overrides ?? {})

  // Tilgang pr. leveranse (entitlements): gratis produkt, kode-opplåsing hele
  // økten, eller kjøpt tilgang lagret på designet (bakoverkompatibelt med `betalt`).
  const kjoptTilgang = currentDesign ? entitlements(currentDesign) : {}
  // Er det levende designet identisk med den kjøpte, fryste planen? Kun da er
  // nedlasting åpen for et betalt design. Har kunden endret målene etter kjøp,
  // er de «utenfor planen» og må kjøpe på nytt (den fryste planen kan fortsatt
  // lastes ned via lesevisningen). `frosset` mangler på eldre/gratis design.
  const frosset = currentDesign?.frosset
  const paaPlan = paaFrossenPlan(frosset, config, overrides)
  // Søknadsheftet er tatt av salg (se SOKNAD_SALG). Sjekken ligger FØRST i alle
  // tilgangsreglene under, slik at verken gratis-modus, testkoden eller et
  // gammelt kjøp kan låse det opp.
  const avslatt = (vare: Vare): boolean => vare === 'soknad' && !SOKNAD_SALG
  // `har` = eier kunden leveransen i det hele tatt (uavhengig av endringer).
  const har = (vare: Vare): boolean =>
    !avslatt(vare) && (gratis || codeUnlockAll || adminVisning || kjoptTilgang[vare] === true)
  // `harNed` = kan leveransen lastes ned/avsløres nå (eier + på plan).
  const harNed = (vare: Vare): boolean =>
    !avslatt(vare) && (gratis || codeUnlockAll || adminVisning || (kjoptTilgang[vare] === true && paaPlan))
  // Eier byggeplanen, men har endret designet siden kjøp → låst til re-kjøp.
  const utenforPlan = (vare: Vare): boolean =>
    !avslatt(vare) && !gratis && !codeUnlockAll && !adminVisning && kjoptTilgang[vare] === true && !paaPlan
  // «unlocked» = byggeplan-nivået (mål, kappliste, plan-PDF). Beholdt navn for
  // å unngå churn i visningen; søknad/CNC sjekkes eksplisitt med `harNed()`.
  const unlocked = harNed('plan')

  // Kjør handlingen hvis leveransen kan lastes ned nå. Ellers: har kunden kjøpt
  // men endret designet, tilby lesevisning/re-kjøp; hvis ikke kjøpt, be om
  // koden/betaling og husk handlingen til etter opplåsing.
  const gate = (vare: Vare, action: () => void) => {
    if (avslatt(vare)) { flash('Byggesøknad-hefte kommer snart.'); return }
    if (harNed(vare)) { action(); return }
    if (utenforPlan(vare)) { pendingRef.current = action; setOffPlanModal(true); return }
    if (apneKjop()) pendingRef.current = action
  }

  // ── Innlogging ──
  // Alle kan tegne. Kontoen trengs først når noe skal lagres, kjøpes eller
  // sendes til oss, og da fortsetter kunden der hen var etter innloggingen.
  const [login, setLogin] = useState<LoginGrunn | null>(null)
  /** Sann når kunden alt er innlogget; ellers vises innloggingen. */
  const krevInnlogging = (grunn: LoginGrunn): boolean => {
    if (uid) return true
    setLogin(grunn)
    trackEvent('innlogging_vist', 'designer', grunn)
    return false
  }
  /** Åpner kjøpsvinduet, eller innloggingen først. Sann når vinduet åpnes. */
  const apneKjop = (): boolean => {
    trackEvent('byggeplan_klikk', 'designer', template?.id, planPris)
    if (!krevInnlogging('kjop')) return false
    setShowCode(true)
    return true
  }
  const apneForesporsel = (type: 'ferdig' | 'materialpakke') => {
    if (krevInnlogging(type)) setForesporsel(type)
  }
  useEffect(() => {
    if (!uid || !login) return
    setLogin(null)
    trackEvent('innlogging_fullfort', 'designer', login)
    if (login === 'lagre') beginNaming()
    else if (login === 'mine') setShowMine(true)
    else if (login === 'kjop') setShowCode(true)
    else if (login !== 'lenke') setForesporsel(login)
    // Kjøres når innloggingen er i havn; `beginNaming` er en vanlig funksjon.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, login])
  // Lenker til et lagret design (kvittering, retur fra betaling) krever kontoen.
  const lenkeHandtert = useRef(false)
  useEffect(() => {
    if (authLoading || lenkeHandtert.current) return
    lenkeHandtert.current = true
    if (['design', 'vipps', 'stripe'].some((k) => searchParams.get(k))) krevInnlogging('lenke')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading])

  // ── Måling: åpnet → endret → byggeplan_klikk → begin_checkout → purchase ──
  useEffect(() => {
    if (template) trackEvent('designer_apnet', 'designer', template.id)
  }, [template])
  const endringSporet = useRef<string | null>(null)
  /** Første gang kunden selv endrer noe på denne modellen. */
  const sporEndring = () => {
    if (!template || endringSporet.current === template.id) return
    endringSporet.current = template.id
    trackEvent('designer_endret', 'designer', template.id)
  }

  const flash = (m: string) => { setToast(m); window.setTimeout(() => setToast(''), 2200) }

  // ── Ferdige oppsett (presets) – innebygde + admin-endringer fra Firestore ──
  const [presetDocs, setPresetDocs] = useState<PresetDoc[]>([])
  const [presetVersjon, setPresetVersjon] = useState(0)
  const [redigerPreset, setRedigerPreset] = useState<Preset | 'ny' | null>(null)
  useEffect(() => {
    if (!template) return
    let avbrutt = false
    hentPresetDocs(template.id).then((d) => { if (!avbrutt) setPresetDocs(d) }).catch(() => { if (!avbrutt) setPresetDocs([]) })
    return () => { avbrutt = true }
  }, [template, presetVersjon])
  const presets = useMemo(
    () => slaSammen((template?.presets ?? []) as Array<{ id: string; navn: string; beskrivelse?: string; config: Record<string, unknown> }>, presetDocs),
    [template, presetDocs],
  )
  const skjulteInnebygde = (template?.presets ?? []).filter((p) => presetDocs.some((d) => d.presetId === p.id && d.slettet))
  const brukPreset = (pr: Preset) => {
    patch(pr.config as Partial<DesignConfig>)
    if (pr.overrides) setOverrides(pr.overrides)
  }

  // ── Ferdigdesign (butikken) ──
  // `ferdig` er ferdigdesignet som gjelder nå: åpnet via ?ferdig=<slug> («Tilpass
  // i designverktøyet» / admin redigerer), eller kilden til et kjøpt design
  // (currentDesign.ferdigDesignId). Så lenge designet er uendret gjelder
  // ferdigdesignets egen pris – serveren håndhever det samme.
  const [ferdig, setFerdig] = useState<FerdigDesign | null>(null)
  const [visPubliser, setVisPubliser] = useState(false)
  const ferdigParamHandtert = useRef(false)
  useEffect(() => {
    const slug = searchParams.get('ferdig')
    if (!slug || !template || ferdigParamHandtert.current) return
    ferdigParamHandtert.current = true
    void hentFerdigDesign(slug).then((f) => {
      if (!f || f.templateId !== template.id) return
      setConfig(lagretConfig(template, f.config))
      setOverrides(f.overrides ?? {})
      setFerdig(f)
      flash(`Åpnet «${f.navn}»`)
      // «Rediger eller fjern» fra produktsiden: åpne butikk-vinduet med én gang.
      if (searchParams.get('rediger') === '1') setVisPubliser(true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template])
  const kildeFerdigId = currentDesign?.ferdigDesignId
  useEffect(() => {
    if (!kildeFerdigId) return
    let avbrutt = false
    void hentFerdigDesign(kildeFerdigId).then((f) => { if (!avbrutt && f) setFerdig(f) })
    return () => { avbrutt = true }
  }, [kildeFerdigId])
  const ferdigPrisGjelder = !!ferdig && ferdig.publisert && ferdig.templateId === template?.id && erUendret(ferdig, config, overrides)
  /** Prisen kunden betaler for byggeplanen akkurat nå (visning – serveren er autoritativ). */
  const planPris = ferdigPrisGjelder ? ferdig!.pris : (template ? template.planPris?.(config) ?? template.fraPris ?? 0 : 0)

  // Fra butikken: ?design=<id>&kjop=1 → åpne kjøpet når designet er lastet.
  const kjopParamHandtert = useRef(false)
  useEffect(() => {
    if (kjopParamHandtert.current || searchParams.get('kjop') !== '1') return
    if (!currentDesignId || currentDesignId !== searchParams.get('design')) return
    kjopParamHandtert.current = true
    setPanelFane('bestill')
    setShowCode(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDesignId])

  // prisVersjon tvinger ny beregning når en pris endres (leses fra global prisliste).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const bom = useMemo(() => (template ? template.beregn(cfg) : null), [template, cfg, prisVersjon])

  // Nøkkel for å bygge forhåndsvisning/2D-ark på nytt når designet endres.
  const planNokkel = JSON.stringify({ id: template?.id, cfg, overrides, navn: currentDesign?.navn, prisVersjon })
  const [visPlan, setVisPlan] = useState<{ start?: Utvalg } | null>(null)
  const apnePlan = (sted: string, start?: Utvalg) => {
    trackEvent('plan_forhandsvist', 'designer', sted)
    setVisPlan({ start })
  }

  const endrePris = (id: string, verdi: number) => {
    settPris(id, verdi)
    setPrisVersjon((v) => v + 1)
  }

  // Nullstill designet når produktet (URL-en) endres.
  useEffect(() => {
    if (!template) return
    setFrozenView(false)
    preFrozenRef.current = null
    setConfig((c) => medByggested({ ...template.defaultConfig }, c))
    setCodeUnlockAll(false)
    setAdminVisning(false)
    setCodeErr(false)
    setShowCode(false)
    // Har produktet en egen arbeidsflate (planeditoren), er den første steg i
    // flyten – layout før alt annet – så det er der man lander.
    setViewMode(PRODUKT_EDITORER[template.id]?.find((e) => e.hovedflate)?.id ?? 'assembled')
    setOverrides({})
    setPaintMode(false)
    setShowcase(false)
    setCurrentDesignId(null)
    setBrush({ treslag: String(template.defaultConfig.treslag), farge: String(template.defaultConfig.farge) })
    setOpenSection(template.former ? 'form' : template.presets?.length ? 'preset' : 'mal')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produktId])

  // Fjern markering når modellen bygges om (mål/materialer endres).
  useEffect(() => { setSelectedPart(null) }, [config, overrides, woodTexture])

  const paintPart = (pid: string) => {
    sporEndring()
    setOverrides((o) => ({ ...o, [pid]: { treslag: brush.treslag, farge: brush.farge } }))
  }

  const chooseProduct = (id: string) => navigate(`/designverktoy/${id}`)

  const planArgs = (medBilder: boolean | 'forside' = true): PlanArgs | null => {
    if (!template || !bom) return null
    const v = medBilder ? viewApi.current : null
    // Bilder i fast format (uavhengig av skjermen): forside + ett per byggetrinn.
    const trinnBilder = v && medBilder === true && modellInfo.trinn.length > 1
      ? modellInfo.trinn.map((t) => ({ trinn: t, bilde: v.snapshot(0, 'iso', { bredde: 1100, hoyde: 780, maksTrinn: t }) }))
      : []
    return {
      template,
      config: cfg,
      bom,
      designNavn: currentDesign?.navn,
      kunde: firebaseUser?.displayName ?? undefined,
      montering: template.montering?.(cfg) ?? [],
      deler: template.kappliste?.(cfg) ?? [],
      raad: template.raad?.(cfg) ?? [],
      byggeregler: template.byggeregler?.(cfg),
      images: {
        assembled: v?.snapshot(0, 'iso', { bredde: 1700, hoyde: 1100 }) ?? undefined,
        trinn: trinnBilder,
      },
      // Søknadssettet (plan + fasader + snitt) foretrekkes som formtegninger.
      tegning: template.soknadTegning?.(cfg) ?? template.tegning2D?.(cfg),
      konfig: [...konfigTekst(template, cfg, overrides).split('\n'), ...(visByggested ? byggestedTekst(cfg) : [])].filter(Boolean),
      // Bare templatets eget anslag – byggeplanen anslår ellers ut fra modellen.
      arbeidstimer: bom.arbeidstimer,
    }
  }

  const smakebit = (sted: string) => (
    <PlanSmakebit lagArgs={() => planArgs('forside')} nokkel={planNokkel} laast={!unlocked} onApne={(s) => apnePlan(sted, s)} />
  )

  const runExport = async (mode: 'pdf' | 'print') => {
    const a = planArgs()
    if (!a) return
    try {
      if (mode === 'pdf') { flash('Lager byggeplan …'); await planPdf(a) }
      else planUtskrift(a)
    } catch (e) {
      console.error('Byggeplan-eksport feilet:', e)
      flash('Kunne ikke lage PDF – prøv igjen, eller bruk Chrome hvis du er i Safari.')
    }
  }

  const exportPlan = (mode: 'pdf' | 'print') => gate('plan', () => void runExport(mode))

  const soknadArgs = (): SoknadArgs | null => {
    if (!template?.soknadTegning) return null
    return {
      template,
      config,
      tegning: template.soknadTegning(cfg),
      byggeregler: template.byggeregler?.(cfg),
      arealM2: bom?.arealM2,
      designNavn: currentDesign?.navn,
      images: { assembled: viewApi.current?.snapshot(0, 'iso') ?? '' },
    }
  }

  const exportSoknad = (mode: 'pdf' | 'print') =>
    gate('soknad', async () => {
      const s = soknadArgs()
      if (!s) return
      try {
        if (mode === 'pdf') { flash('Lager byggesøknad-hefte …'); await byggesoknadPdf(s) }
        else byggesoknadUtskrift(s)
      } catch (e) {
        console.error('Byggesøknad-eksport feilet:', e)
        flash('Kunne ikke lage hefte – prøv igjen, eller bruk Chrome hvis du er i Safari.')
      }
    })

  // Manuell kamera-navigasjon stopper «vis frem» før den kjører kommandoen.
  const nav = (fn: () => void) => { setShowcase(false); fn() }

  const verifyCode = async (v: string) => {
    // Testkoden finnes bare når VITE_DESIGNER_DEMO_CODE er satt (aldri i
    // produksjon) og låser opp for økten uten å skrive noe til Firestore.
    if (DEMO_CODE !== '' && v === DEMO_CODE) {
      setCodeErr(false)
      setCodeErrMsg('')
      setShowCode(false)
      setCodeUnlockAll(true)
      setUnlockedModal(true)
      return
    }
    if (!currentDesign) {
      setCodeErr(true)
      setCodeErrMsg('Åpne designet koden gjelder for, og prøv igjen.')
      return
    }

    // Ekte kode verifiseres på serveren, som også skriver entitlements –
    // `betalt`/`kjopt`/`frosset` er server-only i firestore.rules.
    setCodeBusy(true)
    const res = await losInnTilgangskode(currentDesign.id, v)
    setCodeBusy(false)
    if (!res.ok) {
      setCodeErr(true)
      setCodeErrMsg(res.message ?? '')
      return
    }

    setCodeErr(false)
    setCodeErrMsg('')
    setShowCode(false)
    // Hent designet på nytt: serveren har satt betalt, kjopt og frysningen.
    const oppdatert = await getProsjekt(currentDesign.id)
    if (oppdatert) setSavedList((prev) => prev.map((d) => (d.id === oppdatert.id ? oppdatert : d)))
    // Ikke kjør nedlastingen automatisk: den er asynkron (html2canvas) og
    // mister «user activation», så nettleseren blokkerer nedlastingen. Vis i
    // stedet en bekreftelses-modal med en eksplisitt nedlastingsknapp.
    setUnlockedModal(true)
  }

  // Kjør den ventende eksporten fra en fersk knappetrykk-gest (modalen).
  const runPending = () => {
    const action = pendingRef.current
    pendingRef.current = null
    setUnlockedModal(false)
    action?.()
  }
  const closeUnlocked = () => { pendingRef.current = null; setUnlockedModal(false); setKjopsKode(null) }

  // Lenken i kvitterings-e-posten (?kode=) og «Last ned» fra butikken
  // (?lastned=1): åpne nedlastingen direkte når designet er lastet. Er planen
  // ikke låst opp ennå, løses koden inn først.
  const nedlastingHandtert = useRef(false)
  useEffect(() => {
    if (nedlastingHandtert.current || !currentDesign || currentDesign.id !== searchParams.get('design')) return
    const kode = searchParams.get('kode')
    if (!kode && searchParams.get('lastned') !== '1') return
    nedlastingHandtert.current = true
    if (unlocked) setUnlockedModal(true)
    else if (kode) void verifyCode(kode)
    searchParams.delete('kode')
    searchParams.delete('lastned')
    setSearchParams(searchParams, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDesign, unlocked])

  // Last brukerens lagrede design for gjeldende produkt, og åpne et bestemt
  // design hvis URL-en ber om det (?design=<id>). Sistnevnte brukes av
  // /admin/foresporsler: admin kan lese kundens design (firestore.rules) og
  // laste ned byggeplanen manuelt for å sende den til kunden.
  const designParamHandtert = useRef(false)
  useEffect(() => {
    if (!uid || !produktId) {
      setSavedList([])
      setCurrentDesignId(null)
      setAdminVisning(false)
      return
    }
    let avbrutt = false
    setListLoading(true)
    ;(async () => {
      const mine = await getBrukerProsjekter(uid, produktId).catch(() => [])
      const onsketId = designParamHandtert.current ? null : searchParams.get('design')
      designParamHandtert.current = true
      // Andres design hentes separat – getBrukerProsjekter spør bare på egen uid.
      let annet: DesignerProsjekt | null = null
      if (onsketId && !mine.some((d) => d.id === onsketId)) {
        annet = await getProsjekt(onsketId).catch(() => null)
        if (annet?.templateId !== produktId) annet = null
      }
      if (avbrutt) return
      const hentet = annet ? [annet, ...mine] : mine
      // Et design lagret mens lista ble hentet (rett etter innlogging) må ikke falle ut.
      setSavedList((prev) => [
        ...prev.filter((d) => d.userId === uid && d.templateId === produktId && !hentet.some((h) => h.id === d.id)),
        ...hentet,
      ])
      setListLoading(false)
      const aapne = annet ?? mine.find((d) => d.id === onsketId)
      if (!aapne) return
      openDesign(aapne)
      // Fremmed design + admin = manuell nedlasting for kunden. Egne design
      // følger vanlige tilgangsregler.
      if (aapne.userId !== uid && isAdmin) setAdminVisning(true)
    })()
    return () => { avbrutt = true }
    // searchParams/isAdmin leses bevisst uten å være avhengigheter: ?design
    // håndteres én gang (designParamHandtert), ellers ville ?vipps-opprydding
    // laste listen på nytt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, produktId])

  const forslagNavn = () => `${template?.navn ?? 'Design'} ${savedList.length + 1}`

  const beginNaming = () => {
    if (!template || !krevInnlogging('lagre')) return
    setNameInput(currentDesign?.navn ?? forslagNavn())
    setEditingName(true)
  }

  const handleSave = async () => {
    if (!template || busy || !krevInnlogging('lagre')) return
    // Admin ser på kundens design – det skal ikke skrives til (og reglene
    // ville uansett avvist skrivingen).
    if (adminVisning) { flash('Kundens design – kan ikke lagres herfra'); return }
    if (currentDesignId) {
      setBusy(true)
      try {
        await oppdaterProsjekt(currentDesignId, { config, overrides })
        setSavedList((prev) => prev.map((d) => (d.id === currentDesignId ? { ...d, config, overrides } : d)))
        flash('Lagret')
      } catch { flash('Kunne ikke lagre') } finally { setBusy(false) }
    } else {
      beginNaming()
    }
  }

  /** Oppretter et nytt design av det kunden ser nå. Viser feilen selv og gir da null. */
  const lagreNytt = async (navn: string): Promise<DesignerProsjekt | null> => {
    if (!uid || !template) return null
    setBusy(true)
    try {
      const p = await opprettProsjekt({
        userId: uid, templateId: template.id, navn, config, overrides,
        // Uendret design fra butikken beholder butikkprisen – også på serveren.
        ...(ferdigPrisGjelder && ferdig ? { ferdigDesignId: ferdig.id } : {}),
      })
      setSavedList((prev) => [p, ...prev])
      setCurrentDesignId(p.id)
      trackEvent('design_lagret', 'designer', template.id)
      return p
    } catch (e) {
      flash(e instanceof MaksDesignError ? e.message : 'Kunne ikke lagre')
      return null
    } finally { setBusy(false) }
  }

  /**
   * Designet kjøpet gjelder. Planen lages (og fryses) fra det LAGREDE designet
   * på serveren, så et nytt design lagres automatisk her. Endringer i et
   * design kunden alt har lagret, overskrives aldri uten at hen ber om det.
   */
  const designForKjop = async (): Promise<DesignerProsjekt | null> => {
    if (busy) return null
    if (!currentDesign) return lagreNytt(forslagNavn())
    if (dirty) { flash('Lagre endringene først – byggeplanen lages fra det lagrede designet'); return null }
    return currentDesign
  }

  // Inline navngiving (ved tittelen): oppretter nytt eller gir nytt navn.
  const commitName = async () => {
    setEditingName(false)
    const navn = nameInput.trim()
    if (!navn || !uid || !template || busy) return
    if (currentDesignId) {
      if (navn === currentDesign?.navn) return
      setBusy(true)
      try {
        await oppdaterProsjekt(currentDesignId, { navn })
        setSavedList((prev) => prev.map((d) => (d.id === currentDesignId ? { ...d, navn } : d)))
        flash('Navn oppdatert')
      } catch { flash('Kunne ikke endre navn') } finally { setBusy(false) }
    } else {
      if (await lagreNytt(navn)) flash('Design lagret')
    }
  }

  const openDesign = (p: DesignerProsjekt) => {
    if (!template) return
    setFrozenView(false)
    preFrozenRef.current = null
    setConfig(lagretConfig(template, p.config))
    setOverrides(p.overrides ?? {})
    setCurrentDesignId(p.id)
    // Tilgang leses fra designets egne entitlements via `har()`; nullstill kun
    // øktens opplåsinger så et nytt design ikke arver forrige opplåsing.
    setCodeUnlockAll(false)
    setAdminVisning(false)
    setViewMode('assembled')
    setPaintMode(false)
    setShowcase(false)
    setShowMine(false)
    flash(`Åpnet «${p.navn}»`)
  }

  // Retur fra Vipps: ?vipps=<prosjektId>. Sjekk status, lås opp ved betalt.
  const vippsHandled = useRef(false)
  useEffect(() => {
    const prosjektId = searchParams.get('vipps')
    if (!prosjektId || !uid || vippsHandled.current) return
    vippsHandled.current = true
    flash('Sjekker betaling …')
    ;(async () => {
      const res = await sjekkVippsStatus(prosjektId)
      if (res.betalt) {
        trackKjop('vipps', kjopsvare())
        // Hent det oppdaterte designet. Serveren har alt satt `kjopt` og fryst
        // designet ved kapring (api/vipps/status.ts), så her leses det bare.
        const oppdatert = await getProsjekt(prosjektId)
        if (oppdatert) {
          openDesign(oppdatert)
          setSavedList((prev) =>
            prev.some((d) => d.id === oppdatert.id) ? prev.map((d) => (d.id === oppdatert.id ? oppdatert : d)) : [oppdatert, ...prev],
          )
        }
        const navn: Record<Vare, string> = {
          plan: 'byggeplanen', soknad: 'søknadsheftet', cnc: 'maskinfilene',
        }
        // Koden er også sendt på e-post; vis den her i tilfelle e-posten treger.
        // (`bundle` finnes ikke i kartet over – den gir «leveransene».)
        const kode = res.tilgangskode ? ` Tilgangskode: ${res.tilgangskode}` : ''
        flash(`Betaling fullført – ${navn[res.vare ?? 'plan'] ?? 'leveransene'} er låst opp!${kode}`)
      } else {
        flash('Betalingen ble ikke fullført.')
      }
      // Fjern ?vipps fra URL-en slik at reload ikke sjekker på nytt.
      searchParams.delete('vipps')
      setSearchParams(searchParams, { replace: true })
    })()
  }, [searchParams, uid, setSearchParams])

  // Retur fra Stripe: ?stripe=<prosjektId>&session=<id>. Webhooken kan ligge
  // litt etter, så status sjekkes noen ganger før vi gir opp.
  const stripeHandled = useRef(false)
  useEffect(() => {
    const prosjektId = searchParams.get('stripe')
    const sessionId = searchParams.get('session') ?? undefined
    if (!prosjektId || !uid || stripeHandled.current) return
    stripeHandled.current = true
    flash('Sjekker betaling …')
    ;(async () => {
      let res = await sjekkStripeStatus(prosjektId, sessionId)
      for (let forsok = 0; !res.betalt && forsok < 8; forsok++) {
        await new Promise((r) => setTimeout(r, 1500))
        res = await sjekkStripeStatus(prosjektId, sessionId)
      }
      if (res.betalt) {
        trackKjop('kort', kjopsvare())
        const oppdatert = await getProsjekt(prosjektId)
        if (oppdatert) {
          openDesign(oppdatert)
          setSavedList((prev) =>
            prev.some((d) => d.id === oppdatert.id) ? prev.map((d) => (d.id === oppdatert.id ? oppdatert : d)) : [oppdatert, ...prev],
          )
        }
        flash('Betaling fullført – byggeplanen er låst opp!')
        setKjopsKode(res.tilgangskode ?? '')
        setUnlockedModal(true)
      } else {
        // Stripe har ikke bekreftet ennå. Går betalingen gjennom, låser
        // webhooken opp planen og sender koden på e-post.
        flash('Vi har ikke fått bekreftet betalingen ennå. Er beløpet trukket, får du koden på e-post så snart den er bekreftet.')
      }
      searchParams.delete('stripe')
      searchParams.delete('session')
      setSearchParams(searchParams, { replace: true })
    })()
    // openDesign er en vanlig funksjon i komponenten – kjøres én gang per retur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, uid, setSearchParams])

  const startRename = (id: string, navn: string) => {
    setRenameId(id)
    setRenameName(navn)
  }

  const doRename = async () => {
    if (!renameId || busy) return
    const navn = renameName.trim()
    if (!navn) return
    setBusy(true)
    try {
      await oppdaterProsjekt(renameId, { navn })
      setSavedList((prev) => prev.map((d) => (d.id === renameId ? { ...d, navn } : d)))
      setRenameId(null)
      flash('Navn oppdatert')
    } catch { flash('Kunne ikke endre navn') } finally { setBusy(false) }
  }

  const removeDesign = async (id: string) => {
    if (busy) return
    setBusy(true)
    try {
      await slettProsjekt(id)
      setSavedList((prev) => prev.filter((d) => d.id !== id))
      if (currentDesignId === id) setCurrentDesignId(null)
    } catch { flash('Kunne ikke slette') } finally { setBusy(false) }
  }

  const nyttDesign = () => {
    if (!template) return
    setFrozenView(false)
    preFrozenRef.current = null
    setConfig((c) => medByggested({ ...template.defaultConfig }, c))
    setOverrides({})
    setCurrentDesignId(null)
    setCodeUnlockAll(false)
    setViewMode('assembled')
    setShowMine(false)
  }

  // Lesevisning av den kjøpte, fryste planen: last frysningens config inn i den
  // levende scenen (så modellen kan roteres og vises montert/splittet), lås
  // redigering, og vis nedlastingslenken tydelig. Den redigerbare tilstanden
  // huskes og gjenopprettes når kunden går tilbake.
  const enterFrozenView = () => {
    if (!template || !currentDesign?.frosset) return
    preFrozenRef.current = { config, overrides }
    setConfig(lagretConfig(template, currentDesign.frosset.config))
    setOverrides(currentDesign.frosset.overrides ?? {})
    setFrozenView(true)
    setPaintMode(false)
    setShowcase(false)
    setViewMode('assembled')
    setOffPlanModal(false)
    setShowMine(false)
  }
  const exitFrozenView = () => {
    if (preFrozenRef.current) {
      setConfig(preFrozenRef.current.config)
      setOverrides(preFrozenRef.current.overrides)
      preFrozenRef.current = null
    }
    setFrozenView(false)
  }

  const kjopsvare = () => ({ id: template?.id ?? '', navn: template?.navn ?? '', pris: planPris })
  const kasse = () => trackKasse(kjopsvare())

  const startVipps = async (vare: Vare | 'bundle' = 'plan') => {
    const design = await designForKjop()
    if (!design) return
    kasse()
    flash('Starter Vipps-betaling …')
    const res = await startVippsBetaling(design, vare)
    if (res.ok && res.redirectUrl) {
      window.location.href = res.redirectUrl
      return
    }
    flash(res.message)
  }

  // Kortbetaling (Stripe) – samme forutsetninger som Vipps: lagret, uendret design.
  const startStripe = async (vare: Vare | 'bundle' = 'plan') => {
    const design = await designForKjop()
    if (!design) return
    kasse()
    const brukKreditt = (kreditt ?? 0) > 0
    flash(brukKreditt ? 'Bruker gavekortet …' : 'Starter kortbetaling …')
    const res = await startStripeBetaling(design, vare, brukKreditt)
    if (res.ok && res.redirectUrl) {
      window.location.href = res.redirectUrl
      return
    }
    if (res.betaltMedKreditt) {
      // Saldoen dekket alt: planen er låst opp på serveren – hent designet på nytt.
      trackKjop('gavekort', kjopsvare())
      const oppdatert = await getProsjekt(design.id)
      if (oppdatert) {
        openDesign(oppdatert)
        setSavedList((prev) => prev.map((d) => (d.id === oppdatert.id ? oppdatert : d)))
      }
      setShowCode(false)
      setKjopsKode(res.tilgangskode ?? '')
      setUnlockedModal(true)
      void hentKreditt().then(setKreditt).catch(() => {})
    }
    flash(res.message)
  }

  // Hagepakken: bruk en ledig plass på det lagrede designet.
  const brukPakke = async () => {
    const design = await designForKjop()
    if (!design) return
    try {
      const r = await brukHagepakke(design.id)
      const oppdatert = await getProsjekt(design.id)
      if (oppdatert) {
        openDesign(oppdatert)
        setSavedList((prev) => prev.map((d) => (d.id === oppdatert.id ? oppdatert : d)))
      }
      setPakkeLedig(false)
      setShowCode(false)
      setKjopsKode(r.tilgangskode)
      setUnlockedModal(true)
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Kunne ikke bruke pakken. Prøv igjen.')
    }
  }
  useEffect(() => {
    if (!showCode || !uid || !plassFor(produktId ?? '')) return
    let avbrutt = false
    hentPakker().then((r) => { if (!avbrutt) setPakkeLedig(harLedig(r.pakker, produktId ?? '')) }).catch(() => {})
    return () => { avbrutt = true; setPakkeLedig(false) }
  }, [showCode, uid, produktId])

  // Gavekortsaldoen vises i kjøpsmodalen – hent den når modalen åpnes.
  useEffect(() => {
    if (!showCode || !uid || !stripeAktiv()) return
    let avbrutt = false
    hentKreditt().then((s) => { if (!avbrutt) setKreditt(s) }).catch(() => {})
    return () => { avbrutt = true }
  }, [showCode, uid])

  // Alle deler (uavhengig av opplåsing) – til 2D-delevisningen; mål skjules når låst.
  const alleDeler = useMemo(() => (template?.kappliste ? template.kappliste(cfg) : []), [template, cfg])
  // Bokstav-merke (A, B, C …) per unik del – kobler 3D, delevisning og PDF.
  const merker = useMemo(() => {
    const m = new Map<string, string>()
    alleDeler.forEach((d, i) => m.set(`${d.navn}|${d.profil}|${d.lengdeCm}`, String.fromCharCode(65 + i)))
    return m
  }, [alleDeler])
  const [hoveredPart, setHoveredPart] = useState<PartInfo | null>(null)
  const [selectedPart, setSelectedPart] = useState<PartInfo | null>(null)
  // Produkter der kunden komponerer modellen selv får sine egne paneler.
  const produktEditorer = useMemo(() => (template ? PRODUKT_EDITORER[template.id] : undefined) ?? [], [template])
  /** Panelet som eier hele arbeidsflaten i gjeldende modus (planeditoren). */
  const hovedflatePanel = produktEditorer.find((ed) => ed.hovedflate && ed.id === viewMode)
  // Klikk i 3D skal gi egenskapene til det man peker på: finn hvilket
  // produktpanel del-id-en hører til, åpne seksjonen og marker elementet.
  const valgtElement = useMemo(() => {
    const pid = selectedPart?.pid
    if (!pid) return null
    for (const ed of produktEditorer) {
      const id = ed.velgFraPid?.(pid)
      if (id) return { seksjon: ed.id, id }
    }
    return null
  }, [selectedPart, produktEditorer])
  useEffect(() => {
    if (valgtElement) setOpenSection(valgtElement.seksjon)
  }, [valgtElement])
  const merkeFor = (p: PartInfo | null) => (p ? merker.get(`${p.navn}|${p.profil}|${p.lengdeCm}`) : undefined)
  const hoveredMerke = merkeFor(hoveredPart)
  const selectedMerke = merkeFor(selectedPart)

  const patch = (p: Partial<DesignConfig>) => {
    sporEndring()
    setConfig((c) => ({ ...c, ...p }) as DesignConfig)
  }

  // ── Bygg steg for steg ──
  const trinnListe = modellInfo.trinn
  const trinnIndeks = byggetrinn === null ? -1 : trinnListe.indexOf(byggetrinn)
  const startTrinn = () => {
    setShowcase(false)
    setViewMode('assembled')
    setByggetrinn(trinnListe[0] ?? null)
    setTrinnSpill(true)
  }
  const stoppTrinn = () => { setByggetrinn(null); setTrinnSpill(false) }
  const gaTilTrinn = (i: number) => {
    setTrinnSpill(false)
    if (i >= trinnListe.length) { setByggetrinn(trinnListe[trinnListe.length - 1] ?? null); return }
    setByggetrinn(trinnListe[Math.max(0, i)] ?? null)
  }
  useEffect(() => {
    if (!trinnSpill || byggetrinn === null) return
    const i = trinnListe.indexOf(byggetrinn)
    if (i < 0 || i >= trinnListe.length - 1) { setTrinnSpill(false); return }
    const t = window.setTimeout(() => setByggetrinn(trinnListe[i + 1]), 1500)
    return () => window.clearTimeout(t)
  }, [trinnSpill, byggetrinn, trinnListe])
  // Ny modell (produkt/mål) avslutter byggetrinn-visningen.
  useEffect(() => { setByggetrinn(null); setTrinnSpill(false) }, [produktId])

  // ── Angre/gjør om (Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z) ──
  // Endringer i rask rekkefølge (slider-dra) slås sammen til ett steg.
  const historikk = useRef<{ fortid: Array<{ c: DesignConfig; o: Record<string, { treslag: string; farge: string }> }>; fremtid: Array<{ c: DesignConfig; o: Record<string, { treslag: string; farge: string }> }>; sist: { c: DesignConfig; o: Record<string, { treslag: string; farge: string }> } | null; tid: number; hopp: boolean }>({ fortid: [], fremtid: [], sist: null, tid: 0, hopp: false })
  const [, setHistVersjon] = useState(0)
  useEffect(() => {
    const h = historikk.current
    const naa = { c: config, o: overrides }
    if (h.hopp) { h.hopp = false; h.sist = naa; return }
    if (h.sist && (JSON.stringify(h.sist.c) !== JSON.stringify(config) || JSON.stringify(h.sist.o) !== JSON.stringify(overrides))) {
      const t = Date.now()
      if (t - h.tid > 600) {
        h.fortid.push(h.sist)
        if (h.fortid.length > 80) h.fortid.shift()
      }
      h.tid = t
      h.fremtid = []
      setHistVersjon((v) => v + 1)
    }
    h.sist = naa
  }, [config, overrides])
  useEffect(() => {
    const h = historikk.current
    h.fortid = []; h.fremtid = []; h.sist = null
    setHistVersjon((v) => v + 1)
  }, [produktId])
  const angre = () => {
    const h = historikk.current
    const forrige = h.fortid.pop()
    if (!forrige || frozenView) return
    if (h.sist) h.fremtid.push(h.sist)
    h.hopp = true
    h.tid = 0
    setConfig(forrige.c)
    setOverrides(forrige.o)
    setHistVersjon((v) => v + 1)
  }
  const gjorOm = () => {
    const h = historikk.current
    const neste = h.fremtid.pop()
    if (!neste || frozenView) return
    if (h.sist) h.fortid.push(h.sist)
    h.hopp = true
    h.tid = 0
    setConfig(neste.c)
    setOverrides(neste.o)
    setHistVersjon((v) => v + 1)
  }
  const kanAngre = historikk.current.fortid.length > 0 && !frozenView
  const kanGjorOm = historikk.current.fremtid.length > 0 && !frozenView
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (!(e.metaKey || e.ctrlKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); angre() }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); gjorOm() }
    }
    window.addEventListener('keydown', tast)
    return () => window.removeEventListener('keydown', tast)
  })

  // ── Del design (lenke med designet kodet i URL-en) ──
  const delDesign = async () => {
    if (!template) return
    const data = JSON.stringify({ c: config, o: overrides })
    const kode = btoa(unescape(encodeURIComponent(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const sti = `/designverktoy/${template.id}`
    const url = `${window.location.origin}${sti}?d=${kode}&utm_source=deling&utm_medium=designlenke`
    try {
      if (navigator.share && smal) {
        await navigator.share({ title: `${currentDesign?.navn ?? template.navn} – Minio`, url })
        trackShare('web-share', sti, 'design')
      } else {
        await navigator.clipboard.writeText(url)
        trackShare('kopier-lenke', sti, 'design')
        flash('Lenke til designet er kopiert')
      }
    } catch {
      // Avbrutt delingsark eller blokkert utklippstavle – ingen deling å telle.
      window.prompt('Kopier lenken til designet:', url)
    }
  }
  const delParamHandtert = useRef(false)
  useEffect(() => {
    if (!template || delParamHandtert.current) return
    const d = searchParams.get('d')
    delParamHandtert.current = true
    if (!d) return
    try {
      const json = decodeURIComponent(escape(atob(d.replace(/-/g, '+').replace(/_/g, '/'))))
      const v = JSON.parse(json) as { c?: DesignConfig; o?: Record<string, { treslag: string; farge: string }> }
      if (v.c && typeof v.c === 'object') {
        // Vent til nullstillingen ved produktvalg har kjørt.
        window.setTimeout(() => {
          setConfig(lagretConfig(template, v.c))
          setOverrides(v.o ?? {})
          // Den ene delingen vi kan måle hele veien: lenke delt → lenke åpnet.
          trackEvent('delt_design_apnet', 'deling', template.id)
          flash('Delt design åpnet')
        }, 0)
      }
    } catch { flash('Kunne ikke lese den delte lenken') }
    searchParams.delete('d')
    setSearchParams(searchParams, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template])

  // Byggested (kommune/moh/sk) er felles for alle produkter. Tomme felt
  // fjernes fra config i stedet for å lagres som undefined.
  const settByggested = (b: Byggested) => {
    sporEndring()
    setConfig((c) => skrivByggested(c as DesignConfig, b))
  }
  const visByggested = !!template && !UTEN_BYGGESTED.has(template.id)
  // Små gjør-det-selv-prosjekter: materialpriser er uinteressante, heftet er produktet.
  const prosjektpakke = !!template && PROSJEKTPAKKER.has(template.id)
  // Panelet flyter over lerretet på desktop: modellen sentreres i det frie
  // området til høyre for det (PANEL_FRI), under topplinja og over docken.
  const panelFri = configOpen && !smal ? PANEL_FRI : 0
  const innfelt: Innfelt = smal
    ? { topp: 100, hoyre: 12, bunn: 60, venstre: 12, gizmoTopp: 58 }
    : { topp: 104, hoyre: 40, bunn: 84, venstre: panelFri + 12, gizmoTopp: 68 }
  const harDel = (...k: string[]) => modellInfo.parts.some((p) => k.includes(p))
  const lagKnapper = { kledning: harDel('kledning', 'vegg'), tak: harDel('tak'), gulv: harDel('gulv') }
  const harLag = lagKnapper.kledning || lagKnapper.tak || lagKnapper.gulv
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const beregning = useMemo(() => (template ? hentBeregningsgrunnlag(template, cfg) : undefined), [template, cfg, prisVersjon])
  const statikk = statikkOppsummering(beregning)

  // Prislogikk for forespørsel/oppsummering (materialestimat + skalert arbeidstid).
  const estimatKr = bom?.estimatKr ?? 0
  const refEstimat = template ? template.beregn(template.defaultConfig).estimatKr : 0
  const materialPris = Math.round(estimatKr * MATERIAL_PAASLAG)
  // Templatet kan angi konkret montering/arbeidstid (bom.arbeidstimer); ellers
  // skaleres standard-timene ut fra materialmengden.
  const byggeTimer = bom?.arbeidstimer ?? skalertTimer(STD_BYGGE_TIMER, estimatKr, refEstimat, 2, 5)
  const arbeidPris = Math.round(byggeTimer * BYGGE_TIMEPRIS)
  const kappPris = Math.round(skalertTimer(STD_KAPP_TIMER, estimatKr, refEstimat, 1.5, 3.5) * BYGGE_TIMEPRIS)
  // Produkter med egen priskalkulator (varmepumpehus) har fast formel, så
  // designverktøyet og produktsiden gir samme pris for samme hus.
  // Vis pris, timer og kampanje settes per modell i /admin/byggetid.
  const oppsett = template ? byggepriser?.[template.id] : undefined
  const visByggepris = !!template && byggepriser !== null && (oppsett?.visPris ?? !template.byggPaaForesporsel)
  const rabattProsent = oppsett?.rabattProsent ?? 0
  const standardPris = template?.ferdigPris ? template.ferdigPris(cfg) : materialPris + arbeidPris
  const regnetPris = template && oppsett?.timer && oppsett.timepris
    ? regnPris({
        timer: timerForDesign(template, cfg, estimatKr, oppsett.timer),
        timepris: oppsett.timepris,
        materialKr: estimatKr,
        paaslagProsent: oppsett.paaslagProsent ?? 0,
        annetKr: 0,
        rabattProsent,
      })
    : null
  const prisFerdig = regnetPris?.pris ?? standardPris
  const forprisFerdig = regnetPris && regnetPris.rabatt > 0 ? regnetPris.forpris : null
  const byggeprisTekst = visByggepris
    ? `Byggepris vist: fra ${formatKr(prisFerdig)}${forprisFerdig ? ` (før ${formatKr(forprisFerdig)}, ${rabattProsent} % rabatt)` : ''}`
    : `Byggepris vist: nei${rabattProsent ? ` (kampanje: ${rabattProsent} % rabatt)` : ''}`
  const prisPakke = materialPris + kappPris

  // Tilbyr templatet denne leveransen? Utelatt liste = STANDARD_LEVERANSER;
  // materialpakke må slås på eksplisitt (se ProductTemplate.leveranser).
  const kanLeveranse = (id: 'ferdig' | 'materialpakke' | 'plan') =>
    (template?.leveranser ?? STANDARD_LEVERANSER).includes(id)

  // Areal + mål til oppsummeringskortet. Templatet rapporterer brukervendte
  // verdier via BOM; `bounds` (kamera-geometri) er kun fallback.
  const dims = template ? template.bounds(cfg) : { x: 0, y: 0, z: 0 }
  const arealTekst = `${(bom?.arealM2 ?? dims.x * dims.z).toFixed(1).replace('.', ',')} m²`
  const maalTekst = bom?.maal ?? `${Math.round(dims.x * 100)} × ${Math.round(dims.z * 100)} × ${Math.round(dims.y * 100)} cm`

  // Ugyldig / manglende produkt-id: send til landingssiden (med standard header).
  if (!template) return <Navigate to="/designverktoy" replace />

  // Hver produktside er også en landingsside fra søk. Den prerendrede HTML-en
  // viser hva produktet er til 3D-verktøyet er lastet – uten WebGL-lerretet,
  // som verken søkemotorer eller en treg mobil har noe igjen for.
  if (erPrerender()) {
    return (
      <Startside>
        <StartKort>
          {template.bilde && <StartBilde src={template.bilde} alt={`${template.navn} tegnet i Minios 3D-designverktøy`} />}
          <h1>Tegn {dinEgen(template.id, template.navn)} i 3D</h1>
          <p>{template.beskrivelse}</p>
          <StartFakta>
            <span><Icon name="faCheckCircle" /> Gratis å designe, uten konto</span>
            <span><Icon name="faFilePdf" /> Byggeplan fra {formatKr(template.fraPris)}</span>
            {kanLeveranse('ferdig') && <span><Icon name="faHammer" /> Kan bygges på forespørsel når vi har ledig tid</span>}
          </StartFakta>
          <p>Åpner designverktøyet …</p>
          <StartLenke to="/designverktoy">Se alle produkter du kan tegne</StartLenke>
        </StartKort>
      </Startside>
    )
  }

  const visningGruppe = template.alternativer?.find((a) => a.key === 'visning')
  const visRad2 = is3D && ((visningGruppe && true) || (harLag && byggetrinn === null) || viewMode === 'explode')
  const antallBestill = [kanLeveranse('ferdig'), kanLeveranse('materialpakke'), true, !!template.soknadTegning].filter(Boolean).length

  return (
    <Shell style={{ ['--fri-venstre' as string]: `${panelFri}px`, ['--panel-b' as string]: `${PANEL_BREDDE}px` }}>
      <KunSkjermleser>
        <h1>Tegn {dinEgen(template.id, template.navn)} i 3D</h1>
        <p>{template.beskrivelse}</p>
      </KunSkjermleser>
      <TopBar>
        <Cluster>
          <IconBtn onClick={() => navigate('/designverktoy')} title="Alle modeller" aria-label="Alle modeller">
            <Icon name="faChevronLeft" />
          </IconBtn>
          <Switcher ref={productMenuRef}>
            <CurrentBtn
              $active={productMenuOpen}
              aria-haspopup="menu"
              aria-expanded={productMenuOpen}
              onClick={() => setProductMenuOpen((o) => !o)}
            >
              <ProduktIkon><FaIcon name={template.ikon} /></ProduktIkon>
              <span>{template.navn}</span>
              <Chevron $open={productMenuOpen}><Icon name="faChevronDown" /></Chevron>
            </CurrentBtn>
            {productMenuOpen && (
              <ProductMenu role="menu">
                <ProductMenuHead>Bytt modell</ProductMenuHead>
                <ProductGrid>
                  {TEMPLATES.map((t) => (
                    <ProductCard
                      key={t.id}
                      $active={t.id === template.id}
                      onClick={() => {
                        setProductMenuOpen(false)
                        if (t.id !== template.id) chooseProduct(t.id)
                      }}
                    >
                      <ProductThumb>
                        {t.bilde ? <img src={t.bilde} alt="" loading="lazy" /> : <FaIcon name={t.ikon} />}
                      </ProductThumb>
                      <ProductName>{t.navn}</ProductName>
                    </ProductCard>
                  ))}
                  {KOMMER_SNART.map((k) => (
                    <ProductCard key={k.id} as="div" $soon title={`${k.navn} – kommer snart`}>
                      <ProductThumb><FaIcon name={k.ikon} /></ProductThumb>
                      <ProductName>{k.navn} <Soon>snart</Soon></ProductName>
                    </ProductCard>
                  ))}
                </ProductGrid>
              </ProductMenu>
            )}
          </Switcher>
          {bom && (
            <IconBtn
              className="kunDesktop"
              $active={configOpen}
              onClick={() => setConfigOpen((o) => !o)}
              title={configOpen ? 'Skjul panelet' : 'Vis panelet'}
              aria-label={configOpen ? 'Skjul panelet' : 'Vis panelet'}
            >
              <Icon name="faTableColumns" />
            </IconBtn>
          )}
        </Cluster>

        <Cluster>
          <IconBtn onClick={angre} disabled={!kanAngre} title="Angre (Ctrl/⌘+Z)" aria-label="Angre"><Icon name="faUndo" /></IconBtn>
          <IconBtn onClick={gjorOm} disabled={!kanGjorOm} title="Gjør om (Shift+Ctrl/⌘+Z)" aria-label="Gjør om"><Icon name="faRedo" /></IconBtn>
          <ClusterSkille />
          <IconBtn onClick={() => void delDesign()} title="Del designet (kopier lenke)" aria-label="Del designet"><Icon name="faShareNodes" /></IconBtn>
          <IconBtn onClick={() => navigate('/designverktoy')} aria-label="Lukk designverktøy" title="Lukk"><Icon name="faXmark" /></IconBtn>
        </Cluster>
      </TopBar>

      <Body>
        {bom && (
          <Panel $open={configOpen} aria-label="Ditt design">
            <PanelHead>
              <NameRow>
                {editingName ? (
                  <NameEdit
                    autoFocus
                    maxLength={40}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    onBlur={commitName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitName()
                      if (e.key === 'Escape') setEditingName(false)
                    }}
                  />
                ) : (
                  <FileNameBtn onClick={beginNaming} title="Klikk for å gi nytt navn">
                    {currentDesign ? currentDesign.navn : 'Uten navn'}
                    <Icon name="faPen" />
                  </FileNameBtn>
                )}
                <SaveState
                  onClick={handleSave}
                  $dirty={dirty || busy}
                  title={busy ? 'Lagrer…' : dirty ? 'Lagre' : 'Alt lagret'}
                  aria-label="Lagre"
                >
                  <Icon name={busy ? 'faSpinner' : dirty ? 'faSave' : 'faCircleCheck'} spin={busy} />
                  <span>{busy ? 'Lagrer' : dirty ? 'Lagre' : 'Lagret'}</span>
                </SaveState>
                <FileBarBtn onClick={() => { if (krevInnlogging('mine')) setShowMine(true) }} title="Mine design" aria-label="Mine design">
                  <Icon name="faFolderOpen" />
                </FileBarBtn>
              </NameRow>

              <Hero>
                <HeroLabel>{prosjektpakke ? 'Monteringshefte (PDF)' : 'Veiledende materialkostnad'}</HeroLabel>
                <HeroPris>{formatKr(prosjektpakke ? planPris : bom.estimatKr)}</HeroPris>
                <HeroFakta>
                  <span><Icon name="faRulerCombined" /> {maalTekst}</span>
                  {prosjektpakke
                    ? <span><Icon name="faFilePdf" /> {HAGEMOBLER.includes(template.id) ? template.former?.choices.find((f) => f.id === cfg.modell)?.label : template.id === 'arbeidsbenk' ? ({ enkel: 'Nybegynner', verksted: 'Viderekommen', snekker: 'Profesjonell' } as Record<string, string>)[String(cfg.modell)] ?? 'Viderekommen' : cfg.pakke === 'kursleder' ? 'Kursleder' : 'Hobby'}</span>
                    : <span><Icon name="faBorderAll" /> {arealTekst}</span>}
                </HeroFakta>
                {template.merknad && <HeroMerknad><Icon name="faInfoCircle" /> {template.merknad(cfg)}</HeroMerknad>}
                {kanLeveranse('ferdig') && (
                  <ByggKnapp type="button" onClick={() => apneForesporsel('ferdig')}>
                    <Icon name="faHammer" />
                    <span><b>Vil du ha {erIntetkjonn(template.id) ? 'det' : 'den'} ferdig bygget?</b><em>
                      {visByggepris
                        ? <>Fra {formatKr(prisFerdig)}{forprisFerdig && <> <s>{formatKr(forprisFerdig)}</s> (−{rabattProsent} %)</>}. </>
                        : rabattProsent > 0 && <>{rabattProsent} % rabatt på bygging nå. </>}
                      Send en forespørsel – vi bygger når vi har ledig tid
                    </em></span>
                    <Icon name="faChevronRight" />
                  </ByggKnapp>
                )}
              </Hero>

              <Faner role="tablist">
                <Fane role="tab" aria-selected={panelFane === 'tilpass'} $active={panelFane === 'tilpass'} onClick={() => setPanelFane('tilpass')}>
                  <Icon name="faSliders" /> Tilpass
                </Fane>
                <Fane role="tab" aria-selected={panelFane === 'bestill'} $active={panelFane === 'bestill'} onClick={() => setPanelFane('bestill')}>
                  <Icon name="faCartShopping" /> Bestill <FaneTall>{antallBestill}</FaneTall>
                </Fane>
              </Faner>
            </PanelHead>

            <PanelScroll>
              {panelFane === 'tilpass' ? (
                <ConfigBlock>
                  {frozenView && (
                    <PanelLock>
                      <Icon name="faLock" />
                      <b>Kjøpt plan – redigering låst</b>
                      <span>Du ser den fryste byggeplanen. Gå tilbake for å endre designet (endringer krever ny plan).</span>
                      <PanelLockBtn onClick={exitFrozenView}><Icon name="faPen" /> Rediger design</PanelLockBtn>
                    </PanelLock>
                  )}
                  {template.former && (
                    <Section id="form" title="Form" open={openSection === 'form'} onToggle={toggleSection}>
                      <ShapeGrid>
                        {template.former.choices.map((s) => (
                          <ShapeBtn
                            key={s.id}
                            $active={cfg[template.former!.key] === s.id}
                            onClick={() => patch({ [template.former!.key]: s.id, ...(s.patch ?? {}), ...(s.patchFor?.(cfg) ?? {}) })}
                          >
                            {s.bilde ? <ShapeBilde src={s.bilde} alt="" width={320} height={240} loading="lazy" /> : <ShapeIcon shape={s.ikon ?? s.id} />}
                            <span>{s.label}</span>
                          </ShapeBtn>
                        ))}
                      </ShapeGrid>
                    </Section>
                  )}

                  {(presets.length > 0 || isAdmin) && (
                    <Section id="preset" title="Ferdige oppsett" meta={isAdmin ? 'Admin' : undefined} open={openSection === 'preset'} onToggle={toggleSection}>
                      <PresetGrid>
                        {presets.map((pr) => {
                          const aktiv = Object.entries(pr.config).every(([k, v]) => cfg[k] === v)
                          return (
                            <PresetCelle key={pr.id}>
                              <PresetBtn $active={aktiv} onClick={() => brukPreset(pr)}>
                                <strong>{pr.navn}</strong>
                                {pr.beskrivelse && <span>{pr.beskrivelse}</span>}
                                {aktiv && <PresetCheck><Icon name="faCheck" /></PresetCheck>}
                              </PresetBtn>
                              {isAdmin && (
                                <PresetRediger type="button" onClick={() => setRedigerPreset(pr)} title={`Rediger «${pr.navn}»`} aria-label={`Rediger «${pr.navn}»`}>
                                  <Icon name="pencil" />
                                </PresetRediger>
                              )}
                            </PresetCelle>
                          )
                        })}
                        {isAdmin && (
                          <NyPreset type="button" onClick={() => setRedigerPreset('ny')}>
                            <Icon name="plus" />
                            <span>Lagre nåværende design som oppsett</span>
                          </NyPreset>
                        )}
                      </PresetGrid>
                      {isAdmin && skjulteInnebygde.length > 0 && (
                        <SkjulteRad>
                          <span>Skjult:</span>
                          {skjulteInnebygde.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => void tilbakestillPreset(template.id, p.id).then(() => { setPresetVersjon((v) => v + 1); flash(`«${p.navn}» er gjenopprettet`) })}
                              title="Gjenopprett"
                            >
                              {p.navn} <Icon name="undo" />
                            </button>
                          ))}
                        </SkjulteRad>
                      )}
                    </Section>
                  )}

                  <Section id="mal" title="Mål og konstruksjon" meta={maalTekst} open={openSection === 'mal'} onToggle={toggleSection}>
                    {template.dimensjoner
                      .filter((d) => !d.visibleWhen || d.visibleWhen(cfg))
                      .map((d) => {
                        const val = Number(cfg[d.key])
                        const pst = ((val - d.min) / Math.max(1, d.max - d.min)) * 100
                        return (
                          <Slider key={d.key}>
                            <SliderTop>
                              <span>{d.label}</span>
                              <b>{val} <small>{d.unit ?? 'cm'}</small></b>
                            </SliderTop>
                            <input
                              type="range"
                              aria-label={d.label}
                              min={d.min}
                              max={d.max}
                              step={d.step}
                              value={val}
                              style={{ ['--p' as string]: `${pst}%` }}
                              onChange={(e) => patch({ [d.key]: Number(e.target.value) })}
                            />
                            {d.markers && d.markers.length > 0 && (
                              <MarkerRow>
                                {d.markers.map((mk) => (
                                  <MarkerChip key={mk} type="button" $active={val === mk} onClick={() => patch({ [d.key]: mk })}>
                                    {mk}{d.unit ?? 'cm'}
                                  </MarkerChip>
                                ))}
                              </MarkerRow>
                            )}
                          </Slider>
                        )
                      })}
                    {template.alternativer && template.alternativer.length > 0 &&
                      template.alternativer
                        .filter((a) => a.key !== 'visning')
                        .filter((a) => !a.visibleWhen || a.visibleWhen(cfg))
                        .map((a) => (
                          <SubGroup key={a.key}>
                            <SubLabel>{a.label}</SubLabel>
                            <SegRow>
                              {a.choices.filter((c) => !c.visibleWhen || c.visibleWhen(cfg)).map((c) => (
                                <SegBtn key={c.id} $active={cfg[a.key] === c.id} onClick={() => patch({ [a.key]: c.id, ...(c.patch ?? {}) })}>
                                  {c.label}
                                </SegBtn>
                              ))}
                            </SegRow>
                          </SubGroup>
                        ))}
                  </Section>

                  {template.valg && template.valg.length > 0 && (
                    <Section
                      id="tilvalg"
                      title="Tilvalg"
                      meta={(() => {
                        const paa = template.valg.filter((t) => Boolean(cfg[t.key]) && (!t.visibleWhen || t.visibleWhen(cfg)))
                        return paa.length ? paa.map((t) => t.label.split(' ')[0]).join(', ') : 'Ingen valgt'
                      })()}
                      open={openSection === 'tilvalg'}
                      onToggle={toggleSection}
                    >
                      {template.valg.filter((t) => !t.visibleWhen || t.visibleWhen(cfg)).map((t) => (
                        <Toggle key={t.key} $on={Boolean(cfg[t.key])} onClick={() => patch({ [t.key]: !cfg[t.key] })}>
                          <span>
                            {t.label}
                            {t.note && <em>{t.note}</em>}
                          </span>
                          <Track $on={Boolean(cfg[t.key])}><Knob $on={Boolean(cfg[t.key])} /></Track>
                        </Toggle>
                      ))}
                    </Section>
                  )}

                  {produktEditorer.filter((ed) => !ed.hovedflate).map((ed) => (
                    <Section
                      key={ed.id}
                      id={ed.id}
                      title={ed.tittel}
                      meta={ed.meta?.(cfg)}
                      open={openSection === ed.id}
                      onToggle={toggleSection}
                    >
                      <ed.komponent config={cfg} patch={patch} disabled={frozenView} valgtElement={valgtElement?.seksjon === ed.id ? valgtElement.id : null} />
                    </Section>
                  ))}

                  {visByggested && (
                    <Section id="byggested" title="Byggested" meta="Snø, frost og grunn" open={openSection === 'byggested'} onToggle={toggleSection}>
                      <ByggestedPanel config={cfg} onChange={settByggested} disabled={frozenView} />
                    </Section>
                  )}

                  {beregning && beregning.kontroller.length > 0 && (
                    <Section
                      id="statikk"
                      title="Statikk"
                      meta={statikk ? <StatikkMeta $u={statikk.maks}>maks {Math.round(statikk.maks * 100)} %</StatikkMeta> : undefined}
                      open={openSection === 'statikk'}
                      onToggle={toggleSection}
                    >
                      <StatikkPanel grunnlag={beregning} />
                    </Section>
                  )}

                  <Section id="materialer" title="Materialer" open={openSection === 'materialer'} onToggle={toggleSection}>
                    {template.materialer.map((m) => (
                      <SubGroup key={m.key}>
                        <SubLabel>{m.label}</SubLabel>
                        {m.asSwatches ? (
                          <>
                            <Swatches>
                              {m.choices.map((c) => {
                                const active = cfg[m.key] === c.id
                                const swatch = c.swatch ?? `#${c.hex.toString(16).padStart(6, '0')}`
                                return (
                                  <SwatchBtn
                                    key={c.id}
                                    $active={active}
                                    $transparent={swatch === 'transparent'}
                                    style={swatch === 'transparent' ? undefined : { background: swatch }}
                                    onClick={() => patch({ [m.key]: c.id })}
                                    title={c.label}
                                    aria-label={c.label}
                                  >
                                    {active && <Icon name="faCheck" />}
                                  </SwatchBtn>
                                )
                              })}
                            </Swatches>
                            {cfg[m.key] && <SwatchName>{FARGER[String(cfg[m.key])]?.label ?? ''}</SwatchName>}
                          </>
                        ) : (
                          <Choices>
                            {m.choices.map((c) => (
                              <ChoiceBtn key={c.id} $active={cfg[m.key] === c.id} onClick={() => patch({ [m.key]: c.id })}>
                                <Radio $on={cfg[m.key] === c.id} />
                                <span>
                                  <b>{c.label}</b>
                                  {c.note && <em>{c.note}</em>}
                                </span>
                              </ChoiceBtn>
                            ))}
                          </Choices>
                        )}
                      </SubGroup>
                    ))}
                  </Section>

                  {template.byggeregler && (() => {
                    const b = template.byggeregler(cfg)
                    return (
                      <Section
                        id="byggeregler"
                        title="Byggeregler"
                        meta={<RegelMeta $ok={b.sokfri}><Icon name={b.sokfri ? 'faCircleCheck' : 'faTriangleExclamation'} /></RegelMeta>}
                        open={openSection === 'byggeregler'}
                        onToggle={toggleSection}
                      >
                        <ByggStatus $ok={b.sokfri}>
                          <Icon name={b.sokfri ? 'faCircleCheck' : 'faTriangleExclamation'} /> {b.tittel}
                        </ByggStatus>
                        <ByggList>
                          {b.punkter.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ByggList>
                        {template.soknadTegning && SOKNAD_SALG && (
                          <SoknadNote>
                            Trenger du å søke? Last ned <b>byggesøknad-heftet</b> (plan, fasader &amp; snitt + situasjonsplan-veiledning) under «Bestill». Veiledende – du er selv ansvarlig søker.
                          </SoknadNote>
                        )}
                      </Section>
                    )
                  })()}

                  {!prosjektpakke && (
                    <Section id="priser" title="Priser" meta="Juster selv" open={openSection === 'priser'} onToggle={toggleSection}>
                      <PriceNote>Veiledende ca-priser (impregnert). Juster hvis butikken din har andre priser – alle mål og kostnader oppdateres.</PriceNote>
                      {alleprisposter().map((p) => (
                        <PriceRow key={p.id}>
                          <span>{p.navn}</span>
                          <PriceInput
                            type="number"
                            min={0}
                            step={0.5}
                            defaultValue={p.pris}
                            onChange={(e) => endrePris(p.id, Number(e.target.value))}
                          />
                          <em>kr/{p.enhet}</em>
                        </PriceRow>
                      ))}
                    </Section>
                  )}
                  <SumFoot><Icon name="faWandMagicSparkles" /> Design selv – helt gratis</SumFoot>
                </ConfigBlock>
              ) : (
                <BestillBlock>
                  <BestillIntro>Velg hvordan du vil gå videre med <b>{dinEgen(template.id, template.navn)}</b>.</BestillIntro>
                  <OptList>
                    {/* Kun små produkter bygges ferdig – store prosjekter er bygg selv / snekker. */}
                    {kanLeveranse('ferdig') && (
                      <OptRow onClick={() => apneForesporsel('ferdig')}>
                        <OptIco><Icon name="faHammer" /></OptIco>
                        <OptText><b>Forespør om bygging</b><em>Når vi har ledig tid</em></OptText>
                        <OptPrice>{visByggepris ? <><span>fra {forprisFerdig && <s>{formatKr(forprisFerdig)}</s>}</span>{formatKr(prisFerdig)}</> : <>{rabattProsent > 0 && <span>−{rabattProsent} %</span>}Få pris</>}</OptPrice>
                        <OptArrow><Icon name="faChevronRight" /></OptArrow>
                      </OptRow>
                    )}
                    {/* Vises kun for produkter som faktisk tilbyr kapping. */}
                    {kanLeveranse('materialpakke') && (
                      <OptRow onClick={() => apneForesporsel('materialpakke')}>
                        <OptIco><Icon name="faBoxOpen" /></OptIco>
                        <OptText><b>Forespør materialpakke</b><em>Vi kapper, du bygger selv</em></OptText>
                        <OptPrice><span>fra</span>{formatKr(prisPakke)}</OptPrice>
                        <OptArrow><Icon name="faChevronRight" /></OptArrow>
                      </OptRow>
                    )}
                    {gratis ? (
                      <OptRow $highlight onClick={() => exportPlan('pdf')}>
                        <OptBadge>Gratis</OptBadge>
                        <OptIco $highlight><Icon name="faFilePdf" /></OptIco>
                        <OptText><b>Byggeplan (PDF)</b><em>Materialliste + tegninger</em></OptText>
                        <OptPrice>Gratis</OptPrice>
                        <OptArrow><Icon name="faChevronRight" /></OptArrow>
                      </OptRow>
                    ) : har('plan') ? (
                      <OptRow $highlight onClick={() => (paaPlan ? exportPlan('pdf') : enterFrozenView())}>
                        <OptBadge>{paaPlan ? 'Kjøpt' : 'Endret'}</OptBadge>
                        <OptIco $highlight><Icon name={paaPlan ? 'faFilePdf' : 'faTriangleExclamation'} /></OptIco>
                        <OptText>
                          <b>Byggeplan (PDF)</b>
                          <em>{paaPlan ? 'Materialliste + tegninger' : 'Endret siden kjøp – vis kjøpt plan'}</em>
                        </OptText>
                        <OptPrice>{paaPlan ? 'Last ned' : 'Vis plan'}</OptPrice>
                        <OptArrow><Icon name="faChevronRight" /></OptArrow>
                      </OptRow>
                    ) : (
                      <OptRow $highlight onClick={() => apneKjop()}>
                        <OptBadge>Mest valgt</OptBadge>
                        <OptIco $highlight><Icon name="faFilePdf" /></OptIco>
                        <OptText><b>Byggeplan (PDF)</b><em>Materialliste, kappliste + tegninger</em></OptText>
                        <OptPrice>{formatKr(planPris)}</OptPrice>
                        <OptArrow><Icon name="faChevronRight" /></OptArrow>
                      </OptRow>
                    )}
                    {template.soknadTegning && (
                      <OptRow
                        $disabled={avslatt('soknad')}
                        disabled={avslatt('soknad')}
                        onClick={() => !avslatt('soknad') && exportSoknad('pdf')}
                      >
                        {!har('soknad') && !gratis && !avslatt('soknad') && <OptBadge $soft>Tillegg</OptBadge>}
                        <OptIco><Icon name="faClipboardList" /></OptIco>
                        <OptText><b>Byggesøknad-hefte (PDF)</b><em>Plan, fasader &amp; snitt + byggeregler</em></OptText>
                        {avslatt('soknad') ? (
                          <OptNa>Kommer snart</OptNa>
                        ) : (
                          <>
                            <OptPrice>{gratis || harNed('soknad') ? 'Låst opp' : har('soknad') ? 'Vis plan' : formatKr(vippsBelopFor(template.id, 'soknad'))}</OptPrice>
                            <OptArrow><Icon name="faChevronRight" /></OptArrow>
                          </>
                        )}
                      </OptRow>
                    )}
                  </OptList>
                  <Smakebit $luft>{smakebit('bestill')}</Smakebit>
                  <PreviewLink type="button" onClick={() => apnePlan('bestill')}>
                    <PreviewIco><Icon name="faBookOpen" /></PreviewIco>
                    <span>
                      <b>{unlocked ? 'Bla i byggeplanen' : 'Se hva byggeplanen inneholder'}</b>
                      <em>{unlocked ? 'Alle sidene med mål og mengder' : 'Ekte sider fra planen din – målene vises etter kjøp'}</em>
                    </span>
                    <Icon name="faChevronRight" />
                  </PreviewLink>
                  {isAdmin && !frozenView && (
                    <AdminKort>
                      <span>
                        <b>Admin · butikken</b>
                        <em>{ferdig && searchParams.get('ferdig') ? `Redigerer «${ferdig.navn}»` : 'Selg dette designet som ferdig byggeplan'}</em>
                      </span>
                      <AdminKnapp type="button" onClick={() => setVisPubliser(true)}>
                        {ferdig && searchParams.get('ferdig') ? 'Oppdater' : 'Publiser'}
                      </AdminKnapp>
                    </AdminKort>
                  )}
                  <Trygghet>
                    <span><Icon name="faCircleCheck" /> Norsk standard (Eurokode 5, SINTEF)</span>
                    <span><Icon name="faCircleCheck" /> Mål, kappliste og materialliste</span>
                    <span><Icon name="faCircleCheck" /> Lastes ned med én gang</span>
                  </Trygghet>
                </BestillBlock>
              )}
            </PanelScroll>

            <PanelFooter>
              {!unlocked && (
                <SeSidene type="button" onClick={() => apnePlan('kjopsknapp')}>
                  <Icon name="faBookOpen" /> Se sidene i planen først
                </SeSidene>
              )}
              <CtaBtn onClick={() => exportPlan('pdf')} title="Last ned byggeplan som PDF">
                <Icon name={unlocked || gratis ? 'faFilePdf' : 'faLock'} />
                <span>Last ned byggeplan</span>
                <CtaPris>{gratis ? 'Gratis' : unlocked ? 'PDF' : formatKr(planPris)}</CtaPris>
              </CtaBtn>
              {frosset && !frozenView && (
                <FrozenLink onClick={enterFrozenView} title="Vis den kjøpte, fryste byggeplanen">
                  <Icon name="faCubes" /> Vis kjøpt byggeplan
                </FrozenLink>
              )}
            </PanelFooter>
          </Panel>
        )}

        <Stage>
          <DesignerViewport
            template={template}
            config={cfg}
            onConfigChange={patch}
            onDragLabel={setDragLabel}
            shadows={shadows}
            explode={explode}
            showHandles={showHandles}
            lightIntensity={lightIntensity}
            sunAzimuth={sunAzimuth}
            sunElevation={sunElevation}
            fog={fog}
            showGrid={showGrid}
            woodTexture={woodTexture}
            hiddenParts={hiddenParts}
            overrides={overrides}
            paintMode={paintMode}
            onPaint={paintPart}
            onHoverPart={setHoveredPart}
            onSelectPart={setSelectedPart}
            apiRef={viewApi}
            showcase={showcase}
            onInteract={() => setShowcase(false)}
            innfelt={innfelt}
            byggetrinn={byggetrinn}
            onModellInfo={setModellInfo}
            visTilvalg={!frozenView && !paintMode && !showcase && byggetrinn === null && viewMode === 'assembled'}
          />

          {hovedflatePanel && (
            <FlatView>
              <Arbeidsflate>
                <hovedflatePanel.komponent config={cfg} patch={patch} disabled={frozenView} valgtElement={valgtElement?.seksjon === hovedflatePanel.id ? valgtElement.id : null} />
              </Arbeidsflate>
            </FlatView>
          )}

          {(viewMode === 'parts' || viewMode === 'tegning') && (
            <FlatView>
              {viewMode === 'parts' && (() => {
                const maxCm = Math.max(...alleDeler.map((x) => x.lengdeCm), 1)
                const pxPerCm = Math.min(7, 720 / maxCm)
                const profilHoyde = (p: string) => {
                  const nums = (p.match(/\d+/g) ?? ['48']).map(Number)
                  return Math.max(...nums) / 10 // mm → cm (største profilmål)
                }
                return (
                  <PartsView>
                    <PartsHead>
                      <div>
                        <h3>Kappliste</h3>
                        <p>{alleDeler.length} unike deler · målestokk 1:{Math.round(100 / pxPerCm)}</p>
                      </div>
                      {!unlocked && <PartsLock onClick={() => apneKjop()}><Icon name="faLock" /> Lås opp mål</PartsLock>}
                    </PartsHead>
                    <PartsList>
                      {alleDeler.map((d, i) => {
                        const nums = (d.profil.match(/\d+/g) ?? ['48', '48']).map(Number)
                        const tykkelse = Math.min(...nums)
                        const bredde = Math.max(...nums)
                        const hPx = Math.max(6, profilHoyde(d.profil) * pxPerCm)
                        const miter = d.navn.toLowerCase().includes('topplist')
                        return (
                          <PartRow key={i}>
                            <PartMeta>
                              <PartMerke>{String.fromCharCode(65 + i)}</PartMerke>
                              <strong>{d.navn}</strong>
                              {miter && <PartTag>45° gjæret</PartTag>}
                              <PartQty>{unlocked ? `× ${d.antall}` : <PartBlur>× ••</PartBlur>}</PartQty>
                            </PartMeta>
                            <PartDrawing>
                              <PartBar
                                style={{
                                  width: `${d.lengdeCm * pxPerCm}px`,
                                  height: `${hPx}px`,
                                  clipPath: miter ? `polygon(0 0, 100% 0, calc(100% - ${hPx}px) 100%, ${hPx}px 100%)` : undefined,
                                }}
                              />
                              <PartLen>{unlocked ? `${d.lengdeCm} cm` : <PartBlur>••• cm</PartBlur>}</PartLen>
                            </PartDrawing>
                            <PartDims>
                              <span><b>Lengde</b> {unlocked ? `${d.lengdeCm} cm` : <PartBlur>••• cm</PartBlur>}</span>
                              <span><b>Bredde</b> {unlocked ? `${bredde} mm` : <PartBlur>••• mm</PartBlur>}</span>
                              <span><b>Tykkelse</b> {unlocked ? `${tykkelse} mm` : <PartBlur>••• mm</PartBlur>}</span>
                            </PartDims>
                          </PartRow>
                        )
                      })}
                    </PartsList>
                    <PartsExport>
                      <PartsExportBtn onClick={() => exportPlan('pdf')}>
                        <Icon name={unlocked ? 'faDownload' : 'faLock'} /> Last ned PDF
                      </PartsExportBtn>
                      <PartsExportBtn $ghost onClick={() => exportPlan('print')}>
                        <Icon name={unlocked ? 'faPrint' : 'faLock'} /> Skriv ut
                      </PartsExportBtn>
                    </PartsExport>
                  </PartsView>
                )
              })()}

              {viewMode === 'tegning' && (
                <Tegning2DView
                  lagArgs={() => planArgs(false)}
                  nokkel={planNokkel}
                  unlocked={unlocked}
                  onExportPdf={() => exportPlan('pdf')}
                  onExportPrint={() => exportPlan('print')}
                />
              )}
            </FlatView>
          )}

          {/* Visningsmodus: én segmentkontroll øverst, sentrert i det frie området. */}
          <ModeBarWrap>
            <ModeBar role="tablist" aria-label="Visning">
              {([
                // Arbeidsflatene produktet selv bidrar med (planeditoren) står
                // først: layout er første steg i flyten.
                ...produktEditorer.filter((ed) => ed.hovedflate).map((ed) => [ed.id, ed.tittel, ed.ikon ?? 'faBorderAll'] as [string, string, string]),
                ['assembled', 'Montert', 'faCube'],
                ['explode', 'Splitt', 'faUpDownLeftRight'],
                ['parts', 'Deler', 'faTableList'],
                ['tegning', '2D', 'faPencilRuler'],
              ] as [string, string, string][]).map(([m, label, ikon]) => (
                <ModeBtn key={m} role="tab" aria-selected={viewMode === m} $active={viewMode === m} onClick={() => setViewMode(m)} title={label}>
                  <Icon name={ikon} /> <span>{label}</span>
                </ModeBtn>
              ))}
            </ModeBar>
          </ModeBarWrap>

          {visRad2 && (
            <SubBarWrap>
              {visningGruppe && (
                <ChipBar>
                  {visningGruppe.choices.map((ch) => (
                    <Chip key={ch.id} $active={cfg[visningGruppe.key] === ch.id} onClick={() => patch({ [visningGruppe.key]: ch.id })} title={ch.label}>
                      {ch.label}
                    </Chip>
                  ))}
                </ChipBar>
              )}
              {harLag && byggetrinn === null && (
                <ChipBar title="Vis eller skjul lag for å se konstruksjonen">
                  {lagKnapper.kledning && (
                    <Chip $active={!hideKledning} onClick={() => setHideKledning((v) => !v)} title="Vis/skjul kledning">
                      <Icon name={hideKledning ? 'faEyeSlash' : 'faEye'} /> Kledning
                    </Chip>
                  )}
                  {lagKnapper.tak && (
                    <Chip $active={!hideTak} onClick={() => setHideTak((v) => !v)} title="Vis/skjul tak">
                      <Icon name={hideTak ? 'faEyeSlash' : 'faEye'} /> Tak
                    </Chip>
                  )}
                  {lagKnapper.gulv && (
                    <Chip $active={!hideGulv} onClick={() => setHideGulv((v) => !v)} title="Vis/skjul gulv">
                      <Icon name={hideGulv ? 'faEyeSlash' : 'faEye'} /> Gulv
                    </Chip>
                  )}
                </ChipBar>
              )}
              {viewMode === 'explode' && (
                <SplitSlider>
                  <Icon name="faUpDownLeftRight" />
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.01}
                    value={explodeAmt}
                    style={{ ['--p' as string]: `${(explodeAmt / 1.5) * 100}%` }}
                    onChange={(e) => setExplodeAmt(Number(e.target.value))}
                    aria-label="Splittavstand"
                  />
                  <span>{Math.round((explodeAmt / 1.5) * 100)}%</span>
                </SplitSlider>
              )}
            </SubBarWrap>
          )}

          {dragLabel && is3D && (
            <HudChip><Icon name="faUpDownLeftRight" /> {dragLabel}</HudChip>
          )}

          {!dragLabel && hoveredPart && !selectedPart && !paintMode && is3D && (
            <HudChip $quiet>
              {hoveredMerke && <b>{hoveredMerke}</b>}
              <span>{hoveredPart.navn}{hoveredPart.profil ? ` (${hoveredPart.profil})` : ''}</span>
              <em>{unlocked ? (hoveredPart.lengdeCm > 0 ? `${hoveredPart.lengdeCm} cm` : hoveredPart.profil) : 'mål låst'}</em>
            </HudChip>
          )}

          {selectedPart && is3D && (
            <SelectCard>
              {selectedMerke && <b>{selectedMerke}</b>}
              <div>
                <strong>{selectedPart.navn}{selectedPart.profil ? ` (${selectedPart.profil})` : ''}</strong>
                <em>{unlocked ? (selectedPart.lengdeCm > 0 ? `${selectedPart.lengdeCm} cm` : selectedPart.profil) : 'Mål låst – lås opp byggeplan'}</em>
              </div>
              <SelClose onClick={() => viewApi.current?.deselect()} aria-label="Lukk"><Icon name="faXmark" /></SelClose>
            </SelectCard>
          )}

          {/* Penselpalett – vises over docken når man maler */}
          {paintMode && is3D && (
            <BrushBar>
              <BrushTitle><Icon name="faPalette" /> Klikk på en del for å male</BrushTitle>
              {template.materialer.map((m) => (
                <BrushGroup key={m.key}>
                  <label>{m.label}</label>
                  {m.asSwatches ? (
                    <BrushSwatches>
                      {m.choices.map((c) => {
                        const swatch = c.swatch ?? `#${c.hex.toString(16).padStart(6, '0')}`
                        return (
                          <BrushSwatch
                            key={c.id}
                            $active={brush[m.key] === c.id}
                            $transparent={swatch === 'transparent'}
                            style={swatch === 'transparent' ? undefined : { background: swatch }}
                            onClick={() => setBrush((bb) => ({ ...bb, [m.key]: c.id }))}
                            title={c.label}
                          />
                        )
                      })}
                    </BrushSwatches>
                  ) : (
                    <BrushSelect value={String(brush[m.key])} onChange={(e) => setBrush((bb) => ({ ...bb, [m.key]: e.target.value }))}>
                      {m.choices.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </BrushSelect>
                  )}
                </BrushGroup>
              ))}
            </BrushBar>
          )}

          {/* Zoom – berøring bruker klyp, så kun med mus/styreflate. */}
          {is3D && (
            <ZoomPill>
              <HoldBtn action={() => nav(() => viewApi.current?.zoom(ZOOM_IN))} title="Zoom inn" icon="faPlus" />
              <HoldBtn action={() => nav(() => viewApi.current?.zoom(ZOOM_OUT))} title="Zoom ut" icon="faMinus" />
              <NavBtn onClick={() => nav(() => viewApi.current?.setView('iso'))} title="Nullstill vinkel" aria-label="Nullstill vinkel"><Icon name="faExpand" /></NavBtn>
            </ZoomPill>
          )}

          {is3D && byggetrinn !== null && (
            <TrinnBar role="group" aria-label="Bygg steg for steg">
              <TrinnTopp>
                <span>Trinn {trinnIndeks + 1} av {trinnListe.length}</span>
                <b>{TRINN_NAVN[TRINN[byggetrinn]]}</b>
              </TrinnTopp>
              <TrinnPrikker>
                {trinnListe.map((t, i) => (
                  <button key={t} type="button" aria-label={`Trinn ${i + 1}: ${TRINN_NAVN[TRINN[t]]}`} data-aktiv={i <= trinnIndeks} onClick={() => gaTilTrinn(i)} />
                ))}
              </TrinnPrikker>
              <TrinnKnapper>
                <ToolIcon onClick={() => gaTilTrinn(trinnIndeks - 1)} disabled={trinnIndeks <= 0} title="Forrige trinn" aria-label="Forrige trinn"><Icon name="faArrowLeft" /></ToolIcon>
                <ToolIcon $active={trinnSpill} onClick={() => (trinnSpill ? setTrinnSpill(false) : trinnIndeks >= trinnListe.length - 1 ? startTrinn() : setTrinnSpill(true))} title={trinnSpill ? 'Pause' : 'Spill av'} aria-label={trinnSpill ? 'Pause' : 'Spill av'}><Icon name={trinnSpill ? 'faPause' : 'faPlay'} /></ToolIcon>
                <ToolIcon onClick={() => gaTilTrinn(trinnIndeks + 1)} disabled={trinnIndeks >= trinnListe.length - 1} title="Neste trinn" aria-label="Neste trinn"><Icon name="faArrowRight" /></ToolIcon>
                <ToolDivider />
                <ToolBtn onClick={stoppTrinn} title="Avslutt byggetrinn"><Icon name="faXmark" /> Ferdig</ToolBtn>
              </TrinnKnapper>
            </TrinnBar>
          )}

          {/* Docken: verktøy, kameravinkler og visning samlet ett sted. */}
          {is3D && byggetrinn === null && !frozenView && (
            <Dock>
              <ToolBtn $active={paintMode} onClick={() => setPaintMode((v) => !v)} title="Mal materiale på deler">
                <Icon name={paintMode ? 'faCheck' : 'faPalette'} /> {paintMode ? 'Ferdig' : 'Mal'}
              </ToolBtn>
              {trinnListe.length > 1 && (
                <ToolBtn onClick={startTrinn} title="Se hvordan det bygges, trinn for trinn">
                  <Icon name="faLayerGroup" /> <span className="lang">Bygg steg for steg</span><span className="kort">Trinn</span>
                </ToolBtn>
              )}
              <ToolDivider />
              <DockPop ref={viewMenuRef}>
                <ToolIcon
                  $active={viewMenuOpen}
                  title="Kameravinkel"
                  aria-label="Kameravinkel"
                  aria-expanded={viewMenuOpen}
                  onClick={() => { setViewMenuOpen((o) => !o); setViewSettingsOpen(false) }}
                >
                  <Icon name="orbit" />
                </ToolIcon>
                {viewMenuOpen && (
                  <Popover>
                    <PopTitle>Kameravinkel</PopTitle>
                    <VinkelGrid>
                      {VIEW_PRESETS.map((v) => (
                        <VinkelBtn
                          key={v.id}
                          onClick={() => { nav(() => viewApi.current?.setView(v.id)); setViewMenuOpen(false) }}
                        >
                          <Icon name={v.ikon} /> {v.navn}
                        </VinkelBtn>
                      ))}
                    </VinkelGrid>
                    <PopTitle>Roter</PopTitle>
                    <RoterRad>
                      <HoldBtn action={() => nav(() => viewApi.current?.orbit(ORBIT_STEP, 0))} title="Roter venstre" icon="faArrowLeft" />
                      <HoldBtn action={() => nav(() => viewApi.current?.orbit(0, -ORBIT_STEP))} title="Vipp opp" icon="faChevronUp" />
                      <HoldBtn action={() => nav(() => viewApi.current?.orbit(0, ORBIT_STEP))} title="Vipp ned" icon="faChevronDown" />
                      <HoldBtn action={() => nav(() => viewApi.current?.orbit(-ORBIT_STEP, 0))} title="Roter høyre" icon="faArrowRight" />
                    </RoterRad>
                  </Popover>
                )}
              </DockPop>
              <DockPop ref={viewSettingsRef}>
                <ToolIcon
                  $active={viewSettingsOpen}
                  title="Visning"
                  aria-label="Visningsinnstillinger"
                  aria-expanded={viewSettingsOpen}
                  onClick={() => { setViewSettingsOpen((o) => !o); setViewMenuOpen(false) }}
                >
                  <Icon name="faGears" />
                </ToolIcon>
                {viewSettingsOpen && (
                  <Popover $wide>
                    <PopTitle>Visning</PopTitle>
                    <Toggle $on={showHandles} onClick={() => setShowHandles((s) => !s)}>
                      <span>Dra-håndtak<em>Pilene for å endre mål.</em></span>
                      <Track $on={showHandles}><Knob $on={showHandles} /></Track>
                    </Toggle>
                    <Toggle $on={shadows} onClick={() => setShadows((s) => !s)}>
                      <span>Skygge<em>Kontaktskygge under modellen.</em></span>
                      <Track $on={shadows}><Knob $on={shadows} /></Track>
                    </Toggle>
                    <Toggle $on={fog} onClick={() => setFog((s) => !s)}>
                      <span>Dis / tåke<em>Mykner bakgrunnen.</em></span>
                      <Track $on={fog}><Knob $on={fog} /></Track>
                    </Toggle>
                    <Toggle $on={showGrid} onClick={() => setShowGrid((s) => !s)}>
                      <span>Gulvrutenett<em>Diskré rutenett i bakken.</em></span>
                      <Track $on={showGrid}><Knob $on={showGrid} /></Track>
                    </Toggle>
                    <Toggle $on={woodTexture} onClick={() => setWoodTexture((s) => !s)}>
                      <span>Realistisk treverk<em>Viser trestruktur/årer.</em></span>
                      <Track $on={woodTexture}><Knob $on={woodTexture} /></Track>
                    </Toggle>
                    <PopTitle>Lys</PopTitle>
                    <Slider>
                      <SliderTop><span>Lysstyrke</span><b>{Math.round(lightIntensity * 100)} %</b></SliderTop>
                      <input type="range" aria-label="Lysstyrke" min={0.4} max={1.8} step={0.05} value={lightIntensity}
                        style={{ ['--p' as string]: `${((lightIntensity - 0.4) / 1.4) * 100}%` }}
                        onChange={(e) => setLightIntensity(Number(e.target.value))} />
                    </Slider>
                    <Slider>
                      <SliderTop><span>Sol – retning</span><b>{sunAzimuth}°</b></SliderTop>
                      <input type="range" aria-label="Sol – retning" min={0} max={360} step={5} value={sunAzimuth}
                        style={{ ['--p' as string]: `${(sunAzimuth / 360) * 100}%` }}
                        onChange={(e) => setSunAzimuth(Number(e.target.value))} />
                    </Slider>
                    <Slider>
                      <SliderTop><span>Sol – høyde</span><b>{sunElevation}°</b></SliderTop>
                      <input type="range" aria-label="Sol – høyde" min={8} max={85} step={1} value={sunElevation}
                        style={{ ['--p' as string]: `${((sunElevation - 8) / 77) * 100}%` }}
                        onChange={(e) => setSunElevation(Number(e.target.value))} />
                    </Slider>
                  </Popover>
                )}
              </DockPop>
              <ToolDivider />
              <ToolIcon $active={showcase} onClick={() => setShowcase((v) => !v)} title={showcase ? 'Stopp visning' : 'Vis frem (roter)'} aria-label={showcase ? 'Stopp visning' : 'Vis frem'}><Icon name={showcase ? 'faPause' : 'faPlay'} /></ToolIcon>
            </Dock>
          )}

          {frozenView && (
            <FrozenBanner>
              <FrozenBadge><Icon name="faCircleCheck" /> Kjøpt byggeplan</FrozenBadge>
              <FrozenText>
                Dette er den fryste planen du betalte for – roter og veksle mellom
                montert og splittvisning. Nedlasting er åpen for denne versjonen.
              </FrozenText>
              <FrozenActions>
                <FrozenDownload onClick={() => exportPlan('pdf')}>
                  <Icon name="faFilePdf" /> Last ned byggeplan
                </FrozenDownload>
                {template.soknadTegning && har('soknad') && (
                  <FrozenDownload $ghost onClick={() => exportSoknad('pdf')}>
                    <Icon name="faClipboardList" /> Byggesøknad
                  </FrozenDownload>
                )}
                <FrozenExit onClick={exitFrozenView} title="Tilbake til redigering">
                  <Icon name="faPen" /> Rediger design
                </FrozenExit>
              </FrozenActions>
            </FrozenBanner>
          )}
        </Stage>
      </Body>

      {login && !uid && (
        <SmallOverlay onClick={() => setLogin(null)}>
          <SmallBox role="dialog" aria-modal="true" aria-labelledby="login-tittel" onClick={(e) => e.stopPropagation()}>
            <SmallClose onClick={() => setLogin(null)} aria-label="Lukk"><Icon name="faXmark" /></SmallClose>
            <h3 id="login-tittel">{LOGIN_TEKST[login].tittel}</h3>
            <p>{LOGIN_TEKST[login].tekst}</p>
            <Innlogging kompakt />
          </SmallBox>
        </SmallOverlay>
      )}

      {showCode && (
        <CodeModal
          smakebit={smakebit('kjopsvindu')}
          error={codeErr}
          errorMsg={codeErrMsg}
          busy={codeBusy}
          belop={planPris}
          kreditt={kreditt}
          pakke={pakkeLedig ? 'ledig' : plassFor(produktId ?? '') ? 'tilbud' : undefined}
          onPakke={brukPakke}
          onKredittEndret={setKreditt}
          onSubmit={verifyCode}
          onVipps={VIPPS_PA ? () => startVipps() : undefined}
          onStripe={stripeAktiv() ? () => void startStripe() : undefined}
          onClose={() => { setShowCode(false); setCodeErr(false); setCodeErrMsg(''); pendingRef.current = null }}
        />
      )}

      {offPlanModal && (
        <SmallOverlay onClick={() => { pendingRef.current = null; setOffPlanModal(false) }}>
          <SmallBox onClick={(e) => e.stopPropagation()}>
            <SmallClose onClick={() => { pendingRef.current = null; setOffPlanModal(false) }} aria-label="Lukk"><Icon name="faXmark" /></SmallClose>
            <h3>Du har endret designet</h3>
            <p>Byggeplanen du kjøpte gjelder målene du betalte for. Du har endret designet siden da – vis den kjøpte planen, eller kjøp en oppdatert plan for det nye designet.</p>
            <SoknadBtn onClick={() => { pendingRef.current = null; setOffPlanModal(false); enterFrozenView() }}>
              <Icon name="faCubes" /> Vis kjøpt byggeplan
            </SoknadBtn>
            <SmallActions>
              <GhostBtn onClick={() => { pendingRef.current = null; setOffPlanModal(false) }}>Avbryt</GhostBtn>
              <PrimaryBtn onClick={() => { setOffPlanModal(false); apneKjop() }}><Icon name="faArrowsRotate" /> Kjøp ny plan</PrimaryBtn>
            </SmallActions>
          </SmallBox>
        </SmallOverlay>
      )}

      {unlockedModal && (
        <SmallOverlay onClick={closeUnlocked}>
          <SmallBox onClick={(e) => e.stopPropagation()}>
            <SmallClose onClick={closeUnlocked} aria-label="Lukk"><Icon name="faXmark" /></SmallClose>
            <UnlockBadge><Icon name="faCheckCircle" /></UnlockBadge>
            <h3>{kjopsKode !== null ? 'Takk for kjøpet!' : 'Låst opp!'}</h3>
            <p>Byggeplanen din er klar. Materialliste, mål, kappliste og nedlasting er nå åpne for dette designet.{kjopsKode ? ' Vi har også sendt tilgangskoden til e-posten din, så du kan åpne planen på en annen enhet.' : ''}</p>
            {kjopsKode && (
              <KjopsKode>
                <span>Tilgangskode</span>
                <strong>{kjopsKode}</strong>
              </KjopsKode>
            )}
            {pendingRef.current ? (
              <SoknadBtn onClick={runPending}><Icon name="faDownload" /> Last ned nå</SoknadBtn>
            ) : (
              <SoknadBtn onClick={() => { setUnlockedModal(false); void runExport('pdf') }}>
                <Icon name="faDownload" /> Last ned byggeplan (PDF)
              </SoknadBtn>
            )}
            <SoknadNote>PDF-en genereres i nettleseren og lastes ned automatisk – det kan ta noen sekunder.</SoknadNote>
            <SoknadNote>
              Du kan alltid laste den ned igjen under{' '}
              <Link to="/min-profil#kjop" onClick={closeUnlocked}>Min profil → Mine kjøp</Link>
              .
            </SoknadNote>
          </SmallBox>
        </SmallOverlay>
      )}

      {renameId && (
        <SmallOverlay onClick={() => setRenameId(null)}>
          <SmallBox onClick={(e) => e.stopPropagation()}>
            <SmallClose onClick={() => setRenameId(null)} aria-label="Lukk"><Icon name="faXmark" /></SmallClose>
            <h3>Gi nytt navn</h3>
            <p>Endre navnet på designet ditt.</p>
            <NameInput
              value={renameName}
              autoFocus
              maxLength={40}
              placeholder="Navn på design"
              onChange={(e) => setRenameName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') doRename() }}
            />
            <SmallActions>
              <GhostBtn onClick={() => setRenameId(null)}>Avbryt</GhostBtn>
              <PrimaryBtn onClick={doRename} disabled={busy}>{busy ? <Icon name="faSpinner" spin /> : 'Lagre navn'}</PrimaryBtn>
            </SmallActions>
          </SmallBox>
        </SmallOverlay>
      )}

      {showMine && (
        <SmallOverlay onClick={() => setShowMine(false)}>
          <MineBox onClick={(e) => e.stopPropagation()}>
            <SmallClose onClick={() => setShowMine(false)} aria-label="Lukk"><Icon name="faXmark" /></SmallClose>
            <h3>Mine {template.navn.toLowerCase()}-design</h3>
            <p>{savedList.filter(tellerMotGrense).length} av {MAKS_DESIGN_PER_TYPE} utkast lagret · kjøpte planer teller ikke</p>
            <MineList>
              {listLoading && <Empty><Icon name="faSpinner" spin /> Laster …</Empty>}
              {!listLoading && savedList.length === 0 && <Empty>Ingen lagrede design ennå.</Empty>}
              {!listLoading && savedList.map((d) => (
                <MineRow key={d.id} $active={d.id === currentDesignId}>
                  <button className="open" onClick={() => openDesign(d)}>
                    <strong>{d.navn}</strong>
                    <span>{d.betalt ? 'Byggeplan låst opp' : 'Design – ikke betalt'}</span>
                  </button>
                  {d.betalt && <PaidBadge>Betalt</PaidBadge>}
                  <button className="ren" onClick={() => startRename(d.id, d.navn)} title="Gi nytt navn"><Icon name="faPencilRuler" /></button>
                  <button className="del" onClick={() => removeDesign(d.id)} title="Slett"><Icon name="faTrash" /></button>
                </MineRow>
              ))}
            </MineList>
            <SmallActions>
              <PrimaryBtn onClick={nyttDesign}><Icon name="faPlus" /> Nytt design</PrimaryBtn>
            </SmallActions>
          </MineBox>
        </SmallOverlay>
      )}

      {foresporsel && bom && (
        <ForesporselModal
          type={foresporsel}
          produktId={template.id}
          produktNavn={template.navn}
          designNavn={currentDesign?.navn ?? template.navn}
          sammendrag={bom.sammendrag}
          konfigurasjon={[konfigTekst(template, cfg, overrides), ...(visByggested ? byggestedTekst(cfg) : []), ...(foresporsel === 'ferdig' ? [byggeprisTekst] : [])].join('\n')}
          config={cfg}
          overrides={overrides}
          maal={maalTekst}
          arealTekst={arealTekst}
          estimatKr={bom.estimatKr}
          utenMaterialpris={prosjektpakke}
          prisAvtales={foresporsel === 'ferdig' && !visByggepris}
          rabattProsent={foresporsel === 'ferdig' ? rabattProsent : 0}
          prisEstimatKr={
            foresporsel === 'ferdig' ? prisFerdig : prisPakke
          }
          userId={uid ?? ''}
          userEmail={firebaseUser?.email ?? ''}
          // Bare når det lagrede designet er det kunden ser – ellers peker
          // lenken i e-posten til admin på en eldre versjon.
          designId={dirty ? undefined : currentDesign?.id}
          onClose={() => setForesporsel(null)}
        />
      )}

      {visPlan && (
        <ByggeplanForhandsvisning
          lagArgs={() => planArgs(true)}
          nokkel={planNokkel}
          laast={!unlocked}
          pris={formatKr(planPris)}
          start={visPlan.start}
          onKjop={() => { setVisPlan(null); if (!showCode) exportPlan('pdf') }}
          onLastNed={() => { setVisPlan(null); exportPlan('pdf') }}
          onClose={() => setVisPlan(null)}
        />
      )}

      {redigerPreset && isAdmin && (
        <PresetModal
          templateId={template.id}
          preset={redigerPreset === 'ny' ? null : redigerPreset}
          config={config as PresetConfig}
          overrides={overrides}
          sisteRekkefolge={presets.length ? Math.max(...presets.map((p) => p.rekkefolge)) : 0}
          onClose={() => setRedigerPreset(null)}
          onEndret={(melding) => {
            setRedigerPreset(null)
            setPresetVersjon((v) => v + 1)
            flash(melding)
          }}
        />
      )}

      {visPubliser && isAdmin && bom && (
        <FerdigDesignModal
          template={template}
          config={config as FerdigDesign['config']}
          overrides={overrides}
          maalTekst={maalTekst}
          arealTekst={arealTekst}
          estimatKr={bom.estimatKr}
          lagBilde={() => viewApi.current?.snapshot(0, 'iso', { bredde: 1400, hoyde: 1050 }) ?? ''}
          eksisterende={ferdig && searchParams.get('ferdig') ? ferdig : null}
          forslag={lagFerdigTekst(template, cfg, overrides, bom)}
          onClose={() => setVisPubliser(false)}
          onLagret={(f) => {
            setVisPubliser(false)
            setFerdig(f)
            flash(f.publisert ? `«${f.navn}» er publisert i butikken` : `«${f.navn}» lagret som utkast`)
          }}
        />
      )}

      {toast && <Toast>{toast}</Toast>}
    </Shell>
  )
}

/* ---------- styling ---------- */

/*
 * ── Designverktøyets UI ─────────────────────────────────────────────────────
 * Lyst «studio»: lerretet fyller hele skjermen, og alt verktøy flyter over det
 * på rolige glassflater. Samme palett som resten av minio.no (theme.ts):
 * varmnøytrale flater og ÉN aksent – terrakotta – for det som er interaktivt
 * eller valgt. Ingen andre kulører i kromen.
 *
 * Alle farger/skygger er tokens (CSS-variabler på <Shell>), så delpanelene
 * (ByggestedPanel, StatikkPanel …) arver samme tema uten egne verdier.
 *
 * Layout:
 *   Desktop / iPad liggende (> 900 px): flytende panel til venstre, topplinje
 *     og dock flyter over lerretet. Modellen sentreres i det frie området
 *     (se `innfelt` + --fri-venstre).
 *   Mobil / iPad stående (≤ 900 px): topplinje, modellen festet øverst
 *     (sticky) og panelet under – kjøpsknappen er alltid synlig nederst.
 *
 * Unntak som IKKE skal nøytraliseres: Vipps-oransje (merkevare), gizmo-aksene
 * i DesignerViewport (rød/grønn/blå = X/Y/Z) og PartBar-gradienten (trelast).
 */

const MOBIL = '@media (max-width: 900px)'
const BEROERING = '@media (pointer: coarse)'

const glass = `
  background: var(--d-glass);
  -webkit-backdrop-filter: blur(22px) saturate(1.5);
  backdrop-filter: blur(22px) saturate(1.5);
  border: 1px solid var(--d-glass-line);
  box-shadow: var(--d-shadow);
`

const Shell = styled.div`
  --d-bg: #f3f4f6;
  --d-glass: rgba(255, 255, 255, 0.8);
  --d-glass-line: rgba(255, 255, 255, 0.85);
  --d-surface: #ffffff;
  --d-sunken: #f1f2f5;
  --d-sunken-2: #e7e9ee;
  --d-hover: rgba(20, 24, 32, 0.045);
  --d-press: rgba(20, 24, 32, 0.08);
  --d-line: rgba(20, 24, 32, 0.07);
  --d-line-strong: rgba(20, 24, 32, 0.13);
  --d-ink: #1f2329;
  --d-ink-2: #3a3f47;
  --d-muted: #6b7280;
  --d-faint: #9ca3af;
  --d-accent: #bf4b1c;
  --d-accent-hover: #a23f17;
  --d-accent-soft: #fdeee6;
  --d-accent-ink: #8a3410;
  --d-ok: #2f7a52;
  --d-ok-soft: #e5f3eb;
  --d-warn: #9a6408;
  --d-warn-soft: #fbf0d9;
  --d-danger: #c0392b;
  --d-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 12px 32px -8px rgba(16, 24, 40, 0.12);
  --d-shadow-lg: 0 2px 6px rgba(16, 24, 40, 0.05), 0 32px 72px -16px rgba(16, 24, 40, 0.24);
  --d-ring: 0 0 0 3px rgba(191, 75, 28, 0.2);
  --d-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --d-chip: 0 1px 2px rgba(16, 24, 40, 0.08), 0 2px 8px rgba(16, 24, 40, 0.06);

  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  background: var(--d-bg);
  color: var(--d-ink);
  font-family: ${({ theme }) => theme.fonts?.body ?? 'system-ui, sans-serif'};
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;

  button { font-family: inherit; }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: none; box-shadow: var(--d-ring); }
`

/* ---- topplinje ---- */

const TopBar = styled.header`
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  z-index: 30;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  pointer-events: none;
  & > * { pointer-events: auto; }

  ${MOBIL} {
    position: relative;
    top: 0;
    left: 0;
    right: 0;
    flex-shrink: 0;
    padding: calc(8px + env(safe-area-inset-top)) 10px 8px;
    background: var(--d-bg);
  }
`

const Cluster = styled.div`
  ${glass}
  display: flex;
  align-items: center;
  gap: 2px;
  height: 46px;
  padding: 4px;
  border-radius: 16px;

  .kunDesktop { ${MOBIL} { display: none; } }
  ${MOBIL} {
    height: 44px;
    background: transparent;
    border-color: transparent;
    box-shadow: none;
    backdrop-filter: none;
    padding: 0;
  }
`

const ClusterSkille = styled.span`
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: var(--d-line-strong);
  ${MOBIL} { display: none; }
`

const IconBtn = styled.button<{ $active?: boolean }>`
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border: none;
  border-radius: 12px;
  background: ${({ $active }) => ($active ? 'var(--d-sunken)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--d-ink)' : 'var(--d-ink-2)')};
  font-size: 1.15rem;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, transform 0.1s;
  &:hover:not(:disabled) { background: var(--d-hover); color: var(--d-ink); }
  &:active:not(:disabled) { transform: scale(0.94); background: var(--d-press); }
  &:disabled { opacity: 0.3; cursor: default; }
  ${MOBIL} { width: 40px; height: 40px; }
`

const Switcher = styled.nav`
  position: relative;
`

const CurrentBtn = styled.button<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  height: 38px;
  padding: 0 0.7rem 0 0.3rem;
  border: none;
  border-radius: 12px;
  font-size: 0.92rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  cursor: pointer;
  color: var(--d-ink);
  background: ${({ $active }) => ($active ? 'var(--d-hover)' : 'transparent')};
  transition: background 0.15s;
  &:hover { background: var(--d-hover); }
`

const ProduktIkon = styled.span`
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  background: linear-gradient(180deg, #fff3ec 0%, var(--d-accent-soft) 100%);
  box-shadow: inset 0 0 0 1px rgba(191, 75, 28, 0.16);
  color: var(--d-accent);
  font-size: 0.8rem;
`

const ProductMenu = styled.div`
  position: absolute;
  top: calc(100% + 12px);
  left: -44px;
  z-index: 40;
  width: min(600px, calc(100vw - 24px));
  max-height: min(72vh, 640px);
  overflow-y: auto;
  padding: 1rem;
  background: var(--d-surface);
  border: 1px solid var(--d-line);
  border-radius: 22px;
  box-shadow: var(--d-shadow-lg);
  animation: dPop 0.18s var(--d-ease);
  @keyframes dPop { from { opacity: 0; transform: translateY(-6px) scale(0.98); } }
  ${MOBIL} { position: fixed; top: calc(60px + env(safe-area-inset-top)); left: 12px; right: 12px; width: auto; }
`

const ProductMenuHead = styled.div`
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--d-muted);
  padding: 0 0.2rem 0.75rem;
`

const ProductGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
  gap: 0.6rem;
  ${MOBIL} { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); }
`

const ProductCard = styled.button<{ $active?: boolean; $soon?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.4rem 0.4rem 0.55rem;
  border: 1.5px solid ${({ $active }) => ($active ? 'var(--d-accent)' : 'transparent')};
  border-radius: 16px;
  background: ${({ $active }) => ($active ? 'var(--d-accent-soft)' : 'transparent')};
  cursor: ${({ $soon }) => ($soon ? 'default' : 'pointer')};
  opacity: ${({ $soon }) => ($soon ? 0.5 : 1)};
  text-align: left;
  transition: background 0.15s, transform 0.15s var(--d-ease);
  &:hover { ${({ $soon, $active }) => (!$soon && !$active ? 'background: var(--d-sunken); transform: translateY(-2px);' : '')} }
`

const ProductThumb = styled.div`
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: var(--d-sunken);
  overflow: hidden;
  color: var(--d-faint);
  font-size: 1.4rem;
  img { width: 100%; height: 100%; object-fit: cover; }
`

const ProductName = styled.div`
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0 0.2rem;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--d-ink);
`

const Soon = styled.span`
  font-size: 0.62rem;
  font-weight: 600;
  color: var(--d-muted);
  background: var(--d-sunken);
  border-radius: 999px;
  padding: 0.1rem 0.4rem;
`

/* ---- hovedflate ---- */

const Body = styled.div`
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;

  ${MOBIL} {
    display: flex;
    flex-direction: column;
    overflow-x: hidden;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
  }
`

const Stage = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  background:
    radial-gradient(70% 60% at calc(var(--fri-venstre) / 2 + 50%) 40%, #ffffff 0%, rgba(255, 255, 255, 0) 72%),
    linear-gradient(180deg, #f6f7f9 0%, #e6e9ee 100%);

  ${MOBIL} {
    order: 1;
    position: sticky;
    top: 0;
    z-index: 3;
    flex: 0 0 auto;
    height: 52svh;
    min-height: 320px;
    border-radius: 0 0 26px 26px;
    box-shadow: 0 12px 30px -18px rgba(16, 24, 40, 0.35);
  }
`

/* ---- flytende panel ---- */

const Panel = styled.aside<{ $open: boolean }>`
  ${glass}
  position: absolute;
  z-index: 20;
  top: 70px;
  left: 12px;
  bottom: 12px;
  width: var(--panel-b);
  display: flex;
  flex-direction: column;
  border-radius: 24px;
  overflow: hidden;
  transform: ${({ $open }) => ($open ? 'none' : 'translateX(calc(-100% - 24px))')};
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
  transition: transform 0.35s var(--d-ease), opacity 0.25s ease;

  ${MOBIL} {
    order: 2;
    position: relative;
    z-index: 1;
    inset: auto;
    width: 100%;
    flex-shrink: 0;
    overflow: visible;
    border-radius: 0;
    border: none;
    box-shadow: none;
    background: transparent;
    backdrop-filter: none;
    transform: none;
    opacity: 1;
    pointer-events: auto;
  }
`

const PanelHead = styled.div`
  flex-shrink: 0;
  padding: 0.9rem 1rem 0.75rem;
  border-bottom: 1px solid var(--d-line);
  ${MOBIL} { padding: 1rem 1rem 0.75rem; border-bottom: none; }
`

const NameRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.35rem;
`

const NameEdit = styled.input`
  flex: 1;
  min-width: 0;
  height: 36px;
  border: 1px solid var(--d-accent);
  box-shadow: var(--d-ring);
  border-radius: 10px;
  background: var(--d-surface);
  color: var(--d-ink);
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  padding: 0 0.6rem;
  outline: none;
`

const FileNameBtn = styled.button`
  flex: 1;
  min-width: 0;
  height: 36px;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border: none;
  background: transparent;
  color: var(--d-ink);
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  text-align: left;
  cursor: pointer;
  padding: 0 0.5rem;
  margin-left: -0.5rem;
  border-radius: 10px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  svg { flex-shrink: 0; font-size: 0.9rem; color: var(--d-faint); opacity: 0; transition: opacity 0.15s; }
  &:hover { background: var(--d-hover); svg { opacity: 1; } }
  ${BEROERING} { svg { opacity: 1; } }
`

const SaveState = styled.button<{ $dirty: boolean }>`
  flex-shrink: 0;
  height: 32px;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0 0.7rem;
  border: none;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: ${({ $dirty }) => ($dirty ? 'pointer' : 'default')};
  background: ${({ $dirty }) => ($dirty ? 'var(--d-sunken)' : 'transparent')};
  color: ${({ $dirty }) => ($dirty ? 'var(--d-ink)' : 'var(--d-faint)')};
  transition: background 0.15s, color 0.15s;
  &:hover { ${({ $dirty }) => ($dirty ? 'background: #e5e7eb;' : '')} }
  svg { font-size: 0.95rem; }
`

const FileBarBtn = styled(IconBtn)`
  width: 34px;
  height: 34px;
  font-size: 1.05rem;
  color: var(--d-muted);
`

const Hero = styled.div`
  margin: 0.65rem 0 0.9rem;
`

const HeroLabel = styled.div`
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--d-muted);
`

const HeroPris = styled.div`
  margin-top: 0.1rem;
  font-family: ${({ theme }) => theme.fonts?.display ?? 'inherit'};
  font-size: 2.1rem;
  line-height: 1.1;
  font-weight: 600;
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;
  color: var(--d-ink);
`

const HeroMerknad = styled.p`
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
  margin: 0.6rem 0 0;
  font-size: 0.8rem;
  line-height: 1.4;
  font-weight: 500;
  color: var(--d-ink);
`

/** Forespør bygging – godt synlig, men roligere enn kjøpsknappen for planen. */
const ByggKnapp = styled.button`
  display: flex;
  align-items: center;
  gap: 0.7rem;
  width: 100%;
  margin-top: 0.85rem;
  padding: 0.65rem 0.8rem;
  border: 1px solid rgba(191, 75, 28, 0.35);
  border-radius: 14px;
  background: #fff;
  color: #bf4b1c;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
  span { flex: 1; min-width: 0; }
  b { display: block; font-size: 0.86rem; font-weight: 600; color: #1f2329; }
  em { display: block; margin-top: 0.1rem; font-style: normal; font-size: 0.76rem; line-height: 1.35; color: #6b7280; }
  &:hover { background: #fdf5f0; border-color: #bf4b1c; }
  &:focus-visible { outline: 2px solid #bf4b1c; outline-offset: 2px; }
`

const HeroFakta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.6rem;
  span {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    height: 26px;
    padding: 0 0.6rem;
    border-radius: 999px;
    background: var(--d-sunken);
    font-size: 0.76rem;
    font-weight: 500;
    color: var(--d-ink-2);
    font-variant-numeric: tabular-nums;
  }
  svg { font-size: 0.85rem; color: var(--d-faint); }
`

const Faner = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  padding: 3px;
  border-radius: 13px;
  background: var(--d-sunken);
`

const Fane = styled.button<{ $active: boolean }>`
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  border: none;
  border-radius: 10px;
  background: ${({ $active }) => ($active ? 'var(--d-surface)' : 'transparent')};
  box-shadow: ${({ $active }) => ($active ? '0 1px 2px rgba(40,28,16,0.08), 0 2px 8px rgba(40,28,16,0.06)' : 'none')};
  color: ${({ $active }) => ($active ? 'var(--d-ink)' : 'var(--d-muted)')};
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, color 0.2s, box-shadow 0.2s;
  svg { font-size: 1rem; }
  &:hover { color: var(--d-ink); }
  ${MOBIL} { height: 40px; }
`

const FaneTall = styled.span`
  min-width: 18px;
  height: 18px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--d-accent);
  color: #fff;
  font-size: 0.66rem;
  font-weight: 700;
`

const PanelScroll = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(20, 24, 32, 0.16) transparent;
  ${MOBIL} { overflow: visible; flex: 0 0 auto; }
`

const ConfigBlock = styled.div`
  position: relative;
  padding: 0.35rem 0.5rem 0.5rem;
  min-height: 100%;
`

/* ---- seksjoner (trekkspill) ---- */

const SectionWrap = styled.section<{ $open: boolean }>`
  border-radius: 16px;
  background: ${({ $open }) => ($open ? 'var(--d-surface)' : 'transparent')};
  box-shadow: ${({ $open }) => ($open ? '0 1px 2px rgba(40,28,16,0.05), 0 4px 16px rgba(40,28,16,0.05)' : 'none')};
  transition: background 0.2s, box-shadow 0.2s;
  & + & { margin-top: 2px; }
`

const SectionHead = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 52px;
  padding: 0.5rem 0.75rem 0.5rem 0.5rem;
  background: none;
  border: none;
  border-radius: 16px;
  cursor: pointer;
  color: var(--d-ink);
  text-align: left;
  transition: background 0.15s;
  &:hover { background: var(--d-hover); }
  &[aria-expanded='true']:hover { background: transparent; }
`

const SecIco = styled.span<{ $open: boolean }>`
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: ${({ $open }) => ($open ? 'var(--d-accent-soft)' : 'var(--d-sunken)')};
  color: ${({ $open }) => ($open ? 'var(--d-accent)' : 'var(--d-ink-2)')};
  font-size: 1.05rem;
  transition: background 0.2s, color 0.2s;
`

const SecTitle = styled.span`
  flex: 1;
  min-width: 0;
  font-size: 0.92rem;
  font-weight: 600;
  letter-spacing: -0.01em;
`

const SecMeta = styled.span`
  flex-shrink: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.76rem;
  font-weight: 500;
  color: var(--d-faint);
  font-variant-numeric: tabular-nums;
`

const Chevron = styled.span<{ $open: boolean }>`
  display: inline-flex;
  flex-shrink: 0;
  font-size: 0.95rem;
  color: var(--d-faint);
  transition: transform 0.25s var(--d-ease);
  transform: rotate(${({ $open }) => ($open ? '180deg' : '0deg')});
`

const SectionBody = styled.div<{ $open: boolean }>`
  display: grid;
  grid-template-rows: ${({ $open }) => ($open ? '1fr' : '0fr')};
  transition: grid-template-rows 0.3s var(--d-ease);

  & > div {
    overflow: ${({ $open }) => ($open ? 'visible' : 'hidden')};
    min-height: 0;
    padding: ${({ $open }) => ($open ? '0.35rem 0.9rem 1.1rem' : '0 0.9rem')};
    transition: padding 0.3s var(--d-ease);
  }
`

const StatikkMeta = styled.span<{ $u: number }>`
  font-weight: 600;
  color: ${({ $u }) => ($u > 1 ? 'var(--d-danger)' : $u > 0.85 ? 'var(--d-warn)' : 'var(--d-ok)')};
`

const RegelMeta = styled.span<{ $ok: boolean }>`
  font-size: 0.85rem;
  color: ${({ $ok }) => ($ok ? 'var(--d-ok)' : 'var(--d-warn)')};
`

/* ---- kontroller ---- */

const ShapeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
`

const ShapeBtn = styled.button<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0.9rem 0.5rem;
  border-radius: 14px;
  cursor: pointer;
  border: 1.5px solid ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-line)')};
  background: ${({ $active }) => ($active ? 'var(--d-accent-soft)' : 'var(--d-surface)')};
  color: ${({ $active }) => ($active ? 'var(--d-accent-ink)' : 'var(--d-ink-2)')};
  transition: border-color 0.15s, background 0.15s;
  &:hover { border-color: ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-line-strong)')}; }
  svg { width: 30px; height: 26px; }
  span { font-size: 0.8rem; font-weight: 600; text-align: center; line-height: 1.2; }
`

const ShapeBilde = styled.img`
  width: 100%;
  height: auto;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 9px;
`

const PresetGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
`

const PresetBtn = styled.button<{ $active: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
  padding: 0.8rem 0.85rem;
  border-radius: 14px;
  border: 1.5px solid ${(p) => (p.$active ? 'var(--d-accent)' : 'var(--d-line)')};
  background: ${(p) => (p.$active ? 'var(--d-accent-soft)' : 'var(--d-surface)')};
  cursor: pointer;
  text-align: left;
  transition: transform 0.15s var(--d-ease), border-color 0.15s, background 0.15s;
  strong { font-size: 0.85rem; font-weight: 600; line-height: 1.2; padding-right: 1.1rem; color: ${(p) => (p.$active ? 'var(--d-accent-ink)' : 'var(--d-ink)')}; }
  span { font-size: 0.72rem; line-height: 1.3; color: var(--d-muted); }
  &:hover { border-color: ${(p) => (p.$active ? 'var(--d-accent)' : 'var(--d-line-strong)')}; transform: translateY(-1px); }
  &:active { transform: translateY(0) scale(0.99); }
`

const PresetCheck = styled.i`
  position: absolute;
  top: 9px;
  right: 9px;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--d-accent);
  color: #fff;
  font-size: 0.58rem;
`

const Slider = styled.div`
  margin-bottom: 1.15rem;
  &:last-child { margin-bottom: 0.25rem; }

  input[type='range'] {
    --p: 50%;
    width: 100%;
    height: 28px;
    margin: 0;
    -webkit-appearance: none;
    appearance: none;
    background: transparent;
    cursor: pointer;
    touch-action: pan-y;
  }
  input[type='range']::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--d-accent) 0 var(--p), var(--d-sunken) var(--p) 100%);
    box-shadow: inset 0 0 0 1px var(--d-line);
  }
  input[type='range']::-moz-range-track {
    height: 6px;
    border-radius: 999px;
    background: var(--d-sunken);
  }
  input[type='range']::-moz-range-progress {
    height: 6px;
    border-radius: 999px;
    background: var(--d-accent);
  }
  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 22px;
    height: 22px;
    margin-top: -8px;
    border-radius: 50%;
    background: #fff;
    border: none;
    box-shadow: 0 0 0 1px rgba(20, 24, 32, 0.1), 0 2px 6px rgba(16, 24, 40, 0.25);
    cursor: grab;
    transition: transform 0.15s var(--d-ease);
  }
  input[type='range']:active::-webkit-slider-thumb { transform: scale(1.15); cursor: grabbing; }
  input[type='range']::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #fff;
    border: none;
    box-shadow: 0 0 0 1px rgba(20, 24, 32, 0.1), 0 2px 6px rgba(16, 24, 40, 0.25);
    cursor: grab;
  }
  ${BEROERING} {
    input[type='range'] { height: 36px; }
    input[type='range']::-webkit-slider-thumb { width: 28px; height: 28px; margin-top: -11px; }
  }
`

const SliderTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 0.2rem;
  font-size: 0.85rem;
  color: var(--d-ink-2);
  b { color: var(--d-ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  small { font-size: 0.75rem; font-weight: 500; color: var(--d-muted); }
`

const MarkerRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-top: 0.35rem;
`

const MarkerChip = styled.button<{ $active: boolean }>`
  height: 26px;
  padding: 0 0.6rem;
  font-size: 0.74rem;
  font-weight: 500;
  border-radius: 999px;
  border: none;
  background: ${({ $active }) => ($active ? 'var(--d-accent-soft)' : 'var(--d-sunken)')};
  color: ${({ $active }) => ($active ? 'var(--d-accent-ink)' : 'var(--d-ink-2)')};
  box-shadow: ${({ $active }) => ($active ? 'inset 0 0 0 1px rgba(191, 75, 28, 0.35)' : 'none')};
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  transition: background 0.15s;
  &:hover { ${({ $active }) => (!$active ? 'background: var(--d-sunken-2);' : '')} }
  ${BEROERING} { height: 32px; padding: 0 0.75rem; }
`

const SubGroup = styled.div`
  & + & { margin-top: 1.2rem; }
`

const SubLabel = styled.div`
  margin: 0 0 0.5rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--d-muted);
`

const SegRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border-radius: 12px;
  background: var(--d-sunken);
`

const SegBtn = styled.button<{ $active: boolean }>`
  flex: 1 1 auto;
  min-height: 34px;
  padding: 0.35rem 0.7rem;
  border-radius: 9px;
  border: none;
  cursor: pointer;
  font-size: 0.8rem;
  font-weight: 600;
  background: ${({ $active }) => ($active ? 'var(--d-surface)' : 'transparent')};
  box-shadow: ${({ $active }) => ($active ? '0 1px 2px rgba(40,28,16,0.1), 0 2px 6px rgba(40,28,16,0.06)' : 'none')};
  color: ${({ $active }) => ($active ? 'var(--d-ink)' : 'var(--d-muted)')};
  transition: background 0.15s, color 0.15s;
  &:hover { color: var(--d-ink); }
  ${BEROERING} { min-height: 40px; }
`

const Choices = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
`

const ChoiceBtn = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  text-align: left;
  padding: 0.75rem 0.85rem;
  border-radius: 14px;
  border: 1.5px solid ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-line)')};
  background: ${({ $active }) => ($active ? 'var(--d-accent-soft)' : 'var(--d-surface)')};
  color: var(--d-ink);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
  span { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  b { font-size: 0.87rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.75rem; color: var(--d-muted); line-height: 1.35; }
  &:hover { border-color: ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-line-strong)')}; }
`

const Radio = styled.i<{ $on: boolean }>`
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  border-radius: 50%;
  border: ${({ $on }) => ($on ? '5px solid var(--d-accent)' : '1.5px solid var(--d-line-strong)')};
  background: #fff;
  transition: border 0.15s;
`

const Swatches = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
`

const SwatchBtn = styled.button<{ $active: boolean; $transparent: boolean }>`
  width: 36px;
  height: 36px;
  border-radius: 50%;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: #fff;
  font-size: 0.7rem;
  border: none;
  box-shadow: ${({ $active }) =>
    $active ? '0 0 0 2px #fff, 0 0 0 4px var(--d-accent)' : 'inset 0 0 0 1px rgba(0,0,0,0.12)'};
  transition: transform 0.15s var(--d-ease), box-shadow 0.15s;
  ${({ $transparent }) =>
    $transparent && `background: repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 12px 12px;`}
  &:hover { transform: scale(1.08); }
  svg { filter: drop-shadow(0 1px 2px rgba(0,0,0,0.55)); }
  ${BEROERING} { width: 42px; height: 42px; }
`

const SwatchName = styled.div`
  margin-top: 0.6rem;
  font-size: 0.8rem;
  color: var(--d-muted);
`

const Toggle = styled.button<{ $on: boolean }>`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 48px;
  padding: 0.55rem 0;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--d-ink);
  text-align: left;
  & + & { border-top: 1px solid var(--d-line); }

  span { display: flex; flex-direction: column; gap: 0.12rem; font-size: 0.87rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.75rem; font-weight: 400; color: var(--d-muted); }
`

const Track = styled.span<{ $on: boolean }>`
  flex-shrink: 0;
  width: 44px;
  height: 26px;
  border-radius: 999px;
  background: ${({ $on }) => ($on ? 'var(--d-accent)' : '#dcdfe5')};
  position: relative;
  transition: background 0.2s;
`

const Knob = styled.span<{ $on: boolean }>`
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transform: translateX(${({ $on }) => ($on ? '18px' : '0')});
  transition: transform 0.25s var(--d-ease);
`

const ByggStatus = styled.div<{ $ok: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.7rem 0.85rem;
  border-radius: 12px;
  font-weight: 600;
  font-size: 0.86rem;
  margin-bottom: 0.8rem;
  color: ${(p) => (p.$ok ? 'var(--d-ok)' : 'var(--d-warn)')};
  background: ${(p) => (p.$ok ? 'var(--d-ok-soft)' : 'var(--d-warn-soft)')};
`

const ByggList = styled.ul`
  margin: 0;
  padding-left: 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  li { font-size: 0.8rem; line-height: 1.5; color: var(--d-ink-2); }
`

const PriceNote = styled.p`
  margin: 0 0 0.8rem;
  font-size: 0.78rem;
  line-height: 1.5;
  color: var(--d-muted);
`

const PriceRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.3rem 0;
  font-size: 0.84rem;
  color: var(--d-ink-2);
  span { flex: 1; min-width: 0; }
  em { font-style: normal; font-size: 0.74rem; color: var(--d-muted); width: 3.2rem; }
`

const PriceInput = styled.input`
  width: 4.75rem;
  height: 34px;
  padding: 0 0.55rem;
  border-radius: 10px;
  border: 1px solid var(--d-line-strong);
  background: var(--d-surface);
  color: var(--d-ink);
  font: inherit;
  font-size: 0.85rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
  outline: none;
  &:focus { border-color: var(--d-accent); box-shadow: var(--d-ring); }
`

const SumFoot = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  padding: 1rem 1rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--d-faint);
  svg { color: var(--d-accent); }
`

/* ---- «Bestill»-fanen ---- */

const BestillBlock = styled.div`
  padding: 1rem;
`

const BestillIntro = styled.p`
  margin: 0 0 0.9rem;
  font-size: 0.84rem;
  line-height: 1.5;
  color: var(--d-muted);
  b { color: var(--d-ink); font-weight: 600; }
`

const OptList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
`

const OptRow = styled.button<{ $disabled?: boolean; $highlight?: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 64px;
  padding: 0.7rem 0.75rem;
  border: 1.5px solid ${({ $highlight }) => ($highlight ? 'var(--d-accent)' : 'var(--d-line)')};
  border-radius: 16px;
  background: ${({ $highlight }) => ($highlight ? 'linear-gradient(180deg, #fff 0%, var(--d-accent-soft) 160%)' : 'var(--d-surface)')};
  box-shadow: ${({ $highlight }) => ($highlight ? '0 6px 18px -8px rgba(191, 75, 28, 0.45)' : '0 1px 2px rgba(40,28,16,0.04)')};
  text-align: left;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
  transition: border-color 0.15s, transform 0.15s var(--d-ease), box-shadow 0.15s;
  &:hover { ${({ $disabled, $highlight }) => ($disabled ? '' : $highlight ? 'transform: translateY(-1px);' : 'border-color: var(--d-line-strong); transform: translateY(-1px);')} }
  &:active { ${({ $disabled }) => ($disabled ? '' : 'transform: scale(0.99);')} }
`

const OptBadge = styled.span<{ $soft?: boolean }>`
  position: absolute;
  top: -9px;
  right: 12px;
  padding: 0.12rem 0.55rem;
  border-radius: 999px;
  background: ${({ $soft }) => ($soft ? 'var(--d-ink)' : 'var(--d-accent)')};
  color: #fff;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.02em;
`

const OptNa = styled.span`
  flex-shrink: 0;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--d-faint);
  white-space: nowrap;
`

const OptIco = styled.span<{ $highlight?: boolean }>`
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: ${({ $highlight }) => ($highlight ? 'var(--d-accent-soft)' : 'var(--d-sunken)')};
  color: ${({ $highlight }) => ($highlight ? 'var(--d-accent)' : 'var(--d-ink-2)')};
  font-size: 1.2rem;
`

const OptText = styled.span`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  line-height: 1.25;
  b { font-size: 0.88rem; font-weight: 600; color: var(--d-ink); }
  em { font-style: normal; font-size: 0.74rem; color: var(--d-muted); }
`

const OptPrice = styled.span`
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  white-space: nowrap;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--d-ink);
  font-variant-numeric: tabular-nums;
  span { font-size: 0.66rem; font-weight: 500; color: var(--d-muted); }
`

const OptArrow = styled.span`
  flex-shrink: 0;
  color: var(--d-faint);
  font-size: 0.95rem;
`

const Smakebit = styled.div<{ $luft?: boolean }>`
  margin: ${({ $luft }) => ($luft ? '1.1rem 0 0' : '1.4rem 0 1.1rem')};
`

const SeSidene = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  width: 100%;
  min-height: 32px;
  margin: -0.2rem 0 0.45rem;
  border: none;
  background: none;
  color: var(--d-ink-2);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  svg { color: var(--d-accent); font-size: 1rem; }
  &:hover { text-decoration: underline; }
`

const PreviewLink = styled.button`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  margin-top: 0.9rem;
  padding: 0.75rem;
  border: 1.5px dashed var(--d-line-strong);
  border-radius: 16px;
  background: transparent;
  color: var(--d-ink);
  cursor: pointer;
  text-align: left;
  transition: background 0.15s, border-color 0.15s;
  span { flex: 1; display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
  b { font-size: 0.86rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.74rem; color: var(--d-muted); }
  & > svg:last-child { color: var(--d-faint); font-size: 0.95rem; }
  &:hover { background: var(--d-surface); border-style: solid; }
`

const PreviewIco = styled.i`
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: var(--d-accent-soft);
  color: var(--d-accent);
  font-size: 1.15rem;
`

const Trygghet = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-top: 1.1rem;
  padding: 0.9rem 0.2rem 0;
  border-top: 1px solid var(--d-line);
  span { display: flex; align-items: center; gap: 0.55rem; font-size: 0.78rem; color: var(--d-ink-2); }
  svg { color: var(--d-ok); font-size: 1rem; }
`

/* ---- panelfot (kjøpsknapp) ---- */

const PanelFooter = styled.div`
  flex-shrink: 0;
  padding: 0.75rem 0.85rem 0.85rem;
  border-top: 1px solid var(--d-line);

  ${MOBIL} {
    position: sticky;
    bottom: 0;
    z-index: 4;
    padding: 0.7rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
    background: var(--d-glass);
    -webkit-backdrop-filter: blur(22px) saturate(1.5);
    backdrop-filter: blur(22px) saturate(1.5);
    border-top: 1px solid var(--d-line);
  }
`

const CtaBtn = styled.button`
  width: 100%;
  height: 52px;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0 1.1rem;
  border: none;
  border-radius: 16px;
  background: var(--d-accent);
  color: #fff;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: -0.005em;
  cursor: pointer;
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.2) inset, 0 8px 20px -8px rgba(191, 75, 28, 0.7);
  transition: background 0.15s, transform 0.1s;
  span { flex: 1; text-align: left; }
  svg { font-size: 1.15rem; }
  &:hover { background: var(--d-accent-hover); }
  &:active { transform: scale(0.985); }
`

const CtaPris = styled.b`
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.18);
  font-size: 0.85rem;
`

const FrozenLink = styled.button`
  width: 100%;
  margin-top: 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  height: 40px;
  border: 1px solid var(--d-line-strong);
  border-radius: 12px;
  background: var(--d-surface);
  color: var(--d-ink);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: var(--d-sunken); }
`

const PanelLock = styled.div`
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 1.5rem;
  text-align: center;
  background: rgba(248, 249, 251, 0.92);
  backdrop-filter: blur(4px);
  color: var(--d-muted);
  svg { font-size: 1.4rem; color: var(--d-accent); }
  b { font-size: 0.95rem; color: var(--d-ink); }
  span { font-size: 0.8rem; line-height: 1.45; max-width: 24ch; }
`

const PanelLockBtn = styled.button`
  margin-top: 0.4rem;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 40px;
  padding: 0 1.1rem;
  border: none;
  border-radius: 12px;
  background: var(--d-accent);
  color: #fff;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: var(--d-accent-hover); }
`

/* ---- lerret: overlegg ---- */

/* Midten av det frie området (høyre for panelet, venstre for topp-høyre-knappene). */
const midtFri = `
  left: calc(var(--fri-venstre) + (100% - var(--fri-venstre)) / 2);
  transform: translateX(-50%);
  ${MOBIL} { left: 50%; }
`

const ModeBarWrap = styled.div`
  position: absolute;
  top: 12px;
  ${midtFri}
  z-index: 25;
  @media (min-width: 901px) and (max-width: 1100px) {
    left: calc(var(--fri-venstre) + (100% - var(--fri-venstre) - 210px) / 2);
  }
  ${MOBIL} {
    top: 10px;
    left: 10px;
    right: 10px;
    transform: none;
    display: flex;
    justify-content: center;
  }
`

const ModeBar = styled.div`
  ${glass}
  background: rgba(241, 242, 245, 0.82);
  display: inline-flex;
  align-items: center;
  height: 46px;
  padding: 4px;
  gap: 2px;
  border-radius: 16px;
  ${MOBIL} { height: 42px; border-radius: 14px; }
`

const ModeBtn = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 100%;
  padding: 0 0.9rem;
  border: none;
  border-radius: 12px;
  background: ${({ $active }) => ($active ? 'var(--d-surface)' : 'transparent')};
  box-shadow: ${({ $active }) => ($active ? 'var(--d-chip)' : 'none')};
  color: ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-muted)')};
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
  svg { font-size: 1rem; }
  span { color: ${({ $active }) => ($active ? 'var(--d-ink)' : 'inherit')}; }
  &:hover { ${({ $active }) => (!$active ? 'background: var(--d-hover); color: var(--d-ink);' : '')} }
  ${MOBIL} {
    padding: 0 0.85rem;
    font-size: 0.82rem;
    @media (max-width: 520px) { svg { display: none; } }
  }
`

const SubBarWrap = styled.div`
  position: absolute;
  top: 66px;
  ${midtFri}
  z-index: 24;
  display: flex;
  gap: 8px;
  @media (min-width: 901px) and (max-width: 1100px) {
    left: calc(var(--fri-venstre) + (100% - var(--fri-venstre) - 210px) / 2);
  }
  ${MOBIL} {
    top: 58px;
    left: 10px;
    right: 112px;
    transform: none;
    overflow-x: auto;
    scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
    & > * { flex-shrink: 0; }
  }
`

const ChipBar = styled.div`
  ${glass}
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 3px;
  gap: 2px;
  border-radius: 12px;
`

const Chip = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 100%;
  padding: 0 0.7rem;
  border: none;
  border-radius: 9px;
  background: ${({ $active }) => ($active ? 'var(--d-surface)' : 'transparent')};
  box-shadow: ${({ $active }) => ($active ? '0 1px 3px rgba(40,28,16,0.12)' : 'none')};
  color: ${({ $active }) => ($active ? 'var(--d-ink)' : 'var(--d-faint)')};
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  svg { font-size: 0.95rem; }
  &:hover { color: var(--d-ink); }
`

const SplitSlider = styled.div`
  ${glass}
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 12px;
  border-radius: 12px;
  color: var(--d-ink-2);
  svg { font-size: 15px; opacity: 0.7; }
  input[type='range'] {
    --p: 66%;
    width: 160px;
    height: 20px;
    -webkit-appearance: none;
    appearance: none;
    background: transparent;
    cursor: pointer;
  }
  input[type='range']::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--d-accent) 0 var(--p), #dfe2e7 var(--p) 100%);
  }
  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 16px;
    height: 16px;
    margin-top: -6px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.1), 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  span { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; min-width: 34px; text-align: right; }
`

const HudChip = styled.div<{ $quiet?: boolean }>`
  position: absolute;
  top: 112px;
  ${midtFri}
  z-index: 22;
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  max-width: calc(100% - 24px);
  padding: 0.45rem 0.85rem 0.45rem ${({ $quiet }) => ($quiet ? '0.45rem' : '0.85rem')};
  border-radius: 999px;
  background: rgba(43, 48, 56, 0.86);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  color: #fff;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 8px 24px rgba(20, 24, 32, 0.25);
  pointer-events: none;
  animation: dFade 0.15s ease;
  @keyframes dFade { from { opacity: 0; } }

  b { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--d-accent); color: #fff; font-size: 0.72rem; }
  span { overflow: hidden; text-overflow: ellipsis; }
  em { font-style: normal; font-weight: 500; color: rgba(255, 255, 255, 0.6); }
  ${MOBIL} { top: 106px; }
`

const SelectCard = styled.div`
  position: absolute;
  top: 112px;
  ${midtFri}
  z-index: 22;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  max-width: calc(100% - 24px);
  padding: 0.5rem 0.5rem 0.5rem 0.55rem;
  background: var(--d-surface);
  color: var(--d-ink);
  border-radius: 16px;
  box-shadow: var(--d-shadow-lg);
  animation: dFade 0.15s ease;

  b { display: grid; place-items: center; flex-shrink: 0; width: 30px; height: 30px; border-radius: 10px; background: var(--d-accent); color: #fff; font-size: 0.8rem; }
  div { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
  strong { font-size: 0.86rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  em { font-style: normal; font-size: 0.76rem; color: var(--d-muted); }
  ${MOBIL} { top: 106px; }
`

const SelClose = styled.button`
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 10px;
  background: var(--d-sunken);
  color: var(--d-ink-2);
  cursor: pointer;
  &:hover { background: #e5e7eb; }
`

const BrushBar = styled.div`
  ${glass}
  position: absolute;
  z-index: 22;
  bottom: 82px;
  ${midtFri}
  display: flex;
  align-items: center;
  gap: 1rem;
  max-width: calc(100% - var(--fri-venstre) - 24px);
  flex-wrap: wrap;
  justify-content: center;
  padding: 0.6rem 1rem;
  border-radius: 18px;
  ${MOBIL} { bottom: 66px; max-width: calc(100% - 20px); gap: 0.6rem; padding: 0.55rem 0.75rem; }
`

const BrushTitle = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.82rem;
  font-weight: 600;
  svg { color: var(--d-accent); }
`

const BrushGroup = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  label { font-size: 0.74rem; font-weight: 500; color: var(--d-muted); }
`

const BrushSwatches = styled.div`
  display: inline-flex;
  gap: 0.4rem;
`

const BrushSwatch = styled.button<{ $active: boolean; $transparent: boolean }>`
  width: 26px;
  height: 26px;
  border-radius: 50%;
  cursor: pointer;
  border: none;
  box-shadow: ${({ $active }) => ($active ? '0 0 0 2px #fff, 0 0 0 4px var(--d-accent)' : 'inset 0 0 0 1px rgba(0,0,0,0.14)')};
  ${({ $transparent }) =>
    $transparent && 'background: repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 8px 8px;'}
  transition: transform 0.12s;
  &:hover { transform: scale(1.12); }
  ${BEROERING} { width: 32px; height: 32px; }
`

const BrushSelect = styled.select`
  height: 32px;
  padding: 0 0.5rem;
  border-radius: 10px;
  border: 1px solid var(--d-line-strong);
  background: var(--d-surface);
  color: var(--d-ink);
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
  outline: none;
`

const ZoomPill = styled.div`
  ${glass}
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 22;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  border-radius: 16px;
  ${MOBIL} { display: none; }
  ${BEROERING} { display: none; }
`

const NavBtn = styled.button<{ $active?: boolean }>`
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 12px;
  background: ${({ $active }) => ($active ? 'var(--d-accent-soft)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-ink-2)')};
  font-size: 1.1rem;
  cursor: pointer;
  touch-action: manipulation;
  transition: background 0.15s, color 0.15s;
  &:hover { ${({ $active }) => (!$active ? 'background: var(--d-hover); color: var(--d-ink);' : '')} }
  &:active { background: var(--d-press); }
`

/* ---- dock ---- */

const Dock = styled.div`
  ${glass}
  position: absolute;
  z-index: 25;
  bottom: 12px;
  ${midtFri}
  display: flex;
  align-items: center;
  gap: 2px;
  height: 54px;
  padding: 5px;
  border-radius: 20px;
  ${MOBIL} {
    bottom: 10px;
    height: 50px;
    max-width: calc(100% - 20px);
    border-radius: 18px;
  }
`

const DockPop = styled.div`
  position: relative;
  display: flex;
  ${MOBIL} { position: static; }
`

const Popover = styled.div<{ $wide?: boolean }>`
  position: absolute;
  bottom: calc(100% + 14px);
  left: 50%;
  transform: translateX(-50%);
  width: ${({ $wide }) => ($wide ? '290px' : '264px')};
  max-height: min(70vh, 560px);
  overflow-y: auto;
  padding: 0.6rem 0.9rem 0.8rem;
  background: var(--d-surface);
  border: 1px solid var(--d-line);
  border-radius: 20px;
  box-shadow: var(--d-shadow-lg);
  animation: dPopUp 0.2s var(--d-ease);
  @keyframes dPopUp { from { opacity: 0; transform: translate(-50%, 6px) scale(0.98); } }

  ${MOBIL} {
    left: 0;
    right: 0;
    width: auto;
    transform: none;
    bottom: calc(100% + 8px);
    max-height: calc(52svh - 90px);
    animation: none;
  }
`

const PopTitle = styled.div`
  padding: 0.5rem 0 0.4rem;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--d-muted);
  & ~ & { margin-top: 0.4rem; border-top: 1px solid var(--d-line); padding-top: 0.8rem; }
`

const VinkelGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
`

const VinkelBtn = styled.button`
  display: flex;
  align-items: center;
  gap: 0.55rem;
  height: 38px;
  padding: 0 0.65rem;
  border: none;
  border-radius: 10px;
  background: var(--d-sunken);
  color: var(--d-ink);
  font-size: 0.8rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s;
  svg { width: 14px; color: var(--d-muted); }
  &:hover { background: #e5e7eb; }
`

const RoterRad = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  button { width: 100%; background: var(--d-sunken); }
`

const ToolIcon = styled.button<{ $active?: boolean }>`
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 14px;
  background: ${({ $active }) => ($active ? 'var(--d-accent-soft)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--d-accent)' : 'var(--d-ink-2)')};
  font-size: 1.2rem;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, transform 0.1s;
  &:hover:not(:disabled) { ${({ $active }) => (!$active ? 'background: var(--d-hover); color: var(--d-ink);' : '')} }
  &:active:not(:disabled) { transform: scale(0.94); }
  &:disabled { opacity: 0.3; cursor: default; }
  ${MOBIL} { width: 40px; height: 40px; }
`

const ToolBtn = styled.button<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 44px;
  padding: 0 1rem;
  border: none;
  border-radius: 14px;
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, transform 0.1s;
  background: ${({ $active }) => ($active ? 'var(--d-accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? '#fff' : 'var(--d-ink)')};
  svg { font-size: 1.15rem; }
  &:hover { ${({ $active }) => ($active ? 'background: var(--d-accent-hover);' : 'background: var(--d-hover);')} }
  &:active { transform: scale(0.97); }
  .kort { display: none; }
  ${MOBIL} {
    height: 40px;
    padding: 0 0.75rem;
    .lang { display: none; }
    .kort { display: inline; }
  }
`

const ToolDivider = styled.span`
  flex-shrink: 0;
  width: 1px;
  height: 24px;
  background: var(--d-line-strong);
  margin: 0 4px;
`

const TrinnBar = styled.div`
  ${glass}
  position: absolute;
  z-index: 25;
  bottom: 12px;
  ${midtFri}
  width: min(480px, calc(100% - var(--fri-venstre) - 120px));
  padding: 0.75rem 0.8rem 0.55rem;
  border-radius: 22px;
  color: var(--d-ink);
  ${MOBIL} { bottom: 10px; width: calc(100% - 20px); }
`

const TrinnTopp = styled.div`
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  padding: 0 0.25rem;
  span { font-size: 0.72rem; font-weight: 600; color: var(--d-accent); white-space: nowrap; }
  b { font-size: 0.9rem; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`

const TrinnPrikker = styled.div`
  display: flex;
  gap: 4px;
  margin: 0.6rem 0.25rem 0.4rem;
  button {
    flex: 1;
    height: 6px;
    border: none;
    border-radius: 999px;
    background: #dfe2e7;
    cursor: pointer;
    padding: 0;
    transition: background 0.3s;
  }
  button[data-aktiv='true'] { background: var(--d-accent); }
`

const TrinnKnapper = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
`

/* ---- 2D-visninger (deler / tegning) ---- */

/**
 * Produktets egen arbeidsflate (planeditoren) midt i lerretet. Den dekker
 * hele flaten med egen bakgrunn, ellers skinner 3D-scenen gjennom under.
 */
const Arbeidsflate = styled.div`
  position: absolute;
  inset: 0;
  overflow: auto;
  background: var(--d-bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  /* Klaring for modusbryteren som flyter øverst. */
  padding: 92px 1rem 1.25rem;
  > * { width: min(100%, 900px); }
`
const FlatView = styled.div`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: var(--fri-venstre);
  z-index: 15;
  ${MOBIL} { left: 0; }
`

const PartsView = styled.div`
  position: absolute;
  inset: 0;
  overflow-y: auto;
  padding: 5.5rem 2rem 2.5rem;
  background: linear-gradient(180deg, #f8f9fb 0%, #eef0f3 100%);
  ${MOBIL} { padding: 4rem 1rem 1.5rem; }
`

const PartsHead = styled.div`
  max-width: 900px;
  margin: 0 auto 1.75rem;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;

  h3 { margin: 0; font-size: 1.6rem; font-weight: 600; letter-spacing: -0.03em; color: var(--d-ink); }
  p { margin: 0.2rem 0 0; font-size: 0.82rem; color: var(--d-muted); }
`

const PartsLock = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 40px;
  padding: 0 1rem;
  border-radius: 12px;
  border: none;
  background: var(--d-accent);
  color: #fff;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  &:hover { background: var(--d-accent-hover); }
`

const PartsList = styled.div`
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
`

const PartsExport = styled.div`
  max-width: 900px;
  margin: 1.5rem auto 0;
  display: flex;
  gap: 0.6rem;
`

const PartsExportBtn = styled.button<{ $ghost?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  height: 44px;
  padding: 0 1.2rem;
  border: ${({ $ghost }) => ($ghost ? '1px solid var(--d-line-strong)' : 'none')};
  border-radius: 14px;
  background: ${({ $ghost }) => ($ghost ? 'var(--d-surface)' : 'var(--d-accent)')};
  color: ${({ $ghost }) => ($ghost ? 'var(--d-ink)' : '#fff')};
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
  &:hover { background: ${({ $ghost }) => ($ghost ? 'var(--d-sunken)' : 'var(--d-accent-hover)')}; }
`

const PartRow = styled.div`
  padding: 1rem 1.1rem;
  border-radius: 18px;
  background: var(--d-surface);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 4px 14px rgba(16, 24, 40, 0.04);
  overflow-x: auto;
`

const PartMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.7rem;
  strong { font-size: 0.9rem; font-weight: 600; color: var(--d-ink); }
`

const PartTag = styled.span`
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--d-accent-ink);
  background: var(--d-accent-soft);
  border-radius: 999px;
  padding: 0.12rem 0.5rem;
`

const PartQty = styled.span`
  margin-left: auto;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--d-ink);
  font-variant-numeric: tabular-nums;
`

const PartDrawing = styled.div`
  display: flex;
  align-items: center;
  gap: 0.9rem;
`

const PartBar = styled.div`
  background: linear-gradient(180deg, #d0a670, #ad8550);
  box-shadow: inset 0 0 0 1px rgba(110, 76, 38, 0.5), 0 2px 4px rgba(110, 76, 38, 0.15);
  border-radius: 4px;
  flex-shrink: 0;
`

const PartLen = styled.div`
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--d-ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`

const PartBlur = styled.span`
  filter: blur(5px);
  letter-spacing: 3px;
  color: var(--d-faint);
`

const PartDims = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
  margin-top: 0.7rem;
  font-size: 0.8rem;
  color: var(--d-ink-2);
  font-variant-numeric: tabular-nums;
  b { font-weight: 500; color: var(--d-faint); margin-right: 0.3rem; }
`

const PartMerke = styled.span`
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--d-accent-soft);
  color: var(--d-accent-ink);
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
`

/* ---- kjøpt plan (lesevisning) ---- */

const FrozenBanner = styled.div`
  ${glass}
  position: absolute;
  z-index: 25;
  bottom: 12px;
  ${midtFri}
  width: min(560px, calc(100% - var(--fri-venstre) - 24px));
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1rem 1.1rem;
  border-radius: 22px;
  ${MOBIL} { bottom: 10px; width: calc(100% - 20px); }
`

const FrozenBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  align-self: flex-start;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  background: var(--d-ok-soft);
  color: var(--d-ok);
  font-size: 0.74rem;
  font-weight: 600;
`

const FrozenText = styled.p`
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--d-ink-2);
`

const FrozenActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
`

const FrozenDownload = styled.button<{ $ghost?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 42px;
  padding: 0 1rem;
  border-radius: 13px;
  border: ${(p) => (p.$ghost ? '1px solid var(--d-line-strong)' : 'none')};
  background: ${(p) => (p.$ghost ? 'var(--d-surface)' : 'var(--d-accent)')};
  color: ${(p) => (p.$ghost ? 'var(--d-ink)' : '#fff')};
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
  &:hover { background: ${(p) => (p.$ghost ? 'var(--d-sunken)' : 'var(--d-accent-hover)')}; }
`

const FrozenExit = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin-left: auto;
  height: 42px;
  padding: 0 0.95rem;
  border-radius: 13px;
  border: none;
  background: transparent;
  color: var(--d-ink-2);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: var(--d-hover); }
`

/* ---- dialoger ---- */

const overlay = `
  position: fixed;
  inset: 0;
  z-index: 2200;
  display: grid;
  place-items: center;
  padding: 1.25rem;
  background: rgba(20, 24, 32, 0.38);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  animation: dFade 0.2s ease;
  @keyframes dFade { from { opacity: 0; } }
`

const dialog = `
  position: relative;
  width: 100%;
  background: #fff;
  color: #1f2329;
  border-radius: 26px;
  box-shadow: 0 2px 6px rgba(16, 24, 40, 0.06), 0 40px 90px -20px rgba(16, 24, 40, 0.4);
  animation: dRise 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
  @keyframes dRise { from { opacity: 0; transform: translateY(12px) scale(0.98); } }
  h3 { margin: 0 0 0.4rem; font-size: 1.2rem; font-weight: 600; letter-spacing: -0.02em; }
  p { margin: 0 0 1.1rem; font-size: 0.87rem; color: #6b7280; line-height: 1.55; }
`

const closeBtn = `
  position: absolute;
  top: 0.9rem;
  right: 0.9rem;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  background: #f1f2f5;
  border: none;
  border-radius: 50%;
  color: #3a3f47;
  font-size: 1.05rem;
  cursor: pointer;
  transition: background 0.15s;
  &:hover { background: #e5e7eb; }
`

const SmallOverlay = styled.div`${overlay}`

const SmallBox = styled.div`
  ${dialog}
  max-width: 420px;
  padding: 1.75rem;
`

const MineBox = styled(SmallBox)`
  max-width: 460px;
`

const SmallClose = styled.button`${closeBtn}`

const NameInput = styled.input`
  width: 100%;
  height: 46px;
  padding: 0 0.9rem;
  border-radius: 12px;
  background: #fff;
  border: 1px solid rgba(20, 24, 32, 0.15);
  color: #1f2329;
  font: inherit;
  font-size: 0.95rem;
  outline: none;
  &:focus { border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.22); }
`

const SmallActions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1.25rem;
`

const GhostBtn = styled.button`
  height: 42px;
  padding: 0 1.1rem;
  border-radius: 13px;
  border: none;
  background: #f1f2f5;
  color: #1f2329;
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #e5e7eb; }
`

const PrimaryBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 42px;
  padding: 0 1.15rem;
  border-radius: 13px;
  border: none;
  background: #bf4b1c;
  color: #fff;
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #a23f17; }
  &:disabled { opacity: 0.6; cursor: default; }
`

const MineList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 46vh;
  overflow-y: auto;
`

const Empty = styled.div`
  padding: 1.75rem;
  text-align: center;
  font-size: 0.87rem;
  color: #9ca3af;
  border-radius: 16px;
  background: #f5f6f8;
`

const MineRow = styled.div<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.35rem;
  border-radius: 16px;
  border: 1.5px solid ${({ $active }) => ($active ? '#bf4b1c' : 'rgba(28,26,24,0.08)')};
  background: ${({ $active }) => ($active ? '#fff5f0' : '#fff')};
  padding: 0.2rem 0.4rem 0.2rem 0.2rem;

  .open {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.1rem;
    background: none;
    border: none;
    color: #1f2329;
    text-align: left;
    cursor: pointer;
    padding: 0.6rem 0.7rem;
    border-radius: 12px;
    &:hover { background: rgba(20, 24, 32, 0.04); }
    strong { font-size: 0.92rem; font-weight: 600; }
    span { font-size: 0.76rem; color: #6b7280; }
  }
  .ren, .del {
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border: none;
    background: none;
    color: #9ca3af;
    border-radius: 10px;
    cursor: pointer;
  }
  .ren:hover { color: #1f2329; background: #f1f2f5; }
  .del:hover { color: #b23b2e; background: #fbecea; }
`

const PaidBadge = styled.span`
  flex-shrink: 0;
  font-size: 0.68rem;
  font-weight: 600;
  color: #3f7d52;
  background: #e6f0e8;
  border-radius: 999px;
  padding: 0.18rem 0.55rem;
`

const Toast = styled.div`
  position: fixed;
  bottom: calc(24px + env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  z-index: 2300;
  max-width: calc(100vw - 32px);
  background: rgba(43, 48, 56, 0.9);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  color: #fff;
  font-size: 0.87rem;
  font-weight: 600;
  padding: 0.75rem 1.25rem;
  border-radius: 999px;
  box-shadow: 0 12px 32px rgba(20, 24, 32, 0.3);
  animation: dToast 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  @keyframes dToast { from { opacity: 0; transform: translate(-50%, 10px); } }
  ${MOBIL} { bottom: calc(92px + env(safe-area-inset-bottom)); }
`

const UnlockBadge = styled.div`
  width: 56px;
  height: 56px;
  display: grid;
  place-items: center;
  margin-bottom: 0.9rem;
  border-radius: 50%;
  background: #e6f0e8;
  color: #3f7d52;
  font-size: 1.6rem;
`

const SoknadBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  width: 100%;
  height: 48px;
  margin-top: 0.4rem;
  padding: 0 1.1rem;
  border: none;
  border-radius: 14px;
  background: #bf4b1c;
  color: #fff;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
  &:hover { background: #a23f17; }
`

const SoknadNote = styled.p`
  margin: 0.7rem 0 0 !important;
  font-size: 0.75rem !important;
  line-height: 1.5;
  color: var(--d-muted, #6b7280) !important;
`

const CodeOverlay = styled.div`${overlay}`

const CodeBox = styled.div`
  ${dialog}
  max-width: 400px;
  padding: 2rem 1.75rem 1.75rem;
  text-align: center;
`

const CodeClose = styled.button`${closeBtn}`

const CodeDigits = styled.div<{ $err: boolean }>`
  display: flex;
  justify-content: center;
  gap: 0.45rem;

  input {
    width: 46px;
    height: 56px;
    text-align: center;
    font: inherit;
    font-size: 1.45rem;
    font-weight: 600;
    color: #1f2329;
    background: #f5f6f8;
    border: 1.5px solid ${({ $err }) => ($err ? '#b23b2e' : 'transparent')};
    border-radius: 14px;
    outline: none;
    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
    &:focus { border-color: #bf4b1c; background: #fff; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.2); }
  }

  @media (max-width: 400px) { input { width: 40px; height: 50px; } }
`

const CodeErr = styled.p`
  margin: 0.6rem 0 0 !important;
  font-size: 0.78rem !important;
  color: #b23b2e !important;
`

const CodeDivider = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 1.4rem 0 1rem;
  color: #9ca3af;
  font-size: 0.75rem;
  &::before, &::after { content: ''; flex: 1; height: 1px; background: rgba(20, 24, 32, 0.1); }
`

const VippsBtn = styled.button`
  width: 100%;
  height: 50px;
  border: none;
  border-radius: 14px;
  background: #ff5b24;
  color: #fff;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, transform 0.1s;
  &:hover { background: #ff6f3d; }
  &:active { transform: scale(0.985); }
`

// «Frys»-notis i kjøpsmodalen: gjør det tydelig at kjøpet binder planen til
// målene slik de er ved betaling.
const FreezeNote = styled.p`
  display: flex;
  gap: 0.55rem;
  align-items: flex-start;
  margin: 0.9rem 0 0 !important;
  padding: 0.7rem 0.8rem;
  border-radius: 14px;
  background: #f5f6f8;
  color: #3a3f47 !important;
  font-size: 0.76rem !important;
  line-height: 1.45 !important;
  text-align: left;
  svg { margin-top: 0.15rem; flex-shrink: 0; color: #bf4b1c; }
`

const CodeHint = styled.p`
  margin: 0.75rem 0 0 !important;
  font-size: 0.75rem !important;
  color: #9ca3af !important;
`

/* ---- prerendret produktside ---- */

/** Overskrift og beskrivelse for skjermlesere og søkemotorer – lerretet har ingen. */
const KunSkjermleser = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`

const Startside = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: grid;
  place-items: center;
  padding: 1.5rem;
  overflow-y: auto;
  background: #f3f4f6;
  color: #1f2329;
`

const StartKort = styled.div`
  width: 100%;
  max-width: 380px;
  text-align: center;

  h1, h2 { margin: 0 0 0.6rem; font-size: 1.6rem; font-weight: 600; letter-spacing: -0.025em; }
  p { margin: 0 0 1.75rem; font-size: 0.95rem; color: #6b7280; line-height: 1.6; }
  svg { font-size: 1.4rem; color: #bf4b1c; }
`

const StartBilde = styled.img`
  height: auto;
  width: 100%;
  max-width: 300px;
  margin: 0 auto 1.25rem;
  border-radius: 18px;
`

const StartFakta = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem 1.25rem;
  margin: 0 0 1.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #3a3f47;
  span { display: inline-flex; align-items: center; gap: 0.45rem; }
  svg { font-size: 0.9rem; color: #bf4b1c; }
`

const StartLenke = styled(Link)`
  display: block;
  margin-top: 1.25rem;
  font-size: 0.85rem;
  color: #6b7280;
  text-decoration: none;
  &:hover { color: #1f2329; text-decoration: underline; }
`

/* ---- admin: publiser i butikken ---- */

const AdminKort = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.9rem;
  padding: 0.8rem 0.85rem;
  border-radius: 16px;
  background: linear-gradient(135deg, #2b3038 0%, #3a414c 100%);
  color: #fff;
  span { flex: 1; display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
  b { font-size: 0.82rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.74rem; color: rgba(255, 255, 255, 0.65); }
`

const AdminKnapp = styled.button`
  flex-shrink: 0;
  height: 36px;
  padding: 0 0.95rem;
  border: none;
  border-radius: 11px;
  background: #fff;
  color: var(--d-ink);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: var(--d-sunken); }
`

const KjopsKode = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  margin: 0 0 1rem;
  padding: 0.75rem 1rem;
  border-radius: 14px;
  background: #f5f6f8;

  span {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #6b7280;
  }
  strong {
    font-size: 1.5rem;
    letter-spacing: 0.25em;
    color: #1f2329;
  }
`

const KortSamtykke = styled.div`
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  margin: 0.75rem 0 0;
  padding: 0.7rem 0.85rem;
  background: #f5f6f8;
  border-radius: 14px;
  text-align: left;

  input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0.1rem 0 0;
    accent-color: #bf4b1c;
    cursor: pointer;
  }

  label {
    font-size: 0.78rem;
    line-height: 1.5;
    color: #3a3f47;
    cursor: pointer;
  }

  strong { color: #1f2329; }
`

const DiskretLenke = styled.button`
  display: block;
  margin: 0.7rem auto 0;
  padding: 0.3rem 0.5rem;
  border: none;
  background: none;
  color: #4b5563;
  font-size: 0.85rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
  &:hover { color: #1f2329; }
`

const KortBtn = styled.button<{ $primaer?: boolean }>`
  width: 100%;
  height: 50px;
  margin-top: 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border: 1px solid rgba(20, 24, 32, 0.14);
  border-radius: 14px;
  background: #fff;
  color: #1f2329;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, opacity 0.15s;
  &:hover:not(:disabled) { background: #f5f6f8; }
  &:disabled { opacity: 0.45; cursor: not-allowed; }

  ${(p) => p.$primaer && `
    border: none;
    background: #bf4b1c;
    color: #fff;
    &:hover:not(:disabled) { background: #a9411a; }
  `}
`

// Gavekortsaldo i kjøpsmodalen.
const GaveSaldo = styled.div`
  display: flex;
  gap: 0.7rem;
  align-items: flex-start;
  margin: 0.75rem 0 0;
  padding: 0.75rem 0.9rem;
  border-radius: 14px;
  background: #fbefe7;
  color: #7a3a1e;
  text-align: left;
  font-size: 0.85rem;
  line-height: 1.45;
  svg { margin-top: 0.15rem; color: #bf4b1c; }
  b { display: block; color: #1f2329; font-size: 0.9rem; }
`

const GaveInnlos = styled.form`
  display: flex;
  gap: 0.4rem;
  margin: 0.7rem 0 0;
  input {
    flex: 1;
    min-width: 0;
    height: 42px;
    padding: 0 0.8rem;
    border: 1px solid rgba(20, 24, 32, 0.18);
    border-radius: 12px;
    font-family: ui-monospace, Menlo, monospace;
    font-size: 1rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    &:focus { outline: none; border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.15); }
  }
  button {
    flex: none;
    height: 42px;
    padding: 0 1rem;
    border: none;
    border-radius: 12px;
    background: #1f2329;
    color: #fff;
    font-weight: 600;
    cursor: pointer;
    &:disabled { opacity: 0.6; }
  }
`

const GaveMelding = styled.p<{ $ok: boolean }>`
  margin: 0.6rem 0 0 !important;
  font-size: 0.82rem !important;
  color: ${(p) => (p.$ok ? '#3f7d52' : '#b3382f')} !important;
`

/* ---- presets: admin-redigering ---- */

const PresetCelle = styled.div`
  position: relative;
  display: flex;
  & > button:first-child { flex: 1; }
`

const PresetRediger = styled.button`
  position: absolute;
  right: 7px;
  bottom: 7px;
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 9px;
  background: var(--d-sunken);
  color: var(--d-muted);
  font-size: 0.85rem;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s, background 0.15s, color 0.15s;
  ${PresetCelle}:hover &, &:focus-visible { opacity: 1; }
  &:hover { background: var(--d-accent-soft); color: var(--d-accent); }
  @media (pointer: coarse) { opacity: 1; }
`

const NyPreset = styled.button`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 74px;
  padding: 0.75rem;
  border: 1.5px dashed var(--d-line-strong);
  border-radius: 14px;
  background: transparent;
  color: var(--d-muted);
  font-size: 0.76rem;
  font-weight: 600;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
  svg { font-size: 1.05rem; }
  &:hover { border-color: var(--d-accent); color: var(--d-accent); background: var(--d-accent-soft); }
`

const SkjulteRad = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.75rem;
  font-size: 0.75rem;
  color: var(--d-faint);
  button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    height: 26px;
    padding: 0 0.6rem;
    border: none;
    border-radius: 999px;
    background: var(--d-sunken);
    color: var(--d-ink-2);
    font-size: 0.74rem;
    font-weight: 500;
    cursor: pointer;
    &:hover { background: var(--d-accent-soft); color: var(--d-accent); }
  }
`
