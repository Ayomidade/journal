import type { ComponentProps } from 'react'
import { Tabs } from 'expo-router'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { useTheme } from '@/state/ThemeProvider'

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

function WrappedTabBar({ state, navigation, descriptors, insets }: TabBarProps) {
  const { colors } = useTheme()
  return (
    <View accessibilityRole="tablist" className="flex-row flex-wrap border-t"
      style={{ paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right,
        borderColor: colors.border, backgroundColor: colors.surface }}>
      {state.routes.map((route, index) => {
        const selected = index === state.index
        const title = descriptors[route.key].options.title ?? route.name
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected }}
            className="min-h-12 w-1/2 items-center justify-center px-2 py-2"
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
              if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params)
            }}>
            <Text className="text-center text-label font-semibold" style={{ color: selected ? colors.primary : colors.muted }}>
              {title}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export default function JournalTabs() {
  const { width, fontScale } = useWindowDimensions()
  const { colors } = useTheme()
  const rail = width >= 768 && fontScale <= 1.4
  const wrap = fontScale > 1.4 || width < 330
  return (
    <Tabs tabBar={wrap ? (props) => <WrappedTabBar {...props} /> : undefined} screenOptions={{
      headerShown: false,
      tabBarPosition: rail ? 'left' : 'bottom',
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.surface, borderColor: colors.border },
      tabBarShowLabel: true,
      tabBarIcon: () => null,
      tabBarIconStyle: { display: 'none' },
      tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
      sceneStyle: { backgroundColor: colors.canvas },
    }}>
      <Tabs.Screen name="timeline" options={{ title: 'Timeline' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  )
}
