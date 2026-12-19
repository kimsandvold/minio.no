import { useState, useEffect, useCallback, useRef } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { useBasketContext } from '../../../context/BasketContext'
import { company } from '../../../data/company'

interface VarmepumpehusConfig {
  width: number
  height: number
  depth: number
  angle: number
  mounting: 'wall' | 'freestanding'
  finish: string
  roof: string
}

interface PriceCalculatorProps {
  basePrice: number
  config?: VarmepumpehusConfig
  onDimensionsChange: (dims: VarmepumpehusConfig) => void
}

/** Minio er ikke mva-registrert – blir det endret, vises mva som egen linje igjen. */
const VAT_PERCENTAGE = company.mvaRegistered ? 25 : 0
/** Grensene på målsliderne (innvendige mål, cm). */
const MAAL = { width: { min: 70, max: 200 }, height: { min: 50, max: 200 }, depth: { min: 40, max: 150 } } as const
/** Standard klaring rundt utedelen når kunden regner fra varmepumpens mål (cm). */
const STANDARD_KLARING = 15
/** kr per m² flate (front + sider + tak) over minste størrelse. */
const PRIS_PER_EKSTRA_M2 = 1000
/*
 * Overflatebehandling følger flaten som behandles: prisen for minste hus
 * (70 × 50 × 40, vegghengt) + et tillegg per ekstra m². Frittstående har
 * spiler også bak, så baksiden telles med der.
 */
const OVERFLATE = {
  '800': { minste: 800, perEkstraM2: 350 }, // grunnet
  '1500': { minste: 1500, perEkstraM2: 650 }, // grunnet og malt
} as const
const LILLEHAMMER_LAT = 61.1153
const LILLEHAMMER_LON = 10.4662

// ── Styled components ──────────────────────────────────────────────

const CalculatorContainer = styled.div`
  padding: 0;
`

const SectionTitle = styled.h3`
  font-size: 0.85rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDark};
  margin: 1.25rem 0 0.5rem 0;
  display: flex;
  align-items: center;
  gap: 0.4rem;

  &:first-child {
    margin-top: 0;
  }
`

const ButtonGroup = styled.div`
  display: flex;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid #e8e1d7;
  margin-bottom: 1rem;
`

const ButtonGroupBtn = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: 0.45rem 0.3rem;
  font-size: 0.72rem;
  border: none;
  background: ${({ $active }) => $active ? '#2e2a26' : '#fff'};
  color: ${({ $active }) => $active ? '#fff' : '#5a5249'};
  cursor: pointer;
  transition: all 0.15s;
  font-weight: ${({ $active }) => $active ? '600' : '400'};
  white-space: nowrap;

  &:not(:last-child) {
    border-right: 1px solid #e8e1d7;
  }

  &:hover {
    background: ${({ $active }) => $active ? '#2e2a26' : '#f4efe8'};
  }

  small {
    display: block;
    margin-top: 0.1rem;
    font-size: 0.64rem;
    font-weight: 400;
    opacity: 0.75;
  }
`

const SliderGroup = styled.div`
  margin-bottom: 0.75rem;
`

const SliderLabel = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.78rem;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.25rem;
`

const SliderValue = styled.span`
  font-weight: 600;
  font-size: 0.78rem;
`

const StyledSlider = styled.input`
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: #e8e1d7;
  outline: none;
  appearance: none;
  cursor: pointer;
  touch-action: none;

  &::-webkit-slider-thumb {
    appearance: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.textDark};
    cursor: pointer;
    border: 2px solid #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  }

  &::-moz-range-thumb {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.textDark};
    cursor: pointer;
    border: 2px solid #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    height: 8px;
    border-radius: 8px;

    &::-webkit-slider-thumb {
      width: 30px;
      height: 30px;
      border-width: 3px;
    }

    &::-moz-range-thumb {
      width: 30px;
      height: 30px;
      border-width: 3px;
    }
  }
`

const VolumeDisplay = styled.div`
  text-align: center;
  font-size: 0.75rem;
  color: #7a6f61;
  margin-top: 0.25rem;
`

/* «Regn ut fra varmepumpen» – sammenleggbar, så de som kan målene sine
   slipper å se den. Inndatafeltene er 16 px, så iOS ikke zoomer inn. */
