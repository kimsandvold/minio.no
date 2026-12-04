# Google-salgskanaler

Status og gjenstående arbeid på Google Business-profil og Merchant Center.
Skrevet 2026-12-04 som overlevering — arbeidet ble påbegynt på én maskin og
skal fortsette på en annen.

## Merchant Center

**Konto:** Minio, ID `5924096958`, knyttet til kimsandvold@gmail.com.

### Ferdig satt opp

Alle seks oppsettsoppgaver er fullført. Tallene er hentet fra koden, ikke
gjettet — `FRAKT` og salgsbetingelsene er kildene.

| Innstilling | Verdi | Kilde |
| --- | --- | --- |
| Frakt | Norge, fast sats **139,00 NOK** | `FRAKT` i `src/data/gravering.ts` |
| Behandlingstid | 5–7 dager | Sammen med transporttid = de 7–10 virkedagene vi lover |
| Transporttid | 2–3 dager | — |
| Tidssone | Oslo (GMT+01:00) | Sto på Los Angeles |
| Returvilkår | `minio.no/salgsbetingelser` | — |
| Returfrist | 14 dager, kun ubrukte varer | Angrerettlovens utgangspunkt |
| Returfrakt | **Kunden betaler** | Google foreslo «returlapp inkludert, gratis» — avvist |
| Retur godtas | Defekte og ikke-defekte | — |
| Bytte | Nei | — |

### Gjenstår

1. **Slett 500 ml-oppføringen.** Den ble lagret før vi visste at bare 750 ml
   føres. Den har feil størrelse, feil pris (299) og et bilde av den gamle
   flaska i en farge vi ikke lenger har.
2. **Legg inn de tre produktene under.** Hvert produkt trenger et bilde før
   lagringsknappen blir aktiv.
3. **Språket står på engelsk.** Produkttekstene er norske. Bør rettes i
   datakildeinnstillingene, ellers matcher Google dårligere mot norske søk.
   Nedtrekket lot seg ikke åpne programmatisk — må gjøres for hånd.

### Produktfelter, klare til innliming

Felles for alle: `Brand: Minio`, `Condition: New`, `Availability: In stock`,
huk av for at produktet **ikke har GTIN**, valuta **NOK**.

**Skjærefjøl — 448 NOK — SKU `MINIO-FJOL-350`**
Landingsside: `https://minio.no/gravering?produkt=fjol-rekt`
Produkttype: `Kjøkkenutstyr > Skjærefjøler`
Tittel: *Skjærefjøl i massiv bøk med saftrille – gravert med navn*

> Skjærefjøl i massiv bøk med frest saftrille langs kanten som samler kraft og saft. Bøk er lyst og tett, hardt nok til kniv, og graveringen står skarpt og varig.
>
> Du tegner graveringen selv i konfiguratoren på minio.no og ser motivet på fjøla før du bestiller – navn, dato, monogram, logo eller eget motiv, over inntil tre linjer med valgfri skrifttype. Prisen er ferdig gravert, pusset og oljet, og det kommer ingen mva i tillegg.
>
> Leveringstid 7–10 virkedager fra godkjent korrektur. Du får alltid korrektur før noe graveres, og faktura når varen sendes.
>
> Massivt tre tåler ikke oppvaskmaskin: vask for hånd, tørk stående, og olje med matolje et par ganger i året.

**Pregekjevle — 548 NOK — SKU `MINIO-KJEVLE-250`**
Landingsside: `https://minio.no/gravering?produkt=kjevle`
Produkttype: `Kjøkkenutstyr > Bakeutstyr`
Tittel: *Pregekjevle i massiv bøk – mønsteret trykkes i deigen*

> Pregekjevle i massiv bøk med dreibare håndtak, Ø 50 × 250 mm. Mønsteret er gravert speilvendt rundt hele kjevlen, så det trykkes rett vei ned i deigen – til pepperkaker, julekjeks og småkaker.
>
> Du setter sammen motivet selv i konfiguratoren på minio.no: et gjennomgående mønster, eller mønster med din egen tekst over inntil to linjer. Et motiv som går sømløst rundt hele trykkflaten er mer lasertid enn et vanlig navn, og prisen gjenspeiler det. Prisen er endelig – vi beregner ikke merverdiavgift.
>
> Leveringstid 7–10 virkedager fra godkjent korrektur. Korrektur før gravering, faktura når varen sendes.
>
> Vask for hånd og tørk godt. Tåler ikke oppvaskmaskin.

**Drikkeflaske 750 ml — 400 NOK — SKU `MINIO-FLASKE-750`**
Landingsside: `https://minio.no/gravering?produkt=drikkeflaske`
Produkttype: `Sport og friluft > Drikkeflasker`
Tittel: *Drikkeflaske 750 ml i pulverlakkert stål – gravert med navn*

