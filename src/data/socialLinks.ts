import type { SocialLink } from '../types/product'

/**
 * Minios kontoer i sosiale medier – én kilde for footer, kontaktsiden og
 * `sameAs` i de strukturerte dataene, så de alltid viser de samme kanalene.
 */
export const socialLinks: SocialLink[] = [
  {
    href: 'https://www.facebook.com/profile.php?id=61576010648640&locale=nb_NO',
    profilUrl: 'https://www.facebook.com/profile.php?id=61576010648640',
    label: 'Facebook',
    handle: 'Minio',
    icon: 'faFacebookF',
    ariaLabel: 'Minio på Facebook (åpnes i nytt vindu)',
    platform: 'facebook',
  },
  {
    href: 'https://www.instagram.com/minio2624',
    profilUrl: 'https://www.instagram.com/minio2624',
    label: 'Instagram',
    handle: '@minio2624',
    icon: 'faInstagram',
    ariaLabel: 'Minio på Instagram (åpnes i nytt vindu)',
    platform: 'instagram',
  },
  {
    href: 'https://www.youtube.com/@Minio-ute-produkter',
    profilUrl: 'https://www.youtube.com/@Minio-ute-produkter',
    label: 'YouTube',
    handle: '@Minio-ute-produkter',
    icon: 'faYoutube',
    ariaLabel: 'Minio på YouTube (åpnes i nytt vindu)',
    platform: 'youtube',
  },
]

/** Profiladressene til `sameAs` i schema.org-markup. */
export const socialProfilUrls: string[] = socialLinks.map((s) => s.profilUrl)
