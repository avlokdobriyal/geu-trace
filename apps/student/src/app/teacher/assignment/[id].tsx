import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Empty, ErrorText, Field, Pill, Screen, StatusPill, T, formatDate, useLoad } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import type { QuestionScheme, SimilarityPair } from '@/lib/types';

/** One flagged pair. Shows what matches so the teacher can judge; nothing happens automatically. */
function CopyPairCard({ p }: { p: SimilarityPair }) {
  const t = useTheme();
  const color = p.level === 'high' ? t.danger : t.warning;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two }}>
        <T kind="heading" style={{ flex: 1 }}>{p.student_a} ↔ {p.student_b}</T>
        <T kind="heading" color={color}>{Math.round(p.score * 100)}%</T>
      </View>
      <Pill text={p.identical_file ? 'Identical file uploaded' : p.level === 'high' ? 'Very similar' : 'Similar'}
        color={color} />
      {p.questions.map((q) => (
        <View key={q.question_id} style={{ gap: 4 }}>
          <T kind="small" style={{ fontWeight: '700' }}>
            {q.question_id} · {Math.round(q.score * 100)}% of the shorter answer matches
          </T>
          {q.passages.map((x, i) => (
            <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: color, paddingLeft: Spacing.two }}>
              <T kind="small" style={{ fontStyle: 'italic' }}>“{x}”</T>
            </View>
          ))}
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <View style={{ flex: 1 }}>
          <Button title={`Open ${p.student_a}`} kind="secondary"
            onPress={() => router.push(`/teacher/review/${p.submission_a}`)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title={`Open ${p.student_b}`} kind="secondary"
            onPress={() => router.push(`/teacher/review/${p.submission_b}`)} />
        </View>
      </View>
    </Card>
  );
}

/** One question of the marking scheme. AI-drafted key points can be confirmed or edited here. */
function SchemeCard({ assignmentId, q, graded, onSaved }: {
  assignmentId: string; q: QuestionScheme; graded: boolean; onSaved: () => void;
}) {
  const t = useTheme();
  const [draft, setDraft] = useState<string | null>(null); // non-null while editing
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (points: string[]) => {
    setSaving(true);
    setError(null);
    try {
      await api.setKeyPoints(assignmentId, q.question_id, points);
      setDraft(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T kind="heading">{q.question_id}</T>
        <T kind="small">{q.max_marks} marks{q.partial_marks ? '' : ' · no partial'}</T>
      </View>
      <T>{q.question_text}</T>
      {q.key_points_drafted && <Pill text="Key points drafted by AI · please check" color={t.warning} />}
      {draft === null ? (
        <>
          {q.key_points.length === 0 && (
            <T kind="small">No key points: each script is graded on the question alone.</T>
          )}
          {q.key_points.map((k, i) => (
            <T key={i} kind="small">• {k}</T>
          ))}
          <View style={{ flexDirection: 'row', gap: Spacing.two }}>
            {q.key_points_drafted && (
              <View style={{ flex: 1 }}>
                <Button title="Looks right" onPress={() => save(q.key_points)} loading={saving} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Button title={q.key_points.length ? 'Edit' : 'Add key points'} kind="secondary"
                onPress={() => setDraft(q.key_points.join('\n'))} disabled={saving} />
            </View>
          </View>
        </>
      ) : (
        <>
          <Field label="Key points (one per line)" value={draft} onChangeText={setDraft} multiline />
          <View style={{ flexDirection: 'row', gap: Spacing.two }}>
            <View style={{ flex: 1 }}>
              <Button title="Save" loading={saving}
                disabled={!draft.trim()}
                onPress={() => save(draft.split('\n').map((x) => x.trim()).filter(Boolean))} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" kind="secondary" onPress={() => setDraft(null)} disabled={saving} />
            </View>
          </View>
        </>
      )}
      {graded && draft !== null && (
        <T kind="small">Scripts already graded keep their marks. Regrade them to use the new key points.</T>
      )}
      <ErrorText error={error} />
    </Card>
  );
}

export default function TeacherAssignment() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, refresh } = useLoad(
    async () => {
      const [assignment, subs, similar] = await Promise.all([
        api.assignment(id), api.submissions(id), api.similarity(id),
      ]);
      return { assignment, subs, similar };
    },
    (d) => (d?.subs.some((s) => s.status === 'received' || s.status === 'grading') ? 4000 : null),
  );

  if (!data) {
    return (
      <Screen>
        <ErrorText error={error} />
      </Screen>
    );
  }
  const { assignment: a, subs, similar } = data;
  const gradedCount = subs.filter((s) => s.status === 'graded').length;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: a.course_code }} />
      <View style={{ gap: Spacing.one }}>
        <T kind="title">{a.title}</T>
        <T kind="small">
          For {a.targets.map((s) => `${s.programme} S${s.semester} ${s.section}`).join(', ')} · due {formatDate(a.deadline)}
        </T>
      </View>

      <T kind="label">Marking scheme</T>
      {a.scheme.map((q) => (
        <SchemeCard key={q.question_id} assignmentId={a.assignment_id} q={q}
          graded={subs.some((x) => x.status === 'graded')} onSaved={refresh} />
      ))}

      <T kind="label">Copy check</T>
      {gradedCount < 2 ? (
        <Empty text="Runs once at least two scripts are graded." />
      ) : similar.length === 0 ? (
        <Card>
          <T kind="small">No suspiciously similar answers among {gradedCount} graded scripts.</T>
        </Card>
      ) : (
        <>
          <T kind="small">
            {similar.length} pair{similar.length === 1 ? '' : 's'} to look at. Text from the question, the key points
            and phrasing most of the class used is not counted. This is a pointer, not a verdict.
          </T>
          {similar.map((p) => (
            <CopyPairCard key={`${p.submission_a}:${p.submission_b}`} p={p} />
          ))}
        </>
      )}

      <T kind="label">Submissions ({subs.length})</T>
      {subs.length === 0 && <Empty text="No submissions yet." />}
      {subs.map((s) => (
        <Card
          key={s.submission_id}
          onPress={s.status === 'graded' || s.status === 'failed' ? () => router.push(`/teacher/review/${s.submission_id}`) : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T kind="heading">{s.student_name}</T>
            {s.total_marks != null && s.status === 'graded' && (
              <T kind="heading" color={s.approved ? t.success : t.accent}>
                {s.total_marks} / {s.max_marks}
              </T>
            )}
          </View>
          <StatusPill status={s.status} approved={s.approved} />
          <T kind="small">
            {formatDate(s.submitted_at)} · {s.page_count} page{s.page_count === 1 ? '' : 's'}
            {s.engine ? ` · ${s.engine}` : ''}
          </T>
          {s.error && <T kind="small" color={t.danger}>{s.error}</T>}
        </Card>
      ))}
      <ErrorText error={error} />
    </Screen>
  );
}
