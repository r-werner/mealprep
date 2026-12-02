import { Platform } from 'react-native';

export const COLORS = {
  bg: '#F7F6F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#F0EEE7',
  border: '#E5E1D6',
  borderStrong: '#D3CEC0',

  primary: '#1B5E3F',
  primaryDark: '#12422B',
  primarySoft: '#E6F3EC',

  accent: '#C85A32',
  accentSoft: '#FBECE6',

  warning: '#B4690E',
  warningSoft: '#FEF4E2',

  danger: '#C62828',
  dangerSoft: '#FDECEC',

  info: '#1D6FA5',
  infoSoft: '#E7F3FA',

  text: '#161917',
  textSecondary: '#4E5650',
  textMuted: '#7B847D',
  white: '#FFFFFF',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const SHADOW = Platform.select({
  ios: {
    shadowColor: '#161917',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  android: {
    elevation: 2,
  },
  default: {
    shadowColor: '#161917',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
});

export const TYPOGRAPHY = {
  heroTitle: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.5, color: COLORS.text },
  screenTitle: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3, color: COLORS.text },
  sectionTitle: { fontSize: 16, fontWeight: '700' as const, letterSpacing: -0.2, color: COLORS.text },
  cardTitle: { fontSize: 15, fontWeight: '600' as const, color: COLORS.text },
  body: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  bodyMuted: { fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
  caption: { fontSize: 12, fontWeight: '500' as const, color: COLORS.textMuted },
  micro: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.2 },
};
