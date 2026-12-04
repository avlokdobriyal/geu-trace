import { router } from 'expo-router';
import { FileDown, KeyRound, LogOut, RefreshCw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useDocuments } from '@/components/doc-row';
import { SampleTag, ago } from '@/components/erp-ui';
import { CopyValue, IdCard } from '@/components/id-card';
import { Button, Card, ErrorText, List, Row, Screen, Section, Skeleton, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useErpData } from '@/lib/erp/store';
import { sentence } from '@/lib/format';
import { confirmForget, savedAccounts, type SavedAccount } from '@/lib/saved-login';
import { useSession } from '@/lib/session';

/** A label and value; empty values are left out rather than shown as dashes. */
function Detail({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return <Row title={<T kind="small">{label}</T>} value={<T style={{ fontWeight: '500', maxWidth: 220, textAlign: 'right' }}>{value}</T>} />;
}

export default function Profile() {
  const t = useTheme();
  const { signOut } = useSession();
  const { snapshot: s, syncing, refresh, mode } = useErpData();
  const p = s.profile;
  const x = s.extras;
  const docs = useDocuments();
  const [saved, setSaved] = useState<SavedAccount[]>([]);
  useEffect(() => {
    savedAccounts().then(setSaved);
  }, []);
  if (!p) return <Screen><Skeleton height={220} radius={18} /></Screen>;
  const dob = p.dob ? new Date(`${p.dob}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <Screen refreshing={syncing} onRefresh={() => refresh(true)}>
      <SampleTag />
      <IdCard profile={p} />
      <View style={{ gap: Spacing.two }}>
        <Button title="Download ID card" kind="secondary" icon={FileDown} loading={docs.busy === 'id'}
          onPress={() => docs.open('id', { kind: 'id-card' })} />
        <ErrorText error={docs.error} />
      </View>

      <Section title="Numbers offices ask for">
        <Card style={{ gap: Spacing.three }}>
          <View style={{ flexDirection: 'row', gap: Spacing.four }}>
            <View style={{ flex: 1 }}><CopyValue label="Class roll no" value={p.classRollNo} /></View>
            <View style={{ flex: 1 }}><CopyValue label="Section" value={p.section} /></View>
          </View>
          {x?.abcId ? <CopyValue label="ABC ID (Academic Bank of Credits)" value={x.abcId} /> : null}
          <T kind="caption">Tap any number to copy it.</T>
        </Card>
      </Section>

      <Section title="Details">
        <List>
          <Detail label="Programme" value={p.course ? sentence(p.course) : p.programme} />
          <Detail label="Branch" value={p.programme} />
          <Detail label="Semester" value={String(p.semester)} />
          <Detail label="Date of birth" value={dob} />
          <Detail label="Blood group" value={p.bloodGroup} />
          <Detail label="Status" value={p.status ? sentence(p.status) : null} />
          <Detail label="Class coordinator" value={x?.classCoordinator} />
          <Detail label="Mentor" value={p.mentor} />
          <Detail label="Mentor's email" value={p.mentorEmail} />
        </List>
      </Section>

      <Section title="Contact on record">
        <List>
          <Detail label="Email" value={p.email} />
          <Detail label="University email" value={p.officialEmail} />
          <Detail label="Mobile" value={p.mobile} />
        </List>
        <T kind="caption">To change these, update them on the ERP. GEU Trace only reads them.</T>
      </Section>

      <Section title="Data">
        <List>
          <Row icon={RefreshCw} title={syncing ? 'Refreshing…' : 'Refresh everything now'}
            subtitle={`Last synced ${ago(s.fetchedAt.menu)} from ${mode === 'sample' ? 'sample data' : 'GEHU ERP'}`}
            onPress={syncing ? undefined : () => refresh(true)} />
        </List>
        <T kind="caption">
          Your details stay on this phone and work offline. Your ERP password is never sent to GEU Trace.
        </T>
      </Section>

      {saved.length > 0 && (
        <Section title={saved.length === 1 ? 'Saved login' : 'Saved logins'}>
          <List>
            {saved.map((a) => (
              <Row key={a.userId} icon={KeyRound} title={`Remove ${a.name || `ERP ID ${a.userId}`}`}
                subtitle={`ERP ID ${a.userId}, kept in this phone's secure storage`}
                onPress={() => confirmForget(a, () => setSaved((list) => list.filter((x) => x.userId !== a.userId)))} />
            ))}
          </List>
          <T kind="caption">Saved logins are never sent anywhere. Removing one deletes it from this phone.</T>
        </Section>
      )}

      <List>
        <Row icon={LogOut} title={<T color={t.danger}>Sign out</T>}
          onPress={async () => { await signOut(); router.replace('/'); }} />
      </List>
    </Screen>
  );
}
