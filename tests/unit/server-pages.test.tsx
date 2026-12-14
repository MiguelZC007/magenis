// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SignIn from '../../apps/web/src/app/[locale]/(storefront)/(account)/sign-in/page';
import SignUp from '../../apps/web/src/app/[locale]/(storefront)/(account)/sign-up/page';
import CategoryPage, {
  generateMetadata as categoryMetadata,
} from '../../apps/web/src/app/[locale]/(storefront)/categories/[slug]/page';
import StorefrontLayout from '../../apps/web/src/app/[locale]/(storefront)/layout';
import Home from '../../apps/web/src/app/[locale]/(storefront)/page';
import ProductPage, {
  generateMetadata as productMetadata,
} from '../../apps/web/src/app/[locale]/(storefront)/products/[slug]/page';
import Products, {
  generateMetadata as catalogMetadata,
} from '../../apps/web/src/app/[locale]/(storefront)/products/page';
import AdminPage from '../../apps/web/src/app/[locale]/admin/(protected)/[section]/page';
import ProtectedLayout from '../../apps/web/src/app/[locale]/admin/(protected)/layout';
import AdminNotFound from '../../apps/web/src/app/[locale]/admin/(protected)/not-found';
import AdminHome from '../../apps/web/src/app/[locale]/admin/(protected)/page';
import AdminLayout from '../../apps/web/src/app/[locale]/admin/layout';
import AdminSignInLayout from '../../apps/web/src/app/[locale]/admin/sign-in/layout';
import AdminSignIn from '../../apps/web/src/app/[locale]/admin/sign-in/page';
import ErrorPage from '../../apps/web/src/app/[locale]/error';
import RootLayout from '../../apps/web/src/app/[locale]/layout';
import NotFound from '../../apps/web/src/app/[locale]/not-found';
import robots from '../../apps/web/src/app/robots';
import sitemap from '../../apps/web/src/app/sitemap';
import { StoreFooter } from '../../apps/web/src/components/store-footer';
import { Catalog } from '../../apps/web/src/features/catalog/catalog';
import { ProductGrid } from '../../apps/web/src/features/catalog/product-grid';
import requestConfig from '../../apps/web/src/i18n/request';
import { ApiError } from '../../apps/web/src/lib/api/request';
import { StoreTheme } from '../../apps/web/src/theme/store-theme';
import { API_ENDPOINTS } from '../../packages/api-contract/src';
import { routing, serverLocale } from './web-setup';

