import { useState, useEffect, useRef } from 'react'
import { malingTilbys } from '../../data/sesong'
import MalingNotis from './MalingNotis'
import styled from 'styled-components'
import Icon from './Icon'
import { useBasketContext } from '../../context/BasketContext'
import type { AnimalHouseConfig } from './AnimalHouseVisualizer'
import { beregnKjoreavstand, LEVERING_KR_PER_KM, LEVERING_MAKS_KM, type AvstandResultat } from '../../utils/leveringsavstand'

type Finish = AnimalHouseConfig['finish']
type Roof = AnimalHouseConfig['roof']

export interface DimRange {
  min: number
  max: number
}

export interface AnimalHousePricingProps {
  /** Vises i forespørselen/kurven. */
  type: string
  basePrice: number
  width: DimRange
  depth: DimRange
  height: DimRange
  /** kr per cm³ over minste volum. */
  volumeCostFactor: number
  /**
   * Pris etter overflate i stedet for volum: kr per m² vegg, gulv, tak og gavl
   * over minste størrelse. Materialer og arbeid følger flatene, ikke volumet.
   */
  arealKrPerM2?: number
  finishPrices: { primed: number; painted: number }
  roofPrices: { felt: number }
  /** Kattehus: vis stolpehøyde-slider. */
  showPole?: boolean
  pole?: DimRange
  polePricePerCm?: number
  /** Hundehus: vis takvinkel-slider (grader). */
  roofPitch?: DimRange & { standard: number }
  /** Kattehus: rampe som tilvalg – fast pris + pris per cm stolpehøyde over minste. */
  rampe?: { pris: number; perCmStolpe: number }
  /** Kattehus: sisal-klorestolpe som tilvalg. */
  klorestolpe?: { pris: number }
  /** Ferdige innvendige mål (f.eks. fra en størrelsesvelger). Nytt objekt → slidere settes. */
  preset?: { width: number; depth: number; height: number }
  onConfigChange: (cfg: AnimalHouseConfig) => void
}

const Container = styled.div`
  padding: 0;
`

const SectionTitle = styled.h3`
  font-size: 0.85rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDark};
  margin: 1.25rem 0 0.5rem 0;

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
  background: ${({ $active }) => ($active ? '#2e2a26' : '#fff')};
  color: ${({ $active }) => ($active ? '#fff' : '#5a5249')};
  cursor: pointer;
  transition: all 0.15s;
  font-weight: ${({ $active }) => ($active ? '600' : '400')};
  white-space: nowrap;

  &:not(:last-child) {
    border-right: 1px solid #e8e1d7;
  }

  &:hover {
    background: ${({ $active }) => ($active ? '#2e2a26' : '#f4efe8')};
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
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

const Hint = styled.p`
  font-size: 0.72rem;
  line-height: 1.45;
  color: #7a6f61;
  margin: 0 0 0.5rem;
