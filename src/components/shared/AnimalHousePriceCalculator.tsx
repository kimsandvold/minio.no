import { useState, useEffect, useRef } from 'react'
import { malingTilbys } from '../../data/sesong'
import MalingNotis from './MalingNotis'
import styled from 'styled-components'
import Icon from './Icon'
import { useBasketContext } from '../../context/BasketContext'
import BestillLinje from './konfigurator/BestillLinje'
import MaalSlider from './konfigurator/MaalSlider'
import {
  CalculatorContainer, SectionTitle, ButtonGroup, ButtonGroupBtn, VolumeDisplay, CheckboxBox, HiddenCheckbox, CheckMark, DeliveryDetails, InputLabel, InputWrapper, SearchIcon, StyledInput, InputNote, StatusMessage, WarningBox, Note,
} from './konfigurator/felter'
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

const Hint = styled.p`
  font-size: 0.85rem;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.inkMuted};
  margin: 0;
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
  }


  return (
    <CalculatorContainer>
      <SectionTitle>Innvendig mål</SectionTitle>
      <MaalSlider navn="Bredde" verdi={width} min={wR.min} max={wR.max} onEndre={setWidth} />
      <MaalSlider navn="Dybde" verdi={depth} min={dR.min} max={dR.max} onEndre={setDepth} />
      <MaalSlider navn="Høyde" verdi={height} min={hR.min} max={hR.max} onEndre={setHeight} />
      <VolumeDisplay>Volum: {(volumeCm3 / 1000000).toFixed(3)} m³</VolumeDisplay>

      {medDor && (
        <>
          <SectionTitle>Inngang</SectionTitle>
          <MaalSlider navn="Bredde på åpningen" verdi={dorBredde} min={DOR_MIN_B} max={dorMaksB} onEndre={setDorB} />
          <MaalSlider navn="Høyde på åpningen" verdi={dorHoyde} min={DOR_MIN_H} max={dorMaksH} onEndre={setDorH} />
          <Hint>Åpningen bør være litt høyere enn hundens skulderhøyde, og så bred at den kommer lett inn.</Hint>
        </>
      )}

      {showPole && pole && (
        <>
          <SectionTitle>Stolpehøyde</SectionTitle>
          <MaalSlider navn="Høyde til gulv" verdi={poleHeight} min={pole.min} max={pole.max} onEndre={setPoleHeight} />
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
          <MaalSlider navn="Takvinkel" verdi={pitch} min={roofPitch.min} max={roofPitch.max} enhet="°" onEndre={setPitch} />
        </>
      )}

      {!roofPitch && <SectionTitle>Taktype</SectionTitle>}
      <ButtonGroup>
        <ButtonGroupBtn $active={roof === 'panel'} onClick={() => setRoof('panel')}>Panel</ButtonGroupBtn>
        <ButtonGroupBtn $active={roof === 'felt'} onClick={() => setRoof('felt')}>Takpapp</ButtonGroupBtn>
      </ButtonGroup>

      {(rampeTilvalg || kloreTilvalg) && (
        <>
          <SectionTitle>Tilvalg</SectionTitle>
          <div>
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
          </div>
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

      <BestillLinje
        pris={formatPrice(totalPrice)}
        detalj={!levering ? undefined : forLangt || km <= 0 ? 'levering avtales' : `inkl. levering ${formatPrice(leveringCost)}`}
        onLeggTil={handleAddToBasket}
      />

      <Note>Prisen er et estimat. Du får et endelig tilbud før noe er bestemt.</Note>

    </CalculatorContainer>
  )
}
