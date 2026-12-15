export const queryKeys = {
  journal: (userId: string) => ['journal', userId] as const,
  timeline: (userId: string) => ['journal', userId, 'timeline', {}] as const,
  entry: (userId: string, id: string) => ['journal', userId, 'entry', id] as const,
}
