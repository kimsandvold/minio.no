import { useEffect, useState } from 'react'
import styled from 'styled-components'
import LinjeIkon from './LinjeIkon'
import type { ProductTemplate } from '../../../designer/types'
import type { FerdigDesign } from '../../../types/ferdigDesign'
import { hentFerdigDesign, lagreFerdigDesign, lagSlug, slettFerdigDesign } from '../../../services/ferdigDesignService'
import type { FerdigTekstForslag } from '../../../designer/ferdigTekst'

/**
 * Admin: publiser designet som står i verktøyet som et ferdigdesign i
 * butikken (/ferdige-design). Bildet rendres fra 3D-modellen. Åpnet fra et
 * eksisterende ferdigdesign (?ferdig=<slug>) oppdateres det i stedet.
 */
interface Props {
  template: ProductTemplate
  config: FerdigDesign['config']
  overrides: NonNullable<FerdigDesign['overrides']>
  maalTekst: string
  arealTekst: string
  estimatKr: number
  /** Rendrer produktbildet (PNG data-URL) fra 3D-scenen. */
  lagBilde: () => string
  eksisterende: FerdigDesign | null
  /** Tekstforslag laget av designet (fylles inn for nye, kan hentes på nytt). */
  forslag: FerdigTekstForslag
  onClose: () => void
  onLagret: (f: FerdigDesign) => void
}

/** PNG → WebP (mindre dokument i Firestore; transparens beholdes). */
async function tilWebp(png: string): Promise<string> {
  if (!png) return ''
  const img = new Image()
  img.src = png
  await img.decode().catch(() => undefined)
  const c = document.createElement('canvas')
  c.width = img.naturalWidth || 1400
  c.height = img.naturalHeight || 1050
  c.getContext('2d')?.drawImage(img, 0, 0)
  // Hold godt under Firestores 1 MB-grense per dokument.
  for (const q of [0.86, 0.78, 0.68, 0.55]) {
    const url = c.toDataURL('image/webp', q)
    if (url.length < 650_000) return url
  }
  return c.toDataURL('image/webp', 0.45)
}

