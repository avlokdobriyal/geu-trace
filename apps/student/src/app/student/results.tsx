import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Receipt, SampleBanner } from '@/components/erp-ui';
import { Card, Empty, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';

export default function ResultsScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const semesters = [...new Set(s.marks.map((m) => m.semester))].sort((a, b) => b - a);
  const [open, setOpen] = useState<number | null>(semesters[0] ?? null);

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleBanner />
      <T kind="label">SGPA by semester</T>
      {s.results.length === 0 && <Empty text="No results synced yet." />}
      {s.results.length > 0 && (
        <Card>
          {[...s.results].sort((a, b) => a.semester - b.semester).map((r) => (
            <View key={r.semester} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T>Semester {r.semester}</T>
              <T style={{ fontWeight: '700' }}>{r.sgpa != null ? r.sgpa.toFixed(2) : '—'}</T>
              <T kind="small" style={{ minWidth: 90, textAlign: 'right' }}>{r.backs && r.backs !== '0' ? `${r.backs} back` : r.marks}</T>
            </View>
          ))}
          <Receipt source="results" />
        </Card>
      )}

      <T kind="label">Sessional marks</T>
      {semesters.length === 0 && <Empty text="No sessional marks synced yet." />}
      {semesters.map((sem) => {
        const rows = s.marks.filter((m) => m.semester === sem);
        return (
          <Card key={sem}>
            <Pressable onPress={() => setOpen(open === sem ? null : sem)}>
              <T kind="heading" color={t.primary}>Semester {sem} {open === sem ? '▾' : '▸'}</T>
            </Pressable>
            {open === sem && rows.map((m, i) => (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two }}>
                <T style={{ flex: 1 }}>{m.subject}{m.code ? ` (${m.code})` : ''}</T>
                <T style={{ fontWeight: '700' }}>
                  {m.marks != null ? m.marks : '—'}{m.maxMarks != null ? ` / ${m.maxMarks}` : ''}
                </T>
              </View>
            ))}
            {open === sem && <Receipt source="marks" />}
          </Card>
        );
      })}
    </Screen>
  );
}
