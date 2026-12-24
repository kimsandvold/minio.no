/**
 * Salgsreskontro + felles fullføring av kjøp.
 *
 * `salg` (Firestore) har ett dokument per GJENNOMFØRT salg, uansett
 * betalingsvei. Det skrives bare herfra (Admin SDK) – klienten kan verken lese
 * eller skrive samlingen (admin leser, se firestore.rules) – og er kilden for
 * salgsoversikten på /admin/salg.
 *
 * Idempotens: dokument-id = `${leverandor}-${referanse}`, opprettet med
 * `create()`. Et nytt forsøk på samme betaling (polling, webhook + status,
 * gjentatt innløsning) gir ALREADY_EXISTS og ignoreres – samme betaling kan
 * aldri telles to ganger.
 *
 * Når regnes noe som et salg?
 *  - Vipps: når betalingen er kapret (api/vipps/status.ts).
 *  - Stripe: når Checkout-økten er betalt (webhook eller status-polling).
 *  - Manuell (lanseringsmodus): en byggeplan-forespørsel fra api/plan/bestill.ts
 *    er bare en BESTILLING – kunden har ikke betalt ennå. Salget registreres
 *    først når koden admin har sendt ut, løses inn (api/vipps/redeem.ts), med
 *    beløpet som sto på forespørselen.
 */
import { FieldValue, type DocumentReference } from 'firebase-admin/firestore'
import { adminAuth, db } from './firebaseAdmin'
import { laasOppLeveranse, type ProsjektDoc } from './entitlements'
import { VARER_FOR_KJOP, configForBetalt, type Vare } from './pricing'
import { nyTilgangskode } from './kode'
import { sendTilgangskode } from './email'
import { hentFerdigDesign } from './ferdigDesign'

