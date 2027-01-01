import { useState, useEffect, useCallback, useRef } from 'react'
import { malingTilbys } from '../../../data/sesong'
import MalingNotis from '../../shared/MalingNotis'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { useBasketContext } from '../../../context/BasketContext'
import BestillLinje from '../../shared/konfigurator/BestillLinje'
import MaalSlider from '../../shared/konfigurator/MaalSlider'
import {
  CalculatorContainer, SectionTitle, ButtonGroup, ButtonGroupBtn, VolumeDisplay, CheckboxBox, HiddenCheckbox, CheckMark, DeliveryDetails, InputGroup, InputLabel, InputWrapper, SearchIcon, StyledInput, InputNote, StatusMessage, WarningBox, PriceSection, PriceRow, Note,
} from '../../shared/konfigurator/felter'
import { company } from '../../../data/company'
import type { VisualizerConfig } from './ThreeVisualizer'
import {
  VPH_MINSTE, VPH_MONTERING, VPH_OVERFLATE_NAVN, VPH_TAK,
  vphOverflatePris, vphPris, type VphOverflate, type VphTak, type VphValg,
} from '../../../utils/varmepumpehusPris'

type VarmepumpehusConfig = VisualizerConfig

interface PriceCalculatorProps {
  basePrice: number
  /** Valgene eies av siden – én kilde for kalkulatoren og 3D-visningen. */
  config: VarmepumpehusConfig
  onDimensionsChange: (dims: VarmepumpehusConfig) => void
}

/** Minio er ikke mva-registrert – blir det endret, vises mva som egen linje igjen. */
const VAT_PERCENTAGE = company.mvaRegistered ? 25 : 0
/** Grensene på målsliderne (innvendige mål, cm). */
const MAAL = {
  width: { min: VPH_MINSTE.bredde, max: 200 },
  height: { min: VPH_MINSTE.hoyde, max: 200 },
  depth: { min: VPH_MINSTE.dybde, max: 150 },
} as const
/** Standard klaring rundt utedelen når kunden regner fra varmepumpens mål (cm). */
const STANDARD_KLARING = 15
const LILLEHAMMER_LAT = 61.1153
const LILLEHAMMER_LON = 10.4662

// ── Styled components ──────────────────────────────────────────────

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

// ── Component ──────────────────────────────────────────────────────

