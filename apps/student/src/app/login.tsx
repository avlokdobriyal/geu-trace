import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Fingerprint, KeyRound, RefreshCw, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button, Card, ErrorText, Field, List, Press, Row, Screen, Section, T, haptic } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ErpError, getCaptcha, login } from '@/lib/erp/client';
import { fetchProfileNow, useErpData } from '@/lib/erp/store';
import { confirmForget, readLogin, saveLogin, savedAccounts, type SavedAccount } from '@/lib/saved-login';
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
  const [saved, setSaved] = useState<SavedAccount[]>([]);
  const filledAccount = useRef<string | null>(null); // which saved account the fields came from
  const [filledId, setFilledId] = useState<string | null>(null); // the same, for drawing
  const [offerFor, setOfferFor] = useState<string | null>(null); // the account the save question is about
  // After a login that used a typed (not saved) password: offer to save it, then continue.
  const [offer, setOffer] = useState(false);
  const [savingChoice, setSavingChoice] = useState(false);
  const filledFromSaved = useRef(false);
  const pending = useRef<{ userId: string; password: string } | null>(null);
  const profileRef = useRef<Awaited<ReturnType<typeof fetchProfileNow>> | null>(null);

  // keepError: after a failed login the new CAPTCHA must not wipe the message saying why.
  const loadCaptcha = useCallback(async (keepError = false) => {
    setLoadingCaptcha(true);
    setCaptchaText('');
    try {
      setCaptcha(await getCaptcha());
      if (!keepError) setError(null);
    } catch (e) {
      setCaptcha(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  const fillSaved = useCallback(async (account: SavedAccount) => {
    setUserId(account.userId);
    const cred = await readLogin(account); // fingerprint / screen-lock prompt when locked
    if (!cred) return;
    setUserId(cred.userId);
    setPassword(cred.password);
    filledFromSaved.current = true;
    filledAccount.current = cred.userId;
    setFilledId(cred.userId);
    haptic.success();
  }, []);

  useEffect(() => {
    let alive = true;
    getCaptcha()
      .then((c) => alive && setCaptcha(c))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoadingCaptcha(false));
    // Saved logins: with one, fill it straight away (one fingerprint prompt); with several, the
    // student picks which account from the list.
    savedAccounts().then((list) => {
      if (!alive || list.length === 0) return;
      setSaved(list);
      if (list.length === 1) fillSaved(list[0]);
    });
    return () => {
      alive = false;
    };
  }, [fillSaved]);

  // Registering the student rebuilds the app's screens for that student (so one student's data can
  // never show for another), which unmounts this screen. So every question is asked BEFORE this.
  const finish = async () => {
    pending.current = null;
    const profile = profileRef.current;
    if (!profile) return;
    setStep('Setting up GEU Trace…');
    try {
      await signInStudent(profile, 'erp');
      refresh(true); // logging in again: fetch fresh data now (a first login loads it on its own)
      router.replace('/student');
    } catch (e) {
      setOffer(false);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStep(null);
    }
  };

  const submit = async () => {
    if (!userId.trim() || !password || !captchaText.trim() || !captcha) {
      setError('Enter your ERP ID, password and the CAPTCHA.');
      return;
    }
    setError(null);
    try {
      setStep('Logging in to the ERP…');
      await login(userId, password, captcha.id, captchaText);
      const typed = !filledFromSaved.current || filledAccount.current !== userId.trim();
      pending.current = typed ? { userId: userId.trim(), password } : null;
      setPassword(''); // the field is cleared; a typed password waits only for the save question
      setStep('Reading your profile…');
      profileRef.current = await fetchProfileNow('erp');
      setStep(null);
      if (pending.current) {
        setOfferFor(pending.current.userId);
        setOffer(true);
      }
      else await finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      // A CAPTCHA can be used only once: load a new one after any failed attempt.
      if (!(e instanceof ErpError && e.kind === 'network')) loadCaptcha(true);
    } finally {
      setStep(null);
    }
  };

  const choose = async (save: boolean) => {
    if (save && pending.current) {
      setSavingChoice(true);
      try {
        await saveLogin(pending.current.userId, pending.current.password, profileRef.current?.name ?? '');
        haptic.success();
      } catch {
        // Saving is a convenience: if the keystore refuses, carry on without it.
      } finally {
        setSavingChoice(false);
      }
    }
    await finish();
  };

  if (offer) {
    return (
      <Screen>
        <Card style={{ gap: Spacing.three }}>
          <KeyRound size={28} color={t.text} strokeWidth={1.6} />
          <T kind="title">
            {saved.some((a) => a.userId === offerFor) ? 'Update the saved login on this phone?'
              : 'Save this ERP login on this phone?'}
          </T>
          <T color={t.textSecondary}>
            Next time your ID and password fill in with your fingerprint or screen lock. You will still type the CAPTCHA.
          </T>
          <T kind="small">
            They stay in this phone&apos;s secure storage and are never sent to GEU Trace or anywhere else. You can
            remove them any time from your profile.
          </T>
          {saved.length > 0 && !saved.some((a) => a.userId === offerFor) && (
            <T kind="small">It is added next to the {saved.length === 1 ? 'account' : `${saved.length} accounts`} already saved.</T>
          )}
          <Button title="Save on this phone" icon={Fingerprint} onPress={() => choose(true)} loading={savingChoice || !!step} />
          <Button title="Not now" kind="ghost" onPress={() => choose(false)} disabled={savingChoice || !!step} />
          <ErrorText error={error} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: Spacing.two }}>
        <T kind="title">Log in with GEHU ERP</T>
        <T color={t.textSecondary}>
          The same ID and password as student.gehu.ac.in. They go only to the ERP, straight from this phone.
        </T>
      </View>
      {saved.length > 0 && (
        <Section title={saved.length === 1 ? 'Saved login' : 'Saved logins'}>
          <List>
            {saved.map((a) => {
              const filled = filledId === a.userId && !!password;
              return (
                <Row key={a.userId} icon={Fingerprint} title={a.name || `ERP ID ${a.userId}`}
                  subtitle={filled ? 'Filled in. Type the CAPTCHA below' : a.name ? `ERP ID ${a.userId}` : 'Tap to fill in'}
                  onPress={() => fillSaved(a)}
                  right={
                    <Press accessibilityLabel={`Remove saved login ${a.userId}`} onPress={() => confirmForget(a, () => {
                      setSaved((list) => list.filter((x) => x.userId !== a.userId));
                      if (filledId === a.userId) { setPassword(''); filledAccount.current = null; setFilledId(null); }
                    })} style={{ padding: 6 }}>
                      <X size={18} color={t.muted} strokeWidth={1.75} />
                    </Press>
                  } />
              );
            })}
          </List>
        </Section>
      )}
      <View style={{ gap: Spacing.three }}>
        <Field label="ERP user ID" value={userId} onChangeText={(v) => { setUserId(v); filledFromSaved.current = false; }}
          autoCapitalize="none" autoCorrect={false} keyboardType="number-pad" textContentType="username" autoComplete="username" />
        <Field label="Password" value={password} onChangeText={(v) => { setPassword(v); filledFromSaved.current = false; }}
          secureTextEntry textContentType="password" autoComplete="password" />
        <View style={{ gap: Spacing.two }}>
          <T kind="label">Type the characters you see</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
            <View style={{ flex: 1, height: 64, borderRadius: Radius.control + 2, overflow: 'hidden', backgroundColor: '#FFFFFF',
              borderWidth: 0.5, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
              {loadingCaptcha ? (
                <ActivityIndicator color={t.primary} />
              ) : captcha ? (
                <Image source={{ uri: `data:image/png;base64,${captcha.imageBase64}` }}
                  style={{ width: 220, height: 55 }} contentFit="contain" accessibilityLabel="CAPTCHA image" />
              ) : (
                <T kind="small" color="#5B6270">Couldn&apos;t load</T>
              )}
            </View>
            <Press onPress={loadingCaptcha ? undefined : () => loadCaptcha()} accessibilityLabel="New CAPTCHA"
              style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: t.sunken, alignItems: 'center',
                justifyContent: 'center' }}>
              <RefreshCw size={20} color={t.textSecondary} strokeWidth={1.75} />
            </Press>
          </View>
          <Field value={captchaText} onChangeText={setCaptchaText} placeholder="Characters"
            autoCapitalize="characters" autoCorrect={false} />
        </View>
      </View>

      <ErrorText error={error} />
      <View style={{ gap: Spacing.two }}>
        <Button title="Log in" onPress={submit} loading={!!step} disabled={!captcha} />
        {step && <T kind="small" center>{step}</T>}
      </View>
      <T kind="caption">
        Your records are saved on this phone and work offline. The ERP ends its session after a while or when the app
        closes; log in again to refresh.
      </T>
    </Screen>
  );
}
