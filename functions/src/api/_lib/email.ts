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
  /** Gavekortsaldo brukt i kjøpet. */
  kredittKr?: number
  /** Låst opp med en plass i en pakke som alt er betalt. */
  pakkeNavn?: string
  designUrl: string
}): Promise<boolean> {
  const linjer = opts.leveranser.map((v) => VARE_NAVN[v] ?? v)
  const kreditt = opts.kredittKr ?? 0
  const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
  const belop = opts.pakkeNavn
    ? `Inkludert i ${opts.pakkeNavn}`
    : !kreditt
    ? kr(opts.belopKr)
    : opts.belopKr > 0
      ? `${kr(opts.belopKr + kreditt)} (${kr(kreditt)} med gavekort, ${kr(opts.belopKr)} med kort)`
      : `${kr(kreditt)} – betalt med gavekort`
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

/** Kvittering for en planpakke. Selve planene låses opp i designverktøyet. */
export async function sendPakkeKvittering(opts: { til: string; navn: string; belopKr: number }): Promise<boolean> {
  const url = 'https://minio.no/hagepakke'
  const belop = `${opts.belopKr.toLocaleString('nb-NO')} kr`
  const steg = [
    'Åpne sofa, bord, benk eller putekasse og tilpass det slik du vil ha det.',
    'Trykk «Lås opp byggeplan» og velg «Bruk Hagepakken».',
    'Last ned planen som PDF.',
  ]
  const tekst = [`Takk for kjøpet!`, ``, `${opts.navn}: ${belop}`, ``, `Slik gjør du:`, ...steg.map((s, i) => `${i + 1}. ${s}`), ``, `Start her: ${url}`, ``, `Logg inn med samme konto som du kjøpte med.`, ``, `Minio – minio.no`].join('\n')
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#1c1917">
      <h2 style="margin:0 0 16px">Takk for kjøpet!</h2>
      <p style="margin:0 0 20px"><strong>${esc(opts.navn)}:</strong> ${esc(belop)}</p>
      <ol style="margin:0 0 20px;padding-left:20px;line-height:1.6">${steg.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <p style="margin:0 0 20px"><a href="${url}">${url}</a></p>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">Logg inn med samme konto som du kjøpte med.</p>
      <p style="margin:0;color:#78716c;font-size:13px">Minio – <a href="https://minio.no">minio.no</a></p>
    </div>`
  return sendEpost({ til: opts.til, emne: `${opts.navn} er klar – Minio`, html, tekst })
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

/**
 * Gavekortet til giveren, rett etter betalingen. Dette er det giveren sitter
 * igjen med: koden, en lenke til et kort som kan skrives ut, og teksten
 * mottakeren trenger. Siden sender ingenting til mottakeren selv – giveren
 * bestemmer når og hvordan gaven gis.
 */
export async function sendGavekort(opts: {
  til: string
  kort: { kode: string; belop: number; fra: string; til: string; hilsen: string; gyldigTil: string }
  kortUrl: string
  innlosUrl: string
}): Promise<boolean> {
  const { kort } = opts
  const kode = `${kort.kode.slice(0, 4)}-${kort.kode.slice(4)}`
  const belop = `${kort.belop.toLocaleString('nb-NO')} kr`
  const gyldig = new Date(`${kort.gyldigTil}T12:00:00Z`).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })
  const mottaker = kort.til ? ` til ${kort.til}` : ''

  const tekst = [
    `Takk! Gavekortet${mottaker} er klart.`,
    ``,
    `Gavekort på byggeplaner: ${belop}`,
    `Gavekode: ${kode}`,
    `Gyldig til: ${gyldig}`,
    ``,
    `Skriv ut eller del kortet her:`,
    opts.kortUrl,
    ``,
    `Mottakeren løser inn koden her:`,
    opts.innlosUrl,
    ``,
    `Mottakeren velger selv blant alle byggeplanene på minio.no – eller designer`,
    `sitt eget prosjekt i 3D. Det som ikke brukes, blir stående på kontoen.`,
    ``,
    `Ta vare på denne e-posten: koden er gavekortet.`,
    ``,
    `Minio – minio.no`,
  ].join('\n')

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#1c1917">
      <h2 style="margin:0 0 8px">Gavekortet${esc(mottaker)} er klart</h2>
      <p style="margin:0 0 20px;color:#57534e">Takk for kjøpet! Her er gaven – klar til å skrives ut eller sendes videre.</p>
      <div style="background:#1f2328;color:#f5f3ef;border-radius:18px;padding:26px 26px 22px;margin:0 0 22px">
        <div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#e0895f">Gavekort · Minio byggeplaner</div>
        <div style="font-size:40px;font-weight:700;letter-spacing:-.02em;margin:10px 0 6px">${esc(belop)}</div>
        ${kort.til ? `<div style="font-size:15px;margin:0 0 4px">Til ${esc(kort.til)}</div>` : ''}
        ${kort.hilsen ? `<div style="font-size:15px;font-style:italic;color:#d6d3cd;margin:8px 0;white-space:pre-line">«${esc(kort.hilsen)}»</div>` : ''}
        <div style="font-size:14px;color:#a8a29e;margin:0 0 16px">Fra ${esc(kort.fra)}</div>
        <div style="border-top:1px solid rgba(255,255,255,.14);padding-top:14px;font-size:12px;color:#a8a29e;letter-spacing:.08em;text-transform:uppercase">Gavekode</div>
        <div style="font-family:ui-monospace,Menlo,monospace;font-size:26px;font-weight:700;letter-spacing:.14em;margin-top:4px">${esc(kode)}</div>
        <div style="font-size:12px;color:#a8a29e;margin-top:8px">Gyldig til ${esc(gyldig)} · løses inn på minio.no/gavekort/los-inn</div>
      </div>
      <p style="margin:0 0 22px;text-align:center">
        <a href="${esc(opts.kortUrl)}" style="display:inline-block;background:#a8512c;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:12px">Skriv ut eller del gavekortet</a>
      </p>
      <h3 style="margin:0 0 8px;font-size:16px">Slik bruker mottakeren gaven</h3>
      <ol style="margin:0 0 20px;padding-left:20px;color:#44403c;line-height:1.7">
        <li>Løser inn koden på <a href="${esc(opts.innlosUrl)}">minio.no/gavekort/los-inn</a> – beløpet havner på kontoen.</li>
        <li>Velger en ferdig byggeplan, eller designer sitt eget prosjekt i 3D.</li>
        <li>Gavekortet trekkes automatisk. Det som ikke brukes, blir stående til neste gang.</li>
      </ol>
      <p style="margin:0 0 20px;color:#57534e;font-size:14px">Ta vare på denne e-posten – koden er gavekortet. Ubrukte gavekort kan angres innen 14 dager: bare svar på denne e-posten.</p>
      <p style="margin:0;color:#78716c;font-size:13px">Minio – <a href="https://minio.no">minio.no</a></p>
    </div>`

  return sendEpost({
    til: opts.til,
    emne: `Gavekortet${mottaker} er klart – ${belop}`,
    html,
    tekst,
    svarTil: process.env.ADMIN_EPOST || undefined,
  })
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
