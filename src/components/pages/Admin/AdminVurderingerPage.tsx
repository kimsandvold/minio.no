import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { getAlleVurderinger, settPublisert } from '../../../services/vurderingService'
import { kategoriNavn, type Vurdering } from '../../../types/vurdering'
import { formatOppfolgingDato } from '../../../types/oppfolging'
import { AdminPageHead, Empty, LasterListe, Stat, StatGrid, Tab, Tabs } from './adminUi'
import { Liste, Rad } from './AdminListe'
import { Sitat } from './AdminKort'
import { t } from './adminTokens'

/**
 * Vurderinger fra kunder. Sendes fra «Send vurderingsepost» på en bestilling,
 * gravering eller forespørsel. Her ser du svarene og velger hva som vises på
 * nettsiden – men bare det kunden selv har sagt ja til å vise.
 */

type Filter = 'alle' | 'venter' | 'besvart' | 'publisert'
const FILTRE: Array<[Filter, string]> = [['alle', 'Alle'], ['besvart', 'Besvart'], ['venter', 'Venter på svar'], ['publisert', 'Publisert']]

const KILDE_LENKE: Record<Vurdering['kilde'], string> = {
  orders: '/admin/innboks?type=bestilling&vis=alle',
  graveringBestillinger: '/admin/innboks?type=gravering&vis=alle',
  designForesporsler: '/admin/innboks?type=foresporsel&vis=alle',
}

