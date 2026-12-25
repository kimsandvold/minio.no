import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getAllOrders } from '../../../../services/orderService'
import {
  getAlleForesporsler,
  lagreForesporselKalkyle,
  oppdaterForesporselOppfolging,
  oppdaterForesporselStatus,
} from '../../../../services/foresporselService'
import {
  getAlleGraveringer,
  graveringStatusLabel,
  oppdaterGraveringOppfolging,
  oppdaterGraveringStatus,
  type GraveringBestilling,
  type GraveringStatus,
} from '../../../../services/graveringService'
import { getAlleHenvendelser, oppdaterHenvendelseStatus } from '../../../../services/henvendelseService'
import { getAlleProsjektIdeer, oppdaterProsjektIdeStatus } from '../../../../services/prosjektIdeService'
import { getAlleGavekort, gavekortStatusNavn, settGavekortStatus, type Gavekort } from '../../../../services/gavekortService'
import { getAlleVurderinger } from '../../../../services/vurderingService'
import { settPlanlagtDato, type PlanSamling } from '../../../../services/planService'
import type { Order, OrderStatus } from '../../../../types/order'
import { orderStatusLabels } from '../../../../types/order'
import type { DesignForesporsel } from '../../../../types/foresporsel'
import { foresporselStatusLabel, foresporselTypeLabel } from '../../../../types/foresporsel'
import type { Henvendelse } from '../../../../types/henvendelse'
import { henvendelseKildeLabel, henvendelseStatusLabel } from '../../../../types/henvendelse'
import type { ProsjektIde } from '../../../../types/prosjektIde'
import { prosjektIdeStatusLabel } from '../../../../types/prosjektIde'
import { kategoriNavn, type Vurdering } from '../../../../types/vurdering'
import { idag, type Oppfolging } from '../../../../types/oppfolging'
import { EGET_SYMBOL } from '../../Gravering/egetMotiv'
import GraveringKort from '../GraveringKort'
import { OrdreDetaljer } from '../AdminOrderCard'
import {
  ForesporselDetaljer,
  GavekortDetaljer,
  HenvendelseDetaljer,
  ProsjektIdeDetaljer,
  VurderingDetaljer,
} from './detaljer'

/**
 * Innboksens datalag: alt som kommer inn, fra sju kilder, som ÉN liste.
 *
 * Hver kilde hentes for seg og feiler for seg – går gavekortene ned, skal
 * graveringene fortsatt vises. Endringer (status, oppfølging, plan) lagres
 * optimistisk og speiles rett inn i lista, slik at innboksen og kalenderen
 * alltid viser det samme.
 */

export type InnboksType =
  | 'gravering'
  | 'bestilling'
  | 'foresporsel'
  | 'henvendelse'
  | 'prosjektide'
  | 'gavekort'
  | 'vurdering'

export const TYPER: Record<InnboksType, { navn: string; flertall: string; ikon: string }> = {
  gravering: { navn: 'Gravering', flertall: 'Graveringer', ikon: 'faPenNib' },
  bestilling: { navn: 'Nettbutikk', flertall: 'Nettbutikk', ikon: 'faBoxOpen' },
  foresporsel: { navn: 'Forespørsel', flertall: 'Forespørsler', ikon: 'faHammer' },
  henvendelse: { navn: 'Henvendelse', flertall: 'Henvendelser', ikon: 'faEnvelope' },
  prosjektide: { navn: 'Prosjektidé', flertall: 'Prosjektidéer', ikon: 'faLightbulb' },
  gavekort: { navn: 'Gavekort', flertall: 'Gavekort', ikon: 'faGift' },
  vurdering: { navn: 'Vurdering', flertall: 'Vurderinger', ikon: 'faStar' },
}

export const TYPE_REKKEFOLGE: InnboksType[] = [
  'gravering',
  'bestilling',
  'foresporsel',
  'henvendelse',
  'prosjektide',
  'gavekort',
  'vurdering',
]

export type Tone = 'ny' | 'venter' | 'ferdig'

export interface Element {
  /** `type:id` – unik på tvers av kildene. */
  nokkel: string
  type: InnboksType
  id: string
  /** Når det kom inn, i ms. 0 når datoen mangler. */
  tid: number
  tittel: string
  undertittel: string
  belop?: number
  status: string
  tone: Tone
  /** Ingen har rørt den ennå. */
  ny: boolean
  /** Det er fortsatt noe å gjøre med den. */
  aaBehandle: boolean
  /** Oppfølgingsmarkørene, for typer som har dem. */
  oppfolging?: Oppfolging
  /** Jobber som kan legges i kalenderen. */
  plan?: { samling: PlanSamling; dato: string | null }
  /** Fritekst det søkes i, med små bokstaver. */
  sok: string
}

