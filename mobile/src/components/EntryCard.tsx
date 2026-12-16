import { Pressable, Text, View } from 'react-native'
import type { EntrySummary } from '@/api/types'
import { displayDate } from '@/lib/dates'
import { moodLabels } from './MoodPicker'

export function EntryCard({ entry, onOpen }: { entry: EntrySummary; onOpen: () => void }) {
  return (
    <Pressable onPress={onOpen} accessibilityRole="button"
      accessibilityLabel={`${entry.title}, ${displayDate(entry.entryDate)}, mood ${moodLabels[entry.mood]}`}
      className="mb-3 gap-2 rounded-panel bg-surface p-4 active:opacity-75 dark:bg-surface-dark sm:p-5">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="text-label font-medium text-muted dark:text-muted-dark">{displayDate(entry.entryDate)}</Text>
        <Text className="text-label text-primary dark:text-primary-dark">{moodLabels[entry.mood]}</Text>
      </View>
      <Text className="text-section font-semibold text-ink dark:text-ink-dark" numberOfLines={2}>{entry.title}</Text>
      {entry.excerpt ? <Text className="text-body text-muted dark:text-muted-dark" numberOfLines={3}>{entry.excerpt}</Text> : null}
      {entry.tags.length || entry.attachmentCount ? (
        <View className="flex-row flex-wrap gap-x-3 gap-y-1">
          {entry.tags.map((tag) => <Text key={tag} className="text-label text-primary dark:text-primary-dark">{tag}</Text>)}
          {entry.attachmentCount > 0 ? (
            <Text className="text-label text-muted dark:text-muted-dark">{entry.attachmentCount} {entry.attachmentCount === 1 ? 'attachment' : 'attachments'}</Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  )
}
