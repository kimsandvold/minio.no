import { useState, useEffect, useCallback, useRef } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { useBasketContext } from '../../../context/BasketContext'
import BestillLinje from '../../shared/konfigurator/BestillLinje'
import MaalSlider from '../../shared/konfigurator/MaalSlider'
import {
  CalculatorContainer, SectionTitle, CheckboxBox, HiddenCheckbox, CheckMark, DeliveryDetails, InputGroup, InputLabel, InputWrapper, SearchIcon, StyledInput, InputNote, StatusMessage, WarningBox, PriceSection, PriceRow, Note, SlotIntro, SlotGrid, SlotBox, SlotNumber, SlotDims, SlotPrice, SlotPlaceholder, SlotDiscount, SlotPriceLabel, SlotPriceAmount, RemoveSlotButton, DiscountRow,
} from '../../shared/konfigurator/felter'
import type { LeveggConfig, LeveggOrientation, LeveggType } from './ThreeVisualizer'

interface Props {
  basePrice: number
  onConfigChange?: (config: LeveggConfig) => void
}

const PRICE_PER_CM_WIDTH = 15
const PRICE_PER_CM_HEIGHT = 12
const CORNER_SHARED_DISCOUNT = 0.075
const MIN_WIDTH = 30
const MAX_WIDTH_RETT = 250
const MAX_WIDTH_HJORNNE = 250
const MIN_HEIGHT = 150
const MAX_HEIGHT = 220
const MAX_SLOTS = 3
const DELIVERY_PRICE_PER_KM = 15
const LILLEHAMMER_LAT = 61.1153
const LILLEHAMMER_LON = 10.4662

function quantityDiscount(qty: number): number {
  if (qty >= 3) return 0.08
  if (qty === 2) return 0.05
  return 0
}

const DISCOUNT_BY_COUNT: Record<number, number> = {
  1: 0,
  2: 0.05,
  3: 0.08,
}

const SlotType = styled.span`
  font-size: 0.78rem;
  font-weight: 600;
`

const FocusBadge = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.86rem;
  color: ${({ theme }) => theme.colors.inkMuted};

  strong { color: ${({ theme }) => theme.colors.textDark}; }

  button {
    padding: 0.4rem 0;
    border: 0;
    background: none;
    color: ${({ theme }) => theme.colors.accent};
    font-family: inherit;
    font-size: inherit;
    font-weight: 600;
    cursor: pointer;

    &:hover { text-decoration: underline; }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; border-radius: 4px; }
  }
`

const TypeToggle = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
  margin-bottom: 0.75rem;
`

const TypeButton = styled.button.attrs<{ $active: boolean }>(({ $active }) => ({ 'aria-pressed': $active }))<{ $active: boolean }>`
  min-height: 60px;
  padding: 0.5rem;
  border: 1.5px solid ${({ $active, theme }) => ($active ? theme.colors.accent : theme.colors.border)};
  border-radius: 12px;
  background: ${({ $active, theme }) => ($active ? theme.colors.accentSoft : '#fff')};
  color: ${({ $active, theme }) => ($active ? theme.colors.accentInk : theme.colors.textDark)};
  font-family: inherit;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover { border-color: ${({ theme }) => theme.colors.accent}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

const TypeHint = styled.span`
  font-size: 0.78rem;
  font-weight: 400;
