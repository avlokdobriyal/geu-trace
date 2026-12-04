import { GradeCard } from '@/components/grade-card';
import { BookOpenCheck } from 'lucide-react-native';
import { View } from 'react-native';

import { Card, Empty, ErrorText, Screen, Section, T, useLoad } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import type { Assignment, GradeRecord } from '@/lib/types';

export default function MyGrades() {
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const [grades, assignments] = await Promise.all([api.myGrades(), api.assignments()]);
    return { grades, assignments };
  });

  const byAssignment = new Map<string, GradeRecord[]>();
  for (const g of data?.grades ?? []) {
    byAssignment.set(g.assignment_id, [...(byAssignment.get(g.assignment_id) ?? []), g]);
  }
  const titleOf = (id: string): Assignment | undefined => data?.assignments.find((a) => a.assignment_id === id);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ErrorText error={error} />
      {data && byAssignment.size === 0 && (
        <Card><Empty icon={BookOpenCheck} text="Marks appear here once your teacher releases them" /></Card>
      )}
      {[...byAssignment.entries()].map(([aid, records]) => {
        const a = titleOf(aid);
        const got = records.reduce((s, r) => s + r.grade.marks, 0);
        const max = records.reduce((s, r) => s + r.grade.max_marks, 0);
        return (
          <Section key={aid} title={a?.title ?? 'Assignment'}
            action={<T tabular style={{ fontWeight: '600' }}>{got}<T kind="small"> / {max}</T></T>}>
            <View style={{ gap: Spacing.two }}>
              {records.map((r) => (
                <GradeCard key={r.grade.question_id} record={r}
                  question={a?.scheme.find((q) => q.question_id === r.grade.question_id)} />
              ))}
            </View>
          </Section>
        );
      })}
    </Screen>
  );
}
