import { ActivityIndicator } from 'react-native';
import { FileText } from 'lucide-react-native';

import { useDocuments } from '@/components/doc-row';
import { Receipt, SampleTag } from '@/components/erp-ui';
import { Card, Empty, ErrorText, List, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';
import { shortDay } from '@/lib/format';

export default function NoticesScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const docs = useDocuments();
  const notices = [...s.notices].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleTag />
      {notices.length === 0 ? (
        <Card><Empty text="No notices synced yet" /></Card>
      ) : (
        <List>
          {notices.map((n) => (
            <Row key={n.id} icon={n.hasFile ? FileText : undefined} title={n.subject} numberOfLines={3}
              subtitle={n.date ? shortDay(n.date) : 'Undated'}
              right={docs.busy === `n${n.id}` ? <ActivityIndicator color={t.text} /> : undefined}
              onPress={n.hasFile && !docs.busy ? () => docs.open(`n${n.id}`, { kind: 'notice', id: n.id }) : undefined} />
          ))}
        </List>
      )}
      <ErrorText error={docs.error} />
      {notices.length > 0 && <Receipt source="menu" />}
      <T kind="caption">Tap a notice to open its document from the ERP.</T>
    </Screen>
  );
}
