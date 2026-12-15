import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTheme } from '@/state/ThemeProvider'

const widths = { narrow: 420, reading: 680, wide: 1080 }

export function Screen({ title, children, width = 'reading', scroll = true, keyboardAware = false, footer }: {
  title?: string
  children: ReactNode
  width?: keyof typeof widths
  scroll?: boolean
  keyboardAware?: boolean
  footer?: ReactNode
}) {
  const { colors } = useTheme()
  const content = (
    <View className={`w-full self-center gap-4 px-4 py-4 sm:px-6 sm:py-6 ${scroll ? '' : 'flex-1'}`}
      style={{ maxWidth: widths[width] }}>
      {title ? <Text accessibilityRole="header" className="text-title font-semibold text-ink dark:text-ink-dark">{title}</Text> : null}
      {children}
    </View>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView className="flex-1" enabled={keyboardAware} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {scroll ? <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">{content}</ScrollView> : content}
        {footer ? (
          <View className="w-full self-center px-4 pb-2 sm:px-6" style={{ maxWidth: widths[width] }}>{footer}</View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
