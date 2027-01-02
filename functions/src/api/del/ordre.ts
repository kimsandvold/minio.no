/**
 * Kjøp av 3D-printede deler (slangeadapter) med kort, uten konto.
 *
 * Kunden ser prisen i designeren, men serveren regner den ut på nytt fra
 * valgene med samme kode (src/deler/slangeadapter.ts). Ingenting lagres før
 * betalingen er bekreftet. Da lages ordren av webhooken eller kvitterings-
 * siden, den som kommer først, i `designForesporsler` – samme innboks som før.
 *
 * Mappa bruker kode fra nettsiden (../../../../src), og er derfor bare med i
 * Workeren (worker/src/index.ts) og dev-serveren, ikke i functions/tsconfig.
 */
import { FieldValue } from 'firebase-admin/firestore'
import {
  adapterLenke, ALLE, ender, fraFlat, gramFor, MATERIAL_KR_PER_GRAM, SLANGEADAPTER_ID, spesifikasjon, tilFlat, varenummer,
  type AdapterConfig,
} from '../../../../src/deler/slangeadapter'
import type { DesignConfig } from '../../../../src/designer/types'
import { antallDeler, prisForAlle } from '../../../../src/deler/bestilling'
import { behovFor, LAGER_COLLECTION, linjer, plukk, type Plukk } from '../../../../src/deler/lager'
import { db } from '../_lib/firebaseAdmin'
import { sendEpost, varsleAdmin } from '../_lib/email'
import type { CheckoutSession } from '../_lib/stripe'
import { SALG_COLLECTION } from '../_lib/salg'

