'use client';
import { createTheme, ThemeProvider, type ThemeOptions } from '@mui/material/styles';
import { esES, enUS } from '@mui/material/locale';
import { useLocale } from 'next-intl';
import { brandColors } from './brand-colors';
const options: ThemeOptions = {
  palette: {
    primary: { main: brandColors.purple, dark: brandColors.dark, contrastText: brandColors.white },
    secondary: { main: brandColors.pink, contrastText: brandColors.ink },
    background: { default: brandColors.white, paper: brandColors.white },
    text: { primary: brandColors.ink, secondary: brandColors.muted },
    divider: brandColors.border,
    error: { main: brandColors.error },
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
            backgroundColor: brandColors.pink,
            color: brandColors.dark,
            '&:hover': { backgroundColor: brandColors.rose },
          },
          '&.Mui-focusVisible': { outline: `3px solid ${brandColors.purple}`, outlineOffset: 2 },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: { notchedOutline: { borderColor: brandColors.outline } },
    },
  },
};
const themes = { es: createTheme(options, esES), en: createTheme(options, enUS) };
export function StoreTheme({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = useLocale();
  return <ThemeProvider theme={themes[locale === 'en' ? 'en' : 'es']}>{children}</ThemeProvider>;
}
