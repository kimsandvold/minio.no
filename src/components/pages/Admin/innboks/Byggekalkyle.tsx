import { useEffect, useState } from 'react'
import styled from 'styled-components'
import Icon from '../../../shared/Icon'
import type { DesignForesporsel } from '../../../../types/foresporsel'
import { hentByggeInnstillinger } from '../../../../services/byggeinnstillingerService'
import { rabattFor, regnPris, STANDARD_BYGGEINNSTILLINGER, timerForDesign, type Byggekalkyle } from '../../../../utils/byggekalkyle'
import { Primaer } from '../AdminKort'
import { bp, t } from '../adminTokens'

const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
type Felt = Exclude<keyof Byggekalkyle, 'pris'>

const FELT: { id: Felt; navn: string }[] = [
  { id: 'timer', navn: 'Timer' },
  { id: 'timepris', navn: 'Timepris (kr)' },
  { id: 'materialKr', navn: 'Materialer (kr)' },
  { id: 'paaslagProsent', navn: 'Påslag materialer (%)' },
  { id: 'rabattProsent', navn: 'Rabatt (%)' },
  { id: 'annetKr', navn: 'Frakt og annet (kr)' },
]

/** Utgangspunktet: lagret kalkyle, ellers byggetidene fra /admin/byggetid skalert til kundens mål. */
async function utgangspunkt(f: DesignForesporsel): Promise<{ k: Omit<Byggekalkyle, 'pris'>; kilde: string }> {
  if (f.kalkyle) return { k: f.kalkyle, kilde: 'Lagret kalkyle.' }
  let kilde = ''
  const i = await hentByggeInnstillinger().catch(() => {
    kilde = 'Kunne ikke hente byggetidene dine, så dette er standardtall. '
    return STANDARD_BYGGEINNSTILLINGER
  })
  // Malene er store og hentes først når en byggeforespørsel åpnes.
  const { getTemplate } = await import('../../../../designer/registry')
  const mal = getTemplate(f.produktId)
  const egne = i.timer[f.produktId]
  let timer = egne ?? 3
  try {
    if (!mal) throw new Error('ukjent modell')
    timer = timerForDesign(mal, f.config, f.estimatKr, egne)
    kilde += egne
      ? `Din tid for standardstørrelsen (${String(egne).replace('.', ',')} t), justert til kundens mål.`
      : 'Anslag fra byggeplanen, justert til kundens mål. Sett din egen tid under Byggetid.'
  } catch {
    kilde += 'Timene er ikke justert til kundens mål. Sjekk dem selv.'
  }
  return { k: { timer, timepris: i.timepris, materialKr: f.estimatKr, paaslagProsent: i.paaslagProsent, annetKr: 0, rabattProsent: mal?.ferdigPris ? 0 : rabattFor(i, f.produktId) }, kilde }
}

export default function ByggekalkylePanel({ f, onLagre }: { f: DesignForesporsel; onLagre: (k: Byggekalkyle) => Promise<void> }) {
  const [felt, settFelt] = useState<Record<Felt, string> | null>(null)
  const [kilde, settKilde] = useState('')
  const [status, settStatus] = useState<'ro' | 'lagrer' | 'lagret' | 'feil'>('ro')

  // Bare når en ny forespørsel åpnes – ikke etter lagring, som ville skrevet over feltene.
  useEffect(() => {
    let aktiv = true
    void utgangspunkt(f).then((u) => {
      if (!aktiv) return
      settFelt(Object.fromEntries(FELT.map(({ id }) => [id, String(u.k[id]).replace('.', ',')])) as Record<Felt, string>)
      settKilde(u.kilde)
    })
    return () => { aktiv = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.id])

  if (!felt) return <Boks aria-busy="true">Regner ut pris …</Boks>

  const n = Object.fromEntries(FELT.map(({ id }) => [id, felt[id].trim() === '' ? NaN : Number(felt[id].replace(/\s/g, '').replace(',', '.'))])) as Record<Felt, number>
  const gyldig = Object.values(n).every((x) => Number.isFinite(x) && x >= 0) && n.rabattProsent < 100
  const sum = gyldig ? regnPris(n) : null

  const lagre = async () => {
    if (!sum) return
    settStatus('lagrer')
    try {
      await onLagre({ ...n, pris: sum.pris })
      settStatus('lagret')
    } catch {
      settStatus('feil')
    }
  }

  return (
    <Boks>
      <h4>Pris for å bygge</h4>
      <p>{kilde}</p>
      <Rutenett>
        {FELT.map(({ id, navn }) => (
          <label key={id}>
            <span>{navn}</span>
            <input inputMode="decimal" value={felt[id]} onChange={(e) => { settFelt({ ...felt, [id]: e.target.value }); settStatus('ro') }} />
          </label>
        ))}
      </Rutenett>
      <Sum>
        <div role="status">
          {sum ? (
            <>
              <b>{kr(sum.pris)}</b>
              <span>Materialer {kr(sum.materialer)} + arbeid {kr(sum.arbeid)}{n.annetKr > 0 && ` + annet ${kr(n.annetKr)}`}{sum.rabatt > 0 && ` − rabatt ${kr(sum.rabatt)}`}</span>
            </>
          ) : (
            <span>Fyll ut alle feltene med tall. Rabatten må være under 100 %.</span>
          )}
          {status === 'feil' && <span>Kunne ikke lagre. Prøv igjen.</span>}
        </div>
        <Primaer as="button" type="button" onClick={lagre} disabled={!sum || status === 'lagrer'}>
          <Icon name="faCheck" /> {status === 'lagrer' ? 'Lagrer …' : status === 'lagret' ? 'Lagret' : 'Lagre prisen'}
        </Primaer>
      </Sum>
    </Boks>
  )
}

const Boks = styled.section`
  padding: 1rem;
  border: 1px solid ${t.kant};
  border-radius: ${t.radiusLiten};
  background: ${t.flate};

  h4 { margin: 0; font-size: 0.98rem; color: ${t.blekk}; }
  > p { margin: 0.2rem 0 0.9rem; font-size: 0.82rem; color: ${t.dempet}; }
`

const Rutenett = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 0.75rem;

  label { display: grid; align-content: end; gap: 0.3rem; }
  span { font-size: 0.78rem; font-weight: 600; color: ${t.dempet}; }
  input {
    width: 100%;
    height: 44px;
    padding: 0 0.7rem;
    border: 1px solid ${t.kant};
    border-radius: ${t.radiusLiten};
    background: ${t.flate};
    color: ${t.blekk};
    font: inherit;
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
  }
  input:focus-visible { outline: 2px solid ${t.aksent}; outline-offset: 1px; }
`

const Sum = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1rem;

  > div { display: grid; gap: 0.1rem; }
  b { font-size: 1.35rem; color: ${t.blekk}; font-variant-numeric: tabular-nums; }
  span { font-size: 0.82rem; color: ${t.dempet}; }
  button:disabled { opacity: 0.5; cursor: default; }

  @media (max-width: ${bp.smal}) {
    flex-direction: column;
    align-items: stretch;
  }
`
