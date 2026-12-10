import { Fragment, lazy, Suspense, useState } from 'react'
import styled from 'styled-components'
import type { BasketItem } from '../../../types/product'
import type { AnimalHouseConfig } from '../../shared/AnimalHouseVisualizer'
import { maalMerknad, vareMaal, vareValg } from '../../../utils/vareDetaljer'
import type { Order, OrderStatus } from '../../../types/order'
import { orderStatusLabels, orderStatusColors } from '../../../types/order'
import type { Oppfolging } from '../../../types/oppfolging'
import { updateOrderStatus, updateOrderOppfolging } from '../../../services/orderService'
import AdminOppfolging, { OppfolgingMerker } from './AdminOppfolging'
import { kildeFraOrder } from '../../../services/vurderingService'
import { formatSum } from '../../../utils/formatPrice'
import Icon from '../../shared/Icon'

/**
 * Bestillingen som en RAD, ikke et frittstående kort. Rammen og runde hjørner
 * ligger nå på lista rundt, slik at ti bestillinger leser som én tabell i
 * stedet for ti løse bokser.
 */
const Card = styled.div`
  min-width: 0;
  border-bottom: 1px solid #f1f2f4;
  &:last-child { border-bottom: none; }
`

const CardHeader = styled.div<{ $clickable?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.9rem;
  padding: 0.8rem 1rem;
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  &:hover { background: #f9fafb; }

  @media (max-width: 640px) {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
  }
`

const HeaderLeft = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`

const CustomerName = styled.span`
  font-weight: 600;
  font-size: 1rem;
  color: ${({ theme }) => theme.colors.textDark};
`

const OrderMeta = styled.span`
  font-size: 0.8rem;
  color: #7a6f61;
`

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`

const TotalSum = styled.span`
  font-weight: 700;
  font-size: 1rem;
  color: ${({ theme }) => theme.colors.textDark};
`

const StatusBadge = styled.span<{ $color: string }>`
  display: inline-block;
  padding: 0.25rem 0.75rem;
  border-radius: 50px;
  font-size: 0.8rem;
  font-weight: 600;
  color: white;
  background: ${({ $color }) => $color};
`

const ExpandIcon = styled.span<{ $expanded: boolean }>`
  font-size: 0.8rem;
  color: #7a6f61;
  transition: transform 0.2s ease;
  transform: rotate(${({ $expanded }) => ($expanded ? '180deg' : '0')});
`

const Details = styled.div<{ $innfelt?: boolean }>`
  border-top: ${({ $innfelt }) => ($innfelt ? 'none' : '1px solid #efe9e0')};
  padding: ${({ $innfelt }) => ($innfelt ? '0' : '1.5rem')};
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
`

const DetailSection = styled.div`
  h4 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #7a6f61;
    margin-bottom: 0.5rem;
  }
`

const InfoGrid = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 1rem;
  font-size: 0.9rem;

  dt { color: #6b6157; font-weight: 500; }
  /* E-postadresser er lange og har ingen naturlige brytepunkter – uten dette
     sprenger de kortet på en smal skjerm. */
  dd { color: ${({ theme }) => theme.colors.textDark}; margin: 0; overflow-wrap: anywhere; }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
    gap: 0;
    dt { margin-top: 0.5rem; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
    dt:first-child { margin-top: 0; }
  }
`

// 3D-visningen lastes bare når en eldre dyrehus-bestilling uten bilde åpnes.
const AnimalHouseVisualizer = lazy(() => import('../../shared/AnimalHouseVisualizer'))

const ItemList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`

const VareKort = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 280px) minmax(0, 1fr);
  gap: 1.25rem;
  padding: 1rem;
  border: 1px solid #efe9e0;
  border-radius: 12px;
  background: #fff;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`

const Skisse = styled.div<{ $stor?: boolean }>`
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: 10px;
  overflow: hidden;
  background: #f4f2ee;

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    cursor: zoom-in;
  }
  /* Visualiseringen tar høyden fra beholderen. */
  > div { height: 100%; }
`

const IngenSkisse = styled.div`
  height: 100%;
  display: grid;
  place-items: center;
  padding: 1rem;
  text-align: center;
  font-size: 0.8rem;
  color: #8a8075;
`

const StorSkisse = styled.div`
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 2rem;
  background: rgba(20, 24, 32, 0.7);
  cursor: zoom-out;

  img {
    max-width: min(1000px, 100%);
    max-height: 100%;
    border-radius: 12px;
    background: #f4f2ee;
  }
`

const VareTopp = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-weight: 600;
  font-size: 1rem;
  color: ${({ theme }) => theme.colors.textDark};
  margin-bottom: 0.75rem;
`

const Maal = styled.div`
  margin-bottom: 0.9rem;

  em {
    display: block;
    font-style: normal;
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #7a6f61;
    margin-bottom: 0.35rem;
  }
`

const MaalBrikker = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;

  span {
    padding: 0.35rem 0.7rem;
    border-radius: 8px;
    background: #f4f2ee;
    font-size: 0.9rem;
    color: ${({ theme }) => theme.colors.textDark};
  }
  b { font-weight: 700; }
`

/** «Bredde 100 × Dybde 70 × Høyde 70 cm» → brikker med navn og verdi. */
function MaalVisning({ item }: { item: BasketItem }) {
  const linjer = vareMaal(item)
  if (!linjer.length) return null
  const merknad = maalMerknad(item)
  const enkel = !(item.slotDimensions && item.slotDimensions.length > 0) && item.armThickness === undefined
  const d = item.dimensions
  return (
    <Maal>
      <em>Mål{merknad ? ` – ${merknad}` : ''}</em>
      {enkel ? (
        <MaalBrikker>
          <span>Bredde <b>{d.width} cm</b></span>
          {d.depth > 0 && <span>Dybde <b>{d.depth} cm</b></span>}
          <span>Høyde <b>{d.height} cm</b></span>
        </MaalBrikker>
      ) : (
        linjer.map((l, i) => <div key={i}>{l}</div>)
      )}
    </Maal>
  )
}

const FINISH_NOKKEL: Record<string, AnimalHouseConfig['finish']> = { Ubehandlet: 'natural', Grunnet: 'primed', 'Grunnet og malt': 'painted' }

/**
 * Dyrehus bestilt før bildene ble lagret: tegn modellen opp igjen fra målene
 * og valgene som står på bestillingen. Returnerer null for andre produkter.
 */
function dyrehusConfig(item: BasketItem): AnimalHouseConfig | null {
  const katt = /kattehus/i.test(item.type)
  if (!katt && !/hundehus/i.test(item.type)) return null
  const stolpe = item.size?.match(/Stolpehøyde (\d+)/)
  const dor = item.aapning?.match(/Bredde (\d+) × Høyde (\d+)/)
  return {
    width: item.dimensions.width,
    depth: item.dimensions.depth,
    height: item.dimensions.height,
    roof: item.roof === 'Takpapp' ? 'felt' : 'panel',
    finish: FINISH_NOKKEL[item.finish] ?? 'natural',
    entrance: katt ? 'hole' : 'door',
    ...(item.angle && !katt ? { roofPitch: Number(item.angle) } : {}),
    ...(stolpe ? { poleHeight: Number(stolpe[1]) } : {}),
    ...(dor && !katt ? { doorWidth: Number(dor[1]), doorHeight: Number(dor[2]) } : {}),
    ...(katt ? { rampe: /Rampe/.test(item.complexity ?? ''), klorestolpe: /Klorestolpe/.test(item.complexity ?? '') } : {}),
  }
}

function VareSkisse({ item }: { item: BasketItem }) {
  const [stor, setStor] = useState(false)
  if (item.skisse) {
    return (
      <>
        <Skisse>
          <img src={item.skisse} alt={`Kundens design av ${item.type}`} onClick={() => setStor(true)} />
        </Skisse>
        {stor && (
          <StorSkisse onClick={() => setStor(false)}>
            <img src={item.skisse} alt={`Kundens design av ${item.type}, stor`} />
          </StorSkisse>
        )}
      </>
    )
  }
  const dyrehus = dyrehusConfig(item)
  return (
    <Skisse>
      {dyrehus ? (
        <Suspense fallback={<IngenSkisse>Laster 3D …</IngenSkisse>}>
          <AnimalHouseVisualizer {...dyrehus} />
        </Suspense>
      ) : (
        <IngenSkisse>Ingen skisse – bestilt før skissene ble lagret med bestillingen.</IngenSkisse>
      )}
    </Skisse>
  )
}

const StatusControl = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
`

const StatusSelect = styled.select`
  padding: 0.5rem 0.75rem;
  border: 2px solid #e8e1d7;
  border-radius: 6px;
  font-size: 0.9rem;
  font-family: inherit;
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.textDark};
  }
