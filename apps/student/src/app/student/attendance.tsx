import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Receipt, SampleBanner, SessionExpired } from '@/components/erp-ui';
import { Card, Empty, Pill, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  classesCanSkip,
  classesNeeded,
  meetsRule,
  nextExamFor,
  percentText,
  remainingLectures,
} from '@/lib/attendance';
import type { SubjectAttendance } from '@/lib/erp/normalize';
import { useErpData } from '@/lib/erp/store';

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const t = useTheme();
  const btn = (text: string, d: number) => (
    <Pressable onPress={() => onChange(Math.max(0, value + d))} hitSlop={8}
      style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: t.primary,
        alignItems: 'center', justifyContent: 'center' }}>
      <T color={t.primary} style={{ fontWeight: '700', fontSize: 18 }}>{text}</T>
    </Pressable>
  );
  return (
    <View style={{ alignItems: 'center', gap: Spacing.one }}>
      <T kind="label">{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        {btn('−', -1)}
        <T kind="heading" style={{ minWidth: 28, textAlign: 'center' }}>{value}</T>
        {btn('+', 1)}
      </View>
    </View>
  );
}

function SubjectCard({ s }: { s: SubjectAttendance }) {
  const t = useTheme();
  const { snapshot } = useErpData();
  const [attend, setAttend] = useState(0);
  const [skip, setSkip] = useState(0);
  const ok = meetsRule(s.attended, s.total);
  const a2 = s.attended + attend;
  const t2 = s.total + attend + skip;
  const exam = nextExamFor(s.code, snapshot.exams);
  const left = exam ? remainingLectures(s.code, s.name, exam.date, snapshot.timetable, snapshot.holidays) : null;

  return (
    <Card style={!ok ? { borderColor: t.danger } : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.two }}>
        <View style={{ flex: 1 }}>
          <T kind="heading">{s.name}</T>
          {!!s.code && <T kind="small">{s.code}</T>}
        </View>
        <T kind="heading" color={ok ? t.success : t.danger}>{percentText(s.attended, s.total)}</T>
      </View>
      <T kind="small">Attended {s.attended} of {s.total}</T>
      {ok ? (
        <Pill text={`Can skip ${classesCanSkip(s.attended, s.total)} in a row`} color={t.success} />
      ) : (
        <Pill text={`Attend the next ${classesNeeded(s.attended, s.total)} to reach 75%`} color={t.danger} />
      )}
      {exam && left != null && (
        <T kind="small">
          About {left} lecture{left === 1 ? '' : 's'} left before the exam on{' '}
          {new Date(`${exam.date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          {' '}(timetable minus holidays)
        </T>
      )}

      <View style={{ borderTopWidth: 1, borderTopColor: t.border, paddingTop: Spacing.two, gap: Spacing.two }}>
        <T kind="label">What if…</T>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          <Stepper label="I attend" value={attend} onChange={setAttend} />
          <Stepper label="I skip" value={skip} onChange={setSkip} />
        </View>
        {(attend > 0 || skip > 0) && (
          <T style={{ textAlign: 'center' }} color={meetsRule(a2, t2) ? t.success : t.danger}>
            {a2} of {t2} → {percentText(a2, t2)} {meetsRule(a2, t2) ? '(at or above 75%)' : '(below 75%)'}
          </T>
        )}
      </View>
    </Card>
  );
}

export default function AttendanceScreen() {
  const { snapshot: s, syncing, refresh } = useErpData();
  const a = s.attendance;
  const subjects = a?.subjects ?? [];

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleBanner />
      <SessionExpired />
      {a && (
        <Card>
          <T kind="label">Overall</T>
          <T kind="title">{a.totalLectures ? percentText(a.present, a.totalLectures) : 'No lectures yet'}</T>
          <T kind="small">
            {a.present} present of {a.totalLectures}
            {a.from && a.to ? ` · ${a.from} to ${a.to}` : ''}
          </T>
          <Receipt source="attendance" />
        </Card>
      )}
      {!a && <Empty text="Attendance hasn't been synced yet. Pull down to refresh." />}
      {a && subjects.length === 0 && (
        <Empty text="The ERP has no per-subject attendance for this semester yet." />
      )}
      {subjects.map((x) => (
        <SubjectCard key={x.code || x.name} s={x} />
      ))}
      <T kind="small">
        Percentages are rounded down, so 74.99% is never shown as 75%. All numbers are computed on this phone from
        your ERP records.
      </T>
    </Screen>
  );
}
