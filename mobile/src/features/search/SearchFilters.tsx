import { useState } from 'react'
import { Text, View } from 'react-native'
import type { EntryFilters } from '@/api/types'
import { Button } from '@/components/Button'
import { FormField } from '@/components/FormField'
import { MoodPicker } from '@/components/MoodPicker'
import { normalizeTag } from '@/features/entries/fields'
import { isEntryDate } from '@/lib/dates'

export type SearchFilterValues = Omit<EntryFilters, 'q'>

export function SearchFilters({ value, onChange, onApply, onClear, hasText }: {
  value: SearchFilterValues
  onChange: (value: SearchFilterValues) => void
  onApply: (value: SearchFilterValues) => void
  onClear: () => void
  hasText: boolean
}) {
  const [errors, setErrors] = useState<{ tag?: string; from?: string; to?: string }>({})
  const sort = value.sort === 'relevance' && !hasText ? undefined : value.sort
  const order = sort ?? (hasText ? 'relevance' : 'newest')

  function change(next: SearchFilterValues) {
    setErrors({})
    onChange({ ...value, ...next })
  }

  function apply() {
    const tag = normalizeTag(value.tag ?? '')
    const from = value.from?.trim() || undefined
    const to = value.to?.trim() || undefined
    const invalid: typeof errors = {}
    if (tag.length > 32) invalid.tag = 'Use at most 32 characters per tag.'
    if (from && !isEntryDate(from)) invalid.from = 'Enter a valid start date.'
    if (to && !isEntryDate(to)) invalid.to = 'Enter a valid end date.'
    if (from && to && !invalid.from && !invalid.to && from > to) invalid.to = 'The end date must be on or after the start date.'
    setErrors(invalid)
    if (!Object.keys(invalid).length) onApply({ tag: tag || undefined, from, to, mood: value.mood, sort })
  }

  return (
    <View className="gap-4">
      <FormField label="Tag" value={value.tag ?? ''} onChangeText={(tag) => change({ tag })} maxLength={96} error={errors.tag} />
      <MoodPicker value={value.mood} onChange={(mood) => change({ mood })} />
      {value.mood !== undefined ? <View className="self-start"><Button label="Any mood" variant="quiet" onPress={() => change({ mood: undefined })} /></View> : null}
      <View className="gap-3 md:flex-row">
        <View className="min-w-0 flex-1">
          <FormField label="From date" hint="YYYY-MM-DD" value={value.from ?? ''} onChangeText={(from) => change({ from })}
            maxLength={10} error={errors.from} />
        </View>
        <View className="min-w-0 flex-1">
          <FormField label="To date" hint="YYYY-MM-DD" value={value.to ?? ''} onChangeText={(to) => change({ to })}
            maxLength={10} error={errors.to} />
        </View>
      </View>
      <View className="gap-2">
        <Text className="text-label font-semibold text-ink dark:text-ink-dark">Sort by</Text>
        <View className="flex-row flex-wrap gap-2">
          {([['relevance', 'Relevance'], ['newest', 'Newest'], ['oldest', 'Oldest']] as const).map(([item, label]) => (
            item !== 'relevance' || hasText ? (
              <Button key={item} label={label} accessibilityLabel={`${label}${order === item ? ', selected' : ''}`}
                variant={order === item ? 'primary' : 'secondary'} onPress={() => change({ sort: item })} />
            ) : null
          ))}
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button label="Apply filters" onPress={apply} />
        <Button label="Clear filters" variant="quiet" onPress={() => { setErrors({}); onClear() }} />
      </View>
    </View>
  )
}
