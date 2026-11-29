/**
 * POST /api/plan/bestill
 *
 * Salgsvei for byggeplan mot faktura (brukes så lenge Vipps/Stripe er av).
 *
 * Flyten:
 *  1. Kunden bestiller byggeplanen herfra (med fakturaopplysninger).
 *  2. Serveren lager en 6-sifret tilgangskode og lagrer den på en forespørsel
 *     i `designForesporsler`. Koden ligger BARE der – aldri på designet, som
 *     kunden selv kan lese.
 *  3. Kunden får koden på e-post med én gang (digital vare, leveres straks),
 *     og admin får et varsel om å sende faktura.
 *  4. Kunden løser inn koden via POST /api/vipps/redeem (navnet er historisk).
 *
 * Dette er en BESTILLING, ikke et salg: salget føres i `salg`-reskontroen
 * først når koden løses inn (api/vipps/redeem.ts), med beløpet som står her
 * (prisEstimatKr).
 *
 * Body: { prosjektId, produktNavn?, melding?, maal?, sammendrag?, arealM2?, estimatKr? }
 * Auth: Authorization: Bearer <Firebase ID-token>
 */
import type { VercelRequest } from '@vercel/node'
import { FieldValue } from 'firebase-admin/firestore'
import { adminAuth, db } from '../_lib/firebaseAdmin'
import { HttpError, postHandler } from '../_lib/http'
import { prisForProsjekt } from '../_lib/pricing'
import { hentFerdigDesign } from '../_lib/ferdigDesign'
import { alleredeKjopt, eideKjopt, type ProsjektDoc } from '../_lib/entitlements'
import { nyTilgangskode } from '../_lib/kode'
import { sendBestillingMedKode, varsleAdmin as sendAdminVarsel } from '../_lib/email'