/** Firestore-tidsstempel (eller noe som ligner) → ms. */
export function ms(verdi: unknown): number {
  const v = verdi as { toMillis?: () => number; toDate?: () => Date; seconds?: number } | null | undefined
  if (!v) return 0
  if (typeof v.toMillis === 'function') return v.toMillis()
  if (typeof v.toDate === 'function') return v.toDate().getTime()
  if (typeof v.seconds === 'number') return v.seconds * 1000
  return 0
}

const tre = <S extends string>(s: S, nyVerdi: S, ferdige: S[]): Tone =>
  s === nyVerdi ? 'ny' : ferdige.includes(s) ? 'ferdig' : 'venter'

const sok = (...deler: Array<string | number | undefined | null>) => deler.filter(Boolean).join(' ').toLowerCase()

const helt = (o: Oppfolging) => Boolean(o.gjort && o.sendt && o.fakturert)

// --- Fra hver kilde til felles element ------------------------------------

function fraGravering(b: GraveringBestilling, iOrdren: number): Element {
  const solgtGavekort = b.valg.gave?.modus === 'gavekort'
  const forsteLinje = b.valg.linjer.find((l) => l.trim())
  return {
    nokkel: `gravering:${b.id}`,
    type: 'gravering',
    id: b.id as string,
    tid: ms(b.createdAt),
    tittel: b.navn,
    undertittel: [
      `${b.produktNavn}${b.antall > 1 ? ` × ${b.antall}` : ''}`,
      forsteLinje ? `«${forsteLinje}»` : null,
      b.valg.symbol === EGET_SYMBOL ? 'eget motiv' : null,
      iOrdren > 1 ? `${iOrdren} varer i ordren` : null,
      solgtGavekort ? 'gavekort solgt' : null,
    ]
      .filter(Boolean)
      .join(' · '),
    belop: b.prisSum,
    status: graveringStatusLabel[b.status] ?? b.status,
    tone: b.status === 'akseptert' ? 'ny' : tre(b.status, 'ny', ['lukket']),
    // Akseptert fra start – «ny» er da det som ikke er planlagt eller gjort ennå.
    // Eldre bestillinger står som «ny» selv etter at de er gravert; de er ikke nye.
    ny: !b.gjort && (b.status === 'ny' || (b.status === 'akseptert' && !b.planlagtDato)),
    aaBehandle: b.status !== 'lukket' && !helt(b),
    oppfolging: b,
    plan: solgtGavekort ? undefined : { samling: 'graveringBestillinger', dato: b.planlagtDato ?? null },
    sok: sok(b.navn, b.epost, b.telefon, b.produktNavn, b.sted, b.melding, ...b.valg.linjer, b.ordreId),
  }
}

function fraOrdre(o: Order): Element {
  const varer = o.items?.length ?? 0
  return {
    nokkel: `bestilling:${o.id}`,
    type: 'bestilling',
    id: o.id,
    tid: ms(o.createdAt),
    tittel: o.customerName || o.userName || 'Kunde',
    undertittel: [o.items?.map((i) => i.type).slice(0, 2).join(', '), `${varer} vare${varer === 1 ? '' : 'r'}`, `#${o.id.slice(0, 6)}`]
      .filter(Boolean)
      .join(' · '),
    belop: o.totalSum,
    status: orderStatusLabels[o.status],
    tone: tre<OrderStatus>(o.status, 'ny', ['ferdig', 'kansellert']),
    ny: o.status === 'ny' && !o.gjort,
    aaBehandle: o.status !== 'kansellert' && !(o.sendt && o.fakturert),
    oppfolging: o,
    plan: o.status === 'kansellert' ? undefined : { samling: 'orders', dato: o.planlagtDato ?? null },
    sok: sok(o.customerName, o.customerEmail, o.customerPhone, o.userEmail, o.id, ...(o.items ?? []).map((i) => i.type)),
  }
}

