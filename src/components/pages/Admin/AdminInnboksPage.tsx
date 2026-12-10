import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled, { keyframes } from 'styled-components'
import Icon from '../../shared/Icon'
import { AdminPageHead, Empty, LasterListe } from './adminUi'
import { bp, t } from './adminTokens'
import { TYPE_REKKEFOLGE, TYPER, useInnboks, type Element, type InnboksType } from './innboks/data'
import { Fremdrift, Miniatyr, PlanVelger, Statuspille, Typemerke } from './innboks/ui'
import { iso, kr, planTekst, plussDager, tidTekst } from './innboks/tid'

/**
 * Innboksen: alt som kommer inn, i én liste.
 *
 * Før lå bestillinger, graveringer, forespørsler, henvendelser, idéer og
 * gavekort på hver sin side, og man måtte klikke seg gjennom seks menypunkter
 * for å se om noe nytt hadde kommet. Nå er alt her, nyeste først, gruppert på
 * dag. Filtrene øverst snevrer inn: hva det gjelder (typen), og hvor langt det
 * har kommet (fokus).
 *
 * Filtrene ligger i adressen (?type=gravering&vis=alle), så de gamle lenkene
 * – også /admin/graveringer i e-postvarslene – lander i riktig utsnitt.
 */

type Fokus = 'aapne' | 'nye' | 'uplanlagt' | 'usendt' | 'ufakturert' | 'alle'

const FOKUS: Array<{ id: Fokus; navn: string; hint: string }> = [
  { id: 'aapne', navn: 'Å behandle', hint: 'Alt det fortsatt er noe å gjøre med' },
  { id: 'nye', navn: 'Nye', hint: 'Ingen har rørt dem ennå' },
  { id: 'uplanlagt', navn: 'Ikke planlagt', hint: 'Jobber uten dato i kalenderen' },
  { id: 'usendt', navn: 'Ikke sendt', hint: 'Laget eller bestilt, men ikke sendt' },
  { id: 'ufakturert', navn: 'Ikke fakturert', hint: 'Mangler faktura' },
  { id: 'alle', navn: 'Alt', hint: 'Hele historikken' },
]

const treffer = (el: Element, f: Fokus) => {
  switch (f) {
    case 'aapne':
      return el.aaBehandle
    case 'nye':
      return el.ny
    case 'uplanlagt':
      return Boolean(el.plan && !el.plan.dato && el.aaBehandle && !el.oppfolging?.gjort)
    case 'usendt':
      return Boolean(el.oppfolging && !el.oppfolging.sendt && el.aaBehandle)
    case 'ufakturert':
      return Boolean(el.oppfolging && !el.oppfolging.fakturert && el.status !== 'Kansellert')
    case 'alle':
      return true
  }
}

/** «I dag», «I går», ukedag innen en uke, ellers måned og år. */
function gruppe(ms: number): string {
  if (!ms) return 'Uten dato'
  const d = new Date(ms)
  const dag = iso(d)
  if (dag === iso(new Date())) return 'I dag'
  if (dag === iso(plussDager(new Date(), -1))) return 'I går'
  if (Date.now() - ms < 6 * 86_400_000) {
    const navn = d.toLocaleDateString('nb-NO', { weekday: 'long' })
    return navn.charAt(0).toUpperCase() + navn.slice(1)
  }
  const navn = d.toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' })
  return navn.charAt(0).toUpperCase() + navn.slice(1)
}