const Utregning = styled.details`
  margin: 0 0 1rem;
  border: 1px solid #e8e1d7;
  border-radius: 10px;
  background: #faf7f2;

  summary {
    list-style: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.7rem 0.8rem;
    font-size: 0.8rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.textDark};

    &::-webkit-details-marker { display: none; }
    &::after {
      content: '+';
      margin-left: auto;
      font-size: 1.1rem;
      font-weight: 400;
      color: ${({ theme }) => theme.colors.accent};
      transition: transform 0.2s ease;
    }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; border-radius: 10px; }
    > svg { color: ${({ theme }) => theme.colors.accent}; font-size: 0.8rem; }
  }

  &[open] summary::after { transform: rotate(45deg); }
`

const UtregningInnhold = styled.div`
  padding: 0 0.8rem 0.85rem;

  p {
    margin: 0 0 0.6rem;
    font-size: 0.72rem;
    line-height: 1.5;
    color: #5a5249;
  }
`

const MaalFelt = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin-bottom: 0.6rem;

  label {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.68rem;
    font-weight: 500;
    color: ${({ theme }) => theme.colors.textDark};
  }

  input {
    width: 100%;
    box-sizing: border-box;
    padding: 0.4rem 0.5rem;
    border: 2px solid #e8e1d7;
    border-radius: ${({ theme }) => theme.borderRadius.small};
    background: #fff;
    font-size: 16px;
    color: ${({ theme }) => theme.colors.textDark};

    &:focus {
      outline: none;
      border-color: ${({ theme }) => theme.colors.textDark};
    }
  }
`

const KlaringRad = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.6rem;
  font-size: 0.72rem;
  color: ${({ theme }) => theme.colors.textDark};

  input {
    width: 4.5rem;
    box-sizing: border-box;
    padding: 0.35rem 0.5rem;
    border: 2px solid #e8e1d7;
    border-radius: ${({ theme }) => theme.borderRadius.small};
    background: #fff;
    font-size: 16px;
    text-align: right;
    color: ${({ theme }) => theme.colors.textDark};

    &:focus {
      outline: none;
      border-color: ${({ theme }) => theme.colors.textDark};
    }
  }
`

const BrukMaal = styled.button`
  width: 100%;
  padding: 0.6rem 0.8rem;
  border: 1px solid ${({ theme }) => theme.colors.textDark};
  border-radius: ${({ theme }) => theme.borderRadius.small};
  background: #fff;
  color: ${({ theme }) => theme.colors.textDark};
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background ${({ theme }) => theme.transitions.default};

  &:hover:not(:disabled) { background: #f4efe8; }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }
`

const UtregningSvar = styled.div`
  margin-top: 0.55rem;
  font-size: 0.72rem;
  line-height: 1.5;
  color: #5a5249;

  strong { color: ${({ theme }) => theme.colors.textDark}; }
`

const CheckboxBox = styled.label<{ $checked?: boolean }>`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid ${({ $checked, theme }) => ($checked ? theme.colors.textDark : '#e8e1d7')};
  border-radius: ${({ theme }) => theme.borderRadius.small};
  cursor: pointer;
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.textDark};
  transition: border-color ${({ theme }) => theme.transitions.default};
  margin-bottom: 0.5rem;

  &:last-child {
    margin-bottom: 0;
  }
`

const HiddenCheckbox = styled.input`
  display: none;
`

const CheckMark = styled.span<{ $checked: boolean }>`
  width: 18px;
  height: 18px;
  border: 2px solid ${({ $checked, theme }) => ($checked ? theme.colors.textDark : '#d6ccbe')};
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: ${({ $checked, theme }) => ($checked ? theme.colors.textDark : '#fff')};
  color: #fff;
  font-size: 0.6rem;
  transition: all ${({ theme }) => theme.transitions.default};
`

const DeliveryDetails = styled.div`
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: #faf7f2;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  border: 1px solid #eae3d9;
`

const InputGroup = styled.div`
  margin-bottom: 0.6rem;

  &:last-child {
    margin-bottom: 0;
  }
`

const InputLabel = styled.label`
  display: block;
  font-size: 0.72rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.25rem;
`

