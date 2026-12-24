import { useEffect, useRef, useState } from 'react'
import type { ForhandsvisningSide, PlanArgs } from '../../../designer/pdf'

export interface PlanSide {
  url: string
  navn: string
  type: ForhandsvisningSide['type']
  /** A4 liggende? */
  liggende: boolean
}

/** Sidene som vises skarpt før kjøp – ved kjøpsknappen og i forhåndsvisningen. */
export type Utvalg = 'forside' | 'tegning' | 'detalj' | 'montering' | 'kappliste'

/**
 * Plukker ut sidene som best viser hva kunden får. Monteringshefter har
 * illustrerte steg; de store planene har byggedetaljer i stedet.
 */
export function utvalgteSider(sider: PlanSide[]): Array<{ id: Utvalg; tittel: string; indeks: number }> {
  const finn = (...m: RegExp[]) => m.reduce((i, r) => (i >= 0 ? i : sider.findIndex((s) => r.test(s.navn))), -1)
  const steg = sider.flatMap((s, i) => (s.navn.startsWith('Montering steg') ? [i] : []))
  return [
    { id: 'forside' as const, tittel: 'Forside', indeks: sider.length ? 0 : -1 },
    { id: 'tegning' as const, tittel: 'Tegninger', indeks: finn(/^K-.*oppriss/i, /^[KT]-/, /^A-/) },
    { id: 'detalj' as const, tittel: 'Detaljer', indeks: steg.length ? -1 : finn(/^D-/) },
    // Første side er mest kapping og forberedelser; den neste viser delene.
    { id: 'montering' as const, tittel: 'Montering', indeks: steg[1] ?? steg[0] ?? -1 },
    { id: 'kappliste' as const, tittel: 'Kappliste', indeks: finn(/^Kappliste/) },
    ...(finn(/^Kappliste/) < 0 ? [{ id: 'kappliste' as const, tittel: 'Materialer', indeks: finn(/^Materialliste/) }] : []),
  ].filter((u) => u.indeks >= 0)
}

/**
 * Lager byggeplanens sider som SVG-bilder (samme komposisjon som PDF-en) for
 * forhåndsvisning. Regenereres når `nokkel` endres (design/opplåsing), med
 * en liten forsinkelse så slider-dra ikke bygger planen for hvert steg.
 */
export function usePlanSider(lagArgs: () => PlanArgs | null, nokkel: string, laast: boolean, aktiv: boolean, filter?: (s: PlanSide) => boolean) {
  const [sider, setSider] = useState<PlanSide[]>([])
  const [laster, setLaster] = useState(false)
  const [feil, setFeil] = useState(false)
  const lagRef = useRef(lagArgs)
  lagRef.current = lagArgs
  const filterRef = useRef(filter)
  filterRef.current = filter

  useEffect(() => {
    if (!aktiv) return
    let avbrutt = false
    const urls: string[] = []
    setLaster(true)
    const t = window.setTimeout(async () => {
      try {
        const args = lagRef.current()
        if (!args) return
        const { planForhandsvisning } = await import('../../../designer/pdf')
        const res = await planForhandsvisning(args, laast)
        if (avbrutt) return
        const ut = res.map((s) => {
          const url = URL.createObjectURL(new Blob([s.svg], { type: 'image/svg+xml' }))
          urls.push(url)
          return { url, navn: s.navn, type: s.type, liggende: s.type === 'ark' }
        })
        setSider(filterRef.current ? ut.filter(filterRef.current) : ut)
        setFeil(false)
      } catch (e) {
        console.error('Forhåndsvisning feilet', e)
        if (!avbrutt) setFeil(true)
      } finally {
        if (!avbrutt) setLaster(false)
      }
    }, 220)
    return () => {
      avbrutt = true
      window.clearTimeout(t)
      // Gi bildene tid til å bli erstattet før URL-ene frigjøres.
      window.setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 4000)
    }
  }, [nokkel, laast, aktiv])

  return { sider, laster, feil }
}
