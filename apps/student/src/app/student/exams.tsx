import { Receipt, SampleBanner } from '@/components/erp-ui';
import { Card, Empty, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';

export default function ExamsScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const today = new Date().toISOString().slice(0, 10);
  const exams = [...s.exams].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleBanner />
      {exams.length === 0 && <Empty text="No exam schedule published yet." />}
      {exams.map((e, i) => {
        const past = e.date < today;
        return (
          <Card key={i} style={past ? { opacity: 0.55 } : undefined}>
            <T kind="heading">{e.name}</T>
            <T kind="small">{e.code}{e.schedule ? ` · ${e.schedule}` : ''}</T>
            <T color={past ? undefined : t.primary} style={{ fontWeight: '700' }}>
              {new Date(`${e.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </T>
            {!!e.timing && <T kind="small">{e.timing}</T>}
            {!!e.room && <T kind="small">{e.room}</T>}
          </Card>
        );
      })}
      {exams.length > 0 && <Receipt source="exams" />}
    </Screen>
  );
}
