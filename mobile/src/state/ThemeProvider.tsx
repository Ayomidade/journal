import { createContext, useContext, useEffect, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { useColorScheme as useSystemColorScheme } from 'react-native'
import { useColorScheme } from 'nativewind'
import { readTheme, saveTheme } from '@/lib/secureStorage'
import { theme } from '@/lib/theme'
import type { ThemePreference } from '@/lib/theme'

const Context = createContext({
  preference: 'system' as ThemePreference,
  dark: false,
  colors: theme.light as typeof theme.light | typeof theme.dark,
  changeTheme: async (_value: ThemePreference) => {},
})

export function ThemeProvider({ children }: PropsWithChildren) {
  const [preference, setPreference] = useState<ThemePreference>('system')
  const system = useSystemColorScheme()
  const { setColorScheme } = useColorScheme()

  useEffect(() => {
    void readTheme().then((saved) => {
      if (saved === 'light' || saved === 'dark') setPreference(saved)
    }).catch(() => {})
  }, [])
  useEffect(() => { setColorScheme(preference) }, [preference, setColorScheme])

  const dark = preference === 'dark' || (preference === 'system' && system === 'dark')
  return (
    <Context.Provider value={{
      preference,
      dark,
      colors: dark ? theme.dark : theme.light,
      changeTheme: async (value) => { await saveTheme(value); setPreference(value) },
    }}>
      {children}
    </Context.Provider>
  )
}

export const useTheme = () => useContext(Context)
