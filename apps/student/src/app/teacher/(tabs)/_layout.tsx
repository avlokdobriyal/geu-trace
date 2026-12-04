import { Tabs } from 'expo-router';
import { CircleUser, ClipboardList, Inbox } from 'lucide-react-native';

import { tabIcon, tabOptions } from '@/components/nav';
import { useTheme } from '@/hooks/use-theme';

export default function TeacherTabs() {
  const c = useTheme();
  return (
    <Tabs screenOptions={tabOptions(c)}>
      <Tabs.Screen name="index" options={{ title: 'Assignments', tabBarIcon: tabIcon(ClipboardList, c) }} />
      <Tabs.Screen name="review" options={{ title: 'Review', tabBarIcon: tabIcon(Inbox, c) }} />
      <Tabs.Screen name="you" options={{ title: 'You', tabBarIcon: tabIcon(CircleUser, c) }} />
    </Tabs>
  );
}
