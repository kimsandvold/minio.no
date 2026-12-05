import { useEffect, useState } from 'react'
import styled from 'styled-components'
import { designerSymbols } from '../../../data/designerSymbols'
import { loadDesignerFont } from '../../../data/designerFonts'
import {
  fraktFor,
  graveringKampanje,
  ordreSum,
  prisFor,
  produkt,
  PRIS_ER_ENDELIG,
  type Gave,
  type Ordrelinje,
  type Valg,
} from '../../../data/gravering'
import {
  dyr as finnDyr,
  dyreliste,
  hilsenforslag,
  MINNE_LEVERING,
  minneFonter,
  passerFor,
  type DyrId,
  type KisteStorrelse,
} from '../../../data/minne'
import Icon from '../../shared/Icon'
import GraveringPreview from '../Gravering/GraveringPreview'
import GraveringForesporselModal from '../Gravering/GraveringForesporselModal'
import { graveringGeometri } from '../Gravering/graveringGeometri'

type Hva = 'kiste' | 'minneskilt'

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

const ar = new Date().getFullYear()

/** Et symbol fra symbolfila, tegnet som ikon i knapper. */
function SymbolIkon({ id }: { id: string }) {
  const s = designerSymbols.find((x) => x.id === id)
  if (!s) return null
  return (
    <svg viewBox={s.viewBox} aria-hidden="true" focusable="false">
      {s.rentFyll ? (
        <path d={s.path} fillRule="evenodd" fill="currentColor" />
      ) : (
        <path d={s.path} fill="currentColor" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
      )}
    </svg>
  )
}

/**
 * Konfiguratoren for kiste og minneskilt. Bevisst kortere enn den på
 * /gravering: fire spørsmål i den rekkefølgen man tenker dem – hva, hvem,
 * hvor stor, hva skal stå – og forhåndsvisningen ved siden av hele veien.
 */
interface Props {
  /**
   * Øker hver gang noen trykker «Gi et minneskilt i gave» lenger ned på
   * siden. Da bytter konfiguratoren til minneskilt med gavevalget slått på.
   */
  gaveSignal?: number
}

const TOM_GAVE: Gave = { mottakerFyllerInn: true, navn: '', kontakt: '', adresse: '', postnr: '', sted: '', hilsen: '' }

