// @vitest-environment jsdom
import './web-setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AdminWorkspace } from '../../apps/web/src/features/admin/admin-workspace';
import { routing } from './web-setup';

const session = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock('@/lib/api/session', () => session);
beforeEach(() => {
  session.signOut.mockReset().mockResolvedValue(undefined);
});
it('collapses to icons without losing the active section, then signs out', async () => {
  routing.pathname = '/admin';
  render(
    <AdminWorkspace>
      <h1>Workspace</h1>
    </AdminWorkspace>,
  );
  const side = screen.getByRole('complementary');
  expect(within(side).getByRole('link', { name: 'Inicio' }).getAttribute('aria-current')).toBe(
    'page',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }));
  expect(within(side).getByRole('link', { name: 'Categorías' }).textContent).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
  fireEvent.click(within(side).getByRole('link', { name: 'Categorías' }));
  fireEvent.click(within(side).getByRole('link', { name: 'Magenis Store' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
  await waitFor(() => expect(routing.replace).toHaveBeenCalledWith('/admin/sign-in'));
});
it('overlays on mobile, closes on Escape and recovers failed sign-out requests', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as never,
  );
  routing.pathname = '/admin/categories';
  const { container } = render(
    <AdminWorkspace>
      <h1>Mobile</h1>
    </AdminWorkspace>,
  );
  const toggle = screen.getByRole('button', { name: 'Abrir menú' });
  fireEvent.click(toggle);
  expect(container.querySelector('.admin-workarea')?.hasAttribute('inert')).toBe(true);
  fireEvent.keyDown(document, { key: 'Enter' });
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.activeElement).toBe(toggle);
  fireEvent.click(toggle);
  fireEvent.click(container.querySelector('.admin-backdrop')!);
  expect(container.querySelector('.admin-backdrop')).toBeNull();
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('link', { name: 'Categorías' }));
  expect(container.querySelector('.admin-backdrop')).toBeNull();
  session.signOut.mockRejectedValue({ code: 'offline' });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
  });
  await screen.findByRole('alert');
});

it.each([
  ['products/new', 'Productos', 'Crear producto'],
  ['products/123/edit', 'Productos', 'Editar producto'],
  ['lots/123', 'Lotes', 'Detalle del lote'],
])('conserva la búsqueda del listado en la ruta de %s', (path, section, current) => {
  routing.pathname = '/admin/' + path;
  routing.params = new URLSearchParams('q=ropa');
  render(
    <AdminWorkspace>
      <h1>Panel</h1>
    </AdminWorkspace>,
  );
  const nav = within(screen.getByRole('navigation', { name: 'Ruta de navegación' }));
  expect(nav.getByText(current).getAttribute('aria-current')).toBe('page');
  expect(nav.getByRole('link', { name: section }).getAttribute('href')).toBe(
    '/admin/' + path.split('/')[0] + '?q=ropa',
  );
});