const InputWrapper = styled.div`
  position: relative;
`

const SearchIcon = styled.span`
  position: absolute;
  left: 0.5rem;
  top: 50%;
  transform: translateY(-50%);
  color: #b3a797;
  font-size: 0.75rem;
  pointer-events: none;
`

const StyledInput = styled.input<{ $hasIcon?: boolean }>`
  width: 100%;
  padding: 0.45rem 0.6rem;
  padding-left: ${({ $hasIcon }) => ($hasIcon ? '1.8rem' : '0.6rem')};
  border: 2px solid #e8e1d7;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  font-size: 0.78rem;
  color: ${({ theme }) => theme.colors.textDark};
  transition: border-color ${({ theme }) => theme.transitions.default};
  box-sizing: border-box;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.textDark};
  }
`

const InputNote = styled.div`
  font-size: 0.65rem;
  color: #7a6f61;
  margin-top: 0.2rem;
`

const StatusMessage = styled.div<{ $type?: 'success' | 'error' | 'warning' | 'info' }>`
  font-size: 0.7rem;
  margin-top: 0.3rem;
  display: flex;
  align-items: center;
  gap: 0.3rem;
  color: ${({ $type }) => {
    switch ($type) {
      case 'success':
        return '#3f7d52'
      case 'error':
        return '#b3382f'
      case 'warning':
        return '#ff9800'
      case 'info':
        return '#7a6f61'
      default:
        return '#7a6f61'
    }
  }};
`

const WarningBox = styled.div`
  margin-top: 0.4rem;
  padding: 0.4rem 0.6rem;
  background: #f7e8de;
  border: 1px solid #e0895f;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  font-size: 0.7rem;
  color: #a8512c;
  display: flex;
  align-items: center;
  gap: 0.3rem;
`

const PriceSection = styled.div`
  margin-top: 1.5rem;
  border: 3px solid ${({ theme }) => theme.colors.textDark};
  border-radius: ${({ theme }) => theme.borderRadius.medium};
  padding: 1rem;
  text-align: center;
`

const PriceRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.3rem;
`

const PriceTotal = styled.div`
  font-size: 1.3rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textDark};
  margin-top: 0.1rem;
`

const PriceNote = styled.div`
  margin-top: 0.3rem;
  font-size: 0.68rem;
  color: #7a6f61;
`

const PriceTotalLabel = styled.div`
  font-size: 0.75rem;
  font-weight: 500;
  color: #7a6f61;
  margin-bottom: 0.15rem;
`

const AddToBasketButton = styled.button`
  width: 100%;
  padding: 0.85rem 1rem;
  background: ${({ theme }) => theme.colors.textDark};
  color: #fff;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin-top: 1rem;
  transition: transform ${({ theme }) => theme.transitions.default},
    box-shadow ${({ theme }) => theme.transitions.default};

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(60, 42, 28, 0.2);
  }

  &:active {
    transform: translateY(0);
  }
`

const Note = styled.p`
  font-size: 0.65rem;
  color: #7a6f61;
  text-align: center;
  margin-top: 0.75rem;
  margin-bottom: 0;
`

const TooltipWrapper = styled.span`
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

const Toast = styled.div<{ $visible: boolean }>`
  position: fixed;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%) translateY(${({ $visible }) => ($visible ? '0' : '20px')});
  background: ${({ theme }) => theme.colors.success};
  color: #fff;
  padding: 0.75rem 1.5rem;
  border-radius: ${({ theme }) => theme.borderRadius.pill};
  font-size: 0.85rem;
  font-weight: 600;
  box-shadow: 0 4px 16px rgba(60, 42, 28, 0.2);
  z-index: ${({ theme }) => theme.zIndex.modal};
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.3s, transform 0.3s;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 0.4rem;
`

// ── Component ──────────────────────────────────────────────────────

