import { router } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { View } from 'react-native';

import { Card, Empty, ErrorText, List, Pill, Row, Screen, Section, Skeleton, T, useLoad } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

/** Scripts the engine has graded and no teacher has approved yet, least confident first. */
export default function ReviewQueue() {
  const t = useTheme();
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const [assignments, queue] = await Promise.all([api.assignments(), api.reviewQueue()]);
    const subs = (await Promise.all(assignments.map((a) => api.submissions(a.assignment_id)))).flat();
    const title = Object.fromEntries(assignments.map((a) => [a.assignment_id, a.title]));
    const lowest: Record<string, number> = {};
    const flagged: Record<string, number> = {};
    for (const r of queue) {
      lowest[r.submission_id] = Math.min(lowest[r.submission_id] ?? 1, r.grade.confidence);
      flagged[r.submission_id] = (flagged[r.submission_id] ?? 0) + (r.grade.flags.length ? 1 : 0);
    }
    const pending = subs
      .filter((s) => s.status === 'graded' && !s.approved)
      .map((s) => ({ ...s, title: title[s.assignment_id], confidence: lowest[s.submission_id] ?? 1,
        flags: flagged[s.submission_id] ?? 0 }))
      .sort((a, b) => a.confidence - b.confidence);
    return { pending };
  });

  return (
    <Screen title="Review" subtitle="Nothing reaches a student until you approve it" refreshing={refreshing} onRefresh={refresh}>
      <ErrorText error={error} />
      {!data ? (
        <Skeleton height={180} radius={16} />
      ) : data.pending.length === 0 ? (
        <Card><Empty icon={CircleCheck} text="All caught up. New scripts appear here once they are graded." /></Card>
      ) : (
        <Section title={`${data.pending.length} waiting`}>
          <T kind="small">Least confident first, so the scripts that need you most are at the top.</T>
          <List>
            {data.pending.map((s) => (
              <Row
                key={s.submission_id}
                title={s.student_name}
                subtitle={s.title}
                onPress={() => router.push(`/teacher/review/${s.submission_id}`)}
                value={
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <T tabular style={{ fontWeight: '500' }}>{s.total_marks} / {s.max_marks}</T>
                    {s.confidence < 0.7 ? (
                      <Pill text={`${Math.round(s.confidence * 100)}% sure`} color={t.warning} />
                    ) : s.flags > 0 ? (
                      <Pill text="Check flags" color={t.warning} />
                    ) : null}
                  </View>
                }
              />
            ))}
          </List>
        </Section>
      )}
    </Screen>
  );
}
