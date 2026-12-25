import { useRef, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { opprettForesporsel } from '../../../services/foresporselService'
import type { ForesporselType } from '../../../types/foresporsel'
import { foresporselTypeLabel } from '../../../types/foresporsel'
import { bestillByggeplan } from '../../../services/vippsService'
import { trackKjop } from '../../../utils/analytics'
import { ryddKunde, validerKunde } from '../../../types/kunde'

const formatKr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

interface Props {
  type: ForesporselType
  produktId: string
  produktNavn: string
  designNavn: string
  sammendrag: string
  /** Alle valg som lesbar tekst (konfigTekst) – følger med forespørselen. */
  konfigurasjon: string
  config: Record<string, number | string | boolean>
  overrides: Record<string, unknown>
  maal: string
  arealTekst: string
  estimatKr: number
  /** Små gjør-det-selv-prosjekter: vis verken areal eller materialkostnad. */
  utenMaterialpris?: boolean
  prisEstimatKr: number
  /** Vis «Avtales» i stedet for et utregnet prisestimat. */
  prisAvtales?: boolean
  /** Kampanje på bygging. Et utregnet prisestimat har allerede trukket den fra. */
  rabattProsent?: number
  userId: string
  userEmail: string
  /** Designets Firestore-id. Påkrevd for type 'byggeplan'. */
  designId?: string
  onClose: () => void
  /** Byggeplanen er bestilt og låst opp – gå til nedlastingen. */
  onKlar?: () => void
  /**
   * Kortbetaling (Stripe) som alternativ til faktura – bare for 'byggeplan'.
   * Sender kunden til Stripe; returnerer en feilmelding hvis det ikke gikk.
   */
  onKort?: () => Promise<string | void>
}

const TITLER: Record<ForesporselType, { tittel: string; ingress: string; ikon: string }> = {
  ferdig: {
    tittel: 'Forespør om bygging',
    ingress: 'Vi tar på oss bygging når vi har ledig tid. Send en forespørsel, så svarer vi om vi har tid, når det passer og hva det koster. Det er uforpliktende.',
    ikon: 'faHammer',
  },
  materialpakke: {
    tittel: 'Forespør materialpakke',
    ingress: 'Vi kapper trelasten etter kapplista så du kan bygge selv. Skriv gjerne litt om ønsker eller spørsmål – så tar vi kontakt med et uforpliktende tilbud.',
    ikon: 'faBoxOpen',
  },
  byggeplan: {
    tittel: 'Be om byggeplan',
    ingress: 'Fyll inn navn og adresse til fakturaen. Du kan laste ned byggeplanen med én gang – fakturaen kommer på e-post.',
    ikon: 'faFilePdf',
  },
}

export default function ForesporselModal(props: Props) {
  const t = TITLER[props.type]
  const [melding, setMelding] = useState('')
  /*
   * Byggeplanen faktureres, og da holder det ikke med e-posten Google gir oss:
   * fakturaen trenger fullt navn og adresse, og vi trenger mobil for å nå
   * kunden om noe skurrer. Bare påkrevd for 'byggeplan' – de uforpliktende
   * forespørslene skal ha lav terskel.
   */
  const [fulltNavn, setFulltNavn] = useState('')
  const [mobil, setMobil] = useState('')
  const [adresse, setAdresse] = useState('')
  const [postnr, setPostnr] = useState('')
  const [poststed, setPoststed] = useState('')
  const [status, setStatus] = useState<'idle' | 'sender' | 'ok' | 'feil'>('idle')
  // Byggeplanen gjøres tilgjengelig før fakturaen er betalt. Angreretten
  // bortfaller da bare hvis kunden uttrykkelig har samtykket til at leveringen
  // starter straks (angrerettloven § 22 f. ledd bokstav n) – derfor er dette
  // et aktivt valg her, og ikke bare en setning i salgsbetingelsene.
  const [samtykke, setSamtykke] = useState(false)
  const krevSamtykke = props.type === 'byggeplan'
  // Samme samtykke kreves før kortbetaling – egen avkrysning ved kortknappen.
  const [kortSamtykke, setKortSamtykke] = useState(false)
  const [kortStatus, setKortStatus] = useState<'idle' | 'sender' | string>('idle')
  const kortPa = krevSamtykke && !!props.onKort
  const betalKort = async () => {
    if (!props.onKort || kortStatus === 'sender') return
    setKortStatus('sender')
    const feil = await props.onKort()
    // Ved suksess sendes kunden videre til Stripe – står vi her, gikk det galt.
    setKortStatus(feil || 'idle')
  }
  const kundeOk = !krevSamtykke || !validerKunde({ fulltNavn, epost: props.userEmail, mobil, adresse, postnr, poststed })
  // `status` i closuren er utdatert ved et raskt dobbeltklikk – ref-en stopper
  // det andre kallet før knappen rekker å bli deaktivert.
  const sender = useRef(false)

  const send = async () => {
    if (sender.current) return
    if (krevSamtykke && !samtykke) return
    if (krevSamtykke && !kundeOk) return
    sender.current = true
    setStatus('sender')
    try {
      // Byggeplan-forespørsler må gå via serveren: den lager tilgangskoden og
      // lagrer den utenfor kundens rekkevidde (se api/plan/bestill.ts).
      if (props.type === 'byggeplan') {
        if (!props.designId) { setStatus('feil'); return }
        const kunde = ryddKunde({ fulltNavn, epost: props.userEmail, mobil, adresse, postnr, poststed })
        const res = await bestillByggeplan(props.designId, {
          produktNavn: props.produktNavn,
          kunde,
          melding: melding.trim(),
          maal: props.maal,
          sammendrag: props.sammendrag,
          arealM2: props.arealTekst ? parseFloat(props.arealTekst.replace(',', '.')) || null : null,
          estimatKr: props.estimatKr,
        })
        if (res.ok) trackKjop('faktura', { id: props.produktId, navn: props.produktNavn, pris: props.prisEstimatKr })
        setStatus(res.ok ? 'ok' : 'feil')
        return
      }
      await opprettForesporsel({
        userId: props.userId,
        userEmail: props.userEmail,
        type: props.type,
        produktId: props.produktId,
        produktNavn: props.produktNavn,
        designNavn: props.designNavn,
        ...(props.designId ? { designId: props.designId } : {}),
        sammendrag: props.sammendrag,
        konfigurasjon: props.konfigurasjon,
        config: props.config,
        overrides: props.overrides,
        maal: props.maal,
        arealM2: props.arealTekst ? parseFloat(props.arealTekst.replace(',', '.')) || null : null,
        estimatKr: props.estimatKr,
        prisEstimatKr: props.prisEstimatKr,
        melding: melding.trim(),
      })
      setStatus('ok')
    } catch {
      setStatus('feil')
    } finally {
      sender.current = false
    }
  }

  return (
    <Overlay onClick={props.onClose}>
      <Box onClick={(e) => e.stopPropagation()}>
        <Close onClick={props.onClose} aria-label="Lukk"><Icon name="faXmark" /></Close>

        {status === 'ok' ? (
          <Sent>
            <SentIcon><Icon name="faCircleCheck" /></SentIcon>
            <h3>{props.type === 'byggeplan' ? 'Byggeplanen er klar' : 'Forespørsel sendt'}</h3>
            {props.type === 'byggeplan' ? (
              <p>
                Takk for bestillingen! Last ned «{props.designNavn}» nå. Du finner den også alltid under
                «Mine design», og fakturaen kommer på e-post til <strong>{props.userEmail}</strong>.
              </p>
            ) : (
              <p>Takk! Vi har fått «{props.designNavn}» med alle mål og materialer, og svarer på <strong>{props.userEmail}</strong>{props.type === 'ferdig' ? ' om vi har tid til å bygge, og hva det koster.' : ' med et uforpliktende tilbud.'}</p>
            )}
            {props.type === 'byggeplan' && props.onKlar ? (
              <Primary onClick={props.onKlar}><Icon name="faDownload" /> Last ned byggeplan (PDF)</Primary>
            ) : (
              <Primary onClick={props.onClose}>Lukk</Primary>
            )}
          </Sent>
        ) : (
          <>
            <IconTop><Icon name={t.ikon} /></IconTop>
            <h3>{kortPa ? 'Kjøp byggeplan' : t.tittel}</h3>
            <p className="ingress">
              {kortPa
                ? 'Betal med kort og få byggeplanen med én gang – eller bestill mot faktura lenger ned.'
                : t.ingress}
            </p>

            <Card>
              <CardHead>
                <span>{props.produktNavn}</span>
                <b>{props.designNavn}</b>
              </CardHead>
              <Rows>
                <Row><em>Type</em><span>{foresporselTypeLabel[props.type]}</span></Row>
                <Row><em>Mål</em><span>{props.maal}</span></Row>
                {!props.utenMaterialpris && <Row><em>Areal</em><span>{props.arealTekst}</span></Row>}
                {!props.utenMaterialpris && <Row><em>Materialkostnad</em><span>{formatKr(props.estimatKr)}</span></Row>}
                <Row>
                  <em>{props.type === 'byggeplan' || props.prisAvtales ? 'Pris' : 'Prisestimat'}</em>
                  <span>{props.prisAvtales ? 'Avtales' : <>{props.type === 'byggeplan' ? '' : 'fra '}{formatKr(props.prisEstimatKr)}</>}{props.rabattProsent ? ` (${props.rabattProsent} % rabatt)` : ''}</span>
                </Row>
              </Rows>
              <Spec>{props.sammendrag}</Spec>
            </Card>

            {kortPa && (
              <KortBlokk>
                <Samtykke>
                  <input
                    id="samtykke-kort-bestilling"
                    type="checkbox"
                    checked={kortSamtykke}
                    onChange={(e) => setKortSamtykke(e.target.checked)}
                  />
                  <label htmlFor="samtykke-kort-bestilling">
                    Jeg vil ha byggeplanen med én gang etter betaling, og vet at{' '}
                    <strong>angreretten da bortfaller</strong>.
                  </label>
                </Samtykke>
                <Primary onClick={() => void betalKort()} disabled={!kortSamtykke || kortStatus === 'sender'}>
                  {kortStatus === 'sender'
                    ? (<><Icon name="faSpinner" spin /> Sender deg til betaling …</>)
                    : (<><Icon name="faLock" /> Betal med kort – {formatKr(props.prisEstimatKr)}</>)}
                </Primary>
                <KortInfo>Kort, Apple Pay eller Google Pay via Stripe.</KortInfo>
                {kortStatus !== 'idle' && kortStatus !== 'sender' && (
                  <Feil><Icon name="faTriangleExclamation" /> {kortStatus}</Feil>
                )}
                <Skille><span>eller bestill mot faktura</span></Skille>
              </KortBlokk>
            )}

            {krevSamtykke && (
              <>
                <Label htmlFor="kunde-navn">Fullt navn <span>(til fakturaen)</span></Label>
                <Felt id="kunde-navn" required autoComplete="name" placeholder="Fornavn Etternavn"
                      value={fulltNavn} onChange={(e) => setFulltNavn(e.target.value)} />
                <Label htmlFor="kunde-mobil">Mobil</Label>
                <Felt id="kunde-mobil" required type="tel" autoComplete="tel" placeholder="123 45 678"
                      value={mobil} onChange={(e) => setMobil(e.target.value)} />
                <Label htmlFor="kunde-adresse">Adresse</Label>
                <Felt id="kunde-adresse" required autoComplete="street-address" placeholder="Gate og husnummer"
                      value={adresse} onChange={(e) => setAdresse(e.target.value)} />
                <Rad2>
                  <div>
                    <Label htmlFor="kunde-postnr">Postnr.</Label>
                    <Felt id="kunde-postnr" required inputMode="numeric" maxLength={4} autoComplete="postal-code"
                          placeholder="2624" value={postnr}
                          onChange={(e) => setPostnr(e.target.value.replace(/\D/g, ''))} />
                  </div>
                  <div>
                    <Label htmlFor="kunde-poststed">Poststed</Label>
                    <Felt id="kunde-poststed" required autoComplete="address-level2" placeholder="Lillehammer"
                          value={poststed} onChange={(e) => setPoststed(e.target.value)} />
                  </div>
                </Rad2>
              </>
            )}

            {!krevSamtykke && (
              <>
                <Label htmlFor="melding">Din melding <span>(valgfritt)</span></Label>
                <Textarea
                  id="melding"
                  value={melding}
                  onChange={(e) => setMelding(e.target.value)}
                  rows={4}
                  placeholder="F.eks. ønsket tidsrom, leveringssted, spørsmål om materialer …"
                />
              </>
            )}

            {krevSamtykke && (
              <Samtykke>
                <input
                  id="samtykke-levering"
                  type="checkbox"
                  checked={samtykke}
                  onChange={(e) => setSamtykke(e.target.checked)}
                />
                <label htmlFor="samtykke-levering">
                  Jeg bestiller byggeplanen til {formatKr(props.prisEstimatKr)} og vil ha den med én
                  gang. Jeg vet at <strong>angreretten da bortfaller</strong>, og at fakturaen skal
                  betales selv om jeg ikke laster den ned.
                </label>
              </Samtykke>
            )}

            {status === 'feil' && <Feil><Icon name="faTriangleExclamation" /> Kunne ikke sende. Prøv igjen.</Feil>}

            <Primary onClick={send} disabled={status === 'sender' || (krevSamtykke && (!samtykke || !kundeOk))}>
              {status === 'sender' ? (<><Icon name="faSpinner" spin /> Sender …</>) : (<><Icon name={krevSamtykke ? 'faLock' : 'faPaperPlane'} /> {krevSamtykke ? `Bestill – ${formatKr(props.prisEstimatKr)}` : 'Send forespørsel'}</>)}
            </Primary>
            <Hint>
              {krevSamtykke
                ? <>Betal med faktura på e-post. Se <a href="/salgsbetingelser" target="_blank" rel="noopener noreferrer">salgsbetingelsene</a>.</>
                : 'Vi lagrer designet ditt og svarer på e-post. Uforpliktende.'}
            </Hint>
          </>
        )}
      </Box>
    </Overlay>
  )
}

const Overlay = styled.div`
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

const Box = styled.div`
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

const Close = styled.button`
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

const IconTop = styled.div`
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

const Card = styled.div`
  border-radius: 16px;
  padding: 0.95rem 1rem;
  margin-bottom: 1.2rem;
  background: #f5f6f8;
`

const CardHead = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding-bottom: 0.65rem;
  margin-bottom: 0.65rem;
  border-bottom: 1px solid rgba(20, 24, 32, 0.08);
  span { font-size: 0.74rem; font-weight: 500; color: #6b7280; }
  b { font-size: 1rem; font-weight: 600; color: #1f2329; }
`

const Rows = styled.div`
  display: grid;
  gap: 0.35rem;
`

const Row = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  em { font-style: normal; font-size: 0.8rem; color: #6b7280; }
  span { font-size: 0.86rem; font-weight: 600; color: #1f2329; font-variant-numeric: tabular-nums; }
`

const Spec = styled.div`
  margin-top: 0.7rem;
  padding-top: 0.65rem;
  border-top: 1px solid rgba(20, 24, 32, 0.08);
  font-size: 0.75rem;
  color: #6b7280;
  line-height: 1.5;
`

const Label = styled.label`
  display: block;
  margin-bottom: 0.4rem;
  font-size: 0.82rem;
  font-weight: 600;
  color: #1f2329;
  span { font-weight: 400; color: #6b7280; }
`

const Felt = styled.input`
  width: 100%;
  height: 46px;
  padding: 0 0.85rem;
  margin-bottom: 0.75rem;
  background: #fff;
  border: 1px solid rgba(20, 24, 32, 0.15);
  border-radius: 12px;
  color: #1f2329;
  font-family: inherit;
  font-size: 0.92rem;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
  &::placeholder { color: #9ca3af; }
  &:focus { border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.2); }
`

const Rad2 = styled.div`
  display: grid;
  grid-template-columns: 6.5rem 1fr;
  gap: 0.6rem;
`

const Textarea = styled.textarea`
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

const KortBlokk = styled.div`
  margin: 0 0 0.4rem;
`

const KortInfo = styled.p`
  margin: 0.5rem 0 0 !important;
  text-align: center;
  font-size: 0.75rem !important;
  color: #6b7280 !important;
`

const Skille = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 1.2rem 0 0.4rem;
  color: #9ca3af;
  font-size: 0.75rem;
  &::before, &::after { content: ''; flex: 1; height: 1px; background: rgba(20, 24, 32, 0.1); }
`

const Samtykke = styled.div`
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

const Feil = styled.p`
  margin: 0.7rem 0 0;
  font-size: 0.8rem;
  color: #b23b2e;
  display: flex;
  align-items: center;
  gap: 0.4rem;
`

const Primary = styled.button`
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

const Hint = styled.p`
  margin: 0.75rem 0 0;
  font-size: 0.75rem;
  color: #9ca3af;
  text-align: center;
`

const Sent = styled.div`
  text-align: center;
  padding: 0.5rem 0;
  p { font-size: 0.9rem; color: #6b7280; line-height: 1.6; margin: 0 0 1.2rem; }
  strong { color: #1f2329; }
`

const SentIcon = styled.div`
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
