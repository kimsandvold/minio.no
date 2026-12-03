import { useEffect, useState } from 'react'
import styled from 'styled-components'
import Icon from './Icon'
import type { Omtale } from '../../types/vurdering'

/**
 * «Hva kundene sier» – publiserte vurderinger for én produktkategori.
 *
 * Viser ingenting før det finnes minst én publisert omtale, så siden ser lik
 * ut som før helt til de første svarene er godkjent i admin.
 *
 * Med `produktId` (samme `@id` som produktets Product-markup) legges
 * AggregateRating og Review til i strukturdataene, slik at Google kan vise
 * stjerner i søkeresultatet. Omtalene er samlet inn av Minio selv fra kunder
 * som faktisk har kjøpt produktet, og vises synlig på siden – det Googles
 * retningslinjer krever.
 */

interface Props {
  /** Produktkategori = slug, f.eks. 'hundehus' eller 'gravering'. */
  kategori: string
  /** Produktets @id i JSON-LD. Uten den blir omtalene bare vist, ikke markert opp. */
  produktId?: string
  produktNavn?: string
  tittel?: string
  /**
   * Tilbakemeldinger samlet inn før vurderingsflyten fantes (per e-post).
   * Vises sammen med de nye, men tas ikke med i strukturdataene – de kan ikke
   * knyttes til en bestilling.
   */
  faste?: Array<{ stars: number; text: string; author: string; location?: string }>
}

const VIS_FORST = 6

function dato(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' })
}

export default function KundeOmtaler({ kategori, produktId, produktNavn, tittel = 'Hva kundene sier', faste = [] }: Props) {
  const [omtaler, setOmtaler] = useState<Omtale[]>([])
  const [alle, setAlle] = useState(false)

  useEffect(() => {
    let aktiv = true
    import('../../services/vurderingService')
      .then((m) => m.hentOmtaler(kategori))
      .then((r) => aktiv && setOmtaler(r))
      .catch(() => { /* ingen omtaler vises – siden fungerer som før */ })
    return () => { aktiv = false }
  }, [kategori])

  const snitt = omtaler.length ? omtaler.reduce((s, o) => s + o.produktScore, 0) / omtaler.length : 0

  // Strukturdata, slått sammen med produktets egen Product-node via @id.
  useEffect(() => {
    if (!produktId || omtaler.length === 0) return
    const el = document.createElement('script')
    el.type = 'application/ld+json'
    el.dataset.omtaler = kategori
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': produktId,
      ...(produktNavn ? { name: produktNavn } : {}),
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: Number(snitt.toFixed(1)),
        reviewCount: omtaler.length,
        bestRating: 5,
        worstRating: 1,
      },
      review: omtaler.slice(0, 10).map((o) => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: o.navn },
        datePublished: o.dato,
        reviewBody: o.tekst || undefined,
        reviewRating: { '@type': 'Rating', ratingValue: o.produktScore, bestRating: 5, worstRating: 1 },
      })),
    })
    document.head.appendChild(el)
    return () => { el.remove() }
  }, [produktId, produktNavn, kategori, omtaler, snitt])

  const kort = [
    ...omtaler.map((o) => ({ id: o.id, stjerner: o.produktScore, tekst: o.tekst, navn: o.navn, under: [o.produkt, dato(o.dato)].filter(Boolean).join(' · ') })),
    ...faste.map((f, i) => ({ id: `fast-${i}`, stjerner: f.stars, tekst: f.text, navn: f.author, under: f.location ?? '' })),
  ]
  if (kort.length === 0) return null
  const visSnitt = kort.reduce((s, k) => s + k.stjerner, 0) / kort.length
  const synlige = alle ? kort : kort.slice(0, VIS_FORST)

  return (
    <Seksjon aria-labelledby={`omtaler-${kategori}`}>
      <Hode>
        <div>
          <h2 id={`omtaler-${kategori}`}>{tittel}</h2>
          <p>Vurderinger fra kunder som har kjøpt og fått levert.</p>
        </div>
        <Snitt aria-label={`Snitt ${visSnitt.toLocaleString('nb-NO', { maximumFractionDigits: 1 })} av 5 fra ${kort.length} vurderinger`}>
          <b>{visSnitt.toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
          <span>
            <Stjerner n={Math.round(visSnitt)} />
            <small>{kort.length} {kort.length === 1 ? 'vurdering' : 'vurderinger'}</small>
          </span>
        </Snitt>
      </Hode>

      <Rutenett>
        {synlige.map((k) => (
          <Kort key={k.id}>
            <Stjerner n={k.stjerner} />
            {k.tekst && <blockquote>{k.tekst}</blockquote>}
            <figcaption>
              <b>{k.navn}</b>
              {k.under && <span>{k.under}</span>}
            </figcaption>
          </Kort>
        ))}
      </Rutenett>

      {kort.length > VIS_FORST && !alle && (
        <Flere type="button" onClick={() => setAlle(true)}>
          Vis alle {kort.length} vurderinger <Icon name="faChevronDown" />
        </Flere>
      )}
    </Seksjon>
  )
}

function Stjerner({ n }: { n: number }) {
  return (
    <StjerneRad aria-label={`${n} av 5 stjerner`} role="img">
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="faStar" className={i <= n ? 'pa' : ''} />)}
    </StjerneRad>
  )
}

const Seksjon = styled.section`
  max-width: 1200px;
  margin: 0 auto;
  padding: 3rem 0 1rem;
`

const Hode = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 1.4rem;

  h2 {
    margin: 0 0 0.3rem;
    font-size: clamp(1.5rem, 3.5vw, 1.9rem);
    letter-spacing: -0.01em;
    color: ${({ theme }) => theme.colors.ink};
  }
  p { margin: 0; color: ${({ theme }) => theme.colors.inkMuted}; }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.9rem;
  }
`

const Snitt = styled.div`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.7rem 1rem;
  border-radius: 14px;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};

  b { font-size: 2rem; line-height: 1; font-weight: 800; color: ${({ theme }) => theme.colors.ink}; font-variant-numeric: tabular-nums; }
  > span { display: grid; gap: 0.15rem; }
  small { font-size: 0.8rem; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const StjerneRad = styled.span`
  display: inline-flex;
  gap: 2px;
  font-size: 0.95rem;
  color: #e4ddd2;
  .pa { color: #e0952b; }
`

const Rutenett = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
`

const Kort = styled.figure`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 1.25rem 1.3rem;
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  box-shadow: 0 1px 2px rgba(60, 42, 28, 0.04);

  blockquote {
    margin: 0;
    font-size: 0.98rem;
    line-height: 1.6;
    color: ${({ theme }) => theme.colors.ink};
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  figcaption { display: grid; gap: 0.1rem; margin-top: auto; }
  figcaption b { font-size: 0.9rem; color: ${({ theme }) => theme.colors.ink}; }
  figcaption span { font-size: 0.8rem; color: ${({ theme }) => theme.colors.inkMuted}; }
`

const Flere = styled.button`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: fit-content;
  margin: 1.2rem auto 0;
  padding: 0.7rem 1.2rem;
  border-radius: 12px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  &:hover { border-color: ${({ theme }) => theme.colors.accent}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`
