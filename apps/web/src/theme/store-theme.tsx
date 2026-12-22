'use client';
import GlobalStyles from '@mui/material/GlobalStyles';
import { enUS, esES } from '@mui/material/locale';
import { createTheme, type ThemeOptions, ThemeProvider } from '@mui/material/styles';
import { useLocale } from 'next-intl';
import {
  brandStyles,
  darkColors,
  lightColors,
  modeStorageKey,
  schemeAttribute,
} from './brand-colors';

function palette(colors: typeof lightColors) {
  return {
    primary: { main: colors.purple, contrastText: colors.canvas },
    secondary: { main: lightColors.pink, contrastText: lightColors.ink },
    background: { default: colors.canvas, paper: colors.paper },
    text: { primary: colors.ink, secondary: colors.muted },
    divider: colors.border,
    error: { main: colors.error },
  };
}

const options: ThemeOptions = {
  cssVariables: { colorSchemeSelector: schemeAttribute },
  colorSchemes: {
    light: { palette: palette(lightColors) },
    dark: { palette: palette(darkColors) },
  },
  typography: {
    fontFamily: '"DM Sans Variable", sans-serif',
    button: { textTransform: 'none' as const, fontWeight: 600 },
  },
  shape: { borderRadius: 4 },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          '&.MuiButton-contained.MuiButton-colorPrimary:not(.Mui-disabled)': {
            backgroundColor: 'var(--brand-accent)',
            color: 'var(--brand-onAccent)',
            '&:hover': { backgroundColor: 'var(--brand-accentHover)' },
          },
          '&.Mui-focusVisible': { outline: '3px solid var(--brand-purple)', outlineOffset: 2 },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: { notchedOutline: { borderColor: 'var(--brand-outline)' } },
    },
  },
};
const themes = { es: createTheme(options, esES), en: createTheme(options, enUS) };
export function StoreTheme({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = useLocale();
  return (
    <ThemeProvider
      theme={themes[locale === 'en' ? 'en' : 'es']}
      modeStorageKey={modeStorageKey}
      defaultMode="system"
      disableTransitionOnChange
    >
      <GlobalStyles styles={brandStyles} />
      {children}
    </ThemeProvider>
  );
}
