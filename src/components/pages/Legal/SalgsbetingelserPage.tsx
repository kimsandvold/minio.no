import { Link } from 'react-router-dom'
import { useSEO } from '../../../hooks/useSEO'
import { company } from '../../../data/company'
import LegalLayout from './LegalLayout'

export default function SalgsbetingelserPage() {
  useSEO({
    title: 'Salgsbetingelser – Minio',
    description:
      'Salgsbetingelser for kjøp av digitale byggeplaner og byggesøknadsunderlag fra Minio, basert på Forbrukertilsynets standard for forbrukerkjøp på nett.',
  })

  return (
    <LegalLayout
      title="Salgsbetingelser"
      intro="Vilkår for kjøp av digitale byggeplaner og byggesøknadsunderlag hos Minio."
      updated="19. desember 2026"
    >
      <h2>Innledning</h2>
      <p>
        Dette kjøpet er regulert av de nedenstående salgsbetingelsene for forbrukerkjøp av varer og
        digitale ytelser over Internett. Forbrukerkjøp over Internett reguleres hovedsakelig av
        avtaleloven, forbrukerkjøpsloven, markedsføringsloven, angrerettloven og ehandelsloven, og
        disse lovene gir forbrukeren ufravikelige rettigheter. Betingelsene er utarbeidet med
        utgangspunkt i Forbrukertilsynets standard salgsbetingelser og legger ikke begrensninger på
        de lovbestemte rettighetene, men opplyser om partenes viktigste rettigheter og plikter for
        handelen.
      </p>
      <p>
        Salgsbetingelsene og øvrig informasjon på nettsiden er tilgjengelig på norsk. Avtalen mellom
        kjøper og selger består av opplysningene selgeren gir om kjøpet i bestillingsløsningen på
        nettsiden (blant annet om ytelsens art og pris), eventuell direkte korrespondanse mellom
        partene (for eksempel e-post), samt disse salgsbetingelsene. Ved motstrid mellom
        opplysningene selgeren har gitt om kjøpet i bestillingsløsningen og det som fremgår av disse
        salgsbetingelsene, går opplysningene gitt i bestillingsløsningen foran, så fremt det ikke
        strider mot ufravikelig lovgivning.
      </p>

      <h2>1. Hva vi selger</h2>
      <p>
        Minio selger <strong>digitale ytelser</strong> knyttet til det gratis 3D-designverktøyet på
        nettsiden. Etter at du har tegnet prosjektet ditt, kan du kjøpe:
      </p>
      <ul>
        <li>
          <strong>Byggeplan</strong> – komplett byggeplan med materialliste, kappliste og målsatt
          arbeidstegning (PDF), tilpasset designet du har laget.
        </li>
        <li>
          <strong>Byggesøknadsunderlag</strong> – dokumentasjon til bruk ved søknad til kommunen.
        </li>
      </ul>
      <p>
        Ytelsene leveres digitalt (som nedlastbar fil / tilgang på nettsiden). Selve designverktøyet
        er gratis å bruke; det er kun byggeplanen og tilhørende underlag som er betalingsbelagt.
        Fysiske treprodukter på nettsiden selges <strong>ikke</strong> direkte i nettbutikk – disse
        prises individuelt etter forespørsel og omfattes ikke av disse salgsbetingelsene.
      </p>

      <h2>2. Partene</h2>
      <p>
        <strong>Selger</strong>
      </p>
      <address>
        {company.brand} ({company.orgForm})<br />
        {company.postal}, {company.country}
        <br />
        Organisasjonsnummer: {company.orgNr}
        <br />
        Kontakt: <Link to="/kontakt">kontaktskjemaet</Link>
        <br />
        Nettside: {company.site}
      </address>
      <p>
        Selgeren blir i det følgende benevnt «selger», «vi» eller «Minio».
      </p>
      <p>
        <strong>Kjøper</strong> er den forbrukeren som foretar bestillingen, og benevnes i det
        følgende «kjøper» eller «du».
      </p>

      <h2>3. Pris</h2>
      <p>
        Den oppgitte prisen for ytelsen er den totale prisen kjøperen skal betale. Prisen fremgår
        tydelig i designverktøyet og i bestillingsløsningen før du bekrefter kjøpet. Prisene er
        oppgitt i norske kroner (NOK).
      </p>
      <p>
        {company.brand} er et enkeltpersonforetak som <strong>ikke er registrert i
        Merverdiavgiftsregisteret</strong>. Prisene inneholder derfor ikke merverdiavgift (MVA), og
        det legges ikke MVA til den oppgitte prisen. Prisen inkluderer alle avgifter forbundet med
        kjøpet. Ettersom ytelsene leveres digitalt, tilkommer ingen frakt- eller leveringskostnader.
      </p>

      <h2>4. Avtaleinngåelse</h2>
      <p>
        Avtalen er bindende for begge parter når kjøperen har bekreftet bestillingen i
        bestillingsløsningen – ved kortbetaling når betalingen er godkjent, ved fakturakjøp når
        bestillingen er sendt, jf. punkt 5. Avtalen er
        likevel ikke bindende hvis det har forekommet skrive- eller tastefeil i tilbudet fra
        selgeren i bestillingsløsningen eller i kjøperens bestilling, og den annen part innså eller
        burde ha innsett at det forelå en slik feil.
      </p>

      <h2>5. Betaling</h2>
      <p>
        Du kan betale på to måter:
      </p>
      <ul>
        <li>
          <strong>Kort</strong> (Visa, Mastercard, Apple Pay eller Google Pay). Betalingen
          gjennomføres i Stripe sin sikre betalingsløsning, og beløpet trekkes når du bekrefter
          kjøpet. Kortopplysningene registreres direkte hos Stripe – Minio ser eller lagrer dem
          aldri. Kvittering sendes til e-postadressen du oppgir ved betalingen.
        </li>
        <li>
          <strong>Faktura</strong>. Etter bestillingen sender selger fakturaen til kjøperens
          registrerte e-postadresse, med <strong>14 dagers betalingsfrist</strong> regnet fra
          fakturadato. Ytelsen gjøres tilgjengelig allerede ved bestillingen, altså før fakturaen
          forfaller, jf. punkt 6. Betalingsplikten gjelder uavhengig av om kjøperen har lastet ned
          eller tatt i bruk det bestilte. Ved forsinket betaling påløper forsinkelsesrente etter
          forsinkelsesrenteloven.
        </li>
      </ul>
      <p>
        Skal kjøpesummen tilbakebetales helt eller delvis – for eksempel ved angrerett, mangel eller
        heving – betaler vi tilbake til samme kort uten ugrunnet opphold. Ved fakturakjøp krediteres
        fakturaen, eller beløpet betales tilbake til kjøperens konto dersom den alt er betalt.
      </p>

      <h2>6. Levering</h2>
      <p>
        Ytelsene er digitale og leveres elektronisk. Byggeplanen låses opp på designet i kontoen
        din – ved <strong>kortbetaling</strong> så snart betalingen er godkjent, ved{' '}
        <strong>fakturakjøp</strong> straks bestillingen er sendt. Du kan da laste ned byggeplanen
        med materialliste, mål og PDF for det aktuelle designet med én gang.
      </p>
      <p>
        Alle kjøp ligger under <Link to="/min-profil#kjop">Min profil → Mine kjøp</Link> når du er
        logget inn. Der kan du laste ned planen på nytt når du vil, og der står også den 6-sifrede
        tilgangskoden for kjøpet. Nedlastingen gjelder alltid designet slik det var da du kjøpte
        det. Levering anses skjedd når ytelsen er gjort tilgjengelig for kjøperen på nettsiden
        og/eller som nedlastbar fil – ved fakturakjøp uavhengig av om fakturaen ennå er betalt.
      </p>
      <p>
        Får du av tekniske årsaker ikke tilgang til det du har bestilt, ta kontakt via{' '}
        <Link to="/kontakt">kontaktskjemaet</Link>, så ordner vi det så raskt som mulig.
      </p>

      <h2>7. Angrerett</h2>
      <p>
        Med mindre avtalen er unntatt fra angrerett, kan kjøperen angre kjøpet i henhold til
        angrerettloven. Angrefristen er som utgangspunkt 14 dager fra avtalen ble inngått.
      </p>
      <p>
        <strong>Viktig unntak for digitalt innhold:</strong> Ytelsene fra Minio er digitalt innhold
        som leveres elektronisk og gjøres tilgjengelig umiddelbart etter bestillingen eller
        betalingen. Før du bekrefter bestillingen eller går videre til kortbetaling, må du
        uttrykkelig krysse av for at leveringen skal starte straks,
        og for at du er klar over at <strong>angreretten dermed bortfaller</strong> når innholdet
        er gjort tilgjengelig, jf. angrerettloven § 22 første ledd bokstav n. Avkrysningen
        fungerer som bekreftelse av samtykket.
      </p>
      <p>
        Angreretten er dessuten ikke i behold ved levering av varer som er tilvirket etter
        forbrukerens spesifikasjoner eller som har fått et tydelig personlig preg, jf.
        angrerettloven § 22 første ledd bokstav a. Dette vil kunne gjelde byggeplaner som er
        spesialtilpasset ditt individuelle design.
      </p>
      <p>
        For eventuelle ytelser hvor angrerett gjelder, kan du benytte{' '}
        <a
          href="https://www.forbrukertilsynet.no/skjema/angrerettskjema"
          target="_blank"
          rel="noopener noreferrer"
        >
          Forbrukertilsynets angrerettskjema
        </a>
        . Melding om bruk av angreretten sendes via{' '}
        <Link to="/kontakt">kontaktskjemaet</Link>.
      </p>

      <h3>Hagepakken</h3>
      <p>
        <Link to="/hagepakke">Hagepakken</Link> gir fire byggeplaner – én sofa, ett bord, én benk og én
        putekasse – som legges på kontoen din og låses opp når du selv velger det. Kjøpet kan angres innen
        14 dager så lenge ingen av planene er låst opp. Når den første planen låses opp, starter leveringen
        med ditt samtykke, og angreretten på pakken bortfaller. Gavekort kan ikke brukes på pakken.
      </p>

      <h3>Gavekort på byggeplaner</h3>
      <p>
        Et <Link to="/gavekort">gavekort</Link> gjelder i tre år fra kjøpsdatoen, som står på kortet. Det
        løses inn på en konto på minio.no, og beløpet blir saldo som trekkes automatisk ved kjøp av
        byggeplaner med kort. Koster planen mer enn saldoen, betales resten med kort; det som ikke
        brukes, blir stående på kontoen ut gyldighetstiden. Gavekortet kan ikke byttes i kontanter.
        Koden er gavekortet – den som har koden, kan løse det inn, så ta vare på den som på kontanter.
        Et gavekort som ikke er løst inn, kan angres innen 14 dager etter kjøpet ved å sende oss
        gavekoden via <Link to="/kontakt">kontaktskjemaet</Link>.
      </p>

      <h2>8. Mangel ved ytelsen – kjøperens rettigheter og reklamasjonsfrist</h2>
      <p>
        Hvis det foreligger en mangel ved ytelsen, må kjøperen innen rimelig tid etter at mangelen
        ble oppdaget eller burde ha blitt oppdaget, gi selgeren melding om at kjøperen vil påberope
        seg mangelen (reklamasjon). Meldingen sendes via{' '}
        <Link to="/kontakt">kontaktskjemaet</Link>.
      </p>
      <p>
        Dersom ytelsen har en mangel og dette ikke skyldes kjøperen eller forhold på kjøperens side,
        kan kjøperen etter omstendighetene holde kjøpesummen tilbake, velge retting (at vi utbedrer
        eller leverer på nytt), kreve prisavslag, kreve avtalen hevet og/eller kreve erstatning fra
        selgeren, i samsvar med forbrukerkjøpslovens regler.
      </p>
      <p>
        Reklamasjon til selgeren bør skje skriftlig.
      </p>

      <h2>9. Forsinkelse og manglende levering</h2>
      <p>
        Dersom selgeren ikke leverer ytelsen, eller leverer den for sent i henhold til avtalen, og
        dette ikke skyldes kjøperen eller forhold på kjøperens side, kan kjøperen etter
        omstendighetene holde kjøpesummen tilbake, kreve oppfyllelse, heve avtalen og/eller kreve
        erstatning fra selgeren, i samsvar med forbrukerkjøpslovens regler.
      </p>

      <h2>10. Selgerens rettigheter ved kjøperens mislighold</h2>
      <p>
        Dersom kjøperen ikke betaler eller på annen måte unnlater å oppfylle sine forpliktelser
        etter avtalen eller loven, og dette ikke skyldes selgeren eller forhold på selgerens side,
        kan selgeren etter omstendighetene holde ytelsen tilbake, kreve oppfyllelse av avtalen, kreve
        avtalen hevet samt kreve erstatning fra kjøperen, i samsvar med forbrukerkjøpslovens regler.
      </p>

      <h2>11. Personopplysninger</h2>
      <p>
        Behandlingsansvarlig for innsamlede personopplysninger er selger. Med mindre kjøperen
        samtykker til noe annet, kan selgeren, i tråd med personopplysningsloven og GDPR, kun
        innhente og lagre de personopplysningene som er nødvendige for at selgeren skal kunne
        gjennomføre forpliktelsene etter avtalen. Kjøperens personopplysninger vil kun bli utlevert
        til andre hvis det er nødvendig for å gjennomføre avtalen med kjøperen, eller i lovbestemte
        tilfeller. Les mer om hvordan vi behandler personopplysninger i vår{' '}
        <a href="/personvern">personvernerklæring</a>.
      </p>

      <h2>12. Konfliktløsning</h2>
      <p>
        Klager rettes til selger innen rimelig tid, jf. punkt 8 og 9. Partene skal forsøke å løse
        eventuelle tvister i minnelighet. Dersom dette ikke lykkes, kan kjøperen ta kontakt med{' '}
        <a href="https://www.forbrukertilsynet.no" target="_blank" rel="noopener noreferrer">
          Forbrukertilsynet
        </a>{' '}
        for mekling. Forbrukertilsynet er tilgjengelig på telefon 23 400 600.
      </p>
    </LegalLayout>
  )
}
