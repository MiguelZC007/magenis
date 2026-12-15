import type { AdminDestination } from './sections';

const paths = {
  home: 'm3 10 9-7 9 7v10h-7v-6h-4v6H3z',
  checkout: 'M3 11h18v9H3z M6 11l2-7h8l2 7 M3 15h18 M10 17.5h4 M10 8h4',
  categories: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  subcategories: 'M3 3h6v6H3z M14 11h7v4h-7z M14 18h7v4h-7z M6 9v11h8 M6 13h8',
  products: 'm12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  discounts: 'M3 3h9l10 10-9 9L3 12z M9 7.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  customers:
    'M15 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z M4 20v-1a7 7 0 0 1 14 0v1 M17 5a3.5 3.5 0 0 1 0 6.5 M19 14a5 5 0 0 1 3 5',
  administrators: 'm12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z m-4 10 3 3 5-6',
  inventory: 'M3 4h18v17H3z M3 12h18 M8 7h3 M8 15h3',
  quotations: 'M5 2h10l4 4v16H5z M14 2v5h5 M8 11h8 M8 15h8 M8 18h4',
  sales:
    'M5 3l2 1.5L9.5 3 12 4.5 14.5 3 17 4.5 19 3v18l-2-1.5-2.5 1.5-2.5-1.5L9.5 21 7 19.5 5 21z m3 9 3 3 5-6',
  lots: 'M3 7h18v14H3z M2 3h20v4H2z M9 11h6',
  reports: 'M4 3h16v18H4z M8 16v-3 M12 16V8 M16 16v-5',
  statistics: 'M3 3v18h18 M7 16v-4 M12 16V8 M17 16V5',
  collapse: 'M3 4h18v16H3z M9 4v16 m7-12-4 4 4 4',
  expand: 'M3 4h18v16H3z M9 4v16 m4-12 4 4-4 4',
  signOut: 'M10 4H4v16h6 M9 12h12 m-5-5 5 5-5 5',
} satisfies Record<AdminDestination | 'collapse' | 'expand' | 'signOut', string>;

export function NavigationIcon({ name }: Readonly<{ name: keyof typeof paths }>) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
