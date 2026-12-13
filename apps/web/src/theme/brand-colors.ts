import type { CSSProperties } from 'react';

export const brandColors = {
  purple: '#755284',
  pink: '#FFD0DF',
  rose: '#F7B4CD',
  lilac: '#DBC5F3',
  lavender: '#EFE8FC',
  cream: '#FFE7D5',
  gold: '#FFEDBE',
  white: '#FFFFFF',
  dark: '#593965',
  ink: '#49394F',
  muted: '#716377',
  border: '#E5DAED',
  outline: '#9C89A9',
  surface: '#F8F4FE',
  wash: '#FFF2F5',
  error: '#A13F56',
} as const;

export const brandCssVariables = Object.fromEntries(
  Object.entries(brandColors).map(([name, value]) => ['--brand-' + name, value]),
) as CSSProperties;
