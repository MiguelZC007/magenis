export const modeStorageKey = 'magenis.theme.v1';
export const schemeAttribute = 'data-mui-color-scheme';

export const lightColors = {
  purple: '#755284',
  pink: '#FFD0DF',
  rose: '#F7B4CD',
  lilac: '#DBC5F3',
  lavender: '#EFE8FC',
  cream: '#FFE7D5',
  gold: '#FFEDBE',
  canvas: '#FFFFFF',
  paper: '#FFFFFF',
  strong: '#593965',
  ink: '#49394F',
  muted: '#716377',
  border: '#E5DAED',
  outline: '#9C89A9',
  surface: '#F8F4FE',
  wash: '#FFF2F5',
  error: '#A13F56',
  errorBg: '#FFE5EB',
  success: '#30604E',
  successBg: '#DCF5EB',
  warning: '#765213',
  neutral: '#54525B',
  neutralBg: '#EEEDF1',
  shadow: '#593965',
};

export const darkColors: typeof lightColors = {
  purple: '#DBC5F3',
  pink: '#58344A',
  rose: '#CE86A4',
  lilac: '#614C71',
  lavender: '#3A2B45',
  cream: '#503A3C',
  gold: '#50391E',
  canvas: '#1C1521',
  paper: '#2A2031',
  strong: '#F6DDFB',
  ink: '#F7EFFA',
  muted: '#CBBBD4',
  border: '#584860',
  outline: '#B19BBB',
  surface: '#33263C',
  wash: '#382433',
  error: '#FFA8BC',
  errorBg: '#562636',
  success: '#9FE4C4',
  successBg: '#193E34',
  warning: '#FFDA92',
  neutral: '#E1DBEA',
  neutralBg: '#453C4F',
  shadow: '#08050B',
};

function variables(colors: typeof lightColors) {
  return Object.fromEntries(
    Object.entries(colors).map(([key, value]) => [`--brand-${key}`, value]),
  );
}

export const brandStyles = {
  ':root': {
    ...variables(lightColors),
    '--brand-accent': lightColors.pink,
    '--brand-accentHover': lightColors.rose,
    '--brand-onAccent': lightColors.strong,
  },
  '@media screen': { [`html[${schemeAttribute}="dark"]`]: variables(darkColors) },
  '@media print': { 'html:root': { colorScheme: 'light' } },
};
