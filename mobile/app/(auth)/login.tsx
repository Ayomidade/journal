import { useState } from 'react'
import { Text, View } from 'react-native'
import { fieldMessages, messageFor } from '@/api/client'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormField } from '@/components/FormField'
import { Screen } from '@/components/Screen'
import { useAuth } from '@/state/AuthProvider'
import { useLock } from '@/state/LockProvider'
import { useIsOnline } from '@/state/QueryProvider'

export default function Login() {
  const auth = useAuth()
  const lock = useLock()
  const online = useIsOnline()
  const [email, setEmail] = useState(lock.recovering ? auth.user?.email ?? '' : '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})

  async function submit() {
    if (busy || !online) return
    setBusy(true)
    setError('')
    setFields({})
    try {
      await auth.signIn(email, password, lock.recovering ? auth.user?.id : undefined)
      if (lock.recovering) await lock.finishRecovery()
    } catch (error) {
      setFields(fieldMessages(error))
      setError(messageFor(error))
    } finally {
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <Screen title={lock.recovering ? 'Reset your PIN' : 'Journal'} width="narrow" keyboardAware>
      {lock.recovering ? <Text className="text-body text-muted dark:text-muted-dark">Use your account password to set a new PIN on this device.</Text> : null}
      <View className="gap-4 rounded-panel bg-surface p-4 dark:bg-surface-dark sm:p-5">
        <FormField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
          autoCapitalize="none" autoComplete="email" disabled={busy || lock.recovering} error={fields.email} />
        <FormField label="Password" value={password} onChangeText={setPassword} secure
          autoCapitalize="none" autoComplete="current-password" disabled={busy} error={fields.password}
          returnKeyType="go" onSubmitEditing={() => { if (email.trim() && password) void submit() }} />
        {error ? <ErrorState message={error} compact /> : null}
        {!online ? <Text className="text-label text-muted dark:text-muted-dark">Connect to the internet to continue.</Text> : null}
        <Button label={lock.recovering ? 'Verify password' : 'Sign in'} busy={busy}
          disabled={!online || !email.trim() || !password} onPress={() => void submit()} />
        {lock.recovering ? <Button label="Back to unlock" variant="quiet" disabled={busy} onPress={lock.cancelRecovery} /> : null}
      </View>
    </Screen>
  )
}
