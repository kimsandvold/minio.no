import { useEffect, useState } from 'react'
import styled from 'styled-components'
import {
  gavekortLenke,
  gavekortStatusNavn,
  getAlleGavekort,
  settGavekortStatus,
  visKode,
  type Gavekort,
  type GavekortStatus,
} from '../../../services/gavekortService'
import { AdminPageHead, Card, Empty, LasterListe, Tab, Tabs } from './adminUi'

/**
 * Gavekort på kiste og minneskilt.
 *
 * Et nytt gavekort står som «Venter på betaling». Når giverens faktura er
 * betalt, trykker du «Aktiver» – først da kan mottakeren løse det inn.
 * Innløsningen markerer kortet selv; bestillingen havner under Graveringer
 * med «BETALT MED GAVEKORT» i spesifikasjonen.
 */

type Filter = 'alle' | GavekortStatus
const FILTRE: Filter[] = ['venter', 'aktiv', 'innlost', 'alle']
const filterNavn = (f: Filter) => (f === 'alle' ? 'Alle' : gavekortStatusNavn[f])

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

export default function AdminGavekortPage() {
  const [liste, settListe] = useState<Gavekort[]>([])
  const [laster, settLaster] = useState(true)
  const [filter, settFilter] = useState<Filter>('venter')

  useEffect(() => {
    getAlleGavekort()
      .then(settListe)
      .finally(() => settLaster(false))
  }, [])

  const endre = async (kode: string, status: GavekortStatus) => {
    settListe((l) => l.map((k) => (k.kode === kode ? { ...k, status } : k)))
    try {
      await settGavekortStatus(kode, status)
    } catch {
      /* optimistisk – lista hentes på nytt ved neste besøk */
    }
  }

  const synlige = liste.filter((k) => filter === 'alle' || k.status === filter)
  const antall = (f: Filter) => liste.filter((k) => f === 'alle' || k.status === f).length

  return (
    <>
      <AdminPageHead
        title="Gavekort"
        subtitle="Kiste og minneskilt. Aktiver et gavekort når giverens faktura er betalt."
      />

      {laster ? (
        <LasterListe antall={3} />
      ) : (
        <>
          <Tabs>
            {FILTRE.map((f) => (
              <Tab key={f} $active={filter === f} onClick={() => settFilter(f)}>
                {filterNavn(f)} <em>({antall(f)})</em>
              </Tab>
            ))}
          </Tabs>

          {synlige.length === 0 ? (
            <Empty>
              <h2>Ingen gavekort</h2>
              <p>{filter === 'venter' ? 'Ingen venter på betaling.' : 'Ingen gavekort med denne statusen.'}</p>
            </Empty>
          ) : (
            <Liste>
              {synlige.map((k) => (
                <Card key={k.kode}>
                  <Rad>
                    <div>
                      <Kode>{visKode(k.kode)}</Kode>
                      <strong>{k.beskrivelse}</strong>
                      <small>
                        Fra {k.fra} · {kr(k.verdi)} med frakt
                        {k.hilsen ? ` · «${k.hilsen}»` : ''}
                      </small>
                    </div>
                    <Status $status={k.status}>{gavekortStatusNavn[k.status]}</Status>
                  </Rad>
                  <Handlinger>
                    {k.status === 'venter' && (
                      <button type="button" onClick={() => endre(k.kode, 'aktiv')}>
                        Aktiver – fakturaen er betalt
                      </button>
                    )}
                    {k.status === 'aktiv' && (
                      <button type="button" className="sekundaer" onClick={() => endre(k.kode, 'venter')}>
                        Sett tilbake til venter
                      </button>
                    )}
                    {k.status === 'innlost' && (
                      <button type="button" className="sekundaer" onClick={() => endre(k.kode, 'aktiv')}>
                        Gjør aktiv igjen
                      </button>
                    )}
                    <a href={gavekortLenke(k.kode)} target="_blank" rel="noreferrer">
                      Åpne mottakerens lenke
                    </a>
                  </Handlinger>
                </Card>
              ))}
            </Liste>
          )}
        </>
      )}
    </>
  )
}

const Liste = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`

const Rad = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;

  strong {
    display: block;
    margin-top: 0.2rem;
  }

  small {
    display: block;
    margin-top: 0.2rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Kode = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 1.1rem;
  letter-spacing: 0.1em;
`

const Status = styled.span<{ $status: GavekortStatus }>`
  flex: none;
  padding: 0.25rem 0.7rem;
  border-radius: 999px;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 600;
  background: ${({ theme, $status }) =>
    $status === 'aktiv' ? theme.colors.successSoft : $status === 'venter' ? theme.colors.warningSoft : theme.colors.sunken};
  color: ${({ theme, $status }) =>
    $status === 'aktiv' ? theme.colors.success : $status === 'venter' ? theme.colors.warning : theme.colors.inkMuted};
`

const Handlinger = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1rem;

  button {
    padding: 0.55rem 1rem;
    border: 0;
    border-radius: 999px;
    background: ${({ theme }) => theme.colors.ink};
    color: ${({ theme }) => theme.colors.inkInverted};
    font: inherit;
    font-weight: 600;
    cursor: pointer;

    &.sekundaer {
      background: ${({ theme }) => theme.colors.sunken};
      color: ${({ theme }) => theme.colors.ink};
    }
  }

  a {
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.accent};
  }
`
