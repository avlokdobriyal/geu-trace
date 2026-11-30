import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { SampleBanner, ago } from '@/components/erp-ui';
import { Button, Card, ErrorText, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { toQAContext } from '@/lib/erp/qa-context';
import { useErpData } from '@/lib/erp/store';
import type { AgentAnswer } from '@/lib/types';

const INTENT_LABEL: Record<string, string> = {
  attendance_status: 'attendance check',
  attendance_skip: 'what if I skip',
  attendance_after: 'what if I attend / skip',
  attendance_needed: 'classes needed for 75%',
  sgpa: 'SGPA',
  subject_marks: 'subject marks',
  next_exam: 'exam date',
  unknown: 'not something I can answer',
};

const SOURCE_NAME: Record<string, string> = {
  'erp:attendance': 'Attendance',
  'erp:timetable': 'Timetable',
  'erp:exams': 'Exam schedule',
  'erp:results': 'Results',
  'erp:marks': 'Sessional marks',
  'erp:holidays': 'Holiday list',
};

interface Turn { question: string; answer?: AgentAnswer; error?: string }

export default function Ask() {
  const t = useTheme();
  const { snapshot, mode } = useErpData();
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);

  const subjects = snapshot.attendance?.subjects ?? [];
  const suggestions = [
    subjects[0] ? `Can I skip 2 ${subjects[0].name} classes?` : 'What is my attendance?',
    'How many classes do I need for 75% overall?',
    'What was my SGPA in semester 5?',
    'When is my next exam?',
  ];

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    setBusy(true);
    setQuestion('');
    setTurns((ts) => [{ question: text }, ...ts]);
    try {
      const answer = await api.ask(text, toQAContext(snapshot));
      setTurns((ts) => ts.map((x, i) => (i === 0 ? { ...x, answer } : x)));
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      setTurns((ts) => ts.map((x, i) => (i === 0 ? { ...x, error } : x)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <SampleBanner />
      <T kind="small">
        Answers come from your own records{mode === 'sample' ? ' (sample)' : ' on the ERP'}. The AI only works out what
        you are asking; every number is calculated from the records and shows where it came from.
      </T>
      <View style={{ gap: Spacing.two }}>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          placeholder="e.g. can I bunk 3 BI classes?"
          placeholderTextColor={t.textSecondary}
          onSubmitEditing={() => ask(question)}
          returnKeyType="send"
          style={{ borderWidth: 1, borderColor: t.border, borderRadius: 12, padding: 12, fontSize: 16,
            color: t.text, backgroundColor: t.backgroundElement }}
        />
        <Button title="Ask" onPress={() => ask(question)} loading={busy} disabled={!question.trim()} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
        {suggestions.map((s) => (
          <Pressable key={s} onPress={() => ask(s)} disabled={busy}
            style={{ borderWidth: 1, borderColor: t.primary, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <T kind="small" color={t.primary}>{s}</T>
          </Pressable>
        ))}
      </View>

      {turns.map((turn, i) => (
        <Card key={turns.length - i}>
          <T kind="small" style={{ fontWeight: '700' }}>{turn.question}</T>
          {!turn.answer && !turn.error && <T kind="small">Thinking…</T>}
          <ErrorText error={turn.error ?? null} />
          {turn.answer && (
            <>
              <T>{turn.answer.answer}</T>
              <T kind="small">Understood as: {INTENT_LABEL[turn.answer.intent] ?? turn.answer.intent}</T>
              {turn.answer.citations.length > 0 && (
                <View style={{ borderLeftWidth: 3, borderLeftColor: t.primary, paddingLeft: Spacing.two, gap: 2 }}>
                  {turn.answer.citations.map((c, j) => (
                    <T key={j} kind="small">
                      ↳ {mode === 'sample' ? 'Sample' : 'ERP'} · {SOURCE_NAME[c.source] ?? c.source}
                      {c.excerpt ? `: ${c.excerpt}` : ''} · synced {ago(c.fetched_at)}
                    </T>
                  ))}
                </View>
              )}
            </>
          )}
        </Card>
      ))}
    </Screen>
  );
}
