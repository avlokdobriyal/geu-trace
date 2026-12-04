import { ArrowUp, ChevronDown, Database } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { SampleTag, ago } from '@/components/erp-ui';
import { Press, Skeleton, T, haptic } from '@/components/ui';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { toQAContext } from '@/lib/erp/qa-context';
import { useErpData } from '@/lib/erp/store';
import type { AgentAnswer } from '@/lib/types';

const SOURCE_NAME: Record<string, string> = {
  'erp:attendance': 'Attendance',
  'erp:timetable': 'Timetable',
  'erp:exams': 'Exam schedule',
  'erp:results': 'Results',
  'erp:marks': 'Sessional marks',
  'erp:holidays': 'Holiday list',
  'erp:fees': 'Fee balance',
};

interface Turn { id: number; question: string; answer?: AgentAnswer; error?: string }

function Sources({ answer }: { answer: AgentAnswer }) {
  const t = useTheme();
  const { mode } = useErpData();
  const [open, setOpen] = useState(false);
  if (!answer.citations.length) return null;
  return (
    <View style={{ gap: Spacing.two }}>
      <Press onPress={() => setOpen((o) => !o)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Database size={14} color={t.textSecondary} strokeWidth={1.75} />
        <T kind="caption" color={t.textSecondary}>
          {answer.citations.length} {answer.citations.length === 1 ? 'source' : 'sources'} from{' '}
          {mode === 'sample' ? 'sample data' : 'your ERP records'}
        </T>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <ChevronDown size={14} color={t.textSecondary} strokeWidth={1.75} />
        </View>
      </Press>
      {open && answer.citations.map((c, j) => (
        <View key={j} style={{ borderLeftWidth: 2, borderLeftColor: t.border, paddingLeft: Spacing.two + 2, gap: 2 }}>
          <T kind="small" style={{ fontWeight: '500' }}>{SOURCE_NAME[c.source] ?? c.source}</T>
          {c.excerpt ? <T kind="small">{c.excerpt}</T> : null}
          <T kind="caption">Synced {ago(c.fetched_at)}</T>
        </View>
      ))}
    </View>
  );
}

export default function Ask() {
  const t = useTheme();
  const { snapshot } = useErpData();
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // The screen sits under the navigator's header (status bar + bar), so the keyboard offset is that height.
  const headerHeight = useSafeAreaInsets().top + (Platform.OS === 'ios' ? 44 : 64);
  const nextId = useRef(1);

  const subjects = snapshot.attendance?.subjects ?? [];
  const suggestions = [
    subjects[0] ? `Can I skip 2 ${subjects[0].name} classes?` : 'What is my attendance?',
    'How many classes do I need for 75% overall?',
    'What was my SGPA in semester 5?',
    'When is my next exam?',
    'Kitni fees baaki hai?',
  ];

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    haptic.press();
    const id = nextId.current++;
    setBusy(true);
    setQuestion('');
    setTurns((ts) => [...ts, { id, question: text }]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const answer = await api.ask(text, toQAContext(snapshot));
      setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, answer } : x)));
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, error } : x)));
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: t.background }}>
      {/* The message box rides on top of the keyboard on both platforms; the chat stays above it. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={headerHeight}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: Spacing.three + Spacing.one, gap: Spacing.four, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          <View style={{ gap: Spacing.two }}>
            <SampleTag />
            <T kind="small">
              Ask in your own words, in English or Hinglish. The numbers are worked out from your records, never guessed.
            </T>
          </View>

          {turns.length === 0 && (
            <View style={{ gap: Spacing.two }}>
              <T kind="label">Try</T>
              {suggestions.map((s) => (
                <Press key={s} onPress={() => ask(s)} disabled={busy}
                  style={{ backgroundColor: t.surface, borderRadius: Radius.control + 2, borderWidth: 0.5, borderColor: t.border,
                    paddingHorizontal: Spacing.three, paddingVertical: 12 }}>
                  <T>{s}</T>
                </Press>
              ))}
            </View>
          )}

          {turns.map((turn) => (
            <Animated.View key={turn.id} entering={FadeInDown.duration(220)} style={{ gap: Spacing.two }}>
              <View style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: t.primary, borderRadius: 18,
                borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
                <T color={t.onPrimary}>{turn.question}</T>
              </View>
              <View style={{ alignSelf: 'flex-start', maxWidth: '92%', backgroundColor: t.surface, borderRadius: 18,
                borderBottomLeftRadius: 6, borderWidth: 0.5, borderColor: t.border, padding: 14, gap: Spacing.three }}>
                {!turn.answer && !turn.error && (
                  <View style={{ gap: 8, width: 220 }}>
                    <Skeleton height={12} />
                    <Skeleton height={12} width="70%" />
                  </View>
                )}
                {turn.error && <T color={t.danger}>{turn.error}</T>}
                {turn.answer && (
                  <>
                    <T>{turn.answer.answer}</T>
                    <Sources answer={turn.answer} />
                  </>
                )}
              </View>
            </Animated.View>
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two, paddingHorizontal: Spacing.three,
          paddingVertical: Spacing.two, borderTopWidth: 0.5, borderTopColor: t.border, backgroundColor: t.background }}>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            placeholder="Can I bunk 3 BI classes?"
            placeholderTextColor={t.muted}
            onSubmitEditing={() => ask(question)}
            returnKeyType="send"
            submitBehavior="submit"
            multiline
            style={[Type.body, { flex: 1, maxHeight: 120, color: t.text, backgroundColor: t.surface, borderRadius: 22,
              borderWidth: 0.5, borderColor: t.border, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11 }]}
          />
          <Press onPress={question.trim() && !busy ? () => ask(question) : undefined} disabled={!question.trim() || busy}
            accessibilityLabel="Send" haptics={false}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
              backgroundColor: question.trim() && !busy ? t.primary : t.sunken }}>
            <ArrowUp size={20} strokeWidth={2.25} color={question.trim() && !busy ? t.onPrimary : t.muted} />
          </Press>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
