/** "Ask" is one tap away on every student screen: a question can come up anywhere. */
import { router, usePathname } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

const TAB_SCREENS = ['/student/attendance', '/student/academics', '/student/assignments', '/student/fees'];
// Home has its own Ask bar; the Ask screen and full-screen tasks don't need a button on top.
const HIDDEN = ['/student', '/student/ask', '/student/profile'];

export function AskFab() {
  const t = useTheme();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (HIDDEN.includes(path) || path.startsWith('/student/assignment/')) return null;
  const onTab = TAB_SCREENS.includes(path);
  const bottom = (onTab ? 64 : 0) + insets.bottom + 16;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 20, bottom }}>
      <Animated.View entering={FadeIn.duration(240)}>
        <Press onPress={() => router.push('/student/ask')} accessibilityLabel="Ask a question"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 18, borderRadius: 24,
            backgroundColor: t.primary, shadowColor: '#2A2522', shadowOpacity: 0.18, shadowRadius: 12,
            shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
          <MessageCircle size={19} color={t.onPrimary} strokeWidth={1.9} />
          <T color={t.onPrimary} style={{ fontWeight: '600' }}>Ask</T>
        </Press>
      </Animated.View>
    </View>
  );
}
