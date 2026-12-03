/**
 * Utsending av e-post via Resend (https://resend.com).
 *
 * Brukes til å sende tilgangskoden til kunden etter kapret betaling (kalles fra
 * api/vipps/status.ts) og til å varsle admin om nye byggeplan-forespørsler
 * (api/plan/bestill.ts). Admin-varselet har Formspree som reserve, se
 * varsleAdmin() nederst.
 *
 * Miljø:
 *  - RESEND_API_KEY   – API-nøkkel fra Resend (hemmelig, kun server).
 *  - EPOST_FRA        – avsender, f.eks. "Minio <post@minio.no>". Domenet må
 *                       være verifisert i Resend før produksjon.
 *
 * Mangler nøkkelen, logges det og hoppes over: en e-post som ikke gikk ut skal
 * ALDRI velte en betaling som er gjennomført.
 */

const RESEND_URL = 'https://api.resend.com/emails'
// Samme Formspree-skjema som klienten bruker for «ferdig»/«materialpakke»
// (src/services/foresporselService.ts). Brukes som reserve for varsler TIL
// ADMIN når Resend ikke er satt opp – skjemaet leverer kun til skjema-eieren,
// så det kan aldri brukes til å sende e-post til en kunde.
const FORMSPREE_URL = 'https://formspree.io/f/mwpwragr'

interface EpostInput {
  til: string
  emne: string
  html: string
  tekst: string
  /** Reply-To – f.eks. kundens adresse i varsler til admin, så «Svar» går rett til kunden. */
  svarTil?: string
}

/**
 * Sender én e-post. Returnerer true når Resend tok imot den, false ved
 * manglende konfigurasjon eller feil (feilen logges, men kastes ikke).
 */
export async function sendEpost(input: EpostInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  const fra = process.env.EPOST_FRA
  if (!apiKey || !fra) {
    console.warn('[epost] RESEND_API_KEY eller EPOST_FRA mangler – hopper over utsending.')
    return false
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fra,
        to: [input.til],
        subject: input.emne,
        html: input.html,
        text: input.tekst,
        ...(input.svarTil ? { reply_to: input.svarTil } : {}),
      }),
    })
    if (!res.ok) {
      console.error(`[epost] Resend svarte ${res.status}: ${await res.text()}`)
      return false
    }
    return true
  } catch (e) {
    console.error('[epost] Utsending feilet:', e instanceof Error ? e.message : e)
    return false
  }
}

/** Menneskelig navn på leveransene, til bruk i kvitteringen. */
const VARE_NAVN: Record<string, string> = {
  plan: 'Byggeplan (materialliste + tegninger)',
  soknad: 'Byggesøknad-hefte',
  cnc: 'Maskinfiler (DXF/SVG)',
}

/**
 * Kvittering med tilgangskode etter kjøp. Koden låser opp designet også på en
 * annen enhet, og fungerer som referanse i en eventuell henvendelse.
 */
