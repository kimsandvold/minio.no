import { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import { designerSymbols } from '../../../data/designerSymbols'
import { loadDesignerFont } from '../../../data/designerFonts'
import {
  fraktFor,
  graveringKampanje,
  motivgebyr,
  ordreSum,
  PRIS_EGET_MOTIV,
  prisFor,
  type EgetMotiv,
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
  KISTE_I_SALG,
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
import { innlosGavekort, nyKode, opprettGavekort, visKode, type Gavekort } from '../../../services/gavekortService'
import GavekortKvittering from './GavekortKvittering'
import { minneBane, minneTegning, tegningerFor, type Tegning } from '../../../data/minneTegninger'
import { EGET_SYMBOL, lesEgetMotiv } from '../Gravering/egetMotiv'

type Hva = 'kiste' | 'minneskilt'
type SkiltStorrelse = '15x10' | '20x15'
const SKILTSTORRELSER: SkiltStorrelse[] = ['15x10', '20x15']

/** Navnet på skiltet står i skriveskrift som standard, på kista i antikva. */
const STANDARDSKRIFT: Record<Hva, string> = { minneskilt: 'Great Vibes', kiste: 'Cormorant Garamond' }

/** En strektegning som miniatyr i tegningsvelgeren. */
function TegningIkon({ tegning }: { tegning: Tegning }) {
  return (
    <svg viewBox={`0 0 100 ${tegning.hoyde}`} aria-hidden="true" focusable="false">
      <path d={minneBane(tegning)} fill="currentColor" />
    </svg>
  )
}

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

const ar = new Date().getFullYear()

/** Et symbol fra symbolfila, eller en strektegning, tegnet som ikon i knapper. */
function SymbolIkon({ id }: { id: string }) {
  const tegning = minneTegning(id)
  if (tegning) return <TegningIkon tegning={tegning} />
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
  /**
   * Mottakeren løser inn et gavekort. Produkt, størrelse og treslag er da
   * bestemt av giveren og låst; mottakeren velger dyr, tekst og motiv.
   */
  gavekort?: Gavekort | null
  /** Dyret konfiguratoren starter på – dyresidene (/minneskilt-kjaeledyr/katt). */
  startDyr?: DyrId
  /** Gavesiden: «Dette er en gave» er slått på fra start. */
  startGave?: boolean
}

const TOM_GAVE: Gave = { modus: 'gavekort', kode: '', fra: '', navn: '', adresse: '', postnr: '', sted: '', hilsen: '' }

/** «Minneskilt 20 × 27 cm i eik» / «Kiste, stor – innvendig 60 × 35 × 25 cm». */
function beskriv(valg: Valg): string {
  const p = produkt(valg.produkt)
  const v = p.varianter.find((x) => x.id === valg.variant) ?? p.varianter[0]
  const f = p.flater.find((x) => x.id === valg.flate) ?? p.flater[0]
  return valg.produkt === 'kiste'
    ? `Kiste, ${v.navn.toLowerCase()} – ${v.beskrivelse.toLowerCase()}`
    : `${p.navn} ${v.navn} i ${f.navn.toLowerCase()}`
}

export default function MinneKonfigurator({ gaveSignal = 0, gavekort = null, startDyr = 'katt', startGave = false }: Props) {
  const [hva, settHva] = useState<Hva>(KISTE_I_SALG ? 'kiste' : 'minneskilt')
  const [dyrId, settDyrId] = useState<DyrId>(startDyr)
  const [kisteStr, settKisteStr] = useState<KisteStorrelse>('l')
  const [skiltStr, settSkiltStr] = useState<SkiltStorrelse>('15x10')
  const [skiltTre, settSkiltTre] = useState<'eik' | 'bok'>('eik')
  const [navn, settNavn] = useState('')
  const [arstall, settArstall] = useState(`${ar - 12} – ${ar}`)
  const [hilsen, settHilsen] = useState(hilsenforslag[0])
  const [symbol, settSymbol] = useState<string | null>(() => tegningerFor(startDyr)[0]?.id ?? null)
  // Kundens egen SVG, lest i nettleseren. Velges som symbolet `EGET_SYMBOL`.
  const [egetMotiv, settEgetMotiv] = useState<EgetMotiv | null>(null)
  const [opplasting, settOpplasting] = useState<
    { status: 'idle' | 'leser' } | { status: 'feil'; feil: string } | { status: 'ok'; merknader: string[] }
  >({ status: 'idle' })
  const filvelger = useRef<HTMLInputElement>(null)
  // null = standardskriften for produktet; settes når kunden velger selv.
  const [valgtFont, settFont] = useState<string | null>(null)
  const [oppsett, settOppsett] = useState<Valg['oppsett']>('senter')
  const [medSkilt, settMedSkilt] = useState(false)
  const [foresporsel, settForesporsel] = useState(false)
  const [manglerNavn, settManglerNavn] = useState(false)
  const [erGave, settErGave] = useState(startGave)
  const [gave, settGave] = useState<Gave>(TOM_GAVE)
  const [gaveFeil, settGaveFeil] = useState(false)
  // Koden lages med en gang, så bestillingen og gavekortet får samme kode.
  const [kode] = useState(nyKode)

  // Signalet fra delingsboksen: minneskilt, i gave. Justeres under render
  // (React sitt mønster for å reagere på en endret prop), ikke i en effekt.
  const [sisteSignal, settSisteSignal] = useState(gaveSignal)
  if (gaveSignal !== sisteSignal) {
    settSisteSignal(gaveSignal)
    settHva('minneskilt')
    settErGave(true)
  }

  // Gavekort som løses inn: lås produktet giveren valgte.
  const [sisteKort, settSisteKort] = useState<string | null>(null)
  if (gavekort && gavekort.kode !== sisteKort) {
    settSisteKort(gavekort.kode)
    settHva(gavekort.produktId)
    if (gavekort.produktId === 'kiste') settKisteStr(gavekort.variant as KisteStorrelse)
    else {
      settSkiltStr(SKILTSTORRELSER.includes(gavekort.variant as SkiltStorrelse) ? (gavekort.variant as SkiltStorrelse) : '15x10')
      settSkiltTre(gavekort.flate as 'eik' | 'bok')
    }
    settErGave(false)
    settMedSkilt(false)
  }
  const innloser = !!gavekort

  const settGavefelt = <K extends keyof Gave>(k: K, v: Gave[K]) => settGave((g) => ({ ...g, [k]: v }))
  /** Giveren kjøper gavekort: mottakeren lager minnet selv, så tekst og motiv hoppes over. */
  const selgerGavekort = !innloser && erGave && gave.modus === 'gavekort'
  const gaveKomplett =
    gave.modus === 'gavekort'
      ? !!gave.fra.trim()
      : !!gave.navn.trim() && !!gave.adresse.trim() && /^\d{4}$/.test(gave.postnr) && !!gave.sted.trim()

  useEffect(() => {
    loadDesignerFont(...minneFonter.map((f) => f.id))
  }, [])

  const dyr = finnDyr(dyrId)
  const tegninger = tegningerFor(dyrId)
  const font = valgtFont ?? STANDARDSKRIFT[hva]

  /**
   * Nytt dyr: størrelsen hopper til den vi anbefaler for det dyret, og
   * tegningen byttes til den første for det nye dyret – med mindre den valgte
   * også passer (potetråkket passer alle). «Uten tegning» får stå.
   */
  const velgDyr = (id: DyrId) => {
    const ny = finnDyr(id)
    const nyeTegninger = tegningerFor(id)
    settDyrId(id)
    // Kista i et gavekort har giveren allerede valgt størrelse på.
    if (!innloser) settKisteStr(ny.anbefalt)
    settSymbol((s) =>
      s === null || s === EGET_SYMBOL ? s : nyeTegninger.some((t) => t.id === s) ? s : (nyeTegninger[0]?.id ?? null),
    )
  }

  /**
   * Leser kundens SVG – samme leser som på /gravering. Fila blir i nettleseren
   * til bestillingen sendes, og legges da i produksjonsfila.
   */
  const lastOppMotiv = async (fil: File | undefined) => {
    if (!fil) return
    settOpplasting({ status: 'leser' })
    try {
      const svar = await lesEgetMotiv(fil)
      if (!svar.ok) {
        settOpplasting({ status: 'feil', feil: svar.feil })
        return
      }
      settEgetMotiv(svar.motiv)
      settSymbol(EGET_SYMBOL)
      settOpplasting({ status: 'ok', merknader: svar.merknader })
    } catch (feil) {
      console.error('Kunne ikke lese SVG-en', feil)
      settOpplasting({ status: 'feil', feil: 'Fila kunne ikke leses. Prøv å eksportere den på nytt som SVG.' })
    } finally {
      if (filvelger.current) filvelger.current.value = ''
    }
  }

  // Tom navnelinje viser eksempelnavnet, så forhåndsvisningen aldri står tom.
  const linjer: Valg['linjer'] = [navn.trim() || dyr.eksempelnavn, arstall, hilsen]

  // Et gavekort har ingen tekst ennå – den skriver mottakeren. Eksempelteksten
  // i forhåndsvisningen skal ikke sendes som om den var bestilt.
  const ordrelinjer: Valg['linjer'] = selgerGavekort ? ['', '', ''] : linjer
  const gaven: Gave | undefined = !innloser && erGave ? { ...gave, kode: gave.modus === 'gavekort' ? kode : '' } : undefined
  const felles = {
    kant: null,
    oppsett,
    linjer: ordrelinjer,
    font,
    symbol: selgerGavekort ? null : symbol,
    // Bare med når det er valgt: Firestore tar ikke imot undefined.
    ...(!selgerGavekort && symbol === EGET_SYMBOL && egetMotiv ? { egetMotiv } : {}),
    // Firestore avviser felter som er undefined – utelat nøkkelen i stedet.
    ...(selgerGavekort && hva === 'minneskilt' ? {} : { dyr: dyr.navn }),
    ...(gaven ? { gave: gaven } : {}),
    ...(gavekort ? { gavekort: gavekort.kode } : {}),
  }
  const kisteValg: Valg = { produkt: 'kiste', flate: 'furu', variant: kisteStr, ...felles }
  // Skiltet har sitt eget oppsett: tegning, navn, skillelinje og dato.
  const skiltValg: Valg = { produkt: 'minneskilt', flate: skiltTre, variant: skiltStr, ...felles, oppsett: 'minne' }
  // Skiltet som følger med kista: det lille, i eik, med samme tekst og tegning.
  const tilleggsskilt: Valg = {
    produkt: 'minneskilt',
    flate: 'eik',
    variant: '15x10',
    ...felles,
    oppsett: 'minne',
    font: valgtFont ?? STANDARDSKRIFT.minneskilt,
  }

  const hoved = hva === 'kiste' ? kisteValg : skiltValg
  const linje = (valg: Valg, id: string): Ordrelinje => {
    const p = produkt(valg.produkt)
    const v = p.varianter.find((x) => x.id === valg.variant) ?? p.varianter[0]
    const maal = graveringGeometri(p.form, v.bredde, v.hoyde).maal
    const pris = prisFor(valg, maal)
    return { id, valg, maal, linjer: pris.linjer, sum: pris.sum, antall: 1 }
  }
  const ordre: Ordrelinje[] = gavekort
    ? [
        {
          ...linje(hoved, 'gavekort'),
          linjer: [{ etikett: `${gavekort.beskrivelse} – betalt med gavekort ${visKode(gavekort.kode)}`, kroner: 0 }],
          sum: 0,
        },
      ]
    : [linje(hoved, 'hoved'), ...(hva === 'kiste' && medSkilt && !selgerGavekort ? [linje(tilleggsskilt, 'skilt')] : [])]
  const varesum = ordreSum(ordre)
  const frakt = gavekort ? { kroner: 0, gratis: true } : fraktFor(varesum)
  const tilleggspris = linje(tilleggsskilt, 'x').sum

  const kiste = produkt('kiste')
  const skilt = produkt('minneskilt')
  const hovedVariant = produkt(hoved.produkt).varianter.find((v) => v.id === hoved.variant)
  const geo = graveringGeometri(produkt(hoved.produkt).form, hovedVariant?.bredde ?? 0, hovedVariant?.hoyde ?? 0)

  const kanLosesInn = !gavekort || gavekort.status === 'aktiv'

  /** Etter innsending: opprett gavekortet (giver) eller merk det innløst (mottaker). */
  const vedSending = gavekort
    ? () => innlosGavekort(gavekort.kode)
    : selgerGavekort
      ? () =>
          opprettGavekort({
            kode,
            produktId: hoved.produkt as 'kiste' | 'minneskilt',
            variant: hoved.variant,
            flate: hoved.flate,
            beskrivelse: beskriv(hoved),
            fra: gave.fra.trim(),
            hilsen: gave.hilsen.trim(),
            verdi: varesum + frakt.kroner,
          })
      : undefined

  const send = () => {
    if (!kanLosesInn) return
    if (!navn.trim() && !selgerGavekort) {
      settManglerNavn(true)
      document.getElementById('minne-navn')?.focus()
      return
    }
    if (erGave && !gaveKomplett) {
      settGaveFeil(true)
      document.getElementById(gave.modus === 'gavekort' ? 'gave-fra' : 'gave-navn')?.focus()
      return
    }
    settForesporsel(true)
  }

  // Stegene nummereres etter hvilke som vises – gavekort hopper over noen.
  let stegNr = 0

  return (
    <>
      <Arbeidsbord>
        <Scene>
          <Visning>
            <GraveringPreview valg={{ ...hoved, linjer }} fot={hva === 'minneskilt'} />
            {hva === 'kiste' && medSkilt && (
              <Bilag aria-hidden="true">
                <GraveringPreview dekorativ fot valg={{ ...tilleggsskilt, linjer }} />
              </Bilag>
            )}
          </Visning>
          <Maal>
            <span>{selgerGavekort ? `${geo.maal} · eksempeltekst – mottakeren velger selv` : geo.maal}</span>
            <span>{produkt(hoved.produkt).spesifikasjon}</span>
          </Maal>

          <Kortpris>
            <span>{ordre.map((l) => produkt(l.valg.produkt).navn).join(' + ')}</span>
            <strong>{kr(varesum + frakt.kroner)}</strong>
          </Kortpris>
        </Scene>

        <Panel>
          {gavekort && (
            <Gavekortboks>
              <Icon name="faGift" />
              <div>
                <strong>Gavekort fra {gavekort.fra}</strong>
                <span>{gavekort.beskrivelse}</span>
                {gavekort.hilsen && <em>«{gavekort.hilsen}»</em>}
                <small>
                  {gavekort.status === 'aktiv'
                    ? 'Velg dyr, navn og motiv under, og send inn. Du ser korrekturen før vi graverer.'
                    : gavekort.status === 'innlost'
                      ? 'Dette gavekortet er allerede løst inn. Ta kontakt hvis noe er feil.'
                      : 'Gavekortet blir aktivt så snart det er betalt. Du kan lage minnet nå og sende det inn litt senere.'}
                </small>
              </div>
            </Gavekortboks>
          )}

          {!innloser && KISTE_I_SALG && (
          <Steg>
            <Stegtittel>
              <span>{++stegNr}</span> Hva vil du lage?
            </Stegtittel>
            <To>
              {([
                ['kiste', 'Kiste', 'Til å begrave i hagen', kiste],
                ['minneskilt', 'Minneskilt', 'Står på hylla, med tegning av dyret', skilt],
              ] as const).map(([id, tittel, tekst, p]) => (
                <Kort key={id} type="button" $valgt={hva === id} aria-pressed={hva === id} onClick={() => settHva(id)}>
                  <KortBilde>
                    <GraveringPreview
                      dekorativ
                      utenSkygge
                      fot={id === 'minneskilt'}
                      valg={{
                        ...(id === 'kiste' ? kisteValg : skiltValg),
                        linjer,
                        symbol,
                        font: valgtFont ?? STANDARDSKRIFT[id],
                        variant: id === 'kiste' ? 'm' : '15x10',
                      }}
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
          )}

          {!(selgerGavekort && hva === 'minneskilt') && (
          <Steg>
            <Stegtittel>
              <span>{++stegNr}</span> Hvem er det til?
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
          )}

          {!innloser && (
          <Steg>
            <Stegtittel>
              <span>{++stegNr}</span> {hva === 'kiste' ? 'Størrelse' : 'Størrelse og treslag'}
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
                      onClick={() => settSkiltStr(v.id as SkiltStorrelse)}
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
                        <strong>{f.navn}</strong>
                        <small>{f.beskrivelse}</small>
                      </div>
                    </Alternativ>
                  ))}
                </Valgliste>
              </>
            )}
          </Steg>
          )}

          {selgerGavekort ? (
            <Gaveforklaring as="div" $boks>
              <strong>Mottakeren velger teksten selv</strong>
              Navn, årstall og motiv fyller de inn når de løser inn gavekortet. Du trenger bare å velge
              produktet og skrive hvem gaven er fra.
            </Gaveforklaring>
          ) : (
          <Steg>
            <Stegtittel>
              <span>{++stegNr}</span> Graveringen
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

            <Undertittel>Tegning</Undertittel>
            <Tegninger role="radiogroup" aria-label="Velg tegning">
              {tegninger.map((t) => (
                <Tegningknapp
                  key={t.id}
                  type="button"
                  role="radio"
                  $valgt={symbol === t.id}
                  aria-checked={symbol === t.id}
                  aria-label={t.navn}
                  title={t.navn}
                  onClick={() => settSymbol(t.id)}
                >
                  <TegningIkon tegning={t} />
                </Tegningknapp>
              ))}
              {egetMotiv && (
                <Tegningknapp
                  type="button"
                  role="radio"
                  $valgt={symbol === EGET_SYMBOL}
                  aria-checked={symbol === EGET_SYMBOL}
                  aria-label={`Ditt motiv: ${egetMotiv.navn}`}
                  title={`Ditt motiv: ${egetMotiv.navn}`}
                  onClick={() => settSymbol(EGET_SYMBOL)}
                >
                  <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                    <path d={egetMotiv.path} fillRule={egetMotiv.evenodd ? 'evenodd' : 'nonzero'} fill="currentColor" />
                  </svg>
                </Tegningknapp>
              )}
              <Tegningknapp
                type="button"
                $valgt={false}
                onClick={() => filvelger.current?.click()}
                disabled={opplasting.status === 'leser'}
              >
                <span>
                  <Icon name="faUpload" />
                  <br />
                  {opplasting.status === 'leser' ? 'Leser …' : egetMotiv ? 'Last opp ny' : 'Last opp egen'}
                </span>
              </Tegningknapp>
              <Tegningknapp
                type="button"
                role="radio"
                $valgt={symbol === null}
                aria-checked={symbol === null}
                onClick={() => settSymbol(null)}
              >
                <span>Uten tegning</span>
              </Tegningknapp>
            </Tegninger>
            <input
              ref={filvelger}
              type="file"
              accept=".svg,image/svg+xml"
              hidden
              onChange={(e) => lastOppMotiv(e.target.files?.[0])}
            />
            {symbol && minneTegning(symbol) && <Hjelp>{minneTegning(symbol)?.navn}</Hjelp>}
            {opplasting.status === 'feil' && <Varsel role="alert">{opplasting.feil}</Varsel>}
            {symbol === EGET_SYMBOL && egetMotiv ? (
              <Hjelp role="status">
                Ditt motiv ({egetMotiv.navn}) er lagt inn. Forhåndsvisningen viser nøyaktig hva som blir gravert. Vi går
                gjennom fila og setter den opp for laseren – det koster {kr(PRIS_EGET_MOTIV)} én gang.
                {opplasting.status === 'ok' && opplasting.merknader.length > 0 && ' ' + opplasting.merknader.join(' ')}
              </Hjelp>
            ) : (
              <Hjelp>
                Har du en tegning eller et bilde av dyret ditt i SVG, kan du laste den opp. Den må være én farge,
                med fylte flater og tekst gjort om til kurver.
              </Hjelp>
            )}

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

            {hva === 'kiste' && (
              <>
                <Undertittel>Oppsett</Undertittel>
                <Skrifter>
                  <Chip type="button" $valgt={oppsett === 'senter'} onClick={() => settOppsett('senter')}>
                    Midtstilt
                  </Chip>
                  <Chip type="button" $valgt={oppsett === 'linjer'} onClick={() => settOppsett('linjer')}>
                    Mellom streker
                  </Chip>
                </Skrifter>
              </>
            )}
          </Steg>
          )}

          {hva === 'kiste' && !selgerGavekort && !innloser && (
            <Tillegg $valgt={medSkilt}>
              <input type="checkbox" checked={medSkilt} onChange={(e) => settMedSkilt(e.target.checked)} />
              <div>
                <strong>Legg til et minneskilt med samme gravering</strong>
                <small>
                  15 × 10 cm i eik på fot, til hylla hjemme. + {kr(tilleggspris)}
                </small>
              </div>
            </Tillegg>
          )}

          {!innloser && (
          <Gaveboks $valgt={erGave}>
            <Tillegg as="label" $valgt={erGave} $flat>
              <input type="checkbox" checked={erGave} onChange={(e) => settErGave(e.target.checked)} />
              <div>
                <strong>
                  <Icon name="faGift" /> Dette er en gave
                </strong>
                <small>Gi et gavekort, eller la oss sende gaven rett til mottakeren.</small>
              </div>
            </Tillegg>
            {erGave && (
              <Felter>
                <Valgbryter role="radiogroup" aria-label="Hvordan vil du gi gaven?">
                  <Bryterknapp
                    type="button"
                    role="radio"
                    aria-checked={gave.modus === 'gavekort'}
                    $valgt={gave.modus === 'gavekort'}
                    onClick={() => settGavefelt('modus', 'gavekort')}
                  >
                    <strong>Gavekort</strong>
                    <small>Enklest – du gir det videre selv, og de lager minnet</small>
                  </Bryterknapp>
                  <Bryterknapp
                    type="button"
                    role="radio"
                    aria-checked={gave.modus === 'direkte'}
                    $valgt={gave.modus === 'direkte'}
                    onClick={() => settGavefelt('modus', 'direkte')}
                  >
                    <strong>Send det ferdige minnet</strong>
                    <small>Du vet navn og årstall, og har adressen</small>
                  </Bryterknapp>
                </Valgbryter>
                {gave.modus === 'gavekort' ? (
                  <>
                    <Felt $hel>
                      <label htmlFor="gave-fra">Fra</label>
                      <input
                        id="gave-fra"
                        type="text"
                        maxLength={80}
                        placeholder="Navnet ditt, slik det skal stå på gavekortet"
                        value={gave.fra}
                        aria-invalid={gaveFeil && !gave.fra.trim()}
                        onChange={(e) => settGavefelt('fra', e.target.value)}
                      />
                    </Felt>
                    <Gaveforklaring>
                      Når du har sendt bestillingen, får du gavekortet med en kode og en lenke. Send det på
                      melding eller e-post, eller skriv koden i et kort. Det blir aktivt når fakturaen er betalt.
                    </Gaveforklaring>
                  </>
                ) : (
                  <>
                    <Felt $hel>
                      <label htmlFor="gave-navn">Mottakerens navn</label>
                      <input
                        id="gave-navn"
                        type="text"
                        maxLength={120}
                        autoComplete="off"
                        value={gave.navn}
                        aria-invalid={gaveFeil && !gave.navn.trim()}
                        onChange={(e) => settGavefelt('navn', e.target.value)}
                      />
                    </Felt>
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
                  <label htmlFor="gave-hilsen">{gave.modus === 'gavekort' ? 'Hilsen på gavekortet' : 'Hilsen på kortet i pakken'}</label>
                  <textarea
                    id="gave-hilsen"
                    rows={3}
                    maxLength={300}
                    placeholder="Tenker på deg. Klem fra …"
                    value={gave.hilsen}
                    onChange={(e) => settGavefelt('hilsen', e.target.value)}
                  />
                </Felt>
                {gaveFeil && !gaveKomplett && (
                  <Varsel role="alert" style={{ gridColumn: '1 / -1' }}>
                    {gave.modus === 'gavekort'
                      ? 'Skriv hvem gavekortet er fra.'
                      : 'Fyll inn navn og adresse til mottakeren, så vi vet hvor gaven skal.'}
                  </Varsel>
                )}
              </Felter>
            )}
          </Gaveboks>
          )}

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
              {motivgebyr(ordre.map((l) => l.valg)) > 0 && (
                <li>
                  <span>Klargjøring av eget motiv</span>
                  <span>{kr(motivgebyr(ordre.map((l) => l.valg)))}</span>
                </li>
              )}
              <li className="frakt">
                <span>Frakt</span>
                <span>{gavekort ? 'betalt' : frakt.gratis ? 'fri frakt' : kr(frakt.kroner)}</span>
              </li>
            </ul>
            <Sum>
              <span>Totalt levert</span>
              <strong>{kr(varesum + frakt.kroner)}</strong>
            </Sum>
            <Send type="button" onClick={send} disabled={!kanLosesInn}>
              <Icon name={selgerGavekort ? 'faGift' : 'faPaperPlane'} />{' '}
              {selgerGavekort ? 'Bestill gavekortet' : gavekort ? 'Send inn minnet' : 'Send til verkstedet'}
            </Send>
            {gavekort && !kanLosesInn && (
              <Varsel role="status">
                {gavekort.status === 'innlost'
                  ? 'Gavekortet er allerede løst inn.'
                  : 'Gavekortet er ikke aktivt ennå – det blir det når det er betalt. Prøv igjen litt senere.'}
              </Varsel>
            )}
            {manglerNavn && !navn.trim() && <Varsel role="alert">Skriv inn navnet først, så sender vi.</Varsel>}
            <Smaatekst>
              {gavekort ? (
                <>
                  <Icon name="faGift" /> Alt er betalt av giveren, også frakten. Du får korrektur før vi graverer.
                </>
              ) : selgerGavekort ? (
                <>
                  <Icon name="faGift" /> Du får gavekortet med en gang du har sendt. Fakturaen kommer på e-post, og
                  gavekortet blir aktivt når den er betalt. {PRIS_ER_ENDELIG}
                </>
              ) : (
                <>
                  <Icon name="faClock" /> {hva === 'kiste' ? MINNE_LEVERING.kort : 'Korrektur før vi graverer'}. Du
                  betaler ingenting nå: faktura kommer når varen er sendt. {PRIS_ER_ENDELIG}
                  {graveringKampanje.aktiv &&
                    ` Fri frakt over ${graveringKampanje.grense} kr til og med ${graveringKampanje.frist}.`}
                </>
              )}
            </Smaatekst>
          </Prisboks>
        </Panel>
      </Arbeidsbord>

      {foresporsel && (
        <GraveringForesporselModal
          ordre={ordre}
          onClose={() => settForesporsel(false)}
          vedSending={vedSending}
          gavekort={gavekort?.kode}
          kvittering={
            selgerGavekort ? (
              <GavekortKvittering kode={kode} beskrivelse={beskriv(hoved)} fra={gave.fra.trim()} hilsen={gave.hilsen.trim()} />
            ) : undefined
          }
        />
      )}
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

const Visning = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  /* Fast høyde, ikke sideforhold: scenen må være lavere enn skjermen for
     at den skal bli stående mens man fyller ut stegene til høyre. */
  height: min(52vh, 460px);
  min-height: 260px;
  padding: 1.25rem 6%;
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

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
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

/** Tegningene er brede, så de står i et rutenett med plass til å se dem. */
const Tegninger = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
  gap: 0.5rem;
`

const Tegningknapp = styled(Knappbase)`
  display: grid;
  place-items: center;
  height: 4.6rem;
  padding: 0.5rem 0.6rem;
  border-radius: 14px;

  > svg {
    width: 100%;
    height: 100%;
    color: ${({ theme, $valgt }) => ($valgt ? theme.colors.accentInk : theme.colors.ink)};
  }

  span {
    font-size: ${({ theme }) => theme.fontSizes.xs};
    line-height: 1.5;
    color: ${({ theme }) => theme.colors.inkMuted};
    text-align: center;

    svg {
      width: 1rem;
      height: 1rem;
    }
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

const Gaveforklaring = styled.p<{ $boks?: boolean }>`
  grid-column: 1 / -1;
  margin: 0;
  padding: ${({ $boks }) => ($boks ? '1.1rem 1.2rem' : '0')};
  border-radius: 18px;
  background: ${({ theme, $boks }) => ($boks ? theme.colors.accentSoft : 'transparent')};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.accentInk};

  strong {
    display: block;
    margin-bottom: 0.2rem;
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`

/** Gavekortet som løses inn, øverst i panelet. */
const Gavekortboks = styled.div`
  display: flex;
  gap: 1rem;
  padding: 1.25rem 1.35rem;
  border-radius: 20px;
  background: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.accentInk};

  > svg {
    flex: none;
    margin-top: 0.25rem;
    font-size: 1.3rem;
    color: ${({ theme }) => theme.colors.accent};
  }

  strong {
    display: block;
    font-size: 1.15rem;
    letter-spacing: -0.02em;
  }

  span,
  em,
  small {
    display: block;
    margin-top: 0.25rem;
  }

  small {
    margin-top: 0.6rem;
    font-size: ${({ theme }) => theme.fontSizes.sm};
    line-height: 1.55;
  }
`
