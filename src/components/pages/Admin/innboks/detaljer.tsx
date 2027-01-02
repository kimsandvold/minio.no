import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../../shared/Icon'
import type { DesignForesporsel, ForesporselStatus } from '../../../../types/foresporsel'
import { foresporselStatusLabel } from '../../../../types/foresporsel'
import type { Henvendelse, HenvendelseStatus } from '../../../../types/henvendelse'
import { henvendelseStatusLabel } from '../../../../types/henvendelse'
import type { ProsjektIde, ProsjektIdeStatus } from '../../../../types/prosjektIde'
import { prosjektIdeStatusLabel } from '../../../../types/prosjektIde'
import type { Oppfolging } from '../../../../types/oppfolging'
import { kategoriNavn, type Vurdering } from '../../../../types/vurdering'
import { gavekortLenke, gavekortStatusNavn, visKode, type Gavekort, type GavekortStatus } from '../../../../services/gavekortService'
import { kildeFraForesporsel } from '../../../../services/vurderingService'
import AdminOppfolging from '../AdminOppfolging'
import ByggekalkylePanel from './Byggekalkyle'
import type { Byggekalkyle } from '../../../../utils/byggekalkyle'
import { Radhandlinger } from '../AdminListe'
import { Primaer, Sekundaer, Sitat, StatusVelg } from '../AdminKort'
import { t } from '../adminTokens'
import BambuKnapp from '../../Deler/BambuKnapp'
import ProduktarkKnapp from '../../Deler/ProduktarkKnapp'
import PlukkPanel from './PlukkPanel'
import { adapterLenke, fraFlat, SLANGEADAPTER_ID, tilFlat } from '../../../../deler/slangeadapter'

/**
 * Det som folder seg ut når en rad i innboksen åpnes – én komponent per type.
 *
 * Innholdet er flyttet fra de gamle enkeltsidene (Forespørsler, Henvendelser,
 * Prosjektidéer, Gavekort). Handlingene er de samme; de ligger bare der man
 * ser alt annet som har kommet inn.
 */

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

const fornavn = (navn: string) => navn.trim().split(' ')[0] || ''

/** Statusvelgeren øverst i detaljene – samme plass for alle typer. */
function Statuslinje<S extends string>({
  verdi,
  valg,
  navn,
  onEndre,
  children,
}: {
  verdi: S
  valg: S[]
  navn: Record<S, string>
  onEndre: (s: S) => void
  children?: React.ReactNode
}) {
  return (
    <Topplinje>
      <label>
        <span>Status</span>
        <StatusVelg value={verdi} onChange={(e) => onEndre(e.target.value as S)}>
          {valg.map((s) => (
            <option key={s} value={s}>
              {navn[s]}
            </option>
          ))}
        </StatusVelg>
      </label>
      {children}
    </Topplinje>
  )
}

// --- Forespørsel fra designverktøyet ----------------------------------------

/**
 * Ferdig svartekst for byggeplan-forespørsler. Kunden får tilgangskoden MED
 * fakturaen, ikke etter at den er betalt – se salgsbetingelsene § 5.
 */
const FORFALL_DAGER = 14

function byggeplanSvar(f: DesignForesporsel): string {
  return [
    `Hei, og takk for at du brukte designverktøyet!`,
    ``,
    `Byggeplan for «${f.designNavn}»: ${kr(f.prisEstimatKr)}`,
    ``,
    `Tilgangskode: ${f.tilgangskode ?? ''}`,
    ``,
    `Åpne designet på minio.no, trykk «Lås opp byggeplan» og skriv inn koden.`,
    `Da får du materialliste, alle mål og byggeplanen som PDF med én gang.`,
    ``,
    f.kunde?.fulltNavn
      ? `Faktura sendes til ${f.kunde.fulltNavn}, ${[f.kunde.adresse, [f.kunde.postnr, f.kunde.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ')}.`
      : '',
    `Faktura på ${kr(f.prisEstimatKr)} kommer i egen e-post, med ${FORFALL_DAGER} dagers`,
    `betalingsfrist. Du trenger ikke vente på den for å bruke planen.`,
    ``,
    `Si fra hvis noe er uklart, så hjelper jeg deg.`,
    ``,
    `Minio`,
  ].join('\n')
}

/** Svaret på en byggeforespørsel, når prisen er regnet ut. Åpnes som utkast i e-postprogrammet. */
function byggeSvar(f: DesignForesporsel, pris: number): string {
  return [
    `Hei, og takk for forespørselen!`,
    ``,
    `Jeg kan bygge «${f.designNavn}» (${f.maal}) for ${kr(pris)}.`,
    ``,
    `Si fra om du vil gå videre, så avtaler vi når det passer.`,
    ``,
    `Minio`,
  ].join('\n')
}