export async function sendTilgangskode(opts: {
  til: string
  designNavn: string
  tilgangskode: string
  leveranser: string[]
  belopKr: number
  designUrl: string
}): Promise<boolean> {
  const linjer = opts.leveranser.map((v) => VARE_NAVN[v] ?? v)
  const belop = `${opts.belopKr.toLocaleString('nb-NO')} kr`
  const emne = `Tilgangskode for ${opts.designNavn} – Minio`

  const tekst = [
    `Takk for kjøpet!`,
    ``,
    `Design: ${opts.designNavn}`,
    `Du har kjøpt: ${linjer.join(', ')}`,
    `Beløp: ${belop}`,
    ``,
    `Tilgangskode: ${opts.tilgangskode}`,
    ``,
    `Designet er allerede låst opp når du er innlogget: ${opts.designUrl}`,
    `Koden bruker du hvis du åpner designet på en annen enhet.`,
    ``,
    `Ta vare på denne e-posten – koden gjelder dette designet.`,
    ``,
    `Minio – minio.no`,
  ].join('\n')

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#1c1917">
      <h2 style="margin:0 0 16px">Takk for kjøpet!</h2>
      <p style="margin:0 0 8px"><strong>Design:</strong> ${esc(opts.designNavn)}</p>
      <p style="margin:0 0 8px"><strong>Du har kjøpt:</strong> ${esc(linjer.join(', '))}</p>
      <p style="margin:0 0 20px"><strong>Beløp:</strong> ${esc(belop)}</p>
      <div style="background:#f5f5f4;border-radius:12px;padding:20px;text-align:center;margin:0 0 20px">
        <div style="font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#57534e">Tilgangskode</div>
        <div style="font-size:34px;font-weight:700;letter-spacing:.18em;margin-top:6px">${esc(opts.tilgangskode)}</div>
      </div>
      <p style="margin:0 0 8px">Designet er allerede låst opp når du er innlogget:</p>
      <p style="margin:0 0 20px"><a href="${esc(opts.designUrl)}">${esc(opts.designUrl)}</a></p>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">
        Koden bruker du hvis du åpner designet på en annen enhet. Ta vare på denne e-posten – koden gjelder dette designet.
      </p>
      <p style="margin:0;color:#78716c;font-size:13px">Minio – <a href="https://minio.no">minio.no</a></p>
    </div>`

  return sendEpost({ til: opts.til, emne, html, tekst })
}

/**
 * Ordrebekreftelse med tilgangskode når byggeplanen bestilles mot faktura.
 * Kunden får koden med én gang (planen er digital og leveres straks), og
 * fakturaen kommer i egen e-post etterpå. Lenken fyller inn koden automatisk.
 */
export async function sendBestillingMedKode(opts: {
  til: string
  navn: string
  designNavn: string
  produktNavn: string
  tilgangskode: string
  belopKr: number
  designUrl: string
  kodeUrl: string
}): Promise<boolean> {
  const belop = `${opts.belopKr.toLocaleString('nb-NO')} kr`
  const fornavn = opts.navn.trim().split(/\s+/)[0] || ''
  const emne = `Din byggeplan: ${opts.designNavn}`

  const tekst = [
    `Hei${fornavn ? ` ${fornavn}` : ''}!`,
    ``,
    `Takk for bestillingen! Byggeplanen din er klar, og du finner den alltid her:`,
    ``,
    `${opts.kodeUrl}`,
    ``,
    `(Logg inn med samme konto. Tilgangskode hvis du blir spurt: ${opts.tilgangskode})`,
    ``,
    `Produkt: ${opts.produktNavn}`,
    `Design: ${opts.designNavn}`,
    `Du har bestilt: Byggeplan (PDF)`,
    `Pris: ${belop}`,
    ``,
    `Faktura på ${belop} kommer i egen e-post. Byggeplanen er et digitalt produkt som er levert med én gang, så angreretten gjelder ikke (angrerettloven § 22 bokstav n).`,
    ``,
    `Spørsmål? Svar på denne e-posten.`,
    ``,
    `Minio – minio.no`,
  ].join('\n')

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#1c1917">
      <h2 style="margin:0 0 12px">Takk for bestillingen${fornavn ? `, ${esc(fornavn)}` : ''}!</h2>
      <p style="margin:0 0 20px">Byggeplanen for <strong>${esc(opts.designNavn)}</strong> er klar. Du finner den alltid her:</p>
      <p style="margin:0 0 20px;text-align:center">
        <a href="${esc(opts.kodeUrl)}" style="display:inline-block;background:#bf4b1c;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:12px">Åpne byggeplanen</a>
      </p>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">Logg inn med samme konto som du bestilte med. Blir du spurt om kode: <strong>${esc(opts.tilgangskode)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin:0 0 20px">
        <tr><td style="padding:4px 0;color:#57534e">Produkt</td><td style="padding:4px 0;text-align:right">${esc(opts.produktNavn)}</td></tr>
        <tr><td style="padding:4px 0;color:#57534e">Design</td><td style="padding:4px 0;text-align:right">${esc(opts.designNavn)}</td></tr>
        <tr><td style="padding:4px 0;color:#57534e">Bestilt</td><td style="padding:4px 0;text-align:right">Byggeplan (PDF)</td></tr>
        <tr><td style="padding:4px 0;color:#57534e">Pris</td><td style="padding:4px 0;text-align:right"><strong>${esc(belop)}</strong></td></tr>
      </table>
      <p style="margin:0 0 12px;color:#57534e;font-size:14px">Faktura på ${esc(belop)} kommer i egen e-post. Byggeplanen er et digitalt produkt som er levert med én gang, så angreretten gjelder ikke (angrerettloven § 22 bokstav n).</p>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">Spørsmål? Bare svar på denne e-posten.</p>
      <p style="margin:0;color:#78716c;font-size:13px">Minio – <a href="https://minio.no">minio.no</a></p>
    </div>`

  // «Svar på denne e-posten» skal nå admin, ikke avsenderadressen.
  return sendEpost({ til: opts.til, emne, html, tekst, svarTil: process.env.ADMIN_EPOST || process.env.VITE_ADMIN_EMAIL || undefined })
}

