/**
 * GEU Trace component kit. Cross-platform (Android + iOS): React Native, Reanimated, expo-haptics,
 * lucide icons. Tokens live in constants/theme.ts.
 */
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DISPLAY_KINDS, IconSize, IconStroke, MaxContentWidth, Motion, Radius, Spacing, Type, fontFor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SubmissionStatus } from '@/lib/types';

// One soft ease-out for everything: things settle, they don't snap.
const EASE = Easing.bezier(0.22, 1, 0.36, 1);



export const haptic = {
  tap: () => Platform.OS !== 'web' && Haptics.selectionAsync().catch(() => undefined),
  press: () => Platform.OS !== 'web' && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined),
  success: () =>
    Platform.OS !== 'web' && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
};

// ---- text ----------------------------------------------------------------------------------------

type Kind = keyof typeof Type;

export function T({
  children,
  kind = 'body',
  color,
  style,
  numberOfLines,
  tabular,
  center,
}: {
  children: ReactNode;
  kind?: Kind;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  tabular?: boolean;
  center?: boolean;
}) {
  const t = useTheme();
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontWeight, ...rest } = flat;
  const base = Type[kind];
  const defaultColor = kind === 'caption' ? t.muted : kind === 'small' || kind === 'label' ? t.textSecondary : t.text;
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        base,
        { color: color ?? defaultColor },
        fontWeight ? { fontFamily: fontFor(fontWeight, DISPLAY_KINDS.has(kind)) } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        center ? { textAlign: 'center' } : null,
        rest,
      ]}>
      {children}
    </Text>
  );
}

/** A number that eases to its new value instead of jumping. */
export function AnimatedNumber({ value, format, kind = 'display', color, style }: {
  value: number;
  format: (n: number) => string;
  kind?: Kind;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduce) {
      from.current = value;
      return;
    }
    const start = from.current;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - began) / Motion.enter);
      const eased = 1 - (1 - p) ** 3;
      setShown(start + (value - start) * eased);
      if (p < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);
  return <T kind={kind} color={color} style={style} tabular>{format(reduce ? value : shown)}</T>;
}

// ---- layout --------------------------------------------------------------------------------------

/**
 * A scrolling screen. Tab screens pass `title` and get a large in-page title under the status bar;
 * pushed screens use the navigator's header instead.
 */
export function Screen({
  children,
  title,
  subtitle,
  right,
  refreshing,
  onRefresh,
  gap = Spacing.four,
  safeTop,
}: {
  children: ReactNode;
  /** Screens without a title or navigator header still need to clear the status bar. */
  safeTop?: boolean;
  title?: string;
  subtitle?: ReactNode;
  right?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  gap?: number;
}) {
  const t = useTheme();
  return (
    <SafeAreaView edges={title || safeTop ? ['top', 'left', 'right'] : ['left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      {/* The field being typed in (and a margin above it) always scrolls clear of the keyboard,
          on Android's edge-to-edge screens as well as iOS. */}
      <KeyboardAwareScrollView
        bottomOffset={96}
        contentContainerStyle={[styles.screen, { gap }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.muted} colors={[t.primary]}
              progressBackgroundColor={t.surface} />
          ) : undefined
        }>
        {title ? (
          <View style={styles.header}>
            <View style={{ flex: 1, gap: Spacing.one }}>
              {subtitle ? (typeof subtitle === 'string' ? <T kind="label">{subtitle}</T> : subtitle) : null}
              <T kind="title">{title}</T>
            </View>
            {right}
          </View>
        ) : null}
        {/* One opacity-only fade for the whole screen. Per-block entrance animations froze each
            block's position, so blocks overlapped when data arriving later made one of them taller. */}
        <Animated.View entering={FadeIn.duration(Motion.enter)} style={{ gap }}>
          {children}
        </Animated.View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

/** A small text link with an arrow, so ink-coloured links still read as tappable. */
export function TextLink({ title, onPress, disabled }: { title: string; onPress?: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Press onPress={disabled ? undefined : onPress} disabled={disabled}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: Spacing.one, alignSelf: 'flex-start' }}>
      <T kind="label" color={t.text} style={{ fontWeight: '600' }}>{title}</T>
      <ChevronRight size={15} strokeWidth={2} color={t.text} />
    </Press>
  );
}

/** A titled group of content. */
export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: Spacing.two }}>
      {title || action ? (
        <View style={styles.sectionHead}>
          {title ? <T kind="heading">{title}</T> : <View />}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Pressable with a small press-in scale and haptic tick. */
export function Press({ children, onPress, style, outerStyle, disabled, haptics = true, accessibilityLabel }: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Layout for the touch target itself (e.g. flex: 1 inside a row). */
  outerStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  haptics?: boolean;
  accessibilityLabel?: string;
}) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: 0.88 + (scale.value - 0.98) * 6 }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={outerStyle}
      disabled={disabled || !onPress}
      onPressIn={() => {
        if (!reduce) scale.set(withTiming(0.98, { duration: Motion.fast, easing: EASE }));
      }}
      onPressOut={() => {
        scale.set(withTiming(1, { duration: Motion.base, easing: EASE }));
      }}
      onPress={() => {
        if (haptics) haptic.tap();
        onPress?.();
      }}>
      <Animated.View style={[anim, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Card({ children, style, onPress, tone }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tone?: 'danger' | 'primary';
}) {
  const t = useTheme();
  const bg = tone === 'danger' ? t.dangerSoft : tone === 'primary' ? t.primarySoft : t.surface;
  const body = [styles.card, { backgroundColor: bg, borderColor: tone ? 'transparent' : t.border }, style];
  if (!onPress) return <View style={body}>{children}</View>;
  return <Press onPress={onPress} style={body}>{children}</Press>;
}

/** A grouped list: rows separated by inset hairlines. */
export function List({ children }: { children: ReactNode }) {
  const t = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.list, { backgroundColor: t.surface, borderColor: t.border }]}>
      {items.map((child, i) => (
        <View key={i}>
          {i > 0 && <View style={[styles.divider, { backgroundColor: t.border }]} />}
          {child}
        </View>
      ))}
    </View>
  );
}

