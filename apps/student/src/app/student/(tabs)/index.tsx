import { router } from 'expo-router';
import { FileText, MessageCircle } from 'lucide-react-native';
import { View, type ViewStyle } from 'react-native';

import { SampleTag, SessionExpired, ago } from '@/components/erp-ui';
import { IdCard } from '@/components/id-card';
import { Bar, Button, Card, List, Press, Row, Screen, Section, Skeleton, T, TextLink, useLoad } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { classesCanSkip, classesNeeded, meetsRule } from '@/lib/attendance';
import { SOURCE_LABEL, useErpData, type Source } from '@/lib/erp/store';
import { capital, daysUntil, examAhead, inDays, shortDay } from '@/lib/format';
import { rupees } from '@/lib/money';
import { useSession } from '@/lib/session';

const pct1 = (a: number, t: number) => `${(Math.floor((a * 1000) / t) / 10).toFixed(1)}%`;

/** One of the four things that need you. */
function Tile({ label, value, sub, color, onPress, children, style }: {
  label: string; value: string; sub?: string; color?: string; onPress: () => void; children?: React.ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel={`${label}: ${value}`} outerStyle={{ flex: 1 }}
      style={[{ flex: 1, backgroundColor: t.surface, borderRadius: Radius.card, borderWidth: 0.5, borderColor: t.border,
        padding: Spacing.three, gap: 6, minHeight: 112 }, style]}>
      <T kind="label">{label}</T>
      <T kind="heading" tabular color={color} style={{ fontSize: 24, lineHeight: 28 }} numberOfLines={1}>{value}</T>
      {children}
      {sub ? <T kind="caption" numberOfLines={2}>{sub}</T> : null}
    </Press>
  );
}

export default function Home() {
  const t = useTheme();
  const { snapshot: s, syncing, errors, refresh } = useErpData();
  const session = useSession();
  const p = s.profile;

  const work = useLoad(async () => {
    const assignments = await api.assignments();
    const mine = await Promise.all(assignments.map((a) => api.submissions(a.assignment_id)));
    const now = Date.now();
    return assignments
      .map((a, i) => ({ a, submitted: mine[i].length > 0 }))
      .filter((x) => !x.submitted && new Date(x.a.deadline).getTime() > now)
      .sort((x, y) => x.a.deadline.localeCompare(y.a.deadline));
  });

  const subj = s.attendance?.subjects ?? [];
  const attended = subj.length ? subj.reduce((n, x) => n + x.attended, 0) : (s.attendance?.present ?? 0);
  const held = subj.length ? subj.reduce((n, x) => n + x.total, 0) : (s.attendance?.totalLectures ?? 0);
  const ok = meetsRule(attended, held);

  const nextExam = [...s.exams].filter((e) => examAhead(e)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const fees = s.fees;
  const notices = [...s.notices].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 3);
  const failed = (Object.keys(errors) as Source[]).filter((k) => errors[k]);
  const due = work.data;

  return (
    <Screen safeTop refreshing={syncing} onRefresh={() => { refresh(true); work.refresh(); }} gap={Spacing.three + Spacing.one}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.two }}>
        <T kind="label">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</T>
        <SampleTag />
      </View>

      <SessionExpired />

      {p ? <IdCard profile={p} onPress={() => router.push('/student/profile')} />
        : !session.mode ? (
          // Test accounts have no ERP profile, so there is no ID card leading to Profile: sign out here.
          <Card style={{ gap: Spacing.two }}>
            <T kind="label">Signed in as {session.user?.name ?? 'a test account'}</T>
            <T kind="caption">Test account: no ERP records.</T>
            <Button title="Sign out" kind="secondary"
              onPress={async () => { await session.signOut(); router.replace('/'); }} />
          </Card>
        ) : <Skeleton height={190} radius={18} />}

      <Press onPress={() => router.push('/student/ask')} accessibilityLabel="Ask a question"
        style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, height: 52, borderRadius: 26,
          backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, paddingHorizontal: Spacing.three + 2 }}>
        <MessageCircle size={20} color={t.text} strokeWidth={1.75} />
        <T color={t.muted} style={{ flex: 1 }} numberOfLines={1}>Ask about attendance, fees, exams…</T>
      </Press>

      <View style={{ gap: Spacing.three - Spacing.one }}>
        <View style={{ flexDirection: 'row', gap: Spacing.three - Spacing.one }}>
          <Tile
            label="Attendance"
            value={held ? pct1(attended, held) : '—'}
            color={held && !ok ? t.danger : undefined}
            sub={!held ? 'Nothing recorded yet' : ok
              ? `Can miss ${classesCanSkip(attended, held)} more` : `Attend the next ${classesNeeded(attended, held)}`}
            onPress={() => router.push('/student/attendance')}>
            {held > 0 && <Bar value={attended / held} height={5} />}
          </Tile>
          <Tile
            label="Fee due"
            value={!fees ? '—' : fees.balance > 0 ? rupees(fees.balance) : 'Paid'}
            color={fees && fees.balance > 0 ? t.danger : fees ? t.success : undefined}
            sub={!fees ? 'Not synced yet' : fees.balance > 0
              ? (fees.dueDate ? `By ${shortDay(fees.dueDate)}` : 'Pay on the ERP website') : 'Nothing pending'}
            onPress={() => router.push('/student/fees')}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: Spacing.three - Spacing.one }}>
          <Tile
            label="Assignments"
            value={!due ? '—' : due.length ? `${due.length} due` : 'All done'}
            color={due && due.length ? t.text : due ? t.success : undefined}
            sub={!due ? (work.error ? 'Server not reachable' : 'Loading…')
              : due.length ? `Next: ${new Date(due[0].a.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
                : 'Nothing to submit'}
            onPress={() => router.push('/student/assignments')}
          />
          <Tile
            label="Next exam"
            value={nextExam ? new Date(`${nextExam.date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'None'}
            sub={nextExam ? `${capital(inDays(daysUntil(nextExam.date)))}: ${nextExam.name}` : 'No schedule yet'}
            onPress={() => router.push('/student/exams')}
          />
        </View>
      </View>

      <Section title="Important notices" action={<TextLink title="All" onPress={() => router.push('/student/notices')} />}>
        {notices.length === 0 ? (
          <Card><T kind="small">No notices synced yet.</T></Card>
        ) : (
          <List>
            {notices.map((n) => (
              <Row key={n.id} icon={n.hasFile ? FileText : undefined} title={n.subject} numberOfLines={2}
                subtitle={n.date ? shortDay(n.date) : undefined} onPress={() => router.push('/student/notices')} />
            ))}
          </List>
        )}
      </Section>

      <T kind="caption" center>
        {syncing ? 'Refreshing from the ERP…' : `Synced ${ago(s.fetchedAt.attendance ?? s.fetchedAt.menu)}. Pull down to refresh.`}
        {failed.length > 0 && `\nCouldn't refresh ${failed.map((f) => SOURCE_LABEL[f].toLowerCase()).join(', ')}; showing saved data.`}
      </T>
    </Screen>
  );
}
