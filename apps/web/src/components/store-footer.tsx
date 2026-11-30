import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export async function StoreFooter() {
  const t = await getTranslations('nav');
  const links = [
    {
      name: 'Facebook',
      href: process.env.FACEBOOK_URL || 'https://www.facebook.com/share/16UME9Z9DTF/',
      icon: (
        <path d="M14 22v-9h3l.5-3.5H14V7.3c0-1.1.4-1.8 1.9-1.8H18V2.3c-.6-.1-1.6-.3-2.9-.3-3 0-5 1.9-5 5.2v2.3H7V13h3.1v9H14Z" />
      ),
    },
    {
      name: 'WhatsApp',
      href: process.env.WHATSAPP_URL || 'https://wa.me/59169680252',
      icon: (
        <>
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            d="M21 11.8a9 9 0 0 1-13.2 8L3 21l1.3-4.6A9 9 0 1 1 21 11.8Z"
          />
          <path d="M8.4 6.9c-.5 0-1.4.8-1.4 2.2 0 2.2 3.2 6.5 7.3 7.5 1.4.3 2.8-.5 3-1.7l.1-.8-2.6-1.3-.9 1.1c-.2.3-.5.3-.9.1a9 9 0 0 1-3.4-3c-.2-.3-.2-.5 0-.7l.8-1-1.1-2.4Z" />
        </>
      ),
    },
    {
      name: 'TikTok',
      href: process.env.TIKTOK_URL || 'https://vt.tiktok.com/ZSsMcHxHs/',
      icon: (
        <path d="M13.2 2h3.4a5.3 5.3 0 0 0 4.5 4.6V10a8.5 8.5 0 0 1-4.5-1.6v7.2a6.4 6.4 0 1 1-6.4-6.4l1 .1v3.5a3 3 0 1 0 2 2.8V2Z" />
      ),
    },
  ];
  return (
    <footer className="store-footer">
      <div className="footer-inner">
        <Link className="wordmark" href="/">
          Magenis Store
        </Link>
        <nav className="social-links" aria-label={t('socialMedia')}>
          {/* biome-ignore-start lint/a11y/useAnchorContent: The aria-label names the icon-only links. */}
          {links.map(({ name, href, icon }) => (
            <a key={name} href={href} aria-label={name} title={name}>
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="currentColor"
                aria-hidden="true"
                focusable="false"
              >
                {icon}
              </svg>
            </a>
          ))}
          {/* biome-ignore-end lint/a11y/useAnchorContent: End of the labelled social links. */}
        </nav>
        <Link className="footer-admin" href="/admin">
          {t('admin')}
        </Link>
      </div>
    </footer>
  );
}
