import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

function HideSplashWhenReady() {
  const { ready } = useSession();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const c = Colors[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <SessionProvider>
      <HideSplashWhenReady />
      <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.primary, background: c.background } }}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: c.backgroundElement },
            headerTintColor: c.text,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: c.background },
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ title: 'Log in' }} />
          <Stack.Screen name="student/index" options={{ title: 'GEU Trace' }} />
          <Stack.Screen name="student/attendance" options={{ title: 'Attendance' }} />
          <Stack.Screen name="student/timetable" options={{ title: 'Timetable' }} />
          <Stack.Screen name="student/results" options={{ title: 'Results & marks' }} />
          <Stack.Screen name="student/exams" options={{ title: 'Exam schedule' }} />
          <Stack.Screen name="student/notices" options={{ title: 'Notices' }} />
          <Stack.Screen name="student/ask" options={{ title: 'Ask' }} />
          <Stack.Screen name="student/assignments" options={{ title: 'Assignments' }} />
          <Stack.Screen name="student/assignment/[id]" options={{ title: 'Assignment' }} />
          <Stack.Screen name="student/grades" options={{ title: 'My marks' }} />
          <Stack.Screen name="teacher/index" options={{ title: 'Teaching' }} />
          <Stack.Screen name="teacher/new" options={{ title: 'New assignment' }} />
          <Stack.Screen name="teacher/assignment/[id]" options={{ title: 'Submissions' }} />
          <Stack.Screen name="teacher/review/[sid]" options={{ title: 'Review' }} />
        </Stack>
      </ThemeProvider>
    </SessionProvider>
  );
}
