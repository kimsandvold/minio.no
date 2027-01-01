import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { DELER_LANSERT, PRISLISTE, SLANGEADAPTER_STI } from '../../deler/slangeadapter'

/** Lenke til slangeadapteren fra guider om sager, sliping og støv. Tom til den er lansert. */
export default function AdapterTips() {
  if (!DELER_LANSERT) return null
  return (
    <p>
      Passer ikke støvsugerslangen til verktøyet? Vi lager en{' '}
      <Lenke to={SLANGEADAPTER_STI}>slangeadapter etter dine mål</Lenke>, fra {PRISLISTE[0].priser[0]} kr.
    </p>
  )
}

const Lenke = styled(Link)`
  color: ${({ theme }) => theme.colors.accent};
  text-decoration: underline;
  text-underline-offset: 0.15em;
`
