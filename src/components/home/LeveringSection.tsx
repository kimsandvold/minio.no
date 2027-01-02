import styled from 'styled-components'
import Leveringskart from '../shared/Leveringskart/Leveringskart'
import { Reveal, Seksjon, Wrap } from '../editorial'

export default function LeveringSection() {
  return (
    <Seksjon id="levering">
      <Wrap>
        <Reveal>
          <Leveringskart />
          <Post>Slangeadaptere sendes til hele Norge, og gravering sendes hjem til deg.</Post>
        </Reveal>
      </Wrap>
    </Seksjon>
  )
}

const Post = styled.p`
  margin: 1.5rem 0 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.inkMuted};
`
