import { collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { LAGER_COLLECTION, MAKS_LAGER, type Linje } from '../deler/lager'

const ref = (nr: string) => doc(db, LAGER_COLLECTION, nr)
const antallI = (d: Record<string, unknown> | undefined) => Number(d?.antall) || 0

/** Hele lageret, oppdatert fortløpende – også når en kunde kjøper mens siden er åpen. */
export const folgLager = (paaData: (l: Linje[]) => void, paaFeil: () => void) =>
  onSnapshot(
    collection(db, LAGER_COLLECTION),
    (s) => paaData(s.docs.map((d) => ({ nr: d.id, antall: antallI(d.data()) })).sort((a, b) => a.nr.localeCompare(b.nr, 'nb', { numeric: true }))),
    paaFeil,
  )

export const folgVare = (nr: string, paaData: (antall: number) => void, paaFeil: () => void) =>
  onSnapshot(ref(nr), (d) => paaData(antallI(d.data())), paaFeil)

/** Regner ut fra det som står i basen akkurat nå, så et salg i samme øyeblikk ikke overskrives. */
export const endreLager = (nr: string, ny: (naa: number) => number): Promise<void> =>
  runTransaction(db, async (t) => {
    const naa = antallI((await t.get(ref(nr))).data())
    t.set(ref(nr), { antall: Math.min(MAKS_LAGER, Math.max(0, Math.round(ny(naa)))), oppdatert: serverTimestamp() })
  })

export const fjernVare = (nr: string) => deleteDoc(ref(nr))
