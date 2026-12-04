import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Receipt, SampleTag } from '@/components/erp-ui';
import { Card, Empty, List, Press, Row, Screen, Section, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';
import { periodTime, shortDay } from '@/lib/format';

export default function TimetableScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const days = s.timetable?.days ?? [];
  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  const [picked, setPicked] = useState<string>(
    () => days.find((d) => d.day.toLowerCase() === todayName)?.day ?? days[0]?.day ?? '',
  );
  const day = days.find((d) => d.day === picked);
  const upcomingHolidays = s.holidays.filter((h) => h.end >= new Date().toISOString().slice(0, 10));

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleTag />
      {days.length === 0 ? (
        <Card><Empty text="No timetable synced yet. Pull down to refresh." /></Card>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two }}>
            {days.map((d) => {
              const on = d.day === picked;
              const isToday = d.day.toLowerCase() === todayName;
              return (
                <Press key={d.day} onPress={() => setPicked(d.day)}
                  style={{ paddingHorizontal: 14, height: 40, borderRadius: Radius.pill, justifyContent: 'center',
                    backgroundColor: on ? t.primary : t.surface, borderWidth: on ? 0 : 0.5, borderColor: t.border }}>
                  <T kind="label" color={on ? t.onPrimary : isToday ? t.primary : t.textSecondary}
                    style={{ fontWeight: on || isToday ? '600' : '500' }}>
                    {d.day.slice(0, 3)}{isToday ? ' · today' : ''}
                  </T>
                </Press>
              );
            })}
          </ScrollView>
          {!day || day.periods.length === 0 ? (
            <Card><Empty text="No classes on this day" /></Card>
          ) : (
            <List>
              {day.periods.map((p, i) => {
                const time = periodTime(p.label);
                return (
                  <Row key={i} title={p.name} subtitle={[p.code, p.teacher].filter(Boolean).join(', ')}
                    right={
                      <View style={{ alignItems: 'flex-end' }}>
                        <T tabular style={{ fontWeight: '500' }}>{time?.start ?? p.label}</T>
                        {time && <T kind="caption" tabular>to {time.end}</T>}
                      </View>
                    } />
                );
              })}
            </List>
          )}
          <Receipt source="timetable" />
        </>
      )}
      {upcomingHolidays.length > 0 && (
        <Section title="Holidays">
          <List>
            {upcomingHolidays.map((h, i) => (
              <Row key={i} title={h.name}
                value={<T kind="small" tabular>{shortDay(h.start)}{h.end !== h.start ? ` to ${shortDay(h.end)}` : ''}</T>} />
            ))}
          </List>
        </Section>
      )}
    </Screen>
  );
}
