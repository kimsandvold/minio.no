import { useEffect, useState } from 'react'
import { useAuthContext } from '../../../context/AuthContext'
import { hentAlleFerdigDesign, hentPubliserteFerdigDesign } from '../../../services/ferdigDesignService'
import type { FerdigDesign } from '../../../types/ferdigDesign'

/** Hvor byggeplanene ligger. Bruk denne i lenker, så ingen går om omdirigeringen. */
export const FERDIGE_DESIGN = '/produkter#ferdige-design'

/**
 * Byggeplanene. `null` mens de hentes. Admin ser også utkast (skjulte design),
 * merket «Utkast» – ellers blir et skjult design umulig å finne igjen.
 */
export function useFerdigeDesign() {
  const { isAdmin } = useAuthContext()
  const [liste, setListe] = useState<FerdigDesign[] | null>(null)
  const [feil, setFeil] = useState(false)
  useEffect(() => {
    ;(isAdmin ? hentAlleFerdigDesign() : hentPubliserteFerdigDesign())
      .then(setListe)
      .catch(() => { setFeil(true); setListe([]) })
  }, [isAdmin])
  return { liste, feil }
}

export const SPORSMAL: { sp: string; svar: string }[] = [
  {
    sp: 'Hva er forskjellen på «Laget av Minio» og «Ferdige design»?',
    svar: '«Laget av Minio» er ferdige produkter vi lager på bestilling, som hundehus, kattehus, krakk og robotklippergarasje. «Ferdige design» er digitale byggeplaner (PDF) som du bygger etter selv.',
  },
  {
    sp: 'Kan Minio bygge et av designene for meg?',
    svar: 'De mindre modellene, som hagebenk, plantekasse, søppelbod, levegg, vedskjul og utedo, bygger vi på forespørsel når vi har ledig tid. Åpne modellen i designverktøyet og trykk «Vil du ha den ferdig bygget?». Det er uforpliktende. Store prosjekter som carport, garasje, terrasse og pergola selger vi bare som byggeplan.',
  },
  {
    sp: 'Kan jeg gi byggeplanen bort som gave?',
    svar: 'Ja. Du laster ned PDF-en og kan skrive den ut, legge den i en konvolutt eller sende den videre på e-post. Planen ligger også trygt under Min profil → Mine kjøp, så du kan laste den ned igjen når som helst. Usikker på hvilken plan eller hvilke mål? Gi et gavekort (minio.no/gavekort) – da velger mottakeren selv.',
  },
  {
    sp: 'Er materialer eller bygging med?',
    svar: 'Nei. Du kjøper en digital byggeplan. Du – eller snekkeren din – bygger etter planen, og materiallisten viser hva du må handle inn.',
  },
  {
    sp: 'Kan jeg endre mål før jeg kjøper?',
    svar: 'Ja. Trykk «Tilpass i 3D» på planen, endre mål og detaljer i designverktøyet, og kjøp planen for din versjon. Tegninger og lister regnes ut på nytt.',
  },
  {
    sp: 'Hvordan betaler jeg?',
    svar: 'Med kort, Apple Pay eller Google Pay via Stripe – eller mot faktura. Ved kortbetaling er planen klar med én gang.',
  },
  {
    sp: 'Kan jeg angre kjøpet?',
    svar: 'Byggeplanen er digitalt innhold som leveres med én gang. Når du ber om det og planen er levert, bortfaller angreretten. Se salgsbetingelsene for detaljer.',
  },
]

const SITE_URL = 'https://minio.no'

/** ItemList over byggeplanene, hver som et digitalt produkt (PDF), og spørsmålene. */
export function planJsonLd(liste: FerdigDesign[]) {
  return [
    ...(liste.length
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: 'Ferdige byggeplaner (PDF)',
            numberOfItems: liste.length,
            itemListElement: liste.map((f, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              url: `${SITE_URL}/ferdige-design/${f.id}`,
              name: `Byggeplan: ${f.navn} (PDF)`,
            })),
          },
        ]
      : []),
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: SPORSMAL.map((q) => ({
        '@type': 'Question',
        name: q.sp,
        acceptedAnswer: { '@type': 'Answer', text: q.svar },
      })),
    },
  ]
}
