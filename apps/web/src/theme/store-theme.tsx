'use client';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { esES, enUS } from '@mui/material/locale';
import { useLocale } from 'next-intl';
const options = {
  palette: { primary: { main: '#28262a' } },
  typography: {
    fontFamily: '"DM Sans Variable", sans-serif',
    button: { textTransform: 'none' as const, fontWeight: 600 },
  },
  shape: { borderRadius: 4 },
};
const themes = { es: createTheme(options, esES), en: createTheme(options, enUS) };
export function StoreTheme({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = useLocale();
  return <ThemeProvider theme={themes[locale === 'en' ? 'en' : 'es']}>{children}</ThemeProvider>;
}
