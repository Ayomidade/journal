import { useRef } from 'react'
import { AccessibilityInfo, Modal, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from './Button'
import { ErrorState } from './ErrorState'

export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel, busy, error }: {
  open: boolean; title: string; message: string; confirmLabel: string
  onConfirm: () => void; onCancel: () => void; busy?: boolean; error?: string
}) {
  const heading = useRef<Text>(null)
  return (
    <Modal onShow={() => { if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus') }} visible={open} transparent onRequestClose={() => { if (!busy) onCancel() }} animationType="none">
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: 16 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <View accessibilityViewIsModal className="w-full max-w-[460px] self-center gap-4 rounded-panel bg-surface p-5 dark:bg-surface-dark">
            <Text ref={heading} accessible accessibilityRole="header" className="text-section font-semibold text-ink dark:text-ink-dark">{title}</Text>
            <Text className="text-body text-muted dark:text-muted-dark">{message}</Text>
            {error ? <ErrorState message={error} compact /> : null}
            <Button label={confirmLabel} variant="danger" onPress={onConfirm} busy={busy} />
            <Button label="Cancel" variant="secondary" onPress={onCancel} disabled={busy} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}
