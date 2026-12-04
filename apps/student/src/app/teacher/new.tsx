import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Button, Card, ErrorText, Field, Press, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Section } from '@/lib/types';

interface QDraft {
  text: string;
  maxMarks: string;
  keyPoints: string;
  topics: string;
  partial: boolean;
  strictness: number;
}

const blank = (): QDraft => ({ text: '', maxMarks: '5', keyPoints: '', topics: '', partial: true, strictness: 0.5 });
const DEADLINES = [
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
];
const STRICTNESS = [
  { label: 'Lenient', value: 0.2 },
  { label: 'Normal', value: 0.5 },
  { label: 'Strict', value: 0.8 },
];
const key = (s: Section) => `${s.programme}|${s.semester}|${s.section}`;

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Press onPress={onPress}
      style={{ paddingHorizontal: 14, height: 38, borderRadius: Radius.pill, justifyContent: 'center',
        backgroundColor: on ? t.primary : t.surface, borderWidth: on ? 0 : 0.5, borderColor: t.border }}>
      <T kind="label" color={on ? t.onPrimary : t.textSecondary}>{label}</T>
    </Press>
  );
}

export default function NewAssignment() {
  const t = useTheme();
  const { user } = useSession();
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [targets, setTargets] = useState<Set<string>>(new Set());
  const [days, setDays] = useState(3);
  const [questions, setQuestions] = useState<QDraft[]>([blank()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setQ = (i: number, patch: Partial<QDraft>) =>
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  const save = async () => {
    setError(null);
    const sections = (user?.sections ?? []).filter((s) => targets.has(key(s)));
    if (!title.trim() || !course.trim()) return setError('Give the assignment a title and course code.');
    if (!sections.length) return setError('Choose at least one section.');
    const scheme = questions.map((q, i) => ({
      question_id: `Q${i + 1}`,
      question_text: q.text.trim(),
      max_marks: Number(q.maxMarks),
      key_points: q.keyPoints.split('\n').map((s) => s.trim()).filter(Boolean),
      topics: q.topics.split(',').map((s) => s.trim()).filter(Boolean),
      partial_marks: q.partial,
      strictness: q.strictness,
    }));
    const bad = scheme.find((q) => !q.question_text || !(q.max_marks > 0));
    if (bad) return setError(`${bad.question_id} needs question text and marks above 0.`);
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + days);
    deadline.setHours(23, 59, 0, 0);
    setSaving(true);
    try {
      const a = await api.createAssignment({
        title: title.trim(),
        course_code: course.trim(),
        targets: sections,
        deadline: deadline.toISOString(),
        scheme,
      });
      router.replace(`/teacher/assignment/${a.assignment_id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Assignment 3: Deadlocks" />
      <Field label="Course code" value={course} onChangeText={setCourse} placeholder="e.g. TCS-704" autoCapitalize="characters" />

      <T kind="label">Sections</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
        {user?.sections.map((s) => (
          <Chip
            key={key(s)}
            label={`Section ${s.section}, sem ${s.semester}`}
            on={targets.has(key(s))}
            onPress={() =>
              setTargets((cur) => {
                const next = new Set(cur);
                if (next.has(key(s))) next.delete(key(s));
                else next.add(key(s));
                return next;
              })
            }
          />
        ))}
      </View>

      <T kind="label">Due at 11:59 pm in</T>
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        {DEADLINES.map((d) => (
          <Chip key={d.days} label={d.label} on={days === d.days} onPress={() => setDays(d.days)} />
        ))}
      </View>

      <T kind="heading" style={{ paddingTop: Spacing.two }}>Questions</T>
      {questions.map((q, i) => (
        <Card key={i}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T kind="heading">Q{i + 1}</T>
            {questions.length > 1 && (
              <Pressable onPress={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>
                <T kind="small" color={t.danger}>Remove</T>
              </Pressable>
            )}
          </View>
          <Field label="Question" value={q.text} onChangeText={(v) => setQ(i, { text: v })} multiline />
          <Field label="Maximum marks" value={q.maxMarks} onChangeText={(v) => setQ(i, { maxMarks: v })} keyboardType="decimal-pad" />
          <Field
            label="Key points / model answer (one per line)"
            value={q.keyPoints}
            onChangeText={(v) => setQ(i, { keyPoints: v })}
            placeholder="Optional: leave empty and GEU Trace drafts them"
            multiline
          />
          <Field label="Topics (comma separated)" value={q.topics} onChangeText={(v) => setQ(i, { topics: v })} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T>Partial marks</T>
            <Switch value={q.partial} onValueChange={(v) => setQ(i, { partial: v })}
              trackColor={{ true: t.primary, false: t.track }} thumbColor="#FFFFFF" />
          </View>
          <View style={{ flexDirection: 'row', gap: Spacing.two }}>
            {STRICTNESS.map((s) => (
              <Chip key={s.label} label={s.label} on={q.strictness === s.value} onPress={() => setQ(i, { strictness: s.value })} />
            ))}
          </View>
        </Card>
      ))}
      <Button title="Add question" kind="secondary" onPress={() => setQuestions((qs) => [...qs, blank()])} />
      <ErrorText error={error} />
      <Button title="Publish assignment" onPress={save} loading={saving} />
      {saving && questions.some((q) => !q.keyPoints.trim()) && (
        <T kind="small">Drafting key points for the questions you left empty. This can take up to a minute.</T>
      )}
    </Screen>
  );
}
