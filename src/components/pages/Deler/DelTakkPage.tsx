import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import styled from 'styled-components'
import Navbar from '../../layout/Navbar'
import Footer from '../../layout/Footer'
import { useSEO } from '../../../hooks/useSEO'
import { tomBestilling } from '../../../deler/useBestilling'
import { hentDelOrdre, type DelOrdre } from '../../../services/delService'
import { fraFlat, SLANGEADAPTER_STI } from '../../../deler/slangeadapter'
import ProduktarkKnapp from './ProduktarkKnapp'

type Tilstand = { t: 'laster' } | { t: 'klar'; ordre: DelOrdre } | { t: 'ubetalt' } | { t: 'feil' }

/** /deler/takk?session=… – kunden kommer hit fra Stripe. */
export default function DelTakkPage() {
  const sessionId = useSearchParams()[0].get('session') ?? ''
  const [s, sett] = useState<Tilstand>(sessionId ? { t: 'laster' } : { t: 'feil' })

  useSEO({ title: 'Bestillingen din | Minio', description: 'Kvittering for bestilling av slangeadapter.', noindex: true })

  useEffect(() => {
    if (!sessionId) return
    let aktiv = true
    let timer: ReturnType<typeof setTimeout>
    // Betalingen kan bruke noen sekunder på å bli bekreftet, og nettet kan glippe.
    const spor = async (forsok: number) => {
      const svar = await hentDelOrdre(sessionId).catch(() => null)
      if (!aktiv) return
      if (svar?.betalt && svar.ordre) {
        tomBestilling()
        return sett({ t: 'klar', ordre: svar.ordre })
      }
      if (forsok < 5) timer = setTimeout(() => void spor(forsok + 1), 2000)
      else sett({ t: svar ? 'ubetalt' : 'feil' })
    }
    void spor(1)
    return () => { aktiv = false; clearTimeout(timer) }
  }, [sessionId])

  return (
    <>
      <Navbar />
      <Hoved id="main-content">
        {s.t === 'laster' && <p role="status">Henter bestillingen …</p>}
        {s.t === 'klar' && (
          <>
            <h1>Takk for bestillingen</h1>
            <p>Vi har fått betalingen på {s.ordre.totalKr.toLocaleString('nb-NO')} kr{s.ordre.epost && <>, og har kvitteringen klar til <b>{s.ordre.epost}</b></>}.</p>
            <pre>{s.ordre.spesifikasjon}</pre>
            {s.ordre.deler && <p><ProduktarkKnapp deler={s.ordre.deler.map(fraFlat)} /><small>Tegning, mål, montering og bruk. Ta vare på det, så er det lett å bestille flere.</small></p>}
            <p>Oppdager du en feil i målene? <Link to="/kontakt?subject=Slangeadapter">Si fra med en gang</Link>, så retter vi det før vi skriver ut.</p>
          </>
        )}
        {s.t === 'ubetalt' && (
          <>
            <h1>Betalingen er ikke fullført</h1>
            <p>Du er ikke belastet. <Link to={SLANGEADAPTER_STI}>Gå tilbake til adapteren</Link> og prøv igjen.</p>
          </>
        )}
        {s.t === 'feil' && (
          <>
            <h1>Vi fant ikke bestillingen</h1>
            <p>Har du betalt, er bestillingen likevel trygg hos oss. <Link to="/kontakt?subject=Slangeadapter">Ta kontakt</Link>, så finner vi den.</p>
          </>
        )}
      </Hoved>
      <Footer />
    </>
  )
}

const Hoved = styled.main`
  max-width: 640px;
  min-height: 60vh;
  margin: 0 auto;
  padding: 8rem 1.25rem 5rem;
  line-height: 1.6;
  color: #3a3f47;
  h1 { margin: 0 0 1rem; font-size: clamp(1.7rem, 4vw, 2.3rem); letter-spacing: -0.03em; color: #1f2329; }
  pre { margin: 1.5rem 0; padding: 1.25rem; border-radius: 18px; background: #f3f4f6; font: inherit; font-size: 0.9rem; white-space: pre-wrap; }
  p:has(small) { margin-bottom: 1.5rem; }
  small { display: block; margin-top: 0.5rem; color: #646b77; }
  a { color: #bf4b1c; }
`
