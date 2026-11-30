import { View } from 'react-native';

import { Receipt, SampleBanner } from '@/components/erp-ui';
import { Card, Empty, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';

export default function TimetableScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  const tt = s.timetable;

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleBanner />
      {!tt?.days.length && <Empty text="No timetable synced yet." />}
      {!!tt?.className && <T kind="small">{tt.className}</T>}
      {tt?.days.map((d) => {
        const isToday = d.day.toLowerCase() === today;
        return (
          <Card key={d.day} style={isToday ? { borderColor: t.primary, borderWidth: 2 } : undefined}>
            <T kind="heading" color={isToday ? t.primary : undefined}>{d.day}{isToday ? ' · today' : ''}</T>
            {d.periods.length === 0 && <T kind="small">No classes</T>}
            {d.periods.map((p, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: Spacing.two }}>
                <T kind="small" style={{ minWidth: 112 }}>{p.label}</T>
                <T style={{ flex: 1 }}>{p.name}{p.code ? ` (${p.code})` : ''}</T>
              </View>
            ))}
          </Card>
        );
      })}
      {tt && <Receipt source="timetable" />}
      {s.holidays.length > 0 && (
        <Card>
          <T kind="heading">Holidays</T>
          {s.holidays.map((h, i) => (
            <T key={i} kind="small">
              {h.start}{h.end !== h.start ? ` to ${h.end}` : ''} · {h.name}
            </T>
          ))}
          <Receipt source="menu" />
        </Card>
      )}
    </Screen>
  );
}