/**
 * Kvittering til kunden etter en graveringsbestilling.
 *
 * Graveringsbestillinger krever ingen innlogging – vi har bare adressen kunden
 * selv skrev inn. Derfor er kvitteringen også det eneste sporet hun sitter
 * igjen med, og den må si tydelig hva som skjer videre: ingenting graveres før
 * hun har godkjent korrekturen, og det kommer ingen faktura før varen sendes.
 *
 * Summen er veiledende, aldri et betalingskrav – endelig pris settes i
 * tilbudet. Ordrseferansen tas med så en henvendelse kan spores uten at hun
 * må beskrive motivet på nytt.
 */
export async function sendGraveringKvittering(opts: {
  til: string
  navn: string
  ordreId: string
  sammendrag: string
  levering: string
  sumKr: number
  fraktKr: number
}): Promise<boolean> {
  const sum = `${opts.sumKr.toLocaleString('nb-NO')} kr`
  const frakt = `${opts.fraktKr.toLocaleString('nb-NO')} kr`
  const fornavn = opts.navn.trim().split(/\s+/)[0] || 'du'

  const tekst = [
    `Hei ${fornavn}!`,
    ``,
    `Vi har fått graveringsbestillingen din. Her er det du sendte inn:`,
    ``,
    opts.sammendrag,
    ``,
    `Leveres til: ${opts.levering}`,
    `Veiledende sum: ${sum} (frakt ${frakt} kommer i tillegg)`,
    `Ordrereferanse: ${opts.ordreId}`,
    ``,
    `SLIK GÅR VI VIDERE`,
    `1. Vi tegner korrektur og sender deg et tilbud på e-post.`,
    `2. Ingenting graveres før du har sagt ja til korrekturen.`,
    `3. Normalt 7-10 virkedager fra du har godkjent den.`,
    `4. Faktura følger med varen - du betaler ingenting før den er på vei.`,
    ``,
    `Prisen er endelig: Minio er et enkeltpersonforetak under grensen for`,
    `mva-registrering, så det legges ikke merverdiavgift på beløpet.`,
    ``,
    `Svar på denne e-posten hvis noe skal endres.`,
    ``,
    `Minio - minio.no`,
  ].join('\n')

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#1c1917">
      <h2 style="margin:0 0 16px">Takk, ${esc(fornavn)} – vi har fått bestillingen!</h2>
      <p style="margin:0 0 20px;color:#57534e">
        Ingenting graveres før du har sett og godkjent en korrektur. Du betaler ingenting nå.
      </p>
      <div style="background:#f5f5f4;border-radius:12px;padding:18px;margin:0 0 20px">
        <div style="font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#57534e;margin-bottom:10px">Bestillingen din</div>
        <pre style="margin:0;font-family:inherit;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(opts.sammendrag)}</pre>
      </div>
      <p style="margin:0 0 6px"><strong>Leveres til:</strong> ${esc(opts.levering)}</p>
      <p style="margin:0 0 6px"><strong>Veiledende sum:</strong> ${esc(sum)} <span style="color:#78716c">(frakt ${esc(frakt)} kommer i tillegg)</span></p>
      <p style="margin:0 0 20px"><strong>Ordrereferanse:</strong> ${esc(opts.ordreId)}</p>
      <h3 style="margin:0 0 10px;font-size:16px">Slik går vi videre</h3>
      <ol style="margin:0 0 20px;padding-left:20px;color:#44403c;line-height:1.7">
        <li>Vi tegner korrektur og sender deg et tilbud på e-post.</li>
        <li>Ingenting graveres før du har sagt ja til korrekturen.</li>
        <li>Normalt 7–10 virkedager fra du har godkjent den.</li>
        <li>Faktura følger med varen – du betaler ingenting før den er på vei.</li>
      </ol>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">
        Prisen er endelig: Minio er et enkeltpersonforetak under grensen for mva-registrering,
        så det legges ikke merverdiavgift på beløpet.
      </p>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">Svar på denne e-posten hvis noe skal endres.</p>
      <p style="margin:0;color:#78716c;font-size:13px">Minio – <a href="https://minio.no">minio.no</a></p>
    </div>`

  return sendEpost({ til: opts.til, emne: 'Vi har fått graveringsbestillingen din – Minio', html, tekst })
}

/** Escaper tekst som settes inn i HTML-en over. */
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  )
}

/**
 * Varsel til admin som skal fram uansett: prøver Resend først, og faller
 * tilbake til Formspree-skjemaet hvis Resend mangler nøkler eller feiler.
 * Returnerer true når én av dem tok imot varselet.
 */
export async function varsleAdmin(opts: {
  til?: string
  emne: string
  tekst: string
  html: string
  svarTil?: string
}): Promise<boolean> {
  if (opts.til && (await sendEpost({ til: opts.til, emne: opts.emne, html: opts.html, tekst: opts.tekst, svarTil: opts.svarTil }))) {
    return true
  }
  try {
    const res = await fetch(FORMSPREE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      // `email` er feltet Formspree bruker som Reply-To.
      body: JSON.stringify({ _subject: opts.emne, Melding: opts.tekst, ...(opts.svarTil ? { email: opts.svarTil } : {}) }),
    })
    if (!res.ok) {
      console.error(`[epost] Formspree svarte ${res.status}: ${await res.text()}`)
      return false
    }
    return true
  } catch (e) {
    console.error('[epost] Formspree-varsel feilet:', e instanceof Error ? e.message : e)
    return false
  }
}

/**
 * Be kunden om en vurdering etter levering.
 *
 * Skrevet som en personlig e-post fra Kim, ikke som et nyhetsbrev: nøkternt
 * emne uten utropstegn og emoji, vanlig norsk, ingen bilder, én tydelig knapp
 * og en bunntekst som sier hvorfor mottakeren får den. Det gjør den både
 * hyggeligere å få og mindre sannsynlig å havne i søppelpost. Stjernene er
 * vanlige tekstlenker som åpner skjemaet med karakteren valgt.
 */
export async function sendVurderingsforesporsel(opts: {
  til: string
  navn: string
  produkt: string
  url: string
  paaminnelse?: boolean
}): Promise<boolean> {
  const fornavn = opts.navn.trim().split(/\s+/)[0] || ''
  const hei = fornavn ? `Hei ${fornavn},` : 'Hei,'
  const produkt = naturligProdukt(opts.produkt)
  const emne = opts.paaminnelse ? 'Hvordan gikk det med bestillingen din?' : 'Et kort spørsmål om bestillingen din'
  const innledning = opts.paaminnelse
    ? `For en stund siden ba jeg om en kort vurdering av bestillingen din (${produkt}). Jeg tar sjansen på å spørre én gang til – for en liten bedrift som Minio betyr hvert svar mye.`
    : `Takk for at du bestilte ${produkt} hos Minio. Nå som bestillingen er levert, er jeg spent på hva du synes.`
  const bunn = `Du får denne e-posten fordi du har bestilt ${produkt} hos Minio. Vil du ikke ha flere slike henvendelser, holder det å svare på denne e-posten.`

  const tekst = [
    hei,
    ``,
    innledning,
    ``,
    `Har du ett minutt til å gi en kort vurdering av produktet og av hvordan vi fulgte deg opp? Det hjelper meg å bli bedre, og det hjelper andre som vurderer å handle hos oss.`,
    ``,
    `Gi vurdering: ${opts.url}`,
    ``,
    `Svaret ditt vises bare på minio.no hvis du selv krysser av for det.`,
    ``,
    `Vennlig hilsen`,
    `Kim Sandvold`,
    `Minio – minio.no`,
    ``,
    `--`,
    bunn,
    `Minio · org.nr. 937 227 493`,
  ].join('\n')

  const stjerner = [1, 2, 3, 4, 5]
    .map((n) => `<a href="${esc(`${opts.url}?p=${n}`)}" title="${n} av 5" style="text-decoration:none;color:#e0952b;font-size:28px;line-height:1;padding:0 2px">&#9733;</a>`)
    .join('')

  const html = `<!doctype html>
<html lang="nb">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(emne)}</title></head>
<body style="margin:0;padding:0;background:#ffffff">
  <div style="display:none;max-height:0;overflow:hidden">Ett minutt – hvordan ble bestillingen din fra Minio?</div>
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px 20px;color:#1c1917;font-size:16px;line-height:1.6">
    <p style="margin:0 0 16px">${esc(hei)}</p>
    <p style="margin:0 0 16px">${esc(innledning)}</p>
    <p style="margin:0 0 20px">Har du ett minutt til å gi en kort vurdering av produktet og av hvordan vi fulgte deg opp? Det hjelper meg å bli bedre, og det hjelper andre som vurderer å handle hos oss.</p>
    <p style="margin:0 0 6px;font-size:14px;color:#57534e">Hvor fornøyd er du med produktet?</p>
    <p style="margin:0 0 20px">${stjerner}</p>
    <p style="margin:0 0 24px">
      <a href="${esc(opts.url)}" style="display:inline-block;background:#a8512c;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">Gi vurdering</a>
    </p>
    <p style="margin:0 0 24px;font-size:14px;color:#57534e">Svaret ditt vises bare på minio.no hvis du selv krysser av for det.</p>
    <p style="margin:0">Vennlig hilsen<br>Kim Sandvold<br><a href="https://minio.no" style="color:#a8512c">Minio</a></p>
    <hr style="border:0;border-top:1px solid #e7e5e4;margin:28px 0 14px">
    <p style="margin:0;font-size:12px;line-height:1.5;color:#a8a29e">${esc(bunn)}<br>Minio · org.nr. 937 227 493</p>
  </div>
</body>
</html>`

  return sendEpost({ til: opts.til, emne, html, tekst, svarTil: process.env.ADMIN_EPOST || undefined })
}

