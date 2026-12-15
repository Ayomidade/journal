import { Text, View } from 'react-native'
import { Button } from './Button'

export function EmptyState({ title, description, actionLabel, onAction }: {
  title: string; description?: string; actionLabel?: string; onAction?: () => void
}) {
  return (
    <View className="gap-3 rounded-panel bg-surface p-5 dark:bg-surface-dark sm:p-6">
      <Text className="text-section font-semibold text-ink dark:text-ink-dark">{title}</Text>
      {description ? <Text className="text-body text-muted dark:text-muted-dark">{description}</Text> : null}
      {actionLabel && onAction ? <View className="self-start"><Button label={actionLabel} onPress={onAction} /></View> : null}
    </View>
  )
}
