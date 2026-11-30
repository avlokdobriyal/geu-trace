import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SubmissionStatus } from '@/lib/types';

export function Screen({
  children,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const t = useTheme();
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined
        }>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const t = useTheme();
  const body = (
    <View style={[styles.card, { backgroundColor: t.backgroundElement, borderColor: t.border }, style]}>
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {body}
    </Pressable>
  );
}

export function T({
  children,
  kind = 'body',
  color,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  kind?: 'title' | 'heading' | 'body' | 'small' | 'label';
  color?: string;
  style?: object;
  numberOfLines?: number;
}) {
  const t = useTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[styles[kind], { color: color ?? (kind === 'small' || kind === 'label' ? t.textSecondary : t.text) }, style]}>
      {children}
    </Text>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'accent';
  loading?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.primary : kind === 'accent' ? t.accent : 'transparent';
  const fg = kind === 'secondary' ? t.primary : t.onPrimary;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: kind === 'secondary' ? t.primary : bg, opacity: off ? 0.5 : pressed ? 0.8 : 1 },
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: Spacing.one }}>
      <T kind="label">{label}</T>
      <TextInput
        placeholderTextColor={t.textSecondary}
        {...props}
        style={[
          styles.input,
          { color: t.text, borderColor: t.border, backgroundColor: t.backgroundElement },
          props.multiline && { minHeight: 72, textAlignVertical: 'top' },
          props.style,
        ]}
      />
    </View>
  );
}

export function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={[styles.pill, { borderColor: color }]}>
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </View>
  );
}

export function StatusPill({ status, approved }: { status: SubmissionStatus; approved?: boolean }) {
  const t = useTheme();
  if (approved) return <Pill text="Approved" color={t.success} />;
  const map: Record<SubmissionStatus, [string, string]> = {
    received: ['Queued', t.textSecondary],
    grading: ['Grading…', t.warning],
    graded: ['Awaiting teacher review', t.primary],
    failed: ['Grading failed', t.danger],
  };
  const [text, color] = map[status];
  return <Pill text={text} color={color} />;
}

export function ErrorText({ error }: { error: string | null }) {
  const t = useTheme();
  if (!error) return null;
  return <T color={t.danger}>{error}</T>;
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={{ paddingVertical: Spacing.five, alignItems: 'center' }}>
      <T kind="small">{text}</T>
    </View>
  );
}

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

const styles = StyleSheet.create({
  screen: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: Spacing.three, gap: Spacing.two },
  title: { fontSize: 26, fontWeight: '700', lineHeight: 32 },
  heading: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  button: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  pill: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  pillText: { fontSize: 12, fontWeight: '700' },
});
