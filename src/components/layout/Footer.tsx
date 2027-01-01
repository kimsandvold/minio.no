import styled from 'styled-components'
import { Link } from 'react-router-dom'
import Icon from '../shared/Icon'
import NewsletterForm from '../shared/NewsletterForm/NewsletterForm'
import { company } from '../../data/company'
import { apneSamtykke } from '../../utils/samtykke'
import { socialLinks } from '../../data/socialLinks'
import type { SocialLink } from '../../types/product'
import { DELER_LANSERT, SLANGEADAPTER_STI } from '../../deler/slangeadapter'

const StyledFooter = styled.footer`
  background-color: ${({ theme }) => theme.colors.deep};
  color: ${({ theme }) => theme.colors.inkInverted};
  padding: 4.5rem 1rem 0;
  text-align: center;
  /* Hårfin varm topplinje skiller footeren fra seksjonen over uten hard kant. */
  border-top: 1px solid rgba(224, 137, 95, 0.18);

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    padding: 3rem 1rem 0;
  }
`

const FooterContainer = styled.div`
  display: grid;
  grid-template-columns: 1.5fr 0.75fr 0.85fr 0.75fr 1.15fr;
  gap: 3rem 2.25rem;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 2rem;
  align-items: start;

  @media (max-width: 1240px) {
    grid-template-columns: 1fr 1fr 1fr;
    gap: 2.5rem 2rem;
  }

  @media (max-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    grid-template-columns: 1fr;
    gap: 2rem;
  }
`

const FooterAbout = styled.div`
  text-align: left;

  h3 {
    font-size: 1.5rem;
    margin-bottom: 1.5rem;
    color: ${({ theme }) => theme.colors.textLight};
    font-weight: 600;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 1.3rem;
      margin-bottom: 1rem;
    }
  }

  p {
    font-size: 0.95rem;
    line-height: 1.7;
    color: rgba(255, 255, 255, 0.85);
    margin-bottom: 1rem;
    text-align: left;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 0.9rem;
    }

    &:last-child { margin-bottom: 0; }
  }
`



const SisteKolonne = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`

const FooterSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  text-align: left;

  h4 {
    font-size: 1rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.textLight};
    margin: 0;
    letter-spacing: -0.005em;

    @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
      font-size: 0.95rem;
    }
  }
`

const ContactInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

  p {
    margin: 0;
    font-size: 0.9rem;
    color: rgba(255, 255, 255, 0.75);
  }

  a {
    color: rgba(255, 255, 255, 0.75);
    text-decoration: none;
    transition: color ${({ theme }) => theme.transitions.default};

    &:hover { color: ${({ theme }) => theme.colors.accentLight}; }
  }
`

/*
 * «Følg Minio»: egen stripe mellom lenkekolonnene og copyright, så kanalene
 * får plass til navn og brukernavn i stedet for tre små ikoner. Nøytrale kort
 * på den mørke flaten; merkefargen kommer først fram i ikonet ved hover.
 */
const Folg = styled.section`
  max-width: 1200px;
  margin: 3.5rem auto 0;
  padding: 2.5rem 2rem 0;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 1.5rem 3rem;
  text-align: left;

  @media (max-width: 1000px) {
    grid-template-columns: 1fr;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    margin-top: 2.5rem;
    padding: 2rem 2rem 0;
    gap: 1.1rem;
  }
`

const FolgTekst = styled.div`
  h2 {
    margin: 0 0 0.35rem;
    font-size: 1rem;
    font-weight: 600;
    letter-spacing: -0.005em;
    color: ${({ theme }) => theme.colors.textLight};
  }

  p {
    margin: 0;
    max-width: 34ch;
    font-size: 0.88rem;
    line-height: 1.55;
    color: rgba(255, 255, 255, 0.6);
  }
`

const Kanaler = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    grid-template-columns: 1fr;
    gap: 0.6rem;
  }
`