export function Row({ title, subtitle, value, valueColor, icon: Icon, onPress, right, numberOfLines = 2 }: {
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  valueColor?: string;
  icon?: LucideIcon;
  onPress?: () => void;
  right?: ReactNode;
  numberOfLines?: number;
}) {
  const t = useTheme();
  const content = (
    <View style={styles.row}>
      {Icon && <Icon size={IconSize} strokeWidth={IconStroke} color={t.textSecondary} />}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof title === 'string' ? <T numberOfLines={numberOfLines}>{title}</T> : title}
        {subtitle ? (typeof subtitle === 'string' ? <T kind="small" numberOfLines={numberOfLines}>{subtitle}</T> : subtitle) : null}
      </View>
      {value != null && (typeof value === 'string' || typeof value === 'number'
        ? <T tabular color={valueColor} style={{ fontWeight: '500' }}>{value}</T> : value)}
      {right}
      {onPress && <ChevronRight size={18} strokeWidth={IconStroke} color={t.muted} />}
    </View>
  );
  return onPress ? <Press onPress={onPress}>{content}</Press> : content;
}

// ---- controls ------------------------------------------------------------------------------------

export function Button({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
  icon: Icon,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
}) {
  const t = useTheme();
  const k = kind === 'accent' ? 'primary' : kind;
  const bg = k === 'primary' ? t.primary : k === 'danger' ? t.danger : k === 'secondary' ? t.primarySoft : 'transparent';
  const fg = k === 'primary' || k === 'danger' ? t.onPrimary : t.primary;
  const off = disabled || loading;
  return (
    <Press onPress={off ? undefined : () => { haptic.press(); onPress(); }} haptics={false} disabled={off}
      style={[styles.button, { backgroundColor: bg, opacity: off && !loading ? 0.45 : 1 }]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {Icon && <Icon size={18} strokeWidth={IconStroke + 0.25} color={fg} />}
          <T color={fg} style={{ fontWeight: '600' }}>{title}</T>
        </View>
      )}
    </Press>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label?: string; hint?: string }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: Spacing.two }}>
      {label ? <T kind="label">{label}</T> : null}
      <TextInput
        placeholderTextColor={t.muted}
        {...props}
        onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
        style={[
          styles.input,
          Type.body,
          { color: t.text, backgroundColor: t.sunken, borderColor: focused ? t.primary : 'transparent' },
          props.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
          props.style,
        ]}
      />
      {hint ? <T kind="caption">{hint}</T> : null}
    </View>
  );
}

/** −  n  + with a haptic tick. */
export function Stepper({ label, value, onChange, min = 0, max = 99 }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}) {
  const t = useTheme();
  const btn = (sym: string, next: number, ok: boolean) => (
    <Press onPress={ok ? () => onChange(next) : undefined} disabled={!ok} accessibilityLabel={`${sym === '+' ? 'More' : 'Fewer'} ${label}`}
      style={[styles.stepBtn, { backgroundColor: t.sunken, opacity: ok ? 1 : 0.4 }]}>
      <T kind="heading" color={t.text}>{sym}</T>
    </Press>
  );
  return (
    <View style={{ gap: Spacing.two, alignItems: 'center' }}>
      <T kind="caption">{label}</T>
      <View style={styles.stepper}>
        {btn('−', value - 1, value > min)}
        <T kind="heading" tabular style={{ minWidth: 28, textAlign: 'center' }}>{value}</T>
        {btn('+', value + 1, value < max)}
      </View>
    </View>
  );
}

// ---- data display --------------------------------------------------------------------------------

/**
 * The signature: a progress bar with a fixed tick at the 75% attendance line.
 * The fill eases to its value (transform only, never width).
 */
