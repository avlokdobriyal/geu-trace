import { BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque';
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, useFonts } from '@expo-google-fonts/figtree';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { stackOptions } from '@/components/nav';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

function HideSplashWhenReady({ fontsReady }: { fontsReady: boolean }) {
  const { ready } = useSession();
  useEffect(() => {
    if (ready && fontsReady) SplashScreen.hideAsync();
  }, [ready, fontsReady]);
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const c = Colors[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold,
  });
  const fontsReady = fontsLoaded || !!fontError;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardProvider>
      <SessionProvider>
        <HideSplashWhenReady fontsReady={fontsReady} />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.primary, background: c.background,
          card: c.surface, border: c.border, text: c.text } }}>
          {fontsReady && (
            <Stack screenOptions={{ ...stackOptions(c), headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="login" options={{ headerShown: true, title: '' }} />
              <Stack.Screen name="student" />
              <Stack.Screen name="teacher" />
            </Stack>
          )}
        </ThemeProvider>
      </SessionProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
