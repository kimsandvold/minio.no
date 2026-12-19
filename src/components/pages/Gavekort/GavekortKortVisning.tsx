import styled from 'styled-components'
import { datoTekst, kr, visGavekode } from '../../../services/planGavekortService'

interface Props {
  /** null = beløpet er ikke gyldig ennå (forhåndsvisning). */
  belop: number | null
  til?: string
  fra?: string
  hilsen?: string
  /** Mangler i forhåndsvisningen – da vises en plassholder. */
  kode?: string
  gyldigTil?: string
  /** Stempel over kortet: «Innløst», «Utløpt». */
  stempel?: string
}

/**
 * Selve gavekortet – brukt i forhåndsvisningen mens giveren skriver, på
 * kvitteringen (også når det skrives ut) og når mottakeren løser det inn.
 *
 * Grafitt med blåkopi-rutenett og en strektegning av en bod med mål, så
 * kortet ser ut som det det gir: en byggeplan.
 */
export default function GavekortKortVisning({ belop, til, fra, hilsen, kode, gyldigTil, stempel }: Props) {
  return (
    <Kort aria-label={`Gavekort${belop ? ` på ${kr(belop)}` : ''}${til ? ` til ${til}` : ''}`}>
      <Strek aria-hidden viewBox="0 0 220 170" fill="none">
        {/* Bod i fasade: vegger, saltak, dør og vindu */}
        <path d="M40 150 V78 L110 30 L180 78 V150 Z" />
        <path d="M30 85 L110 26 L190 85" />
        <rect x="62" y="98" width="34" height="52" />
        <path d="M90 125 h-3" />
        <rect x="124" y="96" width="34" height="26" />
        <path d="M141 96 v26 M124 109 h34" />
        {/* Mållinjer */}
        <path className="maal" d="M40 162 H180 M40 158 v8 M180 158 v8" />
        <path className="maal" d="M200 150 V30 M196 150 h8 M196 30 h8" />
        <text x="110" y="169" textAnchor="middle">2400</text>
        <text x="212" y="94" textAnchor="middle" transform="rotate(90 212 94)">2250</text>
      </Strek>

      <Topp>
        <Merke>Minio</Merke>
        <Type>Gavekort · byggeplaner</Type>
      </Topp>

      <Midt>
        <Belop>{belop ? kr(belop) : '– kr'}</Belop>
        {til && <Til>Til {til}</Til>}
        {hilsen && <Hilsen>«{hilsen}»</Hilsen>}
        {fra && <Fra>Fra {fra}</Fra>}
      </Midt>

      <Bunn>
        <div>
          <small>Gavekode</small>
          <Kode $plassholder={!kode}>{kode ? visGavekode(kode) : 'XXXX-XXXX'}</Kode>
        </div>
        <Bruk>
          Løs inn på <b>minio.no/gavekort/los-inn</b>
          {gyldigTil && <><br />Gyldig til {datoTekst(gyldigTil)}</>}
        </Bruk>
      </Bunn>

      {stempel && <Stempel>{stempel}</Stempel>}
    </Kort>
  )
}

const Kort = styled.article`
  position: relative;
  overflow: hidden;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  width: 100%;
  max-width: 560px;
  min-height: 330px;
  padding: clamp(1.35rem, 3.5vw, 2rem);
  border-radius: 22px;
  color: #f5f1ea;
  background-color: #211f1c;
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgba(168, 81, 44, 0.34), transparent 58%),
    radial-gradient(70% 70% at 100% 100%, rgba(224, 137, 95, 0.12), transparent 60%),
    linear-gradient(rgba(255, 246, 238, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 246, 238, 0.05) 1px, transparent 1px);
  background-size: 100% 100%, 100% 100%, 22px 22px, 22px 22px;
  box-shadow:
    0 1px 0 rgba(255, 255, 255, 0.08) inset,
    0 30px 60px -28px rgba(28, 26, 24, 0.55),
    0 12px 24px -16px rgba(28, 26, 24, 0.4);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;

  @media print {
    box-shadow: none;
  }
`

const Strek = styled.svg`
  position: absolute;
  z-index: -1;
  right: 6px;
  top: 64px;
  width: min(42%, 210px);
  stroke: rgba(245, 241, 234, 0.2);
  stroke-width: 1.2;
  stroke-linejoin: round;

  .maal {
    stroke: rgba(224, 137, 95, 0.5);
    stroke-width: 0.9;
  }
  text {
    fill: rgba(224, 137, 95, 0.7);
    stroke: none;
    font: 500 8px ${({ theme }) => theme.fonts.mono};
  }
`

const Topp = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
`

const Merke = styled.span`
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: -0.02em;
`

const Type = styled.span`
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #e0895f;
`

const Midt = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.35rem;
  max-width: 34ch;
`

const Belop = styled.strong`
  font-size: clamp(2.6rem, 8vw, 3.6rem);
  font-weight: 650;
  line-height: 1;
  letter-spacing: -0.045em;
  font-variant-numeric: tabular-nums;
`

const Til = styled.span`
  margin-top: 0.4rem;
  font-size: 1.05rem;
  font-weight: 500;
`

const Hilsen = styled.p`
  margin: 0.2rem 0 0;
  font-size: 0.98rem;
  font-style: italic;
  line-height: 1.45;
  color: rgba(245, 241, 234, 0.82);
  white-space: pre-line;
  overflow-wrap: anywhere;
`

const Fra = styled.span`
  margin-top: 0.25rem;
  font-size: 0.92rem;
  color: rgba(245, 241, 234, 0.68);
`

const Bunn = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  padding-top: 1rem;
  border-top: 1px solid rgba(255, 246, 238, 0.14);

  small {
    display: block;
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: rgba(245, 241, 234, 0.6);
  }
`

const Kode = styled.span<{ $plassholder: boolean }>`
  display: block;
  margin-top: 0.2rem;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: clamp(1.25rem, 4vw, 1.6rem);
  font-weight: 600;
  letter-spacing: 0.12em;
  color: ${({ $plassholder }) => ($plassholder ? 'rgba(245, 241, 234, 0.35)' : '#f5f1ea')};
`

const Bruk = styled.p`
  margin: 0;
  font-size: 0.74rem;
  line-height: 1.5;
  text-align: right;
  color: rgba(245, 241, 234, 0.6);
  b { font-weight: 600; color: rgba(245, 241, 234, 0.85); }
`

const Stempel = styled.span`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-12deg);
  padding: 0.4rem 1.1rem;
  border: 2px solid #e0895f;
  border-radius: 10px;
  color: #e0895f;
  font-size: 1.4rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  background: rgba(33, 31, 28, 0.7);
`
