import { Pressable, Text, View, useWindowDimensions } from 'react-native'
import type { Mood } from '@/api/types'

export const moodLabels: Record<Mood, string> = { 1: 'Very low', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Very good' }
const values: Mood[] = [1, 2, 3, 4, 5]

export function MoodPicker({ value, onChange, disabled }: { value?: Mood; onChange: (mood: Mood) => void; disabled?: boolean }) {
  const { fontScale } = useWindowDimensions()
  return (
    <View className="gap-2">
      <Text className="text-label font-semibold text-ink dark:text-ink-dark">Mood</Text>
      <View className={fontScale > 1.4 ? 'gap-2' : 'flex-row flex-wrap gap-2'}>
        {values.map((mood) => {
          const selected = mood === value
          return (
            <Pressable key={mood} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }}
              disabled={disabled} onPress={() => onChange(mood)}
              className={`min-h-12 justify-center rounded-control border px-3 py-2 ${selected
                ? 'border-primary bg-selected dark:border-primary-dark dark:bg-selected-dark'
                : 'border-line bg-surface dark:border-line-dark dark:bg-surface-dark'}`}>
              <Text className="text-label text-ink dark:text-ink-dark">{mood} · {moodLabels[mood]}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
