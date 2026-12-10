import { useCallback, useMemo, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { AdminPageHead, LasterListe } from './adminUi'
import { bp, t } from './adminTokens'
import { TYPER, useInnboks, type Element } from './innboks/data'
import { Miniatyr, PlanVelger, Skuff, Statuspille, Typemerke } from './innboks/ui'
import { fraIso, iso, kr, planTekst, plussDager, ukenummer, ukestart } from './innboks/tid'

/**
 * Arbeidskalenderen: når skal det som er bestilt, lages?
 *
 * Til venstre ligger jobbene som venter – de forsinkede øverst, så de som
 * ikke har fått en dag ennå. Dra en jobb inn på en dag for å planlegge den,
 * og tilbake for å ta den ut igjen. Huk av når den er gjort; den blir stående
 * på dagen sin, dempet, så uka også viser hva som faktisk ble gjort.
 *
 * Planen er bare din – kunden ser den ikke. Den lagres på selve bestillingen
 * (`planlagtDato`), så den følger med i innboksen også.
 *
 * På telefon finnes ikke dra-og-slipp. Der åpner man jobben og velger dag.
 */

const DAGER = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn']

export default function AdminKalenderPage() {
  const { laster, feil, elementer, detaljer, settPlan, markerGjort, gravering, ordreskisse } = useInnboks()
  const [start, settStart] = useState(() => ukestart(new Date()))
  const [uker, settUker] = useState<1 | 2>(2)
  const [valgt, settValgt] = useState<string | null>(null)
  const [drar, settDrar] = useState<string | null>(null)
  const [over, settOver] = useState<string | null>(null)
  const [lagrefeil, settLagrefeil] = useState('')

  const idag = iso(new Date())

  /** Alt som kan ligge i kalenderen: jobber som er planlagt, eller som venter på å bli det. */
  const jobber = useMemo(() => elementer.filter((el) => el.plan && (el.plan.dato || el.aaBehandle)), [elementer])

  const forsinket = jobber
    .filter((el) => el.plan?.dato && el.plan.dato < idag && !el.oppfolging?.gjort && el.aaBehandle)
    .sort((a, b) => (a.plan!.dato! < b.plan!.dato! ? -1 : 1))
  const uplanlagt = jobber.filter((el) => !el.plan?.dato && !el.oppfolging?.gjort).sort((a, b) => a.tid - b.tid)

  const dager = useMemo(
    () => Array.from({ length: uker * 7 }, (_, i) => iso(plussDager(start, i))),
    [start, uker],
  )
  const perDag = useMemo(() => {
    const m: Record<string, Element[]> = {}
    for (const el of jobber) {
      const d = el.plan?.dato
      if (d) (m[d] ??= []).push(el)
    }
    // Det som gjenstår øverst; det som er gjort synker.
    for (const d of Object.keys(m)) m[d].sort((a, b) => Number(Boolean(a.oppfolging?.gjort)) - Number(Boolean(b.oppfolging?.gjort)))
    return m
  }, [jobber])

  const iPerioden = dager.reduce((n, d) => n + (perDag[d]?.length ?? 0), 0)
  const gjortIPerioden = dager.reduce((n, d) => n + (perDag[d]?.filter((e) => e.oppfolging?.gjort).length ?? 0), 0)
  const verdiIPerioden = dager.reduce((n, d) => n + (perDag[d]?.reduce((s, e) => s + (e.belop ?? 0), 0) ?? 0), 0)

  const lagre = useCallback(
    async (el: Element, dato: string | null) => {
      settLagrefeil('')
      try {
        await settPlan(el, dato)
      } catch {
        settLagrefeil('Planen ble ikke lagret. Prøv igjen.')
      }
    },
    [settPlan],
  )

  const finn = (nokkel: string | null) => (nokkel ? elementer.find((e) => e.nokkel === nokkel) : undefined)
  const apent = finn(valgt)

  // --- Dra og slipp ------------------------------------------------------------------

  const startDra = (e: DragEvent, el: Element) => {
    e.dataTransfer.setData('text/plain', el.nokkel)
    e.dataTransfer.effectAllowed = 'move'
    settDrar(el.nokkel)
  }
  const slipp = (e: DragEvent, dato: string | null) => {
    e.preventDefault()
    const el = finn(e.dataTransfer.getData('text/plain') || drar)
    settDrar(null)
    settOver(null)
    if (el && (el.plan?.dato ?? null) !== dato) lagre(el, dato)
  }
  const mottak = (mal: string) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      if (over !== mal) settOver(mal)
    },
    onDragLeave: () => settOver((o) => (o === mal ? null : o)),
  })

  const kort = (el: Element, kompakt = false) => {
    const gjort = Boolean(el.oppfolging?.gjort)
    const sent = el.plan?.dato && el.plan.dato < idag && !gjort
    return (
      <Jobb
        key={el.nokkel}
        draggable
        onDragStart={(e) => startDra(e, el)}
        onDragEnd={() => {
          settDrar(null)
          settOver(null)
        }}
        data-gjort={gjort ? '' : undefined}
        data-sent={sent ? '' : undefined}
        data-drar={drar === el.nokkel ? '' : undefined}
        data-kompakt={kompakt ? '' : undefined}
      >
        <JobbKnapp type="button" onClick={() => settValgt(el.nokkel)} title="Åpne">
          {!kompakt && (
            <Miniatyr
              el={el}
              storrelse={34}
              gravering={el.type === 'gravering' ? gravering(el.id) : undefined}
              skisse={el.type === 'bestilling' ? ordreskisse(el.id) : undefined}
            />
          )}
          <span className="tekst">
            <strong>{el.tittel}</strong>
            <small>
              <Icon name={TYPER[el.type].ikon} /> {el.undertittel.split(' · ')[0]}
            </small>
          </span>
        </JobbKnapp>
        {el.oppfolging && (
          <Hake
            type="button"
            data-pa={gjort ? '' : undefined}
            onClick={() => markerGjort(el, !gjort)}
            aria-label={gjort ? 'Marker som ikke gjort' : 'Marker som gjort'}
            title={gjort ? 'Gjort – trykk for å angre' : 'Marker som gjort'}
          >
            <Icon name="faCheck" />
          </Hake>
        )}
      </Jobb>
    )
  }

  const slutt = plussDager(start, uker * 7 - 1)
  const periode =
    start.getMonth() === slutt.getMonth()
      ? `${start.getDate()}.–${slutt.getDate()}. ${slutt.toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' })}`
      : `${start.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })} – ${slutt.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })}`

  return (
    <>
      <AdminPageHead
        title="Kalender"
        subtitle="Planlegg når jobbene skal gjøres. Dra fra venstre inn på en dag – og huk av når de er gjort."
        actions={
          <Innbokslenke to="/admin/innboks">
            <Icon name="faTableList" /> Innboks
          </Innbokslenke>
        }
      />

      <Linje>
        <Navigasjon>
          <Pilknapp type="button" onClick={() => settStart((s) => plussDager(s, -7))} aria-label="Forrige uke">
            <Icon name="faChevronLeft" />
          </Pilknapp>
          <Pilknapp type="button" onClick={() => settStart((s) => plussDager(s, 7))} aria-label="Neste uke">
            <Icon name="faChevronRight" />
          </Pilknapp>
          <Idagknapp type="button" onClick={() => settStart(ukestart(new Date()))}>
            I dag
          </Idagknapp>
          <Periode>
            <strong>{periode}</strong>
            <span>
              Uke {ukenummer(start)}
              {uker === 2 ? `–${ukenummer(slutt)}` : ''}
            </span>
          </Periode>
        </Navigasjon>

        <Oppsummering>
          <span><b>{iPerioden}</b> planlagt</span>
          <span><b>{gjortIPerioden}</b> gjort</span>
          {verdiIPerioden > 0 && <span><b>{kr(verdiIPerioden)}</b> i arbeid</span>}
        </Oppsummering>

        <Segment role="tablist" aria-label="Visning">
          <button type="button" data-pa={uker === 1 ? '' : undefined} onClick={() => settUker(1)}>
            1 uke
          </button>
          <button type="button" data-pa={uker === 2 ? '' : undefined} onClick={() => settUker(2)}>
            2 uker
          </button>
        </Segment>
      </Linje>

      {(feil.length > 0 || lagrefeil) && (
        <Varsel role="alert">
          <Icon name="faTriangleExclamation" /> {lagrefeil || `Noe kunne ikke hentes (${feil.join(', ')}).`}
        </Varsel>
      )}

      {laster ? (
        <LasterListe antall={4} />
      ) : (
        <Flate>
          <Venteliste
            data-over={over === 'uplanlagt' ? '' : undefined}
            onDrop={(e) => slipp(e, null)}
            {...mottak('uplanlagt')}
          >
            {forsinket.length > 0 && (
              <>
                <Listetittel data-fare="">
                  <Icon name="faTriangleExclamation" /> Forsinket <em>{forsinket.length}</em>
                </Listetittel>
                <Stabel>{forsinket.map((el) => kort(el))}</Stabel>
              </>
            )}
            <Listetittel>
              Ikke planlagt <em>{uplanlagt.length}</em>
            </Listetittel>
            {uplanlagt.length ? (
              <Stabel>{uplanlagt.map((el) => kort(el))}</Stabel>
            ) : (
              <Tomt>
                <Icon name="faCircleCheck" />
                Alt som er bestilt, har fått en dag.
              </Tomt>
            )}
            <Hint>Dra en jobb hit for å ta den ut av planen.</Hint>
          </Venteliste>

          <Rutenett $uker={uker}>
            {DAGER.map((d, i) => (
              <Ukedag key={d} data-helg={i > 4 ? '' : undefined}>
                {d}
              </Ukedag>
            ))}
            {dager.map((dato, i) => {
              const d = fraIso(dato)
              const liste = perDag[dato] ?? []
              const igjen = liste.filter((e) => !e.oppfolging?.gjort).length
              return (
                <Dag
                  key={dato}
                  data-idag={dato === idag ? '' : undefined}
                  data-fortid={dato < idag ? '' : undefined}
                  data-helg={i % 7 > 4 ? '' : undefined}
                  data-over={over === dato ? '' : undefined}
                  onDrop={(e) => slipp(e, dato)}
                  {...mottak(dato)}
                >
                  <Dagtopp>
                    <span className="ukedag">{DAGER[i % 7]}</span>
                    <span className="dato">{d.getDate()}</span>
                    {d.getDate() === 1 || i === 0 ? (
                      <span className="maaned">{d.toLocaleDateString('nb-NO', { month: 'short' })}</span>
                    ) : null}
                    {liste.length > 0 && (
                      <span className="teller" title={`${igjen} igjen av ${liste.length}`}>
                        {igjen === 0 ? <Icon name="faCheck" /> : igjen}
                      </span>
                    )}
                  </Dagtopp>
                  <Stabel>{liste.map((el) => kort(el, uker === 2 && liste.length > 3))}</Stabel>
                </Dag>
              )
            })}
          </Rutenett>
        </Flate>
      )}

      <Skuff
        apen={Boolean(apent)}
        onLukk={() => settValgt(null)}
        tittel={
          apent && (
            <Skufftopp>
              <Miniatyr
                el={apent}
                storrelse={48}
                gravering={apent.type === 'gravering' ? gravering(apent.id) : undefined}
                skisse={apent.type === 'bestilling' ? ordreskisse(apent.id) : undefined}
              />
              <div>
                <Typemerke>
                  <Icon name={TYPER[apent.type].ikon} /> {TYPER[apent.type].navn}
                  {apent.plan?.dato ? ` · ${planTekst(apent.plan.dato)}` : ''}
                </Typemerke>
                <h2>{apent.tittel}</h2>
                <p>{apent.undertittel}</p>
              </div>
              <Statuspille $tone={apent.tone}>{apent.status}</Statuspille>
            </Skufftopp>
          )
        }
      >
        {apent && (
          <>
            {apent.plan && <PlanVelger dato={apent.plan.dato} onEndre={(d) => lagre(apent, d)} />}
            {detaljer(apent)}
          </>
        )}
      </Skuff>
    </>
  )
}

