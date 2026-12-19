import styled from 'styled-components'

/** Felles stiler for gavekortsidene (/gavekort, /gavekort/takk, /gavekort/los-inn). */

export const SporsmalGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
  gap: 2.5rem 4rem;
  align-items: start;
  @media (max-width: 860px) { grid-template-columns: 1fr; }
`

export const SporsmalIngress = styled.p`
  margin: 1.25rem 0 0;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkMuted};
  a { color: ${({ theme }) => theme.colors.accent}; }
`

export const Sporsmal = styled.div`
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  details { border-bottom: 1px solid ${({ theme }) => theme.colors.border}; }
  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.15rem 0;
    font-size: 1.02rem;
    font-weight: 600;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker { display: none; }
  summary svg { flex-shrink: 0; color: ${({ theme }) => theme.colors.inkSubtle}; transition: transform 0.25s; }
  details[open] summary svg { transform: rotate(180deg); }
  p { margin: -0.3rem 0 1.25rem; max-width: 60ch; line-height: 1.6; color: ${({ theme }) => theme.colors.inkMuted}; }
`

/** Hvit, avrundet flate – skjema, kvittering og innløsning står på denne. */
export const Flate = styled.div`
  padding: clamp(1.25rem, 3vw, 2rem);
  border-radius: 24px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: 0 1px 2px rgba(28, 26, 24, 0.05), 0 12px 32px -18px rgba(28, 26, 24, 0.18);
`

export const Melding = styled.p<{ $type?: 'feil' | 'info' | 'ok' }>`
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: 14px;
  font-size: 0.93rem;
  line-height: 1.5;
  background: ${({ theme, $type }) => ($type === 'feil' ? theme.colors.errorSoft : $type === 'ok' ? theme.colors.successSoft : theme.colors.accentSoft)};
  color: ${({ theme, $type }) => ($type === 'feil' ? theme.colors.error : $type === 'ok' ? theme.colors.success : theme.colors.accentInk)};
  svg { margin-top: 0.2rem; flex-shrink: 0; }
`

/** Stor primærknapp i skjemaene (full bredde). */
export const Hovedknapp = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  width: 100%;
  min-height: 54px;
  padding: 0 1.5rem;
  border: 0;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.accent};
  color: #fff;
  font: inherit;
  font-size: 1.02rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, transform 0.15s;
  &:hover:not(:disabled) { background: ${({ theme }) => theme.colors.accentHover}; }
  &:active:not(:disabled) { transform: scale(0.985); }
  &:disabled { opacity: 0.55; cursor: not-allowed; }
  &:focus-visible { outline: 3px solid ${({ theme }) => theme.colors.focus}; outline-offset: 3px; }
`

export const Sekundaerknapp = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 46px;
  padding: 0 1.2rem;
  border: 1px solid ${({ theme }) => theme.colors.borderStrong};
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  font-size: 0.95rem;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
  &:hover { background: ${({ theme }) => theme.colors.sunken}; }
  &:focus-visible { outline: 3px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

export const Felt = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.ink};

  span.hjelp {
    font-weight: 400;
    color: ${({ theme }) => theme.colors.inkSubtle};
  }

  input, textarea {
    width: 100%;
    padding: 0.8rem 0.95rem;
    border: 1px solid ${({ theme }) => theme.colors.borderStrong};
    border-radius: 14px;
    background: ${({ theme }) => theme.colors.paper};
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;
    font-size: 1rem;
    font-weight: 400;
    transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
  }
  textarea { resize: vertical; min-height: 92px; line-height: 1.5; }
  input:focus, textarea:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent};
    background: ${({ theme }) => theme.colors.surface};
    box-shadow: 0 0 0 3px ${({ theme }) => theme.colors.accentSoft};
  }
`
