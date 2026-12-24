declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

export function trackEvent(action: string, category: string, label?: string, value?: number): void {
  if (window.gtag) {
    window.gtag('event', action, {
      event_category: category,
      event_label: label,
      value: value,
    })
  }
}

/** Det som kjøpes: modellen (templateId), navnet og prisen for byggeplanen. */
export interface Kjopsvare {
  id: string
  navn: string
  pris: number
}

export type Betalingsmate = 'kort' | 'vipps' | 'gavekort' | 'faktura'

/**
 * Varen som er i kassen. Betalingen skjer hos Stripe/Vipps, så prisen må
 * overleve turen dit og tilbake i samme fane.
 */
const KASSE_NOKKEL = 'minio-kasse'

const handel = (v: Kjopsvare) => ({
  currency: 'NOK',
  value: v.pris,
  items: [{ item_id: v.id, item_name: `Byggeplan ${v.navn}`, price: v.pris, quantity: 1 }],
})

/** GA4 «begin_checkout»: kunden har valgt å betale. */
export function trackKasse(vare: Kjopsvare): void {
  try { sessionStorage.setItem(KASSE_NOKKEL, JSON.stringify(vare)) } catch { /* blokkert lagring */ }
  window.gtag?.('event', 'begin_checkout', handel(vare))
}

/**
 * GA4 «purchase». Bruker varen fra trackKasse, ellers `reserve`.
 * transaction_id er et tilfeldig tall – verken kunde, design eller
 * betalingsøkt sendes til Google.
 */
export function trackKjop(betaling: Betalingsmate, reserve: Kjopsvare): void {
  let vare = reserve
  try {
    const lagret = sessionStorage.getItem(KASSE_NOKKEL)
    if (lagret) vare = JSON.parse(lagret) as Kjopsvare
    sessionStorage.removeItem(KASSE_NOKKEL)
  } catch { /* blokkert lagring – bruk reserven */ }
  window.gtag?.('event', 'purchase', {
    ...handel(vare),
    transaction_id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    payment_type: betaling,
  })
}

/**
 * GA4-anbefalt «share»-hendelse.
 *
 * `method`     – kanalen: 'facebook', 'kopier-lenke' eller 'web-share'.
 * `item_id`    – stien som faktisk blir delt. Ikke nødvendigvis sida brukeren
 *                står på: produktkort deler /produkter, ikke modalen.
 * `contentType`– 'side' for vanlige sider, 'design' for designverktøy-lenker.
 *
 * Web Share API sier aldri hvilken app brukeren valgte, så alt fra
 * delingsarket havner i samme bøtte ('web-share').
 */
export function trackShare(method: string, itemId: string, contentType = 'side'): void {
  if (window.gtag) {
    window.gtag('event', 'share', {
      method,
      content_type: contentType,
      item_id: itemId,
    })
  }
}
