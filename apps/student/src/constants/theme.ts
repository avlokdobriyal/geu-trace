/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// GEU Trace palette: blue = the platform, red = where a grade is made and the gate that holds it.
export const Colors = {
  light: {
    text: '#15171C',
    background: '#F6F7FB',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E6E9F2',
    textSecondary: '#5D6470',
    border: '#DDE1EA',
    primary: '#254C93',
    onPrimary: '#FFFFFF',
    accent: '#BE362C',
    success: '#1E7F4F',
    warning: '#B26A00',
    danger: '#B42318',
  },
  dark: {
    text: '#EEF0F4',
    background: '#0E1014',
    backgroundElement: '#181B21',
    backgroundSelected: '#262A33',
    textSecondary: '#A3A9B5',
    border: '#2C313B',
    primary: '#6E95E0',
    onPrimary: '#0E1014',
    accent: '#E5675C',
    success: '#4CC38A',
    warning: '#F0B04F',
    danger: '#F07468',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