function fraForesporsel(f: DesignForesporsel): Element {
  return {
    nokkel: `foresporsel:${f.id}`,
    type: 'foresporsel',
    id: f.id as string,
    tid: ms(f.createdAt),
    tittel: f.kunde?.fulltNavn || f.designNavn,
    undertittel: [foresporselTypeLabel[f.type], f.produktNavn, f.kunde?.fulltNavn ? f.designNavn : null].filter(Boolean).join(' · '),
    belop: f.kalkyle?.pris ?? f.prisEstimatKr,
    status: foresporselStatusLabel[f.status] ?? f.status,
    tone: f.status === 'akseptert' ? 'ny' : tre(f.status, 'ny', ['lukket']),
    ny: f.status === 'ny' && !f.gjort,
    aaBehandle: f.status !== 'lukket' && !(f.sendt && f.fakturert),
    oppfolging: f,
    plan: { samling: 'designForesporsler', dato: f.planlagtDato ?? null },
    sok: sok(f.designNavn, f.produktNavn, f.userEmail, f.kunde?.fulltNavn, f.kunde?.epost, f.melding, f.tilgangskode),
  }
}

function fraHenvendelse(h: Henvendelse): Element {
  return {
    nokkel: `henvendelse:${h.id}`,
    type: 'henvendelse',
    id: h.id as string,
    tid: ms(h.createdAt),
    tittel: h.navn,
    undertittel: `${h.emne} · ${henvendelseKildeLabel[h.kilde]}`,
    status: henvendelseStatusLabel[h.status],
    tone: tre(h.status, 'ny', ['lukket']),
    ny: h.status === 'ny',
    aaBehandle: h.status === 'ny',
    sok: sok(h.navn, h.epost, h.mobil, h.emne, h.melding),
  }
}

function fraIde(i: ProsjektIde): Element {
  return {
    nokkel: `prosjektide:${i.id}`,
    type: 'prosjektide',
    id: i.id as string,
    tid: ms(i.createdAt),
    tittel: i.navn,
    undertittel: [i.prosjektType || 'Prosjektidé', i.sted].filter(Boolean).join(' · '),
    status: prosjektIdeStatusLabel[i.status],
    tone: tre(i.status, 'ny', ['lukket']),
    ny: i.status === 'ny',
    aaBehandle: i.status === 'ny',
    sok: sok(i.navn, i.epost, i.prosjektType, i.sted, i.melding),
  }
}

function fraGavekort(k: Gavekort): Element {
  return {
    nokkel: `gavekort:${k.kode}`,
    type: 'gavekort',
    id: k.kode,
    tid: ms(k.createdAt),
    tittel: `Fra ${k.fra}`,
    undertittel: k.beskrivelse,
    belop: k.verdi,
    status: gavekortStatusNavn[k.status],
    tone: k.status === 'venter' ? 'venter' : 'ferdig',
    ny: k.status === 'venter',
    aaBehandle: k.status === 'venter',
    sok: sok(k.kode, k.fra, k.beskrivelse, k.hilsen),
  }
}

function fraVurdering(v: Vurdering): Element {
  const snitt = [v.produktScore, v.kommunikasjonScore].filter((n): n is number => Boolean(n))
  const stjerner = snitt.length ? (snitt.reduce((a, b) => a + b, 0) / snitt.length).toLocaleString('nb-NO', { maximumFractionDigits: 1 }) : null
  return {
    nokkel: `vurdering:${v.id}`,
    type: 'vurdering',
    id: v.id,
    tid: v.besvartDato ? new Date(`${v.besvartDato}T12:00:00`).getTime() : ms(v.sendt),
    tittel: v.navn || 'Kunde',
    undertittel: [v.produkt, kategoriNavn[v.kategori] ?? v.kategori].filter(Boolean).join(' · '),
    status: stjerner ? `★ ${stjerner}` : 'Besvart',
    tone: 'ferdig',
    ny: false,
    aaBehandle: false,
    sok: sok(v.navn, v.produkt, v.tekst),
  }
}

// --- Hjelpere graveringene trenger -------------------------------------------

function graveringSvar(b: GraveringBestilling): string {
  const fornavn = b.navn.trim().split(' ')[0] || ''
  const kropp = [
    `Hei${fornavn ? ` ${fornavn}` : ''}!`,
    '',
    `Takk for graveringsforespørselen på ${b.produktNavn.toLowerCase()}. Her kommer korrektur og tilbud:`,
    '',
    b.sammendrag,
    '',
    'Si fra om noe skal endres, så graverer vi når du har godkjent.',
    '',
    'Vennlig hilsen',
    'Kim / Minio',
  ].join('\n')
  return `mailto:${b.epost}?subject=${encodeURIComponent(`Gravering – ${b.produktNavn} – Minio`)}&body=${encodeURIComponent(kropp)}`
}

