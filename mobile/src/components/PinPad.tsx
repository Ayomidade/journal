import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ErrorState } from './ErrorState'

const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'Delete']]

export function PinPad({ length = 6, onComplete, disabled = false, error, busy = false, resetKey = 0 }: {
  length?: number; onComplete: (pin: string) => void; disabled?: boolean; error?: string; busy?: boolean; resetKey?: number
}) {
  const [pins, setPins] = useState('')
  useEffect(() => { setPins('') }, [resetKey])

  function press(key: string) {
    if (key === 'Delete') {
      setPins((value) => value.slice(0, -1))
      return
    }
    const input = pins + key
    if (input.length >= length) {
      setPins('')
      onComplete(input)
    } else {
      setPins(input)
    }
  }

  return (
    <View className="w-full max-w-[340px] self-center gap-3">
      <View accessible accessibilityLabel={`${pins.length} of ${length} digits entered`} className="min-h-12 flex-row items-center justify-center gap-3">
        {Array.from({ length }, (_, index) => (
          <View key={index} className={`h-3 w-3 rounded-full border border-line dark:border-line-dark ${index < pins.length ? 'bg-primary dark:bg-primary-dark' : ''}`} />
        ))}
      </View>
      {error ? <ErrorState message={error} compact /> : null}
      {rows.map((row) => (
        <View key={row.join('')} className="flex-row gap-2">
          {row.map((key) => key ? (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={key === 'Delete' ? 'Delete last digit' : key}
              accessibilityState={{ disabled: disabled || busy }} disabled={disabled || busy}
              onPress={() => press(key)}
              className="min-h-14 flex-1 items-center justify-center rounded-control border border-line bg-surface px-1 active:opacity-70 dark:border-line-dark dark:bg-surface-dark">
              <Text className={`text-center text-ink dark:text-ink-dark ${key === 'Delete' ? 'text-caption' : 'text-section'}`}>{key}</Text>
            </Pressable>
          ) : <View key="spacer" className="flex-1" />)}
        </View>
      ))}
    </View>
  )
}
