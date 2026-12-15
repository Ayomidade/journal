import { useState } from 'react'
import { useRouter } from 'expo-router'
import { PinPad } from '@/components/PinPad'
import { Screen } from '@/components/Screen'
import { useLock } from '@/state/LockProvider'

export default function ChangePin() {
  const router = useRouter()
  const lock = useLock()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(value: string) {
    if (busy) return
    setError('')
    if (!current) { setCurrent(value); return }
    if (!next) { setNext(value); return }
    if (value !== next) {
      setNext('')
      setError('Those PINs did not match. Enter the new PIN again.')
      return
    }

    setBusy(true)
    try {
      await lock.changePin(current, next)
      router.back()
    } catch (error) {
      setCurrent('')
      setNext('')
      setError(error instanceof Error ? error.message : 'Could not change the PIN.')
    } finally { setBusy(false) }
  }

  const title = !current ? 'Enter current PIN' : !next ? 'Enter new PIN' : 'Confirm new PIN'
  return <Screen title={title} width="narrow"><PinPad busy={busy} error={error} onComplete={(value) => void submit(value)} /></Screen>
}