export default function PriceCalculator({ basePrice, config, onDimensionsChange }: PriceCalculatorProps) {
  const { addItem } = useBasketContext()

  // Form state
  // Valgene leses rett fra siden (ingen egen kopi å synkronisere): ett trekk
  // i en slider gir én oppdatering og én ny modell.
  const { angle, width, height, depth, finish, roof: roofType, quality } = config
  const sett = (p: Partial<VarmepumpehusConfig>) => onDimensionsChange({ ...config, ...p })
  const setAngle = (v: number) => sett({ angle: v })
  const setWidth = (v: number) => sett({ width: v })
  const setHeight = (v: number) => sett({ height: v })
  const setDepth = (v: number) => sett({ depth: v })
  const setFinish = (v: VphOverflate) => sett({ finish: v })
  const setRoofType = (v: VphTak) => sett({ roof: v })
  const setQuality = (v: VarmepumpehusConfig['quality']) => sett({ quality: v })
  const [deliveryChecked, setDeliveryChecked] = useState(false)
  const [installationChecked, setInstallationChecked] = useState(false)
  const [distance, setDistance] = useState(0)
  const [location, setLocation] = useState('')
  const [locationStatus, setLocationStatus] = useState<{
    type: 'success' | 'error' | 'warning' | 'info'
    message: string
  } | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  // Utregning fra varmepumpens mål (utedel, cm) – tekstfelt, så tomt er lov.
  const [vp, setVp] = useState({ b: '', h: '', d: '' })
  const [klaring, setKlaring] = useState(String(STANDARD_KLARING))
  /** Målene som sist ble hentet fra varmepumpen – brukes i merknaden i forespørselen. */
  const [fraVp, setFraVp] = useState<{ w: number; h: number; d: number; tekst: string } | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Samme prisformel som «Forespør om bygging» i designverktøyet – se
  // utils/varmepumpehusPris.ts.
  const volumeCm3 = width * depth * height
  const valg: VphValg = {
    bredde: width,
    hoyde: height,
    dybde: depth,
    forsterket: quality === 'forsterket',
    tak: roofType,
    overflate: finish,
  }
  const overflatePris = (o: VphOverflate) => vphOverflatePris(valg, o)
  const deliveryCost = deliveryChecked ? distance * 15 * 2 : 0
  const installationCost = installationChecked ? VPH_MONTERING : 0

  const priceExclVat = vphPris(valg, basePrice) + deliveryCost + installationCost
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
    sett({ width: w, height: h, depth: d })
    setFraVp({ w, h, d, tekst: `varmepumpe ${vpTall.b} × ${vpTall.h} × ${vpTall.d} cm + ${klaringCm} cm klaring` })
  }
  const fraVpGjelder = fraVp && fraVp.w === width && fraVp.h === height && fraVp.d === depth

  const handleAddToBasket = () => {
    addItem({
      type: 'Varmepumpehus',
      dimensions: { width, height, depth },
      mounting: 'Vegghengt',
      angle: String(angle),
      finish: VPH_OVERFLATE_NAVN[finish],
      roof: `${VPH_TAK[roofType].navn} (tak)`,
      quality: quality === 'forsterket' ? 'Forsterket utførelse' : 'Standard utførelse',
      delivery: deliveryChecked ? `${distance} km` : 'Nei',
      installation: installationChecked ? 'Ja' : 'Nei',
      price: formatPrice(totalPrice),
      maalMerknad: fraVpGjelder ? `innvendige mål – regnet fra ${fraVp.tekst}` : 'innvendige mål',
    })
  }

  return (
    <CalculatorContainer>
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
      <MaalSlider navn="Bredde" verdi={width} min={70} max={200} onEndre={setWidth} />
      <MaalSlider navn="Høyde" verdi={height} min={50} max={200} onEndre={setHeight} />
      <MaalSlider navn="Dybde" verdi={depth} min={40} max={150} onEndre={setDepth} />
      <VolumeDisplay>
        Volum: {(volumeCm3 / 1000000).toFixed(3)} m³
      </VolumeDisplay>

      {/* Surface finish */}
      <SectionTitle>Overflatebehandling</SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={finish === 'ubehandlet'} onClick={() => setFinish('ubehandlet')}>Ubehandlet</ButtonGroupBtn>
        <ButtonGroupBtn $active={finish === 'grunnet'} disabled={!malingTilbys()} onClick={() => setFinish('grunnet')}>
          Grunnet<small>+{formatPrice(overflatePris('grunnet'))}</small>
        </ButtonGroupBtn>
        <ButtonGroupBtn $active={finish === 'malt'} disabled={!malingTilbys()} onClick={() => setFinish('malt')}>
          Grunnet og malt<small>+{formatPrice(overflatePris('malt'))}</small>
        </ButtonGroupBtn>
      </ButtonGroup>
      <MalingNotis />

      {/* Roof type */}
      <SectionTitle>Tak</SectionTitle>
      <MaalSlider navn="Takvinkel" verdi={angle} min={0} max={45} enhet="°" onEndre={setAngle} />
      <ButtonGroup>
        {(Object.keys(VPH_TAK) as VphTak[]).map((t) => (
          <ButtonGroupBtn key={t} $active={roofType === t} onClick={() => setRoofType(t)}>
            {VPH_TAK[t].navn}
            {VPH_TAK[t].tillegg > 0 && <small>+{formatPrice(VPH_TAK[t].tillegg)}</small>}
          </ButtonGroupBtn>
        ))}
      </ButtonGroup>

      {/* Quality */}
      <SectionTitle>
        Kvalitet
        <TooltipWrapper>
          <Icon name="faInfoCircle" />
          <TooltipContent>
            Forsterket: hele huset i kraftigere 36×48 lekt i stedet for 23×48. Anbefalt der snø og is faller fra hustaket.
          </TooltipContent>
        </TooltipWrapper>
      </SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={quality === 'standard'} onClick={() => setQuality('standard')}>Standard</ButtonGroupBtn>
        <ButtonGroupBtn $active={quality === 'forsterket'} onClick={() => setQuality('forsterket')}>Forsterket</ButtonGroupBtn>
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
            <InputLabel htmlFor="levering-sted">Sted eller postnummer</InputLabel>
            <InputWrapper>
              <SearchIcon>
                {isSearching ? (
                  <Icon name="faSpinner" spin />
                ) : (
                  <Icon name="faSearch" />
                )}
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

      <CheckboxBox $checked={installationChecked}>
        <HiddenCheckbox
          type="checkbox"
          checked={installationChecked}
          onChange={(e) => setInstallationChecked(e.target.checked)}
        />
        <CheckMark $checked={installationChecked}>
          {installationChecked && <Icon name="faCheck" />}
        </CheckMark>
        Montering (+{formatPrice(VPH_MONTERING)})
      </CheckboxBox>

      {/* Price display */}
      {VAT_PERCENTAGE > 0 && (
        <PriceSection>
          <PriceRow>
            <span>Pris eks. mva</span>
            <span>{formatPrice(priceExclVat)}</span>
          </PriceRow>
          <PriceRow>
            <span>Mva ({VAT_PERCENTAGE} %)</span>
            <span>{formatPrice(vatAmount)}</span>
          </PriceRow>
        </PriceSection>
      )}

      <BestillLinje
        pris={formatPrice(totalPrice)}
        detalj={deliveryCost > 0 ? `inkl. levering ${formatPrice(deliveryCost)}` : undefined}
        onLeggTil={handleAddToBasket}
      />

      <Note>
        Prisen er et estimat. Du får et endelig tilbud før noe er bestemt.
        {VAT_PERCENTAGE === 0 && ' Ingen mva – Minio er ikke mva-registrert.'}
      </Note>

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
