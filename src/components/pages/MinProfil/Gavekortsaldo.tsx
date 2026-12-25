import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import Icon from '../../shared/Icon'
import { datoTekst, hentKreditt, hentMineGavekort, innlosPlanGavekort, kr, rensGavekode, visGavekode, type MittGavekort } from '../../../services/planGavekortService'

/**
 * Gavekortsaldo på Min profil: hvor mye som står på kontoen, og et felt for å
 * løse inn et gavekort uten å gå via lenken. Saldoen trekkes automatisk når
 * kunden kjøper en byggeplan med kort.
 *
 * Under: gavekortene kunden selv har kjøpt (gitt bort) mens hun var
 * innlogget, med lenke til kortet så det kan skrives ut eller deles på nytt.
 */
export default function Gavekortsaldo() {
  const [saldo, setSaldo] = useState<number | null>(null)
  const [kode, setKode] = useState('')
  const [busy, setBusy] = useState(false)
  const [melding, setMelding] = useState<{ ok: boolean; tekst: string } | null>(null)
  const [gitt, setGitt] = useState<MittGavekort[]>([])

  useEffect(() => {
    let avbrutt = false
    hentKreditt().then((s) => { if (!avbrutt) setSaldo(s) }).catch(() => { if (!avbrutt) setSaldo(0) })
    hentMineGavekort().then((k) => { if (!avbrutt) setGitt(k) }).catch(() => {})
    return () => { avbrutt = true }
  }, [])

  const losInn = async (e: FormEvent) => {
    e.preventDefault()
    if (rensGavekode(kode).length !== 8) { setMelding({ ok: false, tekst: 'Gavekoden har 8 tegn, f.eks. K7Q2-M9XA.' }); return }
    setBusy(true)
    setMelding(null)
    try {
      const r = await innlosPlanGavekort(kode)
      setSaldo(r.saldo)
      setKode('')
      setMelding({ ok: true, tekst: r.alleredeInnlost ? 'Gavekortet står allerede på kontoen din.' : `${kr(r.belop)} er lagt til.` })
    } catch (err) {
      setMelding({ ok: false, tekst: err instanceof Error ? err.message : 'Kunne ikke løse inn gavekortet.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Seksjon aria-labelledby="gavekort-tittel">
      <Topp>
        <div>
          <h2 id="gavekort-tittel"><Icon name="faGift" /> Gavekort</h2>
          <p>
            {saldo === null
              ? 'Henter saldo …'
              : saldo > 0
                ? <>Du har <strong>{kr(saldo)}</strong> til byggeplaner. Det trekkes automatisk når du kjøper.</>
                : 'Ingen gavekortsaldo. Har du fått et gavekort, løser du det inn her.'}
          </p>
        </div>
        {saldo !== null && saldo > 0 && <Saldo>{kr(saldo)}</Saldo>}
      </Topp>
      <Skjema onSubmit={losInn}>
        <input
          value={kode}
          onChange={(e) => setKode(visGavekode(rensGavekode(e.target.value)))}
          placeholder="Gavekode – XXXX-XXXX"
          aria-label="Gavekode"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={9}
        />
        <button type="submit" disabled={busy}>{busy ? <Icon name="faSpinner" spin /> : 'Løs inn'}</button>
      </Skjema>
      {melding && <Melding $ok={melding.ok} role="status">{melding.tekst}</Melding>}
      {saldo !== null && saldo > 0 && (
        <Lenker>
          <Link to="/produkter#ferdige-design">Se byggeplanene <Icon name="faArrowRight" /></Link>
          <Link to="/designverktoy">Design ditt eget <Icon name="faArrowRight" /></Link>
        </Lenker>
      )}
      {gitt.length > 0 && (
        <Gitt>
          <h3>Gavekort du har gitt</h3>
          <ul>
            {gitt.map((k) => (
              <li key={k.kode}>
                <div>
                  <strong>{kr(k.belop)}{k.til ? ` til ${k.til}` : ''}</strong>
                  <small>
                    <code>{visGavekode(k.kode)}</code> · {k.status === 'innlost' ? 'Løst inn' : k.utlopt ? 'Utløpt' : `Ikke løst inn · gyldig til ${datoTekst(k.gyldigTil)}`}
                  </small>
                </div>
                <Link to={`/gavekort/takk?session=${encodeURIComponent(k.sessionId)}`}>Vis og del <Icon name="faArrowRight" /></Link>
              </li>
            ))}
          </ul>
        </Gitt>
      )}
    </Seksjon>
  )
}

const Seksjon = styled.section`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 16px;
  background: ${({ theme }) => theme.colors.surface};

  h2 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 1.15rem;
    color: ${({ theme }) => theme.colors.ink};
    svg { color: ${({ theme }) => theme.colors.accent}; font-size: 0.9em; }
  }
  p { margin: 0.35rem 0 0; font-size: 0.95rem; line-height: 1.55; color: ${({ theme }) => theme.colors.inkMuted}; }
  strong { color: ${({ theme }) => theme.colors.ink}; }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) { padding: 1.2rem; }
`

const Topp = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
`

const Saldo = styled.span`
  flex: none;
  padding: 0.4rem 0.8rem;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.accentInk};
  font-weight: 650;
  font-variant-numeric: tabular-nums;
`

const Skjema = styled.form`
  display: flex;
  gap: 0.5rem;
  input {
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0 0.9rem;
    border: 1px solid ${({ theme }) => theme.colors.borderStrong};
    border-radius: 12px;
    background: ${({ theme }) => theme.colors.paper};
    color: ${({ theme }) => theme.colors.ink};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 1rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    &::placeholder { font-family: ${({ theme }) => theme.fonts.body}; letter-spacing: 0; text-transform: none; }
    &:focus { outline: none; border-color: ${({ theme }) => theme.colors.accent}; box-shadow: 0 0 0 3px ${({ theme }) => theme.colors.accentSoft}; }
  }
  button {
    flex: none;
    min-width: 92px;
    height: 44px;
    padding: 0 1rem;
    border: 0;
    border-radius: 12px;
    background: ${({ theme }) => theme.colors.ink};
    color: ${({ theme }) => theme.colors.inkInverted};
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    &:disabled { opacity: 0.6; }
  }
`

const Melding = styled.p<{ $ok: boolean }>`
  margin: -0.3rem 0 0 !important;
  font-size: 0.88rem !important;
  color: ${({ theme, $ok }) => ($ok ? theme.colors.success : theme.colors.error)} !important;
`

const Gitt = styled.div`
  padding-top: 1rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  h3 { margin: 0 0 0.6rem; font-size: 0.95rem; color: ${({ theme }) => theme.colors.ink}; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  strong { display: block; font-size: 0.95rem; }
  small { font-size: 0.84rem; color: ${({ theme }) => theme.colors.inkMuted}; }
  code { font-size: 0.84rem; letter-spacing: 0.08em; }
  a {
    display: inline-flex; align-items: center; gap: 0.35rem; flex: none;
    font-size: 0.88rem; font-weight: 600; color: ${({ theme }) => theme.colors.accent}; text-decoration: none;
    svg { font-size: 0.8em; }
  }
`

const Lenker = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
  a {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.92rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.accent};
    text-decoration: none;
    svg { font-size: 0.8em; }
  }
`
