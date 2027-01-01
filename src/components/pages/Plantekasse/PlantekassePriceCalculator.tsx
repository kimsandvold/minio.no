import { useState, useEffect, useCallback, useRef } from 'react'
import { malingTilbys } from '../../../data/sesong'
import MalingNotis from '../../shared/MalingNotis'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { useBasketContext } from '../../../context/BasketContext'
import BestillLinje from '../../shared/konfigurator/BestillLinje'
import MaalSlider from '../../shared/konfigurator/MaalSlider'
import {
  CalculatorContainer, SectionTitle, ButtonGroup, ButtonGroupBtn, CheckboxBox, HiddenCheckbox, CheckMark, DeliveryDetails, InputGroup, InputLabel, InputWrapper, SearchIcon, StyledInput, InputNote, StatusMessage, WarningBox, PriceSection, PriceRow, Note,
} from '../../shared/konfigurator/felter'

type PlantekasseShape = 'square' | 'rect' | 'outside-corner' | 'inside-corner'

interface PlantekasseConfig {
  shape: PlantekasseShape
  width: number
  height: number
  depth: number
  thickness: number
  construction: string
  finish: string
  espalier: boolean
}

const ESPALIER_PRICE_PER_CM = 5

interface PlantekassePriceCalculatorProps {
  basePrice: number
  config?: PlantekasseConfig
  onConfigChange?: (config: PlantekasseConfig) => void
}

const VAT_PERCENTAGE = 0
const LILLEHAMMER_LAT = 61.1153
const LILLEHAMMER_LON = 10.4662
// Pricing scales with board-meters of material (1 board = 10 cm × 1 m = 1000 cm² of side/bottom area).
// 4 sides + bottom: surfaceArea = 2WH + 2DH + WD. boardMeters = surfaceArea / 1000.
const MIN_SURFACE_AREA = 2 * 30 * 30 + 2 * 30 * 30 + 30 * 30
/**
 * Pris per bordmeter (1 000 cm² flate) over minste størrelse. De første
 * 10 bordmeterne koster mest; deretter vokser tiden saktere enn materialene,
 * så resten prises lavere. Grunnlag: 450 kr/t uten mva, 3–4 t på en standard
 * kasse (80 × 40 × 40 ≈ 2 000,-), ca. 6 t på den største (≈ 4 250,-).
 */
const PRICE_PER_BOARD_METER = 90
const PRICE_PER_BOARD_METER_OVER = 45
const BOARD_METERS_FULL_PRICE = 10
const REGULAR_MULTIPLIER = 10 / 7
/**
 * Vårkampanje på plantekasser – AV utenfor sesong. Når den er false, skjules
 * «Kampanje – 30%»-merket og raden med ordinær pris; prisen kunden betaler er
 * uendret. Skru på igjen neste vår sammen med `kampanje.aktiv` for
 * plantekasser i src/data/products.json.
 */
const KAMPANJE_AKTIV = false

const ShapeGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.4rem;
  margin-bottom: 1rem;
`

const ShapeBtn = styled.button<{ $active: boolean }>`
  min-width: 0;
  min-height: 78px;
  padding: 0.6rem 0.2rem 0.5rem;
  font-family: inherit;
  font-size: 0.74rem;
  font-weight: 500;
  line-height: 1.2;
  text-align: center;
  border: 1.5px solid ${({ $active, theme }) => ($active ? theme.colors.accent : theme.colors.border)};
  border-radius: 12px;
  background: ${({ $active, theme }) => ($active ? theme.colors.accentSoft : '#fff')};
  color: ${({ $active, theme }) => ($active ? theme.colors.accentInk : theme.colors.inkMuted)};
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover { border-color: ${({ theme }) => theme.colors.accent}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }

  svg {
    stroke: currentColor;
    fill: none;
    stroke-width: 2;
    width: 26px;
    height: 22px;
    flex-shrink: 0;
  }
