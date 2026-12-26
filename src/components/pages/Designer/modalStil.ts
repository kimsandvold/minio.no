import styled from 'styled-components'

/** Felles utseende for ForesporselModal og KortKjopModal. */
export const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2300;
  background: rgba(20, 24, 32, 0.38);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 1.25rem;
`

export const Box = styled.div`
  position: relative;
  width: 100%;
  max-width: 460px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 2rem 1.75rem 1.6rem;
  background: #fff;
  color: #1f2329;
  border-radius: 26px;
  box-shadow: 0 2px 6px rgba(16, 24, 40, 0.06), 0 40px 90px -20px rgba(16, 24, 40, 0.4);

  h3 { margin: 0 0 0.4rem; font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; color: #1f2329; }
  .ingress { margin: 0 0 1.2rem; font-size: 0.87rem; color: #6b7280; line-height: 1.55; }
`

export const Close = styled.button`
  position: absolute;
  top: 0.9rem;
  right: 0.9rem;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  background: #f1f2f5;
  border: none;
  border-radius: 50%;
  color: #3a3f47;
  cursor: pointer;
  &:hover { background: #e5e7eb; }
`

export const IconTop = styled.div`
  width: 52px;
  height: 52px;
  margin-bottom: 0.9rem;
  display: grid;
  place-items: center;
  border-radius: 16px;
  background: #fdeee6;
  color: #bf4b1c;
  font-size: 1.15rem;
`

export const Card = styled.div`
  border-radius: 16px;
  padding: 0.95rem 1rem;
  margin-bottom: 1.2rem;
  background: #f5f6f8;
`

export const CardHead = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding-bottom: 0.65rem;
  margin-bottom: 0.65rem;
  border-bottom: 1px solid rgba(20, 24, 32, 0.08);
  span { font-size: 0.74rem; font-weight: 500; color: #6b7280; }
  b { font-size: 1rem; font-weight: 600; color: #1f2329; }
`

export const Rows = styled.div`
  display: grid;
  gap: 0.35rem;
`

export const Row = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  em { font-style: normal; font-size: 0.8rem; color: #6b7280; }
  span { font-size: 0.86rem; font-weight: 600; color: #1f2329; font-variant-numeric: tabular-nums; }
`

export const Spec = styled.div`
  margin-top: 0.7rem;
  padding-top: 0.65rem;
  border-top: 1px solid rgba(20, 24, 32, 0.08);
  font-size: 0.75rem;
  color: #6b7280;
  line-height: 1.5;
`

export const Label = styled.label`
  display: block;
  margin-bottom: 0.4rem;
  font-size: 0.82rem;
  font-weight: 600;
  color: #1f2329;
  span { font-weight: 400; color: #6b7280; }
`

export const Textarea = styled.textarea`
  width: 100%;
  resize: vertical;
  padding: 0.75rem 0.85rem;
  border-radius: 12px;
  border: 1px solid rgba(20, 24, 32, 0.15);
  background: #fff;
  color: #1f2329;
  font-size: 0.92rem;
  font-family: inherit;
  line-height: 1.5;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
  &:focus { border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.2); }
  &::placeholder { color: #9ca3af; }
`

export const Feil = styled.p`
  margin: 0.7rem 0 0;
  font-size: 0.8rem;
  color: #b23b2e;
  display: flex;
  align-items: center;
  gap: 0.4rem;
`

export const Primary = styled.button`
  width: 100%;
  height: 52px;
  margin-top: 1rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  border: none;
  border-radius: 16px;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  color: #fff;
  background: #bf4b1c;
  box-shadow: 0 8px 20px -8px rgba(191, 75, 28, 0.7);
  transition: background 0.15s, transform 0.1s;
  &:hover:not(:disabled) { background: #a23f17; }
  &:active:not(:disabled) { transform: scale(0.985); }
  &:disabled { opacity: 0.7; cursor: default; }
`

export const Hint = styled.p`
  margin: 0.75rem 0 0;
  font-size: 0.75rem;
  color: #9ca3af;
  text-align: center;
`

export const Sent = styled.div`
  text-align: center;
  padding: 0.5rem 0;
  p { font-size: 0.9rem; color: #6b7280; line-height: 1.6; margin: 0 0 1.2rem; }
  strong { color: #1f2329; }
`

export const SentIcon = styled.div`
  width: 60px;
  height: 60px;
  margin: 0.5rem auto 1rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #e6f0e8;
  color: #3f7d52;
  font-size: 1.6rem;
`

export const Samtykke = styled.div`
  display: flex;
  gap: 0.65rem;
  align-items: flex-start;
  margin: 0 0 0.9rem;
  padding: 0.8rem 0.9rem;
  background: #f5f6f8;
  border-radius: 14px;

  input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 0.1rem 0 0;
    accent-color: #bf4b1c;
    cursor: pointer;
  }

  label {
    font-size: 0.79rem;
    line-height: 1.5;
    color: #3a3f47;
    cursor: pointer;
  }

  strong { color: #1f2329; }
`

export const KortInfo = styled.p`
  margin: 0.5rem 0 0 !important;
  text-align: center;
  font-size: 0.75rem !important;
  color: #6b7280 !important;
`
