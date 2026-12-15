import { useEffect, useState } from 'react'
import { Text } from 'react-native'
import { Button } from '@/components/Button'
import { PinPad } from '@/components/PinPad'
import { Screen } from '@/components/Screen'
import { useLock } from '@/state/LockProvider'

export default function Unlock() {
  const lock = useLock()
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const seconds = Math.max(0, Math.ceil((lock.blockedUntil - now) / 1_000))

  useEffect(() => {
    if (!seconds) return
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [seconds > 0])

  async function unlock(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not unlock the journal.')
    } finally {
      setNow(Date.now())
      setBusy(false)
    }
  }

  return (
    <Screen title="Unlock journal" width="narrow">
      <Text className="text-body text-muted dark:text-muted-dark">Enter your device PIN.</Text>
      <PinPad onComplete={(pin) => void unlock(() => lock.unlockWithPin(pin))} busy={busy} disabled={seconds > 0}
        error={seconds ? `Try your PIN again in ${seconds}s.` : error} />
      {lock.biometrics ? <Button label="Use biometrics" variant="secondary" disabled={busy}
        onPress={() => void unlock(lock.unlockWithBiometrics)} /> : null}
      <Button label="Forgot PIN?" variant="quiet" disabled={busy} onPress={lock.startRecovery} />
    </Screen>
  )
}
