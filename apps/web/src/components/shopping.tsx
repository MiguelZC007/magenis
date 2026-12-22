import type { ProductPreview } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { StoreIcon } from './store-icon';

export function unitCount(lines: { quantity: number }[]) {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

export function ShoppingHeader({ title, browse }: Readonly<{ title: string; browse: boolean }>) {
  const t = useTranslations('shopping');
  return (
    <header className="shopping-header">
      <h1>{title}</h1>
      {browse && (
        <Link href="/products">
          <StoreIcon name="back" />
          {t('continue')}
        </Link>
      )}
    </header>
  );
}

export function ShoppingPhoto({
  line,
  small = false,
}: Readonly<{
  line: ProductPreview & { name: string };
  small?: boolean;
}>) {
  const photo = line.image ? (
    <Image
      src={line.image}
      width={256}
      height={320}
      alt={line.name}
      sizes={small ? '72px' : '(max-width:600px) 92px, 128px'}
    />
  ) : (
    <StoreIcon name="bag" />
  );
  return line.slug ? (
    <Link className="shopping-photo" href={'/products/' + line.slug}>
      {photo}
    </Link>
  ) : (
    <span className="shopping-photo">{photo}</span>
  );
}

function ShoppingBag({ kind }: Readonly<{ kind: 'cart' | 'orders' | 'locked' }>) {
  return (
    <svg
      width="210"
      viewBox="0 0 210 155"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <ellipse cx="106" cy="137" rx="76" ry="7" fill="var(--brand-lavender)" stroke="none" />
      <path
        d="M33 50q0 11-10 12 10 1 10 12 1-11 10-12-9-1-10-12Zm138-27q0 11-10 12 10 1 10 12 1-11 10-12-9-1-10-12Z"
        fill="var(--brand-gold)"
      />
      <path d="m53 131 12-82h81l12 82-12 6H67z" fill="var(--brand-pink)" />
      <path d="M65 49l2 88m79-88v88M84 58V36a21 21 0 0 1 42 0v22" />
      {kind === 'cart' ? (
        <path
          d="M105 113c-7-7-23-15-23-27a12 12 0 0 1 23-5 12 12 0 0 1 23 5c0 12-16 20-23 27Z"
          fill="var(--brand-paper)"
        />
      ) : (
        <g transform="rotate(10 121 80)">
          <path d="M99 53h55v70l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-6 5Z" fill="var(--brand-paper)" />
          <path d="M110 69h32m-32 11h26m-26 11h32m-13 13h13" />
        </g>
      )}
      {kind === 'locked' ? (
        <g>
          <path d="M136 110V99a14 14 0 0 1 28 0v11" strokeWidth="6" />
          <path d="M136 110V99a14 14 0 0 1 28 0v11" stroke="var(--brand-paper)" />
          <rect x="128" y="105" width="44" height="34" rx="7" fill="var(--brand-gold)" />
          <circle cx="150" cy="119" r="3" fill="currentColor" />
          <path d="M150 122v5" strokeWidth="3" />
        </g>
      ) : (
        <path d="M177 97v12m-6-6h12" />
      )}
      <path d="M50 26v8m-4-4h8" />
    </svg>
  );
}

export function AdminOrderAccess() {
  const t = useTranslations('orders');
  return (
    <div className="order-access">
      <ShoppingBag kind="locked" />
      <div>
        <h2>{t('adminSession')}</h2>
        <p>{t('customerHint')}</p>
        <div className="actions">
          <Button component={Link} variant="contained" href="/sign-in">
            {t('customerSignIn')}
          </Button>
          <Button component={Link} href="/admin" startIcon={<StoreIcon name="back" />}>
            {t('backToPanel')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function EmptyShopping({ kind }: Readonly<{ kind: 'cart' | 'orders' | 'signIn' }>) {
  const t = useTranslations();
  const login = kind === 'signIn';
  return (
    <div className="shopping-empty">
      <ShoppingBag kind={kind === 'cart' ? 'cart' : 'orders'} />
      <h2>{login ? t('shopping.signIn') : t(kind + '.empty')}</h2>
      <p>{t('shopping.' + kind + 'Hint')}</p>
      <Button
        component={Link}
        variant="contained"
        href={login ? '/sign-in' : '/products'}
        endIcon={<StoreIcon name="next" />}
      >
        {login ? t('auth.signIn') : t('shopping.explore')}
      </Button>
    </div>
  );
}
