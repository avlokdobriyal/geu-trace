/** SGPA by semester: one accent for the latest, neutral steps for the rest. */
import { View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import { T } from '@/components/ui';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SemesterResult } from '@/lib/erp/normalize';

const H = 140;
const LOW = 5; // bars start at SGPA 5 so differences are visible

export function SgpaChart({ results }: { results: SemesterResult[] }) {
  const t = useTheme();
  const rows = [...results].filter((r) => r.sgpa != null).sort((a, b) => a.semester - b.semester);
  if (!rows.length) return null;
  const n = rows.length;
  const W = 320;
  const slot = W / n;
  const bw = Math.min(28, slot * 0.5);
  const y = (v: number) => H - ((Math.max(LOW, v) - LOW) / (10 - LOW)) * (H - 24);
  return (
    <View style={{ gap: 8 }}>
      <Svg width="100%" height={H + 22} viewBox={`0 0 ${W} ${H + 22}`}>
        {[6, 8, 10].map((g) => (
          <Line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} stroke={t.border} strokeWidth={1} />
        ))}
        {rows.map((r, i) => {
          const last = i === n - 1;
          const x = i * slot + (slot - bw) / 2;
          const top = y(r.sgpa as number);
          return (
            <Rect key={r.semester} x={x} y={top} width={bw} height={H - top} rx={6}
              fill={last ? t.primary : t.track} />
          );
        })}
        {rows.map((r, i) => (
          <SvgText key={`v${r.semester}`} x={i * slot + slot / 2} y={y(r.sgpa as number) - 6} fontSize={11}
            fontFamily={Font.medium} fill={i === n - 1 ? t.primary : t.textSecondary} textAnchor="middle">
            {(r.sgpa as number).toFixed(2)}
          </SvgText>
        ))}
        {rows.map((r, i) => (
          <SvgText key={`s${r.semester}`} x={i * slot + slot / 2} y={H + 16} fontSize={11}
            fontFamily={Font.regular} fill={t.muted} textAnchor="middle">
            {`S${r.semester}`}
          </SvgText>
        ))}
      </Svg>
      <T kind="caption">Gridlines at 6, 8 and 10</T>
    </View>
  );
}