export default function MinneKonfigurator({ gaveSignal = 0 }: Props) {
  const [hva, settHva] = useState<Hva>('kiste')
  const [dyrId, settDyrId] = useState<DyrId>('katt')
  const [kisteStr, settKisteStr] = useState<KisteStorrelse>('l')
  const [skiltStr, settSkiltStr] = useState<'liten' | 'stor'>('stor')
  const [skiltTre, settSkiltTre] = useState<'eik' | 'bok'>('bok')
  const [navn, settNavn] = useState('')
  const [arstall, settArstall] = useState(`${ar - 12} – ${ar}`)
  const [hilsen, settHilsen] = useState(hilsenforslag[0])
  const [symbol, settSymbol] = useState<string | null>('minne-katt')
  const [font, settFont] = useState(minneFonter[0].id)
  const [oppsett, settOppsett] = useState<Valg['oppsett']>('senter')
  const [medSkilt, settMedSkilt] = useState(false)
  const [foresporsel, settForesporsel] = useState(false)
  const [manglerNavn, settManglerNavn] = useState(false)
  const [erGave, settErGave] = useState(false)
  const [gave, settGave] = useState<Gave>(TOM_GAVE)
  const [gaveFeil, settGaveFeil] = useState(false)

  // Signalet fra delingsboksen: minneskilt, i gave. Justeres under render
  // (React sitt mønster for å reagere på en endret prop), ikke i en effekt.
  const [sisteSignal, settSisteSignal] = useState(gaveSignal)
  if (gaveSignal !== sisteSignal) {
    settSisteSignal(gaveSignal)
    settHva('minneskilt')
    settErGave(true)
  }

  const settGavefelt = <K extends keyof Gave>(k: K, v: Gave[K]) => settGave((g) => ({ ...g, [k]: v }))
  /** Mottakeren fyller inn selv: gaven er klar så snart giveren har oppgitt hvem den er til. */
  const mottakerFyllerInn = erGave && gave.mottakerFyllerInn
  const gaveKomplett = gave.mottakerFyllerInn
    ? !!gave.navn.trim() && gave.kontakt.trim().length >= 6
    : !!gave.navn.trim() && !!gave.adresse.trim() && /^\d{4}$/.test(gave.postnr) && !!gave.sted.trim()

  useEffect(() => {
    loadDesignerFont(...minneFonter.map((f) => f.id))
  }, [])

  const dyr = finnDyr(dyrId)

  /**
   * Nytt dyr: størrelsen hopper til den vi anbefaler for det dyret, og står
   * forrige dyrs silhuett som motiv, byttes den mot det nye. Har kunden valgt
   * hjerte eller regnbue selv, får det stå.
   */
  const velgDyr = (id: DyrId) => {
    const ny = finnDyr(id)
    settDyrId(id)
    settKisteStr(ny.anbefalt)
    settSymbol((s) => (s === null ? null : s === dyr.ikon || !ny.motiver.includes(s) ? ny.motiver[0] : s))
  }

  // Tom navnelinje viser eksempelnavnet, så forhåndsvisningen aldri står tom.
  const linjer: Valg['linjer'] = [navn.trim() || dyr.eksempelnavn, arstall, hilsen]

  // Fyller mottakeren inn selv, sendes navnet tomt hvis giveren ikke kjenner
  // det – eksempelnavnet skal bare vises, ikke graveres.
  const ordrelinjer: Valg['linjer'] = mottakerFyllerInn ? [navn.trim(), arstall, hilsen] : linjer
  const felles = { kant: null, oppsett, linjer: ordrelinjer, font, symbol, dyr: dyr.navn, ...(erGave ? { gave } : {}) }
  const kisteValg: Valg = { produkt: 'kiste', flate: 'furu', variant: kisteStr, ...felles }
  const skiltValg: Valg = { produkt: 'minneskilt', flate: skiltTre, variant: skiltStr, ...felles }
  // Skiltet som følger med kista står ved graven – derfor eik, og den lille.
  const tilleggsskilt: Valg = { produkt: 'minneskilt', flate: 'eik', variant: 'liten', ...felles }

  const hoved = hva === 'kiste' ? kisteValg : skiltValg
  const linje = (valg: Valg, id: string): Ordrelinje => {
    const p = produkt(valg.produkt)
    const v = p.varianter.find((x) => x.id === valg.variant) ?? p.varianter[0]
    const maal = graveringGeometri(p.form, v.bredde, v.hoyde).maal
    const pris = prisFor(valg, maal)
    return { id, valg, maal, linjer: pris.linjer, sum: pris.sum, antall: 1 }
  }
  const ordre = [linje(hoved, 'hoved'), ...(hva === 'kiste' && medSkilt ? [linje(tilleggsskilt, 'skilt')] : [])]
  const varesum = ordreSum(ordre)
  const frakt = fraktFor(varesum)
  const tilleggspris = linje(tilleggsskilt, 'x').sum

  const kiste = produkt('kiste')
  const skilt = produkt('minneskilt')
  const hovedVariant = produkt(hoved.produkt).varianter.find((v) => v.id === hoved.variant)
  const geo = graveringGeometri(produkt(hoved.produkt).form, hovedVariant?.bredde ?? 0, hovedVariant?.hoyde ?? 0)

  const send = () => {
    if (!navn.trim() && !mottakerFyllerInn) {
      settManglerNavn(true)
      document.getElementById('minne-navn')?.focus()
      return
    }
    if (erGave && !gaveKomplett) {
      settGaveFeil(true)
      document.getElementById('gave-navn')?.focus()
      return
    }
    settForesporsel(true)
  }

  return (
    <>
      <Arbeidsbord>
        <Scene>
          <Visning $portrett={hva === 'minneskilt'}>
            <GraveringPreview valg={{ ...hoved, linjer }} />
            {hva === 'kiste' && medSkilt && (
              <Bilag aria-hidden="true">
                <GraveringPreview dekorativ valg={{ ...tilleggsskilt, linjer }} />
              </Bilag>
            )}
          </Visning>
          <Maal>
            <span>{geo.maal}</span>
            <span>{produkt(hoved.produkt).spesifikasjon}</span>
          </Maal>

          <Kortpris>
            <span>{ordre.map((l) => produkt(l.valg.produkt).navn).join(' + ')}</span>
            <strong>{kr(varesum + frakt.kroner)}</strong>
          </Kortpris>
        </Scene>

        <Panel>
          <Steg>
            <Stegtittel>
              <span>1</span> Hva vil du lage?
            </Stegtittel>
            <To>
              {([
                ['kiste', 'Kiste', 'Til å begrave i hagen', kiste],
                ['minneskilt', 'Minneskilt', 'Til veggen, hylla eller graven', skilt],
              ] as const).map(([id, tittel, tekst, p]) => (
                <Kort key={id} type="button" $valgt={hva === id} aria-pressed={hva === id} onClick={() => settHva(id)}>
                  <KortBilde>
                    <GraveringPreview
                      dekorativ
                      utenSkygge
                      valg={{ ...(id === 'kiste' ? kisteValg : skiltValg), variant: id === 'kiste' ? 'm' : 'liten' }}
                    />
                  </KortBilde>
                  <strong>{tittel}</strong>
                  <small>
                    {tekst} · fra {kr(Math.min(...p.varianter.map((v) => v.pris)))}
                  </small>
                </Kort>
              ))}
            </To>
          </Steg>

          <Steg>
            <Stegtittel>
              <span>2</span> Hvem er det til?
            </Stegtittel>
            <Dyrerad role="radiogroup" aria-label="Velg dyr">
              {dyreliste.map((d) => (
                <Dyreknapp
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={dyrId === d.id}
                  $valgt={dyrId === d.id}
                  onClick={() => velgDyr(d.id)}
                >
                  <SymbolIkon id={d.ikon} />
                  <strong>{d.navn}</strong>
                  {d.undertekst && <small>{d.undertekst}</small>}
                </Dyreknapp>
              ))}
            </Dyrerad>
          </Steg>

          <Steg>
            <Stegtittel>
              <span>3</span> {hva === 'kiste' ? 'Størrelse' : 'Størrelse og treslag'}
            </Stegtittel>
            {hva === 'kiste' ? (
              <>
                <Valgliste>
                  {kiste.varianter
                    .filter((v) => dyr.storrelser.includes(v.id as KisteStorrelse))
                    .map((v) => (
                      <Alternativ
                        key={v.id}
                        type="button"
                        $valgt={kisteStr === v.id}
                        aria-pressed={kisteStr === v.id}
                        onClick={() => settKisteStr(v.id as KisteStorrelse)}
                      >
                        <div>
                          <strong>
                            {v.navn}
                            {v.id === dyr.anbefalt && <Merke>Vanligst for {dyr.navn.toLowerCase()}</Merke>}
                          </strong>
                          <small>
                            {v.beskrivelse} · {passerFor[v.id as KisteStorrelse]}
                          </small>
                        </div>
                        <Pris>{kr(v.pris)}</Pris>
                      </Alternativ>
                    ))}
                </Valgliste>
                <Hjelp>
                  {dyr.storreNote ? `${dyr.storreNote} ` : ''}
                  Usikker? Mål dyret liggende, fra snute til halerot, og legg til noen centimeter til et teppe.
                </Hjelp>
              </>
            ) : (
              <>
                <Valgliste>
                  {skilt.varianter.map((v) => (
                    <Alternativ
                      key={v.id}
                      type="button"
                      $valgt={skiltStr === v.id}
                      aria-pressed={skiltStr === v.id}
                      onClick={() => settSkiltStr(v.id as 'liten' | 'stor')}
                    >
                      <div>
                        <strong>{v.navn}</strong>
                        <small>{v.beskrivelse}</small>
                      </div>
                      <Pris>{kr(v.pris)}</Pris>
                    </Alternativ>
                  ))}
                </Valgliste>
                <Valgliste $to>
                  {skilt.flater.map((f) => (
                    <Alternativ
                      key={f.id}
                      type="button"
                      $valgt={skiltTre === f.id}
                      aria-pressed={skiltTre === f.id}
                      onClick={() => settSkiltTre(f.id as 'eik' | 'bok')}
                    >
                      <Prove style={{ background: f.farge, borderColor: f.areFarge }} />
                      <div>
                        <strong>
                          {f.navn} <Svak>{f.id === 'eik' ? '· inne og ute' : '· inne'}</Svak>
                        </strong>
                        <small>{f.beskrivelse}</small>
                      </div>
                    </Alternativ>
                  ))}
                </Valgliste>
              </>
            )}
          </Steg>

          <Steg>
            <Stegtittel>
              <span>4</span> Graveringen
            </Stegtittel>
            <Felter>
              <Felt>
                <label htmlFor="minne-navn">Navn</label>
                <input
                  id="minne-navn"
                  type="text"
                  maxLength={24}
                  value={navn}
                  placeholder={dyr.eksempelnavn}
                  aria-invalid={manglerNavn && !navn.trim()}
                  onChange={(e) => settNavn(e.target.value)}
                />
              </Felt>
              <Felt>
                <label htmlFor="minne-ar">Årstall eller datoer</label>
                <input
                  id="minne-ar"
                  type="text"
                  maxLength={32}
                  value={arstall}
                  placeholder={`${ar - 12} – ${ar}`}
                  onChange={(e) => settArstall(e.target.value)}
                />
              </Felt>
              <Felt $hel>
                <label htmlFor="minne-hilsen">Hilsen</label>
                <input
                  id="minne-hilsen"
                  type="text"
                  maxLength={32}
                  value={hilsen}
                  placeholder="Valgfritt"
                  onChange={(e) => settHilsen(e.target.value)}
                />
                <Chips>
                  {hilsenforslag.map((h) => (
                    <Chip key={h} type="button" $valgt={hilsen === h} onClick={() => settHilsen(h)}>
                      {h}
                    </Chip>
                  ))}
                </Chips>
              </Felt>
            </Felter>

            <Undertittel>Motiv</Undertittel>
            <Motiver>
              {dyr.motiver.map((id) => (
                <Motivknapp
                  key={id}
                  type="button"
                  $valgt={symbol === id}
                  aria-pressed={symbol === id}
                  aria-label={designerSymbols.find((s) => s.id === id)?.name}
                  title={designerSymbols.find((s) => s.id === id)?.name}
                  onClick={() => settSymbol(id)}
                >
                  <SymbolIkon id={id} />
                </Motivknapp>
              ))}
              <Motivknapp type="button" $valgt={symbol === null} aria-pressed={symbol === null} onClick={() => settSymbol(null)}>
                <span>Uten</span>
              </Motivknapp>
            </Motiver>

            <Undertittel>Skrift</Undertittel>
            <Skrifter>
              {minneFonter.map((f) => (
                <Chip key={f.id} type="button" $valgt={font === f.id} onClick={() => settFont(f.id)}>
                  <span style={{ fontFamily: `"${f.id}", Georgia, serif`, fontSize: '1.15em' }}>
                    {navn.trim() || dyr.eksempelnavn}
                  </span>
                  <Svak> {f.navn}</Svak>
                </Chip>
              ))}
            </Skrifter>

            <Undertittel>Oppsett</Undertittel>
            <Skrifter>
              <Chip type="button" $valgt={oppsett === 'senter'} onClick={() => settOppsett('senter')}>
                Midtstilt
              </Chip>
              <Chip type="button" $valgt={oppsett === 'linjer'} onClick={() => settOppsett('linjer')}>
                Mellom streker
              </Chip>
            </Skrifter>
          </Steg>

          {hva === 'kiste' && (
            <Tillegg $valgt={medSkilt}>
              <input type="checkbox" checked={medSkilt} onChange={(e) => settMedSkilt(e.target.checked)} />
              <div>
                <strong>Legg til et minneskilt med samme gravering</strong>
                <small>
                  15 × 20 cm i eik som tåler å stå ute, til å merke graven. + {kr(tilleggspris)}
                </small>
              </div>
            </Tillegg>
          )}

          <Gaveboks $valgt={erGave}>
            <Tillegg as="label" $valgt={erGave} $flat>
              <input type="checkbox" checked={erGave} onChange={(e) => settErGave(e.target.checked)} />
              <div>
                <strong>
                  <Icon name="faGift" /> Dette er en gave
                </strong>
                <small>
                  Vi sender den rett til mottakeren med et kort fra deg. Det ligger ingen pris i pakken, og
                  fakturaen kommer til deg.
                </small>
              </div>
            </Tillegg>
            {erGave && (
              <Felter>
                <Valgbryter role="radiogroup" aria-label="Hvem fyller inn teksten?">
                  <Bryterknapp
                    type="button"
                    role="radio"
                    aria-checked={gave.mottakerFyllerInn}
                    $valgt={gave.mottakerFyllerInn}
                    onClick={() => settGavefelt('mottakerFyllerInn', true)}
                  >
                    <strong>Mottakeren fyller inn</strong>
                    <small>Enklest – du trenger bare navn og nummer</small>
                  </Bryterknapp>
                  <Bryterknapp
                    type="button"
                    role="radio"
                    aria-checked={!gave.mottakerFyllerInn}
                    $valgt={!gave.mottakerFyllerInn}
                    onClick={() => settGavefelt('mottakerFyllerInn', false)}
                  >
                    <strong>Jeg fyller inn alt</strong>
                    <small>Du vet navn, årstall og adresse</small>
                  </Bryterknapp>
                </Valgbryter>
                <Felt $hel={!gave.mottakerFyllerInn}>
                  <label htmlFor="gave-navn">Hvem er gaven til?</label>
                  <input
                    id="gave-navn"
                    type="text"
                    maxLength={120}
                    autoComplete="off"
                    placeholder="Fornavn og etternavn"
                    value={gave.navn}
                    aria-invalid={gaveFeil && !gave.navn.trim()}
                    onChange={(e) => settGavefelt('navn', e.target.value)}
                  />
                </Felt>
                {gave.mottakerFyllerInn ? (
                  <>
                    <Felt>
                      <label htmlFor="gave-kontakt">Mobil eller e-post</label>
                      <input
                        id="gave-kontakt"
                        type="text"
                        maxLength={200}
                        autoComplete="off"
                        inputMode="email"
                        value={gave.kontakt}
                        aria-invalid={gaveFeil && gave.kontakt.trim().length < 6}
                        onChange={(e) => settGavefelt('kontakt', e.target.value)}
                      />
                    </Felt>
                    <Gaveforklaring>
                      Vi sender dem en melding om at de har fått en gave fra deg, og lar dem velge navn,
                      årstall og motiv. De ser korrekturen før vi graverer, og gaven sendes hjem til dem. Du kan
                      hoppe over steg 4 over.
                    </Gaveforklaring>
                  </>
                ) : (
                  <>
                    <Felt $hel>
                      <label htmlFor="gave-adresse">Adresse</label>
                      <input
                        id="gave-adresse"
                        type="text"
                        maxLength={200}
                        autoComplete="off"
                        placeholder="Gate og husnummer"
                        value={gave.adresse}
                        aria-invalid={gaveFeil && !gave.adresse.trim()}
                        onChange={(e) => settGavefelt('adresse', e.target.value)}
                      />
                    </Felt>
                    <Felt>
                      <label htmlFor="gave-postnr">Postnr.</label>
                      <input
                        id="gave-postnr"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        autoComplete="off"
                        value={gave.postnr}
                        aria-invalid={gaveFeil && !/^\d{4}$/.test(gave.postnr)}
                        onChange={(e) => settGavefelt('postnr', e.target.value.replace(/\D/g, '').slice(0, 4))}
                      />
                    </Felt>
                    <Felt>
                      <label htmlFor="gave-sted">Sted</label>
                      <input
                        id="gave-sted"
                        type="text"
                        maxLength={120}
                        autoComplete="off"
                        value={gave.sted}
                        aria-invalid={gaveFeil && !gave.sted.trim()}
                        onChange={(e) => settGavefelt('sted', e.target.value)}
                      />
                    </Felt>
                  </>
                )}
                <Felt $hel>
                  <label htmlFor="gave-hilsen">Hilsen på kortet</label>
                  <textarea
                    id="gave-hilsen"
                    rows={3}
                    maxLength={300}
                    placeholder={navn.trim() ? `Tenker på deg og ${navn.trim()}. Klem fra …` : 'Tenker på deg. Klem fra …'}
                    value={gave.hilsen}
                    onChange={(e) => settGavefelt('hilsen', e.target.value)}
                  />
                </Felt>
                {gaveFeil && !gaveKomplett && (
                  <Varsel role="alert" style={{ gridColumn: '1 / -1' }}>
                    {gave.mottakerFyllerInn
                      ? 'Skriv hvem gaven er til, og et mobilnummer eller en e-post vi kan nå dem på.'
                      : 'Fyll inn navn og adresse til mottakeren, så vi vet hvor gaven skal.'}
                  </Varsel>
                )}
              </Felter>
            )}
          </Gaveboks>

          <Prisboks>
            <ul>
              {ordre.map((l) => (
                <li key={l.id}>
                  <span>
                    {produkt(l.valg.produkt).navn} ·{' '}
                    {produkt(l.valg.produkt).varianter.find((v) => v.id === l.valg.variant)?.navn}
                  </span>
                  <span>{kr(l.sum)}</span>
                </li>
              ))}
              <li className="frakt">
                <span>Frakt</span>
                <span>{frakt.gratis ? 'fri frakt' : kr(frakt.kroner)}</span>
              </li>
            </ul>
            <Sum>
              <span>Totalt levert</span>
              <strong>{kr(varesum + frakt.kroner)}</strong>
            </Sum>
            <Send type="button" onClick={send}>
              <Icon name="faPaperPlane" /> Send til verkstedet
            </Send>
            {manglerNavn && !navn.trim() && <Varsel role="alert">Skriv inn navnet først, så sender vi.</Varsel>}
            <Smaatekst>
              <Icon name="faClock" /> {hva === 'kiste' ? MINNE_LEVERING.kort : 'Korrektur før vi graverer'}. Du betaler
              ingenting nå: faktura kommer når varen er sendt. {PRIS_ER_ENDELIG}
              {graveringKampanje.aktiv && ` Fri frakt over ${graveringKampanje.grense} kr til og med ${graveringKampanje.frist}.`}
            </Smaatekst>
          </Prisboks>
        </Panel>
      </Arbeidsbord>

      {foresporsel && <GraveringForesporselModal ordre={ordre} onClose={() => settForesporsel(false)} />}
    </>
  )
}