`

const RegularPriceRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.75rem;
  color: #7a6f61;
  text-decoration: line-through;
  margin-bottom: 0.3rem;
`

const CampaignBadge = styled.span`
  display: inline-block;
  background: #c83030;
  color: #fff;
  font-size: 0.65rem;
  font-weight: 700;
  padding: 0.15rem 0.45rem;
  border-radius: 999px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  margin-bottom: 0.4rem;
`

const QuantityRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
`

const QuantityControls = styled.div`
  display: flex;
  align-items: center;
  border: 2px solid #e8e1d7;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  overflow: hidden;
`

const QuantityBtn = styled.button`
  width: 36px;
  height: 36px;
  border: none;
  background: #fff;
  color: ${({ theme }) => theme.colors.textDark};
  font-size: 0.85rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background ${({ theme }) => theme.transitions.default};

  &:hover:not(:disabled) {
    background: #f4efe8;
  }

  &:disabled {
    color: #d6ccbe;
    cursor: not-allowed;
  }
`

const QuantityValue = styled.div`
  min-width: 36px;
  text-align: center;
  font-weight: 600;
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.textDark};
  border-left: 1px solid #e8e1d7;
  border-right: 1px solid #e8e1d7;
  padding: 0 0.5rem;
  line-height: 36px;
`

const TooltipWrapper = styled.span`
  margin-left: 0.4rem;
  position: relative;
  display: inline-flex;
  align-items: center;
  cursor: help;
  color: #b3a797;
  font-size: 0.75rem;

  &:hover > div {
    opacity: 1;
    visibility: visible;
  }
`

const TooltipContent = styled.div`
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  background: ${({ theme }) => theme.colors.textDark};
  color: #fff;
  padding: 0.5rem 0.65rem;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  font-size: 0.68rem;
  font-weight: 400;
  white-space: nowrap;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.2s, visibility 0.2s;
  z-index: 10;
  pointer-events: none;

  &::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    border: 5px solid transparent;
    border-top-color: ${({ theme }) => theme.colors.textDark};
  }
