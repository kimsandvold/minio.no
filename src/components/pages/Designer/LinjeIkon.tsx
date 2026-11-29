/**
 * Tynne linjeikoner for designverktøyets krom (24-grid, 1,6 px strek, runde
 * ender). Erstatter de tunge FontAwesome-glyfene i verktøylinjer og panel, så
 * UI-et får et roligere, mer presist uttrykk. Ikonet arver `currentColor` og
 * skaleres med `font-size` (1em).
 *
 * Produktikonene (template.ikon) er fortsatt FontAwesome – de er innhold.
 */

const STI: Record<string, string> = {
  chevronLeft: 'M15 5l-7 7 7 7',
  chevronRight: 'M9 5l7 7-7 7',
  chevronDown: 'M5 9l7 7 7-7',
  chevronUp: 'M5 15l7-7 7 7',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13',
  share: 'M12 3v12M8 7l4-4 4 4M5 12v6.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V12',
  sidebar: 'M4.5 4h15A1.5 1.5 0 0121 5.5v13a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 18.5v-13A1.5 1.5 0 014.5 4zM9.5 4v16',
  cube: 'M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4zM4.3 7.6L12 12l7.7-4.4M12 12v9',
  split: 'M12 3v6M12 15v6M3 12h6M15 12h6M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  plan: 'M4 4h16v16H4zM4 9.5h7V20M11 13h9',
  palette: 'M12 3a9 9 0 100 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 004-4C21 6.6 17 3 12 3zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01',
  layers: 'M12 3l9 4.8-9 4.8-9-4.8zM3 12.2l9 4.8 9-4.8M3 16.6l9 4.8 9-4.8',
  orbit: 'M20 12a8 8 0 11-2.4-5.7M20 4v4.5h-4.5M12 9.8l2.6 1.5v3l-2.6 1.5-2.6-1.5v-3z',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  play: 'M7 4.5v15l12.5-7.5z',
  pause: 'M8 5v14M16 5v14',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5z',
  eyeOff: 'M3 3l18 18M10.6 5.6A9.5 9.5 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-2.8 3.6M6.5 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.6 4.6-1.4M9.9 10a2.5 2.5 0 003.9 3.2',
  folder: 'M3.5 6.5A1.5 1.5 0 015 5h4.2l2 2.2H19a1.5 1.5 0 011.5 1.5v9.8A1.5 1.5 0 0119 20H5a1.5 1.5 0 01-1.5-1.5z',
  pencil: 'M15.5 4.5l4 4L8.5 19.5 4 20l.5-4.5zM13.5 6.5l4 4',
  save: 'M12 4v10M8 10l4 4 4-4M4.5 16v2.5A1.5 1.5 0 006 20h12a1.5 1.5 0 001.5-1.5V16',
  circleCheck: 'M12 3a9 9 0 110 18 9 9 0 010-18zM8 12.3l2.8 2.8L16.2 9.5',
  alert: 'M12 3.5l9.5 16.5h-19zM12 10v4.5M12 17.5h.01',
  lock: 'M6 10.5h12a1 1 0 011 1V20a1 1 0 01-1 1H6a1 1 0 01-1-1v-8.5a1 1 0 011-1zM8 10.5V7.5a4 4 0 018 0v3',
  file: 'M14 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5V8zM14 3v5h5M9 13h6M9 17h4',
  download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14',
  print: 'M7 9V3.5h10V9M7 17H5a1.5 1.5 0 01-1.5-1.5v-5A1.5 1.5 0 015 9h14a1.5 1.5 0 011.5 1.5v5A1.5 1.5 0 0119 17h-2M7 14h10v6.5H7z',
  cart: 'M3 4h2.5l2.2 10.5a1.5 1.5 0 001.5 1.2h8.3a1.5 1.5 0 001.5-1.1L21 8H6.5M9.5 20h.01M17 20h.01',
  ruler: 'M3.5 15.5L15.5 3.5l5 5-12 12zM7.5 11.5l2 2M10.5 8.5l2 2M13.5 5.5l2 2',
  area: 'M4 4h4M12 4h4M20 4v4M20 12v4M20 20h-4M12 20H8M4 20v-4M4 12V8',
  wand: 'M5 19L15.5 8.5M14 4.5V3M19.5 10H21M17.8 6.2l1-1M17.8 13.8l1 1M10.2 6.2l-1-1M14 9.5l1 1',
  shapes: 'M7 3.5l4 7H3zM17 7a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM4 14.5h7v6H4z',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 110 5 2.5 2.5 0 010-5z',
  scale: 'M12 3.5v17M7 20.5h10M5 7h14M5 7l-3 6.5a3 3 0 006 0zM19 7l-3 6.5a3 3 0 006 0zM12 3.5l-1 3.5M12 3.5l1 3.5',
  swatch: 'M5 3.5h5a1 1 0 011 1V18a3 3 0 01-6 0V4.5a1 1 0 011-1zM11 7.6l3.4-3.4a1 1 0 011.4 0l3.5 3.5a1 1 0 010 1.4L11 17.5M8 20.5h11.5a1 1 0 001-1v-5a1 1 0 00-1-1h-3',
  doc: 'M7 3.5h10a1.5 1.5 0 011.5 1.5v14a1.5 1.5 0 01-1.5 1.5H7A1.5 1.5 0 015.5 19V5A1.5 1.5 0 017 3.5zM9 8h6M9 12h6M9 16h3.5',
  tag: 'M3.5 12.6V4.5a1 1 0 011-1h8.1l8 8a1.5 1.5 0 010 2.1l-6.4 6.4a1.5 1.5 0 01-2.1 0zM8 7.5h.01',
  hammer: 'M14 6.5l3.5 3.5M12.5 5l3-1.5 5 5-1.5 3-2-2L6 20.5a1.6 1.6 0 01-2.5-2.5L14.5 7z',
  box: 'M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5L12 12l8.5-4.5M12 12v9',
  clipboard: 'M9 4h6v2.5H9zM9 5H6.5A1.5 1.5 0 005 6.5v13A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5v-13A1.5 1.5 0 0017.5 5H15M9 12h6M9 16h4',
  book: 'M12 6.5C10.3 5 7.8 4.5 4 4.5v14c3.8 0 6.3.5 8 2 1.7-1.5 4.2-2 8-2v-14c-3.8 0-6.3.5-8 2zM12 6.5v14',
}

/** Ikonnavn i linjesettet. */
export type LinjeIkonNavn = keyof typeof STI

export default function LinjeIkon({ navn, className }: { navn: LinjeIkonNavn | string; className?: string }) {
  const d = STI[navn]
  if (!d) return null
  const fylt = navn === 'play'
  return (
    <svg
      className={className}
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill={fylt ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <path d={d} />
    </svg>
  )
}