export default function FerdigDesignModal({ template, config, overrides, maalTekst, arealTekst, estimatKr, lagBilde, eksisterende, forslag, onClose, onLagret }: Props) {
  const [navn, setNavn] = useState(eksisterende?.navn ?? forslag.navn)
  const [slug, setSlug] = useState(eksisterende?.id ?? lagSlug(forslag.navn))
  const [slugRort, setSlugRort] = useState(!!eksisterende)
  const [kort, setKort] = useState(eksisterende?.kortBeskrivelse ?? forslag.kortBeskrivelse)
  const [beskrivelse, setBeskrivelse] = useState(eksisterende?.beskrivelse ?? forslag.beskrivelse)
  // Standard: nivå- eller pakkeprisen for akkurat dette designet, ikke «fra»-prisen.
  const [pris, setPris] = useState<number>(eksisterende?.pris ?? template.planPris?.(config) ?? template.fraPris)
  const [rekkefolge, setRekkefolge] = useState<number>(eksisterende?.rekkefolge ?? 100)
  const [publisert, setPublisert] = useState(eksisterende?.publisert ?? true)
  const [bilde, setBilde] = useState(eksisterende?.bilde ?? '')
  const [nyttBilde, setNyttBilde] = useState(true)
  const [busy, setBusy] = useState(false)
  const [feil, setFeil] = useState('')

  // Rendre et ferskt bilde av modellen slik den står nå.
  useEffect(() => {
    if (!nyttBilde) return
    let avbrutt = false
    void tilWebp(lagBilde()).then((u) => { if (!avbrutt && u) setBilde(u) })
    return () => { avbrutt = true }
    // lagBilde er stabil nok – kjøres bare når «nytt bilde» velges.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nyttBilde])

  const endreNavn = (v: string) => {
    setNavn(v)
    if (!slugRort) setSlug(lagSlug(v))
  }

  /** Fyll inn tekstforslagene på nytt (f.eks. etter at designet er endret). */
  const brukForslag = () => {
    setNavn(forslag.navn)
    if (!slugRort) setSlug(lagSlug(forslag.navn))
    setKort(forslag.kortBeskrivelse)
    setBeskrivelse(forslag.beskrivelse)
  }

  const lagre = async () => {
    const id = lagSlug(slug || navn)
    if (!navn.trim()) return setFeil('Gi designet et navn.')
    if (!id) return setFeil('Ugyldig adresse (slug).')
    if (!(pris >= 1)) return setFeil('Prisen må være minst 1 kr.')
    setBusy(true)
    setFeil('')
    try {
      const nytt = !eksisterende || eksisterende.id !== id
      if (nytt) {
        const finnes = await hentFerdigDesign(id)
        if (finnes) { setBusy(false); return setFeil(`Adressen «${id}» er allerede i bruk.`) }
      }
      const f: FerdigDesign = {
        id,
        templateId: template.id,
        navn: navn.trim(),
        kortBeskrivelse: kort.trim(),
        beskrivelse: beskrivelse.trim(),
        pris: Math.round(pris),
        config,
        overrides,
        bilde,
        maalTekst,
        arealTekst,
        estimatKr,
        publisert,
        rekkefolge,
      }
      await lagreFerdigDesign(f, nytt)
      onLagret(f)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lagre.')
    } finally {
      setBusy(false)
    }
  }

  const slett = async () => {
    if (!eksisterende || !window.confirm(`Slette «${eksisterende.navn}» fra butikken? Kunder som har kjøpt beholder planen sin.`)) return
    setBusy(true)
    try {
      await slettFerdigDesign(eksisterende.id)
      onClose()
    } catch {
      setFeil('Kunne ikke slette.')
      setBusy(false)
    }
  }

  return (
    <Overlay onClick={onClose}>
      <Box onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Publiser ferdigdesign">
        <Lukk onClick={onClose} aria-label="Lukk"><LinjeIkon navn="x" /></Lukk>
        <h3>{eksisterende ? 'Oppdater ferdigdesign' : 'Publiser som ferdigdesign'}</h3>
        <p className="ingress">Designet slik det står i verktøyet nå selges som byggeplan i butikken. Kunden kan kjøpe det som det er – eller tilpasse det videre.</p>

        <Forhand>
          <Bilde>{bilde ? <img src={bilde} alt="" /> : <span>Rendrer bilde …</span>}</Bilde>
          <div>
            <b>{template.navn}</b>
            <span>{maalTekst}</span>
            <span>{arealTekst}</span>
            <NyttBilde type="button" onClick={() => { setNyttBilde(false); setTimeout(() => setNyttBilde(true)) }}>
              <LinjeIkon navn="orbit" /> Nytt bilde fra visningen
            </NyttBilde>
          </div>
        </Forhand>

        <ForslagRad>
          <span><LinjeIkon navn="wand" /> Tekstene er forslag laget av designet – rediger fritt.</span>
          <button type="button" onClick={brukForslag}>Lag forslag på nytt</button>
        </ForslagRad>

        <Felt>
          <label htmlFor="fd-navn">Navn</label>
          <input id="fd-navn" value={navn} maxLength={70} placeholder={`F.eks. «${template.navn} med bod – 6 × 6 m»`} onChange={(e) => endreNavn(e.target.value)} />
        </Felt>
        <Felt>
          <label htmlFor="fd-slug">Adresse</label>
          <Prefiks>
            <span>minio.no/ferdige-design/</span>
            <input id="fd-slug" value={slug} onChange={(e) => { setSlug(e.target.value); setSlugRort(true) }} />
          </Prefiks>
        </Felt>
        <Felt>
          <label htmlFor="fd-kort">Kort beskrivelse</label>
          <input id="fd-kort" value={kort} maxLength={140} placeholder="Én linje som vises på kortet i butikken" onChange={(e) => setKort(e.target.value)} />
        </Felt>
        <Felt>
          <label htmlFor="fd-besk">Beskrivelse</label>
          <textarea id="fd-besk" rows={4} value={beskrivelse} placeholder="Hva gjør dette designet bra? Avsnitt skilles med en tom linje." onChange={(e) => setBeskrivelse(e.target.value)} />
        </Felt>
        <Rad>
          <Felt>
            <label htmlFor="fd-pris">Pris byggeplan</label>
            <Prefiks $etter>
              <input id="fd-pris" type="number" min={1} step={1} value={pris} onChange={(e) => setPris(Number(e.target.value))} />
              <span>kr</span>
            </Prefiks>
          </Felt>
          <Felt>
            <label htmlFor="fd-rekke">Rekkefølge</label>
            <input id="fd-rekke" type="number" step={1} value={rekkefolge} onChange={(e) => setRekkefolge(Number(e.target.value))} />
          </Felt>
        </Rad>
        <Bryter type="button" $on={publisert} onClick={() => setPublisert((v) => !v)}>
          <span>Publisert<em>{publisert ? 'Synlig i butikken' : 'Lagres som utkast – kun synlig for admin'}</em></span>
          <i><b /></i>
        </Bryter>

        {feil && <Feil>{feil}</Feil>}

        <Handlinger>
          {eksisterende && <Slett type="button" onClick={slett} disabled={busy}>Slett</Slett>}
          <Primar type="button" onClick={lagre} disabled={busy}>
            {busy ? 'Lagrer …' : publisert ? (eksisterende ? 'Oppdater i butikken' : 'Publiser i butikken') : 'Lagre utkast'}
          </Primar>
        </Handlinger>
      </Box>
    </Overlay>
  )
}

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 2300;
  display: grid;
  place-items: center;
  padding: 1.25rem;
  background: rgba(20, 24, 32, 0.38);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
`

const Box = styled.div`
  position: relative;
  width: 100%;
  max-width: 520px;
  max-height: 92vh;
  overflow-y: auto;
  padding: 2rem 1.75rem 1.5rem;
  background: #fff;
  color: #1f2329;
  border-radius: 26px;
  box-shadow: 0 2px 6px rgba(16, 24, 40, 0.06), 0 40px 90px -20px rgba(16, 24, 40, 0.4);
  h3 { margin: 0 0 0.4rem; font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; }
  .ingress { margin: 0 0 1.25rem; font-size: 0.86rem; color: #6b7280; line-height: 1.55; }
`

const Lukk = styled.button`
  position: absolute;
  top: 0.9rem;
  right: 0.9rem;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: #f1f2f5;
  color: #3a3f47;
  font-size: 1.05rem;
  cursor: pointer;
  &:hover { background: #e5e7eb; }
`

const Forhand = styled.div`
  display: flex;
  gap: 1rem;
  align-items: center;
  margin-bottom: 1.25rem;
  padding: 0.75rem;
  border-radius: 18px;
  background: #f5f6f8;
  & > div:last-child { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  b { font-size: 0.92rem; font-weight: 600; }
  span { font-size: 0.78rem; color: #6b7280; }
`

const Bilde = styled.div`
  flex-shrink: 0;
  width: 150px;
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: radial-gradient(80% 80% at 50% 40%, #ffffff, #e9ebef);
  overflow: hidden;
  img { width: 100%; height: 100%; object-fit: contain; }
  span { font-size: 0.72rem; color: #9ca3af; }
`

const NyttBilde = styled.button`
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.45rem;
  height: 30px;
  padding: 0 0.7rem;
  border: none;
  border-radius: 999px;
  background: #fff;
  color: #1f2329;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #eceef2; }
`

const ForslagRad = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
  padding: 0.6rem 0.75rem;
  border-radius: 12px;
  background: #fdeee6;
  color: #8a3410;
  font-size: 0.78rem;
  span { display: inline-flex; align-items: center; gap: 0.45rem; }
  button {
    flex-shrink: 0;
    height: 30px;
    padding: 0 0.75rem;
    border: none;
    border-radius: 999px;
    background: #fff;
    color: #bf4b1c;
    font: inherit;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    &:hover { background: #fff5f0; }
  }
`

const Felt = styled.div`
  flex: 1;
  margin-bottom: 0.85rem;
  label { display: block; margin-bottom: 0.35rem; font-size: 0.8rem; font-weight: 600; }
  input, textarea {
    width: 100%;
    padding: 0 0.85rem;
    height: 44px;
    border-radius: 12px;
    border: 1px solid rgba(20, 24, 32, 0.15);
    background: #fff;
    color: #1f2329;
    font: inherit;
    font-size: 0.9rem;
    outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
    &:focus { border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.2); }
  }
  textarea { height: auto; padding: 0.7rem 0.85rem; resize: vertical; line-height: 1.5; }
`

const Prefiks = styled.div<{ $etter?: boolean }>`
  display: flex;
  align-items: center;
  border-radius: 12px;
  border: 1px solid rgba(20, 24, 32, 0.15);
  overflow: hidden;
  &:focus-within { border-color: #bf4b1c; box-shadow: 0 0 0 3px rgba(191, 75, 28, 0.2); }
  span { flex-shrink: 0; padding: 0 0.6rem 0 0.85rem; font-size: 0.82rem; color: #9ca3af; white-space: nowrap; ${({ $etter }) => ($etter ? 'padding: 0 0.85rem 0 0.4rem;' : '')} }
  && input { border: none; box-shadow: none; padding-left: ${({ $etter }) => ($etter ? '0.85rem' : '0')}; }
`

const Rad = styled.div`
  display: flex;
  gap: 0.75rem;
`

const Bryter = styled.button<{ $on: boolean }>`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.8rem 0.9rem;
  border: none;
  border-radius: 14px;
  background: #f5f6f8;
  color: #1f2329;
  text-align: left;
  cursor: pointer;
  span { display: flex; flex-direction: column; gap: 0.1rem; font-size: 0.88rem; font-weight: 600; }
  em { font-style: normal; font-size: 0.76rem; font-weight: 400; color: #6b7280; }
  i { position: relative; flex-shrink: 0; width: 44px; height: 26px; border-radius: 999px; background: ${({ $on }) => ($on ? '#bf4b1c' : '#d6d9df')}; transition: background 0.2s; }
  b { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.2); transform: translateX(${({ $on }) => ($on ? '18px' : '0')}); transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1); }
`

const Feil = styled.p`
  margin: 0.8rem 0 0;
  font-size: 0.8rem;
  color: #b23b2e;
`

const Handlinger = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1.25rem;
`

const Slett = styled.button`
  margin-right: auto;
  height: 46px;
  padding: 0 1rem;
  border: none;
  border-radius: 14px;
  background: transparent;
  color: #b23b2e;
  font-size: 0.87rem;
  font-weight: 600;
  cursor: pointer;
  &:hover { background: #fbecea; }
`

const Primar = styled.button`
  height: 46px;
  padding: 0 1.3rem;
  border: none;
  border-radius: 14px;
  background: #bf4b1c;
  color: #fff;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px -8px rgba(191, 75, 28, 0.7);
  &:hover:not(:disabled) { background: #a23f17; }
  &:disabled { opacity: 0.6; cursor: default; }
`
