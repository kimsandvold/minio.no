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
  adapterLenke, ender, fraFlat, gramFor, MATERIAL_KR_PER_GRAM, prisFor, SLANGEADAPTER_ID, spesifikasjon, tilFlat, varenummer,
  type AdapterConfig, type EndeId,
} from '../../../../src/deler/slangeadapter'
import { behovFor, LAGER_COLLECTION, linjer, plukk, type Plukk } from '../../../../src/deler/lager'
import { db } from '../_lib/firebaseAdmin'
import { sendEpost, varsleAdmin } from '../_lib/email'
import type { CheckoutSession } from '../_lib/stripe'
import { SALG_COLLECTION } from '../_lib/salg'

const SITE_URL = (process.env.SITE_URL ?? 'https://minio.no').replace(/\/$/, '')
const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

const NAVN: EndeId[] = ['a', 'b', 'c', 'd']

/** Stripe-metadata tar maks 500 tegn per verdi, så navnene på endene ligger for seg. */
export function tilMetadata(c: AdapterConfig): Record<string, string> {
  const flat = tilFlat(c)
  const ut: Record<string, string> = { type: 'del', produkt: SLANGEADAPTER_ID, varenr: varenummer(c) }
  for (const id of NAVN) {
    const navn = flat[`${id}_navn`]
    if (navn) ut[`navn_${id}`] = String(navn)
    delete flat[`${id}_navn`]
  }
  ut.config = JSON.stringify(flat)
  return ut
}

export function fraMetadata(m: Record<string, string>): AdapterConfig {
  const flat = JSON.parse(m.config) as Record<string, string | number | boolean>
  for (const id of NAVN) if (m[`navn_${id}`]) flat[`${id}_navn`] = m[`navn_${id}`]
  return fraFlat(flat)
}

export interface DelKvittering {
  varenr: string
  antall: number
  spesifikasjon: string
  totalKr: number
  epost: string
}

export const kvittering = (s: CheckoutSession): DelKvittering => {
  const c = fraMetadata(s.metadata)
  return { varenr: varenummer(c), antall: c.antall, spesifikasjon: spesifikasjon(c), totalKr: (s.amount_total ?? 0) / 100, epost: s.customer_details?.email ?? '' }
}

const kode = (e: unknown) => (e as { code?: number }).code

/**
 * Lagrer ordren og trekker delene fra lageret i samme skriving: enten skjer begge,
 * eller ingen. Endrer lageret seg mellom lesing og skriving (et annet salg, eller admin),
 * feiler skrivingen og vi leser på nytt. Returnerer null når ordren alt finnes.
 */
async function lagreMedLager(id: string, ordre: Record<string, unknown>, c: AdapterConfig): Promise<Plukk | null> {
  const ref = db.collection('designForesporsler').doc(id)
  const behov = behovFor(c)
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
  const c = fraMetadata(s.metadata)
  const k = kvittering(s)
  const pris = prisFor(c)
  const kunde = s.customer_details ?? {}
  // Feltet flyttet seg i nyere versjoner av Stripe-API-et.
  const levering = s.collected_information?.shipping_details ?? s.shipping_details ?? null
  const adr = levering?.address ?? kunde.address ?? {}
  const navn = levering?.name ?? kunde.name ?? ''
  const mottaker = {
    fulltNavn: navn, epost: k.epost, mobil: kunde.phone ?? '',
    adresse: [adr.line1, adr.line2].filter(Boolean).join(', '), postnr: adr.postal_code ?? '', poststed: adr.city ?? '',
  }
  const lenke = `${SITE_URL}${adapterLenke(tilFlat(c))}`
  const sammendrag = [k.spesifikasjon, `Varer ${kr(pris.varer)} + frakt ${kr(pris.frakt)}. Betalt med kort: ${kr(k.totalKr)}`].join('\n')

  const p = await lagreMedLager(`del_${s.id}`, {
      userId: '', userEmail: k.epost, type: 'ferdig', produktId: SLANGEADAPTER_ID, produktNavn: 'Slangeadapter',
      designNavn: `${k.varenr}${c.antall > 1 ? ` × ${c.antall}` : ''} – ${navn}`,
      sammendrag, konfigurasjon: '', config: tilFlat(c), overrides: {}, maal: ender(c).map((id) => `Ø ${c[id].d}`).join(' / '), arealM2: null,
      estimatKr: Math.round(gramFor(c) * MATERIAL_KR_PER_GRAM), prisEstimatKr: k.totalKr, melding: '', kunde: mottaker,
      betalt: true, stripeSession: s.id, status: 'ny', createdAt: FieldValue.serverTimestamp(),
  }, c)
  if (!p) return true // webhook eller kvitteringsside rakk det først

  // Ordren er trygt lagret. Herfra skal ingen feil velte kjøpet.
  await db.collection(SALG_COLLECTION).doc(`stripe-${s.id}`).create({
    leverandor: 'stripe', referanse: s.id, belopKr: Math.round(k.totalKr), kredittKr: 0, vare: 'del', leveranser: [], prosjektId: '',
    templateId: SLANGEADAPTER_ID, designNavn: `Slangeadapter ${k.varenr}`, ferdigDesignId: null, ferdigNavn: null, uid: '', epost: k.epost,
    createdAt: FieldValue.serverTimestamp(),
  }).catch((e: unknown) => console.error('[del] Kunne ikke føre salget', s.id, e instanceof Error ? e.message : e))

  const sendesTil = `${mottaker.fulltNavn}, ${mottaker.adresse}, ${mottaker.postnr} ${mottaker.poststed}`
  const varsel = [`Ny betalt bestilling: ${k.varenr} × ${c.antall}`, '', `Fra lager: ${linjer(p.fraLager) || 'ingenting'}`, `Skriv ut: ${linjer(p.skrivUt) || 'ingenting'}`, '', sammendrag, '', `Sendes til: ${sendesTil}`, `Telefon: ${mottaker.mobil || '–'}`, `E-post: ${k.epost}`, '', `Ordren: ${SITE_URL}/admin/foresporsler`, `Delen: ${lenke}`].join('\n')
  const svar = ['Takk for bestillingen!', '', k.spesifikasjon, '', `Betalt: ${kr(k.totalKr)} (med frakt)`, `Sendes til: ${sendesTil}`, '', 'Oppdager du en feil i målene? Svar på denne e-posten så fort du kan, så retter vi det før vi skriver ut.', '', `Trenger du en til senere, finner du delen her: ${lenke}`, '', 'Minio – minio.no'].join('\n')
  const html = (t: string) => `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap;line-height:1.5">${esc(t)}</pre>`
  await Promise.all([
    varsleAdmin({ til: process.env.ADMIN_EPOST || undefined, emne: `Betalt: ${k.varenr} × ${c.antall}`, tekst: varsel, html: html(varsel), svarTil: k.epost || undefined }).catch(() => false),
    k.epost ? sendEpost({ til: k.epost, emne: `Bestillingen din: ${k.varenr} – Minio`, tekst: svar, html: html(svar), svarTil: process.env.ADMIN_EPOST || undefined }) : false,
  ])
  return true
}
