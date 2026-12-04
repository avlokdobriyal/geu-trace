import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, authHeaders } from '@/lib/api';
import type { Region } from '@/lib/types';

/** One page of a submitted script, with the engine's answer regions drawn on top. */
export function PageView({
  sid,
  page,
  regions,
  selected,
}: {
  sid: string;
  page: number;
  regions: Region[];
  selected: string | null;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const scale = natural && width ? width / natural.w : 0;
  const height = natural ? natural.h * scale : width * 1.414; // A4 until the real size is known

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
      <T kind="caption" style={{ marginBottom: 6 }}>Page {page}</T>
      <View style={{ width: '100%', height, borderRadius: 12, overflow: 'hidden', backgroundColor: '#FFFFFF',
        borderWidth: 0.5, borderColor: t.border }}>
        <Image
          source={{ uri: api.pageUrl(sid, page), headers: authHeaders() }}
          style={{ width: '100%', height: '100%' }}
          contentFit="contain"
          cachePolicy="memory-disk"
          onLoad={(e) => setNatural({ w: e.source.width, h: e.source.height })}
        />
        {scale > 0 &&
          regions.map((r, i) => {
            const on = selected === r.question_id;
            const color = on ? t.primary : t.muted;
            // Clamp to the page so a generous box never runs off the edge.
            const left = Math.max(0, r.box.x0 * scale);
            const top = Math.max(0, r.box.y0 * scale);
            const right = Math.min(width, r.box.x1 * scale);
            const bottom = Math.min(height, r.box.y1 * scale);
            return (
              <View
                key={`${r.question_id}-${i}`}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left,
                  top,
                  width: Math.max(0, right - left),
                  height: Math.max(0, bottom - top),
                  borderWidth: on ? 2 : 1,
                  borderRadius: 6,
                  borderColor: color,
                  backgroundColor: on ? `${t.primary}14` : 'transparent',
                }}>
                <View style={{ alignSelf: 'flex-start', backgroundColor: color, paddingHorizontal: 6, paddingVertical: 1,
                  borderBottomRightRadius: 6, borderTopLeftRadius: 4 }}>
                  <T kind="caption" color={t.onPrimary} style={{ fontWeight: '600' }}>{r.question_id}</T>
                </View>
              </View>
            );
          })}
      </View>
    </View>
  );
}