export function Bar({ value, threshold = 0.75, color, height = 8 }: {
  value: number;
  threshold?: number | null;
  color?: string;
  height?: number;
}) {
  const t = useTheme();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(1, value));
  const fill = useSharedValue(reduce ? v : 0);
  useEffect(() => {
    fill.set(reduce ? v : withTiming(v, { duration: Motion.settle, easing: EASE }));
  }, [v, reduce, fill]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  const tone = color ?? (threshold != null && v < threshold ? t.danger : t.text);
  return (
    <View style={{ height: height + 6, justifyContent: 'center' }}>
      <View style={{ height, borderRadius: height, backgroundColor: t.track, overflow: 'hidden' }}>
        <Animated.View style={[{ flex: 1, backgroundColor: tone, transformOrigin: 'left', borderRadius: height }, anim]} />
      </View>
      {threshold != null && (
        <View style={{ position: 'absolute', left: `${threshold * 100}%`, top: 0, bottom: 0, width: 2,
          marginLeft: -1, borderRadius: 1, backgroundColor: t.text, opacity: 0.7 }} />
      )}
    </View>
  );
}

export function Pill({ text, color, icon: Icon }: { text: string; color: string; icon?: LucideIcon }) {
  return (
    <View style={[styles.pill, { backgroundColor: `${color}1F` }]}>
      {Icon && <Icon size={13} strokeWidth={2} color={color} />}
      <T kind="caption" color={color} style={{ fontWeight: '600' }}>{text}</T>
    </View>
  );
}

export function StatusPill({ status, approved }: { status: SubmissionStatus; approved?: boolean }) {
  const t = useTheme();
  if (approved) return <Pill text="Marks released" color={t.success} />;
  const map: Record<SubmissionStatus, [string, string]> = {
    received: ['Queued', t.muted],
    grading: ['Reading the script', t.warning],
    graded: ['Waiting for teacher review', t.primary],
    failed: ['Grading failed', t.danger],
  };
  const [text, color] = map[status];
  return <Pill text={text} color={color} />;
}

/** Placeholder block shown while content loads. Fades gently; still when reduce-motion is on. */
export function Skeleton({ height = 16, width = '100%', radius = 8 }: {
  height?: number;
  width?: number | `${number}%`;
  radius?: number;
}) {
  const t = useTheme();
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduce) o.set(withRepeat(withTiming(0.45, { duration: 800, easing: EASE }), -1, true));
  }, [reduce, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: t.sunken }, anim]} />;
}

export function ErrorText({ error }: { error: string | null }) {
  const t = useTheme();
  if (!error) return null;
  return (
    <View style={[styles.notice, { backgroundColor: t.dangerSoft }]}>
      <T kind="small" color={t.danger}>{error}</T>
    </View>
  );
}

export function Empty({ text, icon: Icon, action }: { text: string; icon?: LucideIcon; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      {Icon && <Icon size={28} strokeWidth={1.5} color={t.muted} />}
      <T kind="small" center>{text}</T>
      {action}
    </View>
  );
}

// ---- data loading --------------------------------------------------------------------------------

/** Load data when the screen gains focus, with pull-to-refresh and an optional poll. */
export function useLoad<T>(load: () => Promise<T>, pollMs?: (data: T | null) => number | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  const pollRef = useRef(pollMs);
  useEffect(() => {
    loadRef.current = load;
    pollRef.current = pollMs;
  });

  const run = useCallback(async () => {
    try {
      const d = await loadRef.current();
      setData(d);
      setError(null);
      return d;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let alive = true;
      const tick = async () => {
        const d = await run();
        const wait = pollRef.current?.(d) ?? null;
        if (alive && wait) timer = setTimeout(tick, wait);
      };
      tick();
      return () => {
        alive = false;
        if (timer) clearTimeout(timer);
      };
    }, [run]),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await run();
    setRefreshing(false);
  }, [run]);

  return { data, error, refreshing, refresh, reload: run };
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** 72.727 -> "72.7%". One format everywhere. */
export function pctText(p: number) {
  return `${(Math.floor(p * 10) / 10).toFixed(1)}%`;
}

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: Spacing.three + Spacing.one,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six * 2, // room for the floating Ask button above the last line
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.three, paddingTop: Spacing.two },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 24 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.card, padding: Spacing.three + Spacing.one, gap: Spacing.three },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.card, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.three + Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three + Spacing.one,
    minHeight: 56, paddingVertical: Spacing.three - Spacing.one },
  button: { minHeight: 48, borderRadius: Radius.control + 2, paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center' },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: { borderWidth: 1.5, borderRadius: Radius.control + 2, paddingHorizontal: 14, paddingVertical: 12 },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: Radius.pill,
    paddingHorizontal: 10, paddingVertical: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stepBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  notice: { borderRadius: Radius.control + 2, padding: Spacing.three - Spacing.one },
  empty: { paddingVertical: Spacing.five, alignItems: 'center', gap: Spacing.three },
});