`

const VolumeDisplay = styled.div`
  text-align: center;
  font-size: 0.75rem;
  color: #7a6f61;
  margin-top: 0.25rem;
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
  transition: border-color 0.15s ease;

  &:has(input:focus-visible) { outline: 2px solid ${({ theme }) => theme.colors.focus}; outline-offset: 2px; }

  small { margin-left: auto; font-size: 0.7rem; color: #7a6f61; }
`

const TilvalgListe = styled.div`
  display: grid;
  gap: 0.5rem;
`

const HiddenCheckbox = styled.input`
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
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
`

const DeliveryDetails = styled.div`
  margin-top: 0.5rem;
  padding: 0.75rem;
  background: #faf7f2;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  border: 1px solid #eae3d9;
  display: grid;
  gap: 0.75rem;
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
  left: 0.55rem;
  top: 50%;
  transform: translateY(-50%);
  color: #b3a797;
  font-size: 0.75rem;
  pointer-events: none;
`

const StyledInput = styled.input<{ $hasIcon?: boolean }>`
  width: 100%;
  padding: 0.5rem 0.6rem;
  padding-left: ${({ $hasIcon }) => ($hasIcon ? '1.85rem' : '0.6rem')};
  border: 2px solid #e8e1d7;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  font-size: 0.8rem;
  color: ${({ theme }) => theme.colors.textDark};
  box-sizing: border-box;
  background: #fff;

  &:focus { outline: none; border-color: ${({ theme }) => theme.colors.textDark}; }
`

const InputNote = styled.div`
  font-size: 0.65rem;
  color: #7a6f61;
  margin-top: 0.2rem;
`

const StatusMessage = styled.div<{ $type: AvstandResultat['type'] }>`
  font-size: 0.7rem;
  margin-top: 0.3rem;
  display: flex;
  align-items: center;
  gap: 0.3rem;
  color: ${({ $type }) => ($type === 'success' ? '#3f7d52' : $type === 'warning' ? '#b07c1d' : '#b3382f')};
`

const WarningBox = styled.div`
  padding: 0.45rem 0.6rem;
  background: #f7e8de;
  border: 1px solid #e0895f;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  font-size: 0.7rem;
  color: #a8512c;
  display: flex;
  align-items: center;
  gap: 0.35rem;
`

const PriceLine = styled.div`
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: #7a6f61;
  margin-top: 0.6rem;
  padding-top: 0.6rem;
  border-top: 1px solid #ece5db;
`

const PriceSection = styled.div`
  margin-top: 1.5rem;
  border: 3px solid ${({ theme }) => theme.colors.textDark};
  border-radius: ${({ theme }) => theme.borderRadius.medium};
  padding: 1rem;
  text-align: center;
`

const PriceTotalLabel = styled.div`
  font-size: 0.75rem;
  font-weight: 500;
  color: #7a6f61;
  margin-bottom: 0.15rem;
`

const PriceTotal = styled.div`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textDark};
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
  transition: transform 0.2s ease, box-shadow 0.2s ease;

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(60, 42, 28, 0.2);
  }
`

const Note = styled.p`
  font-size: 0.65rem;
  color: #7a6f61;
  text-align: center;
  margin-top: 0.75rem;
  margin-bottom: 0;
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

const FINISH_LABEL: Record<Finish, string> = {
  natural: 'Ubehandlet',
  primed: 'Grunnet',
  painted: 'Grunnet og malt',
}

const ROOF_LABEL: Record<Roof, string> = {
  panel: 'Panel',
  felt: 'Takpapp',
}

/**
 * Omtrentlig overflate i m² (innvendige mål i cm): vegger, gulv, gavltrekanter
 * og takflater med utstikk (5 cm på sidene, 11 cm på gavlene – som modellen).
 */
function overflateM2(b: number, d: number, h: number, vinkelGrader: number) {
  const v = (vinkelGrader * Math.PI) / 180
  const vegger = 2 * (b + d) * h
  const gulv = b * d
  const tak = ((b + 10) / Math.cos(v)) * (d + 22)
  const gavler = b * ((b / 2) * Math.tan(v))
  return (vegger + gulv + tak + gavler) / 10000
}

