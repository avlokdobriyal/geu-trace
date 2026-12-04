/**
 * Who you are, first: the numbers every office asks for (library, fee cell, exam cell).
 * Student ID is the biggest; every number copies with one tap.
 */
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { Check, Copy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Card, Press, T, haptic } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Profile } from '@/lib/erp/normalize';
import { initials } from '@/lib/format';

export function Photo({ profile, size = 56 }: { profile: Pick<Profile, 'name' | 'photo'>; size?: number }) {
  const t = useTheme();
  if (profile.photo) {
    return (
      <Image source={{ uri: `data:image/jpeg;base64,${profile.photo}` }} accessibilityLabel="Your photo"
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.sunken }} contentFit="cover" />
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.primarySoft, alignItems: 'center',
      justifyContent: 'center' }}>
      <T kind="heading" color={t.text}>{initials(profile.name || '?')}</T>
    </View>
  );
}

/** A value that copies itself when tapped, with a short "Copied" confirmation. */
export function CopyValue({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const t = useTheme();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(id);
  }, [copied]);
  if (!value) return null;
  const copy = async () => {
    await Clipboard.setStringAsync(value).catch(() => undefined);
    haptic.success();
    setCopied(true);
  };
  return (
    <Press onPress={copy} haptics={false} accessibilityLabel={`${label} ${value}, tap to copy`} style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T kind="caption">{label}</T>
        {copied ? (
          <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(200)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Check size={12} color={t.success} strokeWidth={2.5} />
            <T kind="caption" color={t.success}>Copied</T>
          </Animated.View>
        ) : (
          <Copy size={11} color={t.muted} strokeWidth={2} />
        )}
      </View>
      <T kind={big ? 'title' : 'body'} tabular style={big ? { letterSpacing: 0.5 } : { fontWeight: '600' }}>{value}</T>
    </Press>
  );
}

/** The identity card at the top of Home (tap for the full profile) and Profile. */
export function IdCard({ profile, onPress }: { profile: Profile; onPress?: () => void }) {
  const t = useTheme();
  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
      <Photo profile={profile} />
      <View style={{ flex: 1, gap: 2 }}>
        <T kind="heading" numberOfLines={2}>{profile.name}</T>
        <T kind="small">
          {profile.programme}, semester {profile.semester}, section {profile.section}
        </T>
      </View>
    </View>
  );
  return (
    <Card style={{ gap: Spacing.three }}>
      {onPress ? <Press onPress={onPress} accessibilityLabel="Open your profile">{head}</Press> : head}
      <View style={{ backgroundColor: t.sunken, borderRadius: Radius.control + 2, padding: Spacing.three, gap: Spacing.three }}>
        <CopyValue label="Student ID" value={profile.studentId} big />
        <View style={{ flexDirection: 'row', gap: Spacing.four }}>
          <View style={{ flex: 1 }}><CopyValue label="University roll no" value={profile.universityRollNo || profile.rollNo} /></View>
          <View style={{ flex: 1.3 }}><CopyValue label="Enrollment no" value={profile.enrollmentNo} /></View>
        </View>
      </View>
    </Card>
  );
}
