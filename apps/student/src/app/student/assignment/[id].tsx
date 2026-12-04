import * as DocumentPicker from 'expo-document-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Upload } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { GradeCard } from '@/components/grade-card';
import { StepTrack } from '@/components/step-track';
import { Button, Card, ErrorText, List, Pill, Row, Screen, Section, Skeleton, T, formatDate, haptic, useLoad } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import type { Assignment, GradeRecord, SubmissionSummary } from '@/lib/types';

interface Data {
  assignment: Assignment;
  mine: SubmissionSummary | null;
  grades: GradeRecord[];
}

export default function StudentAssignment() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const { data, error, refreshing, refresh, reload } = useLoad<Data>(
    async () => {
      const [assignment, subs] = await Promise.all([api.assignment(id), api.submissions(id)]);
      const mine = subs[0] ?? null;
      const grades = mine?.approved ? await api.grades(mine.submission_id) : [];
      return { assignment, mine, grades };
    },
    // Poll while the script is still being graded.
    (d) => (d?.mine && (d.mine.status === 'received' || d.mine.status === 'grading') ? 4000 : null),
  );

  if (!data) {
    return (
      <Screen>
        <ErrorText error={error} />
        {!error && <Skeleton height={200} radius={16} />}
      </Screen>
    );
  }
  const { assignment: a, mine, grades } = data;
  const open = new Date(a.deadline) > new Date();
  const total = a.scheme.reduce((s, q) => s + q.max_marks, 0);
  const step = !mine ? -1 : mine.approved ? 3 : mine.status === 'graded' ? 2 : mine.status === 'failed' ? 1 : 1;

  const pickAndUpload = async () => {
    setUploadError(null);
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    setUploading(true);
    try {
      await api.upload(a.assignment_id, res.assets[0]);
      haptic.success();
      await reload();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const dueText = new Date(a.deadline).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit' });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: a.course_code }} />
      <View style={{ gap: Spacing.two }}>
        <T kind="title">{a.title}</T>
        <Pill text={`${open ? 'Due' : 'Closed'} ${dueText}`} color={open ? t.primary : t.muted} />
      </View>

      <Section title={`${a.scheme.length} ${a.scheme.length === 1 ? 'question' : 'questions'}, ${total} marks`}>
        <List>
          {a.scheme.map((q) => (
            <Row key={q.question_id} title={<T>{q.question_text}</T>} numberOfLines={6}
              subtitle={<T kind="caption">{q.question_id}</T>}
              value={<T kind="small" tabular>{q.max_marks}</T>} />
          ))}
        </List>
      </Section>

      {mine && (
        <Section title="Your submission">
          <Card>
            <StepTrack steps={['Submitted', mine.status === 'failed' ? 'Couldn’t read' : 'Graded', 'Released']}
              current={Math.min(step, 2) + (step === 3 ? 1 : 0)} failed={mine.status === 'failed'} />
            <T kind="small">
              {mine.status === 'received' || mine.status === 'grading'
                ? 'Reading your handwriting and marking it. This takes about a minute.'
                : mine.status === 'failed'
                  ? 'The script could not be graded. Your teacher can retry it, or upload a clearer scan.'
                  : mine.approved
                    ? 'Your teacher checked every mark and released them.'
                    : 'Your teacher checks every mark before you can see it.'}
            </T>
            {mine.approved && mine.total_marks != null && (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two }}>
                <T kind="display" tabular>{mine.total_marks}</T>
                <T kind="small" tabular>out of {mine.max_marks}</T>
              </View>
            )}
            <T kind="caption">
              Submitted {formatDate(mine.submitted_at)}, {mine.page_count} {mine.page_count === 1 ? 'page' : 'pages'}
            </T>
          </Card>
        </Section>
      )}

      {grades.length > 0 && (
        <Section title="Marks">
          {grades.map((r) => (
            <GradeCard key={r.grade.question_id} record={r}
              question={a.scheme.find((q) => q.question_id === r.grade.question_id)} />
          ))}
        </Section>
      )}

      {open && (
        <Section title={mine ? 'Replace your submission' : 'Submit'}>
          <Card>
            <T kind="small">
              One PDF with all your handwritten answers. Write the question number next to each answer and scan in good
              light. Answers that can&apos;t be read may lose marks, as in an exam.
            </T>
            <Button title={mine ? 'Upload a new PDF' : 'Choose PDF'} icon={Upload} onPress={pickAndUpload} loading={uploading} />
            <ErrorText error={uploadError} />
          </Card>
        </Section>
      )}
      <ErrorText error={error} />
    </Screen>
  );
}
