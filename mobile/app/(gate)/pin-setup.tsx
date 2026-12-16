import { useState } from 'react'
import { Text } from 'react-native'
import { Button } from '@/components/Button'
import { PinPad } from '@/components/PinPad'
import { Screen } from '@/components/Screen'
import { PIN_LENGTH } from '@/lib/pin'
import { useLock } from '@/state/LockProvider'

export default function PinSetup() {
  const lock = useLock()
  const [first, setFirst] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reset, setReset] = useState(0)

  async function enter(pin: string) {
    if (busy) return
    setError('')
    if (!first) {
      setFirst(pin)
      return
    }
    if (pin !== first) {
      setError('The PINs did not match. Enter a new PIN.')
      setFirst('')
      return
    }
    setBusy(true)
    try {
      await lock.setupPin(pin)
    } catch {
      setError('Could not save your PIN. Try again.')
      setFirst('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title={first ? 'Confirm your PIN' : 'Set a device PIN'} width="narrow">
      <Text className="text-body text-muted dark:text-muted-dark">
        {first ? 'Enter the same six digits again.' : 'Choose six digits to unlock the journal on this device.'}
      </Text>
      <PinPad length={PIN_LENGTH} onComplete={(pin) => void enter(pin)} resetKey={reset} busy={busy} error={error} />
      {busy ? <Text className="text-body text-muted dark:text-muted-dark">Saving your PIN...</Text> : null}
      {first ? <Button label="Start over" variant="quiet" disabled={busy} onPress={() => { setFirst(''); setReset((key) => key + 1) }} /> : null}
    </Screen>
  )
}
