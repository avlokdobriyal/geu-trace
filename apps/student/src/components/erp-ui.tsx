import { router } from 'expo-router';
import { CloudOff } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, Card, Pill, Press, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { initials } from '@/lib/format';
import { SOURCE_LABEL, useErpData, type Source } from '@/lib/erp/store';

export function ago(iso?: string): string {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Every fact carries a receipt: where it came from and when it was synced. */
export function Receipt({ source }: { source: Source }) {
  const { snapshot, mode } = useErpData();
  return (
    <T kind="caption">
      {SOURCE_LABEL[source]} from {mode === 'sample' ? 'sample data' : 'GEHU ERP'}, synced {ago(snapshot.fetchedAt[source])}
    </T>
  );
}

/** Small header tag in sample mode, instead of a banner on every screen. */
export function SampleTag() {
  const t = useTheme();
  const { mode } = useErpData();
  if (mode !== 'sample') return null;
  return <Pill text="Sample data" color={t.warning} />;
}

/** Kept for screens that still show it; now the same quiet tag. */
export function SampleBanner() {
  return <SampleTag />;
}

export function Avatar({ name, onPress }: { name: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel="Your profile"
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.primarySoft, alignItems: 'center',
        justifyContent: 'center' }}>
      <T kind="label" color={t.primary} style={{ fontWeight: '600' }}>{initials(name || '?')}</T>
    </Press>
  );
}

export function SessionExpired() {
  const t = useTheme();
  const { needsLogin, mode } = useErpData();
  if (!needsLogin || mode !== 'erp') return null;
  return (
    <Card tone="danger">
      <View style={{ flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' }}>
        <CloudOff size={20} color={t.danger} strokeWidth={1.75} />
        <View style={{ flex: 1, gap: Spacing.one }}>
          <T style={{ fontWeight: '600' }} color={t.danger}>ERP session ended</T>
          <T kind="small">Everything saved on this phone is still here. Log in again to refresh it.</T>
        </View>
      </View>
      <Button title="Log in again" kind="danger" onPress={() => router.push('/login')} />
    </Card>
  );
}
