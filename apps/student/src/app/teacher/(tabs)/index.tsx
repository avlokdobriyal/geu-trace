import { router } from 'expo-router';
import { ClipboardList, Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, Card, Empty, ErrorText, Pill, Press, Screen, Skeleton, T, useLoad } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';

function due(iso: string) {
  const d = new Date(iso);
  const days = Math.round((d.getTime() - Date.now()) / 86400000);
  const when = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (days < 0) return `Closed ${when}`;
  if (days === 0) return 'Due today';
  return `Due ${when}`;
}

export default function TeacherAssignments() {
  const t = useTheme();
  const { data, error, refreshing, refresh } = useLoad(async () => {
    const assignments = await api.assignments();
    const subs = await Promise.all(assignments.map((a) => api.submissions(a.assignment_id)));
    return { assignments, subs };
  });

  return (
    <Screen
      title="Assignments"
      right={
        <Press onPress={() => router.push('/teacher/new')} accessibilityLabel="New assignment"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.primary, borderRadius: Radius.pill,
            paddingHorizontal: 14, height: 36 }}>
          <Plus size={18} color={t.onPrimary} strokeWidth={2} />
          <T kind="label" color={t.onPrimary} style={{ fontWeight: '600' }}>New</T>
        </Press>
      }
      refreshing={refreshing}
      onRefresh={refresh}>
      <ErrorText error={error} />
      {!data ? (
        <View style={{ gap: Spacing.two }}>
          <Skeleton height={104} radius={16} />
          <Skeleton height={104} radius={16} />
        </View>
      ) : data.assignments.length === 0 ? (
        <Card>
          <Empty icon={ClipboardList} text="No assignments yet. Create one and the class sees it right away."
            action={<Button title="New assignment" onPress={() => router.push('/teacher/new')} />} />
        </Card>
      ) : (
        data.assignments.map((a, i) => {
          const subs = data.subs[i];
          const toReview = subs.filter((s) => s.status === 'graded' && !s.approved).length;
          const released = subs.filter((s) => s.approved).length;
          return (
            <Card key={a.assignment_id} onPress={() => router.push(`/teacher/assignment/${a.assignment_id}`)}>
              <View style={{ gap: 2 }}>
                <T kind="heading">{a.title}</T>
                <T kind="small">
                  {a.course_code}, section {a.targets.map((s) => s.section).join(' and ')}. {due(a.deadline)}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing.four, alignItems: 'center' }}>
                <View>
                  <T kind="heading" tabular>{subs.length}</T>
                  <T kind="caption">submitted</T>
                </View>
                <View>
                  <T kind="heading" tabular color={toReview ? t.danger : t.text}>{toReview}</T>
                  <T kind="caption">to review</T>
                </View>
                <View>
                  <T kind="heading" tabular>{released}</T>
                  <T kind="caption">released</T>
                </View>
                <View style={{ flex: 1 }} />
                {toReview > 0 && <Pill text="Needs you" color={t.danger} />}
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}