const SITE_URL = (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')
const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

/** Stripe-metadata tar maks 50 nøkler og 500 tegn per verdi. Bestillingen er én tekst, delt i biter: `deler_0`, `deler_1` … */
const BIT = 500
const MAKS_BITER = 45

/** Null når bestillingen har for mange lange navn og valg til å få plass. */
export function tilMetadata(deler: AdapterConfig[]): Record<string, string> | null {
  // Mellomrom skrives som kode, så en bit aldri begynner eller slutter med et som kan bli klippet bort.
  const tekst = JSON.stringify(deler.map(tilFlat)).replace(/ /g, '\\u0020')
  const biter = Math.ceil(tekst.length / BIT)
  if (biter > MAKS_BITER) return null
  const ut: Record<string, string> = { type: 'del', produkt: SLANGEADAPTER_ID, biter: String(biter) }
  for (let i = 0; i < biter; i++) ut[`deler_${i}`] = tekst.slice(i * BIT, (i + 1) * BIT)
  return ut
}

export function fraMetadata(m: Record<string, string>): AdapterConfig[] {
  if (m.biter) return (JSON.parse(Array.from({ length: Number(m.biter) }, (_, i) => m[`deler_${i}`]).join('')) as Record<string, unknown>[]).map(fraFlat)
  // Betalinger startet før januar 2027-utgaven: først én `config`, så `del_0` og `navn_0` per type.
  if (m.config) return [fraFlat({ ...JSON.parse(m.config), ...Object.fromEntries(ALLE.map((id) => [`${id}_navn`, m[`navn_${id}`] ?? ''])) })]
  return Array.from({ length: Number(m.antallTyper) }, (_, i) => {
    const navn = JSON.parse(m[`navn_${i}`] ?? '{}') as Record<string, string>
    return fraFlat({ ...JSON.parse(m[`del_${i}`]), ...Object.fromEntries(Object.entries(navn).map(([id, n]) => [`${id}_navn`, n])) })
  })
}

export interface DelKvittering {
  antall: number
  spesifikasjon: string
  totalKr: number
  epost: string
  /** Adapterne, så kunden kan laste ned produktarket på kvitteringssiden. */
  deler: DesignConfig[]
}

export const kvittering = (s: CheckoutSession): DelKvittering => {
  const deler = fraMetadata(s.metadata)
  return { antall: antallDeler(deler), spesifikasjon: deler.map(spesifikasjon).join('\n\n'), totalKr: (s.amount_total ?? 0) / 100, epost: s.customer_details?.email ?? '', deler: deler.map(tilFlat) }
}

/** «SA-R-U50-I35-N-SV × 2», eller «3 typer, 5 deler». */
const tittel = (deler: AdapterConfig[]) =>
  deler.length === 1 ? `${varenummer(deler[0])}${deler[0].antall > 1 ? ` × ${deler[0].antall}` : ''}` : `${deler.length} typer, ${antallDeler(deler)} deler`

const kode = (e: unknown) => (e as { code?: number }).code

/**
 * Lagrer ordren og trekker delene fra lageret i samme skriving: enten skjer begge,
 * eller ingen. Endrer lageret seg mellom lesing og skriving (et annet salg, eller admin),
 * feiler skrivingen og vi leser på nytt. Returnerer null når ordren alt finnes.
 */
async function lagreMedLager(id: string, ordre: Record<string, unknown>, deler: AdapterConfig[]): Promise<Plukk | null> {
  const ref = db.collection('designForesporsler').doc(id)
  const behov = behovFor(deler)
  for (let forsok = 0; forsok < 5; forsok++) {
    try {
      const hylle = await Promise.all(behov.map((b) => db.collection(LAGER_COLLECTION).doc(b.nr).get()))
      const p = plukk(behov, (nr) => Number(hylle.find((h) => h.id === nr)?.data()?.antall ?? 0))
      const batch = db.batch().create(ref, { ...ordre, plukk: p })
      for (const { nr, antall } of p.fraLager) {
        const h = hylle.find((x) => x.id === nr)!
        batch.update(h.ref, { antall: FieldValue.increment(-antall), oppdatert: FieldValue.serverTimestamp() }, { lastUpdateTime: h.updateTime })
      }
      await batch.commit()
      return p
    } catch (e) {
      if (kode(e) === 6) return null
      // 9 og 10: noen andre endret lageret akkurat nå. Alt annet er en feil med lageret, og skal ikke stoppe ordren.
      if (kode(e) !== 9 && kode(e) !== 10) { console.error('[del] Lagertrekk feilet', id, e instanceof Error ? e.message : e); break }
    }
  }
  const p = plukk(behov, () => 0)
  try {
    await ref.create({ ...ordre, plukk: p })
  } catch (e) {
    if (kode(e) === 6) return null
    throw e
  }
  return p
}

/** Oppretter ordren for en BETALT økt. Trygg å kalle flere ganger: id-en er økten. */
export async function opprettDelOrdre(s: CheckoutSession): Promise<boolean> {
  if (s.metadata?.type !== 'del' || s.payment_status !== 'paid') return false
  const deler = fraMetadata(s.metadata)
  const k = kvittering(s)
  const pris = prisForAlle(deler)
  const hva = tittel(deler)
  const kunde = s.customer_details ?? {}
  // Feltet flyttet seg i nyere versjoner av Stripe-API-et.
  const levering = s.collected_information?.shipping_details ?? s.shipping_details ?? null
  const adr = levering?.address ?? kunde.address ?? {}
  const navn = levering?.name ?? kunde.name ?? ''
  const mottaker = {
    fulltNavn: navn, epost: k.epost, mobil: kunde.phone ?? '',
    adresse: [adr.line1, adr.line2].filter(Boolean).join(', '), postnr: adr.postal_code ?? '', poststed: adr.city ?? '',
  }
  const lenker = deler.map((c) => `${SITE_URL}${adapterLenke(tilFlat(c))}`).join('\n')
  const sammendrag = [k.spesifikasjon, `Varer ${kr(pris.varer)} + frakt ${kr(pris.frakt)}. Betalt med kort: ${kr(k.totalKr)}`].join('\n')

  const p = await lagreMedLager(`del_${s.id}`, {
      userId: '', userEmail: k.epost, type: 'ferdig', produktId: SLANGEADAPTER_ID, produktNavn: 'Slangeadapter',
      designNavn: `${hva} – ${navn}`,
      sammendrag, konfigurasjon: '', config: tilFlat(deler[0]), deler: deler.map(tilFlat), overrides: {}, maal: deler.length === 1 ? ender(deler[0]).map((id) => `Ø ${deler[0][id].d}`).join(' / ') : hva, arealM2: null,
      estimatKr: Math.round(deler.reduce((g, c) => g + gramFor(c), 0) * MATERIAL_KR_PER_GRAM), prisEstimatKr: k.totalKr, melding: '', kunde: mottaker,
      betalt: true, stripeSession: s.id, status: 'ny', createdAt: FieldValue.serverTimestamp(),
  }, deler)
  if (!p) return true // webhook eller kvitteringsside rakk det først

  // Ordren er trygt lagret. Herfra skal ingen feil velte kjøpet.
  await db.collection(SALG_COLLECTION).doc(`stripe-${s.id}`).create({
    leverandor: 'stripe', referanse: s.id, belopKr: Math.round(k.totalKr), kredittKr: 0, vare: 'del', leveranser: [], prosjektId: '',
    templateId: SLANGEADAPTER_ID, designNavn: `Slangeadapter ${hva}`, ferdigDesignId: null, ferdigNavn: null, uid: '', epost: k.epost,
    createdAt: FieldValue.serverTimestamp(),
  }).catch((e: unknown) => console.error('[del] Kunne ikke føre salget', s.id, e instanceof Error ? e.message : e))

  const sendesTil = `${mottaker.fulltNavn}, ${mottaker.adresse}, ${mottaker.postnr} ${mottaker.poststed}`
  const varsel = [`Ny betalt bestilling: ${hva}`, '', `Fra lager: ${linjer(p.fraLager) || 'ingenting'}`, `Skriv ut: ${linjer(p.skrivUt) || 'ingenting'}`, '', sammendrag, '', `Sendes til: ${sendesTil}`, `Telefon: ${mottaker.mobil || '–'}`, `E-post: ${k.epost}`, '', `Ordren: ${SITE_URL}/admin/foresporsler`, '', lenker].join('\n')
  const svar = ['Takk for bestillingen!', '', k.spesifikasjon, '', `Betalt: ${kr(k.totalKr)} (med frakt)`, `Sendes til: ${sendesTil}`, '', 'Oppdager du en feil i målene? Svar på denne e-posten så fort du kan, så retter vi det før vi skriver ut.', '', 'Her finner du målene igjen, og her laster du ned produktarket med tegning, montering og bruk:', lenker, '', 'Minio – minio.no'].join('\n')
  const html = (t: string) => `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap;line-height:1.5">${esc(t)}</pre>`
  await Promise.all([
    varsleAdmin({ til: process.env.ADMIN_EPOST || undefined, emne: `Betalt: ${hva}`, tekst: varsel, html: html(varsel), svarTil: k.epost || undefined }).catch(() => false),
    k.epost ? sendEpost({ til: k.epost, emne: `Bestillingen din: ${hva} – Minio`, tekst: svar, html: html(svar), svarTil: process.env.ADMIN_EPOST || undefined }) : false,
  ])
  return true
}
