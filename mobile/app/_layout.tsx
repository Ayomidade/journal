import '../global.css'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { JournalMemoryProvider } from '@/features/entries/journalMemory'
import { AuthProvider, useAuth } from '@/state/AuthProvider'
import { LockProvider, useLock } from '@/state/LockProvider'
import { QueryProvider } from '@/state/QueryProvider'
import { ThemeProvider, useTheme } from '@/state/ThemeProvider'

function Navigation() {
  const auth = useAuth()
  const lock = useLock()
  const { colors, dark } = useTheme()
  const signedIn = auth.status === 'ready' && Boolean(auth.user)

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={{ flex: 1 }} importantForAccessibility={lock.covered ? 'no-hide-descendants' : 'auto'}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas }, animation: 'none' }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="+not-found" />
          <Stack.Protected guard={auth.status === 'ready' && (!signedIn || lock.recovering)}>
            <Stack.Screen name="(auth)/login" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && lock.status === 'setup' && !lock.recovering}>
            <Stack.Screen name="(gate)/pin-setup" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && lock.status === 'locked' && !lock.recovering}>
            <Stack.Screen name="(gate)/unlock" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && lock.status === 'unlocked' && !lock.recovering}>
            <Stack.Screen name="(journal)" />
          </Stack.Protected>
        </Stack>
      </View>
      {lock.covered ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} accessible={false} />
      ) : null}
      <StatusBar style={dark ? 'light' : 'dark'} />
    </View>
  )
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <LockProvider>
            <QueryProvider>
              <JournalMemoryProvider>
                <Navigation />
              </JournalMemoryProvider>
            </QueryProvider>
          </LockProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
