import { Tabs } from 'expo-router';
import { FileText, Gauge, GraduationCap, House, Wallet } from 'lucide-react-native';

import { tabIcon, tabOptions } from '@/components/nav';
import { useTheme } from '@/hooks/use-theme';

export default function StudentTabs() {
  const c = useTheme();
  return (
    <Tabs screenOptions={tabOptions(c)}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon(House, c) }} />
      <Tabs.Screen name="attendance" options={{ title: 'Attendance', tabBarIcon: tabIcon(Gauge, c) }} />
      <Tabs.Screen name="academics" options={{ title: 'Academics', tabBarIcon: tabIcon(GraduationCap, c) }} />
      <Tabs.Screen name="assignments" options={{ title: 'Assignments', tabBarIcon: tabIcon(FileText, c) }} />
      <Tabs.Screen name="fees" options={{ title: 'Fees', tabBarIcon: tabIcon(Wallet, c) }} />
    </Tabs>
  );
}
