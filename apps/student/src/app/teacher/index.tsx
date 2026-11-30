import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Empty, ErrorText, Screen, T, formatDate, useLoad } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';

export default function TeacherHome() {
  const t = useTheme();
  const { user, signOut } = useSession();
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const [assignments, queue] = await Promise.all([api.assignments(), api.reviewQueue()]);
    const counts = await Promise.all(assignments.map((a) => api.submissions(a.assignment_id)));
    return { assignments, queue, counts };
  });

  const pendingScripts = new Set(data?.queue.map((r) => r.submission_id)).size;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: Spacing.one }}>
        <T kind="heading">{user?.name}</T>
        <T kind="small">
          Teaches {user?.sections.map((s) => `${s.programme} S${s.semester} ${s.section}`).join(', ')}
        </T>
      </View>

      <Card style={{ borderColor: pendingScripts ? t.accent : t.border }}>
        <T kind="label">Waiting for your review</T>
        <T kind="title" color={pendingScripts ? t.accent : t.text}>{pendingScripts}</T>
        <T kind="small">
          script{pendingScripts === 1 ? '' : 's'} graded by the engine. No mark reaches a student until you approve it.
        </T>
      </Card>

      <Button title="New assignment" onPress={() => router.push('/teacher/new')} />

      <T kind="label">Your assignments</T>
      <ErrorText error={error} />
      {data?.assignments.length === 0 && <Empty text="No assignments yet. Create one above." />}
      {data?.assignments.map((a, i) => {
        const subs = data.counts[i];
        const pending = subs.filter((s) => s.status === 'graded' && !s.approved).length;
        return (
          <Card key={a.assignment_id} onPress={() => router.push(`/teacher/assignment/${a.assignment_id}`)}>
            <T kind="heading">{a.title}</T>
            <T kind="small">
              {a.course_code} · for {a.targets.map((s) => s.section).join(', ')} · due {formatDate(a.deadline)}
            </T>
            <T kind="small" color={pending ? t.accent : t.textSecondary}>
              {subs.length} submitted · {pending} to review · {subs.filter((s) => s.approved).length} approved
            </T>
          </Card>
        );
      })}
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
