import { useRef, useState } from 'react'
import Icon from '../../shared/Icon'
import { opprettForesporsel } from '../../../services/foresporselService'
import type { ForesporselType } from '../../../types/foresporsel'
import { foresporselTypeLabel } from '../../../types/foresporsel'
import { Overlay, Box, Close, IconTop, Card, CardHead, Rows, Row, Spec, Label, Textarea, Feil, Primary, Hint, Sent, SentIcon } from './modalStil'

const formatKr = (n: number) => `${n.toLocaleString('nb-NO')} kr`

/** Byggeplaner kjøpes med kort i designverktøyet – her er bare de uforpliktende. */
type Type = Exclude<ForesporselType, 'byggeplan'>

interface Props {
  type: Type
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
  /** Designets Firestore-id. */
  designId?: string
  onClose: () => void
}

const TITLER: Record<Type, { tittel: string; ingress: string; ikon: string }> = {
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
}

export default function ForesporselModal(props: Props) {
  const t = TITLER[props.type]
  const [melding, setMelding] = useState('')
  const [status, setStatus] = useState<'idle' | 'sender' | 'ok' | 'feil'>('idle')
  // `status` i closuren er utdatert ved et raskt dobbeltklikk – ref-en stopper
  // det andre kallet før knappen rekker å bli deaktivert.
  const sender = useRef(false)

  const send = async () => {
    if (sender.current) return
    sender.current = true
    setStatus('sender')
    try {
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
            <h3>Forespørsel sendt</h3>
            <p>Takk! Vi har fått «{props.designNavn}» med alle mål og materialer, og svarer på <strong>{props.userEmail}</strong>{props.type === 'ferdig' ? ' om vi har tid til å bygge, og hva det koster.' : ' med et uforpliktende tilbud.'}</p>
            <Primary onClick={props.onClose}>Lukk</Primary>
          </Sent>
        ) : (
          <>
            <IconTop><Icon name={t.ikon} /></IconTop>
            <h3>{t.tittel}</h3>
            <p className="ingress">{t.ingress}</p>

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
                  <em>{props.prisAvtales ? 'Pris' : 'Prisestimat'}</em>
                  <span>{props.prisAvtales ? 'Avtales' : <>fra {formatKr(props.prisEstimatKr)}</>}{props.rabattProsent ? ` (${props.rabattProsent} % rabatt)` : ''}</span>
                </Row>
              </Rows>
              <Spec>{props.sammendrag}</Spec>
            </Card>

            <Label htmlFor="melding">Din melding <span>(valgfritt)</span></Label>
            <Textarea
              id="melding"
              value={melding}
              onChange={(e) => setMelding(e.target.value)}
              rows={4}
              placeholder="F.eks. ønsket tidsrom, leveringssted, spørsmål om materialer …"
            />

            {status === 'feil' && <Feil><Icon name="faTriangleExclamation" /> Kunne ikke sende. Prøv igjen.</Feil>}

            <Primary onClick={send} disabled={status === 'sender'}>
              {status === 'sender' ? (<><Icon name="faSpinner" spin /> Sender …</>) : (<><Icon name="faPaperPlane" /> Send forespørsel</>)}
            </Primary>
            <Hint>Vi lagrer designet ditt og svarer på e-post. Uforpliktende.</Hint>
          </>
        )}
      </Box>
    </Overlay>
  )
}
