import { Receipt, SampleBanner } from '@/components/erp-ui';
import { Card, Empty, Screen, T } from '@/components/ui';
import { useErpData } from '@/lib/erp/store';

export default function NoticesScreen() {
  const { snapshot: s, syncing, refresh } = useErpData();
  const notices = [...s.notices].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleBanner />
      {notices.length === 0 && <Empty text="No notices synced yet." />}
      {notices.map((n) => (
        <Card key={n.id}>
          <T kind="heading">{n.subject}</T>
          <T kind="small">
            {n.date ?? 'Undated'}{n.hasFile ? ' · PDF on the ERP' : ''}
          </T>
        </Card>
      ))}
      {notices.length > 0 && <Receipt source="menu" />}
      <T kind="small">The dashboard shows the latest notices from the ERP. Opening the PDFs comes in a later version.</T>
    </Screen>
  );
}