const Kanal = styled.a<{ $platform: SocialLink['platform'] }>`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
  min-height: 56px;
  padding: 0.65rem 1rem 0.65rem 0.65rem;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: ${({ theme }) => theme.colors.textLight};
  text-decoration: none;
  transition:
    border-color ${({ theme }) => theme.transitions.default},
    background ${({ theme }) => theme.transitions.default},
    transform ${({ theme }) => theme.transitions.default};

  .ikon {
    flex-shrink: 0;
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.9);
    font-size: 1rem;
    transition:
      background ${({ theme }) => theme.transitions.default},
      color ${({ theme }) => theme.transitions.default};
  }

  .tekst {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  strong {
    font-size: 0.92rem;
    font-weight: 600;
    line-height: 1.3;
  }

  em {
    font-style: normal;
    font-size: 0.78rem;
    line-height: 1.35;
    color: rgba(255, 255, 255, 0.58);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pil {
    margin-left: auto;
    flex-shrink: 0;
    font-size: 0.72rem;
    color: rgba(255, 255, 255, 0.4);
    transform: rotate(-45deg);
    transition: color ${({ theme }) => theme.transitions.default};
  }

  &:hover {
    border-color: rgba(255, 255, 255, 0.26);
    background: rgba(255, 255, 255, 0.07);
    transform: translateY(-1px);

    .ikon {
      color: #fff;
      background: ${({ theme, $platform }) =>
        $platform === 'facebook' ? theme.colors.facebook : $platform === 'youtube' ? theme.colors.youtube : theme.colors.instagramInk};
    }

    .pil { color: ${({ theme }) => theme.colors.accentLight}; }
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentLight};
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &:hover { transform: none; }
  }
`

/* Bevisst <div>, ikke <nav>: hver gruppe er merket av sin <h4>, og flere
   navnløse nav-landemerker gjør landemerkelista ubrukelig. */
const FooterNav = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  align-items: flex-start;

  a {
    color: rgba(255, 255, 255, 0.75);
    text-decoration: none;
    font-size: 0.9rem;
    transition: color ${({ theme }) => theme.transitions.default};

    &:hover {
      color: ${({ theme }) => theme.colors.accentLight};
    }

  }
`

const FooterLink = styled(Link)`
  color: rgba(255, 255, 255, 0.75);
  text-decoration: none;
  font-size: 0.9rem;
  transition: color ${({ theme }) => theme.transitions.default};

  &:hover {
    color: ${({ theme }) => theme.colors.accentLight};
  }

`

const NewsletterSection = styled.div`
  width: 100%;
`

/*
 * Én linje om hva man faktisk melder seg på. Brevo-iframen som stod her hadde
 * ingen – bare et tomt felt og en knapp – og «E-post / Abonner» sier ingenting
 * om hvor ofte det kommer noe eller hva det er.
 */
const NyhetsbrevIngress = styled.p`
  margin: 0 0 0.9rem;
  max-width: 420px;
  font-size: 0.85rem;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.6);
`

const Bunnlenker = styled.nav`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem 1.5rem;

  button {
    padding: 0;
    border: none;
    background: none;
    font-family: inherit;
    cursor: pointer;
  }

  a,
  button {
    color: rgba(255, 255, 255, 0.6);
    text-decoration: none;
    font-size: 0.85rem;
    transition: color ${({ theme }) => theme.transitions.default};

    &:hover {
      color: ${({ theme }) => theme.colors.accentLight};
    }
  }
`

const Copyright = styled.div`
  width: 100%;
  max-width: 1200px;
  margin: 2.5rem auto 0;
  padding: 2rem;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  text-align: center;
  min-height: 80px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
  justify-content: center;

  p {
    margin: 0;
    font-size: 0.85rem;
    color: rgba(255, 255, 255, 0.6);
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    margin: 2rem auto 0;
    padding: 1.5rem 2rem;
  }
