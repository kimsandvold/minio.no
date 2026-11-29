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
import { VARER_FOR_KJOP, type Vare } from './pricing'
import { nyTilgangskode } from './kode'
import { sendTilgangskode } from './email'
import { hentFerdigDesign } from './ferdigDesign'

export const SALG_COLLECTION = 'salg'
const SITE_URL = (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')

export type Leverandor = 'vipps' | 'stripe' | 'manuell'

export interface SalgInput {
  leverandor: Leverandor
  /** Betalingens referanse hos leverandøren (Vipps reference / Stripe session / forespørsel-id). */
  referanse: string
  belopKr: number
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
  leverandor: Exclude<Leverandor, 'manuell'>
  referanse: string
}): Promise<{ tilgangskode: string }> {
  const { ref, p, prosjektId, uid, vare, belopKr, leverandor, referanse } = opts
  const tilgangskode = p.tilgangskode || nyTilgangskode()
  await laasOppLeveranse(ref, p, vare, tilgangskode, `${leverandor}.status`)

  const epost = await epostFor(uid)
  await registrerSalg({ leverandor, referanse, belopKr, vare, prosjektId, p, uid, epost })

  // E-posten skal ikke kunne velte et gjennomført kjøp: feil logges i
  // sendEpost og ignoreres her.
  if (epost) {
    await sendTilgangskode({
      til: epost,
      designNavn: p.navn,
      tilgangskode,
      leveranser: VARER_FOR_KJOP[vare],
      belopKr,
      designUrl: `${SITE_URL}/designverktoy/${p.templateId}?design=${prosjektId}`,
    })
  } else {
    console.warn(`[${leverandor}] Ingen e-postadresse på bruker ${uid} – tilgangskode ikke sendt.`)
  }
  return { tilgangskode }
}

export { epostFor }
