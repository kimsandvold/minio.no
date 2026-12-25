import styled from 'styled-components'
import { Link, useLocation } from 'react-router-dom'
import { Eyebrow, Ingress, Knapp, Reveal, Seksjon, Tittel, Wrap } from '../editorial'
import { gjeldendeArsskifte } from '../../data/arsskifte'
import { erPrerender } from '../../utils/naa'

/**
 * Romjul- og nyttårsfeltet. `kompakt` er stripa på /produkter, uten kort.
 * Tas ikke med i den prerendrede HTML-en: der ville teksten blitt stående
 * etter at perioden er over.
 */
export default function ArsskifteFelt({ kompakt = false }: { kompakt?: boolean }) {
  const { pathname } = useLocation()
  const a = gjeldendeArsskifte()
  if (!a || erPrerender()) return null
  const knapper = a.knapper.filter((k) => k.til.split('#')[0] !== pathname)

  if (kompakt) {
    return (
      <Stripe aria-label={a.eyebrow}>
        <Wrap>
          <Rad>
            <div>
              <b>{a.tittel}</b>
              <span>{a.ingress}</span>
            </div>
            <Knapp to={knapper[0].til} $variant="mork">{knapper[0].tekst}</Knapp>
          </Rad>
        </Wrap>
      </Stripe>
    )
  }

  return (
    <Seksjon id="arsskifte">
      <Wrap>
        <Reveal>
          <Delt>
            <div>
              <Eyebrow>{a.eyebrow}</Eyebrow>
              <Tittel>{a.tittel}</Tittel>
              <Ingress>{a.ingress}</Ingress>
              <Knapper>
                {knapper.map((k, i) => (
                  <Knapp key={k.til} to={k.til} $variant={i === 0 ? 'mork' : 'hvit'}>{k.tekst}</Knapp>
                ))}
              </Knapper>
            </div>
            <Liste>
              {a.kort.map((k) => (
                <li key={k.navn}>
                  <Kort to={k.til}>
                    <img src={k.bilde} alt="" loading="lazy" />
                    <span>
                      <strong>{k.navn}</strong>
                      <small>{k.tekst}</small>
                    </span>
                  </Kort>
                </li>
              ))}
            </Liste>
          </Delt>
        </Reveal>
      </Wrap>
    </Seksjon>
  )
}

const Delt = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(2rem, 5vw, 5rem);
  align-items: center;
  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); }
`

const Knapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1.75rem;
`

const Liste = styled.ul`
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
`

const Kort = styled(Link)`
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 0.6rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.ink};
  text-decoration: none;
  box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.border};
  transition: box-shadow ${({ theme }) => theme.transitions.soft};
  &:hover { box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.borderStrong}, 0 14px 30px rgba(28, 26, 24, 0.09); }
  img { width: 132px; aspect-ratio: 4 / 3; object-fit: contain; background: #f9f5f2; border-radius: 14px; flex-shrink: 0; }
  span { display: flex; flex-direction: column; gap: 0.2rem; }
  strong { font-size: 1.1rem; font-weight: 600; letter-spacing: -0.015em; }
  small { font-size: 0.92rem; color: ${({ theme }) => theme.colors.inkMuted}; }
  @media (max-width: 420px) { gap: 0.9rem; img { width: 104px; } }
`

const Stripe = styled.section`
  padding: 1.5rem 0;
  background: ${({ theme }) => theme.colors.sunken};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`

const Rad = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 2.5rem;
  div { display: flex; flex-direction: column; gap: 0.25rem; max-width: 46rem; }
  b { font-size: 1.15rem; font-weight: 600; letter-spacing: -0.015em; }
  span { font-size: 0.95rem; line-height: 1.5; color: ${({ theme }) => theme.colors.inkMuted}; }
  @media (max-width: 760px) { flex-direction: column; align-items: flex-start; }
`