const network = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api/request', async (original) => ({
  ...(await original()),
  request: network.request,
}));
const category = {
  id: 'c',
  name: 'Ropa',
  slug: 'ropa',
  products: [{ slug: 'p', name: 'P', image: '/cover.jpg', stock: 1 }],
};
const product = {
  id: 'p',
  name: '<Product>',
  slug: 'p',
  price: 100,
  stock: 1,
  canAdd: true,
  state: 'AVAILABLE' as const,
  category,
  image: '/cover.jpg',
  images: ['/cover.jpg', '/photo.jpg'],
  description: 'Description',
  related: [],
};
beforeEach(() => {
  network.request.mockReset().mockImplementation(async (endpoint) => {
    if (endpoint === API_ENDPOINTS.catalog.products.bySlug) return product;
    if (endpoint === API_ENDPOINTS.catalog.products.list)
      return { items: [product], total: 1, page: 1, pageSize: 20, hasMore: false };
    if (endpoint === API_ENDPOINTS.catalog.products.index) return [{ slug: product.slug }];
    return [category];
  });
});
describe('server catalog and metadata', () => {
  it('redirige al catálogo localizado y conserva solo el primer origen normalizado', async () => {
    const params = Promise.resolve({ locale: 'en' });
    await Home({ params, searchParams: Promise.resolve({ utm_source: ['Google', 'ig'] }) });
    expect(routing.redirect).toHaveBeenLastCalledWith('/en/products?utm_source=google');
    await Home({ params, searchParams: Promise.resolve({ utm_source: 'unknown-campaign' }) });
    expect(routing.redirect).toHaveBeenLastCalledWith('/en/products?utm_source=other');
    await Home({ params, searchParams: Promise.resolve({}) });
    expect(routing.redirect).toHaveBeenLastCalledWith('/en/products');
  });
  it('conserva el filtro de ofertas y muestra el precio anterior en prendas vendidas', async () => {
    await Catalog({ search: 'P', category: 'ropa', offers: true });
    expect(network.request).toHaveBeenCalledWith(API_ENDPOINTS.catalog.products.list, {
      query: expect.objectContaining({ offers: '1', category: 'ropa' }),
    });
    const sale = {
      ...product,
      originalPrice: 200,
      discount: { kind: 'PERCENT' as const, value: 5000 },
      state: 'SOLD' as const,
      stock: 0,
      canAdd: false,
    };
    network.request.mockResolvedValueOnce(sale);
    const detail = await ProductPage({ params: Promise.resolve({ locale: 'es', slug: 'p' }) });
    expect(
      JSON.parse(detail.props.children[0].props.dangerouslySetInnerHTML.__html).offers.price,
    ).toBe('1.00');
    render(await ProductGrid({ products: [sale] }));
    expect(screen.getByText('−50%')).toBeTruthy();
    expect(screen.getByText('Bs 2,00').tagName).toBe('DEL');
    expect(screen.getByRole('button', { name: /Agregar/ }).hasAttribute('disabled')).toBe(true);
  });
  it('renders the catalog with or without results and optional parameters', async () => {
    for (const input of [
      { search: '', category: '' },
      { search: 'P', category: 'ropa', sort: 'price-asc', title: 'Ropa' },
    ]) {
      expect(React.isValidElement(await Catalog(input))).toBe(true);
    }
    network.request
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20, hasMore: false })
      .mockResolvedValueOnce([{ ...category, products: [] }]);
    expect(React.isValidElement(await Catalog({ search: '', category: '' }))).toBe(true);
    expect((await catalogMetadata({ params: Promise.resolve({ locale: 'es' }) })).title).toContain(
      'Catálogo',
    );
    expect(
      (
        await catalogMetadata({
          params: Promise.resolve({ locale: 'es' }),
          searchParams: Promise.resolve({ page: '2' }),
        })
      ).alternates.canonical,
    ).toBe('/products?page=2');
    expect(React.isValidElement(await Products({ searchParams: Promise.resolve({}) }))).toBe(true);
    expect(
      React.isValidElement(
        await Products({
          searchParams: Promise.resolve({ q: 'P', category: 'ropa', sort: 'price-desc' }),
        }),
      ),
    ).toBe(true);
  });
  it('provides product metadata, related items and escaped structured data', async () => {
    const props = { params: Promise.resolve({ locale: 'es', slug: 'p' }) };
    expect((await productMetadata(props)).title).toContain('<Product>');
    const node = await ProductPage(props);
    const schema = node.props.children[0].props.dangerouslySetInnerHTML.__html;
    expect(schema).toContain('\\u003cProduct>');
    expect(JSON.parse(schema).image).toHaveLength(2);
    network.request.mockResolvedValue({ ...product, stock: 0, canAdd: false, related: [product] });
    expect(React.isValidElement(await ProductPage(props))).toBe(true);
    network.request.mockRejectedValueOnce(new ApiError('NOT_FOUND', 404));
    await expect(ProductPage(props)).rejects.toThrow('NOT_FOUND');
    network.request.mockRejectedValueOnce(new Error('offline'));
    await expect(ProductPage(props)).rejects.toThrow('offline');
  });
  it('resolves category pages and rejects unknown slugs', async () => {
    const props = {
      params: Promise.resolve({ locale: 'es', slug: 'ropa' }),
      searchParams: Promise.resolve({ q: 'P', sort: 'price-asc' }),
    };
    expect((await categoryMetadata(props)).title).toContain('Ropa');
    expect(React.isValidElement(await CategoryPage(props))).toBe(true);
    expect(
      React.isValidElement(await CategoryPage({ ...props, searchParams: Promise.resolve({}) })),
    ).toBe(true);
    network.request.mockResolvedValue([]);
    await expect(CategoryPage(props)).rejects.toThrow('NOT_FOUND');
  });
  it('uses small cards for both catalog and related items', async () => {
    const { unmount } = render(await ProductGrid({ products: [product] }));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('<Product>');
    unmount();
    render(await ProductGrid({ products: [product], related: true }));
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('<Product>');
  });
  it('publishes Spanish and English sitemaps and blocks private URLs', async () => {
    const entries = await sitemap();
    expect(entries).toHaveLength(6);
    expect(entries.map((e) => e.url).some((url) => url.includes('/en/products/p'))).toBe(true);
    expect(robots().rules).toHaveProperty('disallow', expect.arrayContaining(['/en/admin']));
    vi.stubEnv('SITE_ORIGIN', 'https://store.example');
    expect((await sitemap())[0]?.url).toBe('https://store.example/products');
    expect(robots().sitemap).toBe('https://store.example/sitemap.xml');
    vi.unstubAllEnvs();
  });
});
describe('layouts and locale configuration', () => {
  it('keeps the storefront and administrative layouts distinct', async () => {
    const children = <p>Content</p>;
    expect(
      React.isValidElement(
        await RootLayout({ children, params: Promise.resolve({ locale: 'es' }) }),
      ),
    ).toBe(true);
    await expect(
      RootLayout({ children, params: Promise.resolve({ locale: 'xx' }) }),
    ).rejects.toThrow('NOT_FOUND');
    expect(React.isValidElement(await StorefrontLayout({ children }))).toBe(true);
    expect(React.isValidElement(ProtectedLayout({ children }))).toBe(true);
    expect(AdminLayout({ children })).toBe(children);
    expect(React.isValidElement(await AdminSignInLayout({ children }))).toBe(true);
    expect(React.isValidElement(AdminHome())).toBe(true);
    render(await AdminNotFound());
    expect(
      screen.getByRole('link', { name: 'Volver al inicio del panel' }).getAttribute('href'),
    ).toBe('/admin');
    expect(
      React.isValidElement(await AdminPage({ params: Promise.resolve({ section: 'products' }) })),
    ).toBe(true);
    await expect(AdminPage({ params: Promise.resolve({ section: 'bad' }) })).rejects.toThrow(
      'NOT_FOUND',
    );
  });
  it('preserves return targets across all sign-in wrappers', async () => {
    for (const page of [SignIn, SignUp, AdminSignIn]) {
      expect(
        React.isValidElement(await page({ searchParams: Promise.resolve({ from: 'cart' }) })),
      ).toBe(true);
      expect(React.isValidElement(await page({ searchParams: Promise.resolve({}) }))).toBe(true);
    }
  });
  it('supports explicit English, root Spanish and fallback locales', async () => {
    expect((await requestConfig({ locale: 'en' } as never)).locale).toBe('en');
    expect((await requestConfig({} as never)).locale).toBe('es');
    serverLocale.value = 'unknown';
    expect((await requestConfig({} as never)).locale).toBe('es');
  });
  it('renders both themes, retry and not-found actions', async () => {
    const { unmount } = render(
      <StoreTheme>
        <p>Themed</p>
      </StoreTheme>,
    );
    expect(screen.getByText('Themed')).not.toBeNull();
    unmount();
    serverLocale.value = 'en';
    const english = render(
      <StoreTheme>
        <p>English</p>
      </StoreTheme>,
    );
    expect(screen.getByText('English')).not.toBeNull();
    english.unmount();
    const reset = vi.fn();
    const error = render(<ErrorPage reset={reset} />);
    fireEvent.click(screen.getByRole('button'));
    expect(reset).toHaveBeenCalled();
    error.unmount();
    render(await NotFound());
    expect(screen.getByRole('link').getAttribute('href')).toBe('/products');
  });
  it('uses configured social URLs and falls back to store profiles', async () => {
    for (const configured of [false, true]) {
      const value = configured ? 'https://social.example/profile' : '';
      for (const key of ['FACEBOOK_URL', 'WHATSAPP_URL', 'TIKTOK_URL']) vi.stubEnv(key, value);
      const { unmount } = render(await StoreFooter());
      expect(screen.getByRole('link', { name: 'Facebook' }).getAttribute('href')).toBe(
        value || 'https://www.facebook.com/share/16UME9Z9DTF/',
      );
      unmount();
    }
    vi.unstubAllEnvs();
  });
});