const Arbeidsbord = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(1.5rem, 4vw, 3.5rem);
  align-items: start;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`

const Scene = styled.div`
  position: sticky;
  top: 5.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;

  @media (max-width: 960px) {
    position: static;
  }
`

const Visning = styled.div<{ $portrett: boolean }>`
  position: relative;
  display: grid;
  place-items: center;
  /* Fast høyde, ikke sideforhold: scenen må være lavere enn skjermen for
     at den skal bli stående mens man fyller ut stegene til høyre. */
  height: min(52vh, 460px);
  min-height: 260px;
  padding: ${({ $portrett }) => ($portrett ? '1.25rem 22%' : '1.25rem 6%')};
  border-radius: 24px;
  background: radial-gradient(120% 90% at 50% 20%, #ffffff, ${({ theme }) => theme.colors.sunken});

  > svg,
  > div:first-child {
    width: 100%;
    height: 100%;
  }
`

/** Skiltet som følger med kista, lagt oppå i hjørnet. */
const Bilag = styled.div`
  position: absolute;
  right: 2.5%;
  bottom: 4%;
  width: 17%;
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.12));
`

const Maal = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.inkSubtle};
`

/** Prisen under forhåndsvisningen, så den alltid står synlig. */
const Kortpris = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
  padding: 0.85rem 1.1rem;
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.inkMuted};

  strong {
    font-size: 1.2rem;
    color: ${({ theme }) => theme.colors.ink};
    letter-spacing: -0.02em;
  }
