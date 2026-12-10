import type { Timestamp } from 'firebase/firestore'
import type { BasketItem } from './product'
import type { Oppfolging } from './oppfolging'

export type OrderStatus = 'ny' | 'bekreftet' | 'under_arbeid' | 'ferdig' | 'kansellert'

export const orderStatusLabels: Record<OrderStatus, string> = {
  ny: 'Ny',
  // Lagret som `bekreftet`; heter «Akseptert» i admin, som resten av bestillingene.
  bekreftet: 'Akseptert',
  under_arbeid: 'Under arbeid',
  ferdig: 'Ferdig',
  kansellert: 'Kansellert',
}

export const orderStatusColors: Record<OrderStatus, string> = {
  ny: '#2196f3',
  bekreftet: '#ff9800',
  under_arbeid: '#9c27b0',
  ferdig: '#3f7d52',
  kansellert: '#b3382f',
}

export interface Order extends Oppfolging {
  id: string
  userId: string
  userEmail: string
  userName: string
  customerName: string
  customerEmail: string
  customerPhone: string
  /** Leveringsadresse. Mangler på forespørsler fra før adressefeltene. */
  customerAddress?: string
  customerPostnr?: string
  customerPoststed?: string
  items: BasketItem[]
  notes: string
  totalSum: number
  status: OrderStatus
  createdAt: Timestamp
  updatedAt: Timestamp
}
