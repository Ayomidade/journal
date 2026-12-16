import { useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { calendarDays, displayDate } from '@/lib/dates'

const weekdays = Array.from({ length: 7 }, (_, index) =>
  new Date(Date.UTC(2024, 0, index + 1)).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }))

export function CalendarGrid({ month, counts, selectedDate, onSelect }: {
  month: string
  counts?: ReadonlyMap<string, number>
  selectedDate: string
  onSelect: (date: string) => void
}) {
  const { fontScale } = useWindowDimensions()
  const [width, setWidth] = useState(0)
  const { dates, leadingDays } = useMemo(() => calendarDays(month), [month])
  const list = width > 0 && (width < 322 || fontScale > 1.35)
  const slots = [...Array<null>(leadingDays).fill(null), ...dates]
  const rowCount = Math.ceil(slots.length / 7)

  function cell(date: string, asList: boolean) {
    const selected = date === selectedDate
    const count = counts?.get(date) ?? 0
    const label = `${count} ${count === 1 ? 'entry' : 'entries'}`
    return (
      <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected }}
        accessibilityLabel={counts ? `${displayDate(date)}, ${label}` : displayDate(date)}
        onPress={() => onSelect(date)}
        className={`min-h-12 min-w-0 justify-center rounded-control border ${asList
          ? 'flex-row flex-wrap items-center justify-between gap-2 px-3 py-2'
          : 'flex-1 items-center px-0.5 py-1'} ${selected
          ? 'border-primary bg-selected dark:border-primary-dark dark:bg-selected-dark'
          : 'border-transparent active:bg-selected dark:active:bg-selected-dark'}`}>
        <Text className="text-label font-semibold text-ink dark:text-ink-dark">
          {asList ? displayDate(date) : Number(date.slice(-2))}
        </Text>
        {count > 0 ? <Text className="text-caption text-primary dark:text-primary-dark">{asList ? label : count}</Text> : null}
      </Pressable>
    )
  }

  return (
    <View onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}>
      {width === 0 ? <View className="min-h-12" /> : list ? (
        <ScrollView nestedScrollEnabled style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 4 }}>
          {dates.map((date) => cell(date, true))}
        </ScrollView>
      ) : (
        <View className="gap-1">
          <View className="flex-row">
            {weekdays.map((day, index) => (
              <Text key={index} accessible={false} numberOfLines={1}
                className="min-w-0 flex-1 text-center text-caption text-muted dark:text-muted-dark">{day}</Text>
            ))}
          </View>
          {Array.from({ length: rowCount }, (_, row) => (
            <View key={row} className="flex-row">
              {Array.from({ length: 7 }, (_, col) => {
                const date = slots[row * 7 + col]
                return date ? cell(date, false) : <View key={col} className="flex-1" />
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}
