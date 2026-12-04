import { ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { AttendanceMeter } from '@/components/attendance-meter';
import { Receipt, SampleTag, SessionExpired } from '@/components/erp-ui';
import { AnimatedNumber, Bar, Card, Empty, List, Pill, Press, Row, Screen, Section, Stepper, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { classesCanSkip, classesNeeded, meetsRule, nextExamFor, remainingLectures } from '@/lib/attendance';
import type { SubjectAttendance } from '@/lib/erp/normalize';
import { useErpData } from '@/lib/erp/store';
import { shortDay } from '@/lib/format';

const pct = (a: number, t: number) => (t > 0 ? Math.floor((a * 1000) / t) / 10 : 0);

function SubjectRow({ s }: { s: SubjectAttendance }) {
  const t = useTheme();
  const { snapshot } = useErpData();
  const [open, setOpen] = useState(false);
  const [attend, setAttend] = useState(0);
  const [skip, setSkip] = useState(0);
  const a2 = s.attended + attend;
  const t2 = s.total + attend + skip;
  const ok = meetsRule(a2, t2);
  const exam = nextExamFor(s.code, snapshot.exams);
  const left = exam ? remainingLectures(s.code, s.name, exam.date, snapshot.timetable, snapshot.holidays) : null;
  const none = t2 === 0; // no classes held yet: no percentage to speak of
  const status = none ? 'No classes held yet' : ok
    ? classesCanSkip(a2, t2) > 0 ? `Can miss ${classesCanSkip(a2, t2)} more` : 'Right on 75%'
    : `Attend the next ${classesNeeded(a2, t2)}`;

  return (
    <Animated.View layout={LinearTransition.duration(220)}
      style={{ backgroundColor: t.surface, borderRadius: Radius.card, borderWidth: 0.5, borderColor: t.border, overflow: 'hidden' }}>
      <Press onPress={() => setOpen((o) => !o)} accessibilityLabel={`${s.name}, ${pct(s.attended, s.total)} percent`}
        style={{ padding: Spacing.three + Spacing.one, gap: Spacing.two }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ fontWeight: '500' }}>{s.name}</T>
            <T kind="caption">{s.code}  {s.attended} of {s.total}</T>
          </View>
          {none ? <T kind="heading" color={t.muted}>—</T>
            : <AnimatedNumber value={pct(a2, t2)} format={(x) => `${x.toFixed(1)}%`} kind="heading" color={ok ? t.text : t.danger} />}
        </View>
        <Bar value={t2 ? a2 / t2 : 0} height={6} threshold={none ? null : 0.75} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T kind="small" color={ok || none ? t.textSecondary : t.danger}>{status}</T>
          <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
            <ChevronDown size={18} color={t.muted} strokeWidth={1.75} />
          </View>
        </View>
      </Press>
      {open && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}
          style={{ paddingHorizontal: Spacing.three + Spacing.one, paddingBottom: Spacing.three + Spacing.one, gap: Spacing.three }}>
          <View style={{ height: 0.5, backgroundColor: t.border }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            <Stepper label="Attend" value={attend} onChange={setAttend} max={60} />
            <Stepper label="Miss" value={skip} onChange={setSkip} max={60} />
          </View>
          {exam && left != null && (
            <T kind="small" center>
              About {left} {left === 1 ? 'lecture' : 'lectures'} left before the exam on {shortDay(exam.date)}
            </T>
          )}
        </Animated.View>
      )}
    </Animated.View>
  );
}

export default function AttendanceScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const a = s.attendance;
  // Lowest first; subjects with no classes held yet go last.
  const rate = (x: { attended: number; total: number }) => (x.total > 0 ? x.attended / x.total : 2);
  const subjects = [...(a?.subjects ?? [])].sort((x, y) => rate(x) - rate(y));
  const attended = subjects.length ? subjects.reduce((n, x) => n + x.attended, 0) : (a?.present ?? 0);
  const held = subjects.length ? subjects.reduce((n, x) => n + x.total, 0) : (a?.totalLectures ?? 0);

  return (
    <Screen title="Attendance" subtitle={<SampleTag />} refreshing={syncing} onRefresh={() => refresh(true)}>
      <SessionExpired />
      {!a ? (
        <Card><Empty text="Attendance hasn't been synced yet. Pull down to refresh." /></Card>
      ) : held === 0 ? (
        <Card><Empty text="The ERP has no attendance recorded for this semester yet." /></Card>
      ) : (
        <AttendanceMeter attended={attended} total={held} footer={<Receipt source="attendance" />} />
      )}
      {s.today && s.today.length > 0 && (
        <Section title="Today">
          <List>
            {s.today.map((x, i) => (
              <Row key={i} title={x.subject} subtitle={`${x.start}–${x.end}${x.teacher ? `, ${x.teacher}` : ''}`}
                right={x.mark === 'present' ? <Pill text="Present" color={t.success} />
                  : x.mark === 'absent' ? <Pill text="Absent" color={t.danger} />
                    : <Pill text="Not marked yet" color={t.muted} />} />
            ))}
          </List>
        </Section>
      )}
      {subjects.length > 0 && (
        <Section title="By subject">
          <T kind="small">Lowest first. Tap a subject to try attending or missing classes.</T>
          <View style={{ gap: Spacing.two }}>
            {subjects.map((x) => <SubjectRow key={x.code || x.name} s={x} />)}
          </View>
        </Section>
      )}
      <T kind="caption" color={t.muted}>
        Percentages are rounded down, so 74.99% never shows as 75%. Everything is worked out on this phone from your
        ERP records.
      </T>
    </Screen>
  );
}