`

const Prisboks = styled.div`
  padding: 1.25rem 1.35rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.surface};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.border};

  ul {
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.3rem 0;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Sum = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding-top: 0.75rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};

  strong {
    font-size: 1.6rem;
    letter-spacing: -0.03em;
  }
`

const Send = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  width: 100%;
  margin-top: 1rem;
  padding: 0.95rem 1.25rem;
  border: 0;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.ink};
  color: ${({ theme }) => theme.colors.inkInverted};
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.accent};
  }

  &:active {
    transform: scale(0.98);
  }
`

const Varsel = styled.p`
  margin: 0.6rem 0 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.error};
`

const Smaatekst = styled.p`
  margin: 0.85rem 0 0;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkMuted};

  svg {
    margin-right: 0.25rem;
    color: ${({ theme }) => theme.colors.accent};
  }
`

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2.25rem;
`

const Steg = styled.section``

const Stegtittel = styled.h3`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin: 0 0 1rem;
  font-size: 1.2rem;
  letter-spacing: -0.02em;

  span {
    display: grid;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    border-radius: 50%;
    background: ${({ theme }) => theme.colors.accentSoft};
    color: ${({ theme }) => theme.colors.accentInk};
    font-size: 0.82rem;
    font-weight: 600;
  }
`

const valgtRing = (valgt: boolean) =>
  valgt ? 'inset 0 0 0 2px var(--minne-aksent)' : 'inset 0 0 0 1px var(--minne-kant)'

const Knappbase = styled.button<{ $valgt: boolean }>`
  --minne-aksent: ${({ theme }) => theme.colors.accent};
  --minne-kant: ${({ theme }) => theme.colors.border};
  border: 0;
  border-radius: 16px;
  background: ${({ theme, $valgt }) => ($valgt ? theme.colors.accentSoft : theme.colors.surface)};
  box-shadow: ${({ $valgt }) => valgtRing($valgt)};
  color: ${({ theme }) => theme.colors.ink};
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: box-shadow 0.15s ease, background 0.15s ease;

  &:hover {
    box-shadow: ${({ $valgt }) => ($valgt ? valgtRing(true) : 'inset 0 0 0 1px var(--minne-aksent)')};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.focus};
    outline-offset: 2px;
  }
