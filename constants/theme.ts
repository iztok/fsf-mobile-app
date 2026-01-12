/**
 * Theme configuration for React Native Paper
 */

import { MD3LightTheme, MD3DarkTheme, MD3Theme } from 'react-native-paper';
import { Platform } from 'react-native';

// Custom color palette
const primaryColor = '#0a7ea4';
const primaryDark = '#ffffff';

// Light theme
export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: primaryColor,
    primaryContainer: '#cce7f0',
    secondary: '#4f6168',
    secondaryContainer: '#d2e5eb',
    tertiary: '#5d5b7d',
    tertiaryContainer: '#e3dfff',
    error: '#ba1a1a',
    errorContainer: '#ffdad6',
    background: '#f8fafa',
    surface: '#ffffff',
    surfaceVariant: '#dce4e7',
    onPrimary: '#ffffff',
    onPrimaryContainer: '#001f28',
    onSecondary: '#ffffff',
    onSecondaryContainer: '#0b1d23',
    onTertiary: '#ffffff',
    onTertiaryContainer: '#1a1836',
    onError: '#ffffff',
    onErrorContainer: '#410002',
    onBackground: '#191c1d',
    onSurface: '#191c1d',
    onSurfaceVariant: '#40484b',
    outline: '#70787c',
    outlineVariant: '#c0c8cb',
    shadow: '#000000',
    scrim: '#000000',
    inverseSurface: '#2e3132',
    inverseOnSurface: '#eff1f2',
    inversePrimary: '#7fd0f3',
    elevation: {
      level0: 'transparent',
      level1: '#f0f4f5',
      level2: '#eaf0f1',
      level3: '#e4eced',
      level4: '#e2eaeb',
      level5: '#dee7e9',
    },
    surfaceDisabled: 'rgba(25, 28, 29, 0.12)',
    onSurfaceDisabled: 'rgba(25, 28, 29, 0.38)',
    backdrop: 'rgba(0, 0, 0, 0.4)',
  },
};

// Dark theme
export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#7fd0f3',
    primaryContainer: '#004d62',
    secondary: '#b6c9cf',
    secondaryContainer: '#374a50',
    tertiary: '#c7c2ea',
    tertiaryContainer: '#454363',
    error: '#ffb4ab',
    errorContainer: '#93000a',
    background: '#191c1d',
    surface: '#191c1d',
    surfaceVariant: '#40484b',
    onPrimary: '#003545',
    onPrimaryContainer: '#bce9ff',
    onSecondary: '#213339',
    onSecondaryContainer: '#d2e5eb',
    onTertiary: '#302e4c',
    onTertiaryContainer: '#e3dfff',
    onError: '#690005',
    onErrorContainer: '#ffdad6',
    onBackground: '#e1e3e3',
    onSurface: '#e1e3e3',
    onSurfaceVariant: '#c0c8cb',
    outline: '#8a9295',
    outlineVariant: '#40484b',
    shadow: '#000000',
    scrim: '#000000',
    inverseSurface: '#e1e3e3',
    inverseOnSurface: '#2e3132',
    inversePrimary: '#006783',
    elevation: {
      level0: 'transparent',
      level1: '#1e2628',
      level2: '#222b2e',
      level3: '#263134',
      level4: '#273335',
      level5: '#2a3739',
    },
    surfaceDisabled: 'rgba(225, 227, 227, 0.12)',
    onSurfaceDisabled: 'rgba(225, 227, 227, 0.38)',
    backdrop: 'rgba(0, 0, 0, 0.4)',
  },
};

// Status colors for plan statuses
export const StatusColors: Record<string, { background: string; text: string }> = {
  pending: { background: '#FEF3C7', text: '#92400E' },
  confirmed: { background: '#DBEAFE', text: '#1E40AF' },
  in_progress: { background: '#D1FAE5', text: '#065F46' },
  completed: { background: '#E5E7EB', text: '#374151' },
  cancelled: { background: '#FEE2E2', text: '#991B1B' },
};

export const StatusLabels: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