export const SALG_COLLECTION = 'salg'
const SITE_URL = (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')

/** `kreditt` = betalt i sin helhet med gavekortsaldo (kreditt.ts); `pakke` = plass i en planpakke (pakke.ts). */
export type Leverandor = 'vipps' | 'stripe' | 'manuell' | 'kreditt' | 'pakke'

export interface SalgInput {
  leverandor: Leverandor
  /** Betalingens referanse hos leverandøren (Vipps reference / Stripe session / forespørsel-id). */
  referanse: string
  /** Penger som faktisk kom inn (kort/Vipps/faktura) – ikke gavekortsaldo. */
  belopKr: number
  /** Gavekortsaldo brukt i kjøpet. Inntekten ble ført da gavekortet ble solgt. */
  kredittKr?: number
  vare: Vare
  prosjektId: string
  p: ProsjektDoc
  uid: string
  epost?: string
}

/** Registrerer et salg. Idempotent per leverandør + referanse. Feiler aldri kjøpet. */
export async function registrerSalg(s: SalgInput): Promise<void> {
  const id = `${s.leverandor}-${s.referanse}`.replace(/[/\s]/g, '_').slice(0, 400)
  try {
    let ferdigNavn: string | null = null
    if (s.p.ferdigDesignId) {
      ferdigNavn = (await hentFerdigDesign(s.p.ferdigDesignId).catch(() => null))?.navn ?? null
    }
    await db.collection(SALG_COLLECTION).doc(id).create({
      leverandor: s.leverandor,
      referanse: s.referanse,
      belopKr: Math.round(s.belopKr),
      kredittKr: Math.round(s.kredittKr ?? 0),
      vare: s.vare,
      leveranser: VARER_FOR_KJOP[s.vare],
      prosjektId: s.prosjektId,
      templateId: s.p.templateId,
      designNavn: s.p.navn ?? '',
      ferdigDesignId: s.p.ferdigDesignId ?? null,
      ferdigNavn,
      uid: s.uid,
      epost: s.epost ?? '',
      createdAt: FieldValue.serverTimestamp(),
    })
  } catch (e) {
    // 6 = ALREADY_EXISTS: salget er registrert fra før (idempotent).
    if ((e as { code?: number }).code === 6) return
    console.error('[salg] Kunne ikke registrere salg', id, e instanceof Error ? e.message : e)
  }
}

/**
 * Fører et solgt gavekort. Inntekten regnes her, da pengene kom inn – når
 * kortet senere brukes på en byggeplan, føres det kjøpet med kredittKr og
 * belopKr 0, så ingenting telles to ganger.
 */
export async function registrerGavekortSalg(g: { kode: string; belopKr: number; sessionId: string; epost: string }): Promise<void> {
  const id = `stripe-${g.sessionId}`.replace(/[/\s]/g, '_').slice(0, 400)
  try {
    await db.collection(SALG_COLLECTION).doc(id).create({
      leverandor: 'stripe',
      referanse: g.sessionId,
      belopKr: Math.round(g.belopKr),
      kredittKr: 0,
      vare: 'gavekort',
      leveranser: [],
      prosjektId: '',
      templateId: 'gavekort',
      designNavn: `Gavekort ${g.kode.slice(0, 4)}-${g.kode.slice(4)}`,
      ferdigDesignId: null,
      ferdigNavn: null,
      uid: '',
      epost: g.epost,
      createdAt: FieldValue.serverTimestamp(),
    })
  } catch (e) {
    if ((e as { code?: number }).code === 6) return
    console.error('[salg] Kunne ikke registrere gavekortsalg', id, e instanceof Error ? e.message : e)
  }
}

/** Fører en solgt planpakke. Plassene som brukes senere, føres ikke som egne salg. */
export async function registrerPakkeSalg(s: { pakke: string; navn: string; belopKr: number; sessionId: string; uid: string; epost: string }): Promise<void> {
  const id = `stripe-${s.sessionId}`.replace(/[/\s]/g, '_').slice(0, 400)
  try {
    await db.collection(SALG_COLLECTION).doc(id).create({
      leverandor: 'stripe',
      referanse: s.sessionId,
      belopKr: Math.round(s.belopKr),
      kredittKr: 0,
      vare: 'pakke',
      leveranser: ['plan'],
      prosjektId: '',
      templateId: s.pakke,
      designNavn: s.navn,
      ferdigDesignId: null,
      ferdigNavn: null,
      uid: s.uid,
      epost: s.epost,
      createdAt: FieldValue.serverTimestamp(),
    })
  } catch (e) {
    if ((e as { code?: number }).code === 6) return
    console.error('[salg] Kunne ikke registrere pakkesalg', id, e instanceof Error ? e.message : e)
  }
}

async function epostFor(uid: string): Promise<string | undefined> {
  return adminAuth
    .getUser(uid)
    .then((u) => u.email ?? undefined)
    .catch(() => undefined)
}

/**
 * Fullfører et BETALT kjøp likt for alle leverandører: lager tilgangskoden
 * (bare ved første kjøp), låser opp og fryser designet, registrerer salget og
 * sender koden på e-post. Kalles etter at betalingen er bekreftet hos
 * leverandøren. Trygg å kalle flere ganger for samme betaling.
 */
export async function fullforKjop(opts: {
  ref: DocumentReference
  p: ProsjektDoc
  prosjektId: string
  uid: string
  vare: Vare
  belopKr: number
  /** Gavekortsaldo brukt i tillegg til (eller i stedet for) belopKr. */
  kredittKr?: number
  leverandor: Exclude<Leverandor, 'manuell'>
  referanse: string
  /** E-post kunden oppga hos betalingsleverandøren – brukes om kontoen mangler e-post. */
  epostFallback?: string | null
  /** Planen låses opp med en plass i denne pakken (leverandor 'pakke'). */
  pakkeNavn?: string
}): Promise<{ tilgangskode: string }> {
  const { ref, p, prosjektId, uid, vare, belopKr, kredittKr = 0, leverandor, referanse } = opts

  // Lås per betaling: webhooken og klientens polling kan komme samtidig. Bare
  // den som får opprettet låsen fullfører (én kode, én e-post, ett salg); den
  // andre returnerer koden vinneren valgte. create() feiler (kode 6) om låsen
  // finnes – atomisk både i Firestore og i workerens REST-klient.
  const laas = db.collection('kjopLaas').doc(`${prosjektId}_${vare}_${referanse}`.replace(/[^\w-]/g, '_'))
  const forslag = p.tilgangskode || nyTilgangskode()
  try {
    await laas.create({ prosjektId, vare, referanse, tilgangskode: forslag, createdAt: FieldValue.serverTimestamp() })
  } catch (e) {
    if ((e as { code?: number }).code !== 6) throw e
    const eks = await laas.get()
    const kode = (eks.data() as { tilgangskode?: string } | undefined)?.tilgangskode
    return { tilgangskode: kode || p.tilgangskode || forslag }
  }
  const tilgangskode = forslag
  // Frys pakken det faktisk ble betalt for (se configForBetalt).
  // En pakkeplass gjelder alle modeller, så der fryses designet som det er.
  const frysP = leverandor !== 'pakke' && vare === 'plan' && !p.ferdigDesignId && !p.frosset
    ? { ...p, config: configForBetalt(p.templateId, p.config, belopKr + kredittKr) }
    : p
  await laasOppLeveranse(ref, frysP, vare, tilgangskode, `${leverandor}.status`)
  if (leverandor === 'kreditt') await ref.update({ 'kreditt.belop': kredittKr })
  if (leverandor === 'pakke') await ref.update({ 'pakke.navn': opts.pakkeNavn ?? '' })

  const epost = (await epostFor(uid)) || opts.epostFallback || undefined
  // Pakken ble ført som salg da den ble betalt.
  if (leverandor !== 'pakke') await registrerSalg({ leverandor, referanse, belopKr, kredittKr, vare, prosjektId, p, uid, epost })

  // E-posten skal ikke kunne velte et gjennomført kjøp: feil logges i
  // sendEpost og ignoreres her.
  if (epost) {
    await sendTilgangskode({
      til: epost,
      designNavn: p.navn,
      tilgangskode,
      leveranser: VARER_FOR_KJOP[vare],
      belopKr,
      kredittKr,
      pakkeNavn: opts.pakkeNavn,
      designUrl: `${SITE_URL}/designverktoy/${p.templateId}?design=${prosjektId}`,
    })
  } else {
    console.warn(`[${leverandor}] Ingen e-postadresse på bruker ${uid} – tilgangskode ikke sendt.`)
  }
  return { tilgangskode }
}

export { epostFor }