// --- Stil ----------------------------------------------------------------------------

const Innbokslenke = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1rem;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusRund};
  background: ${t.flate};
  color: ${t.blekk};
  font-size: 0.86rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    border-color: ${t.svak};
  }
`

const Linje = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem 1.2rem;
  margin-bottom: 1rem;
`

const Navigasjon = styled.div`
  display: flex;
  align-items: center;
  gap: 0.4rem;
`

const Pilknapp = styled.button`
  width: 36px;
  height: 36px;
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

const Idagknapp = styled.button`
  height: 36px;
  padding: 0 0.95rem;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusRund};
  background: ${t.flate};
  color: ${t.blekk};
  font-family: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
`

const Periode = styled.div`
  display: flex;
  flex-direction: column;
  margin-left: 0.6rem;

  strong {
    font-size: 1.02rem;
    font-weight: 700;
    color: ${t.blekk};
    letter-spacing: -0.01em;
  }
  span {
    font-size: 0.76rem;
    color: ${t.svak};
  }
`

const Oppsummering = styled.div`
  display: flex;
  gap: 1.1rem;
  font-size: 0.82rem;
  color: ${t.dempet};

  b {
    color: ${t.blekk};
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: ${bp.smal}) {
    order: 3;
  }
`

const Segment = styled.div`
  display: inline-flex;
  padding: 4px;
  gap: 2px;
  border-radius: ${t.radiusRund};
  background: #e9ebef;

  button {
    padding: 0.4rem 0.85rem;
    border: 0;
    border-radius: ${t.radiusRund};
    background: transparent;
    color: ${t.dempet};
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }
  button[data-pa] {
    background: ${t.flate};
    color: ${t.blekk};
    box-shadow: 0 1px 3px rgba(17, 24, 39, 0.12);
  }

  @media (max-width: ${bp.mobil}) {
    display: none;
  }
