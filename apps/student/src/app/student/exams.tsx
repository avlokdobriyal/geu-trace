import { View } from 'react-native';

import { DocRow, useDocuments } from '@/components/doc-row';
import { Receipt, SampleTag } from '@/components/erp-ui';
import { Card, Empty, ErrorText, List, Row, Screen, Section, T, useLoad } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { call } from '@/lib/erp/client';
import { useErpData } from '@/lib/erp/store';
import { rupees } from '@/lib/money';
import type { Exam } from '@/lib/erp/normalize';
import { daysUntil, examTime, inDays, roomText, sentence, todayIso } from '@/lib/format';

function DateBlock({ iso, dim }: { iso: string; dim?: boolean }) {
  const t = useTheme();
  const d = new Date(`${iso}T00:00:00`);
  return (
    <View style={{ width: 48, height: 52, borderRadius: Radius.control, backgroundColor: dim ? t.sunken : t.primarySoft,
      alignItems: 'center', justifyContent: 'center' }}>
      <T kind="caption" color={dim ? t.muted : t.primary}>{d.toLocaleDateString('en-GB', { month: 'short' })}</T>
      <T kind="heading" tabular color={dim ? t.muted : t.primary}>{d.getDate()}</T>
    </View>
  );
}

function ExamRow({ e, past }: { e: Exam; past?: boolean }) {
  const when = new Date(`${e.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });
  const parts = [e.timing ? examTime(e.timing) : null, e.room ? roomText(e.room) : null].filter(Boolean).join('. ');
  return (
    <Row
      title={<T color={past ? undefined : undefined} style={{ fontWeight: '500' }}>{e.name}</T>}
      subtitle={past ? `${when}, ${parts}` : `${when}, ${inDays(daysUntil(e.date))}${parts ? `. ${parts}` : ''}`}
      right={<DateBlock iso={e.date} dim={past} />}
    />
  );
}

interface AdmitStatus { IsEligible?: boolean; Reason?: string; Message?: string; Balance?: number }

/** Asks the ERP whether the admit card can be issued, then offers the official PDF. */
function AdmitCard({ semester }: { semester: number }) {
  const t = useTheme();
  const { mode } = useErpData();
  const docs = useDocuments();
  const status = useLoad<AdmitStatus>(async () => (mode === 'erp' && semester
    ? call<AdmitStatus>('/Student/AdmitCard_GetReportData',
      { RegID: 0, UserLoginID: 0, ExamType: 1, YearSem: String(semester), BackSettingID: 0, MarksType: 2 })
    : { IsEligible: true }));
  const st = status.data;
  return (
    <Section title="Admit card">
      {!st ? (
        <Card><T kind="small">{status.error ?? 'Checking with the ERP…'}</T></Card>
      ) : st.IsEligible ? (
        <List>
          <DocRow title={`Download admit card, semester ${semester}`} subtitle="The official copy from the ERP"
            busy={docs.busy === 'admit'} onPress={() => docs.open('admit', { kind: 'admit-card', semester })} />
        </List>
      ) : (
        <Card tone="danger">
          <T style={{ fontWeight: '600' }} color={t.danger}>Not issued yet</T>
          <T kind="small">{st.Message || st.Reason || 'The ERP has not released your admit card.'}</T>
          {st.Balance ? <T kind="small">Fee balance on the ERP: {rupees(st.Balance)}</T> : null}
        </Card>
      )}
      <ErrorText error={docs.error} />
    </Section>
  );
}

export default function ExamsScreen() {
  const { snapshot: s, syncing, refresh } = useErpData();
  const today = todayIso();
  const exams = [...s.exams].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = exams.filter((e) => e.date >= today);
  const past = exams.filter((e) => e.date < today).reverse();
  const kind = upcoming[0]?.schedule ? sentence(upcoming[0].schedule) : null;

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleTag />
      <AdmitCard semester={s.profile?.semester ?? 0} />
      {exams.length === 0 ? (
        <Card><Empty text="No exam schedule published yet" /></Card>
      ) : (
        <>
          {upcoming.length > 0 && (
            <Section title={kind ?? 'Upcoming'}>
              <T kind="small">Date, time and your room (the ERP&apos;s seating arrangement).</T>
              <List>{upcoming.map((e, i) => <ExamRow key={i} e={e} />)}</List>
            </Section>
          )}
          {past.length > 0 && (
            <Section title="Done">
              <List>{past.map((e, i) => <ExamRow key={i} e={e} past />)}</List>
            </Section>
          )}
          <Receipt source="exams" />
        </>
      )}
    </Screen>
  );
}