`

const To = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
`

const Kort = styled(Knappbase)`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.9rem;

  strong {
    margin-top: 0.4rem;
  }

  small {
    font-size: ${({ theme }) => theme.fontSizes.xs};
    color: ${({ theme }) => theme.colors.inkMuted};
    line-height: 1.45;
  }
`

const KortBilde = styled.div`
  display: grid;
  place-items: center;
  height: 92px;
  border-radius: 10px;
  background: ${({ theme }) => theme.colors.paper};

  > svg {
    height: 76px;
    width: auto;
    max-width: 90%;
  }
`

const Dyrerad = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.6rem;

  @media (max-width: 480px) {
    grid-template-columns: repeat(3, 1fr);
  }
`

const Dyreknapp = styled(Knappbase)`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.85rem 0.5rem 0.75rem;
  text-align: center;

  svg {
    width: 38px;
    height: 38px;
    color: ${({ theme, $valgt }) => ($valgt ? theme.colors.accentInk : theme.colors.inkMuted)};
  }

  strong {
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }

  small {
    font-size: 0.7rem;
    line-height: 1.3;
    color: ${({ theme }) => theme.colors.inkSubtle};
  }
`

const Valgliste = styled.div<{ $to?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $to }) => ($to ? '1fr 1fr' : '1fr')};
  gap: 0.6rem;

  & + & {
    margin-top: 0.75rem;
  }

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`

