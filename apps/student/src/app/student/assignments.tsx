import { router } from 'expo-router';

import { Button, Card, Empty, ErrorText, Screen, T, formatDate, useLoad } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

export default function StudentAssignments() {
  const t = useTheme();
  const { data, error, refreshing, refresh } = useLoad(api.assignments);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Button title="My marks" kind="secondary" onPress={() => router.push('/student/grades')} />
      <T kind="label">Assignments for your section</T>
      <ErrorText error={error} />
      {data?.length === 0 && <Empty text="No assignments yet." />}
      {data?.map((a) => {
        const overdue = new Date(a.deadline) < new Date();
        return (
          <Card key={a.assignment_id} onPress={() => router.push(`/student/assignment/${a.assignment_id}`)}>
            <T kind="heading">{a.title}</T>
            <T kind="small">
              {a.course_code} · {a.scheme.length} question{a.scheme.length === 1 ? '' : 's'} ·{' '}
              {a.scheme.reduce((s, q) => s + q.max_marks, 0)} marks
            </T>
            <T kind="small" color={overdue ? t.danger : t.textSecondary}>
              {overdue ? 'Closed' : 'Due'} {formatDate(a.deadline)}
            </T>
          </Card>
        );
      })}
    </Screen>
  );
}
