import { Link } from 'react-router-dom'
import { apneSamtykke } from '../../../utils/samtykke'
import { useSEO } from '../../../hooks/useSEO'
import { company } from '../../../data/company'
import LegalLayout from './LegalLayout'

export default function PersonvernPage() {
  useSEO({
    title: 'Personvernerklæring – Minio',
    description:
      'Slik behandler Minio personopplysninger: hva vi samler inn, hvorfor, hvem vi deler med (Stripe, Vipps, Google, Firebase) og hvilke rettigheter du har etter GDPR.',
  })

  return (
    <LegalLayout
      title="Personvernerklæring"
      intro="Slik behandler Minio personopplysningene dine."
      updated="26. desember 2026"
    >
      <h2>1. Behandlingsansvarlig</h2>
      <p>
        {company.brand} ({company.orgForm}), org.nr {company.orgNr}, er behandlingsansvarlig for
        personopplysningene som samles inn gjennom nettsiden {company.site}. Har du spørsmål om
        hvordan vi behandler personopplysninger, kan du kontakte oss via{' '}
        <Link to="/kontakt">kontaktskjemaet</Link>.
      </p>

      <h2>2. Hvilke opplysninger vi samler inn</h2>
      <ul>
        <li>
          <strong>Design og bestillinger:</strong> prosjektene du lager i designverktøyet, og
          opplysninger knyttet til kjøp av byggeplaner og underlag.
        </li>
        <li>
          <strong>Kontaktopplysninger:</strong> navn, e-post og innhold du selv oppgir når du bruker
          kontaktskjemaet eller sender oss e-post.
        </li>
        <li>
          <strong>Nyhetsbrev:</strong> e-postadressen og navnet ditt dersom du melder deg på
          nyhetsbrevet, sammen med når og hvor du ga samtykket.
        </li>
        <li>
          <strong>Konto og innlogging:</strong> e-postadressen og navnet på kontoen din, og
          tidspunktet for hver gang du logger inn. Innlogging alene melder deg aldri på
          nyhetsbrevet – det skjer kun der du selv haker av.
        </li>
        <li>
          <strong>Bruksdata:</strong> teknisk informasjon om besøket (f.eks. sidevisninger, nettleser
          og enhet) via Google Analytics – bare hvis du har sagt ja til det.
        </li>
      </ul>

      <h2>3. Formål og behandlingsgrunnlag</h2>
      <p>Vi behandler personopplysninger for å:</p>
      <ul>
        <li>
          levere og fakturere de digitale ytelsene du kjøper (behandlingsgrunnlag: oppfyllelse av
          avtale),
        </li>
        <li>svare på henvendelser gjennom kontaktskjema og e-post (berettiget interesse),</li>
        <li>sende nyhetsbrev når du har samtykket (samtykke),</li>
        <li>forbedre nettsiden gjennom statistikk over besøk, når du har sagt ja (samtykke),</li>
        <li>oppfylle rettslige forpliktelser, som regnskaps- og bokføringsplikt.</li>
      </ul>

      <h2>4. Databehandlere og deling</h2>
      <p>
        Vi selger aldri personopplysningene dine. For å drifte tjenesten benytter vi utvalgte
        leverandører som behandler opplysninger på våre vegne:
      </p>
      <table>
        <thead>
          <tr>
            <th>Leverandør</th>
            <th>Formål</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Stripe Payments Europe Ltd. (Irland)</td>
            <td>
              Kortbetaling. Kortopplysninger registreres direkte hos Stripe og deles aldri med oss –
              vi ser bare e-postadressen, beløpet og om betalingen gikk gjennom.
            </td>
          </tr>
          <tr>
            <td>Vipps MobilePay AS</td>
            <td>Betalingsløsning</td>
          </tr>
          <tr>
            <td>Cloudflare</td>
            <td>Drift av betalings- og bestillingstjenesten (API-et nettsiden snakker med)</td>
          </tr>
          <tr>
            <td>Google (Firebase)</td>
            <td>Lagring av design/bestillinger og drift av nettsiden</td>
          </tr>
          <tr>
            <td>Google Analytics</td>
            <td>Besøksstatistikk, bare etter samtykke</td>
          </tr>
          <tr>
            <td>Brevo (Sendinblue)</td>
            <td>Utsendelse av nyhetsbrev til dem som har samtykket</td>
          </tr>
        </tbody>
      </table>
      <p>
        Opplysninger kan for øvrig bli utlevert til offentlige myndigheter når vi er rettslig
        forpliktet til det.
      </p>

      <h2 id="informasjonskapsler">5. Informasjonskapsler (cookies)</h2>
      <p>
        <strong>Nødvendig lagring:</strong> nettsiden lagrer det som må til for at den skal virke, som
        innlogging, handlekurv og svaret ditt på spørsmålet om statistikk.
      </p>
      <p>
        <strong>Statistikk:</strong> Google Analytics setter informasjonskapslene <code>_ga</code> og{' '}
        <code>_ga_…</code>, som kjenner igjen nettleseren din i inntil to år. De settes bare hvis du
        sier ja, og ingenting hentes fra Google Analytics før det. Du kan ombestemme deg når som
        helst:{' '}
        <button type="button" onClick={apneSamtykke}>endre valget ditt</button>. Sier du nei, slettes
        kapslene. Vi spør på nytt etter et år.
      </p>

      <h2>6. Lagringstid</h2>
      <p>
        Vi lagrer personopplysninger så lenge det er nødvendig for formålet de ble samlet inn for.
        Opplysninger knyttet til kjøp lagres så lenge bokføringsloven krever. Nyhetsbrevpåmelding
        lagres til du melder deg av. Innloggingstidspunkter lagres for å se når tjenesten er i
        bruk, og slettes sammen med kontoen din.
      </p>

      <h2>7. Dine rettigheter</h2>
      <p>
        Du har rett til innsyn i, retting av og sletting av personopplysningene vi har om deg, samt
        rett til å begrense eller protestere mot behandlingen og til dataportabilitet. Du kan når som
        helst trekke tilbake et samtykke. For å bruke rettighetene dine, kontakt oss via{' '}
        <Link to="/kontakt">kontaktskjemaet</Link>.
      </p>
      <p>
        Mener du at vi behandler personopplysninger i strid med regelverket, kan du klage til{' '}
        <a href="https://www.datatilsynet.no" target="_blank" rel="noopener noreferrer">
          Datatilsynet
        </a>
        .
      </p>
    </LegalLayout>
  )
}
