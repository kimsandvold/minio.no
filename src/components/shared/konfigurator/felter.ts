import styled from 'styled-components'

/** Felles skjemadeler for konfiguratorene på produktsidene. */

export const CalculatorContainer = styled.div`
  padding: 0;
`

export const SectionTitle = styled.h3`
  font-size: 1rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDark};
  margin: 1.75rem 0 0.65rem;

  &:first-child { margin-top: 0; }
`

/** Segmentert valg: nedsenket spor, valgt felt som hvit brikke. */
export const ButtonGroup = styled.div`
  display: flex;
  gap: 3px;
  padding: 4px;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.sunken};
  border: 1px solid ${({ theme }) => theme.colors.border};
  margin-bottom: 0.75rem;
`

export const ButtonGroupBtn = styled.button.attrs<{ $active: boolean }>(({ $active }) => ({
  type: 'button' as const,
  'aria-pressed': $active,
}))<{ $active: boolean }>`
  flex: 1 1 auto;
  min-width: 0;
  min-height: 42px;
  padding: 0.35rem 0.5rem;
  border: 0;
  border-radius: 9px;
  font-family: inherit;
  font-size: 0.86rem;
  line-height: 1.2;
  font-weight: ${({ $active }) => ($active ? 600 : 500)};
  background: ${({ $active }) => ($active ? '#fff' : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.colors.accentInk : theme.colors.inkMuted)};
  box-shadow: ${({ $active }) => ($active ? '0 1px 4px rgba(60, 42, 28, 0.18)' : 'none')};
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover:not(:disabled) { color: ${({ theme }) => theme.colors.textDark}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 1px; }
  &:disabled { opacity: 0.45; cursor: not-allowed; }

  small {
    display: block;
    margin-top: 0.1rem;
    font-size: 0.74rem;
    font-weight: 400;
  }
`

export const VolumeDisplay = styled.div`
  font-size: 0.82rem;
  color: ${({ theme }) => theme.colors.inkMuted};
`

