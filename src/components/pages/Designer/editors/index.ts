import type { ComponentType } from 'react'
import type { DesignConfig } from '../../../../designer/types'
import { garasjeApninger } from '../../../../designer/templates/garasje'
import { gjeldendeFloyer } from '../../../../designer/templates/garasje-modell'
import ApningerPanel from './ApningerPanel'
import FloyPanel from './FloyPanel'
import PlanEditor from './PlanEditor'

/**
 * Produktspesifikke redigeringspaneler.
 *
 * Noen produkter lar kunden komponere modellen selv – lister med elementer
 * (åpninger, tilbygg, etasjer) som verken er en slider eller en knapperad, og
 * som derfor ikke kan beskrives av `ProductTemplate`-kontrakten.
 *
 * Registeret bor i skallet, ikke i `src/designer`, nettopp fordi
 * designer-motoren skal kunne trekkes ut som eget domene uten å dra med seg
 * React (se `ARCHITECTURE.md` § 2).
 */

export interface EditorProps {
  config: DesignConfig
  patch: (p: Partial<DesignConfig>) => void
  disabled?: boolean
  /**
   * Elementet kunden nettopp klikket på i 3D. Panelet åpner raden for det, så
   * man får egenskapene til det man peker på uten å lete i lista.
   */
  valgtElement?: string | null
}

export interface ProduktEditor {
  /** Seksjons-id (brukes til å holde styr på hvilken som er åpen). */
  id: string
  /**
   * Panelet tar hele arbeidsflaten i midten som en egen visningsmodus, i
   * stedet for å ligge i sidepanelet. Planeditoren trenger plassen: å tegne
   * opp et bygg i en 300 px kolonne er ikke arbeid, det er fikling.
   */
  hovedflate?: boolean
  /** Ikon i modusbryteren når panelet er en hovedflate. */
  ikon?: string
  /** Overskrift på seksjonen i sidepanelet. */
  tittel: string
  /** Kort sammendrag vist sammenslått, f.eks. «1 port, 2 vinduer». */
  meta?: (config: DesignConfig) => string
  komponent: ComponentType<EditorProps>
  /**
   * Hvilket element i dette panelet en del-id (`Prisme.pid`) hører til.
   * Returner null når delen ikke er panelets ansvar. Produktspesifikk
   * kunnskap om pid-navn hører hjemme her, ikke i viewporten.
   */
  velgFraPid?: (pid: string) => string | null
}

/** «f1-kled-3» (tilbygg) eller «st-f1-ute-4» (bygningsdel) → «f1». */
const velgFloy = (pid: string) => /(?:^|-)(f\d+)(?:-|$)/.exec(pid)?.[1] ?? null

/** Antall i flertall på norsk, f.eks. «2 vinduer». */
const tell = (n: number, ental: string, flertall: string) => `${n} ${n === 1 ? ental : flertall}`

/** Panelene hvert produkt bidrar med, i den rekkefølgen de vises. */
export const PRODUKT_EDITORER: Record<string, ProduktEditor[]> = {
  garasje: [{
    id: 'plan',
    hovedflate: true,
    ikon: 'faBorderAll',
    tittel: 'Plan',
    meta: (config) => {
      const B = Number(config.bredde ?? 360)
      const D = Number(config.dybde ?? 600)
      const f = gjeldendeFloyer(config, B * 10, D * 10).filter((x) => !x.integrert)
      return `${B} × ${D} cm${f.length ? ` + ${tell(f.length, 'tilbygg', 'tilbygg')}` : ''}`
    },
    komponent: PlanEditor,
    velgFraPid: velgFloy,
  }, {
    id: 'floyer',
    tittel: 'Deler og tilbygg',
    meta: (config) => {
      const f = gjeldendeFloyer(config, Number(config.bredde ?? 360) * 10, Number(config.dybde ?? 600) * 10)
      const deler = f.filter((x) => x.integrert).length
      const tilbygg = f.length - deler
      return [deler && tell(deler, 'del', 'deler'), tilbygg && tell(tilbygg, 'tilbygg', 'tilbygg')].filter(Boolean).join(', ') || 'Ingen'
    },
    komponent: FloyPanel,
    velgFraPid: velgFloy,
  }, {
    id: 'apninger',
    tittel: 'Åpninger',
    meta: (config) => {
      const a = garasjeApninger(config)
      if (!a.length) return 'Ingen'
      const deler = [
        a.filter((x) => x.type === 'port').length && tell(a.filter((x) => x.type === 'port').length, 'port', 'porter'),
        a.filter((x) => x.type === 'dor').length && tell(a.filter((x) => x.type === 'dor').length, 'dør', 'dører'),
        a.filter((x) => x.type === 'vindu').length && tell(a.filter((x) => x.type === 'vindu').length, 'vindu', 'vinduer'),
      ].filter(Boolean)
      return deler.join(', ')
    },
    komponent: ApningerPanel,
    // «bjelke-venstre-vindu1-0», «glass-vindu1», «port-port1-2», «krybbe-u-…».
    velgFraPid: (pid) => /(?:^|-)((?:port|dor|vindu|a)\d+)(?:-|$)/.exec(pid)?.[1] ?? null,
  }],
}
