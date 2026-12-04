/**
 * GEU Trace design tokens (Android + iOS). Direction "Minimal yet warm" (chosen 2026-12-01).
 *
 * Paper, not screen: an eggshell ground instead of white, warm charcoal ink for text and actions,
 * dark vanilla for highlights and selection, taupe for secondary text. Jelly bean red means one thing
 * only: "this needs your attention" (below 75%, a script waiting for you). Sage means safe.
 * Signature: the 75% tick on attendance bars.
 */
import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    background: '#F3EEE4', // eggshell
    surface: '#FBF8F2', // card paper, never pure white
    sunken: '#EAE3D6',
    text: '#2A2522', // warm charcoal ink
    textSecondary: '#6E6660', // taupe
    muted: '#9A928B',
    border: '#E2D9C8',
    track: '#E6DDCC',
    highlight: '#E5D3A6', // dark vanilla
    primary: '#2A2522', // actions are ink
    primarySoft: '#ECE1C8', // vanilla wash: selection, avatar, chips
    onPrimary: '#F6F1E7',
    danger: '#C8423D', // jelly bean red: attention
    dangerSoft: '#F5E1DB',
    success: '#5B7849', // sage
    successSoft: '#E5EAD8',
    warning: '#94651A', // ochre
    warningSoft: '#F0E4C6',
    // aliases kept for older screens
    backgroundElement: '#FBF8F2',
    backgroundSelected: '#EAE3D6',
    accent: '#C8423D',
  },
  dark: {
    background: '#1B1816',
    surface: '#24201D',
    sunken: '#2E2925',
    text: '#F1EBE3',
    textSecondary: '#B4ABA2',
    muted: '#7E766E',
    border: '#352F2A',
    track: '#3A332D',
    highlight: '#5E4E2C',
    primary: '#EFE7DA', // off-white ink on dark: the button is paper
    primarySoft: '#3A3226',
    onPrimary: '#1B1816',
    danger: '#EA7A72',
    dangerSoft: '#3B2421',
    success: '#A0C08A',
    successSoft: '#283023',
    warning: '#E2B35E',
    warningSoft: '#3A3020',
    backgroundElement: '#24201D',
    backgroundSelected: '#2E2925',
    accent: '#EA7A72',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };
export type ThemeColor = keyof typeof Colors.light;

/**
 * Bricolage Grotesque for titles and big numbers (warm, a little hand-made); Figtree for reading.
 * Android ignores fontWeight on custom fonts, so each weight is its own face.
 */
export const Font = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  display: 'BricolageGrotesque_600SemiBold',
  displayMedium: 'BricolageGrotesque_500Medium',
} as const;

export function fontFor(weight?: string | number, display = false): string {
  const w = Number(weight ?? 400);
  if (display) return weight === 'bold' || w >= 600 ? Font.display : Font.displayMedium;
  if (weight === 'bold' || w >= 600) return Font.semibold;
  if (w >= 500) return Font.medium;
  return Font.regular;
}

/** Type scale (size / line height). Hierarchy from size and colour, not weight. */
export const Type = {
  display: { fontSize: 46, lineHeight: 50, fontFamily: Font.display, letterSpacing: -1 },
  title: { fontSize: 28, lineHeight: 34, fontFamily: Font.display, letterSpacing: -0.4 },
  heading: { fontSize: 18, lineHeight: 24, fontFamily: Font.display, letterSpacing: -0.1 },
  body: { fontSize: 15, lineHeight: 22, fontFamily: Font.regular },
  small: { fontSize: 13, lineHeight: 19, fontFamily: Font.regular },
  label: { fontSize: 13, lineHeight: 18, fontFamily: Font.medium },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: Font.regular },
} as const;

export const DISPLAY_KINDS = new Set<keyof typeof Type>(['display', 'title', 'heading']);

/** 4px grid. */
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { control: 12, card: 18, sheet: 24, pill: 999 } as const;

/** Unhurried: one soft ease-out curve, slightly longer durations than a utility app. */
export const Motion = { fast: 140, base: 240, enter: 420, settle: 700 } as const;

export const MaxContentWidth = 640;
export const IconSize = 20;
export const IconStroke = 1.6;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});
