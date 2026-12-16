import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { normalizeTag } from '@/features/entries/fields'
import { Button } from './Button'
import { FormField } from './FormField'

export function TagInput({ tags, onChange, disabled, error }: {
  tags: string[]; onChange: (tags: string[]) => void; disabled?: boolean; error?: string
}) {
  const [value, setValue] = useState('')
  const [hint, setHint] = useState('')
  const tag = normalizeTag(value)

  function add() {
    if (!tag) return
    if (tags.includes(tag)) { setHint('This tag is already added.'); return }
    if (tag.length > 32) { setHint('Use at most 32 characters per tag.'); return }
    if (tags.length >= 10) { setHint('You can add up to 10 tags.'); return }
    onChange([...tags, tag])
    setValue('')
    setHint('')
  }

  return (
    <View className="gap-2">
      {tags.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {tags.map((item) => (
            <Pressable key={item} accessibilityRole="button" accessibilityLabel={`Remove tag ${item}`}
              disabled={disabled} accessibilityState={{ disabled }} onPress={() => { setHint(''); onChange(tags.filter((tag) => tag !== item)) }}
              className="min-h-12 max-w-full justify-center rounded-control bg-selected px-3 dark:bg-selected-dark">
              <Text className="text-label text-ink dark:text-ink-dark">{item} ×</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <FormField label="Tags" value={value} onChangeText={(next) => { setValue(next); setHint('') }}
        onSubmitEditing={add} returnKeyType="done" maxLength={96} disabled={disabled} error={error || hint} />
      <View className="self-start"><Button label="Add tag" variant="secondary" onPress={add} disabled={disabled || !tag} /></View>
    </View>
  )
}