export default function AnimalHousePriceCalculator(props: AnimalHousePricingProps) {
  const {
    type, basePrice, width: wR, depth: dR, height: hR,
    volumeCostFactor, arealKrPerM2, finishPrices, roofPrices,
    showPole, pole, polePricePerCm = 0, roofPitch, preset, onConfigChange,
    rampe: rampeTilvalg, klorestolpe: kloreTilvalg,
  } = props
  const { addItem } = useBasketContext()

  const [width, setWidth] = useState(preset?.width ?? wR.min)
  const [depth, setDepth] = useState(preset?.depth ?? dR.min)
  const [height, setHeight] = useState(preset?.height ?? hR.min)

  // Døråpning (hundehus). Grensene følger huset: karm og overligger skal få plass.
  const medDor = !showPole
  const dorStandard = (bredde: number, hoyde: number) => ({
    b: Math.round(Math.min(bredde * 0.46, 50)),
    h: Math.round(Math.min(hoyde * 0.74, 62)),
  })
  const [dorB, setDorB] = useState(() => dorStandard(preset?.width ?? wR.min, preset?.height ?? hR.min).b)
  const [dorH, setDorH] = useState(() => dorStandard(preset?.width ?? wR.min, preset?.height ?? hR.min).h)
  const DOR_MIN_B = 18
  const DOR_MIN_H = 25
  const dorMaksB = Math.max(DOR_MIN_B, width - 16)
  const dorMaksH = Math.max(DOR_MIN_H, height - 7)
  // Krymper huset, krymper åpningen med – ellers beholdes kundens valg.
  const dorBredde = Math.min(Math.max(dorB, DOR_MIN_B), dorMaksB)
  const dorHoyde = Math.min(Math.max(dorH, DOR_MIN_H), dorMaksH)

  // Nytt preset-objekt → sett målene (justering under render, ikke i en effect).
  const [forrigePreset, setForrigePreset] = useState(preset)
  if (preset !== forrigePreset) {
    setForrigePreset(preset)
    if (preset) {
      setWidth(preset.width)
      setDepth(preset.depth)
      setHeight(preset.height)
      const std = dorStandard(preset.width, preset.height)
      setDorB(std.b)
      setDorH(std.h)
    }
  }
  const [finish, setFinish] = useState<Finish>('natural')
  const [roof, setRoof] = useState<Roof>('panel')
  const [poleHeight, setPoleHeight] = useState(pole?.min ?? 0)
  const [pitch, setPitch] = useState(roofPitch?.standard ?? 0)
  // Boolsk, ikke objektet: `roofPitch` er en ny literal ved hver render, og
  // som avhengighet ville den gitt en evig løkke med onConfigChange.
  const medTakvinkel = !!roofPitch
  const [showToast, setShowToast] = useState(false)
  const [medRampe, setMedRampe] = useState(false)
  const [medKlore, setMedKlore] = useState(false)

  // Levering: kjøreavstand fra Lillehammer, samme modell som de andre produktene.
  const [levering, setLevering] = useState(false)
  const [sted, setSted] = useState('')
  const [km, setKm] = useState(0)
  const [sokStatus, setSokStatus] = useState<AvstandResultat | null>(null)
  const [soker, setSoker] = useState(false)
  const sokTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sokNr = useRef(0)
  useEffect(() => () => { if (sokTimer.current) clearTimeout(sokTimer.current) }, [])

  const endreSted = (verdi: string) => {
    setSted(verdi)
    if (sokTimer.current) clearTimeout(sokTimer.current)
    if (!verdi.trim()) { setSokStatus(null); setSoker(false); return }
    sokTimer.current = setTimeout(async () => {
      const nr = ++sokNr.current
      setSoker(true)
      const svar = await beregnKjoreavstand(verdi)
      if (nr !== sokNr.current) return // et nyere søk er på vei
      setSoker(false)
      setSokStatus(svar)
      if (svar && svar.type !== 'error') setKm(svar.distanceKm)
    }, 800)
  }
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  useEffect(() => {
    onConfigChange({
      width, depth, height, roof, finish, entrance: showPole ? 'hole' : 'door',
      poleHeight: showPole ? poleHeight : undefined,
      roofPitch: medTakvinkel ? pitch : undefined,
      doorWidth: medDor ? dorBredde : undefined,
      doorHeight: medDor ? dorHoyde : undefined,
      rampe: medRampe,
      klorestolpe: medKlore,
    })
  }, [width, depth, height, roof, finish, poleHeight, showPole, pitch, medTakvinkel, medDor, dorBredde, dorHoyde, medRampe, medKlore, onConfigChange])

  const baseVolume = wR.min * dR.min * hR.min
  const volumeCm3 = width * depth * height
  const additional = Math.max(0, volumeCm3 - baseVolume)
  const vinkelStd = roofPitch?.standard ?? 40
  const volumeCost = arealKrPerM2
    ? basePrice + Math.max(0, overflateM2(width, depth, height, medTakvinkel ? pitch : vinkelStd) - overflateM2(wR.min, dR.min, hR.min, vinkelStd)) * arealKrPerM2
    : basePrice + additional * volumeCostFactor
  const finishCost = finish === 'primed' ? finishPrices.primed : finish === 'painted' ? finishPrices.painted : 0
  const roofCost = roof === 'felt' ? roofPrices.felt : 0
  const poleCost = showPole && pole ? (poleHeight - pole.min) * polePricePerCm : 0
  // Rampen blir lengre jo høyere huset står.
  const rampePris = rampeTilvalg ? rampeTilvalg.pris + Math.max(0, poleHeight - (pole?.min ?? 0)) * rampeTilvalg.perCmStolpe : 0
  const klorePris = kloreTilvalg?.pris ?? 0
  const tilvalgCost = (medRampe ? rampePris : 0) + (medKlore ? klorePris : 0)
  const forLangt = levering && km > LEVERING_MAKS_KM
  const leveringCost = levering && !forLangt ? km * LEVERING_KR_PER_KM : 0
  const totalPrice = Math.round(volumeCost + finishCost + roofCost + poleCost + tilvalgCost + leveringCost)

  const formatPrice = (price: number) => price.toLocaleString('nb-NO') + ',-'

  const stedNavn = sokStatus?.type !== 'error' && sokStatus?.navn ? ` (${sokStatus.navn})` : ''
  const leveringTekst = !levering
    ? 'Nei'
    : km <= 0
      ? 'Ja – sted ikke oppgitt, pris avtales'
      : forLangt
        ? `Ja – ${km} km${stedNavn}, pris avtales`
        : `Ja – ${km} km${stedNavn}, ${formatPrice(leveringCost)}`

  const handleAddToBasket = () => {
    addItem({
      type,
      dimensions: { width, height, depth },
      maalMerknad: 'innvendige mål',
      finish: FINISH_LABEL[finish],
      roof: ROOF_LABEL[roof],
      ...(roofPitch ? { angle: String(pitch) } : {}),
      ...(showPole ? { size: `Stolpehøyde ${poleHeight} cm` } : {}),
      ...(medDor ? { aapning: `Bredde ${dorBredde} × Høyde ${dorHoyde} cm` } : {}),
      ...(medRampe || medKlore
        ? { complexity: [
            medRampe && `Rampe med trinnlister (${formatPrice(rampePris)})`,
            medKlore && `Klorestolpe i sisal (${formatPrice(klorePris)})`,
          ].filter(Boolean).join(', ') }
        : {}),
      delivery: leveringTekst,
      // Leveringen ligger i stykkprisen – flere stk på samme tur skal ikke gange den opp.
      ...(levering ? { lockQuantity: true } : {}),
      price: formatPrice(totalPrice),
    })
    setShowToast(true)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setShowToast(false), 2000)
  }


  return (
    <Container>
      <SectionTitle>Innvendig mål</SectionTitle>
      <SliderGroup>
        <SliderLabel><span>Bredde</span><SliderValue>{width} cm</SliderValue></SliderLabel>
        <StyledSlider type="range" aria-label="Bredde" min={wR.min} max={wR.max} step={1} value={width}
          onChange={(e) => setWidth(parseInt(e.target.value, 10))} />
      </SliderGroup>
      <SliderGroup>
        <SliderLabel><span>Dybde</span><SliderValue>{depth} cm</SliderValue></SliderLabel>
        <StyledSlider type="range" aria-label="Dybde" min={dR.min} max={dR.max} step={1} value={depth}
          onChange={(e) => setDepth(parseInt(e.target.value, 10))} />
      </SliderGroup>
      <SliderGroup>
        <SliderLabel><span>Høyde</span><SliderValue>{height} cm</SliderValue></SliderLabel>
        <StyledSlider type="range" aria-label="Høyde" min={hR.min} max={hR.max} step={1} value={height}
          onChange={(e) => setHeight(parseInt(e.target.value, 10))} />
      </SliderGroup>
      <VolumeDisplay>Volum: {(volumeCm3 / 1000000).toFixed(3)} m³</VolumeDisplay>

      {medDor && (
        <>
          <SectionTitle>Inngang</SectionTitle>
          <SliderGroup>
            <SliderLabel><span>Bredde på åpningen</span><SliderValue>{dorBredde} cm</SliderValue></SliderLabel>
            <StyledSlider type="range" aria-label="Bredde på åpningen" min={DOR_MIN_B} max={dorMaksB} step={1} value={dorBredde}
              onChange={(e) => setDorB(parseInt(e.target.value, 10))} />
          </SliderGroup>
          <SliderGroup>
            <SliderLabel><span>Høyde på åpningen</span><SliderValue>{dorHoyde} cm</SliderValue></SliderLabel>
            <StyledSlider type="range" aria-label="Høyde på åpningen" min={DOR_MIN_H} max={dorMaksH} step={1} value={dorHoyde}
              onChange={(e) => setDorH(parseInt(e.target.value, 10))} />
          </SliderGroup>
          <Hint>Åpningen bør være litt høyere enn hundens skulderhøyde, og så bred at den kommer lett inn.</Hint>
        </>
      )}

      {showPole && pole && (
        <>
          <SectionTitle>Stolpehøyde</SectionTitle>
          <SliderGroup>
            <SliderLabel><span>Høyde til gulv</span><SliderValue>{poleHeight} cm</SliderValue></SliderLabel>
            <StyledSlider type="range" aria-label="Høyde til gulv" min={pole.min} max={pole.max} step={1} value={poleHeight}
              onChange={(e) => setPoleHeight(parseInt(e.target.value, 10))} />
          </SliderGroup>
        </>
      )}

      <SectionTitle>Overflatebehandling</SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={finish === 'natural'} onClick={() => setFinish('natural')}>Ubehandlet</ButtonGroupBtn>
        <ButtonGroupBtn $active={finish === 'primed'} disabled={!malingTilbys()} onClick={() => setFinish('primed')}>Grunnet</ButtonGroupBtn>
        <ButtonGroupBtn $active={finish === 'painted'} disabled={!malingTilbys()} onClick={() => setFinish('painted')}>Grunnet og malt</ButtonGroupBtn>
      </ButtonGroup>
      <MalingNotis />

      {roofPitch && (
        <>
          <SectionTitle>Tak</SectionTitle>
          <SliderGroup>
            <SliderLabel><span>Takvinkel</span><SliderValue>{pitch}°</SliderValue></SliderLabel>
            <StyledSlider type="range" aria-label="Takvinkel" min={roofPitch.min} max={roofPitch.max} step={1} value={pitch}
              onChange={(e) => setPitch(parseInt(e.target.value, 10))} />
          </SliderGroup>
        </>
      )}

      <SectionTitle>Taktype</SectionTitle>
      <ButtonGroup>
        <ButtonGroupBtn $active={roof === 'panel'} onClick={() => setRoof('panel')}>Panel</ButtonGroupBtn>
        <ButtonGroupBtn $active={roof === 'felt'} onClick={() => setRoof('felt')}>Takpapp</ButtonGroupBtn>
      </ButtonGroup>

      {(rampeTilvalg || kloreTilvalg) && (
        <>
          <SectionTitle>Tilvalg</SectionTitle>
          <TilvalgListe>
            {rampeTilvalg && (
              <CheckboxBox $checked={medRampe}>
                <HiddenCheckbox type="checkbox" checked={medRampe} onChange={(e) => setMedRampe(e.target.checked)} />
                <CheckMark $checked={medRampe} aria-hidden="true">{medRampe && <Icon name="faCheck" />}</CheckMark>
                Rampe med trinnlister
                <small>+{formatPrice(rampePris)}</small>
              </CheckboxBox>
            )}
            {kloreTilvalg && (
              <CheckboxBox $checked={medKlore}>
                <HiddenCheckbox type="checkbox" checked={medKlore} onChange={(e) => setMedKlore(e.target.checked)} />
                <CheckMark $checked={medKlore} aria-hidden="true">{medKlore && <Icon name="faCheck" />}</CheckMark>
                Klorestolpe i sisal
                <small>+{formatPrice(klorePris)}</small>
              </CheckboxBox>
            )}
          </TilvalgListe>
        </>
      )}

      <SectionTitle>Tilkjøring</SectionTitle>
      <CheckboxBox $checked={levering}>
        <HiddenCheckbox type="checkbox" checked={levering} onChange={(e) => setLevering(e.target.checked)} />
        <CheckMark $checked={levering} aria-hidden="true">{levering && <Icon name="faCheck" />}</CheckMark>
        Levering til døra
        <small>{LEVERING_KR_PER_KM} kr/km</small>
      </CheckboxBox>

      {levering && (
        <DeliveryDetails>
          <div>
            <InputLabel htmlFor="dyrehus-sted">Sted eller postnummer</InputLabel>
            <InputWrapper>
              <SearchIcon>{soker ? <Icon name="faSpinner" spin /> : <Icon name="faSearch" />}</SearchIcon>
              <StyledInput id="dyrehus-sted" $hasIcon type="text" placeholder="F.eks. 2615 eller Gjøvik"
                autoComplete="postal-code" value={sted} onChange={(e) => endreSted(e.target.value)} />
            </InputWrapper>
            {sokStatus && !soker && (
              <StatusMessage $type={sokStatus.type} role="status">
                <Icon name={sokStatus.type === 'success' ? 'faCheck' : sokStatus.type === 'warning' ? 'faExclamationTriangle' : 'faTimesCircle'} />
                {sokStatus.message}
              </StatusMessage>
            )}
          </div>
          <div>
            <InputLabel htmlFor="dyrehus-km">Kjøreavstand fra Lillehammer (km)</InputLabel>
            <StyledInput id="dyrehus-km" type="number" inputMode="numeric" min={0} value={km}
              onChange={(e) => setKm(Math.max(0, parseInt(e.target.value, 10) || 0))} />
            <InputNote>15 kr per km × 2 (tur/retur) · maks {LEVERING_MAKS_KM} km</InputNote>
          </div>
          {forLangt && (
            <WarningBox>
              <Icon name="faExclamationTriangle" />
              Over {LEVERING_MAKS_KM} km – vi gir deg en egen leveringspris.
            </WarningBox>
          )}
        </DeliveryDetails>
      )}

      <PriceSection>
        <PriceTotalLabel>Estimert pris</PriceTotalLabel>
        <PriceTotal>{formatPrice(totalPrice)}</PriceTotal>
        {levering && (
          <PriceLine>
            <span>Herav levering{km > 0 ? ` (${km} km)` : ''}</span>
            <span>{forLangt || km <= 0 ? 'Avtales' : formatPrice(leveringCost)}</span>
          </PriceLine>
        )}
      </PriceSection>

      <AddToBasketButton onClick={handleAddToBasket}>
        <Icon name="faPaperPlane" />
        Legg til i forespørsel
      </AddToBasketButton>

      <Note>* Dette er et estimat. Kontakt oss for eksakt tilbud.</Note>

      <Toast $visible={showToast}>
        <Icon name="faCheck" />
        Lagt til i forespørselen!
      </Toast>
    </Container>
  )
}