`

const Varsel = styled.p`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 1rem;
  padding: 0.65rem 0.9rem;
  border-radius: ${t.radiusLiten};
  background: ${t.venterSvak};
  color: ${t.venter};
  font-size: 0.84rem;
`

const Flate = styled.div`
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  gap: 1rem;
  align-items: start;

  @media (max-width: ${bp.mobil}) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const Venteliste = styled.aside`
  position: sticky;
  top: 80px;
  max-height: calc(100dvh - 100px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem;
  border: 1px solid ${t.kant};
  border-radius: 16px;
  background: ${t.flate};
  box-shadow: ${t.skygge};
  transition: box-shadow 0.15s, border-color 0.15s;

  &[data-over] {
    border-color: ${t.aksent};
    box-shadow: 0 0 0 3px ${t.aksentSvak};
  }

  @media (max-width: ${bp.mobil}) {
    position: static;
    max-height: none;
  }
`

const Listetittel = styled.h3`
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0.15rem 0 0;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: ${t.dempet};

  em {
    margin-left: auto;
    font-style: normal;
    color: ${t.svak};
  }
  &[data-fare] {
    color: ${t.fare};
  }
`

const Stabel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
`

const Tomt = styled.p`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.75rem;
  border-radius: ${t.radiusLiten};
  background: ${t.nySvak};
  color: ${t.ny};
  font-size: 0.8rem;
  font-weight: 600;
