import { ActivityIndicator, Pressable, Text } from 'react-native'
import { useTheme } from '@/state/ThemeProvider'

const styles = {
  primary: ['bg-primary dark:bg-primary-dark', 'text-white dark:text-on-primary-dark'],
  secondary: ['border border-line bg-surface dark:border-line-dark dark:bg-surface-dark', 'text-ink dark:text-ink-dark'],
  quiet: ['bg-transparent', 'text-primary dark:text-primary-dark'],
  danger: ['bg-danger dark:bg-danger-dark', 'text-white dark:text-on-primary-dark'],
}

export function Button({ label, onPress, variant = 'primary', busy = false, disabled = false, accessibilityLabel }: {
  label: string
  onPress: () => void
  variant?: keyof typeof styles
  busy?: boolean
  disabled?: boolean
  accessibilityLabel?: string
}) {
  const { dark, colors } = useTheme()
  const [background, foreground] = styles[variant]
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy}
      onPress={onPress}
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-control px-4 py-2 ${background} ${disabled ? 'opacity-50' : 'active:opacity-80'}`}>
      {busy ? <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? (dark ? '#18281F' : '#FFFFFF') : colors.primary} /> : null}
      <Text className={`shrink text-center text-label font-semibold ${foreground}`}>{label}</Text>
    </Pressable>
  )
}
