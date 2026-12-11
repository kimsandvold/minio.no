import { useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import MedFet from '../../shared/MedFet'
import { AdminPageHead } from './adminUi'
import { bp, t } from './adminTokens'
import { gaveSideFor, produkterISalg } from '../../../data/gaveSider'
import {
  arsplan,
  datoTekst,
  gjeldendeAnledning,
  LEVERINGSDAGER,
  periodeFor,
  STANDARD,
  stripeFor,
  tekstide,
  type PlanRad,
} from '../../../data/graveringKalender'

/**
 * Promoteringsplanen for gravering: hele året, anledning for anledning.
 *
 * Alt her kommer fra gavekalenderen (src/data/graveringKalender.ts). Den
 * bestemmer også hva /gravering og forsiden viser – så det som står her er
 * nøyaktig det kundene ser i hver periode. Vil du endre tekst, datoer eller
 * prioritet, gjør du det i kalenderfila.
 *
 * Datoene regnes ut på nytt for hvert år: påske, morsdag og farsdag flytter
 * seg, og «bestill innen» er gavedagen minus produksjonstid og frakt.
 */

const MANEDER = ['Jan', 'Feb', 'Mar', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Des']
const FARGER = ['#a8512c', '#2f6f46', '#3d5f8a', '#8a6318', '#7a4a7e', '#2f7a7a', '#9c3621', '#5b6b3a']

const dagIAr = (d: Date) => (d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 86400000
const dagerIAr = (ar: number) => (new Date(ar + 1, 0, 1).getTime() - new Date(ar, 0, 1).getTime()) / 86400000
const dagerTil = (d: Date, fra: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(fra.getFullYear(), fra.getMonth(), fra.getDate()).getTime()) / 86400000)

export default function AdminPromoteringPage() {
  const idag = new Date()
  const [ar, settAr] = useState(idag.getFullYear())
  const plan = arsplan(ar)
  const naa = gjeldendeAnledning(idag)
  const naaPeriode = periodeFor(naa, idag)
  const stripe = stripeFor(naa, idag)
  const neste = arsplan(idag.getFullYear())
    .concat(arsplan(idag.getFullYear() + 1))
    .find((r) => r.p.start > idag && r.a.id !== naa.id)
  const lengde = dagerIAr(ar)

  return (
    <>
      <AdminPageHead
        title="Promotering"
        subtitle="Gavekalenderen for gravering: hva siden og forsiden løfter fram gjennom året, og hva du bør poste når."
      />

      <Naa>
        <div>
          <Etikett>Nå på /gravering</Etikett>
          <h2>{naa.navn}</h2>
          <p className="tittel">«{naa.tittel}»</p>
          {stripe && <p className="stripe"><MedFet tekst={stripe} /></p>}
          <p className="meta">
            {naa.id === STANDARD.id
              ? 'Ingen anledning gjelder – siden viser standardteksten.'
              : `Til og med ${datoTekst(naaPeriode.slutt)}${naaPeriode.topp ? ` · gavedag ${datoTekst(naaPeriode.topp)}` : ''}`}
          </p>
          <Lenker>
            <a href={`/gravering?anledning=${naa.id}`} target="_blank" rel="noreferrer">
              <Icon name="faEye" /> Se siden
            </a>
          </Lenker>
        </div>
        {neste && (
          <Neste>
            <Etikett>Neste</Etikett>
            <strong>{neste.a.navn}</strong>
            <span>
              Fra {datoTekst(neste.p.start)} · om {dagerTil(neste.p.start, idag)} dager
            </span>
            <span className="some">{neste.a.some}</span>
          </Neste>
        )}
      </Naa>

      <Linje>
        <Navigasjon>
          <Pil type="button" aria-label="Forrige år" onClick={() => settAr(ar - 1)}><Icon name="faChevronLeft" /></Pil>
          <strong>{ar}</strong>
          <Pil type="button" aria-label="Neste år" onClick={() => settAr(ar + 1)}><Icon name="faChevronRight" /></Pil>
        </Navigasjon>
        <Forklaring>Linja viser når anledningen står på siden. Prikken er gavedagen, streken «bestill innen» ({LEVERINGSDAGER} dager før).</Forklaring>
      </Linje>

      <Tidslinje>
        <Maneder>
          {MANEDER.map((m) => <span key={m}>{m}</span>)}
        </Maneder>
        {plan.map((r, i) => (
          <Spor key={r.a.id}>
            <Navn>{r.a.navn}</Navn>
            <Bane>
              {deler(r, ar).map(([fra, til], k) => (
                <Stolpe
                  key={k}
                  style={{ left: `${(fra / lengde) * 100}%`, width: `${Math.max(0.6, ((til - fra + 1) / lengde) * 100)}%`, background: FARGER[i % FARGER.length] }}
                  $aktiv={r.a.id === naa.id && ar === idag.getFullYear()}
                  title={`${datoTekst(r.p.start)} – ${datoTekst(r.p.slutt)}`}
                />
              ))}
              {r.frist && r.frist.getFullYear() === ar && <Frist style={{ left: `${(dagIAr(r.frist) / lengde) * 100}%` }} />}
              {r.p.topp && r.p.topp.getFullYear() === ar && <Topp style={{ left: `${(dagIAr(r.p.topp) / lengde) * 100}%`, borderColor: FARGER[i % FARGER.length] }} />}
            </Bane>
          </Spor>
        ))}
        {ar === idag.getFullYear() && <Idag style={{ left: `calc(150px + (100% - 150px) * ${dagIAr(idag) / lengde})` }} />}
      </Tidslinje>

      <Kort>
        {plan.map((r, i) => (
          <Anledning key={r.a.id} $aktiv={r.a.id === naa.id && ar === idag.getFullYear()} style={{ borderTopColor: FARGER[i % FARGER.length] }}>
            <header>
              <div>
                <h3>{r.a.navn}</h3>
                <span>
                  {datoTekst(r.p.start)} – {datoTekst(r.p.slutt)}
                  {r.p.slutt.getFullYear() !== r.p.start.getFullYear() && ` ${r.p.slutt.getFullYear()}`}
                </span>
              </div>
              <a href={`/gravering?anledning=${r.a.id}`} target="_blank" rel="noreferrer" aria-label={`Forhåndsvis ${r.a.navn}`}>
                <Icon name="faEye" />
              </a>
            </header>
            {(r.p.topp || r.frist) && (
              <Datoer>
                {r.p.topp && <span><b>Gavedag</b> {datoTekst(r.p.topp)}</span>}
                {r.frist && <span><b>Bestill innen</b> {datoTekst(r.frist)}</span>}
                <span><b>Begynn å poste</b> {datoTekst(r.p.start)}</span>
              </Datoer>
            )}
            <p className="tittel">«{r.a.tittel}»</p>
            <Felt>
              <b>SoMe</b>
              <p>{r.a.some}</p>
            </Felt>
            <Felt>
              <b>Løft fram</b>
              <p>{produkterISalg(r.a).map((p) => p.navn).join(' · ')}</p>
            </Felt>
            <Felt>
              <b>Tekstideer</b>
              <p>{r.a.tekstideer.map((x) => `«${tekstide(x, r.p.start.getFullYear())}»`).join('  ')}</p>
            </Felt>
            {gaveSideFor(r.a.id) && (
              <Felt>
                <b>Landingsside – lenk hit fra SoMe</b>
                <p>
                  <a href={`/gravering/${gaveSideFor(r.a.id)!.slug}`} target="_blank" rel="noreferrer">
                    minio.no/gravering/{gaveSideFor(r.a.id)!.slug}
                  </a>
                </p>
              </Felt>
            )}
            <Chips>
              {r.a.sokeord.map((s) => <span key={s}>{s}</span>)}
            </Chips>
          </Anledning>
        ))}
      </Kort>
    </>
  )
}

/** Dagene i året perioden dekker – delt i to hvis den krysser nyttår. */
function deler(r: PlanRad, ar: number): Array<[number, number]> {
  const ut: Array<[number, number]> = []
  const start = r.p.start.getFullYear() < ar ? 0 : dagIAr(r.p.start)
  const slutt = r.p.slutt.getFullYear() > ar ? dagerIAr(ar) - 1 : dagIAr(r.p.slutt)
  if (r.p.start.getFullYear() <= ar && r.p.slutt.getFullYear() >= ar) ut.push([start, slutt])
  // En periode som startet i fjor (f.eks. nyttår) vises også i starten av året.
  const fjor = r.a.periode(ar - 1)
  if (fjor.slutt.getFullYear() === ar) ut.push([0, dagIAr(fjor.slutt)])
  return ut
}

const Etikett = styled.span`
  display: block;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${t.aksent};
  margin-bottom: 0.3rem;
`

const Naa = styled.section`
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 1rem;
  margin-bottom: 1.6rem;

  > div:first-child {
    padding: 1.3rem 1.4rem;
    border-radius: ${t.radius};
    background: ${t.flate};
    border: 1px solid ${t.kant};
    box-shadow: ${t.skygge};
  }
  h2 {
    margin: 0;
    font-size: 1.35rem;
    letter-spacing: -0.02em;
    color: ${t.blekk};
  }
  .tittel {
    margin: 0.35rem 0 0;
    font-size: 0.95rem;
    color: ${t.blekk};
  }
  .stripe {
    margin: 0.6rem 0 0;
    padding: 0.55rem 0.8rem;
    border-radius: ${t.radiusLiten};
    background: ${t.aksentSvak};
    font-size: 0.84rem;
    color: ${t.blekk};
  }
  .meta {
    margin: 0.6rem 0 0;
    font-size: 0.8rem;
    color: ${t.dempet};
  }

  @media (max-width: ${bp.smal}) {
    grid-template-columns: 1fr;
  }
`

const Neste = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 1.3rem 1.4rem;
  border-radius: ${t.radius};
  background: ${t.senket};
  border: 1px dashed ${t.kant};

  strong {
    font-size: 1.05rem;
    color: ${t.blekk};
  }
  span {
    font-size: 0.82rem;
    color: ${t.dempet};
  }
  .some {
    margin-top: 0.4rem;
    color: ${t.blekk};
    line-height: 1.45;
  }
`

const Lenker = styled.div`
  margin-top: 0.9rem;

  a {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.5rem 0.9rem;
    border: 1px solid ${t.kant};
    border-radius: ${t.radiusRund};
    color: ${t.blekk};
    font-size: 0.82rem;
    font-weight: 600;
    text-decoration: none;

    &:hover {
      border-color: ${t.svak};
    }
  }
`

const Linje = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1rem;
  margin-bottom: 0.8rem;
`

const Navigasjon = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;

  strong {
    font-size: 1.05rem;
    font-variant-numeric: tabular-nums;
    color: ${t.blekk};
  }
`

const Pil = styled.button`
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid ${t.kant};
  border-radius: 50%;
  background: ${t.flate};
  color: ${t.blekk};
  cursor: pointer;

  &:hover {
    border-color: ${t.svak};
  }
`

const Forklaring = styled.p`
  margin: 0;
  font-size: 0.78rem;
  color: ${t.svak};
`

const Tidslinje = styled.div`
  position: relative;
  padding: 0.9rem 1rem 0.6rem;
  border-radius: ${t.radius};
  background: ${t.flate};
  border: 1px solid ${t.kant};
  margin-bottom: 1.6rem;
  overflow-x: auto;
`

const Maneder = styled.div`
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  margin-left: 150px;
  min-width: 600px;
  font-size: 0.7rem;
  font-weight: 600;
  color: ${t.svak};
  margin-bottom: 0.4rem;

  span {
    border-left: 1px solid ${t.kantSvak};
    padding-left: 0.3rem;
  }
`

const Spor = styled.div`
  display: grid;
  grid-template-columns: 150px 1fr;
  align-items: center;
  min-width: 750px;
  height: 26px;
`

const Navn = styled.span`
  font-size: 0.78rem;
  color: ${t.blekk};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-right: 0.6rem;
`

const Bane = styled.div`
  position: relative;
  height: 100%;
  background: repeating-linear-gradient(90deg, transparent 0 calc(100% / 12 - 1px), ${t.kantSvak} calc(100% / 12 - 1px) calc(100% / 12));
`

const Stolpe = styled.span<{ $aktiv: boolean }>`
  position: absolute;
  top: 7px;
  height: 12px;
  border-radius: 6px;
  opacity: ${({ $aktiv }) => ($aktiv ? 1 : 0.55)};
  box-shadow: ${({ $aktiv }) => ($aktiv ? '0 0 0 2px #fff, 0 0 0 4px rgba(168,81,44,.35)' : 'none')};
`

const Topp = styled.span`
  position: absolute;
  top: 5px;
  width: 16px;
  height: 16px;
  margin-left: -8px;
  border-radius: 50%;
  background: #fff;
  border: 3px solid;
`

const Frist = styled.span`
  position: absolute;
  top: 3px;
  bottom: 3px;
  width: 2px;
  margin-left: -1px;
  background: ${t.blekk};
  opacity: 0.55;
`

const Idag = styled.span`
  position: absolute;
  top: 0.6rem;
  bottom: 0.4rem;
  width: 2px;
  margin-left: 1rem;
  background: ${t.fare};
  pointer-events: none;

  &::before {
    content: 'I dag';
    position: absolute;
    top: -0.2rem;
    left: 4px;
    font-size: 0.62rem;
    font-weight: 700;
    color: ${t.fare};
  }
`

const Kort = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 0.9rem;
`

const Anledning = styled.article<{ $aktiv: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.1rem 1.2rem 1.2rem;
  border-radius: ${t.radius};
  background: ${t.flate};
  border: 1px solid ${({ $aktiv }) => ($aktiv ? t.aksent : t.kant)};
  border-top: 4px solid;
  box-shadow: ${({ $aktiv }) => ($aktiv ? t.skyggeHev : t.skygge)};

  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.6rem;
  }
  h3 {
    margin: 0;
    font-size: 1rem;
    color: ${t.blekk};
  }
  header span {
    font-size: 0.78rem;
    color: ${t.dempet};
  }
  header a {
    width: 32px;
    height: 32px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 1px solid ${t.kant};
    color: ${t.dempet};

    &:hover {
      color: ${t.blekk};
      border-color: ${t.svak};
    }
  }
  .tittel {
    margin: 0;
    font-size: 0.88rem;
    font-weight: 600;
    color: ${t.blekk};
  }
`

const Datoer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;

  span {
    padding: 0.25rem 0.6rem;
    border-radius: ${t.radiusRund};
    background: ${t.senket};
    border: 1px solid ${t.kantSvak};
    font-size: 0.74rem;
    color: ${t.blekk};
  }
  b {
    font-weight: 600;
    color: ${t.dempet};
    margin-right: 0.2rem;
  }
`

const Felt = styled.div`
  b {
    display: block;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.svak};
    margin-bottom: 0.15rem;
  }
  p {
    margin: 0;
    font-size: 0.83rem;
    line-height: 1.45;
    color: ${t.blekk};
  }
  a {
    color: ${t.aksent};
    font-weight: 600;
  }
`

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-top: auto;

  span {
    padding: 0.2rem 0.55rem;
    border-radius: ${t.radiusRund};
    background: ${t.aksentSvak};
    color: ${t.aksent};
    font-size: 0.72rem;
    font-weight: 600;
  }
`