`

const Hint = styled.p`
  margin: 0.3rem 0 0;
  font-size: 0.72rem;
  color: ${t.svak};

  @media (max-width: ${bp.mobil}) {
    display: none;
  }
`

const Rutenett = styled.div<{ $uker: number }>`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border: 1px solid ${t.kant};
  border-radius: 16px;
  overflow: hidden;
  background: ${t.kant};
  gap: 1px;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04), 0 12px 32px -24px rgba(17, 24, 39, 0.25);

  /* På telefon blir uka en liste med dager under hverandre. */
  @media (max-width: ${bp.mobil}) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const Ukedag = styled.div`
  padding: 0.55rem 0.7rem;
  background: ${t.senket};
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: ${t.svak};

  &[data-helg] {
    color: #b5bac3;
  }
  @media (max-width: ${bp.mobil}) {
    display: none;
  }
`

const Dag = styled.div`
  min-height: 150px;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.55rem;
  background: ${t.flate};
  transition: background 0.12s, box-shadow 0.12s;

  &[data-helg] {
    background: #fbfbfc;
  }
  &[data-fortid] {
    background: #fafafb;
  }
  &[data-fortid] > div:first-child .dato {
    color: ${t.svak};
  }
  &[data-idag] {
    background: linear-gradient(180deg, rgba(168, 81, 44, 0.05), ${t.flate} 70%);
  }
  &[data-over] {
    background: ${t.aksentSvak};
    box-shadow: inset 0 0 0 2px ${t.aksent};
  }

  @media (max-width: ${bp.mobil}) {
    min-height: 0;
    &:not([data-idag]):not([data-over]) > div:last-child:empty {
      display: none;
    }
  }
`

