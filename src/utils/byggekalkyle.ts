import type { ProductTemplate } from '../designer/types'

/**
 * Hva det koster å bygge et design for en kunde – internt verktøy i admin.
 *
 * Admin setter timene for STANDARDSTØRRELSEN av hver modell. For et konkret
 * design skaleres de med det malen selv regner ut av arbeid (eller materialer,
 * når malen ikke har egne timer), så en benk på tre meter ikke får samme tid
 * som en på halvannen.
 */
export interface ByggeInnstillinger {
  /** kr per arbeidstime. */
  timepris: number
  /** Påslag på materialer i prosent (henting, svinn, skruer). */
  paaslagProsent: number
  /** Timer for standardstørrelsen, per produkt-id. Mangler = bruk forslaget. */
  timer: Record<string, number>
  /** Vises byggeprisen for kunden? Mangler = som malen er satt opp (byggPaaForesporsel). */
  visPris: Record<string, boolean>
  /** Rabatt på bygging. Prosenten huskes selv om kampanjen er av. */
  kampanje: Record<string, { aktiv: boolean; prosent: number }>
}

/**
 * Det kunden får lese. Timer og satser er bare med for modeller der prisen
 * vises – der trengs de for å regne ut prisen for kundens mål.
 */
export interface OffentligByggepris {
  visPris: boolean
  rabattProsent: number
  timer?: number
  timepris?: number
  paaslagProsent?: number
}

/** Uten egne timer og uten anslag i malen ville kunden fått en tilfeldig pris. */
export const kanVisePris = (mal: ProductTemplate, egneTimer?: number) => !!(mal.ferdigPris || egneTimer || standardFor(mal).harAnslag)

/**
 * Prisen er skjult til den slås på i admin: anslaget for søppelboden (~51 000 kr)
 * ligger langt over «fra»-prisen på produktsiden.
 */
const SKJULT_SOM_STANDARD = new Set(['soppelboder'])

export const viserPris = (i: Pick<ByggeInnstillinger, 'visPris'>, mal: ProductTemplate, egneTimer?: number) =>
  kanVisePris(mal, egneTimer) && (i.visPris[mal.id] ?? (!mal.byggPaaForesporsel && !SKJULT_SOM_STANDARD.has(mal.id)))

export const rabattFor = (i: Pick<ByggeInnstillinger, 'kampanje'>, id: string) => (i.kampanje[id]?.aktiv ? i.kampanje[id].prosent : 0)

export function offentligUtdrag(i: ByggeInnstillinger, maler: ProductTemplate[]): Record<string, OffentligByggepris> {
  return Object.fromEntries(
    maler.map((m) => {
      const visPris = viserPris(i, m, i.timer[m.id])
      return [m.id, {
        visPris,
        // Fast prisformel deles med produktsiden, så den kan ikke ha rabatt bare her.
        rabattProsent: m.ferdigPris ? 0 : rabattFor(i, m.id),
        ...(visPris && !m.ferdigPris
          ? { timer: i.timer[m.id] ?? standardFor(m).forslag, timepris: i.timepris, paaslagProsent: i.paaslagProsent }
          : {}),
      }]
    }),
  )
}

// Samme satser som designverktøyet bruker (DesignerPage: BYGGE_TIMEPRIS, MATERIAL_PAASLAG).
export const STANDARD_BYGGEINNSTILLINGER: ByggeInnstillinger = { timepris: 800, paaslagProsent: 30, timer: {}, visPris: {}, kampanje: {} }

export interface Byggekalkyle {
  timer: number
  timepris: number
  materialKr: number
  paaslagProsent: number
  /** Frakt, montering hos kunden o.l. */
  annetKr: number
  /** Rabatt på materialer og arbeid – ikke på frakt og annet. */
  rabattProsent: number
  /** Prisen kunden får. */
  pris: number
}

/** Uten egne timer fra malen: samme utgangspunkt som designverktøyet. */
const RESERVE_TIMER = 3

const halvtime = (n: number) => Math.max(0.5, Math.round(n * 2) / 2)

export interface Modelltimer {
  /** Malens eget anslag for standardstørrelsen. */
  forslag: number
  /** false = malen har ikke eget anslag, og `forslag` er bare en reserve. */
  harAnslag: boolean
  materialKr: number
  maal: string
}

export function standardFor(mal: ProductTemplate): Modelltimer {
  const bom = mal.beregn(mal.defaultConfig)
  return { forslag: halvtime(bom.arbeidstimer ?? RESERVE_TIMER), harAnslag: !!bom.arbeidstimer, materialKr: bom.estimatKr, maal: bom.maal ?? '' }
}

/** Timer for akkurat dette designet. */
export function timerForDesign(mal: ProductTemplate, config: Record<string, unknown> | undefined, estimatKr: number, egneTimer?: number): number {
  const std = mal.beregn(mal.defaultConfig)
  const design = config ? mal.beregn({ ...mal.defaultConfig, ...config } as typeof mal.defaultConfig) : std
  const utgangspunkt = egneTimer ?? std.arbeidstimer ?? RESERVE_TIMER
  const forhold =
    std.arbeidstimer && design.arbeidstimer
      ? design.arbeidstimer / std.arbeidstimer
      : std.estimatKr > 0 && estimatKr > 0
        ? Math.min(2.5, Math.max(0.5, estimatKr / std.estimatKr))
        : 1
  return halvtime(utgangspunkt * forhold)
}

export function regnPris(k: Omit<Byggekalkyle, 'pris'>) {
  const materialer = Math.round(k.materialKr * (1 + k.paaslagProsent / 100))
  const arbeid = Math.round(k.timer * k.timepris)
  // Rundes til nærmeste tier – ingen gir tilbud på 6 483 kr.
  const tier = (n: number) => Math.round(n / 10) * 10
  const forpris = tier(materialer + arbeid + k.annetKr)
  const pris = tier((materialer + arbeid) * (1 - k.rabattProsent / 100) + k.annetKr)
  return { materialer, arbeid, forpris, pris, rabatt: forpris - pris }
}
