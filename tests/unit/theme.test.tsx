// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { expect, it } from 'vitest';
import { HeaderPreferences } from '../../apps/web/src/components/header-preferences';
import { StoreTheme } from '../../apps/web/src/theme/store-theme';

it('shows the stored choice, dismisses the menu without changes and saves the new preference', async () => {
  const key = 'magenis.theme.v1';
  localStorage.setItem(key, 'dark');
  render(
    <StoreTheme>
      <HeaderPreferences />
    </StoreTheme>,
  );
  const trigger = await screen.findByRole('button', { name: 'Tema actual: Oscuro' });
  fireEvent.click(trigger);
  const current = screen.getByRole('menuitemradio', { name: 'Oscuro', checked: true });
  fireEvent.keyDown(current, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  expect(localStorage.getItem(key)).toBe('dark');
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Sistema' }));
  await screen.findByRole('button', { name: 'Tema actual: Sistema' });
  expect(localStorage.getItem(key)).toBe('system');
});
