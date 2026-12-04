/** Where a submission is: submitted, graded, released by the teacher. A real sequence, so it is numbered. */
import { Check } from 'lucide-react-native';
import { View } from 'react-native';

import { T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function StepTrack({ steps, current, failed }: { steps: string[]; current: number; failed?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        const tone = failed && active ? t.danger : done || active ? t.primary : t.muted;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: Spacing.two }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : done || active ? t.primary : t.track }} />
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
                backgroundColor: done ? t.primary : active ? `${tone}22` : t.sunken, borderWidth: active ? 1.5 : 0, borderColor: tone }}>
                {done ? <Check size={14} color={t.onPrimary} strokeWidth={2.5} />
                  : <T kind="caption" tabular color={tone} style={{ fontWeight: '600' }}>{i + 1}</T>}
              </View>
              <View style={{ flex: 1, height: 2, backgroundColor: i === steps.length - 1 ? 'transparent' : done ? t.primary : t.track }} />
            </View>
            <T kind="caption" center color={active ? tone : t.textSecondary}>{label}</T>
          </View>
        );
      })}
    </View>
  );
}
