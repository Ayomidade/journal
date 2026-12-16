import { Stack } from 'expo-router'
import { useTheme } from '@/state/ThemeProvider'

export default function JournalLayout() {
  const { colors } = useTheme()
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: colors.surface },
      headerTintColor: colors.text,
      contentStyle: { backgroundColor: colors.canvas },
      headerShadowVisible: false,
    }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="entries/new" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="entries/[id]/edit" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="entries/[id]/index" options={{ title: 'Entry' }} />
      <Stack.Screen name="change-pin" options={{ title: 'Change PIN' }} />
    </Stack>
  )
}
