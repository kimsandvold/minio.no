/**
 * Viser en tekst der `<strong>…</strong>` blir ekte fet skrift – uten innerHTML.
 * Brukes til linjene i gavekalenderen (src/data/graveringKalender.ts).
 */
export default function MedFet({ tekst }: { tekst: string }) {
  return <>{tekst.split(/<strong>(.*?)<\/strong>/g).map((del, i) => (i % 2 ? <strong key={i}>{del}</strong> : del))}</>
}
