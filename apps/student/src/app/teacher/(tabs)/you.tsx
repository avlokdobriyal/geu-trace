import { router } from 'expo-router';
import { LogOut, Users } from 'lucide-react-native';
import { View } from 'react-native';

import { Avatar } from '@/components/erp-ui';
import { List, Row, Screen, Section, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';

export default function TeacherYou() {
  const t = useTheme();
  const { user, signOut } = useSession();
  return (
    <Screen title="You">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <Avatar name={user?.name ?? ''} />
        <View style={{ flex: 1, gap: 2 }}>
          <T kind="heading">{user?.name}</T>
          <T kind="small">Faculty</T>
        </View>
      </View>
      <Section title="Sections you teach">
        <List>
          {(user?.sections ?? []).map((s) => (
            <Row key={`${s.semester}${s.section}`} icon={Users} title={`Section ${s.section}`}
              subtitle={`${s.programme}, semester ${s.semester}`} />
          ))}
        </List>
      </Section>
      <List>
        <Row
          icon={LogOut}
          title={<T color={t.danger}>Sign out</T>}
          onPress={async () => {
            await signOut();
            router.replace('/');
          }}
        />
      </List>
    </Screen>
  );
}
