import { router } from 'expo-router';
import { View } from 'react-native';

import { Receipt, SampleBanner, SessionExpired, ago } from '@/components/erp-ui';
import { Button, Card, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { classesNeeded, percentText, meetsRule } from '@/lib/attendance';
import { SOURCE_LABEL, useErpData, type Source } from '@/lib/erp/store';
import { useSession } from '@/lib/session';

function Tile({ title, value, sub, onPress, color }: {
  title: string; value: string; sub?: string; onPress: () => void; color?: string;
}) {
  return (
    <Card onPress={onPress} style={{ flex: 1, minWidth: 150 }}>
      <T kind="label">{title}</T>
      <T kind="heading" color={color}>{value}</T>
      {!!sub && <T kind="small" numberOfLines={2}>{sub}</T>}
    </Card>
  );
}

export default function StudentHome() {
  const t = useTheme();
  const { user, signOut } = useSession();
  const { snapshot: s, syncing, errors, refresh } = useErpData();
  const p = s.profile;

  const att = s.attendance;
  const subj = att?.subjects ?? [];
  const attended = subj.length ? subj.reduce((n, x) => n + x.attended, 0) : (att?.present ?? 0);
  const held = subj.length ? subj.reduce((n, x) => n + x.total, 0) : (att?.totalLectures ?? 0);
  const short = subj.filter((x) => !meetsRule(x.attended, x.total));

  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const today = s.timetable?.days.find((d) => d.day.toLowerCase() === todayName.toLowerCase());
  const todayIso = new Date().toISOString().slice(0, 10);
  const nextExam = [...s.exams].filter((e) => e.date >= todayIso).sort((a, b) => a.date.localeCompare(b.date))[0];
  const latest = [...s.results].sort((a, b) => b.semester - a.semester)[0];
  const failed = (Object.keys(errors) as Source[]).filter((k) => errors[k]);

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleBanner />
      <SessionExpired />
      <View style={{ gap: Spacing.one }}>
        <T kind="title">{p?.name ?? user?.name}</T>
        {p && (
          <T kind="small">
            {p.programme} · Semester {p.semester} · Section {p.section} · {p.studentId}
          </T>
        )}
        <T kind="small">
          {syncing ? 'Refreshing…' : `Synced ${ago(s.fetchedAt.attendance ?? s.fetchedAt.menu)} · pull down to refresh`}
        </T>
        {failed.length > 0 && (
          <T kind="small" color={t.warning}>
            Couldn&apos;t refresh {failed.map((f) => SOURCE_LABEL[f]).join(', ')}; showing saved data.
          </T>
        )}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
        <Tile
          title="Attendance"
          value={held ? percentText(attended, held) : 'No lectures yet'}
          sub={short.length ? `Short in ${short.map((x) => x.code || x.name).join(', ')}` :
            held ? 'Above 75% everywhere' : 'Nothing recorded this semester'}
          color={held && !meetsRule(attended, held) ? t.danger : undefined}
          onPress={() => router.push('/student/attendance')}
        />
        <Tile
          title="Today"
          value={today?.periods.length ? `${today.periods.length} class${today.periods.length > 1 ? 'es' : ''}` : 'No classes'}
          sub={today?.periods.map((x) => x.name).join(', ')}
          onPress={() => router.push('/student/timetable')}
        />
        <Tile
          title="Results"
          value={latest?.sgpa != null ? `SGPA ${latest.sgpa.toFixed(2)}` : '—'}
          sub={latest ? `Semester ${latest.semester}` : undefined}
          onPress={() => router.push('/student/results')}
        />
        <Tile
          title="Next exam"
          value={nextExam ? new Date(`${nextExam.date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'None'}
          sub={nextExam?.name}
          onPress={() => router.push('/student/exams')}
        />
      </View>

      {short.length > 0 && (
        <Card style={{ borderColor: t.danger }}>
          <T kind="heading" color={t.danger}>Below 75%</T>
          {short.map((x) => (
            <T key={x.code || x.name}>
              {x.name}: {percentText(x.attended, x.total)} · attend the next {classesNeeded(x.attended, x.total)} to recover
            </T>
          ))}
          <Receipt source="attendance" />
        </Card>
      )}

      <Button title="Ask about my attendance, marks or exams" onPress={() => router.push('/student/ask')} />
      <Button title="Assignments" kind="secondary" onPress={() => router.push('/student/assignments')} />
      <Button title={`Notices (${s.notices.length})`} kind="secondary" onPress={() => router.push('/student/notices')} />
      <Button
        title="Sign out"
        kind="secondary"
        onPress={async () => {
          await signOut();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