/**
 * Produktnavn midt i en setning: «Hundehus, Plantekasse» → «hundehus,
 * plantekasse». Ord som er skrevet med store bokstaver (forkortelser) og
 * egennavn med stor bokstav inni ordet står urørt.
 */
function naturligProdukt(navn: string): string {
  return navn
    .split(', ')
    .map((d) => (/^[A-ZÆØÅ][a-zæøå]/.test(d) ? d[0].toLowerCase() + d.slice(1) : d))
    .join(', ')
}

/** Varsel til admin når en kunde har svart. */
export async function varsleOmVurdering(opts: {
  navn: string
  epost: string
  produkt: string
  produktScore: number
  kommunikasjonScore: number
  tekst: string
  samtykke: boolean
  adminUrl: string
}): Promise<boolean> {
  const s = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)
  const emne = `Ny vurdering: ${s(opts.produktScore)} – ${opts.produkt}`
  const tekst = [
    `${opts.navn} (${opts.epost}) har vurdert ${opts.produkt}.`,
    ``,
    `Produktet: ${s(opts.produktScore)} (${opts.produktScore}/5)`,
    `Kommunikasjonen: ${s(opts.kommunikasjonScore)} (${opts.kommunikasjonScore}/5)`,
    ``,
    opts.tekst ? `«${opts.tekst}»` : '(ingen kommentar)',
    ``,
    opts.samtykke ? 'Kunden har sagt ja til publisering.' : 'Kunden har IKKE sagt ja til publisering.',
    ``,
    `Publiser eller se alle: ${opts.adminUrl}`,
  ].join('\n')
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#1c1917">
      <h2 style="margin:0 0 6px">Ny vurdering</h2>
      <p style="margin:0 0 16px;color:#57534e">${esc(opts.navn)} · ${esc(opts.produkt)}</p>
      <table style="width:100%;border-collapse:collapse;font-size:15px;margin:0 0 16px">
        <tr><td style="padding:4px 0;color:#57534e">Produktet</td><td style="padding:4px 0;text-align:right;color:#f2a541;font-size:18px">${s(opts.produktScore)}</td></tr>
        <tr><td style="padding:4px 0;color:#57534e">Kommunikasjonen</td><td style="padding:4px 0;text-align:right;color:#f2a541;font-size:18px">${s(opts.kommunikasjonScore)}</td></tr>
      </table>
      ${opts.tekst ? `<blockquote style="margin:0 0 16px;padding:12px 14px;background:#faf7f2;border-left:3px solid #bf4b1c;border-radius:8px;line-height:1.5">${esc(opts.tekst)}</blockquote>` : ''}
      <p style="margin:0 0 18px;font-size:14px;color:${opts.samtykke ? '#3f7d52' : '#9c3621'}">${opts.samtykke ? '✓ Kunden har sagt ja til publisering.' : 'Kunden har ikke sagt ja til publisering.'}</p>
      <p style="margin:0"><a href="${esc(opts.adminUrl)}" style="display:inline-block;background:#1c1917;color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:10px">Åpne vurderinger i admin</a></p>
    </div>`
  return varsleAdmin({ til: process.env.ADMIN_EPOST, emne, tekst, html, svarTil: opts.epost })
}
