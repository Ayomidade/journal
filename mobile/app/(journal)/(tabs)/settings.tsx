import { useEffect, useState } from 'react'
import { useRouter } from 'expo-router'
import { Switch, Text, View } from 'react-native'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ErrorState } from '@/components/ErrorState'
import { Screen } from '@/components/Screen'
import { useAuth } from '@/state/AuthProvider'
import { hasStrongBiometrics, useLock } from '@/state/LockProvider'
import { useTheme } from '@/state/ThemeProvider'

const themes = ['system', 'light', 'dark'] as const

export default function Settings() {
  const router = useRouter()
  const auth = useAuth()
  const lock = useLock()
  const theme = useTheme()
  const [supported, setSupported] = useState<boolean | null>(null)
  const [working, setWorking] = useState(false)
  const [signOutOpen, setSignOutOpen] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { void hasStrongBiometrics().then(setSupported, () => setSupported(false)) }, [])

  async function perform(action: () => Promise<void>) {
    if (working) return
    setWorking(true)
    setError('')
    try { await action() } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update this setting.')
    } finally { setWorking(false) }
  }

  return (
    <Screen title="Settings">
      <View className="gap-3 rounded-panel bg-surface p-4 dark:bg-surface-dark">
        <Text className="text-section font-semibold text-ink dark:text-ink-dark">Appearance</Text>
        <View className="flex-row flex-wrap gap-2">
          {themes.map((value) => (
            <Button key={value} label={value[0].toUpperCase() + value.slice(1)}
              accessibilityLabel={`${value} theme${theme.preference === value ? ', selected' : ''}`}
              variant={theme.preference === value ? 'primary' : 'secondary'} disabled={working}
              onPress={() => void perform(() => theme.changeTheme(value))} />
          ))}
        </View>
      </View>
      <View className="gap-3 rounded-panel bg-surface p-4 dark:bg-surface-dark">
        <Text className="text-section font-semibold text-ink dark:text-ink-dark">Privacy</Text>
        <View className="min-h-12 flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-body text-ink dark:text-ink-dark">Biometric unlock</Text>
            {supported === false ? <Text className="text-caption text-muted dark:text-muted-dark">Strong biometrics are unavailable on this device.</Text> : null}
          </View>
          <Switch accessibilityLabel="Biometric unlock" value={lock.biometrics} disabled={(!supported && !lock.biometrics) || working}
            onValueChange={(enabled) => void perform(() => lock.setBiometrics(enabled))} />
        </View>
        <Button variant="secondary" label="Change PIN" onPress={() => router.push('/change-pin')} />
        <Button variant="secondary" label="Lock journal" onPress={lock.lock} />
      </View>
      <View className="gap-3 rounded-panel bg-surface p-4 dark:bg-surface-dark">
        <Text className="text-section font-semibold text-ink dark:text-ink-dark">Account</Text>
        <Text className="text-body text-muted dark:text-muted-dark">{auth.user?.email}</Text>
        <Button variant="quiet" label="Sign out" onPress={() => setSignOutOpen(true)} />
      </View>
      {error && !signOutOpen ? <ErrorState message={error} /> : null}
      <ConfirmDialog open={signOutOpen} title="Sign out?" message="Your next sign-in will require your account password."
        confirmLabel="Sign out" busy={working} error={error}
        onCancel={() => { setError(''); setSignOutOpen(false) }} onConfirm={() => void perform(lock.signOut)} />
    </Screen>
  )
}
