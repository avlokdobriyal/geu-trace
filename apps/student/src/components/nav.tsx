/** Shared navigator styling: native stack headers and the bottom tab bar, in our tokens. */
import type { LucideIcon } from 'lucide-react-native';
import { Platform, View, type ColorValue } from 'react-native';

import { Font, IconStroke, type Palette } from '@/constants/theme';

export function stackOptions(c: Palette) {
  return {
    headerStyle: { backgroundColor: c.background },
    headerShadowVisible: false,
    headerTintColor: c.text,
    headerTitleStyle: { fontFamily: Font.display, fontSize: 18 },
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: c.background },
    animation: Platform.OS === 'android' ? ('fade_from_bottom' as const) : ('default' as const),
  };
}

export function tabOptions(c: Palette) {
  return {
    headerShown: false,
    tabBarActiveTintColor: c.text,
    tabBarInactiveTintColor: c.muted,
    // No fixed height: the navigator adds the bottom safe area (gesture bar / home indicator) itself.
    tabBarStyle: { backgroundColor: c.background, borderTopColor: c.border, paddingTop: 6 },
    tabBarLabelStyle: { fontFamily: Font.medium, fontSize: 11, marginTop: 2 },
    tabBarItemStyle: { paddingBottom: 4 },
    sceneStyle: { backgroundColor: c.background },
    animation: 'fade' as const,
  };
}

/** Tab icon; the active one sits on a small vanilla pill. */
export function tabIcon(Icon: LucideIcon, c: Palette) {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return (
      <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
        backgroundColor: focused ? c.primarySoft : 'transparent' }}>
        <Icon size={21} color={String(color)} strokeWidth={focused ? IconStroke + 0.4 : IconStroke} />
      </View>
    );
  }
  return TabIcon;
}