export default function PriceCalculator({ basePrice, config, onDimensionsChange }: PriceCalculatorProps) {
  const { addItem } = useBasketContext()

  // Form state
  const [mounting, setMounting] = useState<'wall' | 'freestanding'>('wall')
  const [angle, setAngle] = useState(22)
  const [width, setWidth] = useState(70)
  const [height, setHeight] = useState(50)
  const [depth, setDepth] = useState(40)
  const [finish, setFinish] = useState('0')
  const [roofType, setRoofType] = useState('0')
  const [quality, setQuality] = useState('0')
  const [deliveryChecked, setDeliveryChecked] = useState(false)
  const [installationChecked, setInstallationChecked] = useState(false)
  const [distance, setDistance] = useState(0)
  const [location, setLocation] = useState('')
  const [locationStatus, setLocationStatus] = useState<{
    type: 'success' | 'error' | 'warning' | 'info'
    message: string
  } | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [showToast, setShowToast] = useState(false)
  // Utregning fra varmepumpens mål (utedel, cm) – tekstfelt, så tomt er lov.
  const [vp, setVp] = useState({ b: '', h: '', d: '' })
  const [klaring, setKlaring] = useState(String(STANDARD_KLARING))
  /** Målene som sist ble hentet fra varmepumpen – brukes i merknaden i forespørselen. */
  const [fraVp, setFraVp] = useState<{ w: number; h: number; d: number; tekst: string } | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncingFromParent = useRef(false)

  // Sync internal state from external config (e.g. visualizer sidebar changes)
  useEffect(() => {
    if (!config) return
    syncingFromParent.current = true
    setWidth(prev => prev !== config.width ? config.width : prev)
    setHeight(prev => prev !== config.height ? config.height : prev)
    setDepth(prev => prev !== config.depth ? config.depth : prev)
    setAngle(prev => prev !== config.angle ? config.angle : prev)
    setMounting(prev => prev !== config.mounting ? config.mounting : prev)
    setFinish(prev => prev !== config.finish ? config.finish : prev)
    setRoofType(prev => prev !== config.roof ? config.roof : prev)
    queueMicrotask(() => { syncingFromParent.current = false })
  }, [config])

  // Notify parent of dimension/option changes (skip when syncing from parent to avoid loop)
  useEffect(() => {
    if (syncingFromParent.current) return
    onDimensionsChange({
      width,
      height,
      depth,
      angle,
      mounting,
      finish,
      roof: roofType,
    })
  }, [width, height, depth, angle, mounting, finish, roofType, onDimensionsChange])

  // Pris etter flatene som kles (front, to sider og tak) – materialer og tid
  // følger flatene, ikke volumet. Volum ga 40 000+ for de største målene.
  // Grunnlag: 450 kr/t uten mva, 6–8 t; minste (70 × 50 × 40) → basePrice.
  const volumeCm3 = width * depth * height
  const flateM2 = (w: number, h: number, d: number) => (w * h + 2 * d * h + w * d) / 10000
  const ekstraM2 = Math.max(0, flateM2(width, height, depth) - flateM2(70, 50, 40))
  let volumeCost = basePrice + ekstraM2 * PRIS_PER_EKSTRA_M2
  if (mounting === 'freestanding') volumeCost *= 1.25
  const behandletM2 = flateM2(width, height, depth) + (mounting === 'freestanding' ? (width * height) / 10000 : 0)
  const overflatePris = (id: string) => {
    const o = OVERFLATE[id as keyof typeof OVERFLATE]
    return o ? Math.round(o.minste + Math.max(0, behandletM2 - flateM2(70, 50, 40)) * o.perEkstraM2) : 0
  }
  const finishCost = overflatePris(finish)
  const roofCost = parseInt(roofType, 10)
  // Forsterket: kraftigere stendere og tettere spiler – ca. 13 % mer.
  const qualityCost = quality === 'volume' ? Math.round(volumeCost * 0.13) : 0
  const deliveryCost = deliveryChecked ? distance * 15 * 2 : 0
  const installationCost = installationChecked ? 1000 : 0

  const priceExclVat = Math.round(
    volumeCost + finishCost + roofCost + qualityCost + deliveryCost + installationCost,
  )
  const vatAmount = Math.round(priceExclVat * (VAT_PERCENTAGE / 100))
  const totalPrice = priceExclVat + vatAmount

  const formatPrice = (price: number) => price.toLocaleString('nb-NO') + ',-'

  // Geocoding with debounce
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

      // Try driving distance with OSRM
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
          // Fallback to straight-line distance
          const straightLine = haversineDistance(
            LILLEHAMMER_LAT,
            LILLEHAMMER_LON,
            toLat,
            toLon,
          )
          const estimated = Math.round(straightLine * 1.3)
          setDistance(estimated)
          setLocationStatus({
            type: 'warning',
            message: `Estimert avstand (luftlinje × 1.3): ${estimated} km`,
          })
        }
      } catch {
        // Fallback to straight-line distance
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

    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
    }

    debounceRef.current = setTimeout(() => {
      geocodeLocation(value)
    }, 1000)
  }

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    }
  }, [])

  // Innvendig mål = utedelen + klaring på begge sider, over og foran.
  const vpTall = { b: Number(vp.b), h: Number(vp.h), d: Number(vp.d) }
  const klaringCm = Math.max(0, Number(klaring) || 0)
  const vpGyldig = vpTall.b > 0 && vpTall.h > 0 && vpTall.d > 0
  const beregnet = vpGyldig
    ? {
        w: Math.ceil(vpTall.b + 2 * klaringCm),
        h: Math.ceil(vpTall.h + klaringCm),
        d: Math.ceil(vpTall.d + klaringCm),
      }
    : null
  const forStor = beregnet
    ? beregnet.w > MAAL.width.max || beregnet.h > MAAL.height.max || beregnet.d > MAAL.depth.max
    : false
  const klem = (v: number, m: { min: number; max: number }) => Math.min(m.max, Math.max(m.min, v))
  // Det som faktisk havner på sliderne (innenfor grensene) – vises også på knappen.
  const brukes = beregnet
    ? { w: klem(beregnet.w, MAAL.width), h: klem(beregnet.h, MAAL.height), d: klem(beregnet.d, MAAL.depth) }
    : null

  const brukVarmepumpeMaal = () => {
    if (!brukes) return
    const { w, h, d } = brukes
    setWidth(w)
    setHeight(h)
    setDepth(d)
    setFraVp({ w, h, d, tekst: `varmepumpe ${vpTall.b} × ${vpTall.h} × ${vpTall.d} cm + ${klaringCm} cm klaring` })
  }
  const fraVpGjelder = fraVp && fraVp.w === width && fraVp.h === height && fraVp.d === depth

  const handleAddToBasket = () => {
    addItem({
      type: 'Varmepumpehus',
      dimensions: { width, height, depth },
      // Samme ord som knappene – ikke den interne id-en («wall»/«freestanding»).
      mounting: mounting === 'wall' ? 'Vegghengt' : 'Frittstående',
      angle: String(angle),
      finish: finishLabel(finish),
      roof: roofLabel(roofType),
      quality: qualityLabel(quality),
      delivery: deliveryChecked ? `${distance} km` : 'Nei',
      installation: installationChecked ? 'Ja' : 'Nei',
      price: formatPrice(totalPrice),
      maalMerknad: fraVpGjelder ? `innvendige mål – regnet fra ${fraVp.tekst}` : 'innvendige mål',
    })

    setShowToast(true)
    setTimeout(() => setShowToast(false), 2000)
  }

  return (
    <CalculatorContainer>
      {/* Mounting type */}
      <ButtonGroup>
        <ButtonGroupBtn $active={mounting === 'wall'} onClick={() => setMounting('wall')}>Vegghengt</ButtonGroupBtn>
        <ButtonGroupBtn $active={mounting === 'freestanding'} onClick={() => setMounting('freestanding')}>Frittstående (+25%)</ButtonGroupBtn>
      </ButtonGroup>

      {/* Roof angle */}
      <SliderGroup>
        <SliderLabel>
          <span>Takvinkel</span>
          <SliderValue>{angle}°</SliderValue>
        </SliderLabel>
        <StyledSlider
          type="range" aria-label="Takvinkel"
          min={0}
          max={45}
          step={1}
          value={angle}
          onChange={(e) => setAngle(parseInt(e.target.value, 10))}
        />
      </SliderGroup>

      {/* Dimensions */}
      <SectionTitle>Innvendig mål</SectionTitle>
      <Utregning>
        <summary><Icon name="faRulerCombined" /> Regn ut fra målene på varmepumpen</summary>
        <UtregningInnhold>
          <p>
            Skriv inn målene på utedelen (med brakett eller stativ). Vi legger til klaring på
            begge sider, over og foran viften.
          </p>
          <MaalFelt>
            <label>
              Bredde
              <input type="number" inputMode="numeric" min={1} placeholder="cm" value={vp.b}
                onChange={(e) => setVp({ ...vp, b: e.target.value })} />
            </label>
            <label>
              Høyde
              <input type="number" inputMode="numeric" min={1} placeholder="cm" value={vp.h}
                onChange={(e) => setVp({ ...vp, h: e.target.value })} />
            </label>
            <label>
              Dybde
              <input type="number" inputMode="numeric" min={1} placeholder="cm" value={vp.d}
                onChange={(e) => setVp({ ...vp, d: e.target.value })} />
            </label>
          </MaalFelt>
          <KlaringRad>
            <span>Klaring (cm)</span>
            <input type="number" inputMode="numeric" min={0} max={50} value={klaring}
              onChange={(e) => setKlaring(e.target.value)} aria-label="Klaring i cm" />
          </KlaringRad>
          <BrukMaal type="button" disabled={!beregnet} onClick={brukVarmepumpeMaal}>
            {brukes
              ? `${forStor ? 'Bruk største mål' : 'Bruk'} ${brukes.w} × ${brukes.h} × ${brukes.d} cm`
              : 'Fyll inn alle tre målene'}
          </BrukMaal>
          <UtregningSvar aria-live="polite">
            {forStor ? (
              <>Målene blir større enn kalkulatoren går (200 × 200 × 150 cm). <strong>Send forespørselen likevel</strong> og skriv målene i feltet for tilleggsinformasjon, så lager vi et eget tilbud.</>
            ) : fraVpGjelder ? (
              <>Målene er lagt inn. Sjekk monteringsanvisningen for varmepumpen – den kan kreve mer klaring.</>
            ) : (
              <>Sjekk monteringsanvisningen for varmepumpen – den kan kreve mer klaring enn {STANDARD_KLARING} cm.</>
            )}
          </UtregningSvar>
        </UtregningInnhold>
      </Utregning>
      <SliderGroup>
        <SliderLabel>
          <span>Bredde</span>
          <SliderValue>{width} cm</SliderValue>
        </SliderLabel>
        <StyledSlider
          type="range" aria-label="Bredde"
          min={70}
          max={200}
          step={1}
          value={width}
          onChange={(e) => setWidth(parseInt(e.target.value, 10))}
        />
      </SliderGroup>
      <SliderGroup>
        <SliderLabel>
          <span>Høyde</span>
          <SliderValue>{height} cm</SliderValue>
        </SliderLabel>
        <StyledSlider
          type="range" aria-label="Høyde"
          min={50}
          max={200}
          step={1}
          value={height}
          onChange={(e) => setHeight(parseInt(e.target.value, 10))}
        />
      </SliderGroup>
      <SliderGroup>
        <SliderLabel>
          <span>Dybde</span>
          <SliderValue>{depth} cm</SliderValue>
        </SliderLabel>
        <StyledSlider
          type="range" aria-label="Dybde"
          min={40}
          max={150}
          step={1}
          value={depth}
          onChange={(e) => setDepth(parseInt(e.target.value, 10))}
        />
      </SliderGroup>
      <VolumeDisplay>
        Volum: {(volumeCm3 / 1000000).toFixed(3)} m³
      </VolumeDisplay>

      {/* Surface finish */}
      <SectionTitle>Overflatebehandling</SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={finish === '0'} onClick={() => setFinish('0')}>Ubehandlet</ButtonGroupBtn>
        <ButtonGroupBtn $active={finish === '800'} onClick={() => setFinish('800')}>
          Grunnet<small>+{formatPrice(overflatePris('800'))}</small>
        </ButtonGroupBtn>
        <ButtonGroupBtn $active={finish === '1500'} onClick={() => setFinish('1500')}>
          Grunnet og malt<small>+{formatPrice(overflatePris('1500'))}</small>
        </ButtonGroupBtn>
      </ButtonGroup>

      {/* Roof type */}
      <SectionTitle>Taktype</SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={roofType === '0'} onClick={() => setRoofType('0')}>Panel</ButtonGroupBtn>
        <ButtonGroupBtn $active={roofType === '300'} onClick={() => setRoofType('300')}>Takpapp</ButtonGroupBtn>
        <ButtonGroupBtn $active={roofType === '500'} onClick={() => setRoofType('500')}>Impregnert</ButtonGroupBtn>
      </ButtonGroup>

      {/* Quality */}
      <SectionTitle>
        Kvalitet
        <TooltipWrapper>
          <Icon name="faInfoCircle" />
          <TooltipContent>
            Forsterket utførelse bruker tykkere materialer. Pris avhenger av størrelse.
          </TooltipContent>
        </TooltipWrapper>
      </SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={quality === '0'} onClick={() => setQuality('0')}>Standard</ButtonGroupBtn>
        <ButtonGroupBtn $active={quality === 'volume'} onClick={() => setQuality('volume')}>Forsterket</ButtonGroupBtn>
      </ButtonGroup>

      {/* Additional services */}
      <SectionTitle>Tilleggstjenester</SectionTitle>

      <CheckboxBox $checked={deliveryChecked}>
        <HiddenCheckbox
          type="checkbox"
          checked={deliveryChecked}
          onChange={(e) => setDeliveryChecked(e.target.checked)}
        />
        <CheckMark $checked={deliveryChecked}>
          {deliveryChecked && <Icon name="faCheck" />}
        </CheckMark>
        Levering
      </CheckboxBox>

      {deliveryChecked && (
        <DeliveryDetails>
          <InputGroup>
            <InputLabel>Sted / postnummer</InputLabel>
            <InputWrapper>
              <SearchIcon>
                {isSearching ? (
                  <Icon name="faSpinner" spin />
                ) : (
                  <Icon name="faSearch" />
                )}
              </SearchIcon>
              <StyledInput
                $hasIcon
                type="text"
                placeholder="Søk etter sted..."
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
            <InputLabel>Avstand fra Lillehammer (km)</InputLabel>
            <StyledInput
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

      <CheckboxBox $checked={installationChecked}>
        <HiddenCheckbox
          type="checkbox"
          checked={installationChecked}
          onChange={(e) => setInstallationChecked(e.target.checked)}
        />
        <CheckMark $checked={installationChecked}>
          {installationChecked && <Icon name="faCheck" />}
        </CheckMark>
        Montering (+1 000,-)
      </CheckboxBox>

      {/* Price display */}
      <PriceSection>
        {VAT_PERCENTAGE > 0 && (
          <>
            <PriceRow>
              <span>Pris eks. mva</span>
              <span>{formatPrice(priceExclVat)}</span>
            </PriceRow>
            <PriceRow>
              <span>Mva ({VAT_PERCENTAGE} %)</span>
              <span>{formatPrice(vatAmount)}</span>
            </PriceRow>
          </>
        )}
        <PriceTotalLabel>Estimert pris</PriceTotalLabel>
        <PriceTotal>{formatPrice(totalPrice)}</PriceTotal>
        {VAT_PERCENTAGE === 0 && <PriceNote>Ingen mva – Minio er ikke mva-registrert.</PriceNote>}
      </PriceSection>

      {/* Add to basket */}
      <AddToBasketButton onClick={handleAddToBasket}>
        <Icon name="faPaperPlane" />
        Legg til i forespørsel
      </AddToBasketButton>

      <Note>* Dette er et estimat. Kontakt oss for eksakt tilbud.</Note>

      {/* Toast notification */}
      <Toast $visible={showToast}>
        <Icon name="faCheck" />
        Lagt til i forespørselen!
      </Toast>
    </CalculatorContainer>
  )
}

// ── Helper functions ───────────────────────────────────────────────

function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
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

function finishLabel(value: string): string {
  switch (value) {
    case '800':
      return 'Grunnet'
    case '1500':
      return 'Grunnet og malt'
    default:
      return 'Ubehandlet'
  }
}

function roofLabel(value: string): string {
  switch (value) {
    case '300':
      return 'Takpapp'
    case '500':
      return 'Impregnert tak'
    default:
      return 'Panel tak'
  }
}

function qualityLabel(value: string): string {
  switch (value) {
    case 'volume':
      return 'Forsterket utførelse'
    default:
      return 'Standard utførelse'
  }
}
