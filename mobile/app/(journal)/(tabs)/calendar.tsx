import { useState } from 'react'
import { ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { messageFor } from '@/api/client'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { LoadingState } from '@/components/LoadingState'
import { Screen } from '@/components/Screen'
import { CalendarGrid } from '@/features/calendar/CalendarGrid'
import { useCalendarMonth } from '@/features/calendar/queries'
import { EntryList } from '@/features/entries/EntryList'
import { useEntryPages } from '@/features/entries/queries'
import { adjacentMonth, displayDate, displayMonth, today } from '@/lib/dates'
import { useIsOnline } from '@/state/QueryProvider'

export default function Calendar() {
  const [date, setDate] = useState(today)
  const month = date.slice(0, 7)
  const previous = adjacentMonth(month, -1)
  const next = adjacentMonth(month, 1)
  const online = useIsOnline()
  const { width, fontScale } = useWindowDimensions()
  const split = width >= 980 && fontScale <= 1.35
  const calendar = useCalendarMonth(month)
  const entries = useEntryPages({ kind: 'day', date })
  const counts = calendar.data ? new Map(calendar.data.days.map(({ date, count }) => [date, count])) : undefined

  function refresh() {
    void calendar.refetch()
    void entries.refetch()
  }

  const picker = (
    <View className="mb-4 gap-3 rounded-panel bg-surface p-4 dark:bg-surface-dark sm:p-5">
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" className="text-section font-semibold text-ink dark:text-ink-dark">
        {displayMonth(month)}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        <Button label="Previous month" variant="secondary" disabled={!previous} onPress={() => { if (previous) setDate(`${previous}-01`) }} />
        <Button label="Next month" variant="secondary" disabled={!next} onPress={() => { if (next) setDate(`${next}-01`) }} />
        <Button label="Today" variant="quiet" onPress={() => setDate(today())} />
      </View>
      {!online ? (
        <Text className="text-label text-muted dark:text-muted-dark">
          {calendar.data ? 'Offline · Showing cached calendar' : 'Offline · Entry counts are unavailable for this month'}
        </Text>
      ) : calendar.isError ? <ErrorState message={messageFor(calendar.error)} onRetry={() => void calendar.refetch()} compact />
        : calendar.isPending ? <LoadingState label="Loading entry counts" compact /> : null}
      <CalendarGrid month={month} counts={counts} selectedDate={date} onSelect={setDate} />
    </View>
  )
  const selectedDay = (
    <View className="mb-3 gap-1">
      <Text accessibilityRole="header" accessibilityLiveRegion="polite"
        className="text-section font-semibold text-ink dark:text-ink-dark">{displayDate(date)}</Text>
      {counts ? (
        <Text className="text-label text-muted dark:text-muted-dark">
          {counts.get(date) ?? 0} {counts.get(date) === 1 ? 'entry' : 'entries'}
        </Text>
      ) : null}
    </View>
  )

  return (
    <Screen title="Calendar" width="wide" scroll={false}>
      {split ? (
        <View className="flex-1 flex-row gap-5">
          <ScrollView style={{ width: 390, flexGrow: 0, flexShrink: 0 }}>{picker}</ScrollView>
          <View className="min-w-0 flex-1">
            <EntryList key={date} query={entries} emptyTitle="No entries on this day" header={selectedDay} refresh={refresh} />
          </View>
        </View>
      ) : (
        <EntryList query={entries} emptyTitle="No entries on this day" refresh={refresh}
          header={<>{picker}{selectedDay}</>} />
      )}
    </Screen>
  )
}
