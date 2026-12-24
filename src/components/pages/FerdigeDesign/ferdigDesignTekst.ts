/** Navn per modell uten å laste designmotoren (three.js) inn i butikk-bunten. */
export const MODELLNAVN: Record<string, string> = {
  plantekasse: 'Plantekasse',
  varmepumpehus: 'Varmepumpehus',
  fuglekasse: 'Fuglekasse',
  arbeidsbenk: 'Arbeidsbenk',
  badstue: 'Badstue',
  hagebenk: 'Hagebenk',
  hagebord: 'Hagebord',
  hagesofa: 'Hagesofa',
  hjornesofa: 'Hjørnesofa',
  putekasse: 'Putekasse',
  carport: 'Carport',
  terrasse: 'Terrasse',
  pergola: 'Pergola',
  utekjokken: 'Utekjøkken',
  soppelboder: 'Søppelbod',
  vedskjul: 'Vedskjul',
  postkassestativer: 'Postkassestativ',
  utedo: 'Utedo',
  garasje: 'Garasje',
  drivhus: 'Drivhus',
}

export const kr = (n: number) => `${n.toLocaleString('nb-NO')} kr`
