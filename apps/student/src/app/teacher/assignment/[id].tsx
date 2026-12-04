import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Empty, ErrorText, Field, List, Pill, Row, Screen, Section, Skeleton, StatusPill, T, useLoad } from '@/components/ui';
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
        <T kind="heading" style={{ flex: 1 }}>{p.student_a} and {p.student_b}</T>
        <T kind="heading" color={color}>{Math.round(p.score * 100)}%</T>
      </View>
      <Pill text={p.identical_file ? 'Identical file uploaded' : p.level === 'high' ? 'Very similar' : 'Similar'}
        color={color} />
      {p.questions.map((q) => (
        <View key={q.question_id} style={{ gap: 4 }}>
          <T kind="small" style={{ fontWeight: '700' }}>
            {q.question_id}: {Math.round(q.score * 100)}% of the shorter answer matches
          </T>
          {q.passages.map((x, i) => (
            <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: color, paddingLeft: Spacing.two }}>
              <T kind="small">“{x}”</T>
            </View>
          ))}
        </View>
      ))}
      <List>
        <Row title={`${p.student_a}'s script`} onPress={() => router.push(`/teacher/review/${p.submission_a}`)} />
        <Row title={`${p.student_b}'s script`} onPress={() => router.push(`/teacher/review/${p.submission_b}`)} />
      </List>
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
      {q.key_points_drafted && <Pill text="Drafted by AI, please check" color={t.warning} />}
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
        {!error && <Skeleton height={200} radius={16} />}
      </Screen>
    );
  }
  const { assignment: a, subs, similar } = data;
  const gradedCount = subs.filter((s) => s.status === 'graded').length;
  const due = new Date(a.deadline).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit' });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: a.course_code }} />
      <View style={{ gap: Spacing.two }}>
        <T kind="title">{a.title}</T>
        <T kind="small">
          Section {a.targets.map((s) => s.section).join(' and ')}, {a.targets[0]?.programme} semester {a.targets[0]?.semester}.
          Due {due}.
        </T>
      </View>

      <Section title={`Submissions${subs.length ? ` (${subs.length})` : ''}`}>
        {subs.length === 0 ? (
          <Card><Empty text="No submissions yet. Scripts appear here as students upload them." /></Card>
        ) : (
          <List>
            {subs.map((s) => (
              <Row
                key={s.submission_id}
                title={s.student_name}
                subtitle={<View style={{ paddingTop: 4 }}><StatusPill status={s.status} approved={s.approved} /></View>}
                value={s.total_marks != null && s.status === 'graded'
                  ? `${s.total_marks} / ${s.max_marks}` : undefined}
                onPress={s.status === 'graded' || s.status === 'failed'
                  ? () => router.push(`/teacher/review/${s.submission_id}`) : undefined}
              />
            ))}
          </List>
        )}
      </Section>

      <Section title="Copy check">
        {gradedCount < 2 ? (
          <Card><Empty text="Runs once at least two scripts are graded" /></Card>
        ) : similar.length === 0 ? (
          <Card><T kind="small">No suspiciously similar answers among {gradedCount} graded scripts.</T></Card>
        ) : (
          <>
            <T kind="small">
              Text from the question, the key points and phrasing most of the class used is not counted. A match is a
              reason to look, not a verdict.
            </T>
            {similar.map((p) => (
              <CopyPairCard key={`${p.submission_a}:${p.submission_b}`} p={p} />
            ))}
          </>
        )}
      </Section>

      <Section title="Marking scheme">
        {a.scheme.map((q) => (
          <SchemeCard key={q.question_id} assignmentId={a.assignment_id} q={q}
            graded={subs.some((x) => x.status === 'graded')} onSaved={refresh} />
        ))}
      </Section>
      <ErrorText error={error} />
    </Screen>
  );
}
