import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button, Card, ErrorText, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { API_URL } from '@/lib/api';
import { fetchProfileNow } from '@/lib/erp/store';
import { useSession } from '@/lib/session';
import type { Identity } from '@/lib/types';

// Developer accounts for testing the assignment flow without the ERP (kept out of the way).
const DEV = [
  { id: 'stu-c1', label: 'Demo student C1' },
  { id: 'stu-c1b', label: 'Second demo student C1' },
  { id: 'stu-c2', label: 'Demo student C2' },
];

function home(user: Identity) {
  router.replace(user.role === 'faculty' ? '/teacher' : '/student');
}

export default function Welcome() {
  const t = useTheme();
  const { user, ready, signInStudent, signInDemo } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDev, setShowDev] = useState(false);

  useEffect(() => {
    if (ready && user) home(user);
  }, [ready, user]);

  if (!ready || user) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.background }}>
        <ActivityIndicator color={t.primary} />
      </View>
    );
  }

  const attempt = async (key: string, fn: () => Promise<Identity>) => {
    setBusy(key);
    setError(null);
    try {
      home(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <View style={{ paddingTop: Spacing.six, gap: Spacing.one }}>
        <T kind="title" color={t.primary}>GEU Trace</T>
        <T kind="small">Show your work. So does it.</T>
      </View>

      <Card>
        <T kind="heading">Students</T>
        <T kind="small">
          Log in with your own GEHU ERP ID and password. Your password goes only to the ERP and is never stored
          or sent to GEU Trace.
        </T>
        <Button title="Log in with GEHU ERP" onPress={() => router.push('/login')} disabled={!!busy} />
        <Button
          title="Try with sample data"
          kind="secondary"
          loading={busy === 'sample'}
          disabled={!!busy}
          onPress={() => attempt('sample', async () => signInStudent(await fetchProfileNow('sample'), 'sample'))}
        />
      </Card>

      <Card>
        <T kind="heading">Teachers</T>
        <T kind="small">Faculty login through the ERP comes next; a demo teacher account is used for now.</T>
        <Button title="Continue as demo teacher" kind="secondary" loading={busy === 'fac-demo'} disabled={!!busy}
          onPress={() => attempt('fac-demo', () => signInDemo('fac-demo'))} />
      </Card>

      <ErrorText error={error} />

      <Pressable onPress={() => setShowDev((v) => !v)}>
        <T kind="small" color={t.primary}>{showDev ? 'Hide developer accounts' : 'Developer accounts'}</T>
      </Pressable>
      {showDev &&
        DEV.map((d) => (
          <Button key={d.id} title={d.label} kind="secondary" loading={busy === d.id} disabled={!!busy}
            onPress={() => attempt(d.id, () => signInDemo(d.id))} />
        ))}
      <T kind="small">Server: {API_URL}</T>
    </Screen>
  );
}