const Dagtopp = styled.div`
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 26px;

  .ukedag {
    display: none;
    font-size: 0.78rem;
    font-weight: 600;
    color: ${t.dempet};
  }
  .dato {
    display: grid;
    place-items: center;
    min-width: 26px;
    height: 26px;
    border-radius: 50%;
    font-size: 0.86rem;
    font-weight: 700;
    color: ${t.blekk};
    font-variant-numeric: tabular-nums;
  }
  [data-idag] > & .dato {
    background: ${t.aksent};
    color: #fff;
  }
  .maaned {
    font-size: 0.74rem;
    font-weight: 600;
    color: ${t.svak};
  }
  .teller {
    margin-left: auto;
    min-width: 20px;
    height: 20px;
    padding: 0 0.35rem;
    display: grid;
    place-items: center;
    border-radius: ${t.radiusRund};
    background: ${t.senket};
    font-size: 0.7rem;
    font-weight: 700;
    color: ${t.dempet};

    svg {
      font-size: 0.6rem;
      color: ${t.ny};
    }
  }

  @media (max-width: ${bp.mobil}) {
    .ukedag {
      display: inline;
    }
  }
`

const Jobb = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.4rem 0.4rem 0.4rem 0.45rem;
  border: 1px solid ${t.kant};
  border-radius: 11px;
  background: ${t.flate};
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.05);
  cursor: grab;
  transition: transform 0.12s, box-shadow 0.12s, opacity 0.12s;

  &::before {
    content: '';
    position: absolute;
    left: -1px;
    top: 8px;
    bottom: 8px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: ${t.aksent};
    opacity: 0.85;
  }
  &:hover {
    box-shadow: 0 6px 16px -10px rgba(17, 24, 39, 0.4);
    transform: translateY(-1px);
  }
  &[data-drar] {
    opacity: 0.4;
  }
  &[data-sent]::before {
    background: ${t.fare};
  }
  &[data-gjort] {
    background: ${t.senket};
    box-shadow: none;
  }
  &[data-gjort]::before {
    background: ${t.ny};
  }
  &[data-gjort] strong {
    color: ${t.dempet};
    text-decoration: line-through;
    text-decoration-color: ${t.svak};
  }
  &[data-kompakt] {
    padding-top: 0.28rem;
    padding-bottom: 0.28rem;
  }
`

const JobbKnapp = styled.button`
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: inherit;

  .tekst {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  strong {
    font-size: 0.8rem;
    font-weight: 650;
    color: ${t.blekk};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.7rem;
    color: ${t.dempet};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    svg {
      flex-shrink: 0;
      font-size: 0.6rem;
      color: ${t.svak};
    }
  }
`

const Hake = styled.button`
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border: 1.5px solid ${t.kant};
  border-radius: 50%;
  background: ${t.flate};
  color: transparent;
  font-size: 0.62rem;
  cursor: pointer;
  transition: background 0.12s, border-color 0.12s, color 0.12s;

  &:hover {
    border-color: ${t.ny};
    color: ${t.ny};
  }
  &[data-pa] {
    border-color: ${t.ny};
    background: ${t.ny};
    color: #fff;
  }
`

const Skufftopp = styled.div`
  display: flex;
  align-items: center;
  gap: 0.85rem;

  > div {
    min-width: 0;
    flex: 1;
  }
  h2 {
    margin: 0.15rem 0 0.1rem;
    font-size: 1.1rem;
    font-weight: 700;
    color: ${t.blekk};
    letter-spacing: -0.01em;
  }
  p {
    margin: 0;
    font-size: 0.82rem;
    color: ${t.dempet};
    overflow-wrap: anywhere;
  }
`
