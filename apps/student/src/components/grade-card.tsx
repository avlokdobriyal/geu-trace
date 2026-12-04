import { TriangleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { Card, Pill, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { FLAG_LABELS, type GradeRecord, type QuestionScheme } from '@/lib/types';

/** The student's own words that a mark rests on. */
export function Evidence({ quote, label = 'From your answer' }: { quote: string; label?: string }) {
  const t = useTheme();
  return (
    <View style={{ borderLeftWidth: 2, borderLeftColor: t.primary, paddingLeft: Spacing.three - Spacing.one, gap: 2 }}>
      <T kind="caption">{label}</T>
      <T>“{quote}”</T>
    </View>
  );
}

/** One graded question, as a student sees it after approval. */
export function GradeCard({ record, question }: { record: GradeRecord; question?: QuestionScheme }) {
  const t = useTheme();
  const g = record.grade;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.three }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T kind="label">{g.question_id}</T>
          {question && <T kind="small">{question.question_text}</T>}
        </View>
        <T kind="title" tabular>{g.marks}<T kind="small"> / {g.max_marks}</T></T>
      </View>
      <T>{g.justification}</T>
      {!!g.evidence_quote && <Evidence quote={g.evidence_quote} />}
      {record.engine_marks !== g.marks && <Pill text="Adjusted by your teacher" color={t.primary} />}
    </Card>
  );
}

export function FlagList({ flags }: { flags: string[] }) {
  const t = useTheme();
  if (!flags.length) return null;
  return (
    <View style={{ gap: Spacing.two }}>
      {flags.map((f) => (
        <View key={f} style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
          <TriangleAlert size={16} color={t.warning} strokeWidth={1.75} style={{ marginTop: 1 }} />
          <T kind="small" color={t.warning} style={{ flex: 1 }}>{FLAG_LABELS[f] ?? f}</T>
        </View>
      ))}
    </View>
  );
}
