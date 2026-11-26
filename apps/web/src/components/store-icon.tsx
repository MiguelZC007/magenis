const paths = {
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
