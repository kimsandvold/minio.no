import { useEffect, useRef, useState } from 'react'
import type { ManifoldToplevel } from 'manifold-3d'
import wasmUrl from 'manifold-3d/manifold.wasm?url'
import { byggAdapter, type AdapterModell } from './slangeadapterGeometri'
import type { AdapterConfig } from './slangeadapter'

let motor: Promise<ManifoldToplevel> | null = null

/** Geometrimotoren (WebAssembly) lastes først når noen åpner designeren. */
export function hentMotor(): Promise<ManifoldToplevel> {
  motor ??= import('manifold-3d')
    .then(({ default: Module }) => Module({ locateFile: () => wasmUrl }))
    .then((w) => {
      w.setup()
      return w
    })
    .catch((feil) => {
      motor = null // et nettverksglipp skal ikke låse siden til den lastes på nytt
      throw feil
    })
  return motor
}

/** Modellen for gjeldende valg. Forrige modell blir stående mens den nye bygges. */
export function useAdapter(config: AdapterConfig): { modell: AdapterModell | null; feil: boolean } {
  const [w, settW] = useState<ManifoldToplevel | null>(null)
  const [modell, settModell] = useState<AdapterModell | null>(null)
  const [feil, settFeil] = useState(false)
  const sistBygget = useRef(0)

  useEffect(() => {
    let aktiv = true
    hentMotor().then(
      (m) => aktiv && settW(() => m),
      (e) => {
        console.error('Kunne ikke laste 3D-motoren', e)
        if (aktiv) settFeil(true)
      },
    )
    return () => { aktiv = false }
  }, [])

  useEffect(() => {
    if (!w) return
    const bygg = (merk: boolean) => {
      try {
        settModell(byggAdapter(w, config, { merk }))
        sistBygget.current = performance.now()
        settFeil(false)
      } catch (e) {
        console.error('Kunne ikke bygge adapteren', e)
        settModell(null)
        settFeil(true)
      }
    }
    // Formen følger med mens man drar; varenummeret graveres når man stopper.
    const form = setTimeout(() => bygg(false), Math.max(0, 60 - (performance.now() - sistBygget.current)))
    const ferdig = setTimeout(() => bygg(true), 600)
    return () => { clearTimeout(form); clearTimeout(ferdig) }
  }, [w, config])

  return { modell, feil }
}