const Alternativ = styled(Knappbase)`
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.9rem 1.1rem;

  > div {
    flex: 1;
    min-width: 0;
  }

  strong {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  small {
    display: block;
    margin-top: 0.2rem;
    font-size: ${({ theme }) => theme.fontSizes.xs};
    line-height: 1.5;
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Merke = styled.span`
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.successSoft};
  color: ${({ theme }) => theme.colors.success};
  font-size: 0.7rem;
  font-weight: 600;
`

const Pris = styled.span`
  font-weight: 600;
  white-space: nowrap;
`

const Prove = styled.span`
  flex: none;
  width: 2.1rem;
  height: 2.1rem;
  border-radius: 8px;
  border: 2px solid;
`

const Svak = styled.span`
  font-weight: 400;
  color: ${({ theme }) => theme.colors.inkSubtle};
`

const Hjelp = styled.p`
  margin: 0.75rem 0 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.inkMuted};
`

const Felter = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9rem;

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`

const Felt = styled.div<{ $hel?: boolean }>`
  grid-column: ${({ $hel }) => ($hel ? '1 / -1' : 'auto')};

  label {
    display: block;
    margin-bottom: 0.35rem;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    font-weight: 600;
  }

  input {
    width: 100%;
    padding: 0.8rem 0.95rem;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 12px;
    background: ${({ theme }) => theme.colors.surface};
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;

    &:focus {
      outline: none;
      border-color: ${({ theme }) => theme.colors.accent};
      box-shadow: 0 0 0 3px ${({ theme }) => theme.colors.accentSoft};
    }

    &[aria-invalid='true'] {
      border-color: ${({ theme }) => theme.colors.error};
    }
  }
`

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.6rem;
`

const Chip = styled(Knappbase)`
  padding: 0.45rem 0.85rem;
  border-radius: 999px;
  font-size: ${({ theme }) => theme.fontSizes.sm};