`

export default function Footer() {
  return (
    <StyledFooter data-surface="dark">
      <FooterContainer>
        <FooterAbout>
          <h3>Skreddersydde treprodukter – designet i 3D</h3>
          <p>Minio er en norsk plattform for uteprosjekter i tre. Design carport, terrasse, pergola og mer i 3D – eller bestill mindre produkter som plantekasser, varmepumpehus og søppelboder, laget på bestilling.</p>
          <p>Tilpass mål, treslag og farge i det gratis 3D-verktøyet, og få en komplett byggeplan med materialliste og arbeidstegninger. Bygg selv – eller få hjelp til å finne en snekker.</p>
          <p>Kort vei fra idé til ferdig resultat – og tett oppfølging hele veien.</p>
        </FooterAbout>


        <FooterSection>
          <h4>Bygg selv</h4>
          <FooterNav>
            <FooterLink to="/designverktoy">Designverktøy i 3D</FooterLink>
            <FooterLink to="/produkter#ferdige-design">Ferdige byggeplaner</FooterLink>
            <FooterLink to="/hagepakke">Hagepakken</FooterLink>
            <FooterLink to="/gavekort">Gavekort på byggeplaner</FooterLink>
            {DELER_LANSERT && <FooterLink to={SLANGEADAPTER_STI}>Slangeadapter etter mål</FooterLink>}
            <FooterLink to="/planleggere">Planleggere</FooterLink>
            <FooterLink to="/byggeguider">Byggeguider</FooterLink>
            <FooterLink to="/produkter">Produkter</FooterLink>
          </FooterNav>
        </FooterSection>

        <FooterSection>
          <h4>Vi hjelper deg</h4>
          <FooterNav>
            <FooterLink to="/tjenester">Alle tjenester</FooterLink>
            <FooterLink to="/prosjekthjelp">Prosjekthjelp – fortell om idéen din</FooterLink>
            <FooterLink to="/3d-design">3D-design</FooterLink>
            <FooterLink to="/byggehjelp">Byggehjelp</FooterLink>
            <FooterLink to="/gravering">Gravering</FooterLink>
            <FooterLink to="/gravering/bedriftsgaver">Bedriftsgaver med logo</FooterLink>
            <FooterLink to="/minneskilt-kjaeledyr">Minneskilt til kjæledyr</FooterLink>
          </FooterNav>
        </FooterSection>

        <FooterSection>
          <h4>Om Minio</h4>
          <FooterNav>
            <FooterLink to="/handlaget-i-tre">Håndlaget i tre</FooterLink>
            <FooterLink to="/slik-jobber-vi">Slik jobber vi</FooterLink>
            <FooterLink to="/kontakt">Kontakt</FooterLink>
            <FooterLink to="/spill-av-leah-noelle">Spill av Leah Noelle</FooterLink>
          </FooterNav>
        </FooterSection>

        <SisteKolonne>
          <FooterSection>
          <h4>Kontakt</h4>
          <ContactInfo>
            <p>Minio</p>
            <p>Org.nr {company.orgNr}</p>
          </ContactInfo>
        </FooterSection>

          <NewsletterSection>
            <FooterSection>
              <h4>Nyhetsbrev</h4>
              <NyhetsbrevIngress>
                Noen få e-poster i året: nye produkter, guider og tilbud.
              </NyhetsbrevIngress>
              <NewsletterForm mork />
            </FooterSection>
          </NewsletterSection>
        </SisteKolonne>

      </FooterContainer>

      <Folg aria-labelledby="footer-folg">
        <FolgTekst>
          <h2 id="footer-folg">Følg Minio</h2>
          <p>Nye prosjekter, byggetips og korte videoer – der du allerede er.</p>
        </FolgTekst>
        <Kanaler>
          {socialLinks.map((s) => (
            <li key={s.platform}>
              <Kanal href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.ariaLabel} $platform={s.platform}>
                <span className="ikon" aria-hidden="true"><Icon name={s.icon} /></span>
                <span className="tekst">
                  <strong>{s.label}</strong>
                  <em>{s.handle}</em>
                </span>
                <span className="pil" aria-hidden="true"><Icon name="faArrowRight" /></span>
              </Kanal>
            </li>
          ))}
        </Kanaler>
      </Folg>

      <Copyright>
        <Bunnlenker aria-label="Juridisk og øvrig">
          <Link to="/salgsbetingelser">Salgsbetingelser</Link>
          <Link to="/personvern">Personvern</Link>
          <button type="button" onClick={apneSamtykke}>Informasjonskapsler</button>
          <Link to="/underholdning">Underholdning</Link>
        </Bunnlenker>
        <p>&copy; {new Date().getFullYear()} Minio. Alle rettigheter reservert.</p>
      </Copyright>
    </StyledFooter>
  )
}
