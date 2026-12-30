import styled from 'styled-components'
import { malingTilbys } from '../../data/sesong'

/** Forklarer hvorfor grunning, maling og beis er slått av fra oktober til april. */
export default function MalingNotis() {
  if (malingTilbys()) return null
  return <Notis>Vi grunner, maler og beiser bare fra mai til september. Nå leveres alt ubehandlet.</Notis>
}

const Notis = styled.p`
  margin: 0.4rem 0 1rem;
  font-size: 0.78rem;
  line-height: 1.45;
  color: #6b6157;
`
