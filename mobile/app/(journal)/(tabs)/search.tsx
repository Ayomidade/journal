import { useEffect, useState } from 'react'
import { Modal, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { FormField } from '@/components/FormField'
import { LoadingState } from '@/components/LoadingState'
import { moodLabels } from '@/components/MoodPicker'
import { Screen } from '@/components/Screen'
import { EntryList } from '@/features/entries/EntryList'
import { normalizeEntryFilters } from '@/features/entries/fields'
import { useEntryPages } from '@/features/entries/queries'
import { SearchFilters } from '@/features/search/SearchFilters'
import type { SearchFilterValues } from '@/features/search/SearchFilters'
import { displayDate } from '@/lib/dates'

export default function Search() {
  const [text, setText] = useState('')
  const [settledText, setSettledText] = useState('')
  const [applied, setApplied] = useState<SearchFilterValues>({})
  const [draft, setDraft] = useState<SearchFilterValues>({})
  const [filtersOpen, setFiltersOpen] = useState(false)
  const { width, fontScale } = useWindowDimensions()
  const split = width >= 980 && fontScale <= 1.35
  const trimmed = text.trim()
  const waiting = Boolean(trimmed) && trimmed !== settledText
  const filters = normalizeEntryFilters({ ...applied, q: trimmed ? settledText : undefined })
  const query = useEntryPages({ kind: 'search', filters, enabled: !waiting })
  const ready = Boolean(trimmed || filters.tag || filters.mood || filters.from || filters.to)
  const appliedLabels = [
    filters.tag ? `Tag: ${filters.tag}` : null,
    filters.mood ? moodLabels[filters.mood] : null,
    filters.from ? `From ${displayDate(filters.from)}` : null,
    filters.to ? `To ${displayDate(filters.to)}` : null,
  ].filter(Boolean)

  useEffect(() => {
    if (!trimmed) { setSettledText(''); return }
    if (trimmed === settledText) return
    const timer = setTimeout(() => setSettledText(trimmed), 300)
    return () => clearTimeout(timer)
  }, [trimmed, settledText])

  function apply(next: SearchFilterValues) {
    setApplied(next)
    setDraft(next)
    setSettledText(trimmed)
    setFiltersOpen(false)
  }

  const filterPanel = (
    <SearchFilters value={draft} onChange={setDraft} onApply={apply} onClear={() => apply({})} hasText={Boolean(trimmed)} />
  )

  const header = (
    <View className="mb-4 gap-3">
      <FormField label="Search titles and entries" value={text} onChangeText={setText} maxLength={120}
        returnKeyType="search" onSubmitEditing={() => setSettledText(trimmed)} />
      <View className="flex-row flex-wrap gap-2">
        {!split ? <Button label="Filters" variant="secondary" onPress={() => { setDraft(applied); setFiltersOpen(true) }} /> : null}
        {text ? <Button label="Clear search text" variant="quiet" onPress={() => { setText(''); setSettledText('') }} /> : null}
      </View>
      {appliedLabels.length ? (
        <View className="flex-row flex-wrap gap-x-3 gap-y-1">
          {appliedLabels.map((label) => <Text key={label} className="text-label text-muted dark:text-muted-dark">{label}</Text>)}
        </View>
      ) : null}
    </View>
  )

  const results = (
    <EntryList query={query} header={header} loadingLabel="Searching entries" emptyTitle="No matching entries"
      idle={waiting ? <LoadingState label="Searching entries" /> : !ready ?
        <EmptyState title="Find an entry" description="Enter search text or apply a filter." /> : undefined} />
  )

  return (
    <Screen title="Search" width="wide" scroll={false} keyboardAware>
      {split ? (
        <View className="flex-1 flex-row gap-5">
          <ScrollView keyboardShouldPersistTaps="handled" style={{ width: 340, flexGrow: 0, flexShrink: 0 }}>
            <View className="gap-3 rounded-panel bg-surface p-4 dark:bg-surface-dark">
              <Text accessibilityRole="header" className="text-section font-semibold text-ink dark:text-ink-dark">Filters</Text>
              {filterPanel}
            </View>
          </ScrollView>
          <View className="min-w-0 flex-1">{results}</View>
        </View>
      ) : results}
      <Modal visible={filtersOpen && !split} onRequestClose={() => setFiltersOpen(false)} animationType="none">
        <Screen title="Search filters" width="narrow" keyboardAware
          footer={<Button label="Close filters" variant="secondary" onPress={() => setFiltersOpen(false)} />}>
          {filterPanel}
        </Screen>
      </Modal>
    </Screen>
  )
}
