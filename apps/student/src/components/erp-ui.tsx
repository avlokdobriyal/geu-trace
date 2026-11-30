import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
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
    <T kind="small">
      ↳ {mode === 'sample' ? 'Sample data' : 'GEHU ERP'} · {SOURCE_LABEL[source]} · synced {ago(snapshot.fetchedAt[source])}
    </T>
  );
}

export function SampleBanner() {
  const t = useTheme();
  const { mode } = useErpData();
  if (mode !== 'sample') return null;
  return (
    <View style={{ backgroundColor: `${t.warning}22`, borderColor: t.warning, borderWidth: 1, borderRadius: 10,
      padding: Spacing.two }}>
      <T kind="small" color={t.warning} style={{ fontWeight: '700' }}>
        Sample data: fictional records for demonstration, not a real student.
      </T>
    </View>
  );
}

export function SessionExpired() {
  const t = useTheme();
  const { needsLogin, mode } = useErpData();
  if (!needsLogin || mode !== 'erp') return null;
  return (
    <Card style={{ borderColor: t.danger }}>
      <T color={t.danger} style={{ fontWeight: '700' }}>Your ERP session has ended.</T>
      <T kind="small">You can still see everything saved on this phone. Log in again to refresh it.</T>
      <Button title="Log in again" onPress={() => router.push('/login')} />
    </Card>
  );
}
