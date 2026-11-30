import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button, Card, ErrorText, Field, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ErpError, getCaptcha, login } from '@/lib/erp/client';
import { fetchProfileNow, useErpData } from '@/lib/erp/store';
import { useSession } from '@/lib/session';

export default function ErpLogin() {
  const t = useTheme();
  const { signInStudent } = useSession();
  const { refresh } = useErpData();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState<{ id: string; imageBase64: string } | null>(null);
  const [captchaText, setCaptchaText] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(true);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCaptcha = useCallback(async () => {
    setLoadingCaptcha(true);
    setCaptchaText('');
    try {
      setCaptcha(await getCaptcha());
      setError(null);
    } catch (e) {
      setCaptcha(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    getCaptcha()
      .then((c) => alive && setCaptcha(c))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoadingCaptcha(false));
    return () => {
      alive = false;
    };
  }, []);

  const submit = async () => {
    if (!userId.trim() || !password || !captchaText.trim() || !captcha) {
      setError('Enter your ERP ID, password and the CAPTCHA.');
      return;
    }
    setError(null);
    try {
      setStep('Logging in to the ERP…');
      await login(userId, password, captcha.id, captchaText);
      setPassword(''); // not kept in memory longer than needed
      setStep('Reading your profile…');
      const profile = await fetchProfileNow('erp');
      setStep('Setting up GEU Trace…');
      await signInStudent(profile, 'erp');
      refresh(true); // logging in again: fetch fresh data now (a first login loads it on its own)
      router.replace('/student');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      // A CAPTCHA can be used only once: load a new one after any failed attempt.
      if (!(e instanceof ErpError && e.kind === 'network')) loadCaptcha();
    } finally {
      setStep(null);
    }
  };

  return (
    <Screen>
      <View style={{ gap: Spacing.one }}>
        <T kind="title">GEHU ERP login</T>
        <T kind="small">
          Same ID and password as student.gehu.ac.in. They are sent only to the ERP, from this phone, and are never
          stored or sent to GEU Trace.
        </T>
      </View>
      <Field label="ERP user ID" value={userId} onChangeText={setUserId} autoCapitalize="none" autoCorrect={false}
        keyboardType="number-pad" textContentType="username" autoComplete="username" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry
        textContentType="password" autoComplete="password" />

      <Card>
        <T kind="label">CAPTCHA</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
          <View style={{ width: 220, height: 55, borderRadius: 8, overflow: 'hidden', backgroundColor: '#fff',
            alignItems: 'center', justifyContent: 'center' }}>
            {loadingCaptcha ? (
              <ActivityIndicator />
            ) : captcha ? (
              <Image source={{ uri: `data:image/png;base64,${captcha.imageBase64}` }}
                style={{ width: 220, height: 55 }} contentFit="contain" accessibilityLabel="CAPTCHA image" />
            ) : (
              <T kind="small" color="#666">Unavailable</T>
            )}
          </View>
          <Pressable onPress={loadCaptcha} disabled={loadingCaptcha}>
            <T color={t.primary} style={{ fontWeight: '700' }}>New</T>
          </Pressable>
        </View>
        <Field label="Type the characters above" value={captchaText} onChangeText={setCaptchaText}
          autoCapitalize="characters" autoCorrect={false} />
      </Card>

      <ErrorText error={error} />
      <Button title={step ?? 'Log in'} onPress={submit} loading={!!step} disabled={!captcha} />
      <T kind="small">
        Your data is saved on this phone and stays visible offline. The ERP ends its session after a short while or
        when the app is closed; to refresh after that, log in again.
      </T>
    </Screen>
  );
}
