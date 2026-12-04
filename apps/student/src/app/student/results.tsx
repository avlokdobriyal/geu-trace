import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { DocRow, useDocuments } from '@/components/doc-row';
import { Receipt, SampleTag } from '@/components/erp-ui';
import { SgpaChart } from '@/components/sgpa-chart';
import { Bar, Card, Empty, ErrorText, List, Press, Row, Screen, Section, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';

export default function ResultsScreen() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh } = useErpData();
  const results = [...s.results].sort((a, b) => b.semester - a.semester);
  const latest = results[0];
  const semesters = [...new Set(s.marks.map((m) => m.semester))].sort((a, b) => b - a);
  const [sem, setSem] = useState<number | null>(semesters[0] ?? null);
  const rows = s.marks.filter((m) => m.semester === sem);
  const docs = useDocuments();
  const [sheetSem, setSheetSem] = useState<number | null>(latest?.semester ?? null);

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleTag />
      {results.length === 0 ? (
        <Card><Empty text="No results synced yet" /></Card>
      ) : (
        <Card>
          <View style={{ gap: 2 }}>
            <T kind="label">Semester {latest.semester} SGPA</T>
            <T kind="display" tabular>{latest.sgpa != null ? latest.sgpa.toFixed(2) : '—'}</T>
            <T kind="small">{latest.result ? `${latest.result}, ` : ''}{latest.marks} marks</T>
          </View>
          <SgpaChart results={s.results} />
          <Receipt source="results" />
        </Card>
      )}

      {results.length > 0 && (
        <Section title="Every semester">
          <List>
            {results.map((r) => (
              <Row key={r.semester} title={`Semester ${r.semester}`}
                subtitle={r.backs && r.backs !== '0' ? `${r.backs} back paper` : r.marks}
                value={r.sgpa != null ? r.sgpa.toFixed(2) : '—'} />
            ))}
          </List>
        </Section>
      )}

      {results.length > 0 && (
        <Section title="Marksheets">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two }}>
            {results.map((r) => r.semester).sort((a, b) => b - a).map((x) => (
              <Press key={x} onPress={() => setSheetSem(x)}
                style={{ paddingHorizontal: 14, height: 36, borderRadius: Radius.pill, justifyContent: 'center',
                  backgroundColor: x === sheetSem ? t.primary : t.surface, borderWidth: x === sheetSem ? 0 : 0.5, borderColor: t.border }}>
                <T kind="label" color={x === sheetSem ? t.onPrimary : t.textSecondary}>Sem {x}</T>
              </Press>
            ))}
          </ScrollView>
          {sheetSem != null && (
            <List>
              <DocRow title={`Semester ${sheetSem} marksheet`} subtitle="Marks, from the ERP" busy={docs.busy === `m${sheetSem}`}
                onPress={() => docs.open(`m${sheetSem}`, { kind: 'marksheet', semester: sheetSem })} />
              <DocRow title={`Semester ${sheetSem} grade card`} subtitle="Grades and SGPA, from the ERP" busy={docs.busy === `g${sheetSem}`}
                onPress={() => docs.open(`g${sheetSem}`, { kind: 'marksheet', semester: sheetSem, grade: true })} />
            </List>
          )}
          <ErrorText error={docs.error} />
        </Section>
      )}

      <Section title="Sessional marks">
        {semesters.length === 0 ? (
          <Card><Empty text="No sessional marks synced yet" /></Card>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.two }}>
              {semesters.map((x) => (
                <Press key={x} onPress={() => setSem(x)}
                  style={{ paddingHorizontal: 14, height: 36, borderRadius: Radius.pill, justifyContent: 'center',
                    backgroundColor: x === sem ? t.primary : t.surface, borderWidth: x === sem ? 0 : 0.5, borderColor: t.border }}>
                  <T kind="label" color={x === sem ? t.onPrimary : t.textSecondary}>Sem {x}</T>
                </Press>
              ))}
            </ScrollView>
            <List>
              {rows.map((m, i) => (
                <Row key={i} title={m.subject} numberOfLines={2}
                  subtitle={m.marks != null && m.maxMarks ? (
                    <View style={{ paddingTop: 6 }}><Bar value={m.marks / m.maxMarks} threshold={null} height={4}
                      color={t.textSecondary} /></View>
                  ) : m.code}
                  value={m.marks != null ? `${m.marks}${m.maxMarks != null ? ` / ${m.maxMarks}` : ''}` : '—'} />
              ))}
            </List>
            <Receipt source="marks" />
          </>
        )}
      </Section>
    </Screen>
  );
}
