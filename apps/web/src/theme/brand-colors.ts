import type { CSSProperties } from 'react';

export const brandColors = {
  purple: '#703075',
  pink: '#EB6993',
  lilac: '#C89AD9',
  cream: '#F7E4D5',
  gold: '#EEAD28',
  white: '#FFFFFF',
  dark: '#55205B',
  ink: '#391E3D',
  muted: '#715C74',
  border: '#DDCAE4',
  outline: '#9B7EA5',
  surface: '#FCF7FD',
  wash: '#FDF6F0',
  error: '#962D36',
} as const;

export const brandCssVariables = Object.fromEntries(
  Object.entries(brandColors).map(([name, value]) => ['--brand-' + name, value]),
) as CSSProperties;
