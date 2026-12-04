import { router } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { View } from 'react-native';

import { Card, Empty, ErrorText, Pill, Screen, Skeleton, T, TextLink, useLoad } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

function due(iso: string): { text: string; closed: boolean; soon: boolean } {
  const d = new Date(iso);
  const hours = (d.getTime() - Date.now()) / 3600000;
  const when = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  if (hours < 0) return { text: `Closed ${when}`, closed: true, soon: false };
  if (hours < 24) return { text: 'Due today', closed: false, soon: true };
  return { text: `Due ${when}`, closed: false, soon: hours < 72 };
}

export default function StudentAssignments() {
  const t = useTheme();
  const { data, error, refreshing, refresh } = useLoad(api.assignments);

  return (
    <Screen
      title="Assignments"
      right={
        <TextLink title="Marks" onPress={() => router.push('/student/grades')} />
      }
      refreshing={refreshing}
      onRefresh={refresh}>
      <ErrorText error={error} />
      {!data ? (
        <View style={{ gap: Spacing.two }}>
          <Skeleton height={96} radius={16} />
          <Skeleton height={96} radius={16} />
        </View>
      ) : data.length === 0 ? (
        <Card><Empty icon={FileText} text="Nothing set for your section yet. New assignments appear here." /></Card>
      ) : (
        data.map((a) => {
          const d = due(a.deadline);
          const marks = a.scheme.reduce((s, q) => s + q.max_marks, 0);
          return (
            <Card key={a.assignment_id} onPress={() => router.push(`/student/assignment/${a.assignment_id}`)}>
              <View style={{ gap: 2 }}>
                <T kind="heading">{a.title}</T>
                <T kind="small">
                  {a.course_code}, {a.scheme.length} {a.scheme.length === 1 ? 'question' : 'questions'}, {marks} marks
                </T>
              </View>
              <Pill text={d.text} color={d.closed ? t.muted : d.soon ? t.danger : t.primary} />
            </Card>
          );
        })
      )}
    </Screen>
  );
}