`

function ShapeIcon({ shape }: { shape: PlantekasseShape }) {
  switch (shape) {
    case 'square':
      return (
        <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden>
          <rect x="7" y="3" width="12" height="12" />
        </svg>
      )
    case 'rect':
      return (
        <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden>
          <rect x="3" y="5" width="20" height="9" />
        </svg>
      )
    case 'outside-corner':
      return (
        <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden style={{ transform: 'rotate(135deg)' }}>
          <path d="M 3 3 L 23 3 L 23 19 L 13 19 L 13 11 L 3 11 Z" />
        </svg>
      )
    case 'inside-corner':
      return (
        <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden style={{ transform: 'rotate(135deg)' }}>
          <path d="M 3 3 L 13 3 L 13 11 L 23 11 L 23 19 L 3 19 Z" />
        </svg>
      )
  }
}

export default function PlantekassePriceCalculator({
  basePrice,
  config,
  onConfigChange,
}: PlantekassePriceCalculatorProps) {
  const { addItem } = useBasketContext()

  const [shape, setShape] = useState<PlantekasseShape>('rect')
  const [width, setWidth] = useState(80)
  const [depth, setDepth] = useState(40)
  const [height, setHeight] = useState(40)
  const [thickness, setThickness] = useState(40)
  const [construction, setConstruction] = useState('impregnated')
  const [finish, setFinish] = useState('0')
  const [espalier, setEspalier] = useState(true)
  const [quantity, setQuantity] = useState(1)
  const [deliveryChecked, setDeliveryChecked] = useState(false)
  const [distance, setDistance] = useState(0)
  const [location, setLocation] = useState('')
  const [locationStatus, setLocationStatus] = useState<{
    type: 'success' | 'error' | 'warning' | 'info'
    message: string
  } | null>(null)
  const [isSearching, setIsSearching] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncingFromParent = useRef(false)

  useEffect(() => {
    if (!config) return
    syncingFromParent.current = true
    setShape((prev) => (prev !== config.shape ? config.shape : prev))
    setWidth((prev) => (prev !== config.width ? config.width : prev))
    setHeight((prev) => (prev !== config.height ? config.height : prev))
    setDepth((prev) => (prev !== config.depth ? config.depth : prev))
    setThickness((prev) => (prev !== config.thickness ? config.thickness : prev))
    setConstruction((prev) => (prev !== config.construction ? config.construction : prev))
    setFinish((prev) => (prev !== config.finish ? config.finish : prev))
    setEspalier((prev) => (prev !== config.espalier ? config.espalier : prev))
    queueMicrotask(() => {
      syncingFromParent.current = false
    })
  }, [config])

  useEffect(() => {
    if (syncingFromParent.current) return
    onConfigChange?.({ shape, width, height, depth, thickness, construction, finish, espalier })
  }, [shape, width, height, depth, thickness, construction, finish, espalier, onConfigChange])

  const surfaceArea =
    shape === 'square'
      ? 4 * width * height + width * width
      : shape === 'rect'
        ? 2 * width * height + 2 * depth * height + width * depth
        : 2 * (width + depth) * height + thickness * (width + depth - thickness)
  const additionalBoardMeters = Math.max(0, (surfaceArea - MIN_SURFACE_AREA) / 1000)
  const sizeCost =
    basePrice +
    Math.min(additionalBoardMeters, BOARD_METERS_FULL_PRICE) * PRICE_PER_BOARD_METER +
    Math.max(0, additionalBoardMeters - BOARD_METERS_FULL_PRICE) * PRICE_PER_BOARD_METER_OVER
  const finishCost = parseInt(finish, 10)
  const espalierLengthCm =
    shape === 'square' || shape === 'rect'
      ? width
      : shape === 'outside-corner'
        ? (width + depth) / 2
        : width + depth
  const espalierFullPrice = Math.round(espalierLengthCm * ESPALIER_PRICE_PER_CM)
  const espalierCost = espalier ? espalierFullPrice : 0
  const deliveryCost = deliveryChecked ? distance * 15 * 2 : 0

  // Rabatten for kun ubehandlet gjelder kassen, ikke kjøringen. Leveringen
  // er én tur uansett antall, så den legges på én gang (ikke per stk).
  const constructionMultiplier = construction === 'impregnated' ? 1 : 0.85
  const productExclVat = Math.round((sizeCost + finishCost + espalierCost) * constructionMultiplier)
  const priceExclVat = productExclVat + Math.round(deliveryCost / quantity)
  const regularPriceExclVat = Math.round(productExclVat * REGULAR_MULTIPLIER) + Math.round(deliveryCost / quantity)
  const vatAmount = Math.round(priceExclVat * (VAT_PERCENTAGE / 100))
  const totalPrice = priceExclVat + vatAmount

  const formatPrice = (price: number) => price.toLocaleString('nb-NO') + ',-'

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

  const handleConstructionChange = (next: string) => {
    setConstruction(next)
    if (next === 'impregnated' && (finish === '800' || finish === '1500')) setFinish('0')
    if (next === 'whitewood' && finish === '1200') setFinish('0')
  }

  const handleShapeChange = (next: PlantekasseShape) => {
    setShape(next)
    setHeight(40)
    if (next === 'square') {
      setWidth(40)
      setDepth(40)
    } else if (next === 'rect') {
      setWidth(80)
      setDepth(40)
    } else {
      setWidth(80)
      setDepth(80)
      setThickness(40)
    }
  }

  const handleSquareSideChange = (side: number) => {
    setWidth(side)
    setDepth(side)
  }

  const isCorner = shape === 'outside-corner' || shape === 'inside-corner'

  const handleAddToBasket = () => {
    addItem(
      {
        type: 'Plantekasse',
        dimensions: { width, height, depth },
        shape: shapeLabel(shape),
        armThickness: isCorner ? thickness : undefined,
        mounting: constructionLabel(construction),
        finish: finishLabel(finish),
        espalier: espalier
          ? `Ja, ${espalierLengthCm.toLocaleString('nb-NO')} cm (+${espalierFullPrice.toLocaleString('nb-NO')},-)`
          : 'Nei',
        delivery: deliveryChecked
          ? `Ja – ${distance} km, ${formatPrice(deliveryCost)}${quantity > 1 ? ` (fordelt på ${quantity} stk)` : ''}`
          : 'Nei',
        price: formatPrice(totalPrice),
        // Leveringen er fordelt på antallet – endres antallet i kurven, blir den feil.
        ...(deliveryChecked ? { lockQuantity: true } : {}),
      },
      quantity,
    )
  }

  return (
    <CalculatorContainer>
      <SectionTitle>Form</SectionTitle>
      <ShapeGrid role="group" aria-label="Form på plantekassen">
        <ShapeBtn type="button" aria-pressed={shape === 'square'} $active={shape === 'square'} onClick={() => handleShapeChange('square')}>
          <ShapeIcon shape="square" />
          Kvadratisk
        </ShapeBtn>
        <ShapeBtn type="button" aria-pressed={shape === 'rect'} $active={shape === 'rect'} onClick={() => handleShapeChange('rect')}>
          <ShapeIcon shape="rect" />
          Rektangulær
        </ShapeBtn>
        <ShapeBtn type="button" aria-pressed={shape === 'outside-corner'} $active={shape === 'outside-corner'} onClick={() => handleShapeChange('outside-corner')}>
          <ShapeIcon shape="outside-corner" />
          Utvendig hjørne
        </ShapeBtn>
        <ShapeBtn type="button" aria-pressed={shape === 'inside-corner'} $active={shape === 'inside-corner'} onClick={() => handleShapeChange('inside-corner')}>
          <ShapeIcon shape="inside-corner" />
          Innvendig hjørne
        </ShapeBtn>
      </ShapeGrid>

      <ButtonGroup>
        <ButtonGroupBtn $active={!espalier} onClick={() => setEspalier(false)}>
          Uten espalier
        </ButtonGroupBtn>
        <ButtonGroupBtn $active={espalier} onClick={() => setEspalier(true)}>
          Med espalier (+{espalierFullPrice.toLocaleString('nb-NO')},-)
        </ButtonGroupBtn>
      </ButtonGroup>

      <SectionTitle>
        Innvendige mål
        <TooltipWrapper>
          <Icon name="faInfoCircle" />
          <TooltipContent>Innvendig plass for jord og planter. Yttermål blir noe større.</TooltipContent>
        </TooltipWrapper>
      </SectionTitle>
      {shape === 'square' && (
        <MaalSlider navn="Side" verdi={width} min={30} max={200} steg={5} onEndre={handleSquareSideChange} />
      )}
      {shape === 'rect' && (
        <>
          <MaalSlider navn="Bredde" verdi={width} min={30} max={200} steg={5} onEndre={setWidth} />
          <MaalSlider navn="Dybde" verdi={depth} min={30} max={200} steg={5} onEndre={setDepth} />
        </>
      )}
      {isCorner && (
        <>
          <MaalSlider navn="Lengde A" verdi={width} min={60} max={200} steg={5} onEndre={setWidth} />
          <MaalSlider navn="Lengde B" verdi={depth} min={60} max={200} steg={5} onEndre={setDepth} />
          <MaalSlider navn="Dybde" verdi={Math.min(thickness, Math.max(30, Math.min(width, depth) - 10))} min={30} max={Math.max(30, Math.min(width, depth) - 10)} steg={5} onEndre={setThickness} />
        </>
      )}
      <MaalSlider navn="Høyde" verdi={height} min={30} max={80} steg={5} onEndre={setHeight} />

      <SectionTitle>
        Treverk
        <TooltipWrapper>
          <Icon name="faInfoCircle" />
          <TooltipContent>Impregnert tre tåler jord, fukt og frost vesentlig bedre.</TooltipContent>
        </TooltipWrapper>
      </SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={construction === 'whitewood'} onClick={() => handleConstructionChange('whitewood')}>
          Trehvitt
        </ButtonGroupBtn>
        <ButtonGroupBtn $active={construction === 'impregnated'} onClick={() => handleConstructionChange('impregnated')}>
          Impregnert
        </ButtonGroupBtn>
      </ButtonGroup>

      <SectionTitle>Overflatebehandling</SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={finish === '0'} onClick={() => setFinish('0')}>
          Ubehandlet
        </ButtonGroupBtn>
        {construction === 'whitewood' && (
          <>
            <ButtonGroupBtn $active={finish === '800'} disabled={!malingTilbys()} onClick={() => setFinish('800')}>
              Grunnet
            </ButtonGroupBtn>
            <ButtonGroupBtn $active={finish === '1500'} disabled={!malingTilbys()} onClick={() => setFinish('1500')}>
              Grunnet og malt
            </ButtonGroupBtn>
          </>
        )}
        {construction === 'impregnated' && (
          <ButtonGroupBtn $active={finish === '1200'} disabled={!malingTilbys()} onClick={() => setFinish('1200')}>
            Beiset (+1 200,-)
          </ButtonGroupBtn>
        )}
      </ButtonGroup>
      <MalingNotis />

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

      <SectionTitle>Antall</SectionTitle>
      <QuantityRow>
        <QuantityControls>
          <QuantityBtn
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            aria-label="Reduser antall"
          >
            <Icon name="faMinus" />
          </QuantityBtn>
          <QuantityValue>{quantity}</QuantityValue>
          <QuantityBtn
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Øk antall"
          >
            <Icon name="faPlus" />
          </QuantityBtn>
        </QuantityControls>
      </QuantityRow>

      {(KAMPANJE_AKTIV || VAT_PERCENTAGE > 0 || quantity > 1) && (
        <PriceSection>
          {KAMPANJE_AKTIV && (
            <>
              <CampaignBadge>Kampanje – 30%</CampaignBadge>
              <RegularPriceRow>
                <span>Ordinær pris per stk</span>
                <span>{formatPrice(regularPriceExclVat)}</span>
              </RegularPriceRow>
            </>
          )}
          <PriceRow>
            <span>Pris per stk{VAT_PERCENTAGE > 0 && ' eks. mva'}</span>
            <span>{formatPrice(priceExclVat)}</span>
          </PriceRow>
          {VAT_PERCENTAGE > 0 && (
            <PriceRow>
              <span>Mva ({VAT_PERCENTAGE} %)</span>
              <span>{formatPrice(vatAmount)}</span>
            </PriceRow>
          )}
          {quantity > 1 && (
            <PriceRow>
              <span>Antall</span>
              <span>× {quantity}</span>
            </PriceRow>
          )}
        </PriceSection>
      )}

      <BestillLinje
        pris={formatPrice(totalPrice * quantity)}
        detalj={quantity > 1 ? `for ${quantity} stk` : undefined}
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

function constructionLabel(value: string): string {
  return value === 'impregnated' ? 'Impregnert tre' : 'Trehvitt'
}

function shapeLabel(value: PlantekasseShape): string {
  switch (value) {
    case 'square':
      return 'Kvadratisk'
    case 'rect':
      return 'Rektangulær'
    case 'outside-corner':
      return 'Utvendig hjørne'
    case 'inside-corner':
      return 'Innvendig hjørne'
  }
}

function finishLabel(value: string): string {
  switch (value) {
    case '800':
      return 'Grunnet'
    case '1500':
      return 'Grunnet og malt'
    case '1200':
      return 'Beiset'
    default:
      return 'Ubehandlet'
  }
}
