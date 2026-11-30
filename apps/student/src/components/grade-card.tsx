import { View } from 'react-native';

import { Card, Pill, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { FLAG_LABELS, type GradeRecord, type QuestionScheme } from '@/lib/types';

/** One graded question, as a student sees it after approval. */
export function GradeCard({ record, question }: { record: GradeRecord; question?: QuestionScheme }) {
  const t = useTheme();
  const g = record.grade;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T kind="heading">{g.question_id}</T>
        <T kind="heading" color={t.accent}>
          {g.marks} / {g.max_marks}
        </T>
      </View>
      {question && <T kind="small">{question.question_text}</T>}
      <T>{g.justification}</T>
      {!!g.evidence_quote && (
        <View style={{ borderLeftWidth: 3, borderLeftColor: t.accent, paddingLeft: Spacing.two }}>
          <T kind="label">From your answer</T>
          <T style={{ fontStyle: 'italic' }}>“{g.evidence_quote}”</T>
        </View>
      )}
      {record.engine_marks !== g.marks && <Pill text="Adjusted by your teacher" color={t.primary} />}
    </Card>
  );
}

export function FlagList({ flags }: { flags: string[] }) {
  const t = useTheme();
  if (!flags.length) return null;
  return (
    <View style={{ gap: Spacing.one }}>
      {flags.map((f) => (
        <T key={f} kind="small" color={t.warning}>
          ⚠ {FLAG_LABELS[f] ?? f}
        </T>
      ))}
    </View>
  );
}
