import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { FlagList } from '@/components/grade-card';
import { PageView } from '@/components/page-view';
import { Button, Card, ErrorText, Pill, Screen, StatusPill, T, useLoad } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import type { Assignment, GradeRecord, Submission } from '@/lib/types';

interface Data {
  sub: Submission;
  grades: GradeRecord[];
  assignment: Assignment;
}

function confidenceColor(c: number, t: ReturnType<typeof useTheme>) {
  return c < 0.5 ? t.danger : c < 0.8 ? t.warning : t.success;
}

export default function Review() {
  const t = useTheme();
  const { sid } = useLocalSearchParams<{ sid: string }>();
  // Only the teacher's edits are stored; unedited questions show the current mark.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [showText, setShowText] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, refreshing, refresh, reload } = useLoad<Data>(
    async () => {
      const sub = await api.submission(sid);
      const [grades, assignment] = await Promise.all([api.grades(sid), api.assignment(sub.assignment_id)]);
      return { sub, grades, assignment };
    },
    (d) => (d && (d.sub.status === 'received' || d.sub.status === 'grading') ? 4000 : null),
  );

  if (!data) {
    return (
      <Screen>
        <ErrorText error={error} />
      </Screen>
    );
  }
  const { sub, grades, assignment } = data;
  const approved = grades.length > 0 && grades.every((r) => r.status === 'approved');
  const marks: Record<string, string> = Object.fromEntries(
    grades.map((r) => [r.grade.question_id, edits[r.grade.question_id] ?? String(r.grade.marks)]),
  );
  const setMarks = (update: (m: Record<string, string>) => Record<string, string>) =>
    setEdits((e) => ({ ...e, ...update(marks) }));
  const parsed = grades.map((r) => ({ r, value: Number(marks[r.grade.question_id]) }));
  const invalid = parsed.find(({ r, value }) => !(value >= 0 && value <= r.grade.max_marks));
  const total = parsed.reduce((s, { value }) => s + (Number.isFinite(value) ? value : 0), 0);
  const max = grades.reduce((s, r) => s + r.grade.max_marks, 0);
  const lowConfidenceFirst = [...grades].sort((a, b) => a.grade.confidence - b.grade.confidence);

  const approve = async () => {
    if (invalid) return setActionError(`${invalid.r.grade.question_id}: marks must be between 0 and ${invalid.r.grade.max_marks}.`);
    setBusy(true);
    setActionError(null);
    try {
      const edits = parsed
        .filter(({ r, value }) => value !== r.grade.marks)
        .map(({ r, value }) => ({ question_id: r.grade.question_id, marks: value }));
      await api.approve(sid, edits);
      router.back();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const regrade = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api.regrade(sid);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: assignment.title }} />
      <Card>
        <StatusPill status={sub.status} approved={approved} />
        {sub.engine && <T kind="small">Graded by {sub.engine} · {sub.mode === 'crop' ? 'per-question regions' : 'whole pages'}</T>}
        {sub.error && <T color={t.danger}>{sub.error}</T>}
        {sub.status === 'failed' && <Button title="Try grading again" onPress={regrade} loading={busy} />}
      </Card>

      {sub.status === 'graded' && (
        <>
          <T kind="label">Questions · least confident first</T>
          {lowConfidenceFirst.map((r) => {
            const g = r.grade;
            const q = assignment.scheme.find((x) => x.question_id === g.question_id);
            const edited = Number(marks[g.question_id]) !== r.engine_marks;
            return (
              <Card key={g.question_id} style={selected === g.question_id ? { borderColor: t.accent, borderWidth: 2 } : undefined}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <T kind="heading">{g.question_id}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.one }}>
                    <TextInput
                      editable={!approved}
                      value={marks[g.question_id] ?? ''}
                      onChangeText={(v) => setMarks((m) => ({ ...m, [g.question_id]: v }))}
                      keyboardType="decimal-pad"
                      style={{
                        minWidth: 56,
                        textAlign: 'center',
                        fontSize: 18,
                        fontWeight: '700',
                        color: t.accent,
                        borderWidth: 1,
                        borderColor: edited ? t.accent : t.border,
                        borderRadius: 8,
                        paddingVertical: 4,
                      }}
                    />
                    <T kind="heading">/ {g.max_marks}</T>
                  </View>
                </View>
                {q && <T kind="small">{q.question_text}</T>}
                <View style={{ flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' }}>
                  <Pill text={`Confidence ${Math.round(g.confidence * 100)}%`} color={confidenceColor(g.confidence, t)} />
                  {!g.answer_found && <Pill text="No answer found" color={t.danger} />}
                  {edited && <Pill text={`Engine said ${r.engine_marks}`} color={t.primary} />}
                </View>
                <FlagList flags={g.flags} />
                <T>{g.justification}</T>
                {!!g.evidence_quote && (
                  <View style={{ borderLeftWidth: 3, borderLeftColor: t.accent, paddingLeft: Spacing.two }}>
                    <T kind="label">Evidence from the answer</T>
                    <T style={{ fontStyle: 'italic' }}>“{g.evidence_quote}”</T>
                  </View>
                )}
                <View style={{ flexDirection: 'row', gap: Spacing.three }}>
                  <Pressable onPress={() => setSelected(selected === g.question_id ? null : g.question_id)}>
                    <T kind="small" color={t.primary} style={{ fontWeight: '700' }}>
                      {selected === g.question_id ? 'Hide on page' : 'Show on page'}
                    </T>
                  </Pressable>
                  {!!g.transcription && (
                    <Pressable onPress={() => setShowText((s) => ({ ...s, [g.question_id]: !s[g.question_id] }))}>
                      <T kind="small" color={t.primary} style={{ fontWeight: '700' }}>
                        {showText[g.question_id] ? 'Hide what was read' : 'What the engine read'}
                      </T>
                    </Pressable>
                  )}
                </View>
                {showText[g.question_id] && <T kind="small">{g.transcription}</T>}
              </Card>
            );
          })}

          <Card style={{ borderColor: t.accent }}>
            <T kind="heading">
              Total {total} / {max}
            </T>
            {approved ? (
              <T kind="small">Approved. The student can now see these marks.</T>
            ) : (
              <>
                <T kind="small">
                  Nothing is shown to the student until you approve. Any mark you change is recorded next to the
                  engine&apos;s original mark.
                </T>
                <Button title="Approve and release" kind="accent" onPress={approve} loading={busy} disabled={!!invalid} />
              </>
            )}
            <ErrorText error={actionError} />
          </Card>

          <T kind="label">Script</T>
          {Array.from({ length: sub.page_count }, (_, i) => i + 1).map((p) => (
            <PageView
              key={p}
              sid={sid}
              page={p}
              regions={(sub.regions ?? []).filter((r) => r.page_number === p)}
              selected={selected}
            />
          ))}
        </>
      )}
      <ErrorText error={error} />
    </Screen>
  );
}
