import * as DocumentPicker from 'expo-document-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GradeCard } from '@/components/grade-card';
import { Button, Card, ErrorText, Screen, StatusPill, T, formatDate, useLoad } from '@/components/ui';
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
      </Screen>
    );
  }
  const { assignment: a, mine, grades } = data;
  const open = new Date(a.deadline) > new Date();
  const total = a.scheme.reduce((s, q) => s + q.max_marks, 0);

  const pickAndUpload = async () => {
    setUploadError(null);
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    setUploading(true);
    try {
      await api.upload(a.assignment_id, res.assets[0]);
      await reload();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: a.course_code }} />
      <View style={{ gap: Spacing.one }}>
        <T kind="title">{a.title}</T>
        <T kind="small" color={open ? t.textSecondary : t.danger}>
          {open ? 'Due' : 'Closed'} {formatDate(a.deadline)} · {total} marks
        </T>
      </View>

      <T kind="label">Questions</T>
      {a.scheme.map((q) => (
        <Card key={q.question_id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T kind="heading">{q.question_id}</T>
            <T kind="small">{q.max_marks} marks</T>
          </View>
          <T>{q.question_text}</T>
        </Card>
      ))}

      <T kind="label">Your submission</T>
      {mine ? (
        <Card>
          <StatusPill status={mine.status} approved={mine.approved} />
          <T kind="small">
            Submitted {formatDate(mine.submitted_at)} · {mine.page_count} page{mine.page_count === 1 ? '' : 's'}
          </T>
          {mine.approved && mine.total_marks != null && (
            <T kind="heading" color={t.accent}>
              Total: {mine.total_marks} / {mine.max_marks}
            </T>
          )}
          {!mine.approved && mine.status === 'graded' && (
            <T kind="small">Your teacher reviews every mark before you can see it.</T>
          )}
        </Card>
      ) : (
        <T kind="small">Not submitted yet.</T>
      )}

      {open && (
        <Card>
          <T kind="heading">{mine ? 'Replace your submission' : 'Submit your answers'}</T>
          <T kind="small">
            Upload one PDF with all your handwritten answers. Label every answer with its question number
            (Q1, Q2 …), answer in order, and scan clearly. Answers that cannot be read may lose marks, just
            like in an exam.
          </T>
          <Button title="Choose PDF and upload" onPress={pickAndUpload} loading={uploading} />
          <ErrorText error={uploadError} />
        </Card>
      )}

      {grades.length > 0 && <T kind="label">Marks</T>}
      {grades.map((r) => (
        <GradeCard key={r.grade.question_id} record={r}
          question={a.scheme.find((q) => q.question_id === r.grade.question_id)} />
      ))}
      <ErrorText error={error} />
    </Screen>
  );
}
