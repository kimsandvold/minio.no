import { collection, getCountFromServer, query, where } from 'firebase/firestore'
import { db } from '../lib/firebase'

/**
 * Hvor mye nytt som ligger i innboksen – til merket i admin-menyen.
 *
 * Telles på serveren i stedet for å hente dokumentene: menyen vises på hver
 * admin-side, og graveringene alene bærer opptil 400 kB SVG hver. Seks
 * tellinger koster seks lesinger, uansett hvor mye som ligger der.
 *
 * «Nytt» er det ingen har sett på ennå: status `ny`, og gavekort som venter
 * på betaling. Hver kilde feiler for seg, så én manglende tilgang ikke tar
 * med seg tallet.
 */
const KILDER: Array<[samling: string, felt: string, verdi: string]> = [
  ['orders', 'status', 'ny'],
  ['designForesporsler', 'status', 'ny'],
  ['henvendelser', 'status', 'ny'],
  ['prosjektIdeer', 'status', 'ny'],
  ['gavekort', 'status', 'venter'],
]

const tell = (q: ReturnType<typeof query>) =>
  getCountFromServer(q)
    .then((s) => s.data().count)
    .catch(() => 0)

export async function antallNyttIInnboksen(): Promise<number> {
  const graveringer = collection(db, 'graveringBestillinger')
  const apne = where('status', 'in', ['ny', 'akseptert'])
  const tall = await Promise.all([
    ...KILDER.map(([samling, felt, verdi]) => tell(query(collection(db, samling), where(felt, '==', verdi)))),
    /*
     * Graveringer er akseptert fra start, så «ny» holder ikke: det som teller
     * er jobber som ikke er gravert ennå. Felt som mangler kan ikke spørres
     * etter, så det regnes som alle åpne minus de som er gjort.
     */
    tell(query(graveringer, apne)),
    tell(query(graveringer, apne, where('gjort', '==', true))).then((n) => -n),
  ])
  return Math.max(0, tall.reduce((a, b) => a + b, 0))
}