const FORESPORSEL_STATUSER: ForesporselStatus[] = ['ny', 'besvart', 'akseptert', 'lukket']

export function ForesporselDetaljer({
  f,
  onStatus,
  onKalkyle,
  onOppfolging,
}: {
  f: DesignForesporsel
  onStatus: (s: ForesporselStatus) => void
  onKalkyle: (k: Byggekalkyle) => Promise<void>
  onOppfolging: (endring: Oppfolging) => Promise<void>
}) {
  const epost = f.kunde?.epost || f.userEmail
  /** 3D-printet del: fast pris fra designeren, ingen byggekalkyle. */
  const erDel = f.produktId === SLANGEADAPTER_ID
  const deler = erDel ? (f.deler ?? [f.config ?? {}]).map(fraFlat) : []
  const svar = f.type === 'byggeplan' ? byggeplanSvar(f) : f.type === 'ferdig' && f.kalkyle ? byggeSvar(f, f.kalkyle.pris) : ''
  const mailto = `mailto:${epost}?subject=${encodeURIComponent(
    f.type === 'byggeplan' ? `Byggeplan for ${f.designNavn} – Minio` : `Svar på din forespørsel – ${f.designNavn}`,
  )}${svar ? `&body=${encodeURIComponent(svar)}` : ''}`

  return (
    <>
      <Statuslinje verdi={f.status} valg={FORESPORSEL_STATUSER} navn={foresporselStatusLabel} onEndre={onStatus} />

      <Fakta>
        <div><dt>Mål</dt><dd>{f.maal}</dd></div>
        {!erDel && <div><dt>Areal</dt><dd>{f.arealM2 != null ? `${f.arealM2.toFixed(1)} m²` : '–'}</dd></div>}
        <div><dt>Materialer</dt><dd>{kr(f.estimatKr)}</dd></div>
        <div><dt>{f.betalt ? 'Betalt med kort' : erDel ? 'Totalt med frakt' : 'Prisestimat'}</dt><dd>{erDel ? '' : 'fra '}{kr(f.prisEstimatKr)}</dd></div>
      </Fakta>

      {f.kunde && (
        <Fakta $boks>
          <div><dt>{f.betalt ? 'Sendes til' : 'Faktureres til'}</dt><dd>{f.kunde.fulltNavn || '(uten navn)'}</dd></div>
          <div><dt>Mobil</dt><dd>{f.kunde.mobil || '–'}</dd></div>
          <div>
            <dt>Adresse</dt>
            <dd>{[f.kunde.adresse, [f.kunde.postnr, f.kunde.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '–'}</dd>
          </div>
          <div><dt>E-post</dt><dd>{epost || '–'}</dd></div>
        </Fakta>
      )}

      {f.type === 'byggeplan' && f.tilgangskode && (
        <KodeBoks>
          <div>
            <em>Tilgangskode</em>
            <b>{f.tilgangskode}</b>
          </div>
          <Sekundaer as="button" type="button" onClick={() => navigator.clipboard?.writeText(f.tilgangskode ?? '')}>
            <Icon name="faCopy" /> Kopier
          </Sekundaer>
        </KodeBoks>
      )}

      {f.type === 'byggeplan' && f.adminVarslet === false && (
        <Advarsel>
          <Icon name="faExclamationTriangle" /> Varsel-e-posten gikk ikke ut (sjekk RESEND_API_KEY, EPOST_FRA og
          ADMIN_EPOST). Koden over er gyldig uansett.
        </Advarsel>
      )}

      {f.type === 'ferdig' && f.id && !erDel && <ByggekalkylePanel key={f.id} f={f} onLagre={onKalkyle} />}

      {erDel && <PlukkPanel plukk={f.plukk} deler={deler} />}

      <Spek>{f.sammendrag}</Spek>
      {f.konfigurasjon && <Spek>{f.konfigurasjon}</Spek>}
      {f.melding && <Sitat>{f.melding}</Sitat>}

      {f.id && <AdminOppfolging verdi={f} onLagre={onOppfolging} vurdering={kildeFraForesporsel(f)} />}

      <Radhandlinger>
        {erDel && <BambuKnapp deler={deler} skrivUt={f.plukk?.skrivUt} merke={f.id?.slice(-6)} />}
        {erDel && <ProduktarkKnapp deler={deler} />}
        {deler.length === 1 && (
          <Sekundaer as={Link} to={adapterLenke(tilFlat(deler[0]))}>
            <Icon name="faCube" /> Åpne i designeren
          </Sekundaer>
        )}
        {f.designId && (
          <Sekundaer as={Link} to={`/designverktoy/${f.produktId}?design=${f.designId}`}>
            <Icon name="faFilePdf" /> {f.type === 'byggeplan' ? 'Åpne designet og last ned byggeplanen' : 'Åpne designet'}
          </Sekundaer>
        )}
        <Sekundaer href={mailto}>
          <Icon name="faPaperPlane" /> {f.type === 'byggeplan' ? 'Send kode på e-post' : 'Svar på e-post'}
        </Sekundaer>
      </Radhandlinger>
    </>
  )
}

// --- Henvendelse fra kontaktskjemaet -------------------------------------------

const HENVENDELSE_STATUSER: HenvendelseStatus[] = ['ny', 'besvart', 'lukket']

function henvendelseSvar(h: Henvendelse): string {
  const n = fornavn(h.navn)
  const kropp = [`Hei${n ? ` ${n}` : ''}!`, ``, `Takk for at du tok kontakt med Minio –`, ``, ``, `Vennlig hilsen`, `Kim / Minio`].join('\n')
  return `mailto:${h.epost}?subject=${encodeURIComponent(`${h.emne} – Minio`)}&body=${encodeURIComponent(kropp)}`
}

export function HenvendelseDetaljer({ h, onStatus }: { h: Henvendelse; onStatus: (s: HenvendelseStatus) => void }) {
  return (
    <>
      <Statuslinje verdi={h.status} valg={HENVENDELSE_STATUSER} navn={henvendelseStatusLabel} onEndre={onStatus} />
      <Kontakt>
        <a href={`mailto:${h.epost}`}><Icon name="faEnvelope" /> {h.epost}</a>
        {h.mobil && <a href={`tel:${h.mobil.replace(/\s/g, '')}`}><Icon name="faPhone" /> {h.mobil}</a>}
      </Kontakt>
      <Sitat>{h.melding}</Sitat>
      {h.detaljer && Object.keys(h.detaljer).length > 0 && (
        <Fakta>
          {Object.entries(h.detaljer).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </Fakta>
      )}
      <Radhandlinger>
        <Primaer as="a" href={henvendelseSvar(h)}>
          <Icon name="faPaperPlane" /> Svar på e-post
        </Primaer>
        <Sekundaer as="button" type="button" onClick={() => navigator.clipboard?.writeText(h.epost)}>
          <Icon name="faCopy" /> Kopier e-post
        </Sekundaer>
        {h.mobil && (
          <Sekundaer as="button" type="button" onClick={() => navigator.clipboard?.writeText(h.mobil)}>
            <Icon name="faCopy" /> Kopier mobil
          </Sekundaer>
        )}
      </Radhandlinger>
    </>
  )
}

// --- Prosjektidé fra /prosjekthjelp ------------------------------------------

const IDE_STATUSER: ProsjektIdeStatus[] = ['ny', 'besvart', 'lukket']

function ideSvar(ide: ProsjektIde): string {
  const emne = `Prosjektidéen din${ide.prosjektType ? ` – ${ide.prosjektType.toLowerCase()}` : ''} – Minio`
  const n = fornavn(ide.navn)
  const kropp = [
    `Hei${n ? ` ${n}` : ''}!`,
    ``,
    `Takk for at du delte idéen din på minio.no – her kommer mine tanker:`,
    ``,
    ``,
    `Vennlig hilsen`,
    `Kim / Minio`,
  ].join('\n')
  return `mailto:${ide.epost}?subject=${encodeURIComponent(emne)}&body=${encodeURIComponent(kropp)}`
}

export function ProsjektIdeDetaljer({ ide, onStatus }: { ide: ProsjektIde; onStatus: (s: ProsjektIdeStatus) => void }) {
  return (
    <>
      <Statuslinje verdi={ide.status} valg={IDE_STATUSER} navn={prosjektIdeStatusLabel} onEndre={onStatus} />
      <Kontakt>
        <a href={`mailto:${ide.epost}`}><Icon name="faEnvelope" /> {ide.epost}</a>
        {ide.sted && <span><Icon name="faLocationDot" /> {ide.sted}</span>}
      </Kontakt>
      <Sitat>{ide.melding}</Sitat>
      <Radhandlinger>
        <Primaer as="a" href={ideSvar(ide)}>
          <Icon name="faPaperPlane" /> Svar på e-post
        </Primaer>
        <Sekundaer as="button" type="button" onClick={() => navigator.clipboard?.writeText(ide.epost)}>
          <Icon name="faCopy" /> Kopier e-post
        </Sekundaer>
      </Radhandlinger>
    </>
  )
}

// --- Gavekort -------------------------------------------------------------------

/**
 * Et nytt gavekort venter på betaling. Når giverens faktura er betalt,
 * aktiveres det – først da kan mottakeren løse det inn.
 */
export function GavekortDetaljer({ k, onStatus }: { k: Gavekort; onStatus: (s: GavekortStatus) => void }) {
  return (
    <>
      <Fakta>
        <div><dt>Kode</dt><dd className="kode">{visKode(k.kode)}</dd></div>
        <div><dt>Verdi</dt><dd>{kr(k.verdi)} med frakt</dd></div>
        <div><dt>Fra</dt><dd>{k.fra}</dd></div>
        <div><dt>Status</dt><dd>{gavekortStatusNavn[k.status]}</dd></div>
      </Fakta>
      {k.hilsen && <Sitat>{k.hilsen}</Sitat>}
      <Radhandlinger>
        {k.status === 'venter' && (
          <Primaer type="button" onClick={() => onStatus('aktiv')}>
            <Icon name="faCircleCheck" /> Aktiver – fakturaen er betalt
          </Primaer>
        )}
        {k.status === 'aktiv' && (
          <Sekundaer as="button" type="button" onClick={() => onStatus('venter')}>
            Sett tilbake til venter
          </Sekundaer>
        )}
        {k.status === 'innlost' && (
          <Sekundaer as="button" type="button" onClick={() => onStatus('aktiv')}>
            Gjør aktiv igjen
          </Sekundaer>
        )}
        <Sekundaer href={gavekortLenke(k.kode)} target="_blank" rel="noreferrer">
          <Icon name="faLink" /> Åpne mottakerens lenke
        </Sekundaer>
      </Radhandlinger>
    </>
  )
}

// --- Vurdering --------------------------------------------------------------------

export function VurderingDetaljer({ v }: { v: Vurdering }) {
  return (
    <>
      <Fakta>
        <div><dt>Produktet</dt><dd>{v.produktScore ? `${v.produktScore} av 5` : '–'}</dd></div>
        <div><dt>Kommunikasjon</dt><dd>{v.kommunikasjonScore ? `${v.kommunikasjonScore} av 5` : '–'}</dd></div>
        <div><dt>Kategori</dt><dd>{kategoriNavn[v.kategori] ?? v.kategori}</dd></div>
        <div><dt>Publisering</dt><dd>{v.publisert ? 'Vises på nettsiden' : v.samtykke ? 'Kan publiseres' : 'Ikke samtykke'}</dd></div>
      </Fakta>
      {v.tekst ? <Sitat>{v.tekst}</Sitat> : <Dempet>Ingen kommentar.</Dempet>}
      <Radhandlinger>
        <Sekundaer as={Link} to="/admin/vurderinger">
          <Icon name="faStar" /> Publiser og se alle vurderinger
        </Sekundaer>
      </Radhandlinger>
    </>
  )
}

// --- Felles deler -----------------------------------------------------------------

const Topplinje = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;

  label {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
  }
  label > span {
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.svak};
  }
`

const Fakta = styled.dl<{ $boks?: boolean }>`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.75rem 1.25rem;
  margin: 0;
  ${({ $boks }) =>
    $boks
      ? `padding: 0.85rem 1rem; border: 1px solid ${t.kant}; border-radius: ${t.radiusLiten}; background: ${t.flate};`
      : ''}

  div {
    min-width: 0;
  }
  dt {
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.svak};
  }
  dd {
    margin: 0.15rem 0 0;
    font-size: 0.88rem;
    font-weight: 600;
    color: ${t.blekk};
    overflow-wrap: anywhere;
  }
  dd.kode {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.12em;
  }
`

const Kontakt = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 1.2rem;
  font-size: 0.88rem;

  a,
  span {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    color: ${t.blekk};
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  a:hover {
    text-decoration: underline;
  }
  svg {
    font-size: 0.78rem;
    color: ${t.svak};
  }
`

const Spek = styled.div`
  font-size: 0.8rem;
  line-height: 1.55;
  color: ${t.dempet};
  white-space: pre-line;
  padding-top: 0.6rem;
  border-top: 1px solid ${t.kant};
`

const KodeBoks = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem 0.95rem;
  border: 1px dashed ${t.kant};
  border-radius: ${t.radiusLiten};
  background: ${t.flate};

  em {
    display: block;
    font-style: normal;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.svak};
  }
  b {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 1.45rem;
    letter-spacing: 0.22em;
    color: ${t.blekk};
  }
`

const Advarsel = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.85rem;
  border-radius: ${t.radiusLiten};
  background: ${t.venterSvak};
  color: ${t.venter};
  font-size: 0.82rem;
`

const Dempet = styled.p`
  margin: 0;
  font-size: 0.86rem;
  color: ${t.dempet};
`
