import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Minus, Plus } from 'lucide-react-native';
import { TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Evidence, FlagList } from '@/components/grade-card';
import { PageView } from '@/components/page-view';
import { Button, Card, ErrorText, Pill, Press, Screen, Section, Skeleton, StatusPill, T, TextLink, haptic, useLoad } from '@/components/ui';
import { Radius, Spacing, Type } from '@/constants/theme';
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

/** "gemini:gemini-3.6-flash+gemini-3.5-flash" -> "Gemini 3.6 Flash and Gemini 3.5 Flash" */
function engineName(engine: string): string {
  return engine.replace(/^gemini:/, '').split('+')
    .map((m) => m.split('-').map((w) => (/^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' '))
    .join(' and ');
}

function MarkEditor({ value, max, onChange, disabled, edited }: {
  value: string; max: number; onChange: (v: string) => void; disabled?: boolean; edited?: boolean;
}) {
  const t = useTheme();
  const n = Number(value);
  const bump = (d: number) => {
    const next = Math.min(max, Math.max(0, (Number.isFinite(n) ? n : 0) + d));
    onChange(String(Math.round(next * 2) / 2));
  };
  const btn = (Icon: typeof Plus, d: number, label: string) => (
    <Press onPress={disabled ? undefined : () => bump(d)} accessibilityLabel={label} disabled={disabled}
      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.sunken }}>
      <Icon size={16} color={t.text} strokeWidth={2} />
    </Press>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
      {!disabled && btn(Minus, -0.5, 'Half a mark less')}
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <TextInput editable={!disabled} value={value} onChangeText={onChange} keyboardType="decimal-pad"
          style={[Type.title, { minWidth: 44, textAlign: 'center', color: edited ? t.primary : t.text, padding: 0 }]} />
        <T kind="small" tabular>/ {max}</T>
      </View>
      {!disabled && btn(Plus, 0.5, 'Half a mark more')}
    </View>
  );
}