`

const Undertittel = styled.h4`
  margin: 1.5rem 0 0.6rem;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.inkMuted};
`

const Motiver = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
`

const Motivknapp = styled(Knappbase)`
  display: grid;
  place-items: center;
  width: 3.4rem;
  height: 3.4rem;
  padding: 0.55rem;
  border-radius: 14px;

  svg {
    width: 100%;
    height: 100%;
    color: ${({ theme, $valgt }) => ($valgt ? theme.colors.accentInk : theme.colors.ink)};
  }

  span {
    font-size: ${({ theme }) => theme.fontSizes.xs};
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Skrifter = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
`

const Tillegg = styled.label<{ $valgt: boolean; $flat?: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 0.85rem;
  border-radius: 18px;
  background: ${({ theme, $valgt, $flat }) => ($flat ? 'transparent' : $valgt ? theme.colors.accentSoft : theme.colors.paper)};
  box-shadow: ${({ theme, $valgt, $flat }) =>
    $flat ? 'none' : `inset 0 0 0 1px ${$valgt ? theme.colors.accent : theme.colors.border}`};
  padding: ${({ $flat }) => ($flat ? '0' : '1.1rem 1.2rem')};
  cursor: pointer;

  strong svg {
    margin-right: 0.35rem;
    color: ${({ theme }) => theme.colors.accent};
  }

  input {
    margin-top: 0.2rem;
    width: 1.1rem;
    height: 1.1rem;
    accent-color: ${({ theme }) => theme.colors.accent};
  }

  strong {
    display: block;
  }

  small {
    display: block;
    margin-top: 0.2rem;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Gaveboks = styled.div<{ $valgt: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  padding: 1.1rem 1.2rem;
  border-radius: 18px;
  background: ${({ theme, $valgt }) => ($valgt ? theme.colors.accentSoft : theme.colors.paper)};
  box-shadow: inset 0 0 0 1px ${({ theme, $valgt }) => ($valgt ? theme.colors.accent : theme.colors.border)};

  textarea {
    width: 100%;
    padding: 0.8rem 0.95rem;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 12px;
    background: ${({ theme }) => theme.colors.surface};
    color: ${({ theme }) => theme.colors.ink};
    font: inherit;
    resize: vertical;

    &:focus {
      outline: none;
      border-color: ${({ theme }) => theme.colors.accent};
      box-shadow: 0 0 0 3px ${({ theme }) => theme.colors.accentSoft};
    }
  }
`

const Valgbryter = styled.div`
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
`

const Bryterknapp = styled(Knappbase)`
  padding: 0.75rem 0.9rem;

  strong {
    display: block;
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }

  small {
    display: block;
    margin-top: 0.15rem;
    font-size: ${({ theme }) => theme.fontSizes.xs};
    color: ${({ theme }) => theme.colors.inkMuted};
  }
`

const Gaveforklaring = styled.p`
  grid-column: 1 / -1;
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.accentInk};
`
