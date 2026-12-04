import { Stack } from 'expo-router';

import { stackOptions } from '@/components/nav';
import { useTheme } from '@/hooks/use-theme';

export default function TeacherLayout() {
  const c = useTheme();
  return (
    <Stack screenOptions={stackOptions(c)}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Assignments' }} />
      <Stack.Screen name="new" options={{ title: 'New assignment', presentation: 'modal' }} />
      <Stack.Screen name="assignment/[id]" options={{ title: '' }} />
      <Stack.Screen name="review/[sid]" options={{ title: 'Review' }} />
    </Stack>
  );
}
