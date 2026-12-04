import { router } from 'expo-router';
import { Bell, BookOpenCheck, CalendarClock, CalendarDays, GraduationCap } from 'lucide-react-native';

import { SampleTag } from '@/components/erp-ui';
import { List, Row, Screen, Section } from '@/components/ui';
import { useErpData } from '@/lib/erp/store';
import { daysUntil, inDays, periodTime, shortDay, todayIso } from '@/lib/format';

export default function Academics() {
  const { snapshot: s, syncing, refresh } = useErpData();
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  const periods = s.timetable?.days.find((d) => d.day.toLowerCase() === day)?.periods ?? [];
  const first = periods.map((p) => periodTime(p.label)?.start).filter(Boolean)[0];
  const today = todayIso();
  const upcoming = [...s.exams].filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const latest = [...s.results].sort((a, b) => b.semester - a.semester)[0];

  return (
    <Screen title="Academics" subtitle={<SampleTag />} refreshing={syncing} onRefresh={() => refresh(true)}>
      <Section title="Classes">
        <List>
          <Row icon={CalendarDays} title="Timetable"
            subtitle={periods.length ? `${periods.length} ${periods.length === 1 ? 'class' : 'classes'} today, first at ${first}` : 'No classes today'}
            onPress={() => router.push('/student/timetable')} />
        </List>
      </Section>

      <Section title="Exams">
        <List>
          <Row icon={CalendarClock} title="Exam schedule"
            subtitle={upcoming[0] ? `${upcoming.length} coming up. Next: ${upcoming[0].name}, ${shortDay(upcoming[0].date)}, ${inDays(daysUntil(upcoming[0].date))}`
              : 'No exams scheduled'}
            onPress={() => router.push('/student/exams')} />
        </List>
      </Section>

      <Section title="Results">
        <List>
          <Row icon={GraduationCap} title="Results and sessional marks"
            subtitle={latest?.sgpa != null ? `Semester ${latest.semester} SGPA ${latest.sgpa.toFixed(2)}` : 'Nothing published yet'}
            onPress={() => router.push('/student/results')} />
          <Row icon={BookOpenCheck} title="Assignment marks" subtitle="Released by your teachers"
            onPress={() => router.push('/student/grades')} />
        </List>
      </Section>

      <Section title="From the university">
        <List>
          <Row icon={Bell} title="Notices" value={s.notices.length ? String(s.notices.length) : undefined}
            onPress={() => router.push('/student/notices')} />
        </List>
      </Section>
    </Screen>
  );
}