`

function panelPrice(width: number, height: number, basePrice: number): number {
  const widthExtra = Math.max(0, width - MIN_WIDTH) * PRICE_PER_CM_WIDTH
  const heightExtra = Math.max(0, height - MIN_HEIGHT) * PRICE_PER_CM_HEIGHT
  return basePrice + widthExtra + heightExtra
}

function unitPriceFor(slot: LeveggConfig, basePrice: number): number {
  const panelA = panelPrice(slot.width, slot.height, basePrice)
  if (slot.type === 'rett') return Math.round(panelA)
  const panelB = panelPrice(slot.widthB, slot.height, basePrice)
  return Math.round((panelA + panelB) * (1 - CORNER_SHARED_DISCOUNT))
}

function clampWidth(width: number, type: LeveggType): number {
  const max = type === 'hjornne' ? MAX_WIDTH_HJORNNE : MAX_WIDTH_RETT
  return Math.max(MIN_WIDTH, Math.min(max, width))
}

const DEFAULT_SLOT: LeveggConfig = {
  type: 'rett',
  orientation: 'vertikal',
  width: 120,
  widthB: 120,
  height: 180,
}

export default function LeveggerPriceCalculator({ basePrice, onConfigChange }: Props) {
  const { addItem } = useBasketContext()

  const [slots, setSlots] = useState<LeveggConfig[]>(() =>
    Array.from({ length: MAX_SLOTS }, () => ({ ...DEFAULT_SLOT })),
  )
  const [count, setCount] = useState(1)
  const [focused, setFocused] = useState(0)
  const [deliveryChecked, setDeliveryChecked] = useState(false)
  const [distance, setDistance] = useState(0)
  const [location, setLocation] = useState('')
  const [locationStatus, setLocationStatus] = useState<{
    type: 'success' | 'error' | 'warning' | 'info'
    message: string
  } | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    onConfigChange?.(slots[focused])
  }, [slots, focused, onConfigChange])

  const geocodeLocation = useCallback(async (query: string) => {
    if (!query.trim()) {
      setLocationStatus(null)
      return
    }
    setIsSearching(true)
    setLocationStatus({ type: 'info', message: 'Søker...' })
    try {
      const geoUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)},Norway&format=json&limit=1`
      const geoRes = await fetch(geoUrl)
      const geoData = await geoRes.json()
      if (!geoData || geoData.length === 0) {
        setLocationStatus({ type: 'error', message: 'Fant ikke stedet. Prøv et annet søkeord.' })
        setIsSearching(false)
        return
      }
      const toLat = parseFloat(geoData[0].lat)
      const toLon = parseFloat(geoData[0].lon)
      try {
        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${LILLEHAMMER_LON},${LILLEHAMMER_LAT};${toLon},${toLat}?overview=false`
        const osrmRes = await fetch(osrmUrl)
        const osrmData = await osrmRes.json()
        if (osrmData.code === 'Ok' && osrmData.routes && osrmData.routes.length > 0) {
          const distKm = Math.round(osrmData.routes[0].distance / 1000)
          setDistance(distKm)
          setLocationStatus({
            type: 'success',
            message: `Fant ${geoData[0].display_name.split(',')[0]} — ${distKm} km fra Lillehammer`,
          })
        } else {
          const straightLine = haversineDistance(LILLEHAMMER_LAT, LILLEHAMMER_LON, toLat, toLon)
          const estimated = Math.round(straightLine * 1.3)
          setDistance(estimated)
          setLocationStatus({
            type: 'warning',
            message: `Estimert avstand (luftlinje × 1.3): ${estimated} km`,
          })
        }
      } catch {
        const straightLine = haversineDistance(LILLEHAMMER_LAT, LILLEHAMMER_LON, toLat, toLon)
        const estimated = Math.round(straightLine * 1.3)
        setDistance(estimated)
        setLocationStatus({
          type: 'warning',
          message: `Estimert avstand (luftlinje × 1.3): ${estimated} km`,
        })
      }
    } catch {
      setLocationStatus({ type: 'error', message: 'Fant ikke stedet. Prøv et annet søkeord.' })
    }
    setIsSearching(false)
  }, [])

  const handleLocationChange = (value: string) => {
    setLocation(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => geocodeLocation(value), 1000)
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const updateFocusedSlot = (patch: Partial<LeveggConfig>) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== focused) return s
        const next = { ...s, ...patch }
        next.width = clampWidth(next.width, next.type)
        next.widthB = clampWidth(next.widthB, next.type)
        return next
      }),
    )
  }

  const handleRemoveSlot = (index: number) => {
    if (count <= 1) return
    setSlots((prev) => {
      const next = [...prev]
      next.splice(index, 1)
      next.push({ ...DEFAULT_SLOT })
      return next
    })
    setCount((c) => Math.max(1, c - 1))
    setFocused((f) => {
      if (f === index) return Math.max(0, Math.min(index, count - 2))
      if (f > index) return f - 1
      return f
    })
  }

  const handleSlotClick = (index: number) => {
    setFocused(index)
    if (index + 1 > count) setCount(index + 1)
  }

  const activeSlots = slots.slice(0, count)
  const unitPrices = activeSlots.map((s) => unitPriceFor(s, basePrice))
  const grossTotal = unitPrices.reduce((a, b) => a + b, 0)
  const discountPct = quantityDiscount(count)
  const discountAmount = Math.round(grossTotal * discountPct)
  const productsTotal = grossTotal - discountAmount
  const deliveryCost = deliveryChecked ? distance * DELIVERY_PRICE_PER_KM * 2 : 0
  const totalPrice = productsTotal + deliveryCost

  const formatPrice = (price: number) => price.toLocaleString('nb-NO') + ',-'

  const focusedSlot = slots[focused]
  const focusedMaxWidth = focusedSlot.type === 'hjornne' ? MAX_WIDTH_HJORNNE : MAX_WIDTH_RETT
  const typeLabel = (t: LeveggType) => (t === 'hjornne' ? 'Hjørne' : 'Rett')
  const orientationLabel = (o: LeveggOrientation) =>
    o === 'horisontal' ? 'Liggende' : 'Stående'
  const dimsLabel = (slot: LeveggConfig) =>
    slot.type === 'hjornne'
      ? `${slot.width}+${slot.widthB}×${slot.height}`
      : `${slot.width}×${slot.height}`

  const handleAddToBasket = () => {
    const first = activeSlots[0]
    const deliveryLabel = deliveryChecked
      ? `${distance} km fra Lillehammer (${formatPrice(deliveryCost)})`
      : 'Avtales separat'
    const singleDims =
      first.type === 'hjornne'
        ? { width: first.width, height: first.height, depth: first.widthB }
        : { width: first.width, height: first.height, depth: 0 }
    const item: Omit<import('../../../types/product').BasketItem, 'id' | 'quantity'> = {
      type:
        count > 1
          ? `Levegg – sett (${count} stk)`
          : first.type === 'hjornne'
            ? `Levegg (Hjørne – ${first.width}+${first.widthB}×${first.height} cm)`
            : `Levegg (Rett – ${first.width}×${first.height} cm)`,
      dimensions: singleDims,
      finish: 'Trykkimpregnert tre',
      orientation: `${orientationLabel(first.orientation)} spiler`,
      delivery: deliveryLabel,
      price: formatPrice(totalPrice),
    }
    if (discountPct > 0) {
      item.discount = `Mengderabatt ${Math.round(discountPct * 100)}% (${count} stk) – sparer ${formatPrice(discountAmount)}`
    }
    if (count > 1) {
      item.setLabel = 'Levegger i settet'
      item.slotDimensions = activeSlots.map((slot) => ({
        width: slot.width,
        height: slot.height,
        depth: 0,
        widthB: slot.type === 'hjornne' ? slot.widthB : undefined,
        type: typeLabel(slot.type),
        orientation: `${orientationLabel(slot.orientation)} spiler`,
        unitPrice: formatPrice(unitPriceFor(slot, basePrice)),
      }))
      item.lockQuantity = true
    }
    addItem(item, 1)
  }

  return (
    <CalculatorContainer>
      <SectionTitle>Hvor mange trenger du?</SectionTitle>
      <SlotIntro>
        Trykk på en ledig boks for å legge til flere. Hver levegg kan ha egne mål, og prisen per
        stk går ned når du tar flere.
      </SlotIntro>
      <SlotGrid>
        {slots.map((slot, i) => {
          const active = i < count
          const isFocused = i === focused
          const discount = DISCOUNT_BY_COUNT[i + 1]
          const slotPrice = active ? unitPriceFor(slot, basePrice) : null
          return (
            <SlotBox
              key={i}
              type="button"
              $active={active}
              $focused={isFocused}
              onClick={() => handleSlotClick(i)}
              aria-pressed={isFocused}
              aria-label={`Levegg ${i + 1}${active ? ` – ${typeLabel(slot.type)} ${dimsLabel(slot)} cm` : ' (ikke valgt)'}`}
            >
              {discount > 0 && (
                <SlotDiscount $focused={isFocused} $active={active}>
                  −{Math.round(discount * 100)}%
                </SlotDiscount>
              )}
              <SlotNumber>#{i + 1}</SlotNumber>
              {active && slotPrice !== null ? (
                <>
                  <SlotType>
                    {typeLabel(slot.type)} · {orientationLabel(slot.orientation)}
                  </SlotType>
                  <SlotDims>{dimsLabel(slot)} cm</SlotDims>
                  <SlotPrice>{formatPrice(slotPrice)}</SlotPrice>
                </>
              ) : (
                <SlotPlaceholder>Legg til</SlotPlaceholder>
              )}
            </SlotBox>
          )
        })}
      </SlotGrid>
      {count > 1 && (
        <FocusBadge>
          <span>Du endrer <strong>levegg #{focused + 1}</strong> av {count}</span>
          <button type="button" onClick={() => handleRemoveSlot(focused)}>Fjern denne</button>
        </FocusBadge>
      )}

      <SectionTitle>Type{count > 1 && ` for levegg #${focused + 1}`}</SectionTitle>
      <TypeToggle>
        <TypeButton
          type="button"
          $active={focusedSlot.type === 'rett'}
          onClick={() => updateFocusedSlot({ type: 'rett' })}
        >
          Rett
          <TypeHint>Ett panel</TypeHint>
        </TypeButton>
        <TypeButton
          type="button"
          $active={focusedSlot.type === 'hjornne'}
          onClick={() => updateFocusedSlot({ type: 'hjornne' })}
        >
          Hjørne
          <TypeHint>To panel i 90°</TypeHint>
        </TypeButton>
      </TypeToggle>

      <SectionTitle>Spilretning</SectionTitle>
      <TypeToggle>
        <TypeButton
          type="button"
          $active={focusedSlot.orientation === 'vertikal'}
          onClick={() => updateFocusedSlot({ orientation: 'vertikal' })}
        >
          Stående
          <TypeHint>Vertikale spiler</TypeHint>
        </TypeButton>
        <TypeButton
          type="button"
          $active={focusedSlot.orientation === 'horisontal'}
          onClick={() => updateFocusedSlot({ orientation: 'horisontal' })}
        >
          Liggende
          <TypeHint>Horisontale spiler</TypeHint>
        </TypeButton>
      </TypeToggle>

      <SectionTitle>Mål{count > 1 && ` for levegg #${focused + 1}`}</SectionTitle>
      <MaalSlider navn={focusedSlot.type === 'hjornne' ? 'Bredde side A' : 'Bredde'} verdi={focusedSlot.width} min={MIN_WIDTH} max={focusedMaxWidth} steg={10} onEndre={(v) => updateFocusedSlot({ width: v })} />
      {focusedSlot.type === 'hjornne' && (
        <MaalSlider navn="Bredde side B" verdi={focusedSlot.widthB} min={MIN_WIDTH} max={focusedMaxWidth} steg={10} onEndre={(v) => updateFocusedSlot({ widthB: v })} />
      )}
      <MaalSlider navn="Høyde" verdi={focusedSlot.height} min={MIN_HEIGHT} max={MAX_HEIGHT} steg={10} onEndre={(v) => updateFocusedSlot({ height: v })} />

      <SectionTitle>Tilleggstjenester</SectionTitle>
      <CheckboxBox $checked={deliveryChecked}>
        <HiddenCheckbox
          type="checkbox"
          checked={deliveryChecked}
          onChange={(e) => setDeliveryChecked(e.target.checked)}
        />
        <CheckMark $checked={deliveryChecked}>{deliveryChecked && <Icon name="faCheck" />}</CheckMark>
        Levering
      </CheckboxBox>

      {deliveryChecked && (
        <DeliveryDetails>
          <InputGroup>
            <InputLabel htmlFor="levering-sted">Sted eller postnummer</InputLabel>
            <InputWrapper>
              <SearchIcon>
                {isSearching ? <Icon name="faSpinner" spin /> : <Icon name="faSearch" />}
              </SearchIcon>
              <StyledInput
                id="levering-sted"
                $hasIcon
                type="text"
                placeholder="F.eks. 2615 eller Gjøvik"
                value={location}
                onChange={(e) => handleLocationChange(e.target.value)}
              />
            </InputWrapper>
            {locationStatus && (
              <StatusMessage $type={locationStatus.type}>
                {locationStatus.type === 'success' && <Icon name="faCheck" />}
                {locationStatus.type === 'error' && <Icon name="faTimesCircle" />}
                {locationStatus.type === 'warning' && <Icon name="faExclamationTriangle" />}
                {locationStatus.type === 'info' && <Icon name="faSpinner" spin />}
                {locationStatus.message}
              </StatusMessage>
            )}
          </InputGroup>

          <InputGroup>
            <InputLabel htmlFor="levering-km">Avstand fra Lillehammer (km)</InputLabel>
            <StyledInput
              id="levering-km"
              type="number"
              min={0}
              max={200}
              value={distance}
              onChange={(e) => setDistance(Math.max(0, parseInt(e.target.value, 10) || 0))}
            />
            <InputNote>15 kr per km &times; 2 (tur/retur) &bull; Maks 200 km</InputNote>
          </InputGroup>

          {distance > 200 && (
            <WarningBox>
              <Icon name="faExclamationTriangle" />
              Avstanden overstiger 200 km. Kontakt oss for leveringspris.
            </WarningBox>
          )}
        </DeliveryDetails>
      )}

      {(count > 1 || deliveryCost > 0) && (
        <PriceSection>
          {activeSlots.map((slot, i) => (
            <PriceRow key={i}>
              <SlotPriceLabel>
                #{i + 1} {typeLabel(slot.type)} ({dimsLabel(slot)})
              </SlotPriceLabel>
              <SlotPriceAmount>{formatPrice(unitPriceFor(slot, basePrice))}</SlotPriceAmount>
              <RemoveSlotButton
                type="button"
                onClick={() => handleRemoveSlot(i)}
                disabled={count <= 1}
                aria-label={`Fjern levegg ${i + 1}`}
                title="Fjern denne leveggen"
              >
                <Icon name="faTimes" />
              </RemoveSlotButton>
            </PriceRow>
          ))}
          {count > 1 && (
            <PriceRow>
              <span>Sum {count} stk</span>
              <span>{formatPrice(grossTotal)}</span>
            </PriceRow>
          )}
          {discountPct > 0 && (
            <DiscountRow>
              <span>Mengderabatt ({Math.round(discountPct * 100)}%)</span>
              <span>−{formatPrice(discountAmount)}</span>
            </DiscountRow>
          )}
          {deliveryChecked && deliveryCost > 0 && (
            <PriceRow>
              <SlotPriceLabel>Levering ({distance} km × 2)</SlotPriceLabel>
              <SlotPriceAmount>{formatPrice(deliveryCost)}</SlotPriceAmount>
            </PriceRow>
          )}
        </PriceSection>
      )}

      <BestillLinje
        pris={formatPrice(totalPrice)}
        detalj={count > 1 ? `for ${count} stk` : undefined}
        onLeggTil={handleAddToBasket}
      />

      <Note>Prisen er et estimat. Du får et endelig tilbud før noe er bestemt.</Note>

    </CalculatorContainer>
  )
}

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}
