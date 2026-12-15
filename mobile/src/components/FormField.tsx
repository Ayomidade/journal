import { Text, TextInput, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { useTheme } from '@/state/ThemeProvider'

type Props = Pick<TextInputProps, 'value' | 'onChangeText' | 'multiline' | 'keyboardType' | 'autoCapitalize'
  | 'autoComplete' | 'maxLength' | 'placeholder' | 'onSubmitEditing' | 'returnKeyType' | 'onBlur'> & {
  label: string
  error?: string
  hint?: string
  secure?: boolean
  disabled?: boolean
}

export function FormField({ label, error, hint, secure = false, disabled = false, ...input }: Props) {
  const { colors } = useTheme()
  return (
    <View className="min-w-0 gap-1">
      <Text className="text-label font-semibold text-ink dark:text-ink-dark">{label}</Text>
      <TextInput {...input} editable={!disabled} secureTextEntry={secure}
        accessibilityLabel={label} accessibilityHint={error ?? hint}
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        textAlignVertical={input.multiline ? 'top' : 'center'}
        className={`min-h-12 rounded-control border bg-surface px-3 py-2 text-body text-ink dark:bg-surface-dark dark:text-ink-dark ${input.multiline ? 'min-h-40' : ''} ${error ? 'border-danger dark:border-danger-dark' : 'border-line dark:border-line-dark'}`} />
      {error || hint ? (
        <Text accessibilityLiveRegion={error ? 'polite' : 'none'}
          className={`text-caption ${error ? 'text-danger dark:text-danger-dark' : 'text-muted dark:text-muted-dark'}`}>
          {error ?? hint}
        </Text>
      ) : null}
    </View>
  )
}