function Stjerner({ n }: { n?: number }) {
  if (!n) return <span style={{ color: t.svak }}>–</span>
  return (
    <StjerneRad aria-label={`${n} av 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="faStar" className={i <= n ? 'pa' : ''} />)}
    </StjerneRad>
  )
}

const snitt = (tall: number[]) => (tall.length ? (tall.reduce((a, b) => a + b, 0) / tall.length).toLocaleString('nb-NO', { maximumFractionDigits: 1 }) : '–')

export default function AdminVurderingerPage() {
  const [liste, setListe] = useState<Vurdering[]>([])
  const [loading, setLoading] = useState(true)
  const [feil, setFeil] = useState('')
  const [filter, setFilter] = useState<Filter>('alle')
  const [lagrer, setLagrer] = useState<string | null>(null)

  useEffect(() => {
    getAlleVurderinger()
      .then(setListe)
      .catch(() => setFeil('Kunne ikke hente vurderingene.'))
      .finally(() => setLoading(false))
  }, [])

  const besvarte = useMemo(() => liste.filter((v) => v.besvart), [liste])
  const treff = (v: Vurdering, f: Filter) =>
    f === 'alle' ? true : f === 'venter' ? !v.besvart : f === 'besvart' ? v.besvart : v.publisert
  const synlige = liste.filter((v) => treff(v, filter))

  const publiser = async (v: Vurdering, pa: boolean) => {
    setLagrer(v.id)
    setFeil('')
    try {
      await settPublisert(v, pa)
      setListe((prev) => prev.map((x) => (x.id === v.id ? { ...x, publisert: pa } : x)))
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lagre.')
    }
    setLagrer(null)
  }

  return (
    <>
      <AdminPageHead
        title="Vurderinger"
        subtitle="Svar fra kunder etter levering. Publiser de du vil vise på nettsiden – kun når kunden har sagt ja."
      />

      {loading ? (
        <LasterListe antall={4} />
      ) : (
        <>
          <StatGrid>
            <Stat label="Sendt" value={liste.length} />
            <Stat label="Besvart" value={besvarte.length} under={liste.length ? `${Math.round((besvarte.length / liste.length) * 100)} % svarprosent` : undefined} />
            <Stat label="Produktet" value={<>{snitt(besvarte.map((v) => v.produktScore ?? 0))} <Gull>★</Gull></>} />
            <Stat label="Kommunikasjon" value={<>{snitt(besvarte.map((v) => v.kommunikasjonScore ?? 0))} <Gull>★</Gull></>} />
          </StatGrid>

          <Tabs>
            {FILTRE.map(([k, navn]) => (
              <Tab key={k} $active={filter === k} onClick={() => setFilter(k)}>
                {navn} <em>({liste.filter((v) => treff(v, k)).length})</em>
              </Tab>
            ))}
          </Tabs>

          {feil && <FeilLinje role="alert"><Icon name="faExclamationTriangle" /> {feil}</FeilLinje>}

          {synlige.length === 0 ? (
            <Empty>
              <h2>{liste.length === 0 ? 'Ingen vurderinger ennå' : 'Ingen her'}</h2>
              <p>{liste.length === 0 ? 'Åpne en bestilling og trykk «Send vurderingsepost» når kunden har fått varen.' : 'Ingen vurderinger med dette filteret.'}</p>
            </Empty>
          ) : (
            <Liste>
              {synlige.map((v) => (
                <Rad
                  key={v.id}
                  tittel={v.produkt}
                  undertittel={`${v.navn || 'Ukjent'} · ${kategoriNavn[v.kategori] ?? v.kategori}`}
                  status={
                    !v.besvart ? <Merke $tone="venter">Venter{(v.antallSendt ?? 1) > 1 ? ` · ${v.antallSendt}× sendt` : ''}</Merke>
                      : v.publisert ? <Merke $tone="publisert"><Icon name="faEye" /> Publisert</Merke>
                      : <Merke $tone="besvart">Besvart</Merke>
                  }
                  kolonner={[
                    { merkelapp: 'Produktet', verdi: <Stjerner n={v.produktScore} /> },
                    { merkelapp: 'Kommunikasjon', verdi: <Stjerner n={v.kommunikasjonScore} /> },
                  ]}
                  dato={v.besvartDato ? formatOppfolgingDato(v.besvartDato) : v.sendt?.toDate?.().toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })}
                >
                  {v.besvart ? (
                    <>
                      {v.tekst ? <Sitat>{v.tekst}</Sitat> : <Dempet>Ingen kommentar.</Dempet>}

                      <Publisering $kan={Boolean(v.samtykke)}>
                        <div>
                          <b>Vis på nettsiden</b>
                          <span>
                            {v.samtykke
                              ? <>Kunden har sagt ja. Vises som <strong>{v.visningsnavn || 'Kunde'}</strong> på {kategoriNavn[v.kategori] ?? 'produktsiden'}.</>
                              : 'Kunden har ikke sagt ja til publisering, så denne kan ikke vises.'}
                          </span>
                        </div>
                        <Bryter
                          type="button"
                          role="switch"
                          aria-checked={v.publisert}
                          aria-label="Vis på nettsiden"
                          disabled={!v.samtykke || lagrer === v.id}
                          $pa={v.publisert}
                          onClick={() => publiser(v, !v.publisert)}
                        >
                          <i />
                        </Bryter>
                      </Publisering>
                    </>
                  ) : (
                    <Dempet>Sendt til {v.epost}. Du kan sende en påminnelse fra bestillingen.</Dempet>
                  )}

                  <Lenker>
                    <a href={`mailto:${v.epost}`}><Icon name="faEnvelope" /> {v.epost}</a>
                    <Link to={KILDE_LENKE[v.kilde]}><Icon name="faArrowRight" /> Gå til bestillingen</Link>
                  </Lenker>
                </Rad>
              ))}
            </Liste>
          )}
        </>
      )}
    </>
  )
}

const Gull = styled.span`color: #e0952b; font-size: 0.85em;`

const StjerneRad = styled.span`
  display: inline-flex;
  gap: 1px;
  font-size: 0.78rem;
  color: #e5e7eb;
  .pa { color: #e0952b; }
`

const Merke = styled.span<{ $tone: 'venter' | 'besvart' | 'publisert' }>`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.6rem;
  border-radius: ${t.radiusRund};
  font-size: 0.74rem;
  font-weight: 700;
  white-space: nowrap;
  color: ${({ $tone }) => ($tone === 'venter' ? t.venter : $tone === 'publisert' ? t.ny : t.aksent)};
  background: ${({ $tone }) => ($tone === 'venter' ? t.venterSvak : $tone === 'publisert' ? t.nySvak : t.aksentSvak)};
`

const Dempet = styled.p`
  margin: 0;
  font-size: 0.88rem;
  color: ${t.dempet};
  overflow-wrap: anywhere;
`

const Publisering = styled.div<{ $kan: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.85rem 1rem;
  border-radius: ${t.radiusLiten};
  border: 1px solid ${t.kant};
  background: ${t.senket};

  div { display: grid; gap: 0.15rem; }
  b { font-size: 0.9rem; color: ${t.blekk}; }
  span { font-size: 0.82rem; color: ${({ $kan }) => ($kan ? t.dempet : t.fare)}; }
`

const Bryter = styled.button<{ $pa: boolean }>`
  position: relative;
  flex: none;
  width: 46px;
  height: 28px;
  border: 0;
  border-radius: 999px;
  background: ${({ $pa }) => ($pa ? t.ny : '#d1d5db')};
  cursor: pointer;
  transition: background 0.18s ease;

  i {
    position: absolute;
    top: 3px;
    left: ${({ $pa }) => ($pa ? '21px' : '3px')};
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: left 0.18s ease;
  }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
  &:focus-visible { outline: 2px solid ${t.aksent}; outline-offset: 2px; }
`

const Lenker = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 1.2rem;
  font-size: 0.84rem;

  a { display: inline-flex; align-items: center; gap: 0.4rem; color: ${t.blekk}; text-decoration: none; overflow-wrap: anywhere; }
  a:hover { text-decoration: underline; }
  svg { font-size: 0.76rem; color: ${t.svak}; }
`

const FeilLinje = styled.p`
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin: 0 0 1rem;
  padding: 0.7rem 0.9rem;
  border-radius: ${t.radiusLiten};
  background: ${t.fareSvak};
  color: ${t.fare};
  font-size: 0.88rem;
  font-weight: 600;
`
