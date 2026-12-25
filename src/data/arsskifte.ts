import { naa } from '../utils/naa'

/**
 * Feltet på forsiden og på /produkter i romjula og januar.
 * Bytter tekst selv etter dato og forsvinner 1. februar.
 *   25.–30. desember: gavekort og planlegging
 *   31. desember–31. januar: årets byggeprosjekt
 */
export interface ArsskifteKort {
  navn: string
  tekst: string
  bilde: string
  til: string
}

export interface Arsskifte {
  id: 'romjul' | 'nyttar'
  eyebrow: string
  tittel: string
  ingress: string
  knapper: Array<{ tekst: string; til: string }>
  kort: ArsskifteKort[]
}

const bilde = (id: string) => `/images/products/${id}-3d.webp`

const ARBEIDSBENK: ArsskifteKort = { navn: 'Arbeidsbenk', tekst: 'Bygg den inne nå', bilde: bilde('arbeidsbenk'), til: '/designverktoy/arbeidsbenk' }
const FUGLEKASSE: ArsskifteKort = { navn: 'Fuglekasse', tekst: 'Fôringshus eller rugekasse', bilde: bilde('fuglekasse'), til: '/designverktoy/fuglekasse' }
const HAGEPAKKEN: ArsskifteKort = { navn: 'Hagepakken', tekst: 'Fire planer for 499 kr', bilde: bilde('hagepakke'), til: '/hagepakke' }
const HAGEBOD: ArsskifteKort = { navn: 'Hagebod', tekst: 'Planlegg nå, bygg til våren', bilde: bilde('hagebod'), til: '/designverktoy/hagebod' }

/** Modellene som kan bygges innendørs om vinteren – står først i planbutikken i perioden. */
export const INNEPROSJEKTER = ['arbeidsbenk', 'fuglekasse']

export function gjeldendeArsskifte(dato: Date = naa()): Arsskifte | null {
  const maned = dato.getMonth()
  const dag = dato.getDate()
  if (maned === 11 && dag >= 25 && dag <= 30) {
    return {
      id: 'romjul',
      eyebrow: 'Romjul',
      tittel: 'Fikk du gavekort? Finn prosjektet ditt.',
      ingress: 'Løs inn kortet, velg en byggeplan og bruk de rolige dagene til å planlegge. Har du ikke gavekort, er det gratis å tegne selv.',
      knapper: [
        { tekst: 'Løs inn gavekort', til: '/gavekort/los-inn' },
        { tekst: 'Design selv', til: '/designverktoy' },
      ],
      kort: [ARBEIDSBENK, FUGLEKASSE, HAGEPAKKEN],
    }
  }
  if ((maned === 11 && dag === 31) || maned === 0) {
    const ar = maned === 11 ? dato.getFullYear() + 1 : dato.getFullYear()
    return {
      id: 'nyttar',
      eyebrow: 'Nytt år, nytt prosjekt',
      tittel: `Hva skal du bygge i ${ar}?`,
      ingress: 'Tegn det nå, så har du mål og materialliste klare til våren. Det er gratis å designe, og du betaler bare hvis du vil ha byggeplanen.',
      knapper: [
        { tekst: 'Start i 3D', til: '/designverktoy' },
        { tekst: 'Se byggeplanene', til: '/produkter#ferdige-design' },
      ],
      kort: [ARBEIDSBENK, HAGEBOD, HAGEPAKKEN],
    }
  }
  return null
}