export const CheckboxBox = styled.label<{ $checked?: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-height: 50px;
  box-sizing: border-box;
  padding: 0.6rem 0.9rem;
  border: 1px solid ${({ $checked, theme }) => ($checked ? theme.colors.accent : theme.colors.border)};
  border-radius: 12px;
  background: ${({ $checked, theme }) => ($checked ? theme.colors.accentSoft : '#fff')};
  color: ${({ theme }) => theme.colors.textDark};
  font-size: 0.92rem;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;

  & + &, div + & { margin-top: 0.5rem; }
  &:hover { border-color: ${({ theme }) => theme.colors.accent}; }
  &:has(input:focus-visible) { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }

  small { margin-left: auto; font-size: 0.82rem; color: ${({ theme }) => theme.colors.inkMuted}; }
`

/** Skjult for øyet, men fortsatt mulig å nå med tastatur og skjermleser. */
export const HiddenCheckbox = styled.input`
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
`

export const CheckMark = styled.span.attrs({ 'aria-hidden': true })<{ $checked: boolean }>`
  width: 20px;
  height: 20px;
  box-sizing: border-box;
  border: 1.5px solid ${({ $checked, theme }) => ($checked ? theme.colors.accent : theme.colors.borderStrong)};
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: ${({ $checked, theme }) => ($checked ? theme.colors.accent : '#fff')};
  color: #fff;
  font-size: 0.65rem;
`

export const DeliveryDetails = styled.div`
  display: grid;
  gap: 0.85rem;
  margin-top: 0.5rem;
  padding: 1rem;
  background: ${({ theme }) => theme.colors.sunken};
  border-radius: 12px;
`

export const InputGroup = styled.div``

export const InputLabel = styled.label`
  display: block;
  font-size: 0.85rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.3rem;
`

export const InputWrapper = styled.div`
  position: relative;
`

export const SearchIcon = styled.span`
  position: absolute;
  left: 0.8rem;
  top: 50%;
  transform: translateY(-50%);
  color: ${({ theme }) => theme.colors.inkSubtle};
  font-size: 0.8rem;
  pointer-events: none;
`

/* 16 px: mindre skrift får iOS til å zoome inn på feltet. */
export const StyledInput = styled.input<{ $hasIcon?: boolean }>`
  width: 100%;
  min-height: 44px;
  box-sizing: border-box;
  padding: 0.5rem 0.8rem;
  padding-left: ${({ $hasIcon }) => ($hasIcon ? '2.2rem' : '0.8rem')};
  border: 1px solid ${({ theme }) => theme.colors.borderStrong};
  border-radius: 10px;
  background: #fff;
  font-family: inherit;
  font-size: 16px;
  color: ${({ theme }) => theme.colors.textDark};

  &:focus {
    outline: 2px solid ${({ theme }) => theme.colors.focus};
    outline-offset: -1px;
  }
`

export const InputNote = styled.div`
  font-size: 0.78rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  margin-top: 0.3rem;
`

const STATUS_FARGE = { success: '#3f7d52', error: '#b3382f', warning: '#8a5f12', info: '#6b6157' }

export const StatusMessage = styled.div.attrs({ role: 'status' })<{ $type?: keyof typeof STATUS_FARGE }>`
  font-size: 0.82rem;
  margin-top: 0.4rem;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  color: ${({ $type }) => STATUS_FARGE[$type ?? 'info']};
`

export const WarningBox = styled.div`
  padding: 0.6rem 0.8rem;
  background: ${({ theme }) => theme.colors.accentSoft};
  border-radius: 10px;
  font-size: 0.82rem;
  color: ${({ theme }) => theme.colors.accentInk};
  display: flex;
  align-items: center;
  gap: 0.45rem;
`

/** Spesifikasjon av prisen – vises bare når det er mer enn én linje å vise. */
export const PriceSection = styled.div`
  margin-top: 1.5rem;
  padding: 0.9rem 1rem;
  border-radius: 12px;
  background: ${({ theme }) => theme.colors.sunken};
`

export const PriceRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  min-height: 30px;
  font-size: 0.88rem;
  color: ${({ theme }) => theme.colors.textDark};
`

export const Note = styled.p`
  font-size: 0.8rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.inkMuted};
  margin: 0.85rem 0 0;
`

/* --- Flere stk med egne mål (pidestall, levegg) ------------------------- */

export const SlotIntro = styled.p`
  font-size: 0.88rem;
  color: ${({ theme }) => theme.colors.inkMuted};
  line-height: 1.5;
  margin: 0 0 0.75rem;
`

export const SlotGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin-bottom: 0.75rem;
`

export const SlotBox = styled.button<{ $active: boolean; $focused: boolean }>`
  position: relative;
  min-height: 92px;
  padding: 0.6rem 0.3rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  border: 1.5px ${({ $active }) => ($active ? 'solid' : 'dashed')}
    ${({ $focused, theme }) => ($focused ? theme.colors.accent : theme.colors.borderStrong)};
  border-radius: 12px;
  background: ${({ $focused, $active, theme }) =>
    $focused ? theme.colors.accentSoft : $active ? '#fff' : 'transparent'};
  color: ${({ $focused, $active, theme }) =>
    $focused ? theme.colors.accentInk : $active ? theme.colors.textDark : theme.colors.inkMuted};
  font-family: inherit;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover { border-color: ${({ theme }) => theme.colors.accent}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

export const SlotNumber = styled.span`
  font-weight: 700;
  font-size: 1rem;
  line-height: 1;
`

export const SlotDims = styled.span`
  font-size: 0.74rem;
  font-weight: 500;
`

export const SlotPrice = styled.span`
  font-size: 0.78rem;
  font-weight: 600;
`

export const SlotPlaceholder = styled.span`
  font-size: 0.8rem;
  font-weight: 500;
`

export const SlotDiscount = styled.span<{ $focused: boolean; $active: boolean }>`
  position: absolute;
  top: 5px;
  right: 5px;
  padding: 0.05rem 0.35rem;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 700;
  color: ${({ $active, theme }) => ($active ? '#fff' : theme.colors.inkMuted)};
  background: ${({ $active, theme }) => ($active ? '#3f7d52' : theme.colors.border)};
`

export const SlotPriceLabel = styled.span`
  flex: 1;
  text-align: left;
`

export const SlotPriceAmount = styled.span`
  white-space: nowrap;
`

export const RemoveSlotButton = styled.button`
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: ${({ theme }) => theme.colors.inkMuted};
  font-size: 0.8rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover { background: #fde2e1; color: #b3382f; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; }
  &:disabled { visibility: hidden; pointer-events: none; }
`

export const DiscountRow = styled(PriceRow)`
  color: #2f6b42;
  font-weight: 600;
`
