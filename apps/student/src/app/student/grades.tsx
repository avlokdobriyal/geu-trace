import { GradeCard } from '@/components/grade-card';
import { Empty, ErrorText, Screen, T, useLoad } from '@/components/ui';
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
      {data && byAssignment.size === 0 && <Empty text="No approved marks yet." />}
      {[...byAssignment.entries()].map(([aid, records]) => {
        const a = titleOf(aid);
        const got = records.reduce((s, r) => s + r.grade.marks, 0);
        const max = records.reduce((s, r) => s + r.grade.max_marks, 0);
        return [
          <T key={`${aid}-h`} kind="heading">
            {a?.title ?? 'Assignment'} · {got} / {max}
          </T>,
          ...records.map((r) => (
            <GradeCard key={`${aid}-${r.grade.question_id}`} record={r}
              question={a?.scheme.find((q) => q.question_id === r.grade.question_id)} />
          )),
        ];
      })}
    </Screen>
  );
}