> Drikkeflaske på 750 ml i pulverlakkert stål med sort skrulokk og bærehank – til turen og lange dager. Laseren tar vekk lakken der motivet står, så graveringen kommer fram i metallet under og slites ikke av.
>
> Velg mellom sort, sand, fersken og olivengrønn. Du tegner graveringen selv i konfiguratoren på minio.no: navn, dato eller monogram over inntil to linjer, med valgfri skrifttype. Farge og utførelse følger lagerbeholdningen – er fargen tom, foreslår vi et alternativ før vi graverer. Prisen er endelig – vi beregner ikke merverdiavgift.
>
> Leveringstid 7–10 virkedager fra godkjent korrektur. Korrektur før gravering, faktura når varen sendes.

### To avgjørelser å gå gjennom

- **Retur på graverte varer.** Vi la inn 14 dager, altså lovens utgangspunkt.
  Salgsbetingelsene åpner for å nekte angrerett på varer med «tydelig personlig
  preg» (angrerettloven § 22 a) — alt som er gravert. Vil du bruke det
  unntaket, legges det inn som *return policy exception*.
- **Fri frakt over 700 kr** er ikke lagt inn i Merchant Center, fordi
  kampanjen utløper 15. desember (`graveringKampanje` i `gravering.ts`).
  Forlenges den, bør terskelen inn.

## Bilder

Dette er den reelle flaskehalsen — Merchant Center lagrer ikke et produkt uten
bilde, og vi mangler brukbare foto.

| Trengs | Status |
| --- | --- |
| Skjærefjøl i bøk med saftrille | **Mangler.** Bildene i repoet viser en fjøl i eik og valnøtt med en annen kundes navn gravert inn |
| Pregekjevle | **Mangler helt** |
| Drikkeflaske 750 ml, hvit bakgrunn | **Mangler.** De gamle `drikkeflaske-*.webp` viser forrige flaskemodell og er ikke referert fra kode lenger — kan slettes |
| Nærbilde av faktisk gravering | **Mangler.** Dette er bildet som selger best, fordi det viser hvordan stålet kommer fram |

To KI-genererte julebilder ligger i `public/images/featured/` og vises i
galleriet på `/gravering`. De duger ikke som hovedbilde hos Google: de viser
to produkter i samme ramme med julepynt rundt, og **graveringen er tegnet
gyllen**. På pulverlakkert stål fjerner laseren lakken og blottlegger stålet,
så motivet skal være lyst sølvgrått. Be om en ny versjon med den rettelsen —
ellers lover bildet noe annet enn FAQ-en rett ved siden av.

## Google Business-profil

**Ikke fullført.** Merchant Center minner om det i oversikten
(«Finish creating your Business Profile»).

Verkstedet ligger på en privatadresse, så profilen skal settes opp som
tjenesteområde-bedrift med **skjult adresse**. En privatadresse publisert som
butikk er den vanligste grunnen til suspensjon.

| Felt | Verdi |
| --- | --- |
| Navn | `Minio` — ikke nøkkelord i navnefeltet, det gir suspensjon |
| Primærkategori | `Gravør` / `Engraver` |
| Tilleggskategorier | Snekker, Møbelsnekker, Treverksted, Laserskjæring |
| Nettsted | `https://minio.no/?utm_source=google-business&utm_medium=referral` |
| Telefon | **Mangler** — finnes ikke i prosjektet, og profiler uten nummer får færre henvendelser |

Tjenesteområde (maks 20, dekker 200 km-radiusen i
`src/utils/leveringsavstand.ts`): Lillehammer, Øyer, Gausdal, Ringebu,
Sør-Fron, Nord-Fron, Sel, Ringsaker, Hamar, Stange, Elverum, Gjøvik, Vestre
Toten, Østre Toten, Nordre Land, Søndre Land, Gran, Nord-Aurdal, Jevnaker,
Oslo.

Beskrivelsen (727 av 750 tegn) og Q&A-forslagene ligger i samtalen fra
2026-12-04; skrives inn på nytt ved behov.

Verifisering blir mest sannsynlig video, i én sammenhengende opptaksrunde:
nærområdet, verkstedet med laser og trevirke, firmaattest eller faktura med
org.nr 937 227 493, og deg selv til slutt. Avslag skyldes nesten alltid at
opptaket ikke knytter *deg* til *stedet*.

## Hvorfor dette ble gjort

Utgangspunktet var lite trafikk på nettstedet. Den tekniske SEO-en er allerede
god — 120+ sider i sitemap, prerendret HTML, JSON-LD, `llms.txt`, KI-crawlere
sluppet inn. Det som mangler er lenker og kanaler der folk allerede leter.
Business-profilen og gratis Shopping-oppføringer er de to største gratis-
gevinstene; Finn.no Torget og henvisninger fra varmepumpemontører er de to
største betalte/manuelle.
