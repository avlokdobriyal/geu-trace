import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, authHeaders } from '@/lib/api';
import type { Region } from '@/lib/types';

// The page is always white paper, so the boxes use paper colours in both themes. With theme colours
// the selected box was off-white on white in dark mode and could not be told apart.
const PAPER_INK = '#2A2522';
const PAPER_MUTED = '#9A928B';
const PAPER_WASH = '#ECE1C833';
const ON_INK = '#F6F1E7';
const TAB_H = 18; // label tab height, in points
const FIRST_LINE = 0.035; // about one handwritten line, as a share of the page height

/** One page of a submitted script, with the engine's answer regions drawn on top. */
export function PageView({
  sid,
  page,
  regions,
  selected,
  size,
}: {
  sid: string;
  page: number;
  regions: Region[];
  selected: string | null;
  /** The page's real pixel size from the server. Boxes are in these pixels. */
  size?: [number, number];
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [loaded, setLoaded] = useState<{ w: number; h: number } | null>(null);
  // Scale with the server's size: on Android expo-image downsamples big pages and onLoad reports the
  // smaller bitmap, which pushed boxes off the page and put the wrong label on the one left visible.
  const natural = size ? { w: size[0], h: size[1] } : loaded;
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
          onLoad={(e) => setLoaded({ w: e.source.width, h: e.source.height })}
        />
        {scale > 0 &&
          regions.map((r, i) => {
            const on = selected === r.question_id;
            const color = on ? PAPER_INK : PAPER_MUTED;
            // The model's box for the first answer on a page often starts a line late, below the
            // question number. Lower boxes already meet the one above, so only the first one moves up.
            const first = r.box.y0 === Math.min(...regions.map((x) => x.box.y0));
            const y0 = first && natural ? r.box.y0 - FIRST_LINE * natural.h : r.box.y0;
            // Clamp to the page so a generous box never runs off the edge.
            const left = Math.max(0, r.box.x0 * scale);
            const top = Math.max(0, y0 * scale);
            const right = Math.min(width, r.box.x1 * scale);
            const bottom = Math.min(height, r.box.y1 * scale);
            // The label is a tab above the box's top-right corner, so it never hides the student's
            // first words; at the very top of the page there is no room above, so it goes inside.
            const tabInside = top < TAB_H;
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
                  borderWidth: on ? 2.5 : 1,
                  borderRadius: 6,
                  borderColor: color,
                  backgroundColor: on ? PAPER_WASH : 'transparent',
                }}>
                <View style={{ position: 'absolute', right: 8, top: tabInside ? 0 : -TAB_H, height: TAB_H,
                  justifyContent: 'center', backgroundColor: color, paddingHorizontal: 6,
                  borderTopLeftRadius: 4, borderTopRightRadius: 4,
                  borderBottomLeftRadius: tabInside ? 4 : 0, borderBottomRightRadius: tabInside ? 4 : 0 }}>
                  <T kind="caption" color={ON_INK} style={{ fontWeight: '600', lineHeight: TAB_H - 2 }}>
                    {r.question_id}
                  </T>
                </View>
              </View>
            );
          })}
      </View>
    </View>
  );
}
