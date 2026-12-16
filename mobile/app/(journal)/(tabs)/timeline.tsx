import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { Button } from '@/components/Button'
import { Screen } from '@/components/Screen'
import { EntryList } from '@/features/entries/EntryList'
import { useTimeline } from '@/features/entries/queries'

export default function Timeline() {
  const router = useRouter()
  const query = useTimeline()
  return (
    <Screen scroll={false}>
      <EntryList query={query} emptyTitle="Your journal is empty" header={
        <View className="mb-4 flex-row flex-wrap items-center justify-between gap-3">
          <Text accessibilityRole="header" className="text-title font-semibold text-ink dark:text-ink-dark">Journal</Text>
          <Button label="New entry" onPress={() => router.push('/entries/new')} />
        </View>
      } />
    </Screen>
  )
}
