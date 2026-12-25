import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { entitlements, type DesignerProsjekt } from '../../../types/designerProsjekt'
import { HAGEPAKKE, hentPakker } from '../../../services/hagepakkeService'
import { produktNavn } from '../../../services/salgService'

/**
 * Kjøpshistorikk på Min profil: alle design kunden har kjøpt byggeplan
 * (eller annen leveranse) for, med dato, betalingsmåte, tilgangskode og
 * knapp for å laste ned igjen.
 *
 * Kjøpet ligger på selve designet (`kjopt`, `frosset`, `tilgangskode`),
 * som eieren kan lese (firestore.rules) – ingen server trengs. Nedlastingen
 * lager PDF-en fra den frosne kopien i designverktøyet (?lastned=1), så
 * kunden får alltid planen hun betalte for, selv om designet er endret siden.
 */

type Tilstand = 'laster' | 'klar' | 'feil'

const LEVERANSE: Record<string, string> = { plan: 'Byggeplan', soknad: 'Søknadshefte', cnc: 'Maskinfiler' }

const dato = (p: DesignerProsjekt) => {
  const t = p.frosset?.kjoptAt ?? p.updatedAt
  return t?.toDate?.().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) ?? '–'
}

/** «249 kr med kort» / «med Vipps» / «mot faktura» – det vi vet om betalingen. */
function betaling(p: DesignerProsjekt): string {
  const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
  if (p.kreditt?.status === 'paid') return p.kreditt.belop ? `${kr(p.kreditt.belop)} med gavekort` : 'Med gavekort'
  if (p.pakke?.status === 'paid') return `Inkludert i ${p.pakke.navn || 'Hagepakken'}`
  if (p.stripe?.status === 'paid' && p.stripe.kreditt) return `${kr(p.stripe.belop ?? 0)} med kort + ${kr(p.stripe.kreditt)} gavekort`
  if (p.stripe?.status === 'paid') return p.stripe.belop ? `${p.stripe.belop.toLocaleString('nb-NO')} kr med kort` : 'Med kort'
  if (p.vipps?.status === 'paid') return p.vipps.belop ? `${p.vipps.belop.toLocaleString('nb-NO')} kr med Vipps` : 'Med Vipps'
  return 'Mot faktura'
}

const kjoptTid = (p: DesignerProsjekt) => p.frosset?.kjoptAt?.toMillis?.() ?? p.updatedAt?.toMillis?.() ?? 0

export default function MineKjop({ uid }: { uid: string }) {
  const [kjop, setKjop] = useState<DesignerProsjekt[]>([])
  const [tilstand, setTilstand] = useState<Tilstand>('laster')
  const [ledige, setLedige] = useState<string[]>([])
  const ref = useRef<HTMLElement>(null)
  const { hash } = useLocation()

  // Lenken «Min profil → Mine kjøp» (/min-profil#kjop): bla hit når listen er klar.
  useEffect(() => {
    if (hash === '#kjop' && tilstand !== 'laster') ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash, tilstand])

  // Ledige plasser i Hagepakken – så kunden finner igjen det hun har betalt for.
  useEffect(() => {
    let avbrutt = false
    hentPakker()
      .then(({ pakker }) => { if (!avbrutt) setLedige(HAGEPAKKE.filter((h) => pakker.some((p) => p.plasser[h.plass] === null)).map((h) => h.navn.toLowerCase())) })
      .catch(() => {})
    return () => { avbrutt = true }
  }, [uid])

  useEffect(() => {
    let avbrutt = false
    import('../../../services/designerService')
      .then((m) => m.getBrukerProsjekter(uid))
      .then((alle) => {
        if (avbrutt) return
        const kjopte = alle.filter((p) => Object.values(entitlements(p)).some(Boolean))
        setKjop(kjopte.sort((a, b) => kjoptTid(b) - kjoptTid(a)))
        setTilstand('klar')
      })
      .catch(() => !avbrutt && setTilstand('feil'))
    return () => {
      avbrutt = true
    }
  }, [uid])

  return (
    <Seksjon ref={ref} id="kjop" aria-labelledby="kjop-tittel">
      <h2 id="kjop-tittel">Mine kjøp</h2>
      {ledige.length > 0 && (
        <Tom>Du har ubrukte planer i Hagepakken: {ledige.join(', ')}. <Link to="/hagepakke">Velg møbel</Link></Tom>
      )}
      {tilstand === 'laster' ? (
        <Tom><Icon name="faSpinner" spin /> Henter kjøpene dine …</Tom>
      ) : tilstand === 'feil' ? (
        <Tom>Kunne ikke hente kjøpene. Last siden på nytt, eller ta kontakt hvis det vedvarer.</Tom>
      ) : kjop.length === 0 ? (
        <Tom>
          Du har ikke kjøpt noe ennå. Byggeplaner kjøper du i{' '}
          <Link to="/designverktoy">designverktøyet</Link> eller blant de{' '}
          <Link to="/produkter#ferdige-design">ferdige designene</Link>.
        </Tom>
      ) : (
        <Liste>
          {kjop.map((p) => {
            const leveranser = Object.entries(entitlements(p)).filter(([, v]) => v).map(([k]) => LEVERANSE[k] ?? k)
            return (
              <li key={p.id}>
                <Topp>
                  <div>
                    <strong>{p.navn || 'Uten navn'}</strong>
                    <small>{produktNavn(p.templateId)} · {leveranser.join(', ')}</small>
                  </div>
                  <Knapp to={`/designverktoy/${p.templateId}?design=${p.id}&lastned=1`}>
                    <Icon name="faDownload" /> Last ned
                  </Knapp>
                </Topp>
                <Fakta>
                  <div><dt>Kjøpt</dt><dd>{dato(p)}</dd></div>
                  <div><dt>Betalt</dt><dd>{betaling(p)}</dd></div>
                  {p.tilgangskode && (
                    <div><dt>Tilgangskode</dt><dd><code>{p.tilgangskode}</code></dd></div>
                  )}
                </Fakta>
              </li>
            )
          })}
        </Liste>
      )}
    </Seksjon>
  )
}

const Seksjon = styled.section`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.surface};
  scroll-margin-top: 6rem;

  h2 {
    margin: 0;
    font-size: 1.15rem;
    color: ${({ theme }) => theme.colors.ink};
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 1.2rem;
  }
`

const Tom = styled.p`
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.inkMuted};

  a {
    color: ${({ theme }) => theme.colors.accent};
  }
`

const Liste = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;

  li {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    padding: 1rem 0;
    border-top: 1px solid ${({ theme }) => theme.colors.border};
  }
  li:first-child {
    padding-top: 0;
    border-top: none;
  }
  li:last-child {
    padding-bottom: 0;
  }
`

const Topp = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;

  div {
    min-width: 0;
  }
  strong {
    display: block;
    color: ${({ theme }) => theme.colors.ink};
    overflow-wrap: anywhere;
  }
  small {
    display: block;
    margin-top: 0.1rem;
    font-size: 0.88rem;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Knapp = styled(Link)`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 42px;
  padding: 0 1rem;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.accent};
  color: #fff;
  font-size: 0.92rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    background: ${({ theme }) => theme.colors.accentHover};
  }
`

const Fakta = styled.dl`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
  margin: 0;

  dt {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.inkSubtle};
  }
  dd {
    margin: 0.15rem 0 0;
    font-size: 0.92rem;
    color: ${({ theme }) => theme.colors.ink};
  }
  code {
    font-size: 0.95rem;
    letter-spacing: 0.12em;
  }

  @media (max-width: 480px) {
    grid-template-columns: 1fr 1fr;
  }
`
