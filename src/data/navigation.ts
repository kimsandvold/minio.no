import type { NavLink } from '../types/product'

// Toppmenyen holdes kort – logoen lenker hjem, og Prosjekthjelp ligger i
// footeren og under Tjenester. Gravering har eget punkt: det er verkstedets
// største salgsområde, og gavekalenderen gir siden et nytt fokus hele året.
// `skjulUnder`: på smalere skjermer skjules de minst viktige tekstlenkene
// (Kontakt først – «Ta kontakt»-knappen ligger alltid nede i hjørnet). Alle
// ligger fortsatt i mobilmenyen og i footeren.
export const navLinks: NavLink[] = [
  { href: '/produkter', label: 'Produkter', icon: 'faBriefcase', ariaLabel: 'Produkter' },
  { href: '/gravering', label: 'Gravering', icon: 'faPenNib', ariaLabel: 'Gravering og personlige gaver' },
  { href: '/designverktoy', label: 'Design selv', icon: 'faCube', ariaLabel: 'Design selv i 3D' },
  { href: '/ferdige-design', label: 'Byggeplaner', icon: 'faFilePdf', ariaLabel: 'Ferdige byggeplaner (PDF)', skjulUnder: 900 },
  { href: '/byggeguider', label: 'Byggeguider', icon: 'faTools', ariaLabel: 'Byggeguider', skjulUnder: 1000 },
  { href: '/tjenester', label: 'Tjenester', icon: 'faHammer', ariaLabel: 'Tjenester' },
  { href: '/kontakt', label: 'Kontakt', icon: 'faEnvelope', ariaLabel: 'Kontakt', skjulUnder: 1120 },
]

export const sectionTitles: Record<string, string> = {
  hjem: 'Minio – Tidløs håndverk etter dine mål og stil',
  portefolje: 'Produkter – Minio',
  prosess: 'Prosess – Minio',
  tjenester: 'Tjenester – Minio',
  'tre-veier': 'Tre måter å få det bygget – Minio',
  gravering: 'Gravering – Minio',
  kontakt: 'Kontakt – Minio',
}
