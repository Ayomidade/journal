import { FormField } from './FormField'

export function DateField({ value, onChange, disabled, error }: {
  value: string; onChange: (date: string) => void; disabled?: boolean; error?: string
}) {
  return <FormField label="Entry date" hint="YYYY-MM-DD" value={value} onChangeText={onChange} maxLength={10} disabled={disabled} error={error} />
}
