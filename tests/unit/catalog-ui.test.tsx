// @vitest-environment jsdom
import './web-setup';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Feedback } from '../../apps/web/src/components/feedback';
import { LanguageSwitch } from '../../apps/web/src/components/language-switch';
import { StoreIcon } from '../../apps/web/src/components/store-icon';
import { NavigationIcon } from '../../apps/web/src/features/admin/navigation-icon';
import { CategoryFilters } from '../../apps/web/src/features/catalog/category-filters';
import { CategoryHero } from '../../apps/web/src/features/catalog/category-hero';
import { ProductCard } from '../../apps/web/src/features/catalog/product-card';
import { ProductGallery } from '../../apps/web/src/features/catalog/product-gallery';
import { ApiError } from '../../apps/web/src/lib/api/request';
import { routing } from './web-setup';

const gallery = { name: 'P', images: ['/cover.jpg', '/second.jpg', '/third.jpg'] };
function renderCard(images = gallery.images) {
  return render(
    <ProductCard {...gallery} images={images} href="/products/p" sizes="200px" eager={false}>
      <h2>P</h2>
    </ProductCard>,
  );
}
describe('product gallery', () => {
  it('identifica las prendas agotadas en la galería sin ocultar las fotos', () => {
    render(<ProductGallery {...gallery} sold />);
    expect(screen.getByText('Vendido')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'P, foto 1 de 3' })).toBeTruthy();
  });
  it('changes the large photo through accessible thumbnails', () => {
    const { container } = render(<ProductGallery {...gallery} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto' }));
    fireEvent.click(screen.getByRole('button', { name: 'P, foto 3 de 3' }));
    expect(container.querySelector('img')?.src).toContain('third.jpg');
    expect(screen.getByRole('button', { name: 'Ampliar foto' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'P, foto 3 de 3' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });
  it('amplía una foto única y permite recorrerla con las flechas y salir con Escape', () => {
    render(<ProductGallery name="P" images={['/cover.jpg']} />);
    const button = screen.getByRole('button', { name: 'Ampliar foto' });
    const photo = screen.getByRole('img', { name: 'P' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.keyDown(button, { key: 'ArrowLeft' });
    fireEvent.click(button);
    expect(photo.style.transformOrigin).toBe('50% 50%');
    fireEvent.keyDown(button, { key: 'ArrowUp' });
    fireEvent.keyDown(button, { key: 'ArrowRight' });
    fireEvent.keyDown(button, { key: 'Tab' });
    expect(photo.style.transformOrigin).toBe('60% 40%');
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(photo.style.transform).toBe('');
  });
  it('acerca la zona elegida y sigue al puntero hasta los bordes', () => {
    render(<ProductGallery {...gallery} />);
    const button = screen.getByRole('button', { name: 'Ampliar foto' });
    const photo = screen.getByRole('img');
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 200, 400));
    fireEvent.pointerMove(button, { clientX: 70, clientY: 340 });
    expect(photo.style.transform).toBe('');
    fireEvent.click(photo, { detail: 1, clientX: 70, clientY: 340 });
    expect(photo.style.transformOrigin).toBe('25% 75%');
    fireEvent.pointerMove(button, { clientX: 250, clientY: 10 });
    expect(photo.style.transformOrigin).toBe('100% 0%');
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto completa' }));
    expect(photo.style.transform).toBe('');
  });
});
describe('catalog card', () => {
  it('keeps single-image products static', () => {
    const { container } = renderCard(['/cover.jpg']);
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.pointerEnter(container.querySelector('article')!);
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });
  it('loads the next image on request, fades, loops and skips failed images', async () => {
    const { container } = renderCard();
    const article = container.querySelector('article')!;
    fireEvent.pointerEnter(article, { pointerType: 'mouse' });
    await waitFor(() => expect(container.querySelector('.photo-progress')).not.toBeNull());
    fireEvent.animationEnd(container.querySelector('.photo-progress > span')!);
    let incoming = container.querySelector('.photo-incoming')!;
    expect(incoming.getAttribute('src')).toBe('/second.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Imagen siguiente de P' }));
    expect(container.querySelectorAll('img')).toHaveLength(2);
    fireEvent.load(incoming);
    expect(incoming.className).toContain('photo-loaded');
    fireEvent.animationEnd(incoming);
    fireEvent.click(screen.getByRole('button', { name: 'Imagen anterior de P' }));
    incoming = container.querySelector('.photo-incoming')!;
    fireEvent.load(incoming);
    fireEvent.animationEnd(incoming);
    fireEvent.click(screen.getByRole('button', { name: 'Imagen anterior de P' }));
    incoming = container.querySelector('.photo-incoming')!;
    expect(incoming.getAttribute('src')).toBe('/third.jpg');
    fireEvent.error(incoming);
    fireEvent.click(screen.getByRole('button', { name: 'Imagen anterior de P' }));
    incoming = container.querySelector('.photo-incoming')!;
    expect(incoming.getAttribute('src')).toBe('/second.jpg');
    fireEvent.load(incoming);
    fireEvent.animationEnd(incoming);
    fireEvent.focus(screen.getByRole('button', { name: 'Imagen siguiente de P' }));
    expect(
      (container.querySelector('.photo-progress > span') as HTMLElement).style.animationPlayState,
    ).toBe('paused');
    fireEvent.blur(screen.getByRole('button', { name: 'Imagen siguiente de P' }), {
      relatedTarget: document.body,
    });
    fireEvent.pointerLeave(article);
    expect(container.querySelector('.photo-progress')).toBeNull();
  });
  it('respects reduced motion and uses manual controls on touch', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as never);
    const { container } = renderCard();
    fireEvent.pointerEnter(container.querySelector('article')!, { pointerType: 'touch' });
    fireEvent.click(screen.getByRole('button', { name: 'Imagen siguiente de P' }));
    fireEvent.load(container.querySelector('.photo-incoming')!);
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(1));
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/second.jpg');
    expect(container.querySelector('.photo-progress')).toBeNull();
  });
});
describe('filters and category previews', () => {
  it('permite quitar la oferta y conserva categoría, búsqueda y orden al volver al listado', () => {
    render(
      <CategoryFilters
        options={[{ name: 'Ropa', slug: 'ropa' }]}
        selected="ropa"
        search="body"
        sort="price-desc"
        offers
      />,
    );
    const toggle = screen.getByRole('button', { name: 'Filtros (3)' });
    Object.defineProperty(toggle, 'offsetWidth', { value: 100 });
    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByLabelText('Categoría'), { key: 'ArrowDown' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByLabelText('En oferta'));
    expect(document.activeElement).toBe(toggle);
    expect(routing.push).toHaveBeenCalledWith(
      '/categories/ropa?q=body&sort=price-desc#catalog-results',
    );
  });
  it('changes category and ordering, collapses on mobile and handles Escape', () => {
    const { container } = render(
      <CategoryFilters
        options={[{ name: 'Ropa', slug: 'ropa' }]}
        selected=""
        search="body"
        sort="name"
      />,
    );
    const toggle = screen.getByRole('button', { name: /Filtros/ });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(screen.getByLabelText('Categoría'), { key: 'Escape' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'ropa' } });
    expect(routing.push).toHaveBeenCalledWith('/categories/ropa?q=body#catalog-results');
    fireEvent.change(screen.getByLabelText('Ordenar por'), { target: { value: 'price-desc' } });
    expect(routing.push).toHaveBeenCalledWith('/products?q=body&sort=price-desc#catalog-results');
    expect(container.querySelector('select')).not.toBeNull();
  });
  it('renders an empty hero safely', () => {
    render(<CategoryHero categories={[]} selected="" title="Catalog" />);
    expect(screen.getByRole('heading').textContent).toBe('Catalog');
  });
  it('rotates previews, fades the fan, pauses and navigates category pages', async () => {
    vi.useFakeTimers();
    const categories = Array.from({ length: 8 }, (_, i) => ({
      id: String(i),
      name: 'C' + i,
      slug: 'c' + i,
      href: '/categories/c' + i,
      products: [{ name: 'Product ' + i, slug: 'p' + i, image: '/cover.jpg', stock: i }],
    }));
    const { container } = render(
      <CategoryHero categories={categories} selected="c0" title="Catalog" />,
    );
    expect(screen.getByText('Vendido')).toBeTruthy();
    fireEvent.animationEnd(container.querySelector('.hero-progress circle')!);
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(container.querySelector('.hero-filter')?.textContent).toContain('C1');
    expect(screen.queryByText('Vendido')).toBeNull();
    const category = container.querySelector('.hero-category')!;
    fireEvent.pointerEnter(category, { pointerType: 'mouse' });
    fireEvent.focus(category);
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    fireEvent.pointerLeave(category);
    fireEvent.blur(category, { relatedTarget: document.body });
    fireEvent.pointerEnter(container.querySelector('.hero-fan')!, { pointerType: 'touch' });
    fireEvent.pointerLeave(container.querySelector('.hero-fan')!);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar rotación' }));
    expect(screen.getByRole('button', { name: 'Reanudar rotación' })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar rotación' }));
    fireEvent.click(screen.getByRole('button', { name: 'Categorías siguientes' }));
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(container.querySelector('.hero-filter')?.textContent).toContain('C6');
    fireEvent.click(screen.getByRole('button', { name: 'Categorías anteriores' }));
    await act(async () => {
      vi.advanceTimersByTime(160);
    });
    expect(container.querySelector('.hero-filter')?.textContent).toContain('C0');
    vi.useRealTimers();
  });
});
describe('shared presentation', () => {
  it('translates known errors and conceals unknown exception details', () => {
    const { rerender } = render(<Feedback error={new ApiError('INVALID_INPUT', 400)} />);
    expect(screen.getByRole('alert').textContent).not.toBe('errors.INVALID_INPUT');
    rerender(<Feedback error={new Error('private database detail')} />);
    expect(screen.getByRole('alert').textContent).not.toContain('private database detail');
    rerender(<Feedback error={new ApiError('UNKNOWN', 500)} />);
    expect(screen.getByRole('alert').textContent).not.toContain('UNKNOWN');
  });
  it('renders navigation icons and switches language with current query', () => {
    routing.params = new URLSearchParams('q=body');
    const { container } = render(
      <>
        <StoreIcon name="cart" />
        <NavigationIcon name="products" />
        <LanguageSwitch />
      </>,
    );
    expect(container.querySelectorAll('svg')).toHaveLength(2);
    const english = screen.getByRole('link', { name: 'English' });
    expect(english.getAttribute('href')).toContain('q=body');
  });
});
