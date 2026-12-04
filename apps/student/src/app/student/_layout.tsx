import { Stack } from 'expo-router';
import { View } from 'react-native';

import { AskFab } from '@/components/ask-fab';
import { stackOptions } from '@/components/nav';
import { useTheme } from '@/hooks/use-theme';

export default function StudentLayout() {
  const c = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={stackOptions(c)}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="ask" options={{ title: 'Ask' }} />
        <Stack.Screen name="profile" options={{ title: 'Profile' }} />
        <Stack.Screen name="timetable" options={{ title: 'Timetable' }} />
        <Stack.Screen name="results" options={{ title: 'Results' }} />
        <Stack.Screen name="exams" options={{ title: 'Exams' }} />
        <Stack.Screen name="notices" options={{ title: 'Notices' }} />
        <Stack.Screen name="grades" options={{ title: 'Assignment marks' }} />
        <Stack.Screen name="assignment/[id]" options={{ title: '' }} />
      </Stack>
      <AskFab />
    </View>
  );
}
