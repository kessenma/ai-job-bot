import type { ReactNode } from 'react'
import { ScrollView, ScrollViewContent, View } from 'nitro-ui-renderer'
import { useTheme } from './theme'

/** A scrolling page with the app background. The native navigation bar handles the top inset. */
export function Screen({ children }: { children?: ReactNode }) {
  const theme = useTheme()
  return (
    <View layout={{ flex: 1 }} style={{ background: theme.background }}>
      <ScrollView layout={{ flex: 1 }}>
        <ScrollViewContent layout={{ padding: 16, gap: 16, paddingBottom: 32 }}>{children}</ScrollViewContent>
      </ScrollView>
    </View>
  )
}
