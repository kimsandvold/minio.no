import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { GAVESIDER } from '../../../data/gaveSider'
import { gjeldendeAnledning } from '../../../data/graveringKalender'

/**
 * Lenkeraden til alle anledningssidene. Står på /gravering og nederst på hver
 * anledningsside, så sidene lenker til hverandre hele året – det er den
 * interne lenkingen som gjør at søkemotorene finner og verdsetter dem.
 * Anledningen som gjelder nå står først og er merket.
 */
export default function GaveAnledningLenker({ utenom }: { utenom?: string }) {
  const naa = gjeldendeAnledning().id
  const sider = GAVESIDER.filter((s) => s.slug !== utenom).sort(
    (a, b) => Number(b.anledning === naa) - Number(a.anledning === naa),
  )
  return (
    <Liste>
      {sider.map((s) => (
        <li key={s.slug}>
          <Lenke to={`/gravering/${s.slug}`} $aktuell={s.anledning === naa}>
            <span>
              {s.anledning === naa && <small>Aktuelt nå</small>}
              {s.navn}
            </span>
            <Icon name="faArrowRight" />
          </Lenke>
        </li>
      ))}
    </Liste>
  )
}

const Liste = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
`

const Lenke = styled(Link)<{ $aktuell: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  height: 100%;
  padding: 0.95rem 1.15rem;
  border-radius: 14px;
  background: ${({ theme, $aktuell }) => ($aktuell ? theme.colors.accentSoft : theme.colors.surface)};
  box-shadow: inset 0 0 0 1px ${({ theme, $aktuell }) => ($aktuell ? 'rgba(168, 81, 44, 0.3)' : theme.colors.border)};
  color: ${({ theme }) => theme.colors.ink};
  font-weight: 600;
  text-decoration: none;
  transition:
    box-shadow 0.2s ease,
    transform 0.2s ease;

  small {
    display: block;
    font-size: ${({ theme }) => theme.fontSizes.xs};
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.accent};
  }

  svg {
    flex: none;
    color: ${({ theme }) => theme.colors.accent};
    transition: transform 0.2s ease;
  }

  &:hover {
    transform: translateY(-1px);
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.borderStrong};
  }
  &:hover svg {
    transform: translateX(3px);
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.focus};
    outline-offset: 3px;
  }
`
