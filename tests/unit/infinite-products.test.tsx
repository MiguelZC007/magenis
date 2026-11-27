// @vitest-environment jsdom
import './web-setup';
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductPage } from '../../packages/api-contract/src';
import { InfiniteProducts } from '../../apps/web/src/features/catalog/infinite-products';

const network = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api/request', () => ({ request: network.request }));
let intersect: () => void;
function batch(page: number, total = 45): ProductPage {
  return {
    page,
    pageSize: 20,
    total,
    hasMore: page * 20 < total,
    items: Array.from({ length: Math.min(20, Math.max(0, total - (page - 1) * 20)) }, (_, i) => {
      const id = String((page - 1) * 20 + i + 1);
      return {
        id,
        slug: id,
        name: 'Product ' + id,
        description: '',
        price: 100,
        stock: 1,
        canAdd: true,
        state: 'AVAILABLE',
        category: { id: 'c', slug: 'ropa', name: 'Ropa' },
        image: '/cover.jpg',
        images: ['/cover.jpg'],
      };
    }),
  };
}
const props = {
  initial: batch(1),
  search: 'Product',
  category: 'ropa',
  sort: 'price-asc' as const,
};
beforeEach(() => {
  network.request.mockReset();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = () =>
          callback(
            [{ isIntersecting: true } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());
describe('infinite product loading', () => {
  it('starts with 20, appends only the next pages, preserves filters and stops at the last result', async () => {
    network.request.mockResolvedValueOnce(batch(2)).mockResolvedValueOnce(batch(3));
    const { container } = render(<InfiniteProducts {...props} />);
    expect(container.querySelectorAll('.product')).toHaveLength(20);
    expect(
      screen.getByRole('link', { name: 'Cargar más productos' }).getAttribute('href'),
    ).toContain('page=2');
    act(() => {
      intersect();
      intersect();
    });
    expect(network.request).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(container.querySelectorAll('.product')).toHaveLength(40));
    expect(network.request.mock.calls[0]?.[1].query).toEqual({
      q: 'Product',
      category: 'ropa',
      sort: 'price-asc',
      page: '2',
      pageSize: '20',
    });
    act(() => intersect());
    await waitFor(() => expect(container.querySelectorAll('.product')).toHaveLength(45));
    expect(screen.queryByRole('link', { name: 'Cargar más productos' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('45 de 45');
    expect(network.request).toHaveBeenCalledTimes(2);
  });
  it('keeps loaded products after an error and retries the same page manually', async () => {
    network.request.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(batch(2));
    const { container } = render(<InfiniteProducts {...props} />);
    act(() => intersect());
    await screen.findByRole('alert');
    expect(container.querySelectorAll('.product')).toHaveLength(20);
    fireEvent.click(screen.getByRole('link', { name: 'Volver a intentar' }));
    await waitFor(() => expect(container.querySelectorAll('.product')).toHaveLength(40));
    expect(network.request.mock.calls.map(([, options]) => options.query.page)).toEqual(['2', '2']);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('aborts a previous filter request and ignores its late response', async () => {
    let resolve!: (page: ProductPage) => void;
    network.request.mockImplementation(
      () =>
        new Promise<ProductPage>((done) => {
          resolve = done;
        }),
    );
    const { container, rerender } = render(<InfiniteProducts key="old" {...props} />);
    act(() => intersect());
    const signal = network.request.mock.calls[0]?.[1].signal as AbortSignal;
    rerender(<InfiniteProducts key="new" {...props} search="new" initial={batch(1, 3)} />);
    expect(signal.aborted).toBe(true);
    await act(async () => {
      resolve(batch(2));
    });
    expect(container.querySelectorAll('.product')).toHaveLength(3);
  });
  it('supports loading manually when IntersectionObserver is unavailable', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    network.request.mockResolvedValue(batch(2));
    const { container } = render(<InfiniteProducts {...props} />);
    fireEvent.click(screen.getByRole('link', { name: 'Cargar más productos' }));
    await waitFor(() => expect(container.querySelectorAll('.product')).toHaveLength(40));
  });
});
