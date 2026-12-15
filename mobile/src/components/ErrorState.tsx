import { Text, View } from 'react-native'
import { Button } from './Button'

export function ErrorState({ message, onRetry, compact = false }: {
  message: string; onRetry?: () => void; compact?: boolean
}) {
  return (
    <View className={`gap-2 ${compact ? 'py-1' : 'rounded-panel border border-danger p-4 dark:border-danger-dark'}`}>
      <Text accessibilityLiveRegion="polite" className="text-label text-danger dark:text-danger-dark">{message}</Text>
      {onRetry ? <View className="self-start"><Button variant="secondary" label="Try again" onPress={onRetry} /></View> : null}
    </View>
  )
}
