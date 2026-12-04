import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Bar, Button, Card, ErrorText, List, Press, Row, T } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { API_URL } from '@/lib/api';
import { fetchProfileNow } from '@/lib/erp/store';
import { useSession } from '@/lib/session';
import type { Identity } from '@/lib/types';

// Test accounts for trying the assignment flow without the ERP, behind a small link at the bottom.
const DEV = [
  { id: 'stu-c1', label: 'Demo student C1' },
  { id: 'stu-c1b', label: 'Second demo student C1' },
  { id: 'stu-c2', label: 'Demo student C2' },
  { id: 'sample-01', label: 'Sample student 01 (demo class, real script)' },
];

function home(user: Identity) {
  router.replace(user.role === 'faculty' ? '/teacher' : '/student');
}

/** What the app does, shown rather than told: a still of the attendance meter. */
function Preview() {
  const t = useTheme();
  return (
    <Card style={{ gap: Spacing.two }}>
      <T kind="label">Overall attendance</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two }}>
        <T kind="display" tabular>78.4%</T>
        <T kind="small" tabular>109 of 139 classes</T>
      </View>
      <Bar value={0.784} height={10} />
      <T color={t.textSecondary}>You can miss 6 more and stay at 75%</T>
    </Card>
  );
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
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: Spacing.four, gap: Spacing.five, width: '100%',
        maxWidth: MaxContentWidth, alignSelf: 'center' }}>
        <T kind="heading" color={t.primary} style={{ paddingTop: Spacing.two }}>GEU Trace</T>

        <Animated.View entering={FadeInDown.duration(320)} style={{ gap: Spacing.three }}>
          <T kind="title" style={{ fontSize: 32, lineHeight: 38 }}>Know where you stand before you skip a class</T>
          <T color={t.textSecondary}>
            Attendance, timetable, marks and exams from your GEHU ERP account, worked out on your phone. Every answer
            shows where it came from.
          </T>
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(320).delay(80)}>
          <Preview />
        </Animated.View>

        <View style={{ flex: 1 }} />

        <View style={{ gap: Spacing.three }}>
          <ErrorText error={error} />
          <Button title="Log in with GEHU ERP" onPress={() => router.push('/login')} disabled={!!busy} />
          <Button
            title="Look around with sample data"
            kind="secondary"
            loading={busy === 'sample'}
            disabled={!!busy}
            onPress={() => attempt('sample', async () => signInStudent(await fetchProfileNow('sample'), 'sample'))}
          />
          <T kind="caption" center>Your ERP password goes only to the ERP, never to GEU Trace. You can choose to save it on this phone.</T>
          <Press onPress={() => attempt('fac-demo', () => signInDemo('fac-demo'))} disabled={!!busy}
            style={{ alignSelf: 'center', paddingVertical: Spacing.two }}>
            {busy === 'fac-demo' ? <ActivityIndicator color={t.primary} />
              : <T kind="label" color={t.primary}>I&apos;m a teacher</T>}
          </Press>
          <Press onPress={() => setShowDev((v) => !v)} haptics={false}
            style={{ alignSelf: 'center', paddingVertical: Spacing.one }}>
            <T kind="caption">{showDev ? 'Hide test accounts' : 'Test accounts'}</T>
          </Press>
          {showDev && (
            <View style={{ gap: Spacing.two }}>
              <List>
                {DEV.map((d) => (
                  <Row key={d.id} title={d.label} onPress={busy ? undefined : () => attempt(d.id, () => signInDemo(d.id))}
                    right={busy === d.id ? <ActivityIndicator color={t.primary} /> : undefined} />
                ))}
              </List>
              <T kind="caption" center>Server {API_URL}</T>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
