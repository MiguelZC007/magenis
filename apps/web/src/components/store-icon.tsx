const magnifier = 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5';
const paths = {
  photo: 'M3 5h18v14H3z M3 16l5-5 5 5 3-3 5 5 M16 8a1 1 0 1 1 0 2 1 1 0 1 1 0-2',
  system: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM12 17v4m-4 0h8',
  light:
    'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dark: 'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
  search: magnifier,
  zoomIn: `${magnifier}M7 10.5h7M10.5 7v7`,
  zoomOut: `${magnifier}M7 10.5h7`,
  show: 'M2 12Q12-4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hide: 'm3 3 18 18M6 7q-2 2-4 5 6 10 14 7M9 5q7-2 13 7l-3 4M9 9a4 4 0 0 0 6 6',
  next: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  remove: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  increase: 'M5 12h14M12 5v14',
  decrease: 'M5 12h14',
  bag: 'M5 7h14l2 14H3L5 7Zm4 2V6a3 3 0 0 1 6 0v3',
  check: 'm4 12 5 5L20 6',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v6m0 3v.25',
  products: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  orders: 'M5 3h14v18l-2-1.5-2.5 1.5-2.5-1.5L9.5 21 7 19.5 5 21z M8 8h8 M8 12h6',
  cart: 'M2 3h3l3 12h11l2.2-9H6 M9 18.5a1.3 1.3 0 1 0 .1 0z M18 18.5a1.3 1.3 0 1 0 .1 0z',
  add: 'M2 3h3l3 12h11l1.2-5 M9 18.5a1.3 1.3 0 1 0 .1 0z M18 18.5a1.3 1.3 0 1 0 .1 0z M14 2v8 M10 6h8',
} as const;

export function StoreIcon({ name }: Readonly<{ name: keyof typeof paths }>) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
