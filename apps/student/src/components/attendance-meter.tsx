/**
 * The home screen's one rich moment: where you stand against the 75% rule, and what happens if you
 * attend or skip. All numbers come from integer maths in lib/attendance.ts (the LLM never counts).
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { AnimatedNumber, Bar, Card, Stepper, T, haptic } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { classesCanSkip, classesNeeded, meetsRule } from '@/lib/attendance';

const pct = (a: number, t: number) => (t > 0 ? Math.floor((a * 1000) / t) / 10 : 0);

export function AttendanceMeter({ attended, total, title = 'Overall attendance', footer, compact }: {
  attended: number;
  total: number;
  title?: string;
  footer?: React.ReactNode;
  compact?: boolean;
}) {
  const t = useTheme();
  const [attend, setAttend] = useState(0);
  const [skip, setSkip] = useState(0);
  const a = attended + attend;
  const n = total + attend + skip;
  const ok = meetsRule(a, n);
  const whatIf = attend > 0 || skip > 0;

  // A tick when the projection crosses the 75% line.
  const wasOk = useRef(ok);
  useEffect(() => {
    if (ok !== wasOk.current) haptic.success();
    wasOk.current = ok;
  }, [ok]);

  const line = ok
    ? classesCanSkip(a, n) > 0
      ? `You can miss ${classesCanSkip(a, n)} more and stay at 75%`
      : 'Right on the line: missing the next class takes you below 75%'
    : `Attend the next ${classesNeeded(a, n)} to get back to 75%`;

  return (
    <Card>
      <View style={{ gap: Spacing.two }}>
        <T kind="label">{whatIf ? `If you attend ${attend} and miss ${skip}` : title}</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two }}>
          <AnimatedNumber value={pct(a, n)} format={(x) => `${x.toFixed(1)}%`} color={ok ? t.text : t.danger} />
          <T kind="small" tabular>{a} of {n} classes</T>
        </View>
        <Bar value={n ? a / n : 0} height={10} />
        <T color={ok ? t.textSecondary : t.danger}>{line}</T>
      </View>
      {!compact && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingTop: Spacing.one }}>
          <Stepper label="Attend" value={attend} onChange={setAttend} max={60} />
          <Stepper label="Miss" value={skip} onChange={setSkip} max={60} />
        </View>
      )}
      {footer}
    </Card>
  );
}