export default function AdminInnboksPage() {
  const { laster, feil, elementer, detaljer, settPlan, gravering, ordreskisse } = useInnboks()
  const [params, settParams] = useSearchParams()
  const [apen, settApen] = useState<string | null>(null)
  const [planfeil, settPlanfeil] = useState('')

  const type = (params.get('type') as InnboksType | null) ?? null
  const fokus = (params.get('vis') as Fokus | null) ?? 'aapne'
  const sok = params.get('q') ?? ''

  const sett = (endring: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(endring)) {
      if (v === null || v === '') p.delete(k)
      else p.set(k, v)
    }
    settParams(p, { replace: true })
  }

  const ord = sok.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const iSok = (el: Element) => ord.every((o) => el.sok.includes(o) || el.tittel.toLowerCase().includes(o))

  // Fokus og søk teller med i typetallene, og typen i fokustallene – da sier
  // hvert tall hva man faktisk får ved å trykke.
  const synlige = elementer.filter((el) => (!type || el.type === type) && treffer(el, fokus) && iSok(el))
  const antallType = (ty: InnboksType | null) =>
    elementer.filter((el) => (!ty || el.type === ty) && treffer(el, fokus) && iSok(el)).length
  const antallFokus = (f: Fokus) => elementer.filter((el) => (!type || el.type === type) && treffer(el, f) && iSok(el)).length

  const grupper: Array<{ navn: string; rader: Element[] }> = []
  for (const el of synlige) {
    const navn = gruppe(el.tid)
    const siste = grupper[grupper.length - 1]
    if (siste?.navn === navn) siste.rader.push(el)
    else grupper.push({ navn, rader: [el] })
  }

  const iDag = elementer.filter((el) => el.tid && iso(new Date(el.tid)) === iso(new Date())).length
  const aapne = elementer.filter((el) => el.aaBehandle).length
  const planlagtIdag = elementer.filter((el) => el.plan?.dato === iso(new Date()) && !el.oppfolging?.gjort).length

  const lagrePlan = async (el: Element, dato: string | null) => {
    settPlanfeil('')
    try {
      await settPlan(el, dato)
    } catch {
      settPlanfeil('Planen ble ikke lagret. Prøv igjen.')
    }
  }

  return (
    <>
      <AdminPageHead
        title="Innboks"
        subtitle={
          laster
            ? 'Henter alt som har kommet inn …'
            : `${aapne} å behandle · ${iDag} kommet inn i dag${planlagtIdag ? ` · ${planlagtIdag} planlagt i dag` : ''}`
        }
        actions={
          <Kalenderlenke to="/admin/kalender">
            <Icon name="faCalendarDays" /> Kalender
          </Kalenderlenke>
        }
      />

      <Verktoy>
        <Sok>
          <Icon name="faSearch" />
          <input
            type="search"
            value={sok}
            onChange={(e) => sett({ q: e.target.value })}
            placeholder="Søk i navn, e-post, produkt, tekst …"
            aria-label="Søk i innboksen"
          />
        </Sok>
        <Fokusvelger role="tablist" aria-label="Fokus">
          {FOKUS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              title={f.hint}
              aria-selected={fokus === f.id}
              data-pa={fokus === f.id ? '' : undefined}
              onClick={() => sett({ vis: f.id === 'aapne' ? null : f.id })}
            >
              {f.navn}
              {!laster && <em>{antallFokus(f.id)}</em>}
            </button>
          ))}
        </Fokusvelger>
      </Verktoy>

      <Typer aria-label="Type">
        <Typebrikke type="button" data-pa={!type ? '' : undefined} onClick={() => sett({ type: null })}>
          <Icon name="faLayerGroup" /> Alle
          {!laster && <em>{antallType(null)}</em>}
        </Typebrikke>
        {TYPE_REKKEFOLGE.map((ty) => {
          const n = laster ? 0 : antallType(ty)
          return (
            <Typebrikke
              key={ty}
              type="button"
              data-pa={type === ty ? '' : undefined}
              data-tom={!laster && n === 0 && type !== ty ? '' : undefined}
              onClick={() => sett({ type: type === ty ? null : ty })}
            >
              <Icon name={TYPER[ty].ikon} /> {TYPER[ty].flertall}
              {!laster && <em>{n}</em>}
            </Typebrikke>
          )
        })}
      </Typer>

      {feil.length > 0 && (
        <Varsel role="alert">
          <Icon name="faTriangleExclamation" /> Noe kunne ikke hentes ({feil.join(', ')}). Resten vises.
        </Varsel>
      )}
      {planfeil && (
        <Varsel role="alert">
          <Icon name="faTriangleExclamation" /> {planfeil}
        </Varsel>
      )}

      {laster ? (
        <LasterListe antall={6} />
      ) : synlige.length === 0 ? (
        <Empty>
          <h2>{fokus === 'aapne' && !sok ? 'Alt er behandlet' : 'Ingenting her'}</h2>
          <p>
            {fokus === 'aapne' && !sok
              ? 'Ingen bestillinger, forespørsler eller meldinger venter på deg.'
              : 'Ingen treff med dette utvalget. Prøv «Alt» eller et annet søk.'}
          </p>
        </Empty>
      ) : (
        <Liste>
          {grupper.map((g) => (
            <section key={g.navn}>
              <Gruppetittel>
                <span>{g.navn}</span>
                <em>{g.rader.length}</em>
              </Gruppetittel>
              {g.rader.map((el) => {
                const erApen = apen === el.nokkel
                const planlagtForsinket = el.plan?.dato && el.plan.dato < iso(new Date()) && !el.oppfolging?.gjort
                return (
                  <Rad key={el.nokkel} data-apen={erApen ? '' : undefined}>
                    <Hode
                      type="button"
                      aria-expanded={erApen}
                      onClick={() => settApen(erApen ? null : el.nokkel)}
                    >
                      <Ulest data-pa={el.ny ? '' : undefined} aria-label={el.ny ? 'Ny' : undefined} />
                      <Miniatyr
                        el={el}
                        gravering={el.type === 'gravering' ? gravering(el.id) : undefined}
                        skisse={el.type === 'bestilling' ? ordreskisse(el.id) : undefined}
                      />
                      <Hovedtekst>
                        <strong>{el.tittel}</strong>
                        <small>{el.undertittel}</small>
                        <Mobilmeta>
                          <Typemerke>
                            <Icon name={TYPER[el.type].ikon} /> {TYPER[el.type].navn}
                          </Typemerke>
                          {el.belop != null && <b>{kr(el.belop)}</b>}
                        </Mobilmeta>
                      </Hovedtekst>
                      <Kol className="type">
                        <Typemerke>
                          <Icon name={TYPER[el.type].ikon} /> {TYPER[el.type].navn}
                        </Typemerke>
                      </Kol>
                      <Kol className="plan">
                        {el.plan?.dato ? (
                          <Planbrikke data-forsinket={planlagtForsinket ? '' : undefined} data-gjort={el.oppfolging?.gjort ? '' : undefined}>
                            <Icon name={el.oppfolging?.gjort ? 'faCheck' : 'faClock'} /> {planTekst(el.plan.dato)}
                          </Planbrikke>
                        ) : (
                          <Fremdrift el={el} />
                        )}
                      </Kol>
                      <Kol className="status">
                        <Statuspille $tone={el.tone}>{el.status}</Statuspille>
                      </Kol>
                      <Kol className="belop">{el.belop != null ? kr(el.belop) : ''}</Kol>
                      <Kol className="tid">{tidTekst(el.tid)}</Kol>
                    </Hode>

                    {erApen && (
                      <Detaljer>
                        {el.plan && (
                          <PlanVelger dato={el.plan.dato} onEndre={(d) => lagrePlan(el, d)} />
                        )}
                        {detaljer(el)}
                      </Detaljer>
                    )}
                  </Rad>
                )
              })}
            </section>
          ))}
        </Liste>
      )}
    </>
  )
}