function lastNedSvg(b: GraveringBestilling): void {
  const url = URL.createObjectURL(new Blob([b.svg], { type: 'image/svg+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = b.filnavn || 'gravering.svg'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const GRAVERING_STATUSER: GraveringStatus[] = ['ny', 'besvart', 'akseptert', 'lukket']

// --- Hooken ---------------------------------------------------------------------

interface Kilder {
  graveringer: GraveringBestilling[]
  ordrer: Order[]
  foresporsler: DesignForesporsel[]
  henvendelser: Henvendelse[]
  ideer: ProsjektIde[]
  gavekort: Gavekort[]
  vurderinger: Vurdering[]
}

const TOM: Kilder = { graveringer: [], ordrer: [], foresporsler: [], henvendelser: [], ideer: [], gavekort: [], vurderinger: [] }

export function useInnboks() {
  const [k, settK] = useState<Kilder>(TOM)
  const [laster, settLaster] = useState(true)
  const [feil, settFeil] = useState<string[]>([])

  useEffect(() => {
    const kilder = [
      ['graveringer', getAlleGraveringer],
      ['ordrer', getAllOrders],
      ['foresporsler', getAlleForesporsler],
      ['henvendelser', getAlleHenvendelser],
      ['ideer', getAlleProsjektIdeer],
      ['gavekort', getAlleGavekort],
      ['vurderinger', getAlleVurderinger],
    ] as const
    Promise.allSettled(kilder.map(([, hent]) => hent())).then((svar) => {
      const ny = { ...TOM } as Record<keyof Kilder, unknown[]>
      const mangler: string[] = []
      svar.forEach((s, i) => {
        const [navn] = kilder[i]
        if (s.status === 'fulfilled') ny[navn] = s.value as unknown[]
        else mangler.push(navn)
      })
      settK(ny as unknown as Kilder)
      settFeil(mangler)
      settLaster(false)
    })
  }, [])

  /** Bytter ut ett dokument i én kilde – brukes av alle endringene under. */
  const oppdater = useCallback(
    <N extends keyof Kilder>(navn: N, finn: (x: Kilder[N][number]) => boolean, endring: Partial<Kilder[N][number]>) =>
      settK((f) => ({ ...f, [navn]: (f[navn] as Array<Kilder[N][number]>).map((x) => (finn(x) ? { ...x, ...endring } : x)) })),
    [],
  )

  const ordreAntall = useMemo(
    () =>
      k.graveringer.reduce<Record<string, number>>((n, b) => {
        if (b.ordreId) n[b.ordreId] = (n[b.ordreId] ?? 0) + 1
        return n
      }, {}),
    [k.graveringer],
  )

  const elementer = useMemo<Element[]>(
    () =>
      [
        ...k.graveringer.map((b) => fraGravering(b, ordreAntall[b.ordreId] ?? 1)),
        ...k.ordrer.map(fraOrdre),
        ...k.foresporsler.map(fraForesporsel),
        ...k.henvendelser.map(fraHenvendelse),
        ...k.ideer.map(fraIde),
        ...k.gavekort.map(fraGavekort),
        // Vurderinger som ikke er besvart, er noe vi har sendt – ikke noe som har kommet inn.
        ...k.vurderinger.filter((v) => v.besvart).map(fraVurdering),
      ].sort((a, b) => b.tid - a.tid),
    [k, ordreAntall],
  )

  // --- Endringer ------------------------------------------------------------------

  const oppfolging = useCallback(
    async (el: Element, endring: Oppfolging) => {
      if (el.type === 'gravering') {
        await oppdaterGraveringOppfolging(el.id, endring)
        oppdater('graveringer', (b) => b.id === el.id, endring)
      } else if (el.type === 'bestilling') {
        const { updateOrderOppfolging } = await import('../../../../services/orderService')
        await updateOrderOppfolging(el.id, endring)
        oppdater('ordrer', (o) => o.id === el.id, endring)
      } else if (el.type === 'foresporsel') {
        await oppdaterForesporselOppfolging(el.id, endring)
        oppdater('foresporsler', (f) => f.id === el.id, endring)
      }
    },
    [oppdater],
  )

  const settPlan = useCallback(
    async (el: Element, dato: string | null) => {
      if (!el.plan) return
      const navn = el.type === 'gravering' ? 'graveringer' : el.type === 'bestilling' ? 'ordrer' : 'foresporsler'
      oppdater(navn, (x: { id?: string }) => x.id === el.id, { planlagtDato: dato })
      try {
        await settPlanlagtDato(el.plan.samling, el.id, dato)
      } catch (e) {
        // Rulles tilbake – en plan som bare finnes i nettleseren er verre enn ingen.
        oppdater(navn, (x: { id?: string }) => x.id === el.id, { planlagtDato: el.plan.dato })
        throw e
      }
    },
    [oppdater],
  )

  /** «Ferdig» fra kalenderen: markerer jobben som gjort i dag. */
  const markerGjort = useCallback(
    (el: Element, gjort: boolean) => oppfolging(el, gjort ? { gjort: true, gjortDato: idag() } : { gjort: false, gjortDato: null }),
    [oppfolging],
  )

  /** Det som folder seg ut for ett element. */
  const detaljer = useCallback(
    (el: Element): ReactNode => {
      switch (el.type) {
        case 'gravering': {
          const b = k.graveringer.find((x) => x.id === el.id)
          if (!b) return null
          return (
            <GraveringKort
              b={b}
              innfelt
              iOrdren={ordreAntall[b.ordreId] ?? 1}
              statuser={GRAVERING_STATUSER}
              statusNavn={graveringStatusLabel}
              onStatus={(status) => {
                oppdater('graveringer', (x) => x.id === el.id, { status })
                oppdaterGraveringStatus(el.id, status).catch(() => {})
              }}
              onOppfolging={(endring) => oppfolging(el, endring)}
              onLastNed={() => lastNedSvg(b)}
              svarLenke={graveringSvar(b)}
            />
          )
        }
        case 'bestilling': {
          const o = k.ordrer.find((x) => x.id === el.id)
          if (!o) return null
          return (
            <OrdreDetaljer
              order={o}
              innfelt
              onStatusChange={(_, status) => oppdater('ordrer', (x) => x.id === el.id, { status })}
              onOppfolgingChange={(_, endring) => oppdater('ordrer', (x) => x.id === el.id, endring)}
            />
          )
        }
        case 'foresporsel': {
          const f = k.foresporsler.find((x) => x.id === el.id)
          if (!f) return null
          return (
            <ForesporselDetaljer
              f={f}
              onStatus={(status) => {
                oppdater('foresporsler', (x) => x.id === el.id, { status })
                oppdaterForesporselStatus(el.id, status).catch(() => {})
              }}
              onKalkyle={async (kalkyle) => {
                await lagreForesporselKalkyle(el.id, kalkyle)
                oppdater('foresporsler', (x) => x.id === el.id, { kalkyle })
              }}
              onOppfolging={(endring) => oppfolging(el, endring)}
            />
          )
        }
        case 'henvendelse': {
          const h = k.henvendelser.find((x) => x.id === el.id)
          if (!h) return null
          return (
            <HenvendelseDetaljer
              h={h}
              onStatus={(status) => {
                oppdater('henvendelser', (x) => x.id === el.id, { status })
                oppdaterHenvendelseStatus(el.id, status).catch(() => {})
              }}
            />
          )
        }
        case 'prosjektide': {
          const i = k.ideer.find((x) => x.id === el.id)
          if (!i) return null
          return (
            <ProsjektIdeDetaljer
              ide={i}
              onStatus={(status) => {
                oppdater('ideer', (x) => x.id === el.id, { status })
                oppdaterProsjektIdeStatus(el.id, status).catch(() => {})
              }}
            />
          )
        }
        case 'gavekort': {
          const g = k.gavekort.find((x) => x.kode === el.id)
          if (!g) return null
          return (
            <GavekortDetaljer
              k={g}
              onStatus={(status) => {
                oppdater('gavekort', (x) => x.kode === el.id, { status })
                settGavekortStatus(el.id, status).catch(() => {})
              }}
            />
          )
        }
        case 'vurdering': {
          const v = k.vurderinger.find((x) => x.id === el.id)
          return v ? <VurderingDetaljer v={v} /> : null
        }
      }
    },
    [k, ordreAntall, oppdater, oppfolging],
  )

  /** Graveringen selv, til miniatyren i raden. */
  const gravering = useCallback((id: string) => k.graveringer.find((b) => b.id === id), [k.graveringer])
  /** Første skisse på en nettbutikkordre, til miniatyren. */
  const ordreskisse = useCallback((id: string) => k.ordrer.find((o) => o.id === id)?.items?.find((i) => i.skisse)?.skisse, [k.ordrer])

  return { laster, feil, elementer, detaljer, settPlan, markerGjort, gravering, ordreskisse }
}
