export type ThemePreference = 'system' | 'light' | 'dark'

export const theme = {
  light: { canvas: '#F6F5F1', surface: '#FFFFFF', text: '#202820', muted: '#4C5D53', border: '#718278', primary: '#315C48', error: '#9C2929' },
  dark: { canvas: '#131815', surface: '#1C2420', text: '#EDF2EC', muted: '#BAC9BF', border: '#788C7F', primary: '#A8D4B6', error: '#FFB5AD' },
} as const

export type Palette = (typeof theme)[keyof typeof theme]
