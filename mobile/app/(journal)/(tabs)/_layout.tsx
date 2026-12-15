import { Tabs } from 'expo-router'
import { useWindowDimensions } from 'react-native'
import { useTheme } from '@/state/ThemeProvider'

export default function JournalTabs() {
  const { width, fontScale } = useWindowDimensions()
  const { colors } = useTheme()
  const rail = width >= 768 && fontScale <= 1.4
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarPosition: rail ? 'left' : 'bottom',
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.surface, borderColor: colors.border },
      tabBarShowLabel: true,
      tabBarIcon: () => null,
      tabBarIconStyle: { display: 'none' },
      tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
      sceneStyle: { backgroundColor: colors.canvas },
    }}>
      <Tabs.Screen name="timeline" options={{ title: 'Timeline' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  )
}
