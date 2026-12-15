import { EmptyState } from '@/components/EmptyState'
import { Screen } from '@/components/Screen'

export default function Timeline() {
  return <Screen title="Journal"><EmptyState title="Your journal is ready" description="Entries will appear here." /></Screen>
}