`

const SaveBtn = styled.button`
  padding: 0.5rem 1rem;
  background: ${({ theme }) => theme.colors.textDark};
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease;

  &:hover { background: #2e2a26; }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
`

const NotesBox = styled.div`
  background: #faf7f2;
  padding: 0.75rem;
  border-radius: 6px;
  font-size: 0.9rem;
  color: #4a433c;
  white-space: pre-wrap;
`

const allStatuses: OrderStatus[] = ['ny', 'bekreftet', 'under_arbeid', 'ferdig', 'kansellert']

function formatDate(timestamp: { seconds: number } | null): string {
  if (!timestamp) return ''
  return new Date(timestamp.seconds * 1000).toLocaleDateString('nb-NO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface AdminOrderCardProps {
  order: Order
  onStatusChange: (orderId: string, status: OrderStatus) => void
  onOppfolgingChange: (orderId: string, endring: Oppfolging) => void
}

/**
 * Det utfoldede innholdet: kunde, varer med skisse, status og oppfølging.
 * Brukes både av kortet og av innboksen.
 */
export function OrdreDetaljer({
  order,
  onStatusChange,
  onOppfolgingChange,
  innfelt,
}: AdminOrderCardProps & { innfelt?: boolean }) {
  const [newStatus, setNewStatus] = useState<OrderStatus>(order.status)
  const [saving, setSaving] = useState(false)

  const handleSaveStatus = async () => {
    if (newStatus === order.status) return
    setSaving(true)
    try {
      await updateOrderStatus(order.id, newStatus)
      onStatusChange(order.id, newStatus)
    } catch {
      alert('Kunne ikke oppdatere status.')
    }
    setSaving(false)
  }

  const handleOppfolging = async (endring: Oppfolging) => {
    await updateOrderOppfolging(order.id, endring)
    onOppfolgingChange(order.id, endring)
  }

  return (
    <Details $innfelt={innfelt}>
      <DetailSection>
        <h4>Kundeinformasjon</h4>
        <InfoGrid>
          <dt>Navn</dt><dd>{order.customerName}</dd>
          <dt>E-post</dt><dd>{order.customerEmail}</dd>
          <dt>Telefon</dt><dd>{order.customerPhone}</dd>
          {order.customerAddress && (
            <><dt>Adresse</dt><dd>{order.customerAddress}, {order.customerPostnr} {order.customerPoststed}</dd></>
          )}
          <dt>Konto</dt><dd>{order.userEmail}</dd>
        </InfoGrid>
      </DetailSection>

      <DetailSection>
        <h4>Varer</h4>
        <ItemList>
          {order.items.map((item, i) => (
            <VareKort key={i}>
              <VareSkisse item={item} />
              <div>
                <VareTopp>
                  <span>{item.type}{item.quantity > 1 ? ` (${item.quantity} stk)` : ''}</span>
                  <span>{item.price}</span>
                </VareTopp>
                <MaalVisning item={item} />
                <InfoGrid>
                  {vareValg(item).map(([etikett, verdi]) => (
                    <Fragment key={etikett}><dt>{etikett}</dt><dd>{verdi}</dd></Fragment>
                  ))}
                </InfoGrid>
              </div>
            </VareKort>
          ))}
        </ItemList>
      </DetailSection>

      {order.notes && (
        <DetailSection>
          <h4>Tilleggsinformasjon</h4>
          <NotesBox>{order.notes}</NotesBox>
        </DetailSection>
      )}

      <DetailSection>
        <h4>Oppdater status</h4>
        <StatusControl>
          <StatusSelect value={newStatus} onChange={e => setNewStatus(e.target.value as OrderStatus)}>
            {allStatuses.map(s => (
              <option key={s} value={s}>{orderStatusLabels[s]}</option>
            ))}
          </StatusSelect>
          <SaveBtn onClick={handleSaveStatus} disabled={saving || newStatus === order.status}>
            {saving ? 'Lagrer...' : 'Lagre'}
          </SaveBtn>
        </StatusControl>
      </DetailSection>

      <DetailSection>
        <h4>Oppfølging</h4>
        <AdminOppfolging verdi={order} onLagre={handleOppfolging} vurdering={kildeFraOrder(order)} />
      </DetailSection>
    </Details>
  )
}

export default function AdminOrderCard({ order, onStatusChange, onOppfolgingChange }: AdminOrderCardProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <Card>
      <CardHeader $clickable onClick={() => setExpanded(!expanded)}>
        <HeaderLeft>
          <CustomerName>{order.customerName}</CustomerName>
          <OrderMeta>#{order.id.slice(0, 8)} &middot; {formatDate(order.createdAt)} &middot; {order.items.length} vare{order.items.length !== 1 ? 'r' : ''}</OrderMeta>
        </HeaderLeft>
        <HeaderRight>
          <OppfolgingMerker verdi={order} />
          <TotalSum>{formatSum(order.totalSum)}</TotalSum>
          <StatusBadge $color={orderStatusColors[order.status]}>
            {orderStatusLabels[order.status]}
          </StatusBadge>
          <ExpandIcon $expanded={expanded}>
            <Icon name="faArrowRight" />
          </ExpandIcon>
        </HeaderRight>
      </CardHeader>

      {expanded && (
        <OrdreDetaljer order={order} onStatusChange={onStatusChange} onOppfolgingChange={onOppfolgingChange} />
      )}
    </Card>
  )
}