export default function Review() {
  const t = useTheme();
  const { sid } = useLocalSearchParams<{ sid: string }>();
  // Only the teacher's edits are stored; unedited questions show the current mark.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [onPage, setOnPage] = useState<string | null>(null);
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
        {!error && <Skeleton height={240} radius={16} />}
      </Screen>
    );
  }
  const { sub, grades, assignment } = data;
  const approved = grades.length > 0 && grades.every((r) => r.status === 'approved');
  const marks: Record<string, string> = Object.fromEntries(
    grades.map((r) => [r.grade.question_id, edits[r.grade.question_id] ?? String(r.grade.marks)]),
  );
  const parsed = grades.map((r) => ({ r, value: Number(marks[r.grade.question_id]) }));
  const invalid = parsed.find(({ r, value }) => !(value >= 0 && value <= r.grade.max_marks));
  const total = parsed.reduce((s, { value }) => s + (Number.isFinite(value) ? value : 0), 0);
  const max = grades.reduce((s, r) => s + r.grade.max_marks, 0);
  const lowConfidenceFirst = [...grades].sort((a, b) => a.grade.confidence - b.grade.confidence);
  const changed = parsed.filter(({ r, value }) => value !== r.grade.marks).length;

  const approve = async () => {
    if (invalid) return setActionError(`${invalid.r.grade.question_id}: marks must be between 0 and ${invalid.r.grade.max_marks}`);
    setBusy(true);
    setActionError(null);
    try {
      const edits = parsed
        .filter(({ r, value }) => value !== r.grade.marks)
        .map(({ r, value }) => ({ question_id: r.grade.question_id, marks: value }));
      await api.approve(sid, edits);
      haptic.success();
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

  const showBar = sub.status === 'graded' && !approved;

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <Stack.Screen options={{ title: assignment.title }} />
        <View style={{ gap: Spacing.two }}>
          <StatusPill status={sub.status} approved={approved} />
          {sub.engine && (
            <T kind="small">
              Read by {engineName(sub.engine)}, {sub.mode === 'crop' ? 'one answer at a time' : 'whole pages at once'}
            </T>
          )}
          {sub.error && <ErrorText error={sub.error} />}
          {(sub.status === 'failed' || sub.status === 'graded') && !approved && (
            <TextLink title={sub.status === 'failed' ? 'Try grading again' : 'Grade again'} onPress={regrade} disabled={busy} />
          )}
        </View>

        {sub.status === 'graded' && (
          <>
            <Section title="Questions">
              <T kind="small">Least confident first. Every mark quotes the student&apos;s own words.</T>
              {lowConfidenceFirst.map((r) => {
                const g = r.grade;
                const q = assignment.scheme.find((x) => x.question_id === g.question_id);
                const edited = Number(marks[g.question_id]) !== r.engine_marks;
                const regions = (sub.regions ?? []).filter((x) => x.question_id === g.question_id);
                const page = regions[0]?.page_number ?? g.evidence_page ?? 1;
                return (
                  <Card key={g.question_id}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.three }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <T kind="label">{g.question_id}</T>
                        {q && <T kind="small" numberOfLines={3}>{q.question_text}</T>}
                      </View>
                      <MarkEditor value={marks[g.question_id] ?? ''} max={g.max_marks} disabled={approved} edited={edited}
                        onChange={(v) => setEdits((e) => ({ ...e, [g.question_id]: v }))} />
                    </View>
                    <View style={{ flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' }}>
                      <Pill text={`${Math.round(g.confidence * 100)}% sure`} color={confidenceColor(g.confidence, t)} />
                      {!g.answer_found && <Pill text="No answer found" color={t.danger} />}
                      {edited && <Pill text={`Engine gave ${r.engine_marks}`} color={t.primary} />}
                    </View>
                    <FlagList flags={g.flags} />
                    <T>{g.justification}</T>
                    {!!g.evidence_quote && <Evidence quote={g.evidence_quote} label="From the student's answer" />}
                    <View style={{ flexDirection: 'row', gap: Spacing.four }}>
                      <Press onPress={() => setOnPage(onPage === g.question_id ? null : g.question_id)}>
                        <T kind="label" color={t.primary}>{onPage === g.question_id ? 'Hide page' : 'Show on page'}</T>
                      </Press>
                      {!!g.transcription && (
                        <Press onPress={() => setShowText((s) => ({ ...s, [g.question_id]: !s[g.question_id] }))}>
                          <T kind="label" color={t.primary}>{showText[g.question_id] ? 'Hide reading' : 'What was read'}</T>
                        </Press>
                      )}
                    </View>
                    {showText[g.question_id] && (
                      <Animated.View entering={FadeIn.duration(160)}
                        style={{ backgroundColor: t.sunken, borderRadius: Radius.control, padding: Spacing.three - Spacing.one }}>
                        <T kind="small">{g.transcription}</T>
                      </Animated.View>
                    )}
                    {onPage === g.question_id && (
                      <Animated.View entering={FadeIn.duration(180)}>
                        <PageView sid={sid} page={page} regions={(sub.regions ?? []).filter((x) => x.page_number === page)}
                          size={sub.page_sizes?.[page - 1]}
                          selected={g.question_id} />
                      </Animated.View>
                    )}
                  </Card>
                );
              })}
            </Section>

            {approved && (
              <Card tone="primary">
                <T style={{ fontWeight: '600' }} color={t.primary}>Released. The student can see {total} / {max}.</T>
              </Card>
            )}

            <Section title="Whole script">
              {Array.from({ length: sub.page_count }, (_, i) => i + 1).map((p) => (
                <PageView key={p} sid={sid} page={p} regions={(sub.regions ?? []).filter((r) => r.page_number === p)} size={sub.page_sizes?.[p - 1]}
                  selected={onPage} />
              ))}
            </Section>
          </>
        )}
        <ErrorText error={error} />
      </Screen>

      {showBar && (
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: t.surface, borderTopWidth: 0.5, borderTopColor: t.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.four,
            paddingVertical: Spacing.three - Spacing.one }}>
            <View style={{ flex: 1 }}>
              <T kind="heading" tabular>{total}<T kind="small"> / {max}</T></T>
              <T kind="caption">{changed ? `${changed} changed by you, logged` : 'No changes'}</T>
            </View>
            <View style={{ flex: 1.4 }}>
              <Button title="Approve and release" onPress={approve} loading={busy} disabled={!!invalid} />
            </View>
          </View>
          <View style={{ paddingHorizontal: Spacing.four }}><ErrorText error={actionError} /></View>
        </SafeAreaView>
      )}
    </View>
  );
}
