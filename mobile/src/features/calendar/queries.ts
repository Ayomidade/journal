import { useQuery } from '@tanstack/react-query'
import { getCalendar } from '@/api/entries'
import { isCalendarMonth } from '@/lib/dates'
import { queryKeys } from '@/lib/queryKeys'
import { useAuth } from '@/state/AuthProvider'

export function useCalendarMonth(month: string) {
  const { user, request } = useAuth()
  return useQuery({
    queryKey: queryKeys.calendar(user?.id ?? '', month),
    queryFn: ({ signal }) => getCalendar(request, month, signal),
    enabled: Boolean(user) && isCalendarMonth(month),
  })
}