// --- Stil ----------------------------------------------------------------------------

const Kalenderlenke = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1rem;
  border-radius: ${t.radiusRund};
  background: ${t.blekk};
  color: #fff;
  font-size: 0.86rem;
  font-weight: 600;
  text-decoration: none;
  box-shadow: 0 6px 18px -10px rgba(17, 24, 39, 0.6);

  &:hover {
    background: #1f2937;
  }
`

const Verktoy = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.85rem;
`

const Sok = styled.label`
  flex: 1 1 260px;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0 0.9rem;
  height: 42px;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusRund};
  background: ${t.flate};
  color: ${t.svak};
  box-shadow: ${t.skygge};

  &:focus-within {
    border-color: ${t.blekk};
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-size: 0.9rem;
    color: ${t.blekk};
  }
`

/** Segmentert kontroll – fokus er ett valg av gangen, ikke en rekke knapper. */
const Fokusvelger = styled.div`
  display: inline-flex;
  padding: 4px;
  gap: 2px;
  border-radius: ${t.radiusRund};
  background: #e9ebef;
  overflow-x: auto;
  scrollbar-width: none;
  max-width: 100%;

  &::-webkit-scrollbar {
    display: none;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.85rem;
    border: 0;
    border-radius: ${t.radiusRund};
    background: transparent;
    color: ${t.dempet};
    font-family: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.15s, color 0.15s, box-shadow 0.15s;
  }
  button:hover {
    color: ${t.blekk};
  }
  button[data-pa] {
    background: ${t.flate};
    color: ${t.blekk};
    box-shadow: 0 1px 3px rgba(17, 24, 39, 0.12), 0 0 0 1px rgba(17, 24, 39, 0.04);
  }
  em {
    font-style: normal;
    font-variant-numeric: tabular-nums;
    color: ${t.svak};
  }
  button[data-pa] em {
    color: ${t.aksent};
  }

  @media (max-width: ${bp.smal}) {
    width: 100%;
  }
`

const Typer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-bottom: 1.2rem;

  @media (max-width: ${bp.smal}) {
    flex-wrap: nowrap;
    overflow-x: auto;
    margin: 0 -1rem 1rem;
    padding: 0 1rem 0.2rem;
    scrollbar-width: none;
    &::-webkit-scrollbar {
      display: none;
    }
  }