const PROSJEKTER = 'designerProsjekter'
const FORESPORSLER = 'designForesporsler'
const SITE_URL = (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')

/** Kutter kundetekst så et enormt felt ikke havner i basen eller e-posten. */
const kort = (v: unknown, maks: number): string => String(v ?? '').slice(0, maks)

export default postHandler(async (req: VercelRequest, uid: string) => {
  const prosjektId = String(req.body?.prosjektId ?? '')
  if (!prosjektId) throw new HttpError(400, 'Mangler prosjektId.')

  const ref = db.collection(PROSJEKTER).doc(prosjektId)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpError(404, 'Fant ikke designet.')
  const p = snap.data() as ProsjektDoc
  if (p.userId !== uid) throw new HttpError(403, 'Dette designet tilhører ikke deg.')

  if (alleredeKjopt(eideKjopt(p), 'plan')) {
    return { ok: true, alleredeKjopt: true }
  }

  const belopKr = await prisForProsjekt(p, 'plan', hentFerdigDesign)
  const epost = await adminAuth
    .getUser(uid)
    .then((u) => u.email ?? '')
    .catch(() => '')

  // Har kunden alt bedt om denne planen, gjenbruk koden i stedet for å lage en
  // ny – ellers blir koden admin allerede har sendt ut ugyldig.
  const finnes = await db
    .collection(FORESPORSLER)
    .where('designId', '==', prosjektId)
    .where('type', '==', 'byggeplan')
    .limit(1)
    .get()

  const eksisterende = finnes.docs[0]
  const tilgangskode = (eksisterende?.get('tilgangskode') as string) || nyTilgangskode()

  const felt = {
    userId: uid,
    userEmail: epost,
    type: 'byggeplan' as const,
    designId: prosjektId,
    produktId: p.templateId,
    // Produktnavnet («Vedskjul») kjenner bare klienten – templatene ligger
    // ikke i API-et. Det er kosmetisk; id-en er fallback.
    produktNavn: kort(req.body?.produktNavn, 80) || p.templateId,
    designNavn: p.navn,
    sammendrag: kort(req.body?.sammendrag, 2000),
    maal: kort(req.body?.maal, 200),
    arealM2: typeof req.body?.arealM2 === 'number' ? req.body.arealM2 : null,
    estimatKr: typeof req.body?.estimatKr === 'number' ? Math.round(req.body.estimatKr) : 0,
    prisEstimatKr: belopKr,
    melding: kort(req.body?.melding, 2000),
    /*
     * Fakturaopplysninger. Byggeplanen faktureres i etterkant, så uten disse
     * har vi en bestilling vi ikke kan sende regning for. Klienten krever dem
     * utfylt; her kuttes de bare til fornuftig lengde.
     */
    kunde: {
      fulltNavn: kort(req.body?.kunde?.fulltNavn, 120),
      epost: kort(req.body?.kunde?.epost, 200) || epost,
      mobil: kort(req.body?.kunde?.mobil, 40),
      adresse: kort(req.body?.kunde?.adresse, 200),
      postnr: kort(req.body?.kunde?.postnr, 10),
      poststed: kort(req.body?.kunde?.poststed, 120),
    },
    tilgangskode,
  }

  // Kunden får koden med én gang. Feiler utsendingen (f.eks. manglende
  // RESEND_API_KEY), sier admin-varselet fra slik at koden sendes manuelt.
  const designUrl = `${SITE_URL}/designverktoy/${p.templateId}?design=${prosjektId}`
  const kundeVarslet = await sendBestillingMedKode({
    til: felt.kunde.epost,
    navn: felt.kunde.fulltNavn,
    designNavn: felt.designNavn,
    produktNavn: felt.produktNavn,
    tilgangskode,
    belopKr,
    designUrl,
    kodeUrl: `${designUrl}&kode=${tilgangskode}`,
  }).catch(() => false)

  // Varsle admin FØR svaret sendes, slik at `adminVarslet` kan lagres sammen med
  // forespørselen. Feiler e-posten, står forespørselen igjen med adminVarslet:
  // false og /admin/foresporsler viser det som en advarsel på kortet.
  const adminVarslet = await varsleAdmin({ ...felt, belopKr, kundeVarslet })

  if (eksisterende) {
    await eksisterende.ref.update({
      ...felt,
      adminVarslet,
      kundeVarslet,
      status: 'ny',
      updatedAt: FieldValue.serverTimestamp(),
    })
  } else {
    await db.collection(FORESPORSLER).add({
      ...felt,
      adminVarslet,
      kundeVarslet,
      status: 'ny',
      createdAt: FieldValue.serverTimestamp(),
    })
  }

  return { ok: true, alleredeKjopt: false, belopKr, kundeVarslet }
})

/**
 * Varsler admin om forespørselen, med koden som skal sendes til kunden.
 * Sendes med Resend når nøklene finnes, ellers via Formspree-skjemaet (samme
 * som «ferdig»/«materialpakke»-varslene). Returnerer true når varselet gikk
 * ut. Et feilet varsel skal aldri velte bestillingen – koden ligger uansett på
 * forespørselen i /admin/foresporsler.
 */
async function varsleAdmin(f: {
  userEmail: string
  kunde?: { fulltNavn: string; mobil: string; adresse: string; postnr: string; poststed: string }
  designId: string
  produktId: string
  designNavn: string
  produktNavn: string
  maal: string
  melding: string
  tilgangskode: string
  belopKr: number
  kundeVarslet: boolean
}): Promise<boolean> {
  // VITE_ADMIN_EMAIL er admin-adressen frontend allerede kjenner; bruk den som
  // fallback slik at Resend-veien virker selv om ADMIN_EPOST ikke er satt.
  const til = process.env.ADMIN_EPOST || process.env.VITE_ADMIN_EMAIL
  const linjer = [
    `Ny forespørsel om byggeplan.`,
    ``,
    `Kunde:    ${f.kunde?.fulltNavn || '(uten navn)'} <${f.userEmail || 'ukjent e-post'}>`,
    `Mobil:    ${f.kunde?.mobil || '(ikke oppgitt)'}`,
    `Adresse:  ${[f.kunde?.adresse, [f.kunde?.postnr, f.kunde?.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '(ikke oppgitt)'}`,
    `Produkt:  ${f.produktNavn}`,
    `Design:   ${f.designNavn}`,
    `Mål:      ${f.maal || '–'}`,
    `Å betale: ${f.belopKr.toLocaleString('nb-NO')} kr`,
    ``,
    f.kundeVarslet
      ? `Kunden har fått tilgangskoden (${f.tilgangskode}) på e-post. Send faktura på ${f.belopKr.toLocaleString('nb-NO')} kr.`
      : `OBS: e-posten til kunden feilet – send tilgangskoden ${f.tilgangskode} manuelt, og faktura på ${f.belopKr.toLocaleString('nb-NO')} kr.`,
    ``,
    `Melding fra kunden: ${f.melding || '(ingen)'}`,
    ``,
    `Designet: ${SITE_URL}/designverktoy/${f.produktId}?design=${f.designId}`,
    `Admin:    ${SITE_URL}/admin/foresporsler`,
  ]
  return sendAdminVarsel({
    til,
    svarTil: f.userEmail || undefined,
    emne: `${f.kundeVarslet ? 'Send faktura' : 'SEND KODE + faktura'}: byggeplan ${f.produktNavn} «${f.designNavn}» (${f.belopKr.toLocaleString('nb-NO')} kr)`,
    tekst: linjer.join('\n'),
    html: `<pre style="font-family:ui-monospace,monospace;font-size:14px">${linjer
      .join('\n')
      .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string)}</pre>`,
  })
}
