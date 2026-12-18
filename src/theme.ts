export const colors = {
  blue: '#3760F9',
  blueDark: '#2B4BD8',
  ink: '#17161B',
  lime: '#D2FC59',
  lavender: '#DAD9FB',
  green: '#65D91F',
  greenLight: '#A6F750',
  greenDark: '#10240A',
  bg: '#FAFAF7',
  paleLime: '#EFFBD2',
  paleLavender: '#ECEBFF',
  paleBlue: '#E3EAFF',
  card: '#FFFFFF',
  text: '#17161B',
  muted: '#5F5E68',
  faint: '#8A8994',
  inactive: '#B9B8C0',
  border: 'rgba(23,22,27,0.07)',
  red: '#E03131',
} as const;

export const radius = { card: 26, tile: 22, pill: 999 } as const;

export const formatINR = (n: number, decimals = 0): string =>
  '₹' +
  n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