`

const Typebrikke = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;
  padding: 0.42rem 0.8rem;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusRund};
  background: ${t.flate};
  color: ${t.dempet};
  font-family: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background 0.15s;

  svg {
    font-size: 0.75rem;
  }
  em {
    min-width: 1.3rem;
    padding: 0.05rem 0.35rem;
    border-radius: ${t.radiusRund};
    background: ${t.senket};
    font-style: normal;
    font-size: 0.72rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  &:hover {
    color: ${t.blekk};
    border-color: ${t.svak};
  }
  &[data-tom] {
    opacity: 0.55;
  }
  &[data-pa] {
    border-color: ${t.aksent};
    background: ${t.aksentSvak};
    color: ${t.aksent};
  }
  &[data-pa] em {
    background: ${t.aksent};
    color: #fff;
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

const Liste = styled.div`
  background: ${t.flate};
  border: 1px solid ${t.kant};
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(17, 24, 39, 0.04), 0 12px 32px -24px rgba(17, 24, 39, 0.25);
  /* clip, ikke hidden: hidden gjør lista til rullebeholder, og da slutter
     dagsoverskriftene å klebe seg til toppen av vinduet. */
  overflow: clip;
`

const Gruppetittel = styled.h2`
  position: sticky;
  top: 60px;
  z-index: 2;
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin: 0;
  padding: 0.6rem 1.1rem 0.45rem;
  background: rgba(249, 250, 251, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid ${t.kantSvak};
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: ${t.dempet};

  em {
    font-style: normal;
    color: ${t.svak};
  }

  @media (max-width: ${bp.mobil}) {
    top: 112px;
  }
`

const inn = keyframes`from { opacity: 0; transform: translateY(-4px) } to { opacity: 1; transform: none }`

const Rad = styled.div`
  border-bottom: 1px solid ${t.kantSvak};
  transition: background 0.15s;

  section > &:last-child {
    border-bottom: none;
  }
  &[data-apen] {
    background: ${t.senket};
    box-shadow: inset 3px 0 0 ${t.aksent};
  }
`

const Hode = styled.button`
  display: grid;
  grid-template-columns: 8px 44px minmax(0, 1fr) 108px 112px 118px 84px 60px;
  align-items: center;
  gap: 0.85rem;
  width: 100%;
  padding: 0.7rem 1.1rem 0.7rem 0.75rem;
  border: 0;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${t.senket};
  }

  @media (max-width: 1180px) {
    grid-template-columns: 8px 44px minmax(0, 1fr) 112px 118px 84px;
    .type,
    .tid {
      display: none;
    }
  }

  @media (max-width: ${bp.smal}) {
    grid-template-columns: 8px 44px minmax(0, 1fr) auto;
    gap: 0.7rem;
    padding: 0.75rem 0.85rem 0.75rem 0.55rem;
    .plan,
    .belop {
      display: none;
    }
  }
`

const Ulest = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;

  &[data-pa] {
    background: ${t.aksent};
    box-shadow: 0 0 0 3px ${t.aksentSvak};
  }
`

const Hovedtekst = styled.span`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;

  strong {
    font-size: 0.92rem;
    font-weight: 650;
    color: ${t.blekk};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    font-size: 0.79rem;
    color: ${t.dempet};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const Mobilmeta = styled.span`
  display: none;

  @media (max-width: ${bp.smal}) {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    margin-top: 0.15rem;

    b {
      font-size: 0.78rem;
      color: ${t.blekk};
      font-variant-numeric: tabular-nums;
    }
  }
`

const Kol = styled.span`
  min-width: 0;
  font-size: 0.84rem;

  &.belop {
    text-align: right;
    font-weight: 650;
    color: ${t.blekk};
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  &.tid {
    text-align: right;
    font-size: 0.78rem;
    color: ${t.svak};
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  &.type {
    @media (max-width: ${bp.smal}) {
      display: none;
    }
  }
`

const Planbrikke = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.55rem;
  border-radius: ${t.radiusRund};
  background: #eef2ff;
  color: #3b4a8a;
  font-size: 0.74rem;
  font-weight: 650;
  white-space: nowrap;

  svg {
    font-size: 0.66rem;
  }
  &[data-forsinket] {
    background: ${t.fareSvak};
    color: ${t.fare};
  }
  &[data-gjort] {
    background: ${t.nySvak};
    color: ${t.ny};
  }
`

const Detaljer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 0.2rem 1.25rem 1.25rem 4.85rem;
  animation: ${inn} 0.18s ease-out;

  @media (max-width: ${bp.mobil}) {
    padding: 0.2rem 0.9rem 1rem;
  }
`
