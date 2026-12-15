import { ActivityIndicator, Text, View } from 'react-native'
import { useTheme } from '@/state/ThemeProvider'

export function LoadingState({ label = 'Loading', compact = false }: { label?: string; compact?: boolean }) {
  const { colors } = useTheme()
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label}
      className={`flex-row items-center justify-center gap-2 rounded-panel ${compact ? 'py-2' : 'p-8'}`}>
      <ActivityIndicator color={colors.primary} />
      <Text className="shrink text-label text-muted dark:text-muted-dark">{label}</Text>
    </View>
  )
}
